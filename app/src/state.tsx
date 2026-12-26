import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import libraryJson from './library.json';
import type { Item, Issue, Library, Part, Project, Room, RuleResult, Schema, TemplateDef, Workspace } from './types';
import { clamp, download, emptyWorkspace, getDef, migrateSettings, normalizeTemplate, uid, validateDoc, validateItem } from './model';
import { describePair, findPortSnap, issueCounts, issuesByElement, jointGroup, occupiedPorts, portKey, portsMap, routeAll, validateScheme, type PortRef } from './routing';
import { analyzeRules } from './rules';
import { computeHydraulics, type HydroResult } from './hydraulics';
import { initialSim, plant, read, setFeed, tick, toggleEquipment, toggleScenario, type SimState, type SimView } from './sim';
import { makeBoilerScheme, radiatorsFromRooms, loopsFromRooms } from './blueprint.js';

const winAny = window as any;
const cfgRaw: Library = (winAny.__PM2_LIBRARY__ || libraryJson) as Library;
export const cfg: Library = {
  ...cfgRaw,
  templates: (cfgRaw.templates || []).map(normalizeTemplate),
  rules: cfgRaw.rules || [],
  catalog: cfgRaw.catalog || [],
};

export interface Toast { id: string; text: string; kind: 'ok' | 'warn' | 'error' }
export interface HouseProfile { rooms: Room[]; model: Library['model'] }

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Актуальный каталог = эталон library.json + сохранённые правки/пользовательские позиции из localStorage. */
function mergeCatalog(base: Item[], saved: Item[] | null | undefined): Item[] {
  if (!Array.isArray(saved) || !saved.length) return base;
  const byId = new Map(saved.map((i) => [i.id, i]));
  const baseIds = new Set(base.map((i) => i.id));
  const merged = base.map((i) => byId.get(i.id) || i);
  for (const it of saved) if (!baseIds.has(it.id)) merged.push(it);
  return merged;
}

function initialWorkspace(): Workspace {
  let w: Workspace | null = null;
  const raw = loadJSON<any>('pm2_workspace', null);
  if (raw?.projects?.length) {
    try {
      const projects: Project[] = raw.projects
        .filter((p: any) => p?.id && p?.doc?.elements)
        .map((p: any) => ({ ...p, doc: migrateSettings(p.doc) }));
      if (projects.length) {
        w = {
          active: projects.some((p) => p.id === raw.active) ? raw.active : projects[0].id,
          projects,
          catalog: Array.isArray(raw.catalog) && raw.catalog.length ? raw.catalog : null,
          stamp: raw.stamp || Date.now(),
          theme: raw.theme === 'light' ? 'light' : 'dark',
        };
      }
    } catch { /* ignore */ }
  }
  if (!w) w = emptyWorkspace(cfg);
  if (!w.catalog) {
    const saved = loadJSON<Item[] | null>('pm2_catalog', null);
    if (Array.isArray(saved) && saved.length) w.catalog = saved;
  }
  return w;
}

function initialHouse(): HouseProfile {
  const h = loadJSON<HouseProfile | null>('pm2_house', null);
  if (h && Array.isArray(h.rooms) && h.rooms.length && h.model) return { rooms: h.rooms, model: { ...cfg.model, ...h.model } };
  return { rooms: cfg.rooms.map((r) => ({ ...r })), model: { ...cfg.model } };
}

