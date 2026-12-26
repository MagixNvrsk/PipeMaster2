// Генерация канона app/src/library.json из base-library.json (снимок прототипа).
// Запуск: npm run library:build
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBoilerScheme } from '../src/blueprint.js';
import { buildPrototypeArt } from './pm2-artwork.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const basePath = path.join(here, 'base-library.json');
const outPath = path.join(here, '..', 'src', 'library.json');
const lib = JSON.parse(fs.readFileSync(basePath, 'utf8'));

// 1. Порты видны по умолчанию (UI2-01)
lib.settings.hidden = (lib.settings.hidden || []).filter((h) => h !== 'ports');
for (const t of lib.templates) {
  if (t.doc?.settings) t.doc.settings.hidden = (t.doc.settings.hidden || []).filter((h) => h !== 'ports');
}

// 2. Среды: добавляем drain и прочие из ТЗ (аддитивно)
const haveMedia = new Set(lib.media.map((m) => m.id));
for (const [id, name, color] of [
  ['drain', 'Слив', '#8a99aa'],
  ['glycol', 'Гликоль', '#8b6fd6'],
  ['fuel', 'Топливо', '#b7793f'],
  ['flue', 'Дымоход', '#9aa7b2'],
  ['air', 'Воздух', '#9cc4e4'],
]) {
  if (!haveMedia.has(id)) lib.media.push({ id, name, color });
}

// 3. Три новые позиции каталога (часть 09)
function manifoldShapes(w, h, outlets) {
  const shapes = [];
  const bodyX = 22;
  const bodyW = 24;
  shapes.push({ type: 'rect', x: bodyX, y: 24, w: bodyW, h: h - 48, rx: 6, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1.2 });
  shapes.push({ type: 'rect', x: bodyX + 4, y: 28, w: 5, h: h - 56, rx: 2.5, fill: '#ffffff55', stroke: 'none', sw: 0 });
  for (let i = 1; i <= outlets; i++) {
    const ys = 110 + (i - 1) * 60;
    const yr = ys + 24;
    shapes.push({ type: 'rect', x: bodyX + bodyW - 2, y: ys - 5, w: w - bodyX - bodyW + 2, h: 10, rx: 2, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 0.8 });
    shapes.push({ type: 'rect', x: bodyX + bodyW - 2, y: yr - 5, w: w - bodyX - bodyW + 2, h: 10, rx: 2, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 0.8 });
    shapes.push({ type: 'circle', x: w - 13, y: ys - 4, w: 8, h: 8, fill: '#f0846a', stroke: 'none', sw: 0 });
    shapes.push({ type: 'circle', x: w - 13, y: yr - 4, w: 8, h: 8, fill: '#5aa7e8', stroke: 'none', sw: 0 });
    shapes.push({ type: 'text', x: w - 24, y: yr + 4, w: 16, h: 10, text: `o${i}`, size: 8, fill: '#c9d4de', stroke: 'none', sw: 0, anchor: 'end' });
  }
  // входы слева
  shapes.push({ type: 'rect', x: 2, y: 35, w: bodyX - 2, h: 10, rx: 2, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 0.8 });
  shapes.push({ type: 'rect', x: 2, y: 65, w: bodyX - 2, h: 10, rx: 2, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 0.8 });
  shapes.push({ type: 'circle', x: 5, y: 37, w: 6, h: 6, fill: '#f0846a', stroke: 'none', sw: 0 });
  shapes.push({ type: 'circle', x: 5, y: 67, w: 6, h: 6, fill: '#5aa7e8', stroke: 'none', sw: 0 });
  shapes.push({ type: 'text', x: 0, y: 24, w: 22, h: 9, text: 'in', size: 7.5, fill: '#9fb0bf', stroke: 'none', sw: 0, anchor: 'start' });
  // сервис
  shapes.push({ type: 'rect', x: w / 2 - 4, y: 2, w: 8, h: 22, rx: 1.5, fill: 'url(#pm-brass)', stroke: '#855a29', sw: 0.7 });
  shapes.push({ type: 'rect', x: w / 2 - 4, y: h - 24, w: 8, h: 22, rx: 1.5, fill: 'url(#pm-brass)', stroke: '#855a29', sw: 0.7 });
  shapes.push({ type: 'text', x: 0, y: 0, w: 15, h: 8, text: 'av', size: 7, fill: '#9fb0bf', stroke: 'none', sw: 0, anchor: 'start' });
  shapes.push({ type: 'text', x: 0, y: h - 9, w: 15, h: 8, text: 'dr', size: 7, fill: '#9fb0bf', stroke: 'none', sw: 0, anchor: 'start' });
  return shapes;
}

