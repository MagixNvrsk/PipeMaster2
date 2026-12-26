import type { Item, RuleDef, RuleResult, Schema } from './types';
import { getDef } from './model';

interface Graph {
  out: Map<string, string[]>;
  in: Map<string, string[]>;
}

function buildGraph(doc: Schema): Graph {
  const out = new Map<string, string[]>();
  const inn = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, a: string, b: string) => {
    if (!map.has(a)) map.set(a, []);
    map.get(a)!.push(b);
  };
  for (const l of doc.links) {
    const dir = l.dir ?? 1;
    if (dir < 0) {
      add(out, l.b.el, l.a.el);
      add(inn, l.a.el, l.b.el);
    } else {
      add(out, l.a.el, l.b.el);
      add(inn, l.b.el, l.a.el);
    }
  }
  for (const j of doc.joints) {
    add(out, j.a.el, j.b.el);
    add(out, j.b.el, j.a.el);
    add(inn, j.a.el, j.b.el);
    add(inn, j.b.el, j.a.el);
  }
  return { out, in: inn };
}

function isSkipped(el: any, def: Item | undefined, rule: RuleDef): boolean {
  const roles = def?.roles || [];
  if ((rule.allowSkipRoles || []).some((r) => roles.includes(r))) return true;
  if ((rule.allowSkipTypes || []).includes(el.type)) return true;
  return false;
}

interface Reach {
  id: string;
  type: string;
  dist: number;
  def: Item;
}

/** BFS по графу: пропускаемые типы (тройники, краны, манометры) не увеличивают дистанцию. */
function reach(graph: Graph, start: string, dir: 'in' | 'out', rule: RuleDef, maxDist: number, dict: Record<string, Item>, doc: Schema): Reach[] {
  const list = dir === 'in' ? graph.in : graph.out;
  const byId = new Map(doc.elements.map((e) => [e.id, e]));
  const seen = new Map<string, number>();
  const q: { id: string; dist: number }[] = [];
  const res: Reach[] = [];
  for (const next of list.get(start) || []) q.push({ id: next, dist: 0 });
  while (q.length) {
    const cur = q.shift()!;
    const prev = seen.get(cur.id);
    if (prev != null && prev <= cur.dist) continue;
    seen.set(cur.id, cur.dist);
    const el = byId.get(cur.id);
    if (!el) continue;
    const def = getDef(el, dict);
    const skip = isSkipped(el, def, rule);
    const d = skip ? cur.dist : cur.dist + 1;
    if (!skip) {
      if (d > maxDist) continue;
      res.push({ id: el.id, type: el.type, dist: d, def: def! });
    }
    for (const next of list.get(cur.id) || []) {
      const nd = skip ? cur.dist : cur.dist + 1;
      if (nd > maxDist + 2) continue;
      q.push({ id: next, dist: d });
    }
  }
  return res;
}

const matches = (type: string, patterns: string[] = []) =>
  patterns.some((p) => (p.endsWith('*') ? type.startsWith(p.slice(0, -1)) : type === p));

function elLabel(el: any, def?: Item) {
  return el?.label || def?.name || el?.type || '';
}

