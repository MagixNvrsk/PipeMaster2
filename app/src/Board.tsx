import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MousePointer2, Hand, Plus, Minus, Maximize, Pipette, FileText } from 'lucide-react';
import { useApp, parsePortKey, portKey } from './state';
import { clamp, fmt, getDef, uid } from './model';
import { createJoint, describePair, elementRect, findPortSnap, groupMembers, jointGroup, joinClose, type SnapResult } from './routing';
import { isOn, tempColor } from './sim';
import { Artwork } from './ui';
import type { Part, Pt, Schema } from './types';

interface DragState {
  mode: 'pan' | 'box' | 'move' | 'live';
  startScreen: Pt;
  startWorld: Pt;
  startCam?: { tx: number; ty: number; zoom: number };
  ids?: string[];
  origin?: Record<string, Pt>;
  primary?: string;
  delta?: Pt;
  snap?: SnapResult | null;
  prevSnap?: { from: string; to: string } | null;
  box?: { x1: number; y1: number; x2: number; y2: number };
  moved?: boolean;
  partId?: string;
}

function snapToGrid(doc: Schema, origin: Pt, delta: Pt, primaryOrigin: Pt, primaryId: string, ids: string[]): Pt {
  const grid = doc.settings.grid || 10;
  const nx = primaryOrigin.x + delta.x;
  const ny = primaryOrigin.y + delta.y;
  const sx = Math.round(nx / grid) * grid - primaryOrigin.x;
  const sy = Math.round(ny / grid) * grid - primaryOrigin.y;
  let bestDx = sx, bestDy = sy;
  // снап к краям/центрам других корпусов (порог 4 px мира)
  const p = doc.elements.find((e) => e.id === primaryId);
  if (p) {
    const rect = elementRect({ ...p, x: p.x + sx, y: p.y + sy }, {} as any);
    const moved = new Set(ids);
    let bestX = 4.01, bestY = 4.01;
    for (const el of doc.elements) {
      if (moved.has(el.id)) continue;
      const r = elementRect(el, {} as any);
      for (const [a, b] of [[rect.l, r.l], [rect.r, r.r], [(rect.l + rect.r) / 2, (r.l + r.r) / 2]]) {
        if (Math.abs(a - b) < bestX) { bestX = Math.abs(a - b); bestDx = sx + (b - a); }
      }
      for (const [a, b] of [[rect.t, r.t], [rect.b, r.b], [(rect.t + rect.b) / 2, (r.t + r.b) / 2]]) {
        if (Math.abs(a - b) < bestY) { bestY = Math.abs(a - b); bestDy = sy + (b - a); }
      }
    }
    return { x: bestDx, y: bestDy };
  }
  void origin;
  return { x: sx, y: sy };
}