function makeManifoldItem(id, name, outlets) {
  const w = 68;
  const h = outlets === 10 ? 760 : 620;
  const ports = [
    { id: 'in_s', k: 'supply', x: 0, y: 40 },
    { id: 'in_r', k: 'return', x: 0, y: 70 },
  ];
  for (let i = 1; i <= outlets; i++) {
    ports.push({ id: `o${i}_s`, k: 'supply', x: 68, y: 110 + (i - 1) * 60 });
    ports.push({ id: `o${i}_r`, k: 'return', x: 68, y: 134 + (i - 1) * 60 });
  }
  ports.push({ id: 'av', k: 'any', x: 34, y: 0, opt: true });
  ports.push({ id: 'dr', k: 'return', x: 34, y: h, opt: true });
  return {
    id,
    name,
    category: 'distribution',
    cls: 'модель',
    w,
    h,
    shapes: manifoldShapes(w, h, outlets),
    ports,
    roles: ['manifold', 'distribution'],
    params: { dn: 32, outlets },
    note: `Коллектор отопления, ${outlets} пар выходов`,
    hidden: false,
  };
}

function separatorShapes() {
  const shapes = [];
  // вертикальная колба
  shapes.push({ type: 'rect', x: 18, y: 18, w: 84, h: 264, rx: 24, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1.4 });
  shapes.push({ type: 'rect', x: 26, y: 26, w: 12, h: 248, rx: 6, fill: '#ffffff55', stroke: 'none', sw: 0 });
  shapes.push({ type: 'rect', x: 70, y: 34, w: 10, h: 232, rx: 5, fill: '#00000022', stroke: 'none', sw: 0 });
  // боковой патрубок справа
  shapes.push({ type: 'rect', x: 98, y: 112, w: 22, h: 76, rx: 5, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1.2 });
  // патрубки вверх/вниз
  for (const [x, y, w, h] of [
    [4, 2, 14, 20], [18, 2, 14, 20], [78, 2, 14, 20], [92, 2, 14, 20],
    [4, 278, 14, 20], [18, 278, 14, 20], [78, 278, 14, 20], [92, 278, 14, 20],
  ]) shapes.push({ type: 'rect', x, y, w, h, rx: 2, fill: 'url(#pm-gold)', stroke: '#855a29', sw: 0.8 });
  // сервис
  shapes.push({ type: 'rect', x: 41, y: 2, w: 10, h: 18, rx: 2, fill: 'url(#pm-brass)', stroke: '#855a29', sw: 0.7 });
  shapes.push({ type: 'rect', x: 39, y: 280, w: 10, h: 18, rx: 2, fill: 'url(#pm-brass)', stroke: '#855a29', sw: 0.7 });
  shapes.push({ type: 'rect', x: 57, y: 280, w: 10, h: 18, rx: 2, fill: 'url(#pm-brass)', stroke: '#855a29', sw: 0.7 });
  // маркеры сред
  shapes.push({ type: 'circle', x: 4, y: 86, w: 8, h: 8, fill: '#f0846a', stroke: 'none', sw: 0 });
  shapes.push({ type: 'circle', x: 4, y: 196, w: 8, h: 8, fill: '#5aa7e8', stroke: 'none', sw: 0 });
  shapes.push({ type: 'circle', x: 112, y: 116, w: 8, h: 8, fill: '#f0846a', stroke: 'none', sw: 0 });
  shapes.push({ type: 'circle', x: 112, y: 176, w: 8, h: 8, fill: '#5aa7e8', stroke: 'none', sw: 0 });
  // подписи направлений
  for (const [text, x, y] of [['1', 26, 44], ['2', 90, 44], ['3', 26, 240], ['4', 90, 240], ['5', 104, 104]]) {
    shapes.push({ type: 'text', x, y, w: 18, h: 12, text, size: 10, fill: '#c9d4de', stroke: 'none', sw: 0, anchor: 'middle' });
  }
  shapes.push({ type: 'text', x: 20, y: 150, w: 54, h: 12, text: 'ГИДРО', size: 8, fill: '#8a99aa', stroke: 'none', sw: 0, anchor: 'middle' });
  return shapes;
}

