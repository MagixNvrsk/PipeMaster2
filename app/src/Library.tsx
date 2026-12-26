import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Plus, Trash2, Copy, ChevronLeft, ChevronRight, Check, AlertTriangle, Pencil, Download, Upload, RotateCcw } from 'lucide-react';
import { useApp } from './state';
import { Preview, ShapeView } from './ui';
import { download, openJson, validateItem } from './model';
import type { Item, Port, Shape } from './types';

const SHAPE_DEFAULTS: Record<string, Shape> = {
  rect: { type: 'rect', x: 12, y: 12, w: 42, h: 30, rx: 3, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1 },
  circle: { type: 'circle', x: 22, y: 22, w: 30, h: 30, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 1 },
  ellipse: { type: 'ellipse', x: 10, y: 20, w: 50, h: 30, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1 },
  line: { type: 'line', x: 10, y: 10, w: 42, h: 0, stroke: '#c9d4de', sw: 2 },
  path: { type: 'path', x: 0, y: 0, w: 42, h: 42, d: 'M12 12 L42 12 L42 42', fill: 'none', stroke: '#c9d4de', sw: 2 },
  text: { type: 'text', x: 10, y: 10, w: 52, h: 14, text: 'Текст', size: 11, fill: '#e8edf2', stroke: 'none', sw: 0 },
};

function makeNewItem(): Item {
  return {
    id: 'custom_' + Math.random().toString(36).slice(2, 8),
    name: 'Новый компонент',
    category: 'other',
    cls: 'модель',
    w: 80,
    h: 80,
    shapes: [{ ...SHAPE_DEFAULTS.rect, x: 8, y: 8, w: 64, h: 64 }],
    ports: [
      { id: 'a', k: 'any', x: 0, y: 40 },
      { id: 'b', k: 'any', x: 80, y: 40 },
    ],
    roles: [],
    params: { dn: 20 },
    note: '',
    hidden: false,
  };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function portValid(item: Item, p: Port) {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= item.w && p.y <= item.h;
}

type ShapeHandle = 'nw' | 'ne' | 'sw' | 'se';
type ShapeDrag =
  | { kind: 'port'; id: string }
  | { kind: 'move'; idx: number; start: { x: number; y: number }; orig: Shape }
  | { kind: 'resize'; idx: number; handle: ShapeHandle; orig: Shape }
  | { kind: 'line'; idx: number; end: 0 | 1; orig: Shape };

const shapeCenter = (s: Shape) => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });
const rotPt = (p: { x: number; y: number }, c: { x: number; y: number }, deg: number) => {
  if (!deg) return { x: p.x, y: p.y };
  const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
};
const rotVec = (v: { x: number; y: number }, deg: number) => {
  if (!deg) return v;
  const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
  return { x: v.x * cs - v.y * sn, y: v.x * sn + v.y * cs };
};
const snapVal = (v: number, altKey: boolean) => {
  const step = altKey ? 0.1 : 0.5;
  return Math.round(v / step) * step;
};
// Изменение размера за уголок: противоположный уголок остаётся на месте в мировых координатах (с учётом поворота).
const resizeShape = (orig: Shape, handle: ShapeHandle, pt: { x: number; y: number }, altKey: boolean): Partial<Shape> => {
  const rot = orig.rot || 0;
  const c0 = shapeCenter(orig);
  const pLocal = rotPt(pt, c0, -rot);
  const left = orig.x, top = orig.y, right = orig.x + orig.w, bottom = orig.y + orig.h;
  let l = left, t = top, r = right, b = bottom;
  if (handle === 'nw') { l = Math.min(pLocal.x, right - 2); t = Math.min(pLocal.y, bottom - 2); }
  else if (handle === 'ne') { r = Math.max(pLocal.x, left + 2); t = Math.min(pLocal.y, bottom - 2); }
  else if (handle === 'sw') { l = Math.min(pLocal.x, right - 2); b = Math.max(pLocal.y, top + 2); }
  else { r = Math.max(pLocal.x, left + 2); b = Math.max(pLocal.y, top + 2); }
  const w = r - l, h = b - t;
  const fixedLocal = {
    x: handle === 'nw' || handle === 'sw' ? right : left,
    y: handle === 'nw' || handle === 'ne' ? bottom : top,
  };
  const fixedWorld = rotPt(fixedLocal, c0, rot);
  const ncLocal = { x: (l + r) / 2, y: (t + b) / 2 };
  const rv = rotVec({ x: fixedLocal.x - ncLocal.x, y: fixedLocal.y - ncLocal.y }, rot);
  const newCenter = { x: fixedWorld.x - rv.x, y: fixedWorld.y - rv.y };
  return {
    x: snapVal(newCenter.x - w / 2, altKey),
    y: snapVal(newCenter.y - h / 2, altKey),
    w: Math.max(2, snapVal(w, altKey)),
    h: Math.max(2, snapVal(h, altKey)),
  };
};
// Перетаскивание конца линии: второй конец остаётся на месте в мировых координатах.
const dragLineEnd = (orig: Shape, end: 0 | 1, pt: { x: number; y: number }, altKey: boolean): Partial<Shape> => {
  const rot = orig.rot || 0;
  const c0 = shapeCenter(orig);
  const p = rotPt(pt, c0, -rot);
  const A = { x: orig.x, y: orig.y };
  const B = { x: orig.x + orig.w, y: orig.y + orig.h };
  const fixed = end === 0 ? { x: B.x, y: B.y } : { x: A.x, y: A.y };
  if (end === 0) { A.x = p.x; A.y = p.y; } else { B.x = p.x; B.y = p.y; }
  const w = B.x - A.x, h = B.y - A.y;
  const fixedWorld = rotPt(fixed, c0, rot);
  const ncLocal = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const rv = rotVec({ x: fixed.x - ncLocal.x, y: fixed.y - ncLocal.y }, rot);
  const newCenter = { x: fixedWorld.x - rv.x, y: fixedWorld.y - rv.y };
  return {
    x: snapVal(newCenter.x - w / 2, altKey),
    y: snapVal(newCenter.y - h / 2, altKey),
    w: snapVal(w, altKey),
    h: snapVal(h, altKey),
  };
};

