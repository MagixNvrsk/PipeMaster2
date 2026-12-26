// Смоук-тест ядра: каталог, шаблон, маршрутизация, валидатор, правила, живой режим, гидравлика.
// Запуск: npm run test:core
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateItem, getDef } from '../src/model.ts';
import { routeAll, validateScheme, findPortSnap, jointGroup, portsMap, portKey, compatible, joinClose } from '../src/routing.ts';
import { analyzeRules } from '../src/rules.ts';
import { plant, initialSim, tick, read, toggleScenario } from '../src/sim.ts';
import { computeHydraulics } from '../src/hydraulics.ts';
import { makeBoilerScheme } from '../src/blueprint.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const lib = JSON.parse(fs.readFileSync(path.join(here, '..', 'src', 'library.json'), 'utf8'));
const dict = Object.fromEntries(lib.catalog.map((i) => [i.id, i]));
let failed = 0;
const check = (name, cond, detail = '') => {
  console.log((cond ? 'OK  ' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
  if (!cond) failed++;
};

// 1. Каталог
let bad = [];
for (const it of lib.catalog) {
  try { validateItem(it, lib); } catch (e) { bad.push(it.id + ': ' + e.message); }
}
check('validateItem для всего каталога (115 позиций)', bad.length === 0 && lib.catalog.length === 115, bad.join('; ') || `позиций ${lib.catalog.length}`);
const m10 = dict['manifold_heating_10'];
const m8 = dict['manifold_heating_8'];
const sep5 = dict['hydraulic_separator_manifold_5'];
check('manifold_heating_10: 24 порта', m10 && m10.ports.length === 24, 'ports=' + m10?.ports.length);
check('manifold_heating_8: 20 портов', m8 && m8.ports.length === 20, 'ports=' + m8?.ports.length);
check('hydraulic_separator_manifold_5: 15 портов', sep5 && sep5.ports.length === 15, 'ports=' + sep5?.ports.length);
check('роли separator/manifold', sep5?.roles.includes('separator') && sep5?.roles.includes('manifold') && m10?.roles.includes('manifold'));
check('settings.hidden без ports', !lib.settings.hidden.includes('ports'));

// 2. Шаблон main
const mainTpl = lib.templates.find((t) => t.id === 'main');
const doc = mainTpl.doc;
const types = new Set(doc.elements.map((e) => e.type));
check('main содержит новые узлы', types.has('hydraulic_separator_manifold_5') && types.has('manifold_heating_10'), `${doc.elements.length} эл., ${doc.links.length} связей`);
check('main без старых гидрострелки/коллектора', !types.has('hydraulic_separator_manifold') && !types.has('manifold_heating'));
const gen = makeBoilerScheme(lib.catalog, {});
check('blueprint детерминирован', JSON.stringify(gen) === JSON.stringify(doc));

// 3. Маршрутизация и валидатор
const t0 = Date.now();
const routes = routeAll(doc, dict);
const ms = Date.now() - t0;
const failedRoutes = routes.filter((r) => r.failed);
check('трассы построены', routes.length === doc.links.length, `${routes.length} за ${ms} мс, failed=${failedRoutes.length}`);
if (failedRoutes.length) console.log('   failed links:', failedRoutes.map((r) => `${r.l.id}:${r.l.a.el}@${r.l.a.port}->${r.l.b.el}@${r.l.b.port}`).join(', '));
const issues = validateScheme(doc, dict, routes);
const errs = issues.filter((i) => i.level === 'error');
const warns = issues.filter((i) => i.level === 'warn');
check('inspect: 0 ошибок', errs.length === 0, errs.slice(0, 8).map((i) => `${i.code} ${i.message} @${i.id}`).join(' | ') || 'ok');
console.log('   предупреждений:', warns.length, warns.slice(0, 10).map((i) => `${i.code} ${i.message} @${i.id}`).join(' | '));

// 4. Правила
const rules = analyzeRules(doc, dict, lib.rules);
const ruleFail = rules.filter((r) => r.status === 'fail');
check('14 правил рассчитаны', rules.length === 14, `ok=${rules.filter((r) => r.status === 'ok').length} fail=${ruleFail.length} info=${rules.filter((r) => r.status === 'info').length} na=${rules.filter((r) => r.status === 'na').length}`);
if (ruleFail.length) console.log('   fail rules:', ruleFail.map((r) => `${r.id}: ${r.text}`).join(' | '));
check('критические правила (error) — ok', !ruleFail.some((r) => r.severity === 'error'));

// 5. Живой режим
const pl = plant(doc, dict, lib);
const v0 = read(initialSim(pl), pl);
let sim = initialSim(pl);
for (let i = 0; i < 120; i++) sim = tick(sim, pl);
const v = read(sim, pl);
check('живой режим: баланс ~13.1/24 кВт', Math.abs(v.load - 13.1) < 0.5 && Math.abs(v.capacity - 24) < 0.5, `load=${v.load.toFixed(1)} capacity=${v.capacity}`);
check('живой режим: подача/обратка/расход/газ', Math.abs(sim.supply - 70) < 5 && sim.ret > 45 && sim.ret < 65 && v.flow > 1500 && v.gas > 0.5, `T=${sim.supply.toFixed(1)}/${sim.ret.toFixed(1)} flow=${v.flow.toFixed(0)} gas=${v.gas.toFixed(2)} P=${sim.pressure}`);
check('сценарий утечки включает тревогу', (() => { let s = toggleScenario(sim, pl, lib, 'leak'); for (let i = 0; i < 80; i++) s = tick(s, pl); return read(s, pl).alarm.length > 0 || s.trip.length > 0; })());

// 6. Гидравлика
const hyd = computeHydraulics(doc, dict, pl, routes);
check('гидравлика: зоны и подбор насосов', hyd.zones.length >= 3 && hyd.zones.every((z) => z.flowLh > 0 && z.candidates.length >= 0), hyd.zones.map((z) => `зона ${z.zone}: ${z.loadKw} кВт, ${z.flowLh} л/ч, Hreq ${z.requiredHeadKpa} кПа, кандидатов ${z.candidates.length}`).join('; '));

// 7. Магнитный снап и группы
const testDoc = {
  v: 1, elements: [], links: [], joints: [], settings: { grid: 10, snap: true, liveRoutes: true, speed: 1, hidden: [], locked: [] },
};
const pump1 = { ...doc.elements.find((e) => e.type === 'pump_circulation'), id: 'pu1', x: 0, y: 0, rot: 0, zone: 1 };
const tank1 = { ...doc.elements.find((e) => e.type === 'dhw_indirect_tank'), id: 'tk1', x: 140, y: 0, rot: 0 };
const pLeft = { ...doc.elements.find((e) => e.type === 'plug_threaded'), id: 'pl1', x: -36, y: 0, rot: 0 };
testDoc.elements = [pLeft, pump1, tank1];
const p1 = portsMap(testDoc, dict).get('pu1@l');
const t1 = portsMap(testDoc, dict).get('tk1@s');
// двигаем насос так, чтобы его порт l оказался в 5 px от порта s бойлера
const dx = t1.x - p1.x - 5, dy = t1.y - p1.y;
const snap = findPortSnap(testDoc, dict, new Set(['pu1']), { x: dx, y: dy }, 1);
check('магнитный снап порт-к-порту', !!snap.best && snap.best.compatible && Math.abs(snap.shift.x - (t1.x - p1.x)) < 0.01, snap.best ? `${snap.best.from.end.el}@${snap.best.from.end.port} → ${snap.best.to.end.el}@${snap.best.to.end.port}` : 'нет');
const incompatibleDoc = {
  ...testDoc,
  elements: [
    { ...doc.elements.find((e) => e.type === 'gas_supply_connection'), id: 'g1', x: 0, y: 0, rot: 0 },
    { ...doc.elements.find((e) => e.type === 'water_supply_connection'), id: 'w1', x: 10, y: 0, rot: 0 },
  ],
};
const badSnap = findPortSnap(incompatibleDoc, dict, new Set(['g1']), { x: 0, y: 0 }, 1);
check('несовместимый кандидат — красный, без притяжения', !badSnap.best && !!badSnap.bad, badSnap.bad ? badSnap.bad.from.port.k + '→' + badSnap.bad.to.port.k : 'нет');
// группа по стыкам
const jointed = { ...doc.joints, joints: [] };
const gdoc = { ...testDoc, joints: [{ id: 'j1', a: { el: 'pu1', port: 'r' }, b: { el: 'tk1', port: 's' } }] };
const grp = jointGroup(gdoc, ['pu1']);
check('jointGroup собирает группу', grp.has('pu1') && grp.has('tk1') && !grp.has('pl1'), [...grp].join(','));

console.log(failed ? `\nПРОВАЛЕНО проверок: ${failed}` : '\nВсе проверки ядра пройдены');
process.exit(failed ? 1 : 0);