function makeSeparatorItem() {
  const ports = [
    { id: 'b_s1', k: 'supply', x: 0, y: 90 },
    { id: 'b_r1', k: 'return', x: 0, y: 200 },
    { id: 'o1_s', k: 'supply', x: 10, y: 0 },
    { id: 'o1_r', k: 'return', x: 24, y: 0 },
    { id: 'o2_s', k: 'supply', x: 84, y: 0 },
    { id: 'o2_r', k: 'return', x: 98, y: 0 },
    { id: 'av', k: 'any', x: 46, y: 0, opt: true },
    { id: 'o3_s', k: 'supply', x: 10, y: 300 },
    { id: 'o3_r', k: 'return', x: 24, y: 300 },
    { id: 'o4_s', k: 'supply', x: 84, y: 300 },
    { id: 'o4_r', k: 'return', x: 98, y: 300 },
    { id: 'dr', k: 'drain', x: 44, y: 300, opt: true },
    { id: 'mag', k: 'any', x: 62, y: 300, opt: true },
    { id: 'o5_s', k: 'supply', x: 120, y: 120 },
    { id: 'o5_r', k: 'return', x: 120, y: 180 },
  ];
  return {
    id: 'hydraulic_separator_manifold_5',
    name: 'Гидрострелка-коллектор 5 выходов',
    category: 'distribution',
    cls: 'модель',
    w: 120,
    h: 300,
    shapes: separatorShapes(),
    ports,
    roles: ['separator', 'manifold', 'distribution'],
    params: { dn: 32, outlets: 5, layout: '2u-2d-1side' },
    note: 'Гидрострелка, совмещённая с коллектором: 2 выхода вверх, 2 вниз, 1 вбок',
    hidden: false,
  };
}

const newItems = [
  makeManifoldItem('manifold_heating_10', 'Коллектор отопления 10 выходов', 10),
  makeManifoldItem('manifold_heating_8', 'Коллектор отопления 8 выходов', 8),
  makeSeparatorItem(),
];
const existing = new Set(lib.catalog.map((i) => i.id));
for (const it of newItems) if (!existing.has(it.id)) lib.catalog.push(it);

