import type { Item, Library, Part, Schema, Workspace } from './types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export const fmt = (v: number, digits = 1) =>
  (Number.isFinite(v) ? v : 0).toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const fmtInt = (v: number) => Math.round(v).toLocaleString('ru-RU');

export const timeStr = (sec: number) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export const DISCLAIMER = 'Учебная симуляция, не инженерный расчёт';

export function getDef(part: Part, dict: Record<string, Item>): Item | undefined {
  return dict[part.type] || part.original;
}

export function makePart(item: Item, x: number, y: number): Part {
  const p: Part = {
    id: uid(),
    type: item.id,
    x: Math.round(x),
    y: Math.round(y),
    rot: 0,
    label: item.name,
    dn: item.params?.dn ?? 20,
    load: item.params?.power ?? 0,
    loopLen: item.params?.length ?? 0,
    loopStep: item.params?.step ?? 0,
    flux: item.params?.flow ?? 0,
    roomId: '',
    closed: false,
    dP_kPa: item.params?.dP_kPa ?? 0,
  };
  if (item.id.startsWith('custom_')) p.original = item;
  return p;
}

/** Проверка позиции каталога (ED2-01: расширена params.outlets / пар портов). */
export function validateItem(item: Item, cfg: Pick<Library, 'categories' | 'media'>): void {
  if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(item.id) || item.id in Object.prototype)
    throw new Error('ID: используйте латинские буквы, цифры, – и _');
  if (typeof item.name !== 'string' || !item.name.trim()) throw new Error('Введите название компонента');
  if (!cfg.categories.some((c) => c.id === item.category)) throw new Error('Выберите категорию');
  if (!['модель', 'символ', 'трасса'].includes(item.cls)) throw new Error('Укажите класс');
  if (
    !Number.isFinite(item.w) ||
    !Number.isFinite(item.h) ||
    item.w < 1 ||
    item.h < 1 ||
    item.w > 2000 ||
    item.h > 2000
  )
    throw new Error('Проверьте ширину и высоту');
  if (!Array.isArray(item.shapes) || (!item.shapes.length && item.cls === 'модель'))
    throw new Error('Для модели нужна хотя бы одна фигура');
  if (
    !Array.isArray(item.ports) ||
    !Array.isArray(item.roles) ||
    item.roles.some((r) => typeof r !== 'string') ||
    typeof item.params !== 'object' ||
    !item.params ||
    Array.isArray(item.params) ||
    typeof item.note !== 'string' ||
    (item.alternatives != null && !Array.isArray(item.alternatives))
  )
    throw new Error('Неверный формат параметров');
  for (const key of ['dn', 'power', 'length', 'step', 'flow', 'volume', 'dP_kPa', 'temp', 'outlets'])
    if (item.params[key] != null && (!Number.isFinite(item.params[key]) || item.params[key] < 0))
      throw new Error('Параметр ' + key + ' должен быть неотрицательным числом');
  for (const key of ['title', 'brand', 'layout'])
    if (item.params[key] != null && typeof item.params[key] !== 'string')
      throw new Error('Параметр ' + key + ' должен быть строкой');
  if (item.alternatives?.some((a) => typeof a !== 'string') || typeof item.hidden !== 'boolean')
    throw new Error('Проверьте альтернативы и видимость');
  const ids = new Set<string>();
  for (const port of item.ports) {
    if (typeof port.id !== 'string' || !port.id.trim() || ids.has(port.id.trim()))
      throw new Error('ID портов не должны повторяться или быть пустыми');
    ids.add(port.id.trim());
    if (
      !Number.isFinite(port.x) ||
      !Number.isFinite(port.y) ||
      port.x < 0 ||
      port.y < 0 ||
      port.x > item.w ||
      port.y > item.h
    )
      throw new Error(`Порт «${port.id}» за пределами корпуса`);
    if (!cfg.media.some((m) => m.id === port.k)) throw new Error(`Неизвестная среда: ${port.k}`);
    if (port.opt != null && typeof port.opt !== 'boolean')
      throw new Error(`У порта «${port.id}» неверный признак обязательности`);
  }
  // ED2-01: outlets 1…12 и соответствие числа пар выходов
  if (item.params.outlets != null) {
    const outlets = item.params.outlets;
    if (!Number.isInteger(outlets) || outlets < 1 || outlets > 12)
      throw new Error('Параметр outlets должен быть целым числом 1…12');
    const pairs = new Set<string>();
    for (const port of item.ports) {
      const m = /^o(\d+)_(s|r)$/.exec(port.id);
      if (m) pairs.add(m[1]);
    }
    if (item.id === 'hydraulic_separator_manifold_5') {
      for (let i = 1; i <= 5; i++) {
        if (!ids.has(`o${i}_s`) || !ids.has(`o${i}_r`))
          throw new Error(`Порт o${i} отсутствует у гидрострелки-коллектора`);
      }
    } else if (pairs.size !== outlets) {
      throw new Error(`Число пар выходов (${pairs.size}) не равно params.outlets (${outlets})`);
    }
  }
  for (const sh of item.shapes) {
    if (
      !['rect', 'ellipse', 'circle', 'line', 'path', 'text'].includes(sh.type) ||
      ![sh.x, sh.y, sh.w, sh.h].every(Number.isFinite) ||
      sh.w < 0 ||
      sh.h < 0 ||
      (sh.type === 'path' && (typeof sh.d !== 'string' || !/^\s*[Mm]/.test(sh.d)))
    )
      throw new Error('Проверьте геометрию фигур');
    if (
      [sh.rot, sh.sw, sh.opacity, sh.rx, sh.size, sh.vw, sh.vh].some((v) => v != null && !Number.isFinite(v)) ||
      (sh.sw != null && sh.sw < 0) ||
      (sh.opacity != null && (sh.opacity < 0 || sh.opacity > 1))
    )
      throw new Error('Неверные свойства фигуры');
    if ([sh.text, sh.label].some((v) => v != null && typeof v !== 'string'))
      throw new Error('Текст фигуры должен быть строкой');
    for (const color of [sh.fill, sh.stroke])
      if (
        !(
          color == null ||
          color === 'none' ||
          color === 'currentColor' ||
          /^url\(#pm-[\w-]+\)$/.test(color)
        ) &&
        (typeof color !== 'string' ||
          /url\s*\(/i.test(color) ||
          !color.trim() ||
          (typeof CSS !== 'undefined' && !CSS.supports('color', color)))
      )
        throw new Error('Проверьте цвет заливки и линии');
  }
}

/** Проверка и нормализация импортируемой схемы/проекта. */
export function validateDoc(doc: any, dict: Record<string, Item>, cfg: Pick<Library, 'settings' | 'materials' | 'speeds' | 'categories' | 'media'>): Schema {
  if (doc?.v !== 1 || !Array.isArray(doc.elements) || !Array.isArray(doc.links) || !Array.isArray(doc.joints))
    throw new Error('В файле нет схемы PipeMaster 2');
  const ids = new Set<string>();
  for (const p of doc.elements) {
    if (!p.id || typeof p.id !== 'string' || ids.has(p.id) || ![p.x, p.y, p.rot].every(Number.isFinite))
      throw new Error('Неверные координаты или ID');
    ids.add(p.id);
    const d = dict[p.type] || p.original;
    if (!d || !d.ports) throw new Error('Не найден компонент: ' + p.type);
    if (p.original) validateItem(p.original, cfg);
    if (
      typeof p.label !== 'string' ||
      ![p.dn, p.load, p.loopLen, p.loopStep, p.flux, p.dP_kPa].every(Number.isFinite)
    )
      throw new Error('Проверьте параметры элемента ' + p.id);
  }
  const usedPorts = new Set<string>();
  for (const p of [...doc.links, ...doc.joints]) {
    if (!p.id || ids.has(p.id) || p.a?.el === p.b?.el || !ids.has(p.a.el) || !ids.has(p.b.el))
      throw new Error('Неверный адрес соединения');
    ids.add(p.id);
    for (const e of [p.a, p.b]) {
      const key = e.el + '@' + e.port;
      if (usedPorts.has(key)) throw new Error('Порт соединён дважды: ' + key);
      usedPorts.add(key);
    }
  }
  for (const p of doc.links) {
    if (p.material === 'сталь') p.material = 'Сталь';
    if (!cfg.materials.includes(p.material) || !(p.dn > 0) || !Number.isFinite(p.dn))
      throw new Error('Неверный материал или диаметр трубы');
    if (p.plan && (!Array.isArray(p.plan) || p.plan.some((pt: any) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y))))
      throw new Error('Проверьте точки трассы');
  }
  doc.settings = { ...cfg.settings, ...doc.settings };
  if (
    !Array.isArray(doc.settings.hidden) ||
    !Array.isArray(doc.settings.locked) ||
    !Number.isFinite(doc.settings.grid) ||
    doc.settings.grid < 2 ||
    doc.settings.grid > 100 ||
    !cfg.speeds.includes(doc.settings.speed)
  )
    throw new Error('Неверные настройки схемы');
  return doc as Schema;
}

