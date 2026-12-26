/**
 * Прототипная (PipeMaster 2) графика для позиций каталога, импортированных из PipeMaster 1.
 * PM1 рисует плоские схематичные иконки; здесь для них собираются объёмные SVG-детали
 * в стиле прототипа PM2: градиенты pm-*, блики #fff9dc / тени #0004, латунь/золото, fx-анимации.
 */

const G = {
  steel: 'url(#pm-steel)', chrome: 'url(#pm-chrome)', gold: 'url(#pm-gold)', brass: 'url(#pm-brass)',
  graphite: 'url(#pm-graphite)', iron: 'url(#pm-iron)', tank: 'url(#pm-tank)', white: 'url(#pm-white)',
  bronze: 'url(#pm-bronze)', fire: 'url(#pm-fire)', flame: 'url(#pm-flame-light)', hot: 'url(#pm-hot-rad)',
  blueTank: 'url(#pm-blue-tank)', coil: 'url(#pm-coil)', porcelain: 'url(#pm-porcelain)', pump: 'url(#pm-pump)',
};
const C_ST = { steel: '#707d85', gold: '#855a29', white: '#d7dce1', dark: '#253541', soft: '#9fb0bf', hi: '#fff9dc', sh: '#0004' };

const R = (x, y, w, h, o = {}) => ({ type: 'rect', x, y, w, h, rx: o.rx || 0, fill: o.fill || 'none', stroke: o.stroke || 'none', sw: o.sw ?? 0, ...o });
const C = (cx, cy, r, o = {}) => ({ type: 'circle', x: cx - r, y: cy - r, w: r * 2, h: r * 2, fill: o.fill || 'none', stroke: o.stroke || 'none', sw: o.sw ?? 0, ...o });
const E = (cx, cy, rx, ry, o = {}) => ({ type: 'ellipse', x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2, fill: o.fill || 'none', stroke: o.stroke || 'none', sw: o.sw ?? 0, ...o });
const L = (x1, y1, x2, y2, o = {}) => {
  const dx = x2 - x1, dy = y2 - y1;
  if (dx >= 0 && dy >= 0 && !o.fx) return { type: 'line', x: x1, y: y1, w: dx, h: dy, fill: 'none', stroke: o.stroke || C_ST.soft, sw: o.sw ?? 1, ...o };
  // Валидатор требует неотрицательные w/h: диагонали с отрицательным наклоном и линии с fx рисуем через path
  return { type: 'path', x: 0, y: 0, w: Math.abs(dx), h: Math.abs(dy), d: `M ${x1} ${y1} L ${x2} ${y2}`, fill: 'none', stroke: o.stroke || C_ST.soft, sw: o.sw ?? 1, ...o };
};
const spinRotor = (cx, cy, r, o = {}) => {
  const n = o.n || 2, off = o.off || 0, d = [];
  for (let i = 0; i < n; i++) {
    const a = off + (i * Math.PI) / n, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    d.push(`M ${cx - dx} ${cy - dy} L ${cx + dx} ${cy + dy}`);
  }
  return { type: 'path', x: 0, y: 0, w: r * 2, h: r * 2, d: d.join(' '), fill: 'none', stroke: o.stroke || '#c9d4dc', sw: o.sw ?? 2.4, fx: 'spin' };
};
const P = (d, o = {}) => ({ type: 'path', x: o.x || 0, y: o.y || 0, w: o.w || 0, h: o.h || 0, d, fill: o.fill || 'none', stroke: o.stroke || 'none', sw: o.sw ?? 1, ...o });
const T = (x, y, text, size, o = {}) => ({ type: 'text', x, y: y - size, w: 0, h: size * 1.3, text, size, fill: o.fill || '#c9d4de', stroke: 'none', sw: 0, anchor: o.anchor || 'middle', bold: !!o.bold, ...o });

// Блики и тени как в эталонных позициях прототипа
const hGloss = (x, y, w, hi = C_ST.hi, sh = C_ST.sh) => [
  L(x, y, x + w, y, { stroke: hi, sw: 0.8, opacity: 0.75 }),
  L(x, y + 1, x + w, y + 1, { stroke: sh, sw: 1 }),
];
const vGloss = (x, y, h, hi = C_ST.hi, sh = C_ST.sh) => [
  L(x, y, x, y + h, { stroke: hi, sw: 0.8, opacity: 0.75 }),
  L(x + 1, y, x + 1, y + h, { stroke: sh, sw: 1 }),
];
const body = (x, y, w, h, fill = G.steel, stroke = C_ST.steel, rx = 4) => [
  R(x, y, w, h, { rx, fill, stroke, sw: 1 }),
  ...hGloss(x + 2, y + 2.5, w - 4),
  ...vGloss(x + 2.5, y + 4, h - 8),
];
const flange = (x, y, w, h, vertical = false, fill = G.gold) => {
  const out = [R(x, y, w, h, { rx: 1.5, fill, stroke: C_ST.gold, sw: 0.65 })];
  if (vertical) out.push(L(x + 2.2, y + 2, x + 2.2, y + h - 2, { stroke: C_ST.hi, sw: 0.8, opacity: 0.8 }), L(x + w - 2.2, y + 2, x + w - 2.2, y + h - 2, { stroke: C_ST.sh, sw: 1 }));
  else out.push(L(x + 2, y + 2.2, x + w - 2, y + 2.2, { stroke: C_ST.hi, sw: 0.8, opacity: 0.8 }), L(x + 2, y + h - 2.2, x + w - 2, y + h - 2.2, { stroke: C_ST.sh, sw: 1 }));
  return out;
};
const bolts = (x, y, w, h, r = 1.6) => [C(x, y, r, { fill: G.chrome, stroke: C_ST.steel, sw: 0.4 }), C(x + w, y, r, { fill: G.chrome, stroke: C_ST.steel, sw: 0.4 }), C(x, y + h, r, { fill: G.chrome, stroke: C_ST.steel, sw: 0.4 }), C(x + w, y + h, r, { fill: G.chrome, stroke: C_ST.steel, sw: 0.4 })];
const handle = (cx, y, w, color = '#ea483f', stroke = '#803f31') => [
  R(cx - w / 2, y, w, 8, { rx: 3, fill: color, stroke, sw: 0.6, fx: 'handle' }),
  L(cx - w / 2 + 3, y + 2.2, cx + w / 2 - 3, y + 2.2, { stroke: '#fff8', sw: 0.9 }),
  C(cx, y + 4, 2.8, { fill: G.steel, stroke: '#5d6a73', sw: 0.5 }),
];
const flame = (cx, y, s = 1) => [
  P(`M ${cx} ${y + 26 * s} C ${cx - 10 * s} ${y + 16 * s} ${cx - 6 * s} ${y + 10 * s} ${cx - 2 * s} ${y + 5 * s} C ${cx - 1 * s} ${y + 11 * s} ${cx + 2 * s} ${y + 12 * s} ${cx + 2 * s} ${y + 6 * s} C ${cx + 8 * s} ${y + 12 * s} ${cx + 11 * s} ${y + 19 * s} ${cx} ${y + 26 * s} Z`, { fill: G.fire, stroke: 'none', sw: 0, fx: 'fire' }),
  P(`M ${cx} ${y + 23 * s} C ${cx - 5 * s} ${y + 17 * s} ${cx - 2 * s} ${y + 13 * s} ${cx} ${y + 10 * s} C ${cx + 2 * s} ${y + 13 * s} ${cx + 5 * s} ${y + 18 * s} ${cx} ${y + 23 * s} Z`, { fill: G.flame, stroke: 'none', sw: 0, fx: 'fire' }),
];