// 3b. Расширение каталога позициями PipeMaster 1 (tools/pm1-catalog.json)
const pm1Path = path.join(here, 'pm1-catalog.json');
if (fs.existsSync(pm1Path)) {
  const pm1 = JSON.parse(fs.readFileSync(pm1Path, 'utf8'));
  for (const c of pm1.categories || []) {
    if (!lib.categories.some((x) => x.id === c.id)) lib.categories.push({ id: c.id, name: c.name });
  }
  const pm1Styles = {
    main: { fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1.2 },
    thin: { fill: 'none', stroke: '#9fb0bf', sw: 1 },
    dash: { fill: 'none', stroke: '#9fb0bf', sw: 1 },
  };
  const convShape = (s) => {
    const st = pm1Styles[s.style] || { fill: 'none', stroke: '#9fb0bf', sw: 1 };
    const base = { fill: s.fill != null ? s.fill : st.fill, stroke: s.stroke != null ? s.stroke : st.stroke, sw: s.sw != null ? s.sw : st.sw };
    if (s.opacity != null) base.opacity = s.opacity;
    if (s.rot) base.rot = s.rot;
    switch (s.t) {
      case 'rect': return [{ type: 'rect', x: s.x || 0, y: s.y || 0, w: s.w || 10, h: s.h || 10, rx: s.r != null ? s.r : s.rx || 0, ...base }];
      case 'circle': { const r = s.r != null ? s.r : Math.min(s.w || 20, s.h || 20) / 2; const cx = s.cx != null ? s.cx : (s.x || 0) + r; const cy = s.cy != null ? s.cy : (s.y || 0) + r; return [{ type: 'circle', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, ...base }]; }
      case 'ellipse': { const rx = s.rx || 10, ry = s.ry || 6; const cx = s.cx != null ? s.cx : rx; const cy = s.cy != null ? s.cy : ry; return [{ type: 'ellipse', x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry, ...base }]; }
      case 'line': {
        if (s.x1 != null) { const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2); return [{ type: 'line', x, y, w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1), ...base }]; }
        const w = s.w || 0, h = s.h || 0;
        return [{ type: 'line', x: Math.min(s.x || 0, (s.x || 0) + w), y: Math.min(s.y || 0, (s.y || 0) + h), w: Math.abs(w), h: Math.abs(h), ...base }];
      }
      case 'lines': {
        const n = Math.max(1, Math.min(12, s.count || 3)); const arr = []; const step = s.step || 10; const y = Math.min(s.y1 || 0, s.y2 || s.y1 || 0);
        for (let i = 0; i < n; i++) arr.push({ type: 'line', x: (s.x1 || 0) + i * step, y, w: 0, h: Math.abs((s.y2 || 0) - (s.y1 || 0)), ...base });
        return arr;
      }
      case 'text': { const size = s.s || 8; return [{ type: 'text', x: s.x || 0, y: (s.y || 0) - size, w: 0, h: size + 1, text: s.text || '', size, fill: s.fill || '#c9d4de', stroke: 'none', sw: 0, anchor: 'middle' }]; }
      case 'path': return [{ type: 'path', x: s.x || 0, y: s.y || 0, w: s.w || 0, h: s.h || 0, d: s.d || 'M0 0', ...base }];
      case 'arrow': return [{ type: 'line', x: Math.min(s.x1 || 0, s.x2 || 0), y: Math.min(s.y1 || 0, s.y2 || 0), w: Math.abs((s.x2 || 0) - (s.x1 || 0)), h: Math.abs((s.y2 || 0) - (s.y1 || 0)), fill: 'none', stroke: base.stroke || '#c9d4de', sw: s.sw != null ? s.sw : 1.2 }];
      default: return [];
    }
  };
  for (const raw of pm1.items || []) {
    if (existing.has(raw.id)) continue;
    const w = Math.max(1, Number(raw.w) || 40), h = Math.max(1, Number(raw.h) || 40);
    let shapes = [];
    for (const s of raw.shapes || []) shapes.push(...convShape(s));
    // Прототипная (объёмная) графика PM2 вместо плоских иконок PM1
    const art = buildPrototypeArt(raw, { id: raw.id, w, h });
    if (art && art.length) shapes = art;
    if (!shapes.length && raw.cls === 'модель') shapes.push({ type: 'rect', x: 1, y: 1, w: w - 2, h: h - 2, rx: 3, fill: 'url(#pm-steel)', stroke: '#707d85', sw: 1 });
    const ports = (raw.ports || []).map((p) => {
      const q = { id: String(p.id), k: p.k || 'any', x: Math.min(w, Math.max(0, Number(p.x) || 0)), y: Math.min(h, Math.max(0, Number(p.y) || 0)) };
      if (p.opt) q.opt = true;
      if (p.role) q.role = p.role;
      return q;
    });
    const params = { ...(raw.params && typeof raw.params === 'object' ? raw.params : {}) };
    for (const key of ['dn', 'power', 'length', 'step', 'flow', 'volume', 'dP_kPa', 'temp']) {
      if (params[key] == null) continue;
      if (typeof params[key] !== 'number' || !Number.isFinite(params[key]) || params[key] < 0) {
        const m = typeof params[key] === 'string' ? params[key].match(/\d+(?:[.,]\d+)?/) : null;
        if (m) params[key] = Number(m[0].replace(',', '.'));
        else delete params[key];
      }
    }
    if (params.outlets != null) {
      const pairs = new Set();
      for (const p of ports) { const m = /^o(\d+)_(s|r)$/.exec(p.id); if (m) pairs.add(m[1]); }
      if (!Number.isInteger(params.outlets) || params.outlets < 1 || params.outlets > 12 || (raw.id !== 'hydraulic_separator_manifold_5' && pairs.size !== params.outlets)) delete params.outlets;
    }
    const it = {
      id: raw.id, name: String(raw.name || raw.id), category: raw.category, cls: raw.cls || 'модель', w, h,
      shapes, ports, roles: Array.isArray(raw.roles) ? raw.roles : [], params, note: String(raw.note || ''), hidden: false,
    };
    if (Array.isArray(raw.alternatives)) it.alternatives = raw.alternatives;
    lib.catalog.push(it);
    existing.add(it.id);
  }
}

