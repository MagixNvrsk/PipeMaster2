import type { Issue, Item, Joint, Link, LinkEnd, Part, Pt, Route, Schema } from './types';
import { getDef } from './model';

export const SNAP_RADIUS_PX = 18;
export const SNAP_HYSTERESIS_PX = 3;
export const JOIN_TOLERANCE = 6;
export const LEAD = 20;
export const MM_PER_PX = 2;
export const SEPARATOR_ROLES = ['separator', 'manifold', 'tank', 'mixer'];

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const portKey = (e: LinkEnd) => e.el + '@' + e.port;

export interface PortRef {
  x: number;
  y: number;
  dx: number;
  dy: number;
  port: Item['ports'][number];
  el: Part;
  end: LinkEnd;
}

/** Мировая позиция порта с учётом поворота элемента и нормаль наружу. */
export function portWorld(part: Part, port: Item['ports'][number], dict: Record<string, Item>): PortRef {
  const def = getDef(part, dict);
  const w = def?.w || 50;
  const h = def?.h || 50;
  const a = (part.rot * Math.PI) / 180;
  const lx = port.x - w / 2;
  const ly = port.y - h / 2;
  const px = part.x + lx * Math.cos(a) - ly * Math.sin(a);
  const py = part.y + lx * Math.sin(a) + ly * Math.cos(a);
  // ближайшая сторона корпуса порта + поворот
  const dists = [port.x, w - port.x, port.y, h - port.y];
  const side = dists.indexOf(Math.min(...dists));
  const angle = ([180, 0, 270, 90][side] + part.rot) * (Math.PI / 180);
  return {
    x: Math.round(px * 100) / 100,
    y: Math.round(py * 100) / 100,
    dx: Math.round(Math.cos(angle)),
    dy: Math.round(Math.sin(angle)),
    port,
    el: part,
    end: { el: part.id, port: port.id },
  };
}

export function portsMap(doc: Schema, dict: Record<string, Item>): Map<string, PortRef> {
  const map = new Map<string, PortRef>();
  for (const el of doc.elements) {
    for (const p of getDef(el, dict)?.ports || []) {
      const ref = portWorld(el, p, dict);
      map.set(portKey(ref.end), ref);
    }
  }
  return map;
}

/** Совместимость сред: any — с любой; одинаковые; supply↔return и cold↔hot — через роли узлов. */
export function compatible(a: PortRef, b: PortRef, dict: Record<string, Item>): boolean {
  const ka = a.port.k;
  const kb = b.port.k;
  if (ka === kb || ka === 'any' || kb === 'any') return true;
  const viaNode = [a, b].some((p) =>
    getDef(p.el, dict)?.roles.some((r) => SEPARATOR_ROLES.includes(r)),
  );
  return viaNode && ['return:supply', 'cold:hot'].includes([ka, kb].sort().join(':'));
}

export function describePair(a: PortRef, b: PortRef): string {
  return `${a.port.id} (${a.port.k}) → ${b.port.id} (${b.port.k})`;
}

export function occupiedPorts(doc: { links: Link[]; joints: Joint[] }): Set<string> {
  return new Set([...doc.links, ...doc.joints].flatMap((c) => [portKey(c.a), portKey(c.b)]));
}

export function elementRect(part: Part, dict: Record<string, Item>) {
  const def = getDef(part, dict);
  const a = (part.rot * Math.PI) / 180;
  const w = ((def?.w || 50) * Math.abs(Math.cos(a)) + (def?.h || 50) * Math.abs(Math.sin(a)));
  const h = ((def?.w || 50) * Math.abs(Math.sin(a)) + (def?.h || 50) * Math.abs(Math.cos(a)));
  return { l: part.x - w / 2, r: part.x + w / 2, t: part.y - h / 2, b: part.y + h / 2 };
}

