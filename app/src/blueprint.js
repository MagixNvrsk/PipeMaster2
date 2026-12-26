/**
 * Сборка типовой схемы котельной «Моя котельная» (Schema v1) из каталога.
 * Используется мастером (src/Wizard.tsx) и скриптом сборки каталога
 * (tools/prepare-library.mjs) — поэтому модуль на чистом JS без импортов.
 *
 * opts:
 *   rooms        — профиль дома (9 комнат по умолчанию)
 *   boiler       — id котла (по умолчанию конденсационный настенный одноконтурный)
 *   boilerPower  — мощность котла, кВт (по умолчанию 24)
 *   boilerLabel  — подпись котла
 *   radiators    — список радиаторов [{roomId,label,load,zone}]
 *   loops        — список петель ТП [{roomId,label,load,length,step,flux}]
 *   dhw          — 'tank' | 'combi' | 'none'
 *   scheme       — 'separator5' | 'direct'
 *   safety       — { expansion, safetyValve, airVent, manualVents, filters, gauge, makeUp, drain, plugs }
 */

export const DEFAULT_ROOMS = [
  { id: 'living', name: 'Гостиная', zone: 1, area: 33, target: 22, load: 2.7 },
  { id: 'kitchen', name: 'Кухня', zone: 3, area: 16, target: 21, load: 1.1 },
  { id: 'bedroom', name: 'Спальня', zone: 1, area: 19, target: 21, load: 1.4 },
  { id: 'children', name: 'Детская', zone: 1, area: 18, target: 22, load: 1.3 },
  { id: 'bath', name: 'Ванная', zone: 3, area: 10, target: 24, load: 0.9 },
  { id: 'study', name: 'Кабинет', zone: 1, area: 15, target: 21, load: 1.1 },
  { id: 'hall', name: 'Прихожая', zone: 3, area: 13, target: 20, load: 0.9 },
  { id: 'garage', name: 'Гараж', zone: 2, area: 28, target: 15, load: 1.6 },
  { id: 'pool', name: 'Бассейн', zone: 2, area: 32, target: 26, load: 2.1 },
];

export const DEFAULT_RADIATORS = [
  { roomId: 'living', label: 'Радиатор 1 · Гостиная', load: 1.35, zone: 1 },
  { roomId: 'bedroom', label: 'Радиатор 2 · Спальня', load: 0.7, zone: 1 },
  { roomId: 'children', label: 'Радиатор 3 · Детская', load: 1.3, zone: 1 },
  { roomId: 'study', label: 'Радиатор 4 · Кабинет', load: 1.1, zone: 1 },
  { roomId: 'living', label: 'Радиатор 5 · Гостиная', load: 1.35, zone: 1 },
  { roomId: 'bedroom', label: 'Радиатор 6 · Спальня', load: 0.7, zone: 1 },
  { roomId: 'garage', label: 'Радиатор 7 · Гараж', load: 0.53, zone: 2 },
  { roomId: 'pool', label: 'Радиатор 8 · Бассейн', load: 1.05, zone: 2 },
  { roomId: 'garage', label: 'Радиатор 9 · Гараж', load: 0.53, zone: 2 },
  { roomId: 'pool', label: 'Радиатор 10 · Бассейн', load: 1.05, zone: 2 },
  { roomId: 'garage', label: 'Радиатор 11 · Гараж', load: 0.54, zone: 2 },
];

export const DEFAULT_LOOPS = [
  { roomId: 'kitchen', label: 'Петля 1 · Кухня', load: 0.55, length: 70, step: 150, flux: 51.6 },
  { roomId: 'bath', label: 'Петля 2 · Ванная', load: 0.45, length: 50, step: 150, flux: 42.2 },
  { roomId: 'hall', label: 'Петля 3 · Прихожая', load: 0.9, length: 80, step: 150, flux: 77.4 },
  { roomId: 'kitchen', label: 'Петля 4 · Кухня', load: 0.55, length: 70, step: 150, flux: 51.6 },
  { roomId: 'bath', label: 'Петля 5 · Ванная', load: 0.45, length: 50, step: 150, flux: 42.2 },
];

const DEFAULTS = {
  boiler: 'boiler_condensing_gas_wall_single',
  boilerPower: 24,
  boilerLabel: 'Baxi · 24 кВт',
  dhw: 'tank',
  scheme: 'separator5',
  safety: {
    expansion: true,
    safetyValve: true,
    airVent: true,
    manualVents: true,
    filters: true,
    gauge: true,
    makeUp: true,
    drain: true,
    plugs: true,
  },
};