/** Миграция старых настроек: «ports» в hidden больше не скрывается по умолчанию (UI2-01/ED2-06). */
export function migrateSettings(schema: Schema): Schema {
  const s = schema.settings || ({} as Schema['settings']);
  const hidden = Array.isArray(s.hidden) ? s.hidden.filter((h) => h !== 'ports') : [];
  return { ...schema, settings: { ...s, hidden, locked: Array.isArray(s.locked) ? s.locked : [] } };
}

export function download(name: string, data: string | Blob, type = 'application/json') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function openJson(onData: (data: any, name: string) => void, onError: (msg: string) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 3.9e6) throw new Error('Размер файла больше 3,9 МБ');
      onData(JSON.parse(await file.text()), file.name.replace(/\.json$/i, ''));
    } catch (e: any) {
      onError(e instanceof SyntaxError ? 'Не удалось прочитать JSON' : e.message);
    }
  };
  input.click();
}

export function emptyWorkspace(cfg: Library): Workspace {
  const tpl = cfg.templates[0];
  const project = { id: uid(), name: tpl.name, doc: structuredClone(tpl.doc), live: true };
  return { active: project.id, projects: [project], catalog: null, stamp: Date.now(), theme: 'dark' };
}

export function normalizeTemplate(tpl: any): any {
  try {
    const doc = structuredClone(tpl.doc);
    if (doc?.settings) doc.settings.hidden = (doc.settings.hidden || []).filter((h: string) => h !== 'ports');
    return { ...tpl, doc };
  } catch {
    return tpl;
  }
}