export function docBounds(elements: Part[], dict: Record<string, Item>) {
  if (!elements.length) return { x: -400, y: -250, w: 800, h: 500 };
  const rects = elements.map((e) => elementRect(e, dict));
  const x = Math.min(...rects.map((r) => r.l));
  const y = Math.min(...rects.map((r) => r.t));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.r)) - x,
    h: Math.max(...rects.map((r) => r.b)) - y,
  };
}

/** Связная компонента по стыкам (GROUP-01): если выделен любой участник — едет вся группа. */
export function jointGroup(doc: Schema, ids: string[]): Set<string> {
  const adjacency = new Map<string, Set<string>>();
  for (const j of doc.joints) {
    if (!adjacency.has(j.a.el)) adjacency.set(j.a.el, new Set());
    if (!adjacency.has(j.b.el)) adjacency.set(j.b.el, new Set());
    adjacency.get(j.a.el)!.add(j.b.el);
    adjacency.get(j.b.el)!.add(j.a.el);
  }
  const out = new Set<string>(ids);
  const queue = [...ids];
  while (queue.length) {
    const cur = queue.pop()!;
    for (const next of adjacency.get(cur) || []) {
      if (!out.has(next)) {
        out.add(next);
        queue.push(next);
      }
    }
  }
  return out;
}

export function groupMembers(doc: Schema, elId: string): string[] {
  return [...jointGroup(doc, [elId])];
}

export interface SnapCandidate {
  from: PortRef;
  to: PortRef;
  dist: number;
  compatible: boolean;
  sameMedium: boolean;
  dx: number;
  dy: number;
}

export interface SnapResult {
  best?: SnapCandidate;
  bad?: SnapCandidate;
  /** сдвиг, который нужно применить к перетаскиваемой группе */
  shift: Pt;
}

/**
 * Магнитный снап порт-к-порту (SNAP-01…08).
 * Ищет ближайшую пару «свободный порт перетаскиваемого элемента» ↔ «свободный порт другого элемента»
 * в радиусе 18 px экрана (18 / zoom в мировых координатах).
 * dx/dy в результате — позиция курсора/элемента, к которой надо подтянуть группу.
 */
export function findPortSnap(
  doc: Schema,
  dict: Record<string, Item>,
  movingIds: Set<string>,
  delta: Pt,
  zoom: number,
  opts: { hysteresis?: boolean; prev?: { from: string; to: string } | null } = {},
): SnapResult {
  const radius = SNAP_RADIUS_PX / Math.max(0.05, zoom) + (opts.hysteresis ? SNAP_HYSTERESIS_PX / Math.max(0.05, zoom) : 0);
  const all = portsMap(doc, dict);
  const occupiedFixed = new Set<string>();
  for (const l of doc.links) {
    occupiedFixed.add(portKey(l.a));
    occupiedFixed.add(portKey(l.b));
  }
  for (const j of doc.joints) {
    const aIn = movingIds.has(j.a.el);
    const bIn = movingIds.has(j.b.el);
    if (aIn && bIn) continue; // внутренний стык группы переносится вместе с группой
    occupiedFixed.add(portKey(j.a));
    occupiedFixed.add(portKey(j.b));
  }
  // порты движущихся элементов после сдвига
  const moving: PortRef[] = [];
  for (const id of movingIds) {
    const el = doc.elements.find((e) => e.id === id);
    if (!el) continue;
    const moved: Part = { ...el, x: el.x + delta.x, y: el.y + delta.y };
    for (const p of getDef(el, dict)?.ports || []) {
      const ref = portWorld(moved, p, dict);
      if (!occupiedFixed.has(portKey(ref.end))) moving.push(ref);
    }
  }
  const targets: PortRef[] = [];
  for (const ref of all.values()) {
    if (movingIds.has(ref.el.id)) continue;
    if (occupiedFixed.has(portKey(ref.end))) continue;
    targets.push(ref);
  }
  let best: SnapCandidate | undefined;
  let bad: SnapCandidate | undefined;
  const prev = opts.prev
    ? (() => {
        const f = all.get(opts.prev!.from);
        const t = all.get(opts.prev!.to);
        return f && t ? { f, t } : null;
      })()
    : null;
  for (const from of moving) {
    for (const to of targets) {
      const d = dist(from, to);
      const ok = compatible(from, to, dict);
      const cand: SnapCandidate = {
        from,
        to,
        dist: d,
        compatible: ok,
        sameMedium: from.port.k === to.port.k,
        dx: delta.x + (to.x - from.x),
        dy: delta.y + (to.y - from.y),
      };
      if (ok) {
        let within = d <= radius;
        // гистерезис: удерживаем ранее выбранную пару чуть дальше радиуса
        if (!within && prev && prev.f.el.id === from.el.id && prev.f.port.id === from.port.id && prev.t.el.id === to.el.id && prev.t.port.id === to.port.id) {
          within = d <= radius + SNAP_HYSTERESIS_PX / Math.max(0.05, zoom);
        }
        if (within) {
          if (
            !best ||
            d < best.dist - 0.5 ||
            (Math.abs(d - best.dist) <= 0.5 && cand.sameMedium && !best.sameMedium)
          )
            best = cand;
        }
      } else if (d <= radius && (!bad || d < bad.dist)) {
        bad = cand;
      }
    }
  }
  return { best, bad: best ? undefined : bad, shift: best ? { x: best.dx, y: best.dy } : delta };
}