interface Ctx {
  cfg: Library;
  catalog: Item[];
  dict: Record<string, Item>;
  mediaColor: (k: string) => string;
  mediaName: (k: string) => string;
  work: Workspace;
  project: Project;
  doc: Schema;
  setWork: React.Dispatch<React.SetStateAction<Workspace>>;
  commit: (fn: (d: Schema) => Schema, opts?: { noHistory?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  histLen: number;
  saveState: 'saving' | 'saved' | 'error';
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  tab: 'scheme' | 'spec' | 'info';
  setTab: (t: 'scheme' | 'spec' | 'info') => void;
  sel: string[];
  linkSel: string | null;
  setSel: (ids: string[]) => void;
  setLinkSel: (id: string | null) => void;
  hoverEl: string | null;
  setHoverEl: (id: string | null) => void;
  tool: 'select' | 'pan' | 'pipe' | 'note';
  setTool: (t: 'select' | 'pan' | 'pipe' | 'note') => void;
  portFrom: string | null;
  setPortFrom: (k: string | null) => void;
  cam: { tx: number; ty: number; zoom: number };
  setCam: React.Dispatch<React.SetStateAction<{ tx: number; ty: number; zoom: number }>>;
  fitView: () => void;
  screenToWorld: (sx: number, sy: number) => { x: number; y: number };
  worldToScreen: (x: number, y: number) => { x: number; y: number };
  routes: ReturnType<typeof routeAll>;
  issues: Issue[];
  rules: RuleResult[];
  counts: { errors: number; warns: number };
  rulesCounts: { ok: number; fail: number; na: number; info: number };
  issueMap: Map<string, Issue[]>;
  ports: Map<string, PortRef>;
  occupied: Set<string>;
  live: boolean;
  toggleLive: (on?: boolean) => void;
  sim: SimState;
  view: SimView;
  paused: boolean;
  setPaused: (p: boolean) => void;
  resetSim: () => void;
  setSpeed: (v: number) => void;
  toggleScn: (id: string) => void;
  toggleEq: (p: Part) => void;
  setFeedOn: (on: boolean) => void;
  pl: ReturnType<typeof plant>;
  hydro: HydroResult;
  house: HouseProfile;
  setHouseProfile: (h: HouseProfile, silent?: boolean) => void;
  resetHouse: () => void;
  toasts: Toast[];
  toast: (text: string, kind?: 'ok' | 'warn' | 'error') => void;
  highlight: Set<string>;
  flashHighlight: (ids: string[]) => void;
  modal: string | null;
  setModal: (m: string | null) => void;
  catEdit: { open: boolean; itemId?: string };
  openCatalog: (itemId?: string) => void;
  closeCatalog: () => void;
  saveItem: (item: Item) => { affected: number; broken: number };
  importCatalog: (items: Item[]) => void;
  resetCatalog: () => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  templates: TemplateDef[];
  customTemplates: TemplateDef[];
  newProject: (name: string, doc: Schema, live?: boolean) => void;
  createFromTemplate: (tpl: TemplateDef, live?: boolean) => void;
  activateProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  duplicateProject: (id: string) => void;
  deleteProject: (id: string) => void;
  saveAsTemplate: (name: string) => void;
  removeTemplate: (id: string) => void;
  importTemplate: (data: any) => void;
  exportProject: () => void;
  importProject: (data: any, name: string) => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  duplicateSelection: () => void;
  deleteSelection: () => void;
  selectAll: () => void;
  addElement: (itemId: string, x?: number, y?: number) => Part | null;
  connectPorts: (fromKey: string, toKey: string) => boolean;
  detachElement: (elId: string) => void;
  rotateSelection: (deg: number) => void;
  toggleLayer: (layer: string) => void;
  toggleLock: (layer: string) => void;
  setSetting: <K extends keyof Schema['settings']>(key: K, value: Schema['settings'][K]) => void;
  /** ED-04: перепривязка после сохранения позиции каталога */
  remapResult: { affected: number; broken: number } | null;
}

const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [work, setWorkState] = useState<Workspace>(initialWorkspace);
  const workRef = useRef(work);
  workRef.current = work;
  const [house, setHouse] = useState<HouseProfile>(initialHouse);
  const [customTemplates, setCustomTemplates] = useState<TemplateDef[]>(() => loadJSON<TemplateDef[]>('pm2_templates_v1', []));
  const [favorites, setFavorites] = useState<string[]>(() => loadJSON<string[]>('pm2_favorites_v1', []));
  useEffect(() => { try { localStorage.setItem('pm2_favorites_v1', JSON.stringify(favorites)); } catch { /* ignore */ } }, [favorites]);
  const toggleFavorite = (id: string) => setFavorites((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saved');
  const [tab, setTab] = useState<'scheme' | 'spec' | 'info'>('scheme');
  const [sel, setSelState] = useState<string[]>([]);
  const [linkSel, setLinkSelState] = useState<string | null>(null);
  const [hoverEl, setHoverEl] = useState<string | null>(null);
  const [tool, setTool] = useState<'select' | 'pan' | 'pipe' | 'note'>('select');
  const [portFrom, setPortFrom] = useState<string | null>(null);
  const [cam, setCam] = useState({ tx: 40, ty: 40, zoom: 0.8 });
  const [modal, setModalState] = useState<string | null>(() => (loadJSON<any>('pm2_workspace', null) ? null : 'start'));
  const [catEdit, setCatEdit] = useState<{ open: boolean; itemId?: string }>({ open: false });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [paused, setPaused] = useState(false);
  const [remapResult, setRemapResult] = useState<{ affected: number; broken: number } | null>(null);
  const undoRef = useRef<Schema[]>([]);
  const redoRef = useRef<Schema[]>([]);
  const [, bumpHist] = useReducer((x: number) => x + 1, 0);
  const clipboardRef = useRef<{ elements: Part[]; links: Schema['links']; joints: Schema['joints'] } | null>(null);
  const highlightTimer = useRef<number | undefined>(undefined);

  const project = work.projects.find((p) => p.id === work.active) || work.projects[0];
  const doc = project.doc;
  const live = !!project.live;
  const liveRef = useRef(live);
  liveRef.current = live;

  const catalog = useMemo(() => mergeCatalog(cfg.catalog, work.catalog), [work.catalog]);
  const dict = useMemo(() => Object.fromEntries(catalog.map((i) => [i.id, i])) as Record<string, Item>, [catalog]);
  const mediaMap = useMemo(() => Object.fromEntries(cfg.media.map((m) => [m.id, m])), []);
  const mediaColor = (k: string) => mediaMap[k]?.color || '#8a99aa';
  const mediaName = (k: string) => mediaMap[k]?.name || k;

  const templates = useMemo<TemplateDef[]>(() => [...cfg.templates, ...customTemplates], [customTemplates]);

  const setSel = (ids: string[]) => {
    setSelState(ids);
    if (ids.length) setLinkSelState(null);
  };
  const setLinkSel = (id: string | null) => {
    setLinkSelState(id);
    if (id) setSelState([]);
  };

  const toast = (text: string, kind: 'ok' | 'warn' | 'error' = 'ok') => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  };

  const toastRef = useRef(toast);
  toastRef.current = toast;

  // ---------- сохранение (local-first) ----------
  useEffect(() => {
    setSaveState('saving');
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem('pm2_workspace', JSON.stringify(work));
        if (work.catalog) localStorage.setItem('pm2_catalog', JSON.stringify(work.catalog));
        localStorage.setItem('pm2_projects', JSON.stringify(work.projects));
        localStorage.setItem('pm2_active', work.active);
        setSaveState('saved');
        if (winAny.__PM2_API__ === true) {
          fetch('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(work) }).catch(() => undefined);
        }
      } catch {
        setSaveState('error');
        toastRef.current('Не удалось сохранить проект на устройстве (переполнено хранилище?)', 'error');
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [work]);

  useEffect(() => {
    document.documentElement.dataset.theme = work.theme;
  }, [work.theme]);

  useEffect(() => {
    try { localStorage.setItem('pm2_house', JSON.stringify(house)); } catch { /* ignore */ }
  }, [house]);

  useEffect(() => {
    try { localStorage.setItem('pm2_templates_v1', JSON.stringify(customTemplates)); } catch { /* ignore */ }
  }, [customTemplates]);

  // ---------- история и коммиты ----------
  const commit = (fn: (d: Schema) => Schema, opts: { noHistory?: boolean } = {}) => {
    const w = workRef.current;
    const p = w.projects.find((x) => x.id === w.active) || w.projects[0];
    if (!p) return;
    const next = fn(p.doc);
    if (next === p.doc) return;
    if (!opts.noHistory && !liveRef.current) {
      undoRef.current = [...undoRef.current.slice(-248), p.doc];
      redoRef.current = [];
      bumpHist();
    }
    const nextWork = { ...w, stamp: Date.now(), projects: w.projects.map((x) => (x.id === p.id ? { ...x, doc: next } : x)) };
    workRef.current = nextWork;
    setWorkState(nextWork);
  };

  const undo = () => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    const w = workRef.current;
    const p = w.projects.find((x) => x.id === w.active) || w.projects[0];
    redoRef.current.push(p.doc);
    const nextWork = { ...w, projects: w.projects.map((x) => (x.id === p.id ? { ...x, doc: prev } : x)) };
    workRef.current = nextWork;
    setWorkState(nextWork);
    bumpHist();
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (!next) return;
    const w = workRef.current;
    const p = w.projects.find((x) => x.id === w.active) || w.projects[0];
    undoRef.current.push(p.doc);
    const nextWork = { ...w, projects: w.projects.map((x) => (x.id === p.id ? { ...x, doc: next } : x)) };
    workRef.current = nextWork;
    setWorkState(nextWork);
    bumpHist();
  };

  const setWork: React.Dispatch<React.SetStateAction<Workspace>> = (action) => {
    setWorkState((prev) => {
      const next = typeof action === 'function' ? (action as (w: Workspace) => Workspace)(prev) : action;
      workRef.current = next;
      return next;
    });
  };

  // ---------- производные данные ----------
  const cfgHouse = useMemo<Library>(() => ({ ...cfg, rooms: house.rooms, model: house.model }), [house]);
  const pl = useMemo(() => plant(doc, dict, cfgHouse, house.rooms, house.model), [doc, dict, cfgHouse]);
  const routes = useMemo(() => routeAll(doc, dict), [doc, dict]);
  const issues = useMemo(() => validateScheme(doc, dict, routes), [doc, dict, routes]);
  const rules = useMemo(() => analyzeRules(doc, dict, cfg.rules || []), [doc, dict]);
  const counts = useMemo(() => issueCounts(issues), [issues]);
  const rulesCounts = useMemo(
    () => ({
      ok: rules.filter((r) => r.status === 'ok').length,
      fail: rules.filter((r) => r.status === 'fail').length,
      na: rules.filter((r) => r.status === 'na').length,
      info: rules.filter((r) => r.status === 'info').length,
    }),
    [rules],
  );
  const issueMap = useMemo(() => issuesByElement(issues), [issues]);
  const ports = useMemo(() => portsMap(doc, dict), [doc, dict]);
  const occupied = useMemo(() => occupiedPorts(doc), [doc]);
  const hydro = useMemo(() => computeHydraulics(doc, dict, pl, routes), [doc, dict, pl, routes]);

  // ---------- живой режим ----------
  const [sim, setSim] = useState<SimState>(() => initialSim(pl));
  const simInitializedFor = useRef(doc);
  useEffect(() => {
    if (simInitializedFor.current !== doc && !live) {
      simInitializedFor.current = doc;
    }
  }, [doc, live]);
  const plRef = useRef(pl);
  plRef.current = pl;
  useEffect(() => {
    if (!live || paused || tab !== 'scheme') return;
    const speed = doc.settings.speed || 1;
    const t = window.setInterval(() => setSim((s) => tick(s, plRef.current)), Math.max(50, 1000 / speed));
    return () => window.clearInterval(t);
  }, [live, paused, tab, doc.settings.speed]);
  const view = useMemo(() => read(sim, pl), [sim, pl]);

  const resetSim = () => {
    setSim(initialSim(plRef.current));
    setPaused(false);
  };
  const toggleLive = (on?: boolean) => {
    const next = on ?? !liveRef.current;
    if (next) {
      setSim(initialSim(plRef.current));
      setPaused(false);
      setTab('scheme');
      setSelState([]);
      setLinkSelState(null);
      setPortFrom(null);
      setTool('select');
      toast('Живой режим включён: топология заблокирована', 'ok');
    } else {
      toast('Живой режим выключен — режим редактирования', 'ok');
    }
    setWork((w) => ({ ...w, stamp: Date.now(), projects: w.projects.map((p) => (p.id === w.active ? { ...p, live: next } : p)) }));
  };
  const setSpeed = (v: number) => commit((d) => ({ ...d, settings: { ...d.settings, speed: v } }), { noHistory: true });
  const toggleScn = (id: string) => setSim((s) => toggleScenario(s, plRef.current, cfg, id));
  const toggleEq = (p: Part) => setSim((s) => toggleEquipment(s, p));
  const setFeedOn = (on: boolean) => setSim((s) => setFeed(s, on));

  // ---------- камера ----------
  const worldToScreen = (x: number, y: number) => ({ x: x * cam.zoom + cam.tx, y: y * cam.zoom + cam.ty });
  const screenToWorld = (sx: number, sy: number) => ({ x: (sx - cam.tx) / cam.zoom, y: (sy - cam.ty) / cam.zoom });
  const fitView = () => {
    const el = document.querySelector('.board') as HTMLElement | null;
    const cw = el?.clientWidth || window.innerWidth - 484;
    const ch = el?.clientHeight || window.innerHeight - 156;
    const list = doc.elements;
    if (!list.length) { setCam({ tx: cw / 2, ty: ch / 2, zoom: 1 }); return; }
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const e of list) {
      const d = getDef(e, dict);
      const w = d?.w || 50, h = d?.h || 50;
      x1 = Math.min(x1, e.x - w / 2); x2 = Math.max(x2, e.x + w / 2);
      y1 = Math.min(y1, e.y - h / 2); y2 = Math.max(y2, e.y + h / 2);
    }
    for (const r of routes) for (const pt of r.pts) { x1 = Math.min(x1, pt.x); x2 = Math.max(x2, pt.x); y1 = Math.min(y1, pt.y); y2 = Math.max(y2, pt.y); }
    const bw = Math.max(100, x2 - x1), bh = Math.max(100, y2 - y1);
    const zoom = clamp(Math.min((cw - 90) / bw, (ch - 110) / bh), 0.15, 2.2);
    setCam({ tx: (cw - bw * zoom) / 2 - x1 * zoom, ty: (ch - bh * zoom) / 2 - y1 * zoom, zoom });
  };

  // ---------- действия с выделением ----------
  const lockCheck = (layer: string, label: string): boolean => {
    const w = workRef.current;
    const d = (w.projects.find((p) => p.id === w.active) || w.projects[0]).doc;
    if ((d.settings.locked || []).includes(layer)) {
      toast(`Слой «${label}» заблокирован — снимите замок в статус-баре`, 'warn');
      return true;
    }
    return false;
  };
  const deleteSelection = () => {
    if (liveRef.current) { toast('В живом режиме топология заблокирована', 'warn'); return; }
    if (linkSel) {
      if (lockCheck('pipes', 'Трубы')) return;
      commit((d) => ({ ...d, links: d.links.filter((l) => l.id !== linkSel) }));
      setLinkSelState(null);
      toast('Труба удалена');
      return;
    }
    if (!sel.length) return;
    if (lockCheck('parts', 'Оборудование')) return;
    const ids = new Set(sel);
    commit((d) => ({
      ...d,
      elements: d.elements.filter((e) => !ids.has(e.id)),
      links: d.links.filter((l) => !ids.has(l.a.el) && !ids.has(l.b.el)),
      joints: d.joints.filter((j) => !ids.has(j.a.el) && !ids.has(j.b.el)),
    }));
    setSelState([]);
    toast(`Удалено элементов: ${sel.length}`);
  };

  const copySelection = () => {
    const ids = new Set(sel);
    if (!ids.size) return;
    clipboardRef.current = {
      elements: structuredClone(doc.elements.filter((e) => ids.has(e.id))),
      links: structuredClone(doc.links.filter((l) => ids.has(l.a.el) && ids.has(l.b.el))),
      joints: structuredClone(doc.joints.filter((j) => ids.has(j.a.el) && ids.has(j.b.el))),
    };
    toast(`Скопировано элементов: ${ids.size}`);
  };

  const pasteClipboard = () => {
    if (liveRef.current) { toast('В живом режиме топология заблокирована', 'warn'); return; }
    if (lockCheck('parts', 'Оборудование')) return;
    const clip = clipboardRef.current;
    if (!clip?.elements.length) return;
    const map = new Map<string, string>();
    const dx = 30, dy = 30;
    const els = clip.elements.map((e) => {
      const id = uid();
      map.set(e.id, id);
      return { ...structuredClone(e), id, x: e.x + dx, y: e.y + dy };
    });
    const links = clip.links.flatMap((l) => {
      const a = map.get(l.a.el), b = map.get(l.b.el);
      return a && b ? [{ ...structuredClone(l), id: uid(), a: { el: a, port: l.a.port }, b: { el: b, port: l.b.port }, plan: l.plan?.map((p) => ({ x: p.x + dx, y: p.y + dy })) }] : [];
    });
    const joints = clip.joints.flatMap((j) => {
      const a = map.get(j.a.el), b = map.get(j.b.el);
      return a && b ? [{ id: uid(), a: { el: a, port: j.a.port }, b: { el: b, port: j.b.port } }] : [];
    });
    commit((d) => ({ ...d, elements: [...d.elements, ...els], links: [...d.links, ...links], joints: [...d.joints, ...joints] }));
    setSelState(els.map((e) => e.id));
    toast(`Вставлено элементов: ${els.length}`);
  };
  const duplicateSelection = () => { copySelection(); pasteClipboard(); };

  const selectAll = () => setSelState(doc.elements.map((e) => e.id));

  const addElement = (itemId: string, x?: number, y?: number) => {
    if (liveRef.current) { toast('В живом режиме топология заблокирована — выключите живой режим', 'warn'); return null; }
    if (lockCheck('parts', 'Оборудование')) return null;
    const item = dict[itemId];
    if (!item) { toast('Позиция не найдена: ' + itemId, 'error'); return null; }
    const bx = x ?? Math.round(((window.innerWidth / 2 - cam.tx) / cam.zoom) / 10) * 10;
    const by = y ?? Math.round((((window.innerHeight - 40) / 2 - cam.ty) / cam.zoom) / 10) * 10;
    const part: Part = {
      id: uid(), type: item.id, x: Math.round(bx), y: Math.round(by), rot: 0, label: item.name,
      dn: item.params?.dn ?? 20, load: item.params?.power ?? 0, loopLen: item.params?.length ?? 0,
      loopStep: item.params?.step ?? 0, flux: item.params?.flow ?? 0, roomId: '', closed: false, dP_kPa: item.params?.dP_kPa ?? 0,
    };
    if (item.id.startsWith('custom_')) part.original = item;
    commit((d) => ({ ...d, elements: [...d.elements, part] }));
    setSelState([part.id]);
    setTab('scheme');
    toast(`Добавлено: ${item.name}`);
    return part;
  };

  const connectPorts = (fromKey: string, toKey: string) => {
    if (fromKey === toKey) return false;
    if (lockCheck('parts', 'Оборудование') || lockCheck('ports', 'Порты')) return false;
    const a = ports.get(fromKey), b = ports.get(toKey);
    if (!a || !b) return false;
    if (occupied.has(fromKey) || occupied.has(toKey)) { toast('Порт уже занят', 'warn'); return false; }
    const from = parsePortKey(fromKey);
    const to = parsePortKey(toKey);
    // совместимость по средам
    const viaNode = [a, b].some((p) => (getDef(p.el, dict)?.roles || []).some((r) => ['separator', 'manifold', 'tank', 'mixer'].includes(r)));
    const ka = a.port.k, kb = b.port.k;
    const ok = ka === kb || ka === 'any' || kb === 'any' || (viaNode && ['return:supply', 'cold:hot'].includes([ka, kb].sort().join(':')));
    if (!ok) { toast(`Несовместимые среды: ${describePair(a, b)}`, 'error'); return false; }
    const k = ka !== 'any' ? ka : kb !== 'any' ? kb : 'any';
    const dn = Math.min((getDef(a.el, dict)?.params?.dn || 20), (getDef(b.el, dict)?.params?.dn || 20)) || 20;
    commit((d) => ({
      ...d,
      links: [...d.links, { id: 'p' + uid().slice(0, 8), a: from, b: to, dn, material: 'Сталь', dir: 1, k: k === 'any' ? undefined : k }],
    }));
    toast(`Труба создана: ${a.el.label} → ${b.el.label}`);
    return true;
  };

  const detachElement = (elId: string) => {
    if (lockCheck('parts', 'Оборудование') || lockCheck('ports', 'Порты')) return;
    commit((d) => ({ ...d, joints: d.joints.filter((j) => j.a.el !== elId && j.b.el !== elId) }));
    toast('Стыки элемента отвязаны — группа распалась');
  };

  const rotateSelection = (deg: number) => {
    if (!sel.length) return;
    if (lockCheck('parts', 'Оборудование')) return;
    const ids = new Set(sel);
    commit((d) => ({ ...d, elements: d.elements.map((e) => (ids.has(e.id) ? { ...e, rot: ((e.rot + deg) % 360 + 360) % 360 } : e)) }));
  };

  const toggleLayer = (layer: string) => {
    commit((d) => {
      const hidden = d.settings.hidden.includes(layer) ? d.settings.hidden.filter((h) => h !== layer) : [...d.settings.hidden, layer];
      return { ...d, settings: { ...d.settings, hidden } };
    });
  };
  const toggleLock = (layer: string) => {
    const w = workRef.current;
    const d0 = (w.projects.find((p) => p.id === w.active) || w.projects[0]).doc;
    const locked = (d0.settings.locked || []).includes(layer);
    commit((d) => {
      const cur = d.settings.locked || [];
      return { ...d, settings: { ...d.settings, locked: cur.includes(layer) ? cur.filter((x) => x !== layer) : [...cur, layer] } };
    }, { noHistory: true });
    toast(locked ? 'Слой разблокирован' : 'Слой заблокирован', locked ? 'ok' : 'warn');
  };
  const setSetting = <K extends keyof Schema['settings']>(key: K, value: Schema['settings'][K]) => {
    commit((d) => ({ ...d, settings: { ...d.settings, [key]: value } }), { noHistory: true });
  };

  // ---------- проекты и шаблоны ----------
  const newProject = (name: string, newDoc: Schema, startLive = false) => {
    const p: Project = { id: uid(), name: name.trim() || 'Новый проект', doc: structuredClone(newDoc), live: startLive };
    undoRef.current = []; redoRef.current = [];
    setWork((w) => ({ ...w, active: p.id, stamp: Date.now(), projects: [...w.projects, p] }));
    setSelState([]); setLinkSelState(null); setTab('scheme'); setModalState(null); setPortFrom(null);
    if (startLive) { setSim(initialSim(plant(p.doc, dict, cfgHouse, house.rooms, house.model))); setPaused(false); }
    bumpHist();
    toast(`Проект «${p.name}» создан` + (startLive ? ', живой режим включён' : ''));
  };
  const createFromTemplate = (tpl: TemplateDef, startLive?: boolean) => {
    const useLive = startLive ?? tpl.id === 'main';
    newProject(tpl.name, tpl.doc, useLive);
  };
  const activateProject = (id: string) => {
    setWork((w) => ({ ...w, active: id, stamp: Date.now() }));
    setSelState([]); setLinkSelState(null); undoRef.current = []; redoRef.current = []; bumpHist();
    setModalState(null);
    const p = work.projects.find((x) => x.id === id);
    if (p?.live) { setSim(initialSim(plant(p.doc, dict, cfgHouse, house.rooms, house.model))); setPaused(false); }
    toast(`Проект «${p?.name || ''}» открыт`);
  };
  const renameProject = (id: string, name: string) => {
    if (!name.trim()) return;
    setWork((w) => ({ ...w, projects: w.projects.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) }));
  };
  const duplicateProject = (id: string) => {
    const src = work.projects.find((p) => p.id === id);
    if (!src) return;
    const copy: Project = { ...structuredClone(src), id: uid(), name: src.name + ' (копия)' };
    setWork((w) => ({ ...w, active: copy.id, projects: [...w.projects, copy] }));
    toast(`Создана копия: ${copy.name}`);
  };
  const deleteProject = (id: string) => {
    if (work.projects.length <= 1) { toast('Нельзя удалить последний проект', 'warn'); return; }
    const rest = work.projects.filter((p) => p.id !== id);
    const active = work.active === id ? rest[0].id : work.active;
    setWork((w) => ({ ...w, active, projects: rest }));
    toast('Проект удалён');
  };
  const saveAsTemplate = (name: string) => {
    const tpl: TemplateDef = { id: 'tpl_' + uid().slice(0, 8), name: name.trim() || project.name, description: 'Пользовательский шаблон', doc: structuredClone(doc), mode: 'custom' };
    setCustomTemplates((list) => [...list, tpl]);
    toast(`Шаблон «${tpl.name}» сохранён`);
  };
  const removeTemplate = (id: string) => setCustomTemplates((list) => list.filter((t) => t.id !== id));
  const importTemplate = (data: any) => {
    try {
      const d = data?.doc && data.doc.v === 1 ? data.doc : data;
      const valid = validateDoc(structuredClone(d), dict, cfg);
      const tpl: TemplateDef = { id: 'tpl_' + uid().slice(0, 8), name: data?.name || 'Импортированный шаблон', description: 'Импортированный шаблон', doc: valid, mode: 'custom' };
      setCustomTemplates((list) => [...list, tpl]);
      toast(`Шаблон «${tpl.name}» импортирован`);
    } catch (e: any) { toast('Ошибка шаблона: ' + e.message, 'error'); }
  };
  const exportProject = () => {
    download(`${project.name.replace(/[^\wа-яА-ЯёЁ -]/g, '').trim() || 'pipemaster2'}.json`, JSON.stringify({ v: 1, name: project.name, doc }, null, 2));
  };
  const importProject = (data: any, name: string) => {
    try {
      const d = data?.doc && data.doc.v === 1 ? data.doc : data;
      const valid = validateDoc(structuredClone(d), dict, cfg);
      newProject(data?.name || name || 'Импортированный проект', valid, false);
    } catch (e: any) { toast('Ошибка импорта: ' + e.message, 'error'); }
  };

  // ---------- каталог ----------
  const flashHighlight = (ids: string[]) => {
    if (!ids.length) return;
    setHighlight(new Set(ids));
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlight(new Set()), 2300);
  };