// 4. Кривые насосов (диапазон подбора)
const pumpModels = [
  { model: 'UPS 25-40', name: 'Grundfos UPS 25-40', speeds: [{ speed: 1, hmaxM: 2.0, qmaxM3h: 1.5 }, { speed: 2, hmaxM: 3.0, qmaxM3h: 2.5 }, { speed: 3, hmaxM: 4.0, qmaxM3h: 3.5 }] },
  { model: 'UPS 25-50', name: 'Grundfos UPS 25-50', speeds: [{ speed: 1, hmaxM: 2.5, qmaxM3h: 2.0 }, { speed: 2, hmaxM: 3.8, qmaxM3h: 3.0 }, { speed: 3, hmaxM: 5.0, qmaxM3h: 4.0 }] },
  { model: 'UPS 25-60', name: 'Grundfos UPS 25-60', speeds: [{ speed: 1, hmaxM: 3.0, qmaxM3h: 2.5 }, { speed: 2, hmaxM: 4.5, qmaxM3h: 3.5 }, { speed: 3, hmaxM: 6.0, qmaxM3h: 4.5 }] },
  { model: 'UPS 25-80', name: 'Grundfos UPS 25-80', speeds: [{ speed: 1, hmaxM: 4.0, qmaxM3h: 3.0 }, { speed: 2, hmaxM: 6.0, qmaxM3h: 4.5 }, { speed: 3, hmaxM: 8.0, qmaxM3h: 6.0 }] },
];
const pump = lib.catalog.find((i) => i.id === 'pump_circulation');
if (pump) pump.speedCurves = pumpModels;
lib.pumpModels = pumpModels;