// ---------- Краны, клапаны, регуляторы (60x40 и др.) ----------
function valveArt(id, w, h) {
  const out = [];
  const gas = id.includes('gas');
  const hc = gas ? '#e8b33a' : id.includes('fill') ? '#3d8fe0' : '#ea483f';
  const hs = gas ? '#8a6a22' : id.includes('fill') ? '#245a96' : '#803f31';
  // корпус-труба
  out.push(R(0, h * 0.4, w, h * 0.3, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.75 }));
  out.push(L(2, h * 0.44, w - 2, h * 0.44, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
  out.push(L(2, h * 0.68, w - 2, h * 0.68, { stroke: C_ST.sh, sw: 1 }));
  // фланцы
  out.push(...flange(0, h * 0.27, 10, h * 0.56, true));
  out.push(...flange(w - 10, h * 0.27, 10, h * 0.56, true));
  // центральный корпус
  out.push(R(w / 2 - 13, h * 0.22, 26, h * 0.56, { rx: 4, fill: G.brass, stroke: C_ST.gold, sw: 0.75 }));
  out.push(...hGloss(w / 2 - 10, h * 0.3, 20));
  out.push(L(w / 2 - 10, h * 0.7, w / 2 + 10, h * 0.7, { stroke: C_ST.sh, sw: 1 }));
  out.push(...bolts(w / 2 - 11, h * 0.27, 22, h * 0.44, 1.4));
  if (id === 'valve_mixing_4way' || id.includes('diverting') || id.includes('mixing')) {
    // верхний/боковой патрубок
    out.push(R(w / 2 - 7, 0, 14, h * 0.4, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.75 }));
    out.push(...flange(w / 2 - 11, 0, 22, 8, false));
    out.push(L(w / 2 - 10, 9, w / 2 + 10, 9, { stroke: C_ST.sh, sw: 0.8 }));
  }
  if (id.includes('solenoid') || id.includes('motorized') || id.includes('leak_shutoff')) {
    // электропривод / катушка соленоида
    out.push(...body(w / 2 - 11, 0, 22, 15, id.includes('solenoid') || id.includes('leak') ? G.graphite : G.steel, C_ST.dark, 2));
    out.push(R(w / 2 - 6, 3, 12, 5, { rx: 1, fill: '#0b1922', stroke: '#748897', sw: 0.6 }));
    out.push(C(w / 2 + 5, 10, 1.6, { fill: '#56e07a', stroke: 'none' }));
    out.push(L(w / 2 + 12, 8, w - 6, 4, { stroke: '#3b4750', sw: 1.4 }));
    if (id.includes('gas')) out.push(R(w / 2 - 10, 12, 20, 2.5, { rx: 1, fill: '#f0b429' }));
  } else if (id.includes('balancing') || id.includes('bypass') || id.includes('regulator') || id.includes('set_radiator') || id.includes('zone_valve')) {
    if (id.includes('regulator')) {
      out.push(...body(w / 2 - 11, 2, 22, 16, G.steel, C_ST.steel, 6));
      out.push(L(w / 2, 18, w / 2, h * 0.3, { stroke: C_ST.steel, sw: 1.4 }));
      out.push(P(`M ${w / 2 + 8} ${h * 0.62} h 9 v 8`, { stroke: '#3b4750', sw: 1.2 }));
    } else {
      // маховик / балансировка
      out.push(C(w / 2, 8, 8, { fill: 'none', stroke: '#b23a33', sw: 2.4 }));
      out.push(C(w / 2, 8, 8, { fill: 'none', stroke: '#ff9b8f', sw: 0.7, opacity: 0.7 }));
      out.push(L(w / 2 - 8, 8, w / 2 + 8, 8, { stroke: '#b23a33', sw: 1.2 }));
      out.push(L(w / 2, 0, w / 2, 16, { stroke: '#b23a33', sw: 1.2 }));
      out.push(C(w / 2, 8, 2.4, { fill: G.steel, stroke: '#5d6a73', sw: 0.5 }));
      if (id.includes('set_radiator')) out.push(R(w / 2 + 8, 2, 12, 8, { rx: 2, fill: '#273238', stroke: '#56666f', sw: 0.6 }), C(w / 2 + 11, 6, 1.2, { fill: '#56e07a' }));
    }
  } else if (id.includes('radiator_lockable')) {
    out.push(R(w / 2 - 9, 0, 18, 14, { rx: 3, fill: G.white, stroke: C_ST.white, sw: 0.8 }));
    out.push(...hGloss(w / 2 - 7, 2, 14));
    out.push(R(w / 2 - 3, 3, 6, 7, { rx: 1.5, fill: '#ea483f', stroke: '#803f31', sw: 0.5 }));
  } else {
    // ручка-рычаг (fx handle поворачивается при закрытии)
    out.push(...handle(w / 2, 1.5, Math.min(32, w * 0.55), hc, hs));
  }
  return out;
}