  const saveItem = (item: Item): { affected: number; broken: number } => {
    validateItem(item, cfg);
    const oldDef = catalog.find((i) => i.id === item.id);
    const newCatalog = oldDef ? catalog.map((i) => (i.id === item.id ? item : i)) : [...catalog, item];
    const affectedEls = doc.elements.filter((e) => e.type === item.id);
    const affectedIds = affectedEls.map((e) => e.id);
    let broken = 0;
    const mapPort = (end: { el: string; port: string }) => {
      const el = doc.elements.find((e) => e.id === end.el);
      if (!el || el.type !== item.id) return end;
      if (item.ports.some((p) => p.id === end.port)) return end;
      const idx = oldDef?.ports.findIndex((p) => p.id === end.port) ?? -1;
      const np = idx >= 0 ? item.ports[idx]?.id : undefined;
      if (np) return { ...end, port: np };
      broken++;
      return null;
    };
    const remapConns = <T extends { a: { el: string; port: string }; b: { el: string; port: string } }>(arr: T[]): T[] =>
      arr.flatMap((c) => {
        const a = mapPort(c.a), b = mapPort(c.b);
        return a && b ? [{ ...c, a, b }] : [];
      });
    const portsChanged = !oldDef || JSON.stringify(oldDef.ports) !== JSON.stringify(item.ports);
    commit((d) => ({
      ...d,
      elements: d.elements.map((e) => (e.type === item.id && e.original ? { ...e, original: item } : e)),
      links: remapConns(d.links),
      joints: remapConns(d.joints),
    }), { noHistory: true });
    setWork((w) => ({
      ...w,
      stamp: Date.now(),
      catalog: newCatalog,
      projects: w.projects.map((p) => (p.id === w.active && portsChanged && p.live ? { ...p, live: false } : p)),
    }));
    flashHighlight(affectedIds);
    setRemapResult({ affected: affectedIds.length, broken });
    toast(`Позиция обновлена: ${affectedIds.length} элементов` + (broken ? `, разорвано связей: ${broken}` : ''));
    return { affected: affectedIds.length, broken };
  };