// 5. Исполняемые правила (14 правил, data-driven)
lib.rules = [
  { id: 'R-S01', name: 'Расширительный бак отопления', category: 'safety', severity: 'error', kind: 'presence', types: ['expansion_tank_membrane_heating', 'expansion_tank_open'], okText: 'Расширительный бак отопления установлен', failText: 'Не найден расширительный бак отопления (мембранный или открытый)' },
  { id: 'R-S02', name: 'Группа безопасности бойлера', category: 'safety', severity: 'error', kind: 'presence', types: ['safety_valve'], okText: 'Предохранительный клапан установлен', failText: 'Не найден предохранительный клапан (группа безопасности)' },
  { id: 'R-S03', name: 'Предохранительный клапан котла', category: 'safety', severity: 'note', kind: 'info', text: 'У настенных газовых котлов предохранительный клапан встроен; для напольных котлов и косвенных бойлеров установите отдельный клапан.' },
  { id: 'R-S04', name: 'Обратный клапан на подпитке', category: 'safety', severity: 'error', kind: 'presence', types: ['valve_check'], okText: 'Обратный клапан на подпитке/ГВС установлен', failText: 'Не найден обратный клапан (защита от обратного потока)' },
  { id: 'R-S05', name: 'Редуктор давления на подпитке', category: 'safety', severity: 'warn', kind: 'presence', types: ['valve_pressure_reducing'], okText: 'Редуктор давления установлен', failText: 'Не найден редуктор давления на подпитке' },
  { id: 'R-S06', name: 'Манометр на подпитке', category: 'safety', severity: 'warn', kind: 'presence', types: ['gauge_pressure'], okText: 'Манометр установлен', failText: 'Не найден манометр' },
  { id: 'R-M01', name: 'Обвязка циркуляционного насоса', category: 'mount', severity: 'error', kind: 'order', anchor: 'pump_circulation', upstream: { within: 2, types: ['filter_mud_sump', 'filter_fine', 'filter_combined'] }, downstream: { within: 3, types: ['valve_check'] }, allowSkipRoles: ['tee', 'valve', 'gauge', 'plug', 'air', 'vent', 'drain'], okText: 'Насосы обвязаны: фильтр до насоса, обратный клапан после', failText: 'Нарушена обвязка насоса' },
  { id: 'R-M02', name: 'Порядок узла подпитки', category: 'mount', severity: 'warn', kind: 'order', anchor: 'water_supply_connection', sequence: [{ within: 12, types: [['valve_*']] }, { within: 12, types: [['valve_pressure_reducing']] }, { within: 12, types: [['gauge_pressure']] }, { within: 12, types: [['valve_check']] }], allowSkipRoles: ['tee'], okText: 'Узел подпитки собран в порядке: кран → редуктор → манометр → обратный клапан', failText: 'Порядок узла подпитки нарушен' },
  { id: 'R-M03', name: 'Место врезки подпитки', category: 'mount', severity: 'note', kind: 'info', text: 'Подпитку врезайте в обратную линию перед котлом через узел: кран → редуктор → манометр → обратный клапан.' },
  { id: 'R-A01', name: 'Автовоздушник на коллекторе', category: 'air', severity: 'warn', kind: 'presence', types: ['air_vent_auto'], okText: 'Автоматический воздухоотводчик установлен', failText: 'Не найден автоматический воздухоотводчик' },
  { id: 'R-A02', name: 'Краны Маевского на радиаторах', category: 'air', severity: 'warn', kind: 'count', typePrefix: 'radiator_', minTypes: ['air_vent_manual'], minPrefix: 'air_vent_manual', okText: 'Краны Маевского установлены на всех радиаторах', failText: 'Кранов Маевского недостаточно: {have} из {need} радиаторов' },
  { id: 'R-D01', name: 'Точка слива', category: 'drain', severity: 'warn', kind: 'presence', types: ['assembly_drain', 'valve_drain'], okText: 'Точка слива предусмотрена', failText: 'Не найдена точка слива (кран или узел слива)' },
  { id: 'R-N01', name: 'Уклоны магистралей', category: 'notes', severity: 'note', kind: 'info', text: 'Магистрали прокладывайте с уклоном не менее 0,002 в сторону слива; воздух скапливается в верхних точках.' },
  { id: 'R-N02', name: 'Дымоход и вентиляция', category: 'notes', severity: 'note', kind: 'info', text: 'Предусмотрите дымоход и приток воздуха для горения; котельная — с естественной вентиляцией.' },
];

// 6. Шаблон «Моя котельная» на новых узлах
const main = lib.templates.find((t) => t.id === 'main');
const doc = makeBoilerScheme(lib.catalog, {});
main.doc = doc;
main.description = '24 кВт · гидрострелка-коллектор (2↑/2↓/1→), коллектор на 10 выходов, 11 радиаторов, 5 петель ТП, ГВС';
main.rads = 6;
main.rads2 = 5;
main.loops = 5;
main.boiler = 'boiler_condensing_gas_wall_single';

fs.writeFileSync(outPath, JSON.stringify(lib, null, 1), 'utf8');
const visible = lib.catalog.filter((i) => !i.hidden).length;
console.log(`library.json: ${lib.catalog.length} позиций (видимых ${visible}), правил ${lib.rules.length}, шаблон main: ${doc.elements.length} элементов, ${doc.links.length} связей`);