/** Страховочные стыки после отпускания: свободные совместимые порты в радиусе ≤ 6 px. */
export function joinClose(doc: Schema, dict: Record<string, Item>, ids: string[]): Schema {
  if (doc.settings.locked.includes('ports')) return doc;
  const inSel = (e: LinkEnd) => ids.includes(e.el);
  const kept = doc.joints.filter((j) => inSel(j.a) === inSel(j.b));
  const occupied = occupiedPorts({ ...doc, joints: kept });
  const ports = [...portsMap(doc, dict).values()];
  const joints: Joint[] = [...kept];
  for (const a of ports) {
    if (!inSel(a.end) || occupied.has(portKey(a.end))) continue;
    const b = ports.find(
      (p) => !inSel(p.end) && !occupied.has(portKey(p.end)) && dist(a, p) <= JOIN_TOLERANCE && compatible(a, p, dict),
    );
    if (b) {
      joints.push({ id: 'j' + Math.random().toString(36).slice(2, 9), a: a.end, b: b.end });
      occupied.add(portKey(a.end));
      occupied.add(portKey(b.end));
    }
  }
  return { ...doc, joints };
}

/** Добавить стык между двумя конкретными портами (после магнитного снапа). */
export function createJoint(doc: Schema, a: LinkEnd, b: LinkEnd): Schema {
  const occupied = occupiedPorts(doc);
  if (occupied.has(portKey(a)) || occupied.has(portKey(b))) return doc;
  return { ...doc, joints: [...doc.joints, { id: 'j' + Math.random().toString(36).slice(2, 9), a, b }] };
}

// ----------------------------- Маршрутизация труб -----------------------------

interface Box {
  l: number;
  r: number;
  t: number;
  b: number;
  id: string;
}

function segIntersects(p: Pt, q: Pt, box: Box): boolean {
  return (
    Math.min(p.x, q.x) < box.r &&
    Math.max(p.x, q.x) > box.l &&
    Math.min(p.y, q.y) < box.b &&
    Math.max(p.y, q.y) > box.t
  );
}

function simplify(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const pt of pts) {
    const last = out[out.length - 1];
    const prev = out[out.length - 2];
    if (last && dist(pt, last) < 0.01) continue;
    if (prev && last && ((pt.x === last.x && last.x === prev.x) || (pt.y === last.y && last.y === prev.y))) out.pop();
    out.push(pt);
  }
  return out;
}

function pathLength(pts: Pt[]): number {
  return pts.reduce((sum, p, i) => sum + (i ? dist(pts[i - 1], p) : 0), 0);
}