// ---------- Насосы ----------
function pumpUnitArt(id, w, h) {
  const out = [];
  const model = id.replace('pump_', '').replace(/_/g, ' ').toUpperCase();
  out.push(R(4, h - 9, 20, 5, { rx: 2, fill: '#273238', stroke: '#46515a', sw: 0.5 }));
  out.push(R(w - 28, h - 9, 22, 5, { rx: 2, fill: '#273238', stroke: '#46515a', sw: 0.5 }));
  // мотор
  out.push(...body(w * 0.52, h * 0.26, w * 0.4, h * 0.42, G.graphite, '#56666f', 7));
  for (let i = 1; i < 4; i++) out.push(L(w * 0.56 + i * 5, h * 0.31, w * 0.56 + i * 5, h * 0.63, { stroke: '#6a7b86', sw: 0.8, opacity: 0.75 }));
  out.push(R(w * 0.58, h * 0.1, 16, 12, { rx: 2, fill: '#273238', stroke: '#56666f', sw: 0.6 }));
  out.push(L(w * 0.58 + 3, h * 0.12, w * 0.58 + 13, h * 0.12, { stroke: C_ST.hi, sw: 0.7, opacity: 0.5 }));
  out.push(L(w * 0.58 + 13, h * 0.2, w * 0.52 + 6, h * 0.28, { stroke: '#3b4750', sw: 1.5 }));
  // улитка
  const cx = w * 0.32, cy = h * 0.5;
  out.push(C(cx, cy, h * 0.37, { fill: G.graphite, stroke: C_ST.steel, sw: 1 }));
  out.push(C(cx, cy, h * 0.3, { fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
  out.push(C(cx, cy, h * 0.22, { fill: '#2d3a42', stroke: '#56666f', sw: 0.7 }));
  // крыльчатка (вращается в живом режиме)
  out.push(spinRotor(cx, cy, h * 0.19, { n: 2, off: 0.4, stroke: '#c9d4dc', sw: 2.4 }));
  out.push(C(cx, cy, 3, { fill: G.steel, stroke: '#5d6a73', sw: 0.5 }));
  // патрубки
  out.push(...flange(0, h * 0.48, 8, h * 0.28, true));
  out.push(R(0, h * 0.52, cx - h * 0.3, 7, { fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
  out.push(L(1, h * 0.54, cx - h * 0.3, h * 0.54, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
  out.push(T(w * 0.74, h * 0.58, model.replace('UPS ', ''), 5.4, { fill: '#c9d4de', bold: true }));
  return out;
}
function pumpGroupArt(id, w, h) {
  const out = [];
  const solar = id.includes('solar');
  out.push(...body(4, 4, w - 8, h - 8, solar ? G.blueTank : G.iron, C_ST.steel, 8));
  out.push(...bolts(10, 10, w - 20, h - 20, 1.8));
  // трубы-коллекторы
  out.push(R(14, h * 0.36, w - 28, 9, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(R(14, h * 0.62, w - 28, 9, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  for (const yy of [h * 0.36, h * 0.62]) out.push(L(16, yy + 2, w - 16, yy + 2, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }), L(16, yy + 7, w - 16, yy + 7, { stroke: C_ST.sh, sw: 0.9 }));
  // насос по центру
  const cx = w * 0.46, cy = h * 0.5;
  out.push(C(cx, cy, h * 0.26, { fill: G.graphite, stroke: C_ST.steel, sw: 1 }));
  out.push(C(cx, cy, h * 0.2, { fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
  out.push(C(cx, cy, h * 0.14, { fill: '#2d3a42', stroke: '#56666f', sw: 0.6 }));
  out.push(spinRotor(cx, cy, h * 0.12, { n: 2, off: 0.5, sw: 2 }));
  out.push(R(cx + h * 0.2, cy - 13, h * 0.3, 26, { rx: 5, fill: G.graphite, stroke: '#56666f', sw: 0.8 }));
  out.push(...hGloss(cx + h * 0.22, cy - 10, h * 0.25));
  // краны слева/справа
  out.push(...flange(2, h * 0.35, 8, 12, false));
  out.push(...handle(10, h * 0.25, 16));
  out.push(...flange(w - 10, h * 0.35, 8, 12, false));
  out.push(...handle(w - 10, h * 0.25, 16));
  // манометр/термометр
  out.push(C(w * 0.8, h * 0.26, 8, { fill: G.white, stroke: C_ST.steel, sw: 1 }));
  out.push(C(w * 0.8, h * 0.26, 5.6, { fill: G.chrome, stroke: '#bbbec1', sw: 0.5 }));
  out.push(L(w * 0.8, h * 0.26, w * 0.8 + 3, h * 0.26 - 3.5, { stroke: '#d9443c', sw: 1 }));
  out.push(R(w * 0.72, h * 0.79, 26, 8, { rx: 1.5, fill: '#0b1922', stroke: '#748897', sw: 0.6 }));
  out.push(T(w * 0.72 + 13, h * 0.79 + 6.2, solar ? 'СОЛН' : '55°', 5.5, { fill: '#aaf3ff', bold: true, fx: solar ? undefined : 'temp' }));
  return out;
}
function bypassArt(w, h) {
  const out = [];
  out.push(P(`M 6 ${h - 10} V ${h * 0.35} Q 6 8 ${w / 2} 8 Q ${w - 6} 8 ${w - 6} ${h * 0.35} V ${h - 10}`, { fill: 'none', stroke: C_ST.gold, sw: 9 }));
  out.push(P(`M 6 ${h - 10} V ${h * 0.35} Q 6 8 ${w / 2} 8 Q ${w - 6} 8 ${w - 6} ${h * 0.35} V ${h - 10}`, { fill: 'none', stroke: G.brass, sw: 7 }));
  out.push(P(`M 4 ${h - 10} V ${h * 0.35} Q 4 6 ${w / 2} 6 Q ${w - 4} 6 ${w - 4} ${h * 0.35} V ${h - 10}`, { fill: 'none', stroke: C_ST.hi, sw: 0.9, opacity: 0.7 }));
  out.push(...flange(1, h - 14, 12, 10, false));
  out.push(...flange(w - 13, h - 14, 12, 10, false));
  out.push(...handle(w / 2, 0, 20));
  return out;
}

// ---------- Радиаторы / конвекторы / полотенцесушитель ----------
function radiatorArt(id, w, h) {
  const out = [];
  if (id === 'heated_towel_rail') {
    for (const x of [w * 0.25, w * 0.75]) {
      out.push(R(x - 4, 6, 8, h - 12, { rx: 4, fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
      out.push(L(x - 2, 10, x - 2, h - 12, { stroke: C_ST.hi, sw: 0.9, opacity: 0.8 }));
      out.push(L(x + 2, 10, x + 2, h - 12, { stroke: C_ST.sh, sw: 1 }));
      out.push(R(x - 7, 2, 14, 7, { rx: 2, fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
      out.push(R(x - 7, h - 9, 14, 7, { rx: 2, fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
    }
    for (let i = 0; i < 7; i++) {
      const y = 16 + i * ((h - 34) / 6);
      out.push(R(w * 0.25 - 4, y - 3, w * 0.5 + 8, 6, { rx: 3, fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
      out.push(L(w * 0.25, y - 1.2, w * 0.75, y - 1.2, { stroke: C_ST.hi, sw: 0.8, opacity: 0.8 }));
      out.push(L(w * 0.25, y + 1.8, w * 0.75, y + 1.8, { stroke: C_ST.sh, sw: 0.9 }));
    }
    out.push(...handle(w * 0.25 - 4, h - 20, 12, '#3d8fe0', '#245a96'));
    return out;
  }
  if (id === 'convector_heating') {
    out.push(...body(4, 12, w - 8, h - 24, G.white, C_ST.white, 5));
    out.push(R(10, 15, w - 36, 7, { rx: 2, fill: '#2c363d', stroke: '#46515a', sw: 0.6 }));
    for (let i = 0; i < 7; i++) out.push(R(12, 26 + i * 3.6, w - 40, 2, { rx: 1, fill: G.steel, stroke: 'none' }));
    out.push(L(12, 56, w - 28, 56, { stroke: C_ST.sh, sw: 1 }));
    out.push(R(w - 27, 8, 20, 16, { rx: 3, fill: G.graphite, stroke: '#56666f', sw: 0.7 }));
    out.push(R(w - 24, 11, 14, 6, { rx: 1, fill: '#164c61', stroke: '#748897', sw: 0.5 }));
    out.push(C(w - 17, 21, 1.4, { fill: '#56e07a' }));
    out.push(R(12, h - 12, 8, 5, { rx: 1.5, fill: G.steel, stroke: C_ST.steel, sw: 0.5 }));
    out.push(R(w - 20, h - 12, 8, 5, { rx: 1.5, fill: G.steel, stroke: C_ST.steel, sw: 0.5 }));
    return out;
  }
  if (id === 'radiator_sectional_cast_iron') {
    const n = 6, secW = (w - 16) / n;
    out.push(R(6, 25, w - 12, 7, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
    out.push(R(6, h - 32, w - 12, 7, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
    for (let i = 0; i < n; i++) {
      const x = 8 + i * secW + 1;
      out.push(R(x, 12, secW - 3, h - 24, { rx: secW * 0.35, fill: G.iron, stroke: C_ST.steel, sw: 0.8 }));
      out.push(E(x + (secW - 3) / 2, 15, (secW - 3) / 2, 6, { fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
      out.push(E(x + (secW - 3) / 2, h - 15, (secW - 3) / 2, 6, { fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
      out.push(L(x + 4, 20, x + 4, h - 20, { stroke: C_ST.hi, sw: 0.9, opacity: 0.55 }));
      out.push(L(x + secW - 8, 20, x + secW - 8, h - 20, { stroke: C_ST.sh, sw: 1.2 }));
    }
    out.push(...flange(0, 16, 8, h - 32, true));
    out.push(...flange(w - 8, 16, 8, h - 32, true));
    return out;
  }
  // панельные / алюминиевые / биметаллические
  const alu = id.includes('aluminium');
  out.push(...body(5, 8, w - 10, h - 16, G.white, C_ST.white, 5));
  out.push(R(8, 8, w - 16, 7, { rx: 2, fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
  for (let i = 0; i < 14; i++) out.push(C(13 + i * ((w - 26) / 13), 11.5, 1.1, { fill: '#3b4750' }));
  const n = 8, secW = (w - 24) / n;
  for (let i = 0; i < n; i++) {
    const x = 12 + i * secW;
    out.push(R(x, 17, secW - 2, h - 36, { rx: 2.5, fill: alu || i % 2 === 0 ? G.steel : G.white, stroke: alu ? C_ST.steel : '#c6d0d7', sw: 0.5 }));
    out.push(L(x + 2, 21, x + 2, h - 23, { stroke: C_ST.hi, sw: 0.8, opacity: 0.7 }));
    out.push(L(x + secW - 4, 21, x + secW - 4, h - 23, { stroke: C_ST.sh, sw: 1 }));
  }
  // нижние коллекторы, термоголовка, кран Маевского
  out.push(R(8, h - 17, w - 16, 6, { rx: 2, fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
  out.push(...flange(0, h - 21, 9, 13, true));
  out.push(...flange(w - 9, h - 21, 9, 13, true));
  out.push(C(w - 6, 20, 4, { fill: G.brass, stroke: C_ST.gold, sw: 0.5 }));
  out.push(R(1, h - 28, 8, 10, { rx: 2, fill: G.white, stroke: C_ST.white, sw: 0.7 }));
  out.push(C(5, h - 23, 2.2, { fill: '#e9574a' }));
  return out;
}

// ---------- Котлы, источники тепла, тепловые пункты ----------
function boilerArt(id, w, h) {
  const out = [];
  if (id === 'solar_thermal_collector') {
    out.push(...body(2, 2, w - 4, h - 4, G.chrome, C_ST.steel, 4));
    out.push(R(8, 8, w - 16, h - 22, { rx: 2, fill: G.blueTank, stroke: '#1d3a5c', sw: 1.2 }));
    out.push(P(`M 10 ${h - 26} L ${w * 0.45} 10 L ${w * 0.6} 10 L 14 ${h - 20} Z`, { fill: '#ffffff', opacity: 0.14, stroke: 'none' }));
    for (let i = 0; i < 11; i++) out.push(L(16 + i * ((w - 32) / 10), 10, 16 + i * ((w - 32) / 10), h - 16, { stroke: '#cfe8ff', sw: 1, opacity: 0.28 }));
    out.push(R(8, 5, w - 16, 5, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(R(8, h - 15, w - 16, 5, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(L(12, 6.8, w - 12, 6.8, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
    out.push(...flange(0, 10, 7, h - 20, true));
    out.push(...flange(w - 7, 10, 7, h - 20, true));
    return out;
  }
  if (id === 'heat_pump_ground_water') {
    out.push(...body(4, 4, w - 8, h - 8, G.white, C_ST.white, 8));
    out.push(R(w * 0.16, 12, w * 0.68, 12, { rx: 3, fill: G.graphite, stroke: '#56666f', sw: 0.7 }));
    out.push(R(w * 0.16 + w * 0.25, 14, 22, 8, { rx: 1.5, fill: '#164c61', stroke: '#748897', sw: 0.5 }));
    out.push(C(w * 0.16 + 8, 18, 2, { fill: '#56e07a' }));
    out.push(C(w * 0.5, h * 0.52, h * 0.22, { fill: '#2c363d', stroke: C_ST.steel, sw: 1.1 }));
    out.push(C(w * 0.5, h * 0.52, h * 0.18, { fill: G.graphite, stroke: '#56666f', sw: 0.6 }));
    out.push(spinRotor(w * 0.5, h * 0.52, h * 0.16, { n: 3, off: 0.25, stroke: G.chrome, sw: 3 }));
    out.push(C(w * 0.5, h * 0.52, 5, { fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
    for (let i = 0; i < 6; i++) out.push(L(w * 0.34, h * 0.78 + i * 3, w * 0.66, h * 0.78 + i * 3, { stroke: C_ST.soft, sw: 0.8, opacity: 0.7 }));
    out.push(...flange(w * 0.14, 44, 9, 18, true, G.brass));
    out.push(...flange(w * 0.8, 44, 9, 18, true, G.brass));
    out.push(R(0, h * 0.4, 10, 7, { fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(R(w - 10, h * 0.4, 10, 7, { fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    return out;
  }
  if (id === 'district_heat_substation') {
    out.push(...body(3, 3, w - 6, h - 6, G.iron, C_ST.steel, 7));
    out.push(...bolts(9, 9, w - 18, h - 18, 1.8));
    // пластинчатые теплообменники
    for (const x of [16, 96]) {
      out.push(R(x, 30, 36, 54, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
      for (let i = 1; i < 7; i++) out.push(L(x + i * 5, 32, x + i * 5, 82, { stroke: '#7f8e99', sw: 0.7 }));
      out.push(L(x + 2, 33, x + 34, 33, { stroke: C_ST.hi, sw: 0.8, opacity: 0.8 }));
      out.push(...flange(x + 2, 24, 8, 8, false));
      out.push(...flange(x + 26, 24, 8, 8, false));
      out.push(...flange(x + 2, 82, 8, 8, false));
      out.push(...flange(x + 26, 82, 8, 8, false));
    }
    // насосы
    for (const x of [66, 120]) {
      out.push(C(x, 60, 12, { fill: G.graphite, stroke: C_ST.steel, sw: 0.8 }));
      out.push(C(x, 60, 8, { fill: G.chrome, stroke: C_ST.steel, sw: 0.6 }));
      out.push(L(x - 4, 60, x + 4, 60, { stroke: '#c9d4dc', sw: 2, fx: 'spin' }));
    }
    // трубная обвязка
    out.push(R(12, 16, w - 24, 6, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(R(12, h - 24, w - 24, 6, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(L(14, 18, w - 14, 18, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
    out.push(...handle(w * 0.36, 4, 18));
    out.push(...handle(w * 0.64, 4, 18));
    out.push(C(w * 0.86, h * 0.42, 8, { fill: G.white, stroke: C_ST.steel, sw: 0.9 }));
    out.push(L(w * 0.86, h * 0.42, w * 0.86 + 3, h * 0.42 - 4, { stroke: '#d9443c', sw: 1 }));
    return out;
  }
  if (id === 'dhw_plate_heat_exchanger') {
    out.push(...body(6, 12, w - 12, h - 24, G.chrome, C_ST.steel, 3));
    for (let i = 1; i < 9; i++) out.push(L(7 + i * ((w - 14) / 9), 14, 7 + i * ((w - 14) / 9), h - 14, { stroke: '#7f8e99', sw: 0.8 }));
    out.push(...flange(0, 6, w, 9, false));
    out.push(...flange(0, h - 15, w, 9, false));
    out.push(...bolts(8, 18, w - 16, h - 36, 1.6));
    return out;
  }
  if (id === 'stove_fireplace_heat_exchanger') {
    out.push(...body(6, 8, w - 12, h - 22, G.iron, C_ST.steel, 8));
    out.push(R(14, 12, w - 28, 10, { rx: 2, fill: '#3b4750', stroke: '#56666f', sw: 0.7 }));
    out.push(R(w / 2 - 14, 3, 28, 8, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.6 }));
    out.push(R(16, 32, w - 32, h * 0.45, { rx: 5, fill: '#1a120e', stroke: C_ST.gold, sw: 1.2 }));
    out.push(P(`M 22 36 L ${w * 0.4} 34 L 24 ${h * 0.55} Z`, { fill: '#ffffff', opacity: 0.12, stroke: 'none' }));
    out.push(R(20, h * 0.72, w - 40, h * 0.1, { rx: 2, fill: G.graphite, stroke: '#56666f', sw: 0.6 }));
    out.push(L(24, h * 0.76, w - 24, h * 0.76, { stroke: C_ST.hi, sw: 0.6, opacity: 0.4 }));
    for (const x of [18, w - 26]) out.push(R(x, h - 16, 8, 14, { rx: 2, fill: '#273238', stroke: '#46515a', sw: 0.5 }));
    out.push(...flange(w - 20, 28, 8, 12, true));
    return out;
  }
  // Котлы: настенные / напольные варианты
  const electric = id.includes('electric');
  const pellet = id.includes('pellet');
  const combined = id.includes('combined');
  const longBurn = id.includes('long_burning');
  const pyrolysis = id.includes('pyrolysis');
  const casingFill = electric ? G.white : G.steel;
  out.push(...body(4, 4, w - 8, h - 8, casingFill, C_ST.steel, 7));
  out.push(R(10, 9, w - 20, 21, { rx: 3, fill: '#273238', stroke: '#56666f', sw: 0.7 }));
  out.push(R(w / 2 - 12, 12, 24, 12, { rx: 1.5, fill: '#164c61', stroke: '#748897', sw: 0.7 }));
  out.push(T(w / 2, 18, '70°', 7.5, { fill: '#aaf3ff', bold: true, fx: 'temp' }));
  out.push(C(15, 19, 2.2, { fill: '#56e07a' }));
  out.push(C(w - 15, 19, 2.2, { fill: '#ea483f' }));
  if (electric) {
    out.push(R(12, 38, w - 24, h * 0.46, { rx: 4, fill: G.graphite, stroke: '#56666f', sw: 0.8 }));
    for (let i = 0; i < 4; i++) out.push(L(18, 48 + i * (h * 0.08), w - 18, 48 + i * (h * 0.08), { stroke: G.chrome, sw: 1.8 }));
    for (let i = 0; i < 3; i++) out.push(C(w / 2 - 16 + i * 16, h - 22, 2.5, { fill: i === 1 ? '#e8b33a' : '#56e07a' }));
    for (let i = 0; i < 4; i++) out.push(L(16, 30 + i * 2, w - 16, 30 + i * 2, { stroke: '#8a99aa', sw: 0.8, opacity: 0.5 }));
  } else {
    // дверца с окном горения
    out.push(R(12, 34, w - 24, h * 0.48, { rx: 5, fill: G.graphite, stroke: '#56666f', sw: 0.9 }));
    out.push(L(15, 38, w - 15, 38, { stroke: C_ST.hi, sw: 0.7, opacity: 0.5 }));
    out.push(R(w / 2 - w * 0.16, 42, w * 0.32, h * 0.3, { rx: 5, fill: '#1a120e', stroke: C_ST.gold, sw: 1.1 }));
    out.push(...flame(w / 2, 44, Math.min(1.05, h / 150)));
    out.push(P(`M ${w / 2 - w * 0.14} 44 L ${w / 2 + w * 0.02} 44 L ${w / 2 - w * 0.12} 64 Z`, { fill: '#fff', opacity: 0.1, stroke: 'none' }));
    if (pellet || combined) out.push(R(12, 34, w - 24, 8, { rx: 2, fill: '#4a3b2b', stroke: '#7d6547', sw: 0.7 }));
    if (longBurn || pyrolysis) {
      out.push(R(14, h * 0.64, w - 28, 8, { rx: 2, fill: '#3b4750', stroke: '#56666f', sw: 0.5 }));
      out.push(C(w / 2, h * 0.68, 2.8, { fill: G.chrome, stroke: C_ST.steel, sw: 0.4 }));
      if (pyrolysis) out.push(L(w / 2 - 12, h * 0.78, w / 2 + 12, h * 0.78, { stroke: '#e8b33a', sw: 1.6 }));
    }
    out.push(R(w - 22, 44, 6, 16, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.5 }));
    // решётка внизу
    for (let i = 0; i < 5; i++) out.push(L(w * 0.22 + i * (w * 0.14), h - 20, w * 0.22 + i * (w * 0.14), h - 12, { stroke: '#46515a', sw: 1.6 }));
    // дымоход
    out.push(R(w / 2 - 7, 0, 14, 8, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.6 }));
  }
  out.push(...flange(0, h - 26, 8, 17, true));
  out.push(...flange(w - 8, h - 26, 8, 17, true));
  return out;
}

// ---------- Баки и ёмкости ----------
function tankArt(id, w, h) {
  const out = [];
  if (id === 'fuel_tank_diesel' || id === 'fuel_tank_propane') {
    const propane = id.includes('propane');
    out.push(...body(6, 16, w - 12, h - 32, G.steel, C_ST.steel, 18));
    if (propane) {
      out.push(E(w / 2, 20, w * 0.36, 6, { fill: G.white, stroke: C_ST.white, sw: 0.7, opacity: 0.85 }));
      out.push(E(w / 2, h - 20, w * 0.36, 6, { fill: G.iron, stroke: C_ST.steel, sw: 0.7, opacity: 0.7 }));
    }
    for (const x of [w * 0.26, w * 0.5, w * 0.74]) out.push(L(x, 18, x, h - 18, { stroke: C_ST.hi, sw: 0.8, opacity: 0.5 }));
    for (const x of [w * 0.36, w * 0.64]) out.push(R(x - 4, h - 15, 8, 10, { rx: 2, fill: '#273238', stroke: '#46515a', sw: 0.5 }));
    out.push(R(w / 2 - 9, 7, 18, 10, { rx: 2, fill: G.gold, stroke: C_ST.gold, sw: 0.6 }));
    out.push(C(w - 26, 36, 7, { fill: G.white, stroke: C_ST.steel, sw: 0.8 }));
    out.push(L(w - 26, 36, w - 23, 33, { stroke: '#d9443c', sw: 1 }));
    if (propane) out.push(...handle(w / 2, 0, 20, '#e8b33a', '#8a6a22'));
    else out.push(C(w / 2, 11, 3, { fill: '#273238', stroke: '#46515a', sw: 0.5 }));
    return out;
  }
  // Вертикальные баки
  const solar = id.includes('solar');
  const coil = id.includes('solar_coil');
  const heater = id.includes('immersion');
  const exp = id.includes('expansion');
  const fill = exp ? G.steel : G.tank;
  out.push(...body(10, 12, w - 20, h - 24, fill, exp ? C_ST.steel : C_ST.white, 16));
  out.push(E(w / 2, 16, (w - 20) / 2, 7, { fill: G.white, stroke: C_ST.white, sw: 0.8, opacity: 0.85 }));
  out.push(E(w / 2, h - 16, (w - 20) / 2, 7, { fill: G.steel, stroke: C_ST.steel, sw: 0.8, opacity: 0.65 }));
  for (const yy of [h * 0.32, h * 0.68]) out.push(L(12, yy, w - 12, yy, { stroke: '#8a99aa', sw: 1, opacity: 0.5 }));
  out.push(R(w / 2 - 10, 3, 20, 9, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
  out.push(R(w / 2 - 10, h - 12, 20, 9, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
  if (coil) {
    for (let i = 0; i < 5; i++) out.push(P(`M ${w * 0.24} ${h * 0.58 + i * 9} q ${w * 0.26} -9 ${w * 0.52} 0`, { fill: 'none', stroke: G.coil, sw: 3.2 }));
    out.push(...flange(0, h * 0.66, 11, 10, true));
    out.push(...flange(0, h * 0.78, 11, 10, true));
  }
  if (heater) {
    out.push(P(`M ${w * 0.3} 34 v ${h * 0.38} q 0 10 ${w * 0.2} 10 q ${w * 0.2} 0 ${w * 0.2} -10 V 34`, { fill: 'none', stroke: G.chrome, sw: 3 }));
    out.push(P(`M ${w * 0.3} 34 v ${h * 0.38} q 0 10 ${w * 0.2} 10`, { fill: 'none', stroke: C_ST.hi, sw: 0.8, opacity: 0.7 }));
    out.push(R(w / 2 - 12, 10, 24, 9, { rx: 2, fill: '#273238', stroke: '#56666f', sw: 0.6 }));
    out.push(T(w / 2, 16.5, '55°', 6.5, { fill: '#aaf3ff', bold: true, fx: 'temp' }));
  }
  if (exp) {
    out.push(C(w / 2, h * 0.52, 9, { fill: G.white, stroke: C_ST.steel, sw: 1 }));
    out.push(L(w / 2, h * 0.52, w / 2 + 4, h * 0.52 - 4, { stroke: '#d9443c', sw: 1.1 }));
    out.push(R(10, h * 0.35, w - 20, 5, { rx: 2, fill: solar ? '#3d8fe0' : '#e9574a', opacity: 0.85 }));
  } else {
    out.push(R(w / 2 - 17, h * 0.3, 34, 12, { rx: 2, fill: '#0b1922', stroke: '#748897', sw: 0.6 }));
    out.push(R(w / 2 - 14, h * 0.3 + 2, 28, 8, { rx: 1, fill: '#164c61' }));
    out.push(T(w / 2, h * 0.3 + 8.4, '55°', 6.5, { fill: '#aaf3ff', bold: true, fx: 'temp' }));
    out.push(R(10, h * 0.46, w - 20, 5, { rx: 2, fill: '#3d8fe0', opacity: 0.85 }));
  }
  return out;
}

// ---------- Коллекторы, гидроразделители, узлы смешения ----------
function manifoldArt(id, w, h) {
  const out = [];
  if (id === 'hydraulic_separator') {
    out.push(...body(28, 18, w - 56, h - 36, G.steel, C_ST.steel, 22));
    out.push(E(w / 2, 22, (w - 56) / 2, 8, { fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
    out.push(E(w / 2, h - 22, (w - 56) / 2, 8, { fill: G.iron, stroke: C_ST.steel, sw: 0.8 }));
    out.push(R(w / 2 - 5, 4, 10, 12, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.6 }));
    out.push(R(w / 2 - 4, h - 14, 8, 12, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    for (const y of [h * 0.32, h * 0.5, h * 0.68]) {
      out.push(...flange(0, y - 5, 14, 10, false));
      out.push(...flange(w - 14, y - 5, 14, 10, false));
    }
    out.push(T(w / 2, h * 0.56, 'ГИДРО', 6, { fill: '#8a99aa', bold: true }));
    return out;
  }
  if (id === 'mixing_unit_underfloor') {
    out.push(...body(4, 4, w - 8, h - 8, G.iron, C_ST.steel, 6));
    out.push(...bolts(10, 10, w - 20, h - 20, 1.6));
    out.push(R(16, h * 0.3, w - 32, 9, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
    out.push(R(16, h * 0.64, w - 32, 9, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
    // трёхходовой смесительный клапан с приводом
    out.push(C(w * 0.42, h * 0.52, 15, { fill: G.brass, stroke: C_ST.gold, sw: 0.9 }));
    out.push(C(w * 0.42, h * 0.52, 10, { fill: G.gold, stroke: C_ST.gold, sw: 0.6 }));
    out.push(C(w * 0.42, h * 0.52, 3.5, { fill: '#273238' }));
    out.push(...body(w * 0.42 - 12, 5, 24, 15, G.graphite, '#56666f', 3));
    out.push(C(w * 0.42 + 8, 12, 1.5, { fill: '#56e07a' }));
    // насос
    out.push(C(w * 0.74, h * 0.5, 16, { fill: G.graphite, stroke: C_ST.steel, sw: 0.9 }));
    out.push(C(w * 0.74, h * 0.5, 11, { fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
    out.push(spinRotor(w * 0.74, h * 0.5, 9, { n: 1, sw: 2.2 }));
    out.push(C(w * 0.16, h * 0.42, 6, { fill: G.white, stroke: C_ST.steel, sw: 0.8 }));
    out.push(L(w * 0.16, h * 0.42, w * 0.16 + 2.5, h * 0.42 - 3, { stroke: '#d9443c', sw: 0.9 }));
    out.push(...handle(w * 0.22, 0, 16));
    return out;
  }
  // коллекторы с расходомерами / тёплого пола
  out.push(...body(4, 12, w - 8, h - 24, G.iron, C_ST.steel, 6));
  out.push(...bolts(10, 18, w - 20, h - 36, 1.6));
  out.push(...flange(0, 36, 14, 12, false));
  out.push(...flange(0, 64, 14, 12, false));
  out.push(R(14, 39, w - 26, 8, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(R(14, 67, w - 26, 8, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(L(16, 41, w - 14, 41, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
  out.push(L(16, 69, w - 14, 69, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x = 34 + i * ((w - 48) / (n - 1));
    if (id === 'manifold_flow_meter') {
      out.push(R(x - 4, 22, 8, 30, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.6, opacity: 0.85 }));
      out.push(R(x - 2, 26, 4, 20, { rx: 1.5, fill: '#e9574a', opacity: 0.75 }));
      out.push(R(x - 4, 15, 8, 8, { rx: 2, fill: G.white, stroke: C_ST.white, sw: 0.6 }));
    } else {
      out.push(C(x, 22, 6, { fill: G.white, stroke: C_ST.steel, sw: 0.8 }));
      out.push(L(x, 22, x + 2.5, 19, { stroke: '#d9443c', sw: 0.9 }));
      out.push(R(x - 3, 15, 6, 5, { rx: 1, fill: G.graphite, stroke: '#56666f', sw: 0.4 }));
    }
    out.push(...flange(x - 5, 76, 10, 10, false));
    out.push(C(x, 81, 3.2, { fill: i % 2 ? '#5aa7e8' : '#f0846a', stroke: '#0c141b', sw: 0.4 }));
  }
  out.push(T(w / 2, h - 6, id === 'manifold_flow_meter' ? 'РАСХОДОМЕРЫ' : 'ТЁПЛЫЙ ПОЛ', 5.6, { fill: '#8a99aa', bold: true }));
  return out;
}

// ---------- Фильтры, водоподготовка, воздухоотделители, дымоходы, приборы ----------
function canisterArt(id, w, h) {
  const out = [];
  const cx = w / 2;
  if (id === 'water_softener') {
    out.push(...body(10, 26, w - 20, h - 40, G.tank, C_ST.white, 18));
    out.push(E(w / 2, 30, (w - 20) / 2, 7, { fill: G.white, stroke: C_ST.white, sw: 0.8, opacity: 0.9 }));
    out.push(R(w / 2 - 22, 6, 44, 22, { rx: 4, fill: G.graphite, stroke: '#56666f', sw: 0.8 }));
    out.push(R(w / 2 - 15, 10, 30, 10, { rx: 1.5, fill: '#164c61', stroke: '#748897', sw: 0.6 }));
    out.push(C(w / 2 - 18, 22, 1.6, { fill: '#56e07a' }));
    out.push(L(w / 2, 28, w / 2, 42, { stroke: C_ST.steel, sw: 1.4 }));
    out.push(R(w / 2 - 12, h - 16, 24, 8, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
    out.push(T(w / 2, h * 0.58, 'H₂O', 9, { fill: '#3d8fe0', bold: true }));
    return out;
  }
  if (id === 'scale_inhibitor' || id === 'coolant_dosing_unit') {
    out.push(...body(8, 8, w - 16, h - 16, G.white, C_ST.white, 5));
    out.push(R(14, 14, w - 28, h * 0.42, { rx: 3, fill: G.graphite, stroke: '#56666f', sw: 0.7 }));
    out.push(R(18, 18, w - 36, 8, { rx: 1.5, fill: '#164c61', stroke: '#748897', sw: 0.5 }));
    out.push(C(w / 2 - 9, h * 0.66, 2.5, { fill: '#56e07a' }));
    out.push(C(w / 2 + 2, h * 0.66, 2.5, { fill: '#e8b33a' }));
    out.push(R(w / 2 - 14, h - 14, 28, 6, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.5 }));
    out.push(T(w / 2, h * 0.82, id === 'scale_inhibitor' ? 'HARD' : 'ДОЗ', 5, { fill: '#8a99aa', bold: true }));
    return out;
  }
  if (id === 'chimney_condensate_trap' || id === 'draft_stabilizer' || id === 'fire_damper' || id === 'fire_stop_coupling' || id === 'air_separator' || id === 'dirt_separator' || id === 'filter_fine') {
    const isChim = id.startsWith('chimney') || id === 'draft_stabilizer' || id.startsWith('fire_');
    const fill = isChim ? G.chrome : id === 'dirt_separator' ? G.iron : id === 'air_separator' ? G.steel : G.chrome;
    // корпус-цилиндр
    out.push(...body(cx - 16, 14, 32, h - 34, fill, C_ST.steel, 10));
    out.push(E(cx, 18, 16, 6, { fill: G.white, stroke: C_ST.steel, sw: 0.7, opacity: 0.8 }));
    out.push(E(cx, h - 22, 16, 6, { fill: G.iron, stroke: C_ST.steel, sw: 0.7, opacity: 0.7 }));
    // патрубки сверху/снизу
    out.push(...flange(cx - 11, 0, 22, 9, false));
    out.push(...flange(cx - 11, h - 13, 22, 9, false));
    if (id === 'air_separator') {
      out.push(C(cx, 24, 6, { fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
      out.push(...handle(cx, 5, 18, '#3d8fe0', '#245a96'));
      out.push(C(cx, h - 26, 4, { fill: G.brass, stroke: C_ST.gold, sw: 0.5 }));
    } else if (id === 'dirt_separator') {
      for (let i = 0; i < 5; i++) out.push(L(cx - 9, 26 + i * 6, cx + 9, 26 + i * 6, { stroke: '#c9d4de', sw: 0.8, opacity: 0.55 }));
      out.push(C(cx, h - 26, 4.5, { fill: G.brass, stroke: C_ST.gold, sw: 0.6 }));
      out.push(...flange(cx - 8, 34, 8, 10, false));
    } else if (id === 'filter_fine') {
      out.push(R(cx - 12, 24, 24, h - 50, { rx: 8, fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
      for (let i = 0; i < 4; i++) out.push(L(cx - 9, 32 + i * 7, cx + 9, 32 + i * 7, { stroke: '#7f8e99', sw: 0.8 }));
      out.push(...flange(cx - 13, 14, 26, 11, false, G.brass));
    } else if (id === 'fire_stop_coupling') {
      out.push(R(cx - 19, 28, 38, 12, { rx: 2, fill: '#e9574a', stroke: '#8f2d27', sw: 0.7, opacity: 0.9 }));
      out.push(L(cx - 16, 31, cx + 16, 31, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
    } else {
      // заслонка / стабилизатор / конденсатоотводчик
      out.push(C(cx, h * 0.46, 11, { fill: G.iron, stroke: C_ST.steel, sw: 0.8 }));
      out.push(L(cx - 11, h * 0.46, cx + 11, h * 0.46, { stroke: '#c9d4dc', sw: 2 }));
      out.push(L(cx + 10, h * 0.46, cx + 22, h * 0.36, { stroke: '#d9443c', sw: 2.4 }));
      out.push(C(cx + 22, h * 0.36, 3, { fill: '#e9574a', stroke: '#803f31', sw: 0.5 }));
      if (id === 'chimney_condensate_trap') out.push(P(`M ${cx - 6} ${h - 18} q 0 12 6 12 q 6 0 6 -12`, { fill: 'none', stroke: G.brass, sw: 3 }));
    }
    return out;
  }
  if (id === 'fuel_filter') {
    out.push(...body(12, 16, w - 24, h - 30, G.chrome, C_ST.steel, 6));
    out.push(...flange(cx - 12, 8, 24, 10, false, G.brass));
    out.push(...flange(cx - 12, h - 14, 24, 10, false));
    for (let i = 0; i < 3; i++) out.push(L(16, 24 + i * 7, w - 16, 24 + i * 7, { stroke: '#7f8e99', sw: 0.8 }));
    out.push(C(cx, h - 22, 4, { fill: G.brass, stroke: C_ST.gold, sw: 0.5 }));
    return out;
  }
  return out;
}

function instrumentArt(id, w, h) {
  const out = [];
  const cx = w / 2, cy = h / 2;
  if (id === 'thermometer') {
    out.push(R(cx - 3, 4, 6, h - 22, { rx: 3, fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
    out.push(R(cx - 1.2, 10, 2.4, h - 32, { rx: 1, fill: '#e9574a' }));
    out.push(C(cx, h - 12, 8, { fill: G.white, stroke: C_ST.steel, sw: 0.9 }));
    out.push(C(cx, h - 12, 5, { fill: '#e9574a', stroke: '#8f2d27', sw: 0.5 }));
    for (let i = 0; i < 5; i++) out.push(L(cx + 5, 12 + i * 7, cx + 9, 12 + i * 7, { stroke: C_ST.soft, sw: 0.8 }));
    out.push(R(cx + 8, 18, 22, 11, { rx: 2, fill: '#0b1922', stroke: '#748897', sw: 0.6 }));
    out.push(T(cx + 19, 26, '55°', 6.5, { fill: '#aaf3ff', bold: true, fx: 'temp' }));
    return out;
  }
  // расходомер / теплосчётчик
  out.push(...flange(0, cy - 7, 10, 14, true, G.brass));
  out.push(...flange(w - 10, cy - 7, 10, 14, true, G.brass));
  out.push(R(10, cy - 5, w - 20, 10, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(L(12, cy - 3, w - 12, cy - 3, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
  out.push(C(cx, 18, 13, { fill: G.graphite, stroke: C_ST.steel, sw: 1 }));
  out.push(C(cx, 18, 9.5, { fill: G.chrome, stroke: '#56666f', sw: 0.7 }));
  out.push(R(cx - 11, 13, 22, 10, { rx: 1.5, fill: '#0b1922', stroke: '#748897', sw: 0.6 }));
  out.push(T(cx, 20.5, id === 'heat_meter' ? 'Гкал' : 'л/ч', 5.5, { fill: '#aaf3ff', bold: true }));
  out.push(P(`M ${cx - 4} 28 v 6 h 8 v -6`, { fill: 'none', stroke: C_ST.steel, sw: 1.4 }));
  if (id === 'heat_meter') {
    out.push(L(cx + 8, 12, w - 8, 8, { stroke: '#3b4750', sw: 1.4 }));
    out.push(L(cx - 8, 12, 12, 8, { stroke: '#3b4750', sw: 1.4 }));
    out.push(C(12, 6, 3, { fill: G.brass, stroke: C_ST.gold, sw: 0.5 }));
  }
  return out;
}

function chimneyArt(id, w, h) {
  const out = [];
  const cx = w / 2;
  if (id === 'chimney_coaxial') {
    out.push(...body(cx - 20, 14, 40, h - 20, G.chrome, C_ST.steel, 3));
    out.push(R(cx - 10, 10, 20, h - 16, { rx: 2, fill: G.graphite, stroke: '#56666f', sw: 0.8 }));
    out.push(R(cx - 4, 8, 8, h - 12, { rx: 1.5, fill: '#1a232a', stroke: '#46515a', sw: 0.6 }));
  } else if (id === 'chimney_stainless_insulated') {
    out.push(...body(cx - 16, 14, 32, h - 20, G.steel, C_ST.steel, 3));
    out.push(R(cx - 10, 14, 20, h - 20, { rx: 2, fill: G.iron, stroke: '#56666f', sw: 0.6, opacity: 0.75 }));
  } else {
    out.push(...body(cx - 13, 14, 26, h - 20, G.chrome, C_ST.steel, 3));
    out.push(R(cx - 7, 14, 14, h - 20, { rx: 1.5, fill: G.steel, stroke: C_ST.steel, sw: 0.5, opacity: 0.6 }));
  }
  const half = id === 'chimney_coaxial' ? 20 : id === 'chimney_stainless_insulated' ? 16 : 13;
  for (const yy of [h * 0.3, h * 0.58, h * 0.82]) {
    out.push(R(cx - half - 3, yy, (half + 3) * 2, 6, { rx: 2, fill: G.steel, stroke: C_ST.steel, sw: 0.6 }));
    out.push(L(cx - half, yy + 1.6, cx + half, yy + 1.6, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
  }
  // зонт/капельник
  out.push(P(`M ${cx - half - 6} 14 L ${cx} 4 L ${cx + half + 6} 14 Z`, { fill: G.chrome, stroke: C_ST.steel, sw: 0.8 }));
  out.push(L(cx - half, 11, cx + half, 11, { stroke: C_ST.hi, sw: 0.8, opacity: 0.6 }));
  out.push(...flange(cx - half - 4, h - 10, (half + 4) * 2, 10, false));
  return out;
}

function groupArt(id, w, h) {
  const out = [];
  if (id === 'safety_group_boiler' || id === 'solar_safety_group') {
    out.push(R(w / 2 - 5, 18, 10, h - 30, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.8 }));
    out.push(L(w / 2 - 2.5, 22, w / 2 - 2.5, h - 16, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
    out.push(...flange(w / 2 - 10, h - 14, 20, 10, false));
    out.push(...flange(w / 2 - 10, 10, 20, 10, false));
    // предохранительный клапан
    out.push(...body(w * 0.62, 26, 26, 34, G.brass, C_ST.gold, 5));
    out.push(C(w * 0.62 + 13, 34, 4, { fill: G.chrome, stroke: C_ST.steel, sw: 0.5 }));
    out.push(L(w * 0.62 + 13, 34, w * 0.62 + 15, 30, { stroke: '#d9443c', sw: 1.2 }));
    out.push(P(`M ${w * 0.62 + 26} 44 q 12 2 10 14`, { fill: 'none', stroke: '#c9d4dc', sw: 2.6 }));
    // манометр
    out.push(C(w * 0.24, 42, 13, { fill: G.white, stroke: C_ST.steel, sw: 1.1 }));
    out.push(C(w * 0.24, 42, 9.5, { fill: G.chrome, stroke: '#bbbec1', sw: 0.6 }));
    out.push(L(w * 0.24, 42, w * 0.24 + 5, 38, { stroke: '#d9443c', sw: 1.2 }));
    out.push(C(w * 0.24, 42, 1.8, { fill: '#273238' }));
    // воздухоотводчик
    out.push(...body(w * 0.24, 68, 18, 22, G.chrome, C_ST.steel, 5));
    out.push(C(w * 0.24 + 9, 64, 3.5, { fill: G.gold, stroke: C_ST.gold, sw: 0.5 }));
    out.push(L(w * 0.24 + 18, 78, w / 2 - 5, 78, { stroke: C_ST.gold, sw: 4 }));
    out.push(...bolts(8, 8, w - 16, h - 16, 1.6));
    return out;
  }
  if (id === 'anti_condensation_unit' || id === 'safety_heat_dump_loop') {
    out.push(...body(4, 4, w - 8, h - 8, G.iron, C_ST.steel, 7));
    out.push(...bolts(10, 10, w - 20, h - 20, 1.6));
    // петля трубопровода
    out.push(P(`M 20 ${h - 24} V 28 Q 20 16 36 16 H ${w - 36} Q ${w - 20} 16 ${w - 20} 28 V ${h - 24}`, { fill: 'none', stroke: C_ST.gold, sw: 9 }));
    out.push(P(`M 20 ${h - 24} V 28 Q 20 16 36 16 H ${w - 36} Q ${w - 20} 16 ${w - 20} 28 V ${h - 24}`, { fill: 'none', stroke: G.brass, sw: 7 }));
    out.push(P(`M 18 ${h - 24} V 27 Q 18 14 36 14 H ${w - 36} Q ${w - 18} 14 ${w - 18} 27 V ${h - 24}`, { fill: 'none', stroke: C_ST.hi, sw: 0.8, opacity: 0.65 }));
    out.push(...flange(14, h - 16, 12, 10, false));
    out.push(...flange(w - 26, h - 16, 12, 10, false));
    if (id === 'anti_condensation_unit') {
      out.push(C(w * 0.38, h * 0.5, 15, { fill: G.brass, stroke: C_ST.gold, sw: 0.9 }));
      out.push(C(w * 0.38, h * 0.5, 10, { fill: G.gold, stroke: C_ST.gold, sw: 0.6 }));
      out.push(C(w * 0.38, h * 0.5, 3.4, { fill: '#273238' }));
      out.push(T(w * 0.38, h * 0.72, '55°', 6.5, { fill: '#c9d4de', bold: true }));
      out.push(C(w * 0.66, h * 0.5, 10, { fill: G.white, stroke: C_ST.steel, sw: 0.9 }));
      out.push(L(w * 0.66, h * 0.5, w * 0.66 + 4, h * 0.5 - 4, { stroke: '#d9443c', sw: 1 }));
    } else {
      out.push(C(w * 0.5, h * 0.5, 16, { fill: G.graphite, stroke: C_ST.steel, sw: 0.9 }));
      out.push(C(w * 0.5, h * 0.5, 11, { fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
      out.push(spinRotor(w * 0.5, h * 0.5, 10, { n: 1, sw: 2.2 }));
      out.push(...handle(w * 0.5, 26, 22));
    }
    return out;
  }
  // узлы слива / подпитки
  out.push(...body(4, 4, w - 8, h - 8, G.iron, C_ST.steel, 7));
  out.push(...bolts(10, 10, w - 20, h - 20, 1.8));
  out.push(R(14, h * 0.42, w - 28, 10, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(L(16, h * 0.46, w - 16, h * 0.46, { stroke: C_ST.hi, sw: 0.7, opacity: 0.6 }));
  out.push(...flange(0, h * 0.38, 14, 18, false));
  out.push(...flange(w - 14, h * 0.38, 14, 18, false));
  out.push(...valveMini(w * 0.34, h * 0.52, id.includes('fill') ? '#3d8fe0' : '#ea483f'));
  out.push(...valveMini(w * 0.66, h * 0.52, id.includes('fill') ? '#3d8fe0' : '#ea483f'));
  out.push(C(w * 0.5, 26, 9, { fill: G.white, stroke: C_ST.steel, sw: 0.9 }));
  out.push(L(w * 0.5, 26, w * 0.5 + 3, 22, { stroke: '#d9443c', sw: 1 }));
  return out;
}
function valveMini(cx, y, color) {
  const out = [];
  out.push(R(cx - 9, y - 7, 18, 14, { rx: 3, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }));
  out.push(L(cx - 6, y - 4, cx + 6, y - 4, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }));
  out.push(C(cx, y - 13, 6, { fill: 'none', stroke: color, sw: 2.2 }));
  out.push(L(cx, y - 19, cx, y - 7, { stroke: color, sw: 1.6 }));
  return out;
}
function showerArt(w, h) {
  const out = [];
  // смеситель
  out.push(...body(w * 0.12 - 5, 18, 10, h - 34, G.chrome, C_ST.steel, 4));
  out.push(R(w * 0.12 - 11, 16, 22, 8, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
  out.push(R(w * 0.12 - 11, h - 24, 22, 8, { rx: 2, fill: G.chrome, stroke: C_ST.steel, sw: 0.7 }));
  out.push(C(w * 0.12 + 8, 22, 4, { fill: '#3d8fe0', stroke: '#245a96', sw: 0.5 }));
  // лейка
  out.push(P(`M ${w * 0.55} 16 L ${w * 0.9} 16 L ${w * 0.84} 34 L ${w * 0.61} 34 Z`, { fill: G.chrome, stroke: C_ST.steel, sw: 0.9 }));
  out.push(L(w * 0.6, 18.5, w * 0.87, 18.5, { stroke: C_ST.hi, sw: 1, opacity: 0.8 }));
  for (let i = 0; i < 5; i++) out.push(C(w * 0.64 + i * ((w * 0.16) / 4), 30, 1.2, { fill: '#273238' }));
  out.push(L(w * 0.72, 34, w * 0.72, 42, { stroke: C_ST.steel, sw: 2.4 }));
  // шланг
  out.push(P(`M ${w * 0.12} ${h - 24} q 6 28 ${w * 0.3} 20 q 16 -6 ${w * 0.3} -34`, { fill: 'none', stroke: C_ST.steel, sw: 3.4 }));
  out.push(P(`M ${w * 0.12} ${h - 24} q 6 28 ${w * 0.3} 20 q 16 -6 ${w * 0.3} -34`, { fill: 'none', stroke: '#c9d4dc', sw: 1.2 }));
  return out;
}

/** Собрать прототипную графику для новой позиции. Возвращает null, если генератора нет. */
export function buildPrototypeArt(raw, item) {
  const id = item.id || raw.id || '';
  const w = item.w, h = item.h;
  if (/^valve_|^zone_valve$|^regulator_|^set_radiator_control$|^valve_fill$|^valve_bypass_auto$/.test(id)) {
    // для крупных/вертикальных особые случаи
    if (id === 'valve_fill' || id === 'regulator_differential_pressure') return valveArt(id, w, h);
    return valveArt(id, w, h);
  }
  if (id.startsWith('pump_ups')) return pumpUnitArt(id, w, h);
  if (id.startsWith('pump_group') || id === 'solar_pump_group') return pumpGroupArt(id, w, h);
  if (id === 'circulation_bypass_jumper') return bypassArt(w, h);
  if (id.startsWith('radiator_') || id === 'convector_heating' || id === 'heated_towel_rail') return radiatorArt(id, w, h);
  if (id.startsWith('boiler_') || ['heat_pump_ground_water', 'district_heat_substation', 'solar_thermal_collector', 'stove_fireplace_heat_exchanger', 'dhw_plate_heat_exchanger'].includes(id)) return boilerArt(id, w, h);
  if (['dhw_storage_tank', 'dhw_tank_immersion_heater', 'dhw_tank_solar_coil', 'solar_expansion_tank', 'fuel_tank_diesel', 'fuel_tank_propane'].includes(id)) return tankArt(id, w, h);
  if (['hydraulic_separator', 'mixing_unit_underfloor', 'manifold_flow_meter', 'manifold_underfloor'].includes(id)) return manifoldArt(id, w, h);
  if (['dirt_separator', 'filter_fine', 'scale_inhibitor', 'water_softener', 'air_separator', 'chimney_condensate_trap', 'draft_stabilizer', 'fire_damper', 'fire_stop_coupling', 'fuel_filter', 'coolant_dosing_unit'].includes(id)) return canisterArt(id, w, h);
  if (['flow_meter', 'heat_meter', 'thermometer'].includes(id)) return instrumentArt(id, w, h);
  if (id.startsWith('chimney_')) return chimneyArt(id, w, h);
  if (['safety_group_boiler', 'solar_safety_group', 'anti_condensation_unit', 'safety_heat_dump_loop', 'assembly_drain', 'assembly_fill'].includes(id)) return groupArt(id, w, h);
  if (id === 'shower_set') return showerArt(w, h);
  if (id === 'pipe_compensator') {
    return [
      ...flange(0, 11, 10, 18, true), ...flange(w - 10, 11, 10, 18, true),
      R(10, 16, w - 20, 8, { rx: 2, fill: G.brass, stroke: C_ST.gold, sw: 0.7 }),
      L(12, 18.2, w - 12, 18.2, { stroke: C_ST.hi, sw: 0.7, opacity: 0.7 }),
      P(`M 14 12 q 8 -8 16 0 q 8 8 16 0`, { fill: 'none', stroke: G.tank, sw: 6 }),
      P(`M 14 12 q 8 -8 16 0 q 8 8 16 0`, { fill: 'none', stroke: '#ffffff', sw: 1, opacity: 0.7 }),
    ];
  }
  return null;
}