export function Board() {
  const app = useApp();
  const { doc, dict, cam, setCam, sel, setSel, linkSel, setLinkSel, live, ports, occupied, issueMap, highlight, tool, setTool, portFrom, setPortFrom, hoverEl, setHoverEl, commit, toast, connectPorts, openCatalog, fitView, detachElement, duplicateSelection, copySelection, pasteClipboard, selectAll, toggleEq, view, sim, paused, pl, route } = app as any;
  const routes = app.routes;
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const spaceRef = useRef(false);
  const [hoverPort, setHoverPort] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; elId?: string; linkId?: string } | null>(null);
  const setDragBoth = (d: DragState | null) => { dragRef.current = d; setDrag(d); };

  const zoom = cam.zoom;
  // Точечная сетка привязки масштабируется и сдвигается вместе со схемой (как в прототипе)
  const gridWorld = doc.settings.grid || 10;
  const gridPx = gridWorld * zoom;
  const dotStep = gridPx * (gridPx < 6 ? 4 : gridPx < 11 ? 2 : 1);
  const boardStyle: React.CSSProperties = doc.settings.hidden.includes('grid')
    ? { backgroundImage: 'none' }
    : { backgroundSize: `${dotStep}px ${dotStep}px`, backgroundPosition: `${cam.tx}px ${cam.ty}px` };
  const mediaColor = app.mediaColor;
  const mediaName = app.mediaName;

  const portsByEl = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const [k, ref] of ports) {
      const id = (ref as any).el.id as string;
      if (!m.has(id)) m.set(id, []);
      m.get(id)!.push(k);
    }
    return m;
  }, [ports]);

  const activeGroup = useMemo(() => {
    const base = hoverEl || (sel.length === 1 ? sel[0] : null);
    if (!base) return null;
    const ids = jointGroup(doc, [base]);
    if (ids.size <= 1) return null;
    return { ids };
  }, [doc, hoverEl, sel]);

  const groupBox = useMemo(() => {
    if (!activeGroup) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const id of activeGroup.ids) {
      const el = doc.elements.find((e) => e.id === id);
      if (!el) continue;
      const r = elementRect(el, { [el.type]: getDef(el, dict) } as any);
      x1 = Math.min(x1, r.l); x2 = Math.max(x2, r.r); y1 = Math.min(y1, r.t); y2 = Math.max(y2, r.b);
    }
    return Number.isFinite(x1) ? { x: x1 - 10, y: y1 - 10, w: x2 - x1 + 20, h: y2 - y1 + 20 } : null;
  }, [activeGroup, doc, dict]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input,textarea,select')) { spaceRef.current = true; }
      if (e.key === 'Escape' && dragRef.current?.mode === 'move') { setDragBoth(null); }
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'Space') spaceRef.current = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      setCam((c) => {
        const nz = clamp(c.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.15, 4);
        const wx = (sx - c.tx) / c.zoom, wy = (sy - c.ty) / c.zoom;
        return { zoom: nz, tx: sx - wx * nz, ty: sy - wy * nz };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [setCam]);

  const localPt = (e: React.PointerEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toWorld = (s: Pt): Pt => ({ x: (s.x - cam.tx) / zoom, y: (s.y - cam.ty) / zoom });
  const worldToScreen = (x: number, y: number): Pt => ({ x: x * zoom + cam.tx, y: y * zoom + cam.ty });

  const onBgDown = (e: React.PointerEvent) => {
    setMenu(null);
    if (e.button === 2) return;
    const s = localPt(e);
    const w = toWorld(s);
    if (tool === 'note' && !live && e.button === 0) {
      if (doc.settings.locked.includes('notes')) { toast('Слой «Заметки» заблокирован', 'warn'); return; }
      const t = window.prompt('Текст заметки:', 'Заметка');
      if (t && t.trim()) {
        commit((d: Schema) => ({ ...d, notes: [...(d.notes || []), { id: uid(), x: Math.round(w.x), y: Math.round(w.y), text: t.trim() }] }));
        toast('Заметка добавлена');
      }
      setTool('select');
      return;
    }
    if (e.button === 1 || spaceRef.current || tool === 'pan' || (tool === 'select' && e.altKey && false)) {
      try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setDragBoth({ mode: 'pan', startScreen: s, startWorld: w, startCam: cam });
      return;
    }
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (portFrom) { setPortFrom(null); setTool('select'); }
    setDragBoth({ mode: 'box', startScreen: s, startWorld: w, box: { x1: s.x, y1: s.y, x2: s.x, y2: s.y } });
  };

  const onElDown = (e: React.PointerEvent, el: Part) => {
    if (e.button === 2) return;
    e.stopPropagation();
    setMenu(null);
    const s = localPt(e);
    const w = toWorld(s);
    if (live) {
      try { (svgRef.current as Element).setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setDragBoth({ mode: 'live', startScreen: s, startWorld: w, partId: el.id, startCam: cam });
      return;
    }
    if (doc.settings.locked.includes('parts')) { toast('Слой «Оборудование» заблокирован — снимите замок в статус-баре', 'warn'); return; }
    if (portFrom) { setPortFrom(null); setTool('select'); }
    let ids: string[];
    if (e.shiftKey) {
      ids = sel.includes(el.id) ? sel.filter((x) => x !== el.id) : [...sel, el.id];
      setSel(ids);
      return;
    }
    ids = sel.includes(el.id) ? sel : [el.id];
    setSel(ids);
    const group = jointGroup(doc, ids);
    const moveIds = [...group];
    const origin: Record<string, Pt> = {};
    for (const id of moveIds) {
      const p = doc.elements.find((x) => x.id === id);
      if (p) origin[id] = { x: p.x, y: p.y };
    }
    try { (svgRef.current as Element).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    setDragBoth({ mode: 'move', startScreen: s, startWorld: w, ids: moveIds, origin, primary: el.id, delta: { x: 0, y: 0 }, snap: null, prevSnap: null, moved: false });
  };

  const onPortDown = (e: React.PointerEvent, key: string) => {
    e.stopPropagation();
    e.preventDefault();
    if (live) return;
    if (doc.settings.locked.includes('parts') || doc.settings.locked.includes('ports')) { toast('Слой «Оборудование» или «Порты» заблокирован', 'warn'); return; }
    if (occupied.has(key)) { toast('Порт уже занят', 'warn'); return; }
    if (!portFrom) { setPortFrom(key); setTool('pipe'); return; }
    if (portFrom === key) { setPortFrom(null); setTool('select'); return; }
    const ok = connectPorts(portFrom, key);
    setPortFrom(null);
    setTool('select');
    void ok;
  };

  const onLinkDown = (e: React.PointerEvent, linkId: string) => {
    e.stopPropagation();
    if (live) return;
    if (doc.settings.locked.includes('pipes')) { toast('Слой «Трубы» заблокирован — снимите замок в статус-баре', 'warn'); return; }
    if (portFrom) { setPortFrom(null); setTool('select'); return; }
    setSel([]);
    setLinkSel(linkId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const s = localPt(e);
    const w = toWorld(s);
    if (d.mode === 'pan') {
      const c = d.startCam!;
      setCam({ tx: c.tx + (s.x - d.startScreen.x), ty: c.ty + (s.y - d.startScreen.y), zoom: c.zoom });
      return;
    }
    if (d.mode === 'live') {
      const moved = Math.hypot(s.x - d.startScreen.x, s.y - d.startScreen.y) > 4;
      if (moved) {
        const c = d.startCam!;
        setDragBoth({ ...d, moved: true });
        setCam({ tx: c.tx + (s.x - d.startScreen.x), ty: c.ty + (s.y - d.startScreen.y), zoom: c.zoom });
      }
      return;
    }
    if (d.mode === 'box') {
      setDragBoth({ ...d, box: { x1: d.startScreen.x, y1: d.startScreen.y, x2: s.x, y2: s.y } });
      return;
    }
    if (d.mode === 'move') {
      const moved = d.moved || Math.hypot(s.x - d.startScreen.x, s.y - d.startScreen.y) > 3;
      let delta: Pt = { x: w.x - d.startWorld.x, y: w.y - d.startWorld.y };
      const ids = d.ids!;
      let snap: SnapResult | null = null;
      if (!e.altKey) {
        const res = findPortSnap(doc, dict, new Set(ids), delta, zoom, { hysteresis: true, prev: d.prevSnap || null });
        if (res.best) {
          delta = res.shift;
          snap = { best: res.best, shift: res.shift };
        } else {
          snap = { best: undefined, bad: res.bad, shift: res.shift };
          if (doc.settings.snap) {
            const primary = d.primary!;
            delta = snapToGrid(doc, d.origin![primary], delta, d.origin![primary], primary, ids);
          }
        }
      } else if (doc.settings.snap) {
        const primary = d.primary!;
        delta = snapToGrid(doc, d.origin![primary], delta, d.origin![primary], primary, ids);
      }
      setDragBoth({ ...d, moved, delta, snap, prevSnap: snap?.best ? { from: portKey(snap.best.from.end), to: portKey(snap.best.to.end) } : null });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const s = localPt(e);
    const w = toWorld(s);
    if (d.mode === 'pan') { setDragBoth(null); return; }
    if (d.mode === 'live') {
      if (!d.moved && d.partId) {
        const part = doc.elements.find((p) => p.id === d.partId);
        if (part) toggleEq(part);
      }
      setDragBoth(null);
      return;
    }
    if (d.mode === 'box') {
      const x1 = Math.min(d.box!.x1, s.x), x2 = Math.max(d.box!.x1, s.x);
      const y1 = Math.min(d.box!.y1, s.y), y2 = Math.max(d.box!.y1, s.y);
      if (x2 - x1 < 5 && y2 - y1 < 5) {
        if (!e.shiftKey) { setSel([]); setLinkSel(null); }
      } else {
        const wa = toWorld({ x: x1, y: y1 });
        const wb = toWorld({ x: x2, y: y2 });
        const hits = doc.elements.filter((el) => {
          const def = getDef(el, dict);
          const r = elementRect(el, { [el.type]: def } as any);
          return (r.l + r.r) / 2 >= wa.x && (r.l + r.r) / 2 <= wb.x && (r.t + r.b) / 2 >= wa.y && (r.t + r.b) / 2 <= wb.y;
        }).map((el) => el.id);
        setSel(e.shiftKey ? [...new Set([...sel, ...hits])] : hits);
      }
      setDragBoth(null);
      return;
    }
    if (d.mode === 'move') {
      const ids = d.ids!;
      if (!d.moved || !d.delta) { setDragBoth(null); return; }
      const delta = d.delta;
      const snap = d.snap;
      const idSet = new Set(ids);
      const finish = () => {
        commit((doc0) => {
          let next: Schema = {
            ...doc0,
            elements: doc0.elements.map((el) => (idSet.has(el.id) ? { ...el, x: Math.round(el.x + delta.x), y: Math.round(el.y + delta.y) } : el)),
            links: doc0.links.map((l) => (idSet.has(l.a.el) && idSet.has(l.b.el) && l.plan ? { ...l, plan: l.plan.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y })) } : l)),
          };
          if (snap?.best) {
            next = createJoint(next, snap.best.from.end, snap.best.to.end);
            toast(`Порты соединены: ${snap.best.from.port.id} → ${snap.best.to.port.id}`);
          } else {
            const before = next.joints.length;
            next = joinClose(next, dict, ids);
            if (next.joints.length > before) toast('Стык создан (порты совпали с допуском 6 px)');
            if (snap?.bad) toast(`Несовместимые среды: ${describePair(snap.bad.from, snap.bad.to)}`, 'error');
          }
          return next;
        });
      };
      finish();
      setDragBoth(null);
      return;
    }
    setDragBoth(null);
  };

  const onPointerCancel = () => setDragBoth(null);

  const dragOffset = (id: string): Pt => (drag?.mode === 'move' && drag.ids?.includes(id) ? drag.delta || { x: 0, y: 0 } : { x: 0, y: 0 });

  const bounds = useMemo(() => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const el of doc.elements) {
      const r = elementRect(el, { [el.type]: getDef(el, dict) } as any);
      x1 = Math.min(x1, r.l); x2 = Math.max(x2, r.r); y1 = Math.min(y1, r.t); y2 = Math.max(y2, r.b);
    }
    for (const r of routes) for (const p of (r as any).pts || []) { x1 = Math.min(x1, p.x); x2 = Math.max(x2, p.x); y1 = Math.min(y1, p.y); y2 = Math.max(y2, p.y); }
    if (!Number.isFinite(x1)) return { x: -100, y: -100, w: 600, h: 400 };
    const pad = 80;
    return { x: x1 - pad, y: y1 - pad, w: x2 - x1 + pad * 2, h: y2 - y1 + pad * 2 };
  }, [doc, dict, routes]);

  const hint = portFrom
    ? 'Кликните по второму порту (Esc — отмена)'
    : tool === 'note'
      ? 'Кликните по полю схемы — добавьте текст заметки'
      : tool === 'pipe'
      ? 'Кликните по порту, затем по второму'
      : live
        ? 'Живой режим: клик по котлу / насосу / крану переключает состояние'
        : 'Порты соединяются магнитом (18 px); Alt — отключить снап, ПКМ — меню';

  const selectedEl = sel.length === 1 ? doc.elements.find((e) => e.id === sel[0]) : null;
  const selRect = selectedEl ? elementRect(selectedEl, { [selectedEl.type]: getDef(selectedEl, dict) } as any) : null;

  const deleteElById = (id: string) => {
    commit((d) => ({ ...d, elements: d.elements.filter((e) => e.id !== id), links: d.links.filter((l) => l.a.el !== id && l.b.el !== id), joints: d.joints.filter((j) => j.a.el !== id && j.b.el !== id) }));
    setSel([]);
    toast('Элемент удалён');
  };
  const rotateElById = (id: string) => {
    commit((d) => ({ ...d, elements: d.elements.map((e) => (e.id === id ? { ...e, rot: (e.rot + 90) % 360 } : e)) }));
  };
  const duplicateElById = (id: string) => {
    const el = doc.elements.find((x) => x.id === id);
    if (!el) return;
    const copy = { ...structuredClone(el), id: uid(), x: el.x + 30, y: el.y + 30 };
    if (copy.original) copy.original = structuredClone(copy.original);
    commit((d) => ({ ...d, elements: [...d.elements, copy] }));
    setSel([copy.id]);
    toast('Элемент продублирован');
  };

  return (
    <div className="board" style={boardStyle}>
      <div className="board-title">
        <span className="pill"><b>{app.project.name}</b> · {doc.elements.length} эл. · {doc.links.length} труб</span>
        {live && <span className="pill"><b>{fmt(view.load, 1)}</b>/ {fmt(view.capacity, 0)} кВт · {view.flow > 0 ? fmt(view.flow, 0) + ' л/ч' : 'нет циркуляции'}</span>}
        {app.counts.errors > 0 && <button className="pill err" onClick={() => app.setModal('check')} title="Открыть панель «Проверка»"><b>{app.counts.errors}</b> ошибок</button>}
        {app.counts.warns > 0 && <button className="pill warn" onClick={() => app.setModal('check')} title="Открыть панель «Проверка»"><b>{app.counts.warns}</b> предупр.</button>}
        {!live && app.counts.errors === 0 && app.counts.warns === 0 && <button className="pill ok" onClick={() => app.setModal('check')}>Проверка: чисто</button>}
        <span className="board-head-help">{hint}</span>
      </div>

      <div className="toolstrip">
        <button className={'icon-btn' + (tool === 'select' ? ' active' : '')} title="Выделение (V)" aria-label="Выделение" onClick={() => { setTool('select'); setPortFrom(null); }}><MousePointer2 size={16} /></button>
        <button className={'icon-btn' + (tool === 'pan' ? ' active' : '')} title="Панорама (H) — или Space + перетаскивание" aria-label="Панорама" onClick={() => setTool('pan')}><Hand size={16} /></button>
        <button className="icon-btn" title="Приблизить" aria-label="Приблизить" onClick={() => setCam((c) => ({ ...c, zoom: clamp(c.zoom * 1.2, 0.15, 4) }))}><Plus size={16} /></button>
        <button className="icon-btn" title="Отдалить" aria-label="Отдалить" onClick={() => setCam((c) => ({ ...c, zoom: clamp(c.zoom / 1.2, 0.15, 4) }))}><Minus size={16} /></button>
        <button className="icon-btn" title="Вписать схему (F)" aria-label="Вписать" onClick={fitView}><Maximize size={16} /></button>
        <button className={'icon-btn' + (tool === 'pipe' ? ' active' : '')} title="Труба: клик по порту, затем по второму" aria-label="Соединить порты" onClick={() => { setTool('pipe'); setPortFrom(null); }}><Pipette size={16} /></button>
        <button className={'icon-btn' + (tool === 'note' ? ' active' : '')} title="Заметка: клик по полю схемы — добавить текст" aria-label="Заметка" onClick={() => { setTool('note'); setPortFrom(null); }}><FileText size={16} /></button>
      </div>

      <svg
        ref={svgRef}
        className="canvas"
        style={{ cursor: tool === 'pan' || spaceRef.current ? 'grab' : portFrom || tool === 'pipe' ? 'crosshair' : 'default' }}
        onPointerDown={onBgDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onDoubleClick={(e) => {
          if (e.target !== svgRef.current) return;
          const r = svgRef.current!.getBoundingClientRect();
          const sx = r.width / 2, sy = r.height / 2;
          setCam((c) => { const wx = (sx - c.tx) / c.zoom, wy = (sy - c.ty) / c.zoom; return { zoom: 1, tx: sx - wx, ty: sy - wy }; });
        }}
        onContextMenu={(e) => { e.preventDefault(); if (dragRef.current) return; setMenu({ x: e.clientX, y: e.clientY }); }}
      >
        <g transform={`translate(${cam.tx} ${cam.ty}) scale(${zoom})`}>

          {/* Заметки (слой notes): двойной клик — редактировать, правый клик — удалить */}
          {!doc.settings.hidden.includes('notes') && (doc.notes || []).map((n) => (
            <g
              key={n.id}
              data-note={n.id}
              style={{ cursor: live ? 'default' : 'pointer' }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (live) return;
                if (doc.settings.locked.includes('notes')) { toast('Слой «Заметки» заблокирован', 'warn'); return; }
                const t = window.prompt('Текст заметки:', n.text);
                if (t != null && t.trim()) commit((d) => ({ ...d, notes: (d.notes || []).map((x) => (x.id === n.id ? { ...x, text: t.trim() } : x)) }));
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (live) return;
                if (doc.settings.locked.includes('notes')) { toast('Слой «Заметки» заблокирован', 'warn'); return; }
                if (window.confirm('Удалить заметку?')) commit((d) => ({ ...d, notes: (d.notes || []).filter((x) => x.id !== n.id) }));
              }}
            >
              <rect x={n.x} y={n.y} width={Math.max(90, Math.min(280, n.text.length * 6.2 + 16))} height={Math.max(24, 22 + Math.floor(n.text.length / 34) * 13)} rx={4 / zoom} fill="#f2d36b22" stroke="#e7c04a" strokeWidth={1.2 / zoom} strokeDasharray={`${4 / zoom} ${3 / zoom}`} />
              <text x={n.x + 8 / zoom} y={n.y + 15 / zoom} fontSize={11 / zoom} fill="var(--text, #e8edf2)" fontFamily="Inter, sans-serif" pointerEvents="none">{n.text.slice(0, 140)}</text>
            </g>
          ))}

          {/* Трубы: визуал прототипа — ширина по Ду, тёмный контур, цветная линия, блик, поток .stream */}
          {!doc.settings.hidden.includes('pipes') && (
            <g>
              {routes.map((r) => {
                const zone = r.zone || 1;
                const zi = Math.max(0, zone - 1);
                const Z = r.l.dn > 20 ? 7 : r.l.dn < 20 ? 4.6 : 5.7;
                const m = live
                  ? view.blackout ? 0
                    : r.k === 'gas' ? (view.gas > 0 ? 1 : 0)
                    : r.k === 'cold' || r.k === 'hot' ? ((sim.feed || view.draw) && view.inletOpen ? 1 : 0)
                    : zone === 4 ? (view.tankOpen && view.flow ? 1 : 0)
                    : zone ? (view.factors[zi] || 0)
                    : (view.flow ? 1 : 0)
                  : 1;
                const active = !!m;
                const selected = linkSel === r.l.id;
                const tempVal = zone === 3 && r.k === 'supply' ? Math.min(sim.supply, app.cfg.model.floor)
                  : r.k === 'supply' ? sim.supply : r.k === 'return' ? sim.ret : r.k === 'hot' ? sim.dhw : 10;
                const color = r.failed ? '#f05959' : live && r.k === 'supply' ? tempColor(tempVal) : (mediaColor(r.k) || '#7d8fa0');
                const streamColor = r.k === 'gas' ? '#fffce4' : tempColor(tempVal);
                const X = zone && zone !== 4 ? Math.sqrt((view.flows[zi] || 0) / 260) : 1;
                const flowSpeed = clamp(1.38 / (Math.max(0.1, X) * Math.sqrt(doc.settings.speed || 1)), 0.21, 12);
                return (
                  <g key={r.l.id} className="pipe" fill="none" strokeLinecap="round" strokeLinejoin="round">
                    <path d={r.path} fill="none" stroke="transparent" strokeWidth={Math.max(12 / zoom, Z + 5)} pointerEvents="stroke" onPointerDown={(e) => onLinkDown(e, r.l.id)} style={{ cursor: live ? 'default' : 'pointer' }}>
                      <title>{`${r.l.material} · Ду ${r.l.dn} · ${fmt(r.length, 1)} м · ${mediaName(r.k)}${r.failed ? ' · трасса не удалась' : ''}`}</title>
                    </path>
                    {selected && <path d={r.path} className="no-export" fill="none" stroke="var(--accent, #75d78c)" strokeWidth={Z + 6 / zoom} opacity={0.64} pointerEvents="none" />}
                    <g opacity={live && !active ? 0.46 : 1} pointerEvents="none" strokeDasharray={r.failed ? '10 8' : undefined}>
                      <path d={r.path} stroke="#101b27" strokeWidth={Z + 3} opacity={0.72} />
                      <path d={r.path} stroke={color} strokeWidth={Z} />
                      {!r.failed && <path d={r.path} stroke="#fff" strokeOpacity={0.22} strokeWidth={Z * 0.24} transform="translate(-0.6 -1)" />}
                      {live && active && !r.failed && sim.pressure > 0 && (
                        <path
                          d={r.path}
                          className="stream"
                          stroke={`color-mix(in srgb, ${streamColor} 34%, white)`}
                          strokeOpacity={0.94}
                          strokeWidth={Z * 0.5}
                          strokeDasharray="8 23"
                          style={{
                            animationPlayState: paused ? 'paused' : 'running',
                            animationDirection: (r.l.dir ?? 1) < 0 ? 'reverse' : 'normal',
                            animationDuration: `${flowSpeed}s`,
                          }}
                        />
                      )}
                    </g>
                  </g>
                );
              })}
            </g>
          )}

          {/* Подсветка группы по стыкам (UI2-04) */}
          {groupBox && (
            <g pointerEvents="none">
              <rect x={groupBox.x} y={groupBox.y} width={groupBox.w} height={groupBox.h} rx={10 / zoom} fill="none" stroke="var(--accent, #75d78c)" strokeWidth={1.5 / zoom} strokeDasharray={`${7 / zoom} ${4 / zoom}`} opacity={0.85} />
            </g>
          )}

          {/* Стыки */}
          {doc.joints.map((j) => {
            const a = ports.get(portKey(j.a));
            const b = ports.get(portKey(j.b));
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            const inGroup = activeGroup && activeGroup.ids.has(j.a.el) && activeGroup.ids.has(j.b.el);
            return (
              <g key={j.id} data-joint={j.id} onDoubleClick={(e) => { e.stopPropagation(); if (!live) detachElement(j.a.el); }} style={{ cursor: live ? 'default' : 'pointer' }}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--accent, #75d78c)" strokeWidth={(inGroup ? 3 : 2) / zoom} opacity={inGroup ? 0.9 : 0.55} />
                <circle cx={mx} cy={my} r={4.2 / zoom} fill="#49be55" stroke="#0f1b14" strokeWidth={1.2 / zoom} />
                <title>Стык портов. Двойной клик — отвязать</title>
              </g>
            );
          })}

          {/* Элементы */}
          {doc.elements.map((el) => {
            const def = getDef(el, dict);
            if (!def) {
              return (
                <g key={el.id} className="part" data-el={el.id} transform={`translate(${el.x} ${el.y})`} onPointerDown={(e) => onElDown(e, el)}>
                  <rect x={-30} y={-20} width={60} height={40} fill="#5a2a2a" stroke="var(--red, #ef6b5f)" strokeDasharray="4 3" />
                  <text x={0} y={4} textAnchor="middle" fontSize={10} fill="#fff">Нет модели</text>
                </g>
              );
            }
            if (doc.settings.hidden.includes('parts')) return null;
            const off = dragOffset(el.id);
            const selected = sel.includes(el.id);
            const isHov = hoverEl === el.id;
            const flash = highlight.has(el.id);
            const rect = elementRect(el, { [el.type]: def } as any);
            const movedRect = { l: rect.l + off.x, r: rect.r + off.x, t: rect.t + off.y, b: rect.b + off.y };
            const issues = issueMap.get(el.id) || [];
            const worst = issues.some((i: any) => i.level === 'error') ? 'err' : issues.length ? 'warn' : null;
            const isBoiler = (def.roles || []).includes('boiler');
            const isValve = (def.roles || []).includes('valve');
            const isPump = (def.roles || []).includes('pump');
            const isRadiator = (def.roles || []).includes('radiator');
            const isLoop = (def.roles || []).includes('loop');
            const isTank = (def.roles || []).includes('tank');
            const zoneIdx = Math.max(0, ((pl.zones[el.id] || el.zone || 1) - 1));
            const zoneFactor = live ? (view.factors[zoneIdx] ?? 1) : 1;
            const burner = view.burners instanceof Map ? view.burners.get(el.id) : undefined;
            const onState = !live ? !el.closed
              : isBoiler ? !!burner?.rate
              : isValve ? (isOn(sim, el) && !(pl.valve?.id === el.id && sim.events.valve != null))
              : isPump || isLoop || isRadiator ? (isOn(sim, el) && pl.connected.has(el.id) && zoneFactor > 0)
              : isOn(sim, el);
            const valveOpen = isValve ? onState : true;
            const alarmEl = live && !!view.alarm && (isBoiler || (isPump && !onState));
            const fxState = {
              live, on: onState, mod: burner?.rate,
              spin: isPump ? Math.max(0.1, (zoneFactor || 1) * Math.sqrt(doc.settings.speed || 1)) : undefined,
              paused,
              temp: isBoiler ? (live ? sim.supply : app.cfg.model.target) : null,
              handleColor: el.medium === 'return' || el.medium === 'cold' ? '#347cdf' : undefined,
              level: isTank && live ? clamp((sim.dhw - 10) / ((app.cfg.model.dhw || 55) - 10), 0, 1) : undefined,
            };
            return (
              <g key={el.id}>
                <g
                  className={'part' + (alarmEl ? ' alarm-unit' : '') + (isHov ? ' is-hover' : '') + (isRadiator && live && onState ? ' warming' : '')}
                  data-el={el.id}
                  transform={`translate(${el.x + off.x} ${el.y + off.y}) rotate(${el.rot}) translate(${-def.w / 2} ${-def.h / 2})`}
                  onPointerDown={(e) => onElDown(e, el)}
                  onPointerEnter={() => !live && setHoverEl(el.id)}
                  onPointerLeave={() => setHoverEl((h) => (h === el.id ? null : h))}
                  onDoubleClick={(e) => { e.stopPropagation(); if (!live) { setSel([el.id]); app.setTab('scheme'); } }}
                  onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, elId: el.id }); }}
                  style={{ cursor: live ? 'pointer' : 'grab' }}
                >
                  <Artwork item={def} fx={fxState} />
                </g>

                {/* Рамка выделения */}
                {selected && (
                  <rect x={movedRect.l - 6} y={movedRect.t - 6} width={movedRect.r - movedRect.l + 12} height={movedRect.b - movedRect.t + 12} rx={4} fill="none" stroke="var(--accent, #75d78c)" strokeWidth={1.6 / zoom} strokeDasharray={`${6 / zoom} ${4 / zoom}`} pointerEvents="none" />
                )}
                {isHov && !selected && !live && (
                  <rect x={movedRect.l - 4} y={movedRect.t - 4} width={movedRect.r - movedRect.l + 8} height={movedRect.b - movedRect.t + 8} rx={4} fill="none" stroke="var(--accent, #75d78c)" strokeWidth={1 / zoom} opacity={0.5} pointerEvents="none" />
                )}
                {flash && (
                  <rect className="pm-flash" x={movedRect.l - 8} y={movedRect.t - 8} width={movedRect.r - movedRect.l + 16} height={movedRect.b - movedRect.t + 16} rx={6} fill="var(--accent, #75d78c)" fillOpacity={0.22} stroke="var(--accent, #75d78c)" strokeWidth={2.5 / zoom} pointerEvents="none" />
                )}
                {worst && (
                  <g pointerEvents="none">
                    <circle cx={movedRect.r - 2} cy={movedRect.t + 2} r={8 / zoom} fill={worst === 'err' ? '#e2574b' : '#d9a43b'} stroke="#0e151b" strokeWidth={1 / zoom} />
                    <text x={movedRect.r - 2} y={movedRect.t + 2 + 3.5 / zoom} textAnchor="middle" fontSize={11 / zoom} fontWeight={700} fill="#fff">!</text>
                    <title>{issues.map((i: any) => i.message).join('\n')}</title>
                  </g>
                )}
                {isValve && (
                  <g pointerEvents="none">
                    <rect x={movedRect.l} y={movedRect.t - 18 / zoom} width={66 / zoom} height={15 / zoom} rx={7.5 / zoom} fill={valveOpen ? '#1c7a3f' : '#8f2d27'} opacity={0.94} />
                    <text x={movedRect.l + 33 / zoom} y={movedRect.t - 7.5 / zoom} textAnchor="middle" fontSize={9.5 / zoom} fontWeight={600} fill="#fff" fontFamily="Inter, sans-serif">{valveOpen ? 'открыт' : 'закрыт'}</text>
                  </g>
                )}
                {!doc.settings.hidden.includes('labels') && (
                  <text x={(movedRect.l + movedRect.r) / 2} y={movedRect.b + 12 / zoom} textAnchor="middle" fontSize={10 / zoom} fill="var(--secondary, #8a99aa)" fontFamily="Inter, sans-serif" pointerEvents="none">{el.label}</text>
                )}
              </g>
            );
          })}

          {/* Порты и подписи «id — среда» */}
          {doc.elements.map((el) => {
            const def = getDef(el, dict);
            if (!def) return null;
            const keys = portsByEl.get(el.id) || [];
            const layerOn = !live && !doc.settings.hidden.includes('ports' as any) && !doc.settings?.hidden?.includes?.('ports');
            const showAll = !live && !doc.settings.hidden.includes('ports');
            const selected = sel.includes(el.id);
            if (!keys.length) return null;
            if (live && !selected) return null;
            if (!live && !showAll && !selected && el.id !== hoverEl && !keys.some((k) => k === hoverPort || k === portFrom)) return null;
            void layerOn;
            return (
              <g key={'ports-' + el.id}>
                {keys.map((key) => {
                  const ref = ports.get(key)!;
                  const isHover = hoverPort === key;
                  const isFrom = portFrom === key;
                  const isOccupied = occupied.has(key);
                  const r = (isHover ? 6.2 : 4.2) / zoom;
                  const color = mediaColor(ref.port.k);
                  const showLabel = isHover || selected || isFrom || live;
                  const label = `${ref.port.id} — ${mediaName(ref.port.k)}`;
                  return (
                    <g key={key}>
                      <circle
                        data-port={key}
                        cx={ref.x}
                        cy={ref.y}
                        r={r}
                        fill={isFrom ? '#ffd166' : color}
                        stroke={isFrom ? '#fff' : '#0c141b'}
                        strokeWidth={(isFrom ? 2.2 : 1.2) / zoom}
                        opacity={isOccupied ? 0.45 : 1}
                        onPointerDown={(e) => onPortDown(e, key)}
                        onPointerEnter={() => setHoverPort(key)}
                        onPointerLeave={() => setHoverPort((h) => (h === key ? null : h))}
                        style={{ cursor: live ? 'default' : 'crosshair' }}
                      >
                        <title>{label}{isOccupied ? ' · занят' : ''}</title>
                      </circle>
                      {showLabel && (
                        <g pointerEvents="none">
                          <rect x={ref.x + 8 / zoom} y={ref.y - 20 / zoom} width={(label.length * 5.6 + 10) / zoom} height={16 / zoom} rx={3 / zoom} fill="var(--panel, #222b36)" stroke="var(--line, #35414e)" strokeWidth={0.8 / zoom} opacity={0.94} />
                          <text x={ref.x + 13 / zoom} y={ref.y - 8.5 / zoom} fontSize={10.5 / zoom} fill="var(--text, #e8edf2)" fontFamily="Inter, sans-serif">{label}</text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Снап: кольцо-цель, пунктир, красный маркер несовместимости */}
          {drag?.mode === 'move' && drag.snap?.best && (
            <g pointerEvents="none">
              <line x1={drag.snap.best.from.x} y1={drag.snap.best.from.y} x2={drag.snap.best.to.x} y2={drag.snap.best.to.y} stroke="#6fe38a" strokeWidth={1.6 / zoom} strokeDasharray={`${5 / zoom} ${4 / zoom}`} />
              <circle cx={drag.snap.best.to.x} cy={drag.snap.best.to.y} r={13 / zoom} fill="#6fe38a22" stroke="#6fe38a" strokeWidth={2.4 / zoom} />
              <circle cx={drag.snap.best.to.x} cy={drag.snap.best.to.y} r={5 / zoom} fill="#6fe38a" />
            </g>
          )}
          {drag?.mode === 'move' && drag.snap?.bad && !drag.snap.best && (
            <g pointerEvents="none">
              <line x1={drag.snap.bad.from.x} y1={drag.snap.bad.from.y} x2={drag.snap.bad.to.x} y2={drag.snap.bad.to.y} stroke="#ef6b5f" strokeWidth={1.5 / zoom} strokeDasharray={`${4 / zoom} ${4 / zoom}`} />
              <circle cx={drag.snap.bad.to.x} cy={drag.snap.bad.to.y} r={13 / zoom} fill="#ef6b5f22" stroke="#ef6b5f" strokeWidth={2.2 / zoom} />
              <path d={`M${drag.snap.bad.to.x - 5 / zoom} ${drag.snap.bad.to.y - 5 / zoom} L${drag.snap.bad.to.x + 5 / zoom} ${drag.snap.bad.to.y + 5 / zoom} M${drag.snap.bad.to.x + 5 / zoom} ${drag.snap.bad.to.y - 5 / zoom} L${drag.snap.bad.to.x - 5 / zoom} ${drag.snap.bad.to.y + 5 / zoom}`} stroke="#ef6b5f" strokeWidth={2.2 / zoom} strokeLinecap="round" />
            </g>
          )}

          {/* Ручка поворота */}
          {selectedEl && selRect && !live && (
            <g data-rot="1" onPointerDown={(e) => { e.stopPropagation(); rotateElById(selectedEl.id); }} style={{ cursor: 'pointer' }}>
              <line x1={selectedEl.x} y1={selRect.t} x2={selectedEl.x} y2={selRect.t - 16 / zoom} stroke="var(--accent, #75d78c)" strokeWidth={1.4 / zoom} />
              <circle cx={selectedEl.x} cy={selRect.t - 22 / zoom} r={7.5 / zoom} fill="var(--panel, #222b36)" stroke="var(--accent, #75d78c)" strokeWidth={1.6 / zoom} />
              <text x={selectedEl.x} y={selRect.t - 18.5 / zoom} textAnchor="middle" fontSize={10 / zoom} fill="var(--accent, #75d78c)">↻</text>
              <title>Повернуть на 90° (в инспекторе — произвольный угол)</title>
            </g>
          )}

          {/* Рамка выделения */}
          {drag?.mode === 'box' && drag.box && (
            <rect
              x={(Math.min(drag.box.x1, drag.box.x2) - cam.tx) / zoom}
              y={(Math.min(drag.box.y1, drag.box.y2) - cam.ty) / zoom}
              width={Math.abs(drag.box.x2 - drag.box.x1) / zoom}
              height={Math.abs(drag.box.y2 - drag.box.y1) / zoom}
              fill="var(--accent, #75d78c)"
              fillOpacity={0.1}
              stroke="var(--accent, #75d78c)"
              strokeWidth={1.2 / zoom}
              strokeDasharray={`${5 / zoom} ${4 / zoom}`}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>

      {/* Легенда сред */}
      <div className="legend">
        {app.cfg.media.filter((m: any) => m.id !== 'any').map((m: any) => (
          <span key={m.id}><i style={{ background: m.color }} />{m.name || m.id}</span>
        ))}
      </div>

      {/* Карточка выбранной связи в легенде (как в прототипе) */}
      {linkSel && (() => {
        const l = doc.links.find((x) => x.id === linkSel);
        if (!l) return null;
        const r = routes.find((x) => x.l.id === l.id);
        const a = doc.elements.find((e) => e.id === l.a.el), b = doc.elements.find((e) => e.id === l.b.el);
        const len = l.lengthM && l.lengthM > 0 ? l.lengthM : r?.length || 0;
        return (
          <div className="card" style={{ position: 'absolute', left: 16, bottom: 44, zIndex: 4, padding: '7px 9px', maxWidth: 320, fontSize: 11.5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <i style={{ width: 8, height: 8, borderRadius: '50%', background: mediaColor(r?.k || l.k || 'any'), display: 'inline-block' }} />
              <b>Труба:</b> {a?.label || l.a.el} → {b?.label || l.b.el}
              <button className="icon-btn" style={{ marginLeft: 'auto', width: 20, height: 20 }} title="Снять выделение" onClick={() => setLinkSel(null)}>✕</button>
            </div>
            <div className="muted small" style={{ marginTop: 3 }}>
              {l.a.port} → {l.b.port} · {mediaName(r?.k || l.k || 'any')} · Ду{l.dn} · {l.material} · {fmt(len, 2)} м{l.lengthM && l.lengthM > 0 ? ' (ручная длина)' : ''}{r?.failed ? ' · трасса не удалась' : ''}
            </div>
          </div>
        );
      })()}

      {/* Миникарта */}
      <div className="minimap" title="Миникарта — нажмите, чтобы вписать схему">
        <svg viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" onClick={fitView} style={{ cursor: 'pointer' }}>
          <rect x={bounds.x} y={bounds.y} width={bounds.w} height={bounds.h} fill="transparent" />
          {routes.map((r) => <polyline key={r.l.id} points={(r as any).pts.map((p: Pt) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--line, #465566)" strokeWidth={6} />)}
          {doc.elements.map((el) => {
            const def = getDef(el, dict);
            if (!def) return null;
            const r = elementRect(el, { [el.type]: def } as any);
            return <rect key={el.id} x={r.l} y={r.t} width={r.r - r.l} height={r.b - r.t} rx={Math.min(r.r - r.l, r.b - r.t) * 0.2} fill={sel.includes(el.id) ? 'var(--accent, #75d78c)' : '#8fa4b7'} />;
          })}
          <rect x={(0 - cam.tx) / zoom} y={(0 - cam.ty) / zoom} width={(svgRef.current?.clientWidth || 800) / zoom} height={(svgRef.current?.clientHeight || 600) / zoom} fill="none" stroke="var(--accent, #75d78c)" strokeWidth={bounds.w / 140} opacity={0.7} />
        </svg>
      </div>

      {/* Контекстное меню */}
      {menu && (
        <div className="popup" style={{ position: 'fixed', left: Math.min(menu.x, window.innerWidth - 210), top: Math.min(menu.y, window.innerHeight - 260) }} onMouseLeave={() => setMenu(null)}>
          {menu.elId ? (
            <>
              <button onClick={() => { const el = doc.elements.find((x) => x.id === menu.elId); if (el) app.openCatalog(el.type); setMenu(null); }}>Редактировать позицию</button>
              <button onClick={() => { duplicateElById(menu.elId!); setMenu(null); }}>Дублировать</button>
              <button onClick={() => { rotateElById(menu.elId!); setMenu(null); }}>Повернуть на 90°</button>
              <button onClick={() => { detachElement(menu.elId!); setMenu(null); }}>Отвязать стыки</button>
              <hr />
              <button onClick={() => { deleteElById(menu.elId!); setMenu(null); }} style={{ color: 'var(--red, #ef6b5f)' }}>Удалить</button>
            </>
          ) : (
            <>
              <button onClick={() => { fitView(); setMenu(null); }}>Вписать схему</button>
              <button onClick={() => { pasteClipboard(); setMenu(null); }}>Вставить</button>
              <button onClick={() => { selectAll(); setMenu(null); }}>Выбрать всё</button>
              <button onClick={() => { copySelection(); setMenu(null); }}>Копировать</button>
              <button onClick={() => { setTool('note'); setMenu(null); }}>Добавить заметку</button>
              <button onClick={() => { if (window.confirm('Очистить схему? Все элементы, трубы, стыки и заметки будут удалены.')) { commit((d) => ({ ...d, elements: [], links: [], joints: [], notes: [] })); setSel([]); setLinkSel(null); } setMenu(null); }} style={{ color: 'var(--red, #ef6b5f)' }}>Очистить схему</button>
              <button onClick={() => { app.setModal('check'); setMenu(null); }}>Проверка схемы</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