function pathToSvg(pts: Pt[]): string {
  const R = 8;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const r1 = Math.min(R, dist(a, b) / 2, dist(b, c) / 2);
    if (r1 < 1) {
      d += ` L${b.x} ${b.y}`;
      continue;
    }
    const p1 = { x: b.x + ((a.x - b.x) / dist(a, b)) * r1, y: b.y + ((a.y - b.y) / dist(a, b)) * r1 };
    const p2 = { x: b.x + ((c.x - b.x) / dist(b, c)) * r1, y: b.y + ((c.y - b.y) / dist(b, c)) * r1 };
    d += ` L${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q${b.x} ${b.y} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${last.x} ${last.y}`;
  return d;
}

function routeLink(a: PortRef, b: PortRef, link: Link, blockers: Box[], placedSegs: { a: Pt; b: Pt }[]): { pts: Pt[]; failed: boolean } {
  // сохранённый план, если валиден
  const plan = link.plan;
  if (
    plan?.length &&
    dist(plan[0], a) < 0.2 &&
    dist(plan[plan.length - 1], b) < 0.2 &&
    plan.every((p, i) => !i || ((plan[i - 1].x === p.x || plan[i - 1].y === p.y) && p.x === p.x)) &&
    plan.every((p, i) => !i || !blockers.some((bx) => bx.id !== a.el.id && bx.id !== b.el.id && segIntersects(plan[i - 1], p, { ...bx, l: bx.l + 2, t: bx.t + 2, r: bx.r - 2, b: bx.b - 2 })))
  ) {
    return { pts: plan, failed: false };
  }
  const pad = 20;
  const rects = new Map(blockers.map((b) => [b.id, b]));
  const startRect = rects.get(a.el.id);
  const endRect = rects.get(b.el.id);
  const edge = (p: PortRef, rect: Box | undefined): Pt => {
    if (!rect) return { x: p.x, y: p.y };
    return {
      x: p.dx === 0 ? p.x : p.dx < 0 ? rect.l : rect.r,
      y: p.dy === 0 ? p.y : p.dy < 0 ? rect.t : rect.b,
    };
  };
  const s = edge(a, startRect);
  const e = edge(b, endRect);
  const S = { x: a.x + a.dx * LEAD, y: a.y + a.dy * LEAD };
  const E = { x: b.x + b.dx * LEAD, y: b.y + b.dy * LEAD };
  const other = blockers.filter((bx) => bx.id !== a.el.id && bx.id !== b.el.id);
  // жёсткое препятствие — чужие корпуса с небольшим зазором (6 px)
  const hard = other.map((bx) => ({ ...bx, l: bx.l - 6, t: bx.t - 6, r: bx.r + 6, b: bx.b + 6 }));

  const candidates: Pt[][] = [];
  const pushZ = (s1: Pt, e1: Pt) => {
    candidates.push([s, S, { x: e1.x, y: S.y }, e1, e]);
    candidates.push([s, S, { x: S.x, y: e1.y }, e1, e]);
  };
  if (S.x === E.x || S.y === E.y) candidates.push([s, S, E, e]);
  pushZ(S, E);
  const offsets = [20, 40, 70, 110, 160];
  const xs = [S.x, E.x];
  const ys = [S.y, E.y];
  for (const o of offsets) {
    xs.push(Math.min(S.x, E.x) - o, Math.max(S.x, E.x) + o);
    ys.push(Math.min(S.y, E.y) - o, Math.max(S.y, E.y) + o);
  }
  // смещения вокруг всех корпусов, включая целевой (порт может смотреть «сквозь» корпус)
  for (const bx of blockers) {
    if (segIntersects(S, E, bx) || segIntersects(a, b, bx) || bx.id === b.el.id || bx.id === a.el.id) {
      xs.push(bx.l - pad - 8, bx.r + pad + 8);
      ys.push(bx.t - pad - 8, bx.b + pad + 8);
    }
  }
  void other;
  for (const x of xs.slice(2)) {
    candidates.push([s, S, { x, y: S.y }, { x, y: E.y }, E, e]);
    candidates.push([s, S, { x, y: E.y }, E, e]);
  }
  for (const y of ys.slice(2)) {
    candidates.push([s, S, { x: S.x, y }, { x: E.x, y }, E, e]);
    candidates.push([s, S, { x: E.x, y }, E, e]);
  }

  let best: Pt[] | undefined;
  let bestScore = Infinity;
  const score = (pts: Pt[]) => {
    let sc = pathLength(pts) + (pts.length - 2) * 22;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      for (const seg of placedSegs) {
        // наложение и близкие параллельные линии
        const sameY = p.y === q.y && seg.a.y === seg.b.y && Math.abs(p.y - seg.a.y) < 10;
        const sameX = p.x === q.x && seg.a.x === seg.b.x && Math.abs(p.x - seg.a.x) < 10;
        if (sameY) {
          const overlap =
            Math.min(Math.max(p.x, q.x), Math.max(seg.a.x, seg.b.x)) - Math.max(Math.min(p.x, q.x), Math.min(seg.a.x, seg.b.x));
          if (overlap > 0) sc += 90 + overlap * 3;
        } else if (sameX) {
          const overlap =
            Math.min(Math.max(p.y, q.y), Math.max(seg.a.y, seg.b.y)) - Math.max(Math.min(p.y, q.y), Math.min(seg.a.y, seg.b.y));
          if (overlap > 0) sc += 90 + overlap * 3;
        } else if (seg.a.y === seg.b.y && p.x === q.x && p.x > Math.min(seg.a.x, seg.b.x) && p.x < Math.max(seg.a.x, seg.b.x) && Math.min(p.y, q.y) < seg.a.y && seg.a.y < Math.max(p.y, q.y)) {
          sc += 160;
        } else if (seg.a.x === seg.b.x && p.y === q.y && p.y > Math.min(seg.a.y, seg.b.y) && p.y < Math.max(seg.a.y, seg.b.y) && Math.min(p.x, q.x) < seg.a.x && seg.a.x < Math.max(p.x, q.x)) {
          sc += 160;
        }
      }
    }
    return sc;
  };

  for (const raw of candidates) {
    const pts = simplify(raw);
    // сегменты не должны идти через чужие корпуса (кроме выхода/входа у своих портов)
    let ok = true;
    for (let i = 1; i < pts.length && ok; i++) {
      const isLeadOut = i === 1;
      const isLeadIn = i === pts.length - 1;
      for (const bx of hard) {
        if (isLeadOut && bx.id === a.el.id) continue;
        if (isLeadIn && bx.id === b.el.id) continue;
        if (segIntersects(pts[i - 1], pts[i], bx)) {
          ok = false;
          break;
        }
      }
    }
    if (!ok) continue;
    const sc = score(pts);
    if (sc < bestScore) {
      best = pts;
      bestScore = sc;
    }
  }
  if (!best) {
    const fallback = simplify([s, S, { x: E.x, y: S.y }, E, e]);
    return { pts: fallback, failed: true };
  }
  return { pts: best, failed: false };
}