function EditPreview({ item, selPort, selShape, editable, onSelectPort, onSelectShape, onMovePort, onChangeShape, mediaColor, mediaName }: {
  item: Item;
  selPort: string | null;
  selShape: number | null;
  editable: boolean;
  onSelectPort: (id: string) => void;
  onSelectShape: (idx: number | null) => void;
  onMovePort: (id: string, x: number, y: number) => void;
  onChangeShape: (idx: number, patch: Partial<Shape>) => void;
  mediaColor: (k: string) => string;
  mediaName: (k: string) => string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<ShapeDrag | null>(null);
  const pad = 26;
  const vbW = item.w + pad * 2, vbH = item.h + pad * 2;
  const toLocal = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    const sc = Math.min(r.width / vbW, r.height / vbH);
    const offX = (r.width - vbW * sc) / 2, offY = (r.height - vbH * sc) / 2;
    return { x: (e.clientX - r.left - offX) / sc - pad, y: (e.clientY - r.top - offY) / sc - pad };
  };
  const snapEdge = (x: number, y: number) => {
    const th = 7;
    let sx = Math.min(Math.max(x, 0), item.w), sy = Math.min(Math.max(y, 0), item.h);
    if (Math.abs(sx) < th) sx = 0;
    if (Math.abs(sx - item.w) < th) sx = item.w;
    if (Math.abs(sy) < th) sy = 0;
    if (Math.abs(sy - item.h) < th) sy = item.h;
    return { x: Math.round(sx * 10) / 10, y: Math.round(sy * 10) / 10 };
  };
  const capture = (e: React.PointerEvent) => {
    try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const beginShape = (e: React.PointerEvent, idx: number, s: Shape) => {
    if (!editable) return;
    e.stopPropagation();
    onSelectShape(idx);
    dragRef.current = { kind: 'move', idx, start: toLocal(e), orig: { ...s } };
    capture(e);
  };
  const beginHandle = (e: React.PointerEvent, st: ShapeDrag) => {
    if (!editable) return;
    e.stopPropagation();
    dragRef.current = st;
    capture(e);
  };
  const baseR = Math.max(3.5, Math.min(9, Math.min(item.w, item.h) * 0.035));
  const handleR = Math.max(3.5, Math.min(7, Math.min(item.w, item.h) * 0.028));
  const sel = editable && selShape != null ? item.shapes[selShape] : null;
  const selC = sel ? shapeCenter(sel) : null;
  return (
    <svg
      ref={svgRef}
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ width: '100%', height: '100%', touchAction: 'none', userSelect: 'none' }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d) return;
        const pt = toLocal(e);
        if (d.kind === 'port') {
          const snapped = e.altKey ? { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 } : snapEdge(pt.x, pt.y);
          onMovePort(d.id, snapped.x, snapped.y);
        } else if (d.kind === 'move') {
          let dx = pt.x - d.start.x, dy = pt.y - d.start.y;
          if (e.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
          onChangeShape(d.idx, { x: snapVal(d.orig.x + dx, e.altKey), y: snapVal(d.orig.y + dy, e.altKey) });
        } else if (d.kind === 'resize') {
          onChangeShape(d.idx, resizeShape(d.orig, d.handle, pt, e.altKey));
        } else if (d.kind === 'line') {
          onChangeShape(d.idx, dragLineEnd(d.orig, d.end, pt, e.altKey));
        }
      }}
      onPointerUp={() => { dragRef.current = null; }}
      onPointerCancel={() => { dragRef.current = null; }}
    >
      <rect x={0} y={0} width={item.w} height={item.h} fill="var(--card, #252f3b)" stroke="var(--line, #35414e)" strokeWidth={1} strokeDasharray="4 3" rx={3} onPointerDown={() => { if (editable) onSelectShape(null); }} />
      {item.shapes.map((s, i) => (
        <g key={'sh' + i} onPointerDown={(e) => beginShape(e, i, s)} style={{ cursor: editable ? 'move' : 'default' }}>
          {editable && s.type === 'line' && (
            <line
              x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h}
              stroke="transparent" strokeWidth={Math.max(10, (s.sw || 1) + 8)}
              transform={s.rot ? `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})` : undefined}
            />
          )}
          <ShapeView s={s} />
        </g>
      ))}
      {sel && selC && (() => {
        const rot = sel.rot || 0;
        if (sel.type === 'line') {
          const p0 = rotPt({ x: sel.x, y: sel.y }, selC, rot);
          const p1 = rotPt({ x: sel.x + sel.w, y: sel.y + sel.h }, selC, rot);
          return (
            <g>
              <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="var(--accent, #75d78c)" strokeDasharray="4 3" strokeWidth={1} pointerEvents="none" />
              {[p0, p1].map((p, k) => (
                <circle key={'lh' + k} cx={p.x} cy={p.y} r={handleR} fill="#fff" stroke="var(--accent, #75d78c)" strokeWidth={1.6} style={{ cursor: 'grab' }}
                  onPointerDown={(e) => beginHandle(e, { kind: 'line', idx: selShape!, end: k as 0 | 1, orig: { ...sel } })} />
              ))}
            </g>
          );
        }
        const canResize = sel.type === 'rect' || sel.type === 'circle' || sel.type === 'ellipse';
        const corners: { h: ShapeHandle; x: number; y: number }[] = [
          { h: 'nw', x: sel.x, y: sel.y }, { h: 'ne', x: sel.x + sel.w, y: sel.y },
          { h: 'sw', x: sel.x, y: sel.y + sel.h }, { h: 'se', x: sel.x + sel.w, y: sel.y + sel.h },
        ];
        return (
          <g>
            <rect
              x={sel.x} y={sel.y} width={Math.max(0, sel.w)} height={Math.max(0, sel.h)} fill="none"
              stroke="var(--accent, #75d78c)" strokeDasharray="4 3" strokeWidth={1} pointerEvents="none"
              transform={rot ? `rotate(${rot} ${selC.x} ${selC.y})` : undefined}
            />
            {canResize && corners.map((k) => {
              const p = rotPt(k, selC, rot);
              return (
                <rect
                  key={k.h} x={p.x - handleR} y={p.y - handleR} width={handleR * 2} height={handleR * 2} rx={1.5}
                  fill="#fff" stroke="var(--accent, #75d78c)" strokeWidth={1.4}
                  style={{ cursor: k.h === 'nw' || k.h === 'se' ? 'nwse-resize' : 'nesw-resize' }}
                  onPointerDown={(e) => beginHandle(e, { kind: 'resize', idx: selShape!, handle: k.h, orig: { ...sel } })}
                />
              );
            })}
          </g>
        );
      })()}
      {item.ports.map((p) => {
        const valid = portValid(item, p);
        const selected = selPort === p.id;
        const color = mediaColor(p.k);
        return (
          <g key={p.id}>
            {selected && <circle cx={p.x} cy={p.y} r={baseR * 2.4} fill={color} opacity={0.22} />}
            <circle
              cx={p.x}
              cy={p.y}
              r={baseR * (selected ? 1.25 : 1)}
              fill={valid ? color : '#ef6b5f'}
              stroke={selected ? '#fff' : valid ? '#0c141b' : '#ffb3ab'}
              strokeWidth={selected ? 2.4 : 1.2}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectPort(p.id);
                dragRef.current = { kind: 'port', id: p.id };
                try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
              }}
            >
              <title>{`${p.id} — ${mediaName(p.k)} (${p.x}; ${p.y})${valid ? '' : ' · вне корпуса!'}`}</title>
            </circle>
            {(selected || !valid) && (
              <text x={p.x + baseR + 5} y={p.y - baseR - 2} fontSize={Math.max(11, item.w / 22)} fill={valid ? 'var(--text, #e8edf2)' : '#ef6b5f'} fontFamily="Inter, sans-serif" pointerEvents="none">
                {p.id} — {mediaName(p.k)}{!valid ? ' ⚠' : ''}
              </text>
            )}
          </g>
        );
      })}
      {!item.ports.length && (
        <text x={item.w / 2} y={item.h / 2 + 4} textAnchor="middle" fontSize={Math.max(12, item.w / 20)} fill="var(--secondary, #8a99aa)">Нет портов — добавьте на вкладке «Порты»</text>
      )}
    </svg>
  );
}