  const importCatalog = (items: Item[]) => {
    if (!Array.isArray(items)) throw new Error('Ожидается массив позиций каталога');
    const merged = [...catalog];
    for (const raw of items) {
      const it = { ...raw };
      validateItem(it, cfg);
      const idx = merged.findIndex((m) => m.id === it.id);
      if (idx >= 0) merged[idx] = it; else merged.push(it);
    }
    setWork((w) => ({ ...w, stamp: Date.now(), catalog: merged }));
    toast(`Каталог импортирован: позиций ${merged.length}`);
  };

  const resetCatalog = () => {
    setWork((w) => ({ ...w, stamp: Date.now(), catalog: null }));
    try { localStorage.removeItem('pm2_catalog'); } catch { /* ignore */ }
    toast('Каталог сброшен к эталону');
  };

  // ---------- профиль дома ----------
  const setHouseProfile = (h: HouseProfile, silent = false) => {
    setHouse({ rooms: h.rooms.map((r) => ({ ...r })), model: { ...h.model } });
    if (!silent) toast('Профиль дома сохранён — влияет на живой режим и гидравлику');
  };
  const resetHouse = () => {
    setHouse({ rooms: cfg.rooms.map((r) => ({ ...r })), model: { ...cfg.model } });
    toast('Профиль дома сброшен к примеру «мой дом»');
  };