export function defaultOptions() {
  return {
    rooms: DEFAULT_ROOMS.map((r) => ({ ...r })),
    radiators: DEFAULT_RADIATORS.map((r) => ({ ...r })),
    loops: DEFAULT_LOOPS.map((l) => ({ ...l })),
    boiler: DEFAULTS.boiler,
    boilerPower: DEFAULTS.boilerPower,
    boilerLabel: DEFAULTS.boilerLabel,
    dhw: DEFAULTS.dhw,
    scheme: DEFAULTS.scheme,
    safety: { ...DEFAULTS.safety },
  };
}

/** Радиаторы по профилю дома: нагрузка комнаты делится на приборы ≤ 1,35 кВт. */
export function radiatorsFromRooms(rooms) {
  const out = [];
  let n = 1;
  for (const r of rooms || []) {
    if (r.zone === 3 || !(r.load > 0)) continue;
    const count = Math.max(1, Math.ceil(r.load / 1.35));
    for (let i = 0; i < count; i++) {
      out.push({
        roomId: r.id,
        label: `Радиатор ${n} · ${r.name}`,
        load: Math.round((r.load / count) * 100) / 100,
        zone: r.zone === 2 ? 2 : 1,
      });
      n++;
    }
  }
  return out;
}

export function loopsFromRooms(rooms) {
  const out = [];
  let n = 1;
  for (const r of rooms || []) {
    if (r.zone !== 3 || !(r.load > 0)) continue;
    const count = Math.max(1, Math.ceil(r.load / 0.9));
    for (let i = 0; i < count; i++) {
      const load = Math.round((r.load / count) * 100) / 100;
      out.push({
        roomId: r.id,
        label: `Петля ${n} · ${r.name}`,
        load,
        length: Math.min(120, Math.max(40, Math.round(40 + load * 45))),
        step: 150,
        flux: Math.round(load * 94 * 10) / 10,
      });
      n++;
      if (n > 8) return out;
    }
  }
  return out;
}