export function CatalogEditor() {
  const app = useApp();
  const open = app.catEdit.open;
  const itemId = app.catEdit.itemId;
  const { cfg, catalog, dict, mediaColor, mediaName } = app;
  const [draft, setDraft] = useState<Item>(() => makeNewItem());
  const [orig, setOrig] = useState<Item | null>(null);
  const [tab, setTab] = useState<'preview' | 'shapes' | 'ports' | 'params'>('params');
  const [filter, setFilter] = useState('');
  const [scope, setScope] = useState<'all' | 'visible' | 'hidden'>('all');
  const [selShape, setSelShape] = useState<number | null>(null);
  const [selPort, setSelPort] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [paramsText, setParamsText] = useState('{}');
  const [scaleAsk, setScaleAsk] = useState<{ oldW: number; oldH: number } | null>(null);

  const loadItem = (it: Item | null) => {
    const d = it ? clone(it) : makeNewItem();
    setDraft(d);
    setOrig(it ? clone(it) : null);
    setParamsText(JSON.stringify(d.params || {}, null, 2));
    setSelShape(null);
    setSelPort(d.ports[0]?.id || null);
    setError('');
    setScaleAsk(null);
    setTab(it ? 'params' : 'ports');
  };

  useEffect(() => {
    if (!open) return;
    if (itemId === 'new') loadItem(null);
    else if (itemId) {
      const it = catalog.find((i) => i.id === itemId);
      loadItem(it || null);
    } else {
      const first = catalog.find((i) => !i.hidden) || catalog[0] || null;
      loadItem(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, itemId]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(orig), [draft, orig]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest('input,textarea,select')) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty]);

  const filtered = useMemo(() => {
    const s = filter.trim().toLowerCase();
    return catalog.filter((i) => {
      if (scope === 'visible' && i.hidden) return false;
      if (scope === 'hidden' && !i.hidden) return false;
      if (s && !(i.name + ' ' + i.id + ' ' + i.note).toLowerCase().includes(s)) return false;
      return true;
    });
  }, [catalog, filter, scope]);

  if (!open) return null;

  const close = () => {
    if (dirty && !window.confirm('Есть несохранённые изменения позиции. Закрыть редактор?')) return;
    app.closeCatalog();
  };
  const setField = <K extends keyof Item>(key: K, value: Item[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setShape = (idx: number, patch: Partial<Shape>) => setDraft((d) => ({ ...d, shapes: d.shapes.map((s, i) => (i === idx ? { ...s, ...patch } : s)) }));
  const addShape = (type: string) => {
    setDraft((d) => ({ ...d, shapes: [...d.shapes, { ...SHAPE_DEFAULTS[type], x: Math.round(d.w * 0.15), y: Math.round(d.h * 0.2), w: type === 'line' ? Math.round(d.w * 0.5) : Math.max(10, Math.round(d.w * 0.35)), h: type === 'line' ? 0 : Math.max(10, Math.round(d.h * 0.3)) }] }));
    setSelShape(draft.shapes.length);
    setTab('shapes');
  };
  const removeShape = (idx: number) => {
    setDraft((d) => ({ ...d, shapes: d.shapes.filter((_, i) => i !== idx) }));
    setSelShape(null);
  };
  const dupShape = (idx: number) => {
    setDraft((d) => {
      const s = { ...clone(d.shapes[idx]), x: d.shapes[idx].x + 6, y: d.shapes[idx].y + 6 };
      const shapes = [...d.shapes];
      shapes.splice(idx + 1, 0, s);
      return { ...d, shapes };
    });
    setSelShape(idx + 1);
  };
  const setPort = (id: string, patch: Partial<Port>) => setDraft((d) => ({ ...d, ports: d.ports.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const addPort = () => {
    setDraft((d) => {
      let n = d.ports.length + 1;
      while (d.ports.some((p) => p.id === 'p' + n)) n++;
      const id = 'p' + n;
      const port: Port = { id, k: 'any', x: d.w, y: Math.round(d.h / 2) };
      setSelPort(id);
      return { ...d, ports: [...d.ports, port] };
    });
    setTab('ports');
  };
  const removePort = (id: string) => {
    setDraft((d) => ({ ...d, ports: d.ports.filter((p) => p.id !== id) }));
    if (selPort === id) setSelPort(null);
  };
  const renamePort = (oldId: string, newId: string) => {
    if (!newId.trim() || draft.ports.some((p) => p.id === newId && p.id !== oldId)) return;
    setDraft((d) => ({ ...d, ports: d.ports.map((p) => (p.id === oldId ? { ...p, id: newId } : p)) }));
    setSelPort(newId);
  };

  const changeSize = (key: 'w' | 'h', value: number) => {
    const v = Math.max(1, Math.round(value));
    if (!Number.isFinite(v) || v === draft[key]) return;
    if ((draft.shapes.length || draft.ports.length) && !scaleAsk) {
      setScaleAsk({ oldW: draft.w, oldH: draft.h });
      setField(key, v);
      return;
    }
    setField(key, v);
  };
  const applyScale = () => {
    const oldW = scaleAsk?.oldW || draft.w, oldH = scaleAsk?.oldH || draft.h;
    const rx = draft.w / oldW, ry = draft.h / oldH;
    setDraft((d) => ({
      ...d,
      shapes: d.shapes.map((s) => ({ ...s, x: Math.round(s.x * rx * 10) / 10, y: Math.round(s.y * ry * 10) / 10, w: Math.round(s.w * rx * 10) / 10, h: Math.round(s.h * ry * 10) / 10 })),
      ports: d.ports.map((p) => ({ ...p, x: Math.round(p.x * rx * 10) / 10, y: Math.round(p.y * ry * 10) / 10 })),
    }));
    setScaleAsk(null);
  };

  const save = () => {
    let next = clone(draft);
    if (tab === 'params' || true) {
      try {
        const parsed = JSON.parse(paramsText || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('params должен быть объектом');
        next = { ...next, params: parsed };
      } catch (e: any) {
        setError('params JSON: ' + e.message);
        app.toast('params JSON: ' + e.message, 'error');
        return;
      }
    }
    try {
      validateItem(next, cfg);
    } catch (e: any) {
      setError(e.message);
      app.toast('Проверьте позицию: ' + e.message, 'error');
      return;
    }
    const res = app.saveItem(next);
    setOrig(clone(next));
    setDraft(clone(next));
    setError('');
    setScaleAsk(null);
    void res;
  };

  const exportCatalog = () => {
    download('pm2_catalog.json', JSON.stringify(catalog, null, 2));
    app.toast('Каталог экспортирован: pm2_catalog.json');
  };
  const importCatalog = () => {
    openJson((data) => {
      try {
        const items = Array.isArray(data) ? data : Array.isArray(data?.catalog) ? data.catalog : null;
        if (!items) throw new Error('В файле нет массива позиций каталога');
        app.importCatalog(items);
        const it = items.find((x: Item) => x.id === draft.id);
        if (it) loadItem(it);
      } catch (e: any) { app.toast(e.message, 'error'); }
    }, (msg) => app.toast(msg, 'error'));
  };
  const resetCatalog = () => {
    if (window.confirm('Сбросить локальный каталог к эталону? Пользовательские позиции и правки будут удалены.')) {
      app.resetCatalog();
      const first = cfg.catalog.find((i) => !i.hidden) || null;
      loadItem(first);
    }
  };

  const invalidPorts = draft.ports.filter((p) => !portValid(draft, p));
  const shape = selShape != null ? draft.shapes[selShape] : null;
  const port = draft.ports.find((p) => p.id === selPort) || null;
  const rolesText = draft.roles.join(', ');
  const categories = cfg.categories;

  return (
    <div className="editor" role="dialog" aria-modal="true" aria-label="Редактор каталога">
      <div className="editor-head">
        <button className="btn sm" onClick={close}><ChevronLeft size={14} /> К списку</button>
        <Preview item={draft} width={36} height={40} mediaColor={mediaColor} />
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{draft.name || 'Без названия'}</strong>
          <span className="muted small">{draft.id} · {draft.cls} · {draft.w}×{draft.h}{dirty ? ' · изменено' : ''}</span>
        </div>
        <span className="spacer" />
        <button className="btn sm" onClick={() => { if (!dirty || window.confirm('Отменить несохранённые изменения позиции?')) loadItem(orig || (itemId && itemId !== 'new' ? dict[itemId] || null : null)); }} title="Отменить изменения текущей позиции"><RotateCcw size={13} /> Сбросить изменения</button>
        <button className="btn sm" onClick={exportCatalog} title="Экспорт каталога JSON"><Download size={13} /> Экспорт</button>
        <button className="btn sm" onClick={importCatalog} title="Импорт каталога JSON"><Upload size={13} /> Импорт</button>
        <button className="btn primary" onClick={save} title="Проверить и сохранить позицию"><Check size={15} /> Сохранить</button>
        <button className="icon-btn" onClick={close} title="Закрыть редактор каталога" aria-label="Закрыть"><X size={17} /></button>
      </div>
      {error && <div className="editor-error" style={{ color: 'var(--red, #ef6b5f)', padding: '6px 16px', background: 'var(--panel)', borderBottom: '1px solid var(--line)', fontSize: 12 }}>⚠ {error}</div>}
      <div className="editor-body">
        <div className="editor-list">
          <div className="cat-tools" style={{ display: 'grid', gap: 6 }}>
            <label className="find"><Pencil size={13} style={{ opacity: 0.5 }} /><input placeholder="Поиск позиции…" value={filter} onChange={(e) => setFilter(e.target.value)} /></label>
            <div className="row3">
              {(['all', 'visible', 'hidden'] as const).map((s) => (
                <button key={s} className={'btn sm' + (scope === s ? ' primary' : ' outline')} onClick={() => setScope(s)}>{s === 'all' ? 'Все' : s === 'visible' ? 'Видимые' : 'Скрытые'}</button>
              ))}
            </div>
            <button className="btn sm" onClick={() => loadItem(null)}><Plus size={13} /> Новая позиция</button>
          </div>
          <div className="cat-list">
            {filtered.map((it) => (
              <div
                key={it.id}
                className={'catalog-item' + (draft.id === it.id && itemId !== 'new' ? ' active' : '')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { if (!dirty || window.confirm('Отменить несохранённые изменения текущей позиции?')) loadItem(it); }}
              >
                <Preview item={it} width={34} height={38} mediaColor={mediaColor} />
                <span className="meta">
                  <strong>{it.name}</strong>
                  <small>{it.id}{it.hidden ? ' · скрыта' : ''}</small>
                </span>
              </div>
            ))}
            {!filtered.length && <div className="muted small" style={{ padding: 10 }}>Позиции не найдены</div>}
          </div>
          <div className="catalog-foot">
            <button className="btn sm danger" onClick={resetCatalog} title="Вернуть эталонный каталог">Сбросить каталог к эталону</button>
          </div>
        </div>

        <div className="editor-core">
          <div className="tabs" style={{ gap: 0, height: 46 }}>
            {(['preview', 'shapes', 'ports', 'params'] as const).map((t) => (
              <button key={t} className={'nav-tab' + (tab === t ? ' active' : '')} onClick={() => setTab(t)} style={{ fontSize: 12 }}>
                {t === 'preview' ? 'Превью' : t === 'shapes' ? 'Фигуры' : t === 'ports' ? `Порты (${draft.ports.length})` : 'Параметры'}
              </button>
            ))}
            <span className="spacer" />
            {invalidPorts.length > 0 && <span className="pill fail" style={{ marginRight: 10 }}>Портов вне корпуса: {invalidPorts.length}</span>}
            {scaleAsk && (
              <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginRight: 10 }}>
                <span className="small" style={{ color: 'var(--yellow, #e7c04a)' }}>Изменились габариты. Масштабировать фигуры и порты?</span>
                <button className="btn sm primary" onClick={applyScale}>Да</button>
                <button className="btn sm" onClick={() => setScaleAsk(null)}>Нет</button>
              </span>
            )}
          </div>

          {tab === 'params' ? (
            <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
              <div className="card" style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 4 }}>
                <div className="grid2">
                  <label className="field"><span>Название</span><input value={draft.name} onChange={(e) => setField('name', e.target.value)} /></label>
                  <label className="field"><span>ID {orig ? '(только чтение)' : ''}</span><input value={draft.id} readOnly={!!orig} onChange={(e) => setField('id', e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))} /></label>
                </div>
                <div className="grid3">
                  <label className="field"><span>Категория</span><select value={draft.category} onChange={(e) => setField('category', e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                  <label className="field"><span>Класс</span><select value={draft.cls} onChange={(e) => setField('cls', e.target.value)}>{['модель', 'символ', 'трасса'].map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                  <label className="field"><span>Скрыть в каталоге</span><select value={draft.hidden ? '1' : '0'} onChange={(e) => setField('hidden', e.target.value === '1')}><option value="0">видимая</option><option value="1">скрытая</option></select></label>
                </div>
                <div className="grid2">
                  <label className="field"><span>Ширина, px</span><input type="number" value={draft.w} onChange={(e) => changeSize('w', Number(e.target.value))} /></label>
                  <label className="field"><span>Высота, px</span><input type="number" value={draft.h} onChange={(e) => changeSize('h', Number(e.target.value))} /></label>
                </div>
                <label className="field"><span>Роли (через запятую) — например, boiler, pump, manifold</span><input value={rolesText} onChange={(e) => setField('roles', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
                <label className="field"><span>Примечание</span><input value={draft.note} onChange={(e) => setField('note', e.target.value)} /></label>
                <label className="field"><span>Альтернативы (id через запятую)</span><input value={(draft.alternatives || []).join(', ')} onChange={(e) => setField('alternatives', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
                <label className="field">
                  <span>Параметры (params JSON) — dn, power, outlets, length, step, flow, volume, dP_kPa …</span>
                  <textarea rows={8} className="mono" value={paramsText} onChange={(e) => { setParamsText(e.target.value); setError(''); try { const p = JSON.parse(e.target.value || '{}'); if (p && typeof p === 'object' && !Array.isArray(p)) setDraft((d) => ({ ...d, params: p })); } catch { /* покажем ошибку при сохранении */ } }} />
                </label>
                <div className="muted small">Изменения сразу видны в превью и миниатюрах. После «Сохранить» затронутые элементы схемы подсветятся, связи перепривяжутся.</div>
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
              {tab === 'shapes' && (
                <div style={{ width: 168, flex: 'none', borderRight: '1px solid var(--line)', overflowY: 'auto', padding: 8, background: 'var(--panel)' }}>
                  <div className="muted small" style={{ marginBottom: 6 }}>Фигуры ({draft.shapes.length})</div>
                  {draft.shapes.map((s, i) => (
                    <div key={i} className={'port-row' + (selShape === i ? ' active' : '')} onClick={() => setSelShape(i)}>
                      <span className="nm">{i + 1}. {s.type}{s.text ? ` «${s.text}»` : ''}</span>
                    </div>
                  ))}
                  <div className="muted small" style={{ margin: '10px 0 4px' }}>Добавить</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                    {['rect', 'circle', 'ellipse', 'line', 'path', 'text'].map((t) => <button key={t} className="btn sm outline" onClick={() => addShape(t)}>+ {t}</button>)}
                  </div>
                </div>
              )}
              {tab === 'ports' && (
                <div style={{ width: 214, flex: 'none', borderRight: '1px solid var(--line)', overflowY: 'auto', padding: 8, background: 'var(--panel)' }}>
                  <div className="muted small" style={{ marginBottom: 6 }}>Порты ({draft.ports.length}) — нажмите, чтобы выбрать; перетаскивайте на превью</div>
                  {draft.ports.map((p) => {
                    const valid = portValid(draft, p);
                    return (
                      <div key={p.id} className={'port-row' + (selPort === p.id ? ' active' : '')} onClick={() => setSelPort(p.id)} title={`${p.id} — ${mediaName(p.k)}`}>
                        <i className="dot" style={{ background: mediaColor(p.k) }} />
                        <span className="nm">{p.id} — {mediaName(p.k)}</span>
                        {!valid && <span className="bad">вне</span>}
                      </div>
                    );
                  })}
                  <button className="btn sm" style={{ marginTop: 8, width: '100%' }} onClick={addPort}><Plus size={13} /> Добавить порт</button>
                  <div className="muted small" style={{ marginTop: 8 }}>Подсказка: Alt — без привязки к границе; порт вне корпуса подсвечивается красным.</div>
                </div>
              )}
              <div className="edit-canvas" style={{ padding: 10 }}>
                <EditPreview
                  item={draft}
                  selPort={tab === 'ports' ? selPort : null}
                  selShape={tab === 'ports' ? null : selShape}
                  editable={tab !== 'ports'}
                  onSelectPort={(id) => { setSelPort(id); setTab('ports'); }}
                  onSelectShape={(i) => setSelShape(i)}
                  onMovePort={(id, x, y) => setPort(id, { x, y })}
                  onChangeShape={(idx, patch) => setShape(idx, patch)}
                  mediaColor={mediaColor}
                  mediaName={mediaName}
                />
                {tab === 'preview' && (
                  <div style={{ position: 'absolute', left: 10, top: 8 }} className="muted small">
                    Живое превью 1× · {draft.w}×{draft.h} · {draft.shapes.length} фигур · {draft.ports.length} портов{invalidPorts.length ? ` · портов вне корпуса: ${invalidPorts.length}` : ''} · тяните фигуру, за уголки — размер (Alt — точнее, Shift — по оси)
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="editor-props">
          {tab === 'params' && (
            <>
              <div className="section-title">Проверка позиции</div>
              <div className="muted small" style={{ marginBottom: 10 }}>validateItem проверяет ID, название, категорию, класс, размеры, фигуры, порты в границах корпуса, среды, цвета, params.</div>
              <div className="metric">Порты в границах <strong style={{ color: invalidPorts.length ? 'var(--red, #ef6b5f)' : undefined }}>{invalidPorts.length ? `нет (${invalidPorts.length})` : 'да'}</strong></div>
              <div className="metric">Фигуры <strong>{draft.shapes.length}</strong></div>
              <div className="metric">Роли <strong>{draft.roles.length || '—'}</strong></div>
              {draft.params?.outlets != null && <div className="metric">outlets <strong>{String(draft.params.outlets)}</strong></div>}
              {invalidPorts.length > 0 && (
                <div className="trip-box" style={{ marginTop: 10 }}>
                  Вне корпуса: {invalidPorts.map((p) => `${p.id} (${p.x}; ${p.y})`).join(', ')}
                </div>
              )}
              <div className="section-title">Миниатюра</div>
              <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 6, padding: 10, display: 'grid', placeItems: 'center' }}>
                <Preview item={draft} width={120} height={120} ports mediaColor={mediaColor} />
              </div>
            </>
          )}
          {tab === 'shapes' && !shape && <div className="muted small">Выберите фигуру слева или добавьте новую. Свойства появятся здесь.</div>}
          {tab === 'shapes' && shape && selShape != null && (
            <>
              <div className="section-title">Фигура {selShape + 1} · {shape.type}</div>
              {shape.type !== 'text' && shape.type !== 'path' && (
                <div className="row2">
                  <label className="field"><span>X</span><input type="number" value={shape.x} onChange={(e) => setShape(selShape, { x: Number(e.target.value) || 0 })} /></label>
                  <label className="field"><span>Y</span><input type="number" value={shape.y} onChange={(e) => setShape(selShape, { y: Number(e.target.value) || 0 })} /></label>
                </div>
              )}
              {shape.type !== 'text' && (
                <div className="row2">
                  <label className="field"><span>{shape.type === 'line' ? 'Длина X' : 'Ширина'}</span><input type="number" value={shape.w} onChange={(e) => setShape(selShape, { w: Number(e.target.value) || 0 })} /></label>
                  <label className="field"><span>{shape.type === 'line' ? 'Длина Y' : 'Высота'}</span><input type="number" value={shape.h} onChange={(e) => setShape(selShape, { h: Number(e.target.value) || 0 })} /></label>
                </div>
              )}
              <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                {([['←', { x: shape.x - 5 }], ['→', { x: shape.x + 5 }], ['↑', { y: shape.y - 5 }], ['↓', { y: shape.y + 5 }]] as const).map(([lbl, patch]) => (
                  <button key={lbl} className="btn sm outline" style={{ flex: 1 }} onClick={() => setShape(selShape, patch)}>{lbl}</button>
                ))}
              </div>
              <div className="row2">
                <label className="field"><span>Поворот, °</span><input type="number" step={15} value={shape.rot || 0} onChange={(e) => setShape(selShape, { rot: Number(e.target.value) || 0 })} /></label>
                {shape.type === 'rect' && <label className="field"><span>Скругление rx</span><input type="number" value={shape.rx || 0} onChange={(e) => setShape(selShape, { rx: Number(e.target.value) || 0 })} /></label>}
              </div>
              <label className="field"><span>Заливка (цвет или url(#pm-steel))</span><input value={shape.fill || ''} onChange={(e) => setShape(selShape, { fill: e.target.value })} /></label>
              <label className="field"><span>Линия</span><input value={shape.stroke || ''} onChange={(e) => setShape(selShape, { stroke: e.target.value })} /></label>
              <div className="row2">
                <label className="field"><span>Толщина</span><input type="number" step={0.5} value={shape.sw ?? 1} onChange={(e) => setShape(selShape, { sw: Number(e.target.value) || 0 })} /></label>
                <label className="field"><span>Прозрачность 0–1</span><input type="number" step={0.1} min={0} max={1} value={shape.opacity ?? 1} onChange={(e) => setShape(selShape, { opacity: Math.max(0, Math.min(1, Number(e.target.value))) })} /></label>
              </div>
              {shape.type === 'path' && <label className="field"><span>d (path data)</span><textarea rows={4} className="mono" value={shape.d || ''} onChange={(e) => setShape(selShape, { d: e.target.value })} /></label>}
              {shape.type === 'text' && (
                <>
                  <label className="field"><span>Текст</span><input value={shape.text || ''} onChange={(e) => setShape(selShape, { text: e.target.value })} /></label>
                  <div className="row2">
                    <label className="field"><span>Кегль</span><input type="number" value={shape.size || 12} onChange={(e) => setShape(selShape, { size: Number(e.target.value) || 8 })} /></label>
                    <label className="field"><span>Якорь</span><select value={shape.anchor || 'middle'} onChange={(e) => setShape(selShape, { anchor: e.target.value })}><option value="start">start</option><option value="middle">middle</option><option value="end">end</option></select></label>
                  </div>
                </>
              )}
              <div className="row2" style={{ marginTop: 8 }}>
                <button className="btn sm" onClick={() => dupShape(selShape)}><Copy size={13} /> Дублировать</button>
                <button className="btn sm danger" onClick={() => removeShape(selShape)}><Trash2 size={13} /> Удалить</button>
              </div>
            </>
          )}
          {tab === 'ports' && !port && <div className="muted small">Выберите порт в списке или на превью. Порт можно перетаскивать мышью; привязка к границе 7 px, Alt — свободное положение.</div>}
          {tab === 'ports' && port && (
            <>
              <div className="section-title">Порт · {port.id} — {mediaName(port.k)}</div>
              {!portValid(draft, port) && <div className="trip-box" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> Порт вне корпуса: {port.x}; {port.y} (корпус {draft.w}×{draft.h})</div>}
              <label className="field"><span>ID порта</span><input key={port.id} defaultValue={port.id} onBlur={(e) => renamePort(port.id, e.target.value.trim())} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></label>
              <label className="field">
                <span>Среда</span>
                <select value={port.k} onChange={(e) => setPort(port.id, { k: e.target.value })}>
                  {cfg.media.map((m) => <option key={m.id} value={m.id}>{m.name || m.id} ({m.id})</option>)}
                </select>
              </label>
              <div className="row2">
                <label className={'field' + (!portValid({ ...draft, w: draft.w, h: draft.h }, { ...port, x: Number(port.x) }) ? ' bad' : '')}><span>X</span><input type="number" value={port.x} onChange={(e) => setPort(port.id, { x: Number(e.target.value) })} /></label>
                <label className="field"><span>Y</span><input type="number" value={port.y} onChange={(e) => setPort(port.id, { y: Number(e.target.value) })} /></label>
              </div>
              <div className="row3" style={{ marginBottom: 8 }}>
                <button className="btn sm outline" onClick={() => setPort(port.id, { x: 0 })}>← грань</button>
                <button className="btn sm outline" onClick={() => setPort(port.id, { x: draft.w })}>грань →</button>
                <button className="btn sm outline" onClick={() => setPort(port.id, { y: 0 })}>↑ грань</button>
                <button className="btn sm outline" onClick={() => setPort(port.id, { y: draft.h })}>↓ грань</button>
              </div>
              <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={!!port.opt} onChange={(e) => setPort(port.id, { opt: e.target.checked })} style={{ width: 'auto', minHeight: 0 }} /> Необязательный (opt) — не считается висящим</label>
              <button className="btn sm danger" style={{ marginTop: 8 }} onClick={() => removePort(port.id)}><Trash2 size={13} /> Удалить порт</button>
              <div className="section-title">Примечание</div>
              <div className="muted small">При переименовании порта и сохранении связи и стыки перепривязываются по позиции порта (ED-04); при удалении порта разорванные связи удаляются с уведомлением.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