/** Трассировка всех связей. Возвращает массив Route в порядке doc.links. */
export function routeAll(doc: Schema, dict: Record<string, Item>, opts: { improve?: boolean } = {}): Route[] {
  const ports = portsMap(doc, dict);
  const rawBoxes: Box[] = doc.elements.map((el) => {
    const r = elementRect(el, dict);
    return { ...r, id: el.id };
  });
  const boxesForRoute: Box[] = rawBoxes;
  // порты порождают «мягкие» корпуса без padding для точных отводов
  const placed: { a: Pt; b: Pt }[] = [];
  const out: Route[] = [];
  const links = [...doc.links].sort((x, y) => x.id.localeCompare(y.id));
  const result = new Map<string, Route>();
  for (const link of links) {
    const a = ports.get(portKey(link.a));
    const b = ports.get(portKey(link.b));
    if (!a || !b) continue;
    // блокеры: исходные корпуса элементов; маршрутизатор сам добавляет зазор для обхода
    const { pts, failed } = routeLink(a, b, link, boxesForRoute, placed);
    const k =
      a.port.k !== 'any'
        ? a.port.k
        : b.port.k !== 'any'
          ? b.port.k
          : link.k || a.el.medium || b.el.medium || 'any';
    const route: Route = {
      l: link,
      k,
      zone: link.zone || a.el.zone || b.el.zone || 0,
      pts,
      failed,
      path: pathToSvg(pts),
      length: Math.round(pathLength(pts) * MM_PER_PX) / 1000,
    };
    result.set(link.id, route);
    for (let i = 1; i < pts.length; i++) placed.push({ a: pts[i - 1], b: pts[i] });
  }
  for (const link of doc.links) {
    const r = result.get(link.id);
    if (r) out.push(r);
  }
  return out;
}