  const value: Ctx = {
    cfg, catalog, dict, mediaColor, mediaName, work, project, doc, setWork, commit, undo, redo,
    canUndo: undoRef.current.length > 0, canRedo: redoRef.current.length > 0, histLen: undoRef.current.length,
    saveState, theme: work.theme, toggleTheme: () => setWork((w) => ({ ...w, theme: w.theme === 'dark' ? 'light' : 'dark' })),
    tab, setTab, sel, linkSel, setSel, setLinkSel, hoverEl, setHoverEl, tool, setTool, portFrom, setPortFrom,
    cam, setCam, fitView, screenToWorld, worldToScreen, routes, issues, rules, counts, rulesCounts, issueMap, ports, occupied,
    live, toggleLive, sim, view, paused, setPaused, resetSim, setSpeed, toggleScn, toggleEq, setFeedOn, pl, hydro,
    house, setHouseProfile, resetHouse, toasts, toast, highlight, flashHighlight, modal, setModal: setModalState,
    catEdit, openCatalog: (itemId) => setCatEdit({ open: true, itemId }), closeCatalog: () => setCatEdit({ open: false }),
    saveItem, importCatalog, resetCatalog, favorites, toggleFavorite, templates, customTemplates, newProject, createFromTemplate, activateProject,
    renameProject, duplicateProject, deleteProject, saveAsTemplate, removeTemplate, importTemplate, exportProject, importProject,
    copySelection, pasteClipboard, duplicateSelection, deleteSelection, selectAll, addElement, connectPorts, detachElement,
    rotateSelection, toggleLayer, toggleLock, setSetting, remapResult,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function parsePortKey(key: string) {
  const i = key.lastIndexOf('@');
  return { el: key.slice(0, i), port: key.slice(i + 1) };
}

export { jointGroup, portKey };