export function analyzeRules(doc: Schema, dict: Record<string, Item>, rules: RuleDef[]): RuleResult[] {
  const graph = buildGraph(doc);
  const empty = doc.elements.length === 0;
  const out: RuleResult[] = [];
  for (const rule of rules) {
    const base = {
      id: rule.id,
      name: rule.name,
      category: rule.category,
      severity: rule.severity,
      kind: rule.kind,
    };
    if (rule.kind === 'info') {
      out.push({ ...base, status: 'info', text: rule.text || rule.failText || rule.okText || 'Справочная информация', where: [] });
      continue;
    }
    if (empty) {
      out.push({ ...base, status: 'na', text: 'Схема пуста', where: [] });
      continue;
    }
    if (rule.kind === 'presence') {
      const types = rule.types || (rule.typePrefix ? [rule.typePrefix + '*'] : []);
      const found = doc.elements.filter((e) => matches(e.type, types));
      if (found.length) {
        out.push({ ...base, status: 'ok', text: rule.okText || `Есть: ${rule.name.toLowerCase()}`, where: found.map((e) => e.id) });
      } else {
        out.push({ ...base, status: 'fail', text: rule.failText || rule.text || `Не найдено: ${rule.name}`, where: [] });
      }
      continue;
    }
    if (rule.kind === 'count') {
      const minTypes = rule.minTypes || (rule.minPrefix ? [rule.minPrefix + '*'] : []);
      const targetTypes = rule.types || (rule.typePrefix ? [rule.typePrefix + '*'] : []);
      const have = doc.elements.filter((e) => matches(e.type, minTypes));
      const need = doc.elements.filter((e) => matches(e.type, targetTypes));
      if (have.length >= need.length && need.length >= 0) {
        out.push({ ...base, status: 'ok', text: rule.okText || `Достаточно: ${have.length} из ${need.length}`, where: have.map((e) => e.id) });
      } else {
        out.push({
          ...base,
          status: 'fail',
          text: (rule.failText || rule.text || '').replace('{need}', String(need.length)).replace('{have}', String(have.length)),
          where: need.filter((r) => !have.some(() => false)).map((e) => e.id),
        });
      }
      continue;
    }
    if (rule.kind === 'order') {
      const anchors = doc.elements.filter((e) => {
        const def = getDef(e, dict);
        if (rule.anchor) return e.type === rule.anchor;
        return matches(e.type, rule.anchorTypes || []) || (def?.roles || []).some((r) => (rule.anchorRoles || []).includes(r));
      });
      if (!anchors.length) {
        out.push({ ...base, status: 'na', text: 'Нет якорного элемента (' + (rule.anchor || (rule.anchorTypes || []).join(', ')) + ')', where: [] });
        continue;
      }
      let failed = false;
      const where: string[] = [];
      const problems: string[] = [];
      for (const anchor of anchors) {
        const def = getDef(anchor, dict);
        const label = elLabel(anchor, def);
        if (rule.upstream) {
          const up = reach(graph, anchor.id, 'in', rule, rule.upstream.within, dict, doc);
          const ok = up.some((r) => matches(r.type, rule.upstream!.types));
          if (!ok) {
            failed = true;
            where.push(anchor.id);
            problems.push(`выше не найден фильтр/элемент (${rule.upstream.types.join(', ')}) у «${label}»`);
          }
        }
        if (rule.downstream) {
          const down = reach(graph, anchor.id, 'out', rule, rule.downstream.within, dict, doc);
          const ok = down.some((r) => matches(r.type, rule.downstream!.types));
          if (!ok) {
            failed = true;
            where.push(anchor.id);
            problems.push(`ниже не найден обратный клапан (${rule.downstream.types.join(', ')}) у «${label}»`);
          }
        }
        if (rule.sequence?.length) {
          for (const step of rule.sequence) {
            const down = reach(graph, anchor.id, 'out', rule, step.within, dict, doc);
            let lastDist = -1;
            for (const group of step.types) {
              const hit = down.filter((r) => matches(r.type, group)).sort((a, b) => a.dist - b.dist)[0];
              if (!hit) {
                failed = true;
                where.push(anchor.id);
                problems.push(`у «${label}» не найден элемент «${group.join(' / ')}» ниже по схеме`);
                lastDist = Infinity;
                break;
              }
              if (hit.dist < lastDist) {
                failed = true;
                where.push(anchor.id);
                problems.push(`у «${label}» нарушен порядок: «${group.join(' / ')}»`);
              }
              lastDist = hit.dist;
            }
          }
        }
      }
      out.push({
        ...base,
        status: failed ? 'fail' : 'ok',
        text: failed ? (rule.failText ? rule.failText + ': ' : '') + problems.join('; ') : rule.okText || 'Обвязка в порядке',
        where,
      });
      continue;
    }
    out.push({ ...base, status: 'na', text: rule.text || '', where: [] });
  }
  return out;
}