// ----------------------------- Валидатор (11 проверок) -----------------------------

function portDirection(ref: PortRef, dict: Record<string, Item>): string {
  if (ref.port.role) return ref.port.role;
  const roles = getDef(ref.el, dict)?.roles || [];
  if (roles.includes('boiler')) return ref.port.k === 'supply' || ref.port.k === 'hot' ? 'out' : 'in';
  if (roles.includes('radiator') || roles.includes('loop')) return ref.port.k === 'return' ? 'out' : 'in';
  if (roles.includes('basin')) return 'in';
  return '';
}

/** Допустимый DN из числа/диапазона/строки каталога. */
export function parseDn(value: any): { min: number; max: number } | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return { min: value, max: value };
  if (typeof value === 'string') {
    const nums = value.match(/\d+(?:[.,]\d+)?/g)?.map((s) => Number(s.replace(',', '.'))) || [];
    if (!nums.length) return null;
    return { min: Math.min(...nums), max: Math.max(...nums) };
  }
  return null;
}

function elementDn(el: Part, dict: Record<string, Item>): { min: number; max: number } | null {
  const own = parseDn(el.dn);
  const cat = parseDn(getDef(el, dict)?.params?.dn);
  if (own && cat) return { min: Math.min(own.min, cat.min), max: Math.max(own.max, cat.max) };
  return own || cat;
}

/**
 * Полный структурный валидатор схемы: V-01…V-09 + «Нет модели».
 * Тексты и уровни базовых проверок сохранены как в прототипе (inspect).
 */