export function makeBoilerScheme(catalog, options = {}) {
  const cfg = { ...defaultOptions(), ...options, safety: { ...DEFAULTS.safety, ...(options.safety || {}) } };
  const dict = Object.fromEntries(catalog.map((i) => [i.id, i]));
  const def = (id) => {
    const d = dict[id];
    if (!d) throw new Error('Нет позиции каталога: ' + id);
    return d;
  };
  const elements = [];
  const links = [];
  let eSeq = 0;
  let lSeq = 0;

  const add = (type, x, y, extra = {}) => {
    const it = def(type);
    const el = {
      id: 'e' + ++eSeq,
      type,
      x: Math.round(x),
      y: Math.round(y),
      rot: extra.rot || 0,
      label: extra.label ?? it.name,
      dn: extra.dn ?? it.params?.dn ?? 20,
      load: extra.load ?? it.params?.power ?? 0,
      loopLen: extra.loopLen ?? it.params?.length ?? 0,
      loopStep: extra.loopStep ?? it.params?.step ?? 0,
      flux: extra.flux ?? it.params?.flow ?? 0,
      roomId: extra.roomId ?? '',
      closed: false,
      dP_kPa: extra.dP_kPa ?? 0,
    };
    if (extra.zone != null) el.zone = extra.zone;
    if (extra.medium) el.medium = extra.medium;
    elements.push(el);
    return el;
  };

  const link = (a, ap, b, bp, o = {}) => {
    const l = {
      id: 'p' + ++lSeq,
      a: { el: a.id, port: ap },
      b: { el: b.id, port: bp },
      dn: o.dn ?? 25,
      material: o.material ?? 'Сталь',
      dir: 1,
    };
    if (o.k) l.k = o.k;
    if (o.zone != null) l.zone = o.zone;
    links.push(l);
    return l;
  };

  const S = cfg.safety;
  const materials = { main: 'Сталь', rad: 'PEX', loop: 'PEX' };
  const useHydro = cfg.scheme !== 'direct';
  const withDhw = cfg.dhw !== 'none';

  // ---- Ядро: котёл, газ, группа безопасности, гидрострелка-коллектор ----
  const boiler = add(cfg.boiler, 170, 160, {
    label: cfg.boilerLabel || `${def(cfg.boiler).params?.brand || 'Котёл'} · ${cfg.boilerPower} кВт`,
    load: cfg.boilerPower,
  });
  if ((def(cfg.boiler).ports || []).some((p) => p.id === 'g')) {
    const gas = add('gas_supply_connection', 40, 320, { label: 'Ввод газа', dn: 20 });
    link(gas, 'out', boiler, 'g', { dn: 20, k: 'gas', material: 'Сталь' });
  }

  const valveSup = add('valve_ball_main', 140, 350, { label: 'Кран · подача', dn: 25, zone: 0, medium: 'supply' });
  const valveRet = add('valve_ball_main', 230, 350, { label: 'Кран · обратка', dn: 25, zone: 0, medium: 'return' });
  link(boiler, 's', valveSup, 'l', { dn: 25 });
  link(boiler, 'r', valveRet, 'l', { dn: 25 });

  const tee6 = add('fitting_tee', 320, 350, { label: 'Тройник', dn: 25, zone: 0 });
  const tee7 = add('fitting_tee', 380, 350, { label: 'Тройник', dn: 25, zone: 0 });
  const tee8 = add('fitting_tee', 440, 420, { label: 'Тройник', dn: 25, zone: 0 });
  link(valveSup, 'r', tee6, 'l', { dn: 25 });
  link(tee6, 'r', tee7, 'l', { dn: 25 });
  link(valveRet, 'r', tee8, 'l', { dn: 25 });

  if (S.gauge) {
    const gauge = add('gauge_pressure', 320, 280, { label: 'Манометр' });
    link(tee6, 'u', gauge, 'in', { dn: 15 });
  } else {
    link(tee6, 'u', tee7, 'l', { dn: 25 });
  }
  if (S.safetyValve) {
    const sv = add('safety_valve', 380, 280, { label: 'Предохранительный клапан' });
    link(tee7, 'u', sv, 'in', { dn: 15 });
  }
  let expTank = null;
  if (S.expansion) {
    expTank = add('expansion_tank_membrane_heating', 500, 280, { label: 'Расширительный бак · 18 л' });
    link(tee8, 'u', expTank, 'in', { dn: 20 });
  }
  let filter = null;
  if (S.filters) {
    filter = add('filter_mud_sump', 440, 500, { label: 'Грязевик', dn: 25 });
    link(tee8, 'r', filter, 'l', { dn: 25 });
  }

  // Точки присоединения контуров (куда подключается подача/обратка «источника»)
  let supplyBus, returnBus;
  let hydro = null;
  const extrasTop = [];

  if (useHydro) {
    hydro = add('hydraulic_separator_manifold_5', 660, 400, { label: 'Гидрострелка-коллектор · 5 выходов', dn: 32 });
    if (filter) link(filter, 'r', hydro, 'b_s1', { dn: 32 });
    else link(tee8, 'r', hydro, 'b_s1', { dn: 32 });
    link(tee7, 'r', hydro, 'b_r1', { dn: 32 });
    if (S.airVent) {
      const av = add('air_vent_auto', 640, 180, { label: 'Автовоздушник' });
      link(hydro, 'av', av, 'in', { dn: 15 });
    }
    if (S.drain) {
      const dr = add('valve_drain', 600, 620, { label: 'Сливной кран', dn: 15 });
      link(hydro, 'dr', dr, 'in', { dn: 15 });
    }
    const magPlug = add('plug_threaded', 690, 620, { label: 'Заглушка · маг', dn: 20 });
    link(hydro, 'mag', magPlug, 'in', { dn: 20 });
    const p4s = add('plug_threaded', 750, 620, { label: 'Заглушка · резерв', dn: 20 });
    const p4r = add('plug_threaded', 800, 620, { label: 'Заглушка · резерв', dn: 20 });
    link(hydro, 'o4_s', p4s, 'in', { dn: 25 });
    link(hydro, 'o4_r', p4r, 'in', { dn: 25 });

    // выходы гидрострелки: o1↑ радиаторы, o2↑ ТП, o3↓ гараж/бассейн, o5→ бойлер
    const zone1 = { s: { el: hydro, port: 'o1_s' }, r: { el: hydro, port: 'o1_r' }, cy: 310, zone: 1 };
    const zone3 = { s: { el: hydro, port: 'o2_s' }, r: { el: hydro, port: 'o2_r' }, cy: 520, zone: 3 };
    const zone2 = { s: { el: hydro, port: 'o3_s' }, r: { el: hydro, port: 'o3_r' }, cy: 820, zone: 2 };
    supplyBus = null;
    returnBus = null;
    extrasTop.push({ zone1, zone3, zone2, hydro });
  } else {
    // Прямая схема: без гидрострелки — подача/обратка котла идут в общие тройники-гребёнки
    supplyBus = add('fitting_tee', 520, 350, { label: 'Тройник · подача', dn: 25, zone: 0 });
    returnBus = add('fitting_tee', 520, 500, { label: 'Тройник · обратка', dn: 25, zone: 0 });
    link(tee7, 'r', supplyBus, 'l', { dn: 25 });
    if (filter) link(filter, 'r', returnBus, 'l', { dn: 25 });
    else link(tee8, 'r', returnBus, 'l', { dn: 25 });
    extrasTop.push({ direct: true });
  }

  // ---- Контуры с насосами ----
  const pumpY = (i) => 310 + i * 210;

  // Зона 1: радиаторы через коллектор на 10 выходов
  const radsZone1 = (cfg.radiators || []).filter((r) => (r.zone || 1) === 1);
  const radsZone2 = (cfg.radiators || []).filter((r) => (r.zone || 1) === 2);
  const loops = cfg.loops || [];

  // источник для контура 1
  let src1s, src1r;
  if (useHydro) {
    src1s = { el: hydro, port: 'o1_s' };
    src1r = { el: hydro, port: 'o1_r' };
  } else {
    const branchS = add('fitting_tee', 620, 350, { label: 'Тройник · подача', dn: 25, zone: 1 });
    const branchR = add('fitting_tee', 620, 500, { label: 'Тройник · обратка', dn: 25, zone: 1 });
    link(supplyBus, 'r', branchS, 'l', { dn: 25 });
    link(returnBus, 'r', branchR, 'l', { dn: 25 });
    src1s = { el: branchS, port: 'r' };
    src1r = { el: branchR, port: 'r' };
  }

  const pump1 = add('pump_circulation', 840, 310, { label: 'Насос 1', dn: 25, load: 0.045, flux: 181, zone: 1 });
  const valve1s = add('valve_ball_main', 935, 310, { label: 'Кран · подача', dn: 25, zone: 1, medium: 'supply' });
  const check1 = add('valve_check', 1010, 310, { label: 'Обратный клапан', dn: 25, zone: 1 });
  const valve1r = add('valve_ball_main', 935, 380, { label: 'Кран · обратка', dn: 25, zone: 1, medium: 'return' });
  link(src1s.el, src1s.port, pump1, 'l', { dn: 25, zone: 1 });
  link(pump1, 'r', valve1s, 'l', { dn: 25, zone: 1 });
  link(valve1s, 'r', check1, 'l', { dn: 25, zone: 1 });
  link(src1r.el, src1r.port, valve1r, 'l', { dn: 25, zone: 1 });

  const radManifold = add('manifold_heating_10', 1110, 500, { label: 'Коллектор отопления · 10 выходов', dn: 32 });
  link(check1, 'r', radManifold, 'in_s', { dn: 25, zone: 1 });
  link(valve1r, 'r', radManifold, 'in_r', { dn: 25, zone: 1 });
  if (S.airVent) {
    const av = add('air_vent_auto', 1110, 60, { label: 'Автовоздушник · коллектор' });
    link(radManifold, 'av', av, 'in', { dn: 15 });
  }
  if (S.drain) {
    const dr = add('valve_drain', 1110, 940, { label: 'Сливной кран · коллектор', dn: 15 });
    link(radManifold, 'dr', dr, 'in', { dn: 15 });
  }

  let radIndex = 0;
  for (const r of radsZone1.slice(0, 10)) {
    radIndex++;
    const out = radIndex;
    const rx = 1250 + (radIndex - 1) * 112;
    const rad = add('radiator_panel_steel', rx, 260, {
      label: r.label || `Радиатор ${radIndex}`,
      dn: 16,
      load: r.load ?? 1,
      roomId: r.roomId || '',
      zone: 1,
    });
    const tee = add('fitting_tee', rx - 17, 370, { label: 'Тройник', dn: 16, zone: 1 });
    link(radManifold, `o${out}_s`, tee, 'l', { dn: 16, material: materials.rad, zone: 1 });
    link(tee, 'u', rad, 's', { dn: 16, material: materials.rad, zone: 1 });
    link(radManifold, `o${out}_r`, rad, 'r', { dn: 16, material: materials.rad, zone: 1 });
    if (S.manualVents) {
      const vent = add('air_vent_manual', rx + 40, 430, { label: 'Кран Маевского' });
      link(tee, 'r', vent, 'in', { dn: 15, zone: 1 });
    } else {
      const plug = add('plug_threaded', rx + 40, 430, { label: 'Заглушка', dn: 16 });
      link(tee, 'r', plug, 'in', { dn: 16, zone: 1 });
    }
  }
  for (let k = radsZone1.length + 1; k <= 10; k++) {
    const idx = k - radsZone1.length - 1;
    const plugS = add('plug_threaded', 1080 + idx * 60, 1200, { label: `Заглушка · o${k}`, dn: 20 });
    const plugR = add('plug_threaded', 1080 + idx * 60, 1250, { label: `Заглушка · o${k}`, dn: 20 });
    link(radManifold, `o${k}_s`, plugS, 'in', { dn: 20 });
    link(radManifold, `o${k}_r`, plugR, 'in', { dn: 20 });
  }

  // Зона 3 (ТП) или 2 (гараж/бассейн): подключаем к o2↑
  let src2s, src2r;
  if (useHydro) {
    src2s = { el: hydro, port: 'o2_s' };
    src2r = { el: hydro, port: 'o2_r' };
  } else {
    const branchS = add('fitting_tee', 620, 400, { label: 'Тройник · подача', dn: 25, zone: 3 });
    const branchR = add('fitting_tee', 620, 560, { label: 'Тройник · обратка', dn: 25, zone: 3 });
    link(supplyBus, 'u', branchS, 'l', { dn: 25 });
    link(returnBus, 'u', branchR, 'l', { dn: 25 });
    src2s = { el: branchS, port: 'r' };
    src2r = { el: branchR, port: 'r' };
  }
  const pump2 = add('pump_circulation', 840, 520, { label: 'Насос 2', dn: 25, load: 0.045, flux: 258, zone: 3 });
  const valve2s = add('valve_ball_main', 935, 520, { label: 'Кран · подача', dn: 25, zone: 3, medium: 'supply' });
  const check2 = add('valve_check', 1010, 520, { label: 'Обратный клапан', dn: 25, zone: 3 });
  const valve2r = add('valve_ball_main', 935, 590, { label: 'Кран · обратка', dn: 25, zone: 3, medium: 'return' });
  link(src2s.el, src2s.port, pump2, 'l', { dn: 25, zone: 3 });
  link(pump2, 'r', valve2s, 'l', { dn: 25, zone: 3 });
  link(valve2s, 'r', check2, 'l', { dn: 25, zone: 3 });
  link(src2r.el, src2r.port, valve2r, 'l', { dn: 25, zone: 3 });

  const uf = add('manifold_underfloor_mixing', 1450, 540, { label: 'Коллектор тёплого пола', dn: 25 });
  link(check2, 'r', uf, 's', { dn: 25, zone: 3 });
  link(valve2r, 'r', uf, 'r', { dn: 25, zone: 3 });
  loops.slice(0, 5).forEach((lp, i) => {
    const cx = 1256 + i * 100;
    const el = add('underfloor_loop', cx, 680, {
      label: lp.label || `Петля ${i + 1}`,
      dn: 16,
      load: lp.load ?? 0.5,
      loopLen: lp.length ?? lp.loopLen ?? 70,
      loopStep: lp.step ?? lp.loopStep ?? 150,
      flux: lp.flux ?? 50,
      roomId: lp.roomId || '',
      zone: 3,
    });
    link(uf, `s${i + 1}`, el, 's', { dn: 16, material: materials.loop, zone: 3 });
    link(uf, `r${i + 1}`, el, 'r', { dn: 16, material: materials.loop, zone: 3 });
  });

  // Зона 2 (гараж/бассейн): радиаторы от o3↓ (или от общей гребёнки в прямой схеме)
  let src3s, src3r;
  if (useHydro) {
    src3s = { el: hydro, port: 'o3_s' };
    src3r = { el: hydro, port: 'o3_r' };
  } else {
    const branchS = add('fitting_tee', 620, 470, { label: 'Тройник · подача', dn: 25, zone: 2 });
    const branchR = add('fitting_tee', 620, 640, { label: 'Тройник · обратка', dn: 25, zone: 2 });
    link(supplyBus, 'r', branchS, 'l', { dn: 25 });
    link(returnBus, 'u', branchR, 'l', { dn: 25 });
    src3s = { el: branchS, port: 'r' };
    src3r = { el: branchR, port: 'r' };
  }
  if (radsZone2.length) {
    const pump3 = add('pump_circulation', 840, 820, { label: 'Насос 3', dn: 25, load: 0.045, flux: 2109, zone: 2 });
    const valve3s = add('valve_ball_main', 935, 820, { label: 'Кран · подача', dn: 25, zone: 2, medium: 'supply' });
    const check3 = add('valve_check', 1010, 820, { label: 'Обратный клапан', dn: 25, zone: 2 });
    const valve3r = add('valve_ball_main', 935, 890, { label: 'Кран · обратка', dn: 25, zone: 2, medium: 'return' });
    link(src3s.el, src3s.port, pump3, 'l', { dn: 25, zone: 2 });
    link(pump3, 'r', valve3s, 'l', { dn: 25, zone: 2 });
    link(valve3s, 'r', check3, 'l', { dn: 25, zone: 2 });
    link(src3r.el, src3r.port, valve3r, 'l', { dn: 25, zone: 2 });

    // магистраль подачи: check3 → T1 → T2 …; обратка: R5 → … → R1 → valve3r
    const n = radsZone2.length;
    const T = [];
    const X = [];
    const R = [];
    for (let i = 0; i < n; i++) {
      const rx = 1260 + i * 120;
      const rad = add('radiator_panel_steel', rx, 860, {
        label: radsZone2[i].label || `Радиатор ${i + 1}`,
        dn: 16,
        load: radsZone2[i].load ?? 0.8,
        roomId: radsZone2[i].roomId || '',
        zone: 2,
      });
      const t = add('fitting_tee', rx - 20, 1020, { label: 'Тройник', dn: 20, zone: 2 });
      const x = add('fitting_tee', rx - 17, 960, { label: 'Тройник', dn: 16, zone: 2 });
      const rr = add('fitting_tee', rx, 1080, { label: 'Тройник · обратка', dn: 20, zone: 2 });
      T.push(t);
      X.push(x);
      R.push(rr);
      link(t, 'u', x, 'l', { dn: 16, material: materials.rad, zone: 2 });
      link(x, 'u', rad, 's', { dn: 16, material: materials.rad, zone: 2 });
      if (S.manualVents) {
        const vent = add('air_vent_manual', rx + 40, 960, { label: 'Кран Маевского' });
        link(x, 'r', vent, 'in', { dn: 15, zone: 2 });
      } else {
        const plug = add('plug_threaded', rx + 40, 960, { label: 'Заглушка', dn: 16 });
        link(x, 'r', plug, 'in', { dn: 16, zone: 2 });
      }
      link(rad, 'r', rr, 'u', { dn: 16, material: materials.rad, zone: 2 });
      if (i > 0) {
        link(T[i - 1], 'r', t, 'l', { dn: 20, material: materials.rad, zone: 2 });
        link(R[i - 1], 'r', rr, 'l', { dn: 20, material: materials.rad, zone: 2 });
      }
    }
    link(check3, 'r', T[0], 'l', { dn: 20, material: materials.rad, zone: 2 });
    link(R[0], 'l', valve3r, 'r', { dn: 20, material: materials.rad, zone: 2 });
    const capT = add('plug_threaded', 1260 + (n - 1) * 120 + 44, 1020, { label: 'Заглушка · магистраль', dn: 20 });
    link(T[n - 1], 'r', capT, 'in', { dn: 20, material: materials.rad, zone: 2 });
    const capR = add('plug_threaded', 1260 + (n - 1) * 120 + 44, 1080, { label: 'Заглушка · магистраль', dn: 20 });
    link(R[n - 1], 'r', capR, 'in', { dn: 20, material: materials.rad, zone: 2 });
  } else if (useHydro) {
    // нет радиаторов зоны 2 — заглушаем o3
    const p3s = add('plug_threaded', 750, 690, { label: 'Заглушка · o3', dn: 25 });
    const p3r = add('plug_threaded', 800, 690, { label: 'Заглушка · o3', dn: 25 });
    link(hydro, 'o3_s', p3s, 'in', { dn: 25 });
    link(hydro, 'o3_r', p3r, 'in', { dn: 25 });
  }

  // ---- ГВС ----
  if (withDhw) {
    const tank = add('dhw_indirect_tank', 300, 760, { label: 'Бойлер · 150 л', dn: 20, load: 0 });
    let ds, dr;
    if (useHydro) {
      ds = { el: hydro, port: 'o5_s' };
      dr = { el: hydro, port: 'o5_r' };
    } else {
      ds = { el: supplyBus, port: 'r' };
      dr = { el: returnBus, port: 'r' };
    }
    const vDhwS = add('valve_ball_main', 760, 370, { label: 'Кран · ГВС', dn: 20, zone: 4, medium: 'supply' });
    const cDhw = add('valve_check', 760, 455, { label: 'Обратный клапан · ГВС', dn: 20, zone: 4 });
    link(ds.el, ds.port, vDhwS, 'l', { dn: 20, zone: 4 });
    link(vDhwS, 'r', tank, 's', { dn: 20, zone: 4 });
    link(dr.el, dr.port, cDhw, 'l', { dn: 20, zone: 4 });
    link(cDhw, 'r', tank, 'r', { dn: 20, zone: 4 });

    // холодная вода / подпитка: кран → редуктор → фильтр → тройник(манометр) → обратный клапан → тройник(бак ГВС) → кран → бойлер
    const coldStart = S.makeUp ? 'water_supply_connection' : null;
    if (coldStart) {
      const ws = add('water_supply_connection', 60, 1000, { label: 'Холодная вода', dn: 20 });
      const vc = add('valve_ball_main', 120, 1000, { label: 'Кран · подпитка', dn: 20, zone: 0 });
      const red = add('valve_pressure_reducing', 195, 1000, { label: 'Редуктор давления', dn: 20 });
      const fc = add('filter_combined', 270, 1000, { label: 'Фильтр ХВС', dn: 20 });
      const tA = add('fitting_tee', 340, 1000, { label: 'Тройник', dn: 20, zone: 0 });
      const gc = add('gauge_pressure', 340, 925, { label: 'Манометр · подпитка' });
      const cc = add('valve_check', 410, 1000, { label: 'Обратный клапан · подпитка', dn: 20 });
      const tB = add('fitting_tee', 480, 1000, { label: 'Тройник', dn: 20, zone: 0 });
      const ed = add('expansion_tank_membrane_dhw', 480, 890, { label: 'Бак ГВС · 12 л' });
      const vt = add('valve_ball_main', 560, 1000, { label: 'Кран · ХВС', dn: 20, zone: 0 });
      link(ws, 'out', vc, 'l', { dn: 20, k: 'cold' });
      link(vc, 'r', red, 'l', { dn: 20, k: 'cold' });
      link(red, 'r', fc, 'l', { dn: 20, k: 'cold' });
      link(fc, 'r', tA, 'l', { dn: 20, k: 'cold' });
      link(tA, 'u', gc, 'in', { dn: 15, k: 'cold' });
      link(tA, 'r', cc, 'l', { dn: 20, k: 'cold' });
      link(cc, 'r', tB, 'l', { dn: 20, k: 'cold' });
      link(tB, 'u', ed, 'in', { dn: 20, k: 'cold' });
      link(tB, 'r', vt, 'l', { dn: 20, k: 'cold' });
      link(vt, 'r', tank, 'c', { dn: 20, k: 'cold' });
    } else {
      const ed = add('expansion_tank_membrane_dhw', 480, 890, { label: 'Бак ГВС · 12 л' });
      const vt = add('valve_ball_main', 480, 1000, { label: 'Кран · ХВС', dn: 20, zone: 0 });
      link(vt, 'r', tank, 'c', { dn: 20, k: 'cold' });
      link(vt, 'l', ed, 'in', { dn: 20, k: 'cold' });
    }
  }

  const doc = {
    v: 1,
    elements,
    links,
    joints: [],
    settings: { grid: 10, snap: true, liveRoutes: true, speed: 1, hidden: [], locked: [] },
  };
  return doc;
}

/** Сводка состава схемы (для шага «Сводка» мастера). */
export function schemeSummary(doc, dict) {
  const counts = {};
  for (const el of doc.elements) {
    const d = dict[el.type];
    const name = d?.name || el.type;
    counts[name] = (counts[name] || 0) + 1;
  }
  return {
    elements: doc.elements.length,
    links: doc.links.length,
    types: Object.keys(counts).length,
    counts,
  };
}