export function validateScheme(doc: Schema, dict: Record<string, Item>, routes: Route[]): Issue[] {
  const ports = portsMap(doc, dict);
  const issues: Issue[] = [];
  const occupied = occupiedPorts(doc);
  const err = (id: string, code: string, message: string, target: Issue['target'] = { kind: 'el', id }) =>
    issues.push({ id, code, level: 'error', message, target });
  const warn = (id: string, code: string, message: string, target: Issue['target'] = { kind: 'el', id }) =>
    issues.push({ id, code, level: 'warn', message, target });

  // V-02 среды и V-04 роли на связях и стыках
  for (const conn of [...doc.links, ...doc.joints]) {
    const a = ports.get(portKey(conn.a));
    const b = ports.get(portKey(conn.b));
    const kind = doc.links.includes(conn as Link) ? 'link' : 'joint';
    if (!a || !b) {
      err(conn.a.el, 'V-02', 'Порт не найден', { kind: 'el', id: conn.a.el });
      continue;
    }
    if (!compatible(a, b, dict)) {
      err(a.el.id, 'V-02', 'Несовместимые среды', { kind, id: conn.id });
      continue;
    }
    const da = portDirection(a, dict);
    const db = portDirection(b, dict);
    if (da && da === db) warn(a.el.id, 'V-04', 'Несовместимые роли портов', { kind, id: conn.id });
  }

  // V-03 несовпадение DN на стыках
  for (const j of doc.joints) {
    const a = ports.get(portKey(j.a));
    const b = ports.get(portKey(j.b));
    if (!a || !b) continue;
    const dna = elementDn(a.el, dict);
    const dnb = elementDn(b.el, dict);
    if (dna && dnb && (dna.max < dnb.min || dnb.max < dna.min)) {
      warn(a.el.id, 'V-03', `Несовпадение Ду на стыке: ${a.el.dn} → ${b.el.dn}`, { kind: 'joint', id: j.id });
    }
  }

  // V-05 газ через водяной узел
  const gasNeighbours = new Map<string, boolean>();
  const waterNeighbours = new Map<string, boolean>();
  const mark = (map: Map<string, boolean>, id: string) => map.set(id, true);
  for (const conn of [...doc.links, ...doc.joints]) {
    const a = ports.get(portKey(conn.a));
    const b = ports.get(portKey(conn.b));
    if (!a || !b) continue;
    const pair: [PortRef, PortRef][] = [[a, b], [b, a]];
    for (const [self, other] of pair) {
      if (other.port.k === 'gas') mark(gasNeighbours, self.el.id);
      if (['supply', 'return', 'cold', 'hot'].includes(other.port.k)) mark(waterNeighbours, self.el.id);
    }
  }
  for (const el of doc.elements) {
    const def = getDef(el, dict);
    if (!def) continue;
    const roles = def.roles || [];
    const allowed = roles.includes('boiler') || roles.includes('heatpump') || def.id === 'gas_supply_connection' || def.id.startsWith('boiler_');
    if (!allowed && gasNeighbours.has(el.id) && waterNeighbours.has(el.id)) {
      err(el.id, 'V-05', 'Газ через водяной узел', { kind: 'el', id: el.id });
    }
  }

  // V-01/V-06/V-07/V-08 по элементам
  for (const el of doc.elements) {
    const def = getDef(el, dict);
    if (!def) {
      err(el.id, 'V-00', 'Нет модели', { kind: 'el', id: el.id });
      continue;
    }
    const free = def.ports.filter((p) => !p.opt && !occupied.has(el.id + '@' + p.id));
    const has = (k: string) => def.ports.some((p) => p.k === k && occupied.has(el.id + '@' + p.id));
    const freeGas = free.some((p) => p.k === 'gas');
    const freeReturn = free.some((p) => p.k === 'return');
    if (freeGas) err(el.id, 'V-07', 'Газ не подключён', { kind: 'el', id: el.id });
    if (freeReturn && has('supply')) err(el.id, 'V-06', 'Нет обратки', { kind: 'el', id: el.id });
    const otherFree = free.filter((p) => p.k !== 'gas' && !(p.k === 'return' && has('supply')));
    if (otherFree.length) {
      const deadEnd = def.ports.length > 1 && def.ports.length - free.length === 1;
      if (deadEnd) warn(el.id, 'V-08', 'Тупик', { kind: 'el', id: el.id });
      else warn(el.id, 'V-01', `Свободный порт: порт ${otherFree[0].id} (${otherFree[0].k}) не подключён`, { kind: 'el', id: el.id });
    }
    // V-06 обратная сторона: подача без обратки при свободном supply и подключённом return
    if (!has('supply') && has('return') && def.ports.some((p) => p.k === 'supply')) {
      const freeSupply = free.some((p) => p.k === 'supply');
      if (freeSupply) err(el.id, 'V-06', 'Подача без обратки', { kind: 'el', id: el.id });
    }
  }

  // V-09 неудавшиеся трассы
  for (const r of routes) {
    if (r.failed) err(r.l.a.el, 'V-09', 'Не удалось обойти корпус', { kind: 'link', id: r.l.id });
  }
  return issues;
}

export function issueCounts(issues: Issue[]) {
  let errors = 0;
  let warns = 0;
  for (const i of issues) {
    if (i.level === 'error') errors++;
    else warns++;
  }
  return { errors, warns };
}

export function issuesByElement(issues: Issue[]): Map<string, Issue[]> {
  const map = new Map<string, Issue[]>();
  for (const i of issues) {
    const id = i.target?.id || i.id;
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(i);
  }
  return map;
}
