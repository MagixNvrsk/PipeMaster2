import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Check, Play, AlertTriangle } from 'lucide-react';
import { useApp } from './state';
import { Modal } from './ui';
import { makeBoilerScheme, radiatorsFromRooms, loopsFromRooms, schemeSummary } from './blueprint.js';
import { routeAll, validateScheme } from './routing';
import { analyzeRules } from './rules';
import { fmt } from './model';
import type { Room, Schema } from './types';

const STEPS = ['Дом и нагрузки', 'Источник и ГВС', 'Потребители', 'Гидравлика и обвязка', 'Безопасность', 'Сводка'];

export function Wizard() {
  const app = useApp();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(app.project.name === 'Моя котельная' ? 'Моя котельная' : app.project.name + ' (мастер)');
  const [rooms, setRooms] = useState<Room[]>(() => app.house.rooms.map((r) => ({ ...r })));
  const [model, setModel] = useState(() => ({ ...app.house.model }));
  const [boilerId, setBoilerId] = useState('boiler_condensing_gas_wall_single');
  const [dhw, setDhw] = useState<'tank' | 'combi' | 'none'>('tank');
  const [scheme, setScheme] = useState<'separator5' | 'direct'>('separator5');
  const [rads1, setRads1] = useState(6);
  const [rads2, setRads2] = useState(5);
  const [loopsN, setLoopsN] = useState(5);
  const [safety, setSafety] = useState({ expansion: true, safetyValve: true, airVent: true, manualVents: true, filters: true, gauge: true, makeUp: true, drain: true, plugs: true });

  const boilers = useMemo(() => app.catalog.filter((i) => i.category === 'heat_sources' && !i.hidden), [app.catalog]);
  const totalLoad = Math.round(rooms.reduce((s, r) => s + (Number(r.load) || 0), 0) * 100) / 100;
  const totalArea = rooms.reduce((s, r) => s + (Number(r.area) || 0), 0);
  const roomValid = rooms.length > 0 && rooms.every((r) => r.name.trim() && r.id.trim() && r.area > 0 && r.load > 0 && r.target > 0);
  const uniqueIds = new Set(rooms.map((r) => r.id.trim())).size === rooms.length;
  const powerOk = model.power >= totalLoad - 0.001 && model.power > 0;

  const setRoom = (i: number, patch: Partial<Room>) => setRooms((list) => list.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRoom = () => setRooms((list) => [...list, { id: 'room_' + Math.random().toString(36).slice(2, 6), name: 'Новое помещение', zone: 1, area: 12, target: 21, load: 0.8 }]);
  const removeRoom = (i: number) => setRooms((list) => list.filter((_, idx) => idx !== i));

  const opts = useMemo(() => {
    const allRads = radiatorsFromRooms(rooms);
    const z1 = allRads.filter((r) => r.zone === 1).slice(0, Math.max(0, Math.min(10, rads1)));
    const z2 = allRads.filter((r) => r.zone === 2).slice(0, Math.max(0, Math.min(10, rads2)));
    const loops = loopsFromRooms(rooms).slice(0, Math.max(0, Math.min(5, loopsN)));
    const b = boilers.find((x) => x.id === boilerId) || boilers[0];
    return {
      rooms, radiators: [...z1, ...z2], loops, boiler: boilerId, boilerPower: Number(model.power) || 24,
      boilerLabel: `${b?.params?.brand || b?.name || 'Котёл'} · ${model.power} кВт`, dhw, scheme, safety,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, rads1, rads2, loopsN, boilerId, model.power, dhw, scheme, safety, boilers]);

  const built = useMemo(() => { try { return makeBoilerScheme(app.catalog, opts) as unknown as Schema; } catch { return null; } }, [app.catalog, opts]);
  const sum = useMemo(() => (built ? schemeSummary(built, app.dict) : null), [built, app.dict]);
  const check = useMemo(() => {
    if (!built) return { errors: 0, warns: 0, rulesOk: 0, rulesFail: 0, fails: [] as string[] };
    const routes = routeAll(built, app.dict);
    const issues = validateScheme(built, app.dict, routes);
    const rules = analyzeRules(built, app.dict, app.cfg.rules || []);
    return {
      errors: issues.filter((i) => i.level === 'error').length,
      warns: issues.filter((i) => i.level === 'warn').length,
      rulesOk: rules.filter((r) => r.status === 'ok').length,
      rulesFail: rules.filter((r) => r.status === 'fail').length,
      fails: rules.filter((r) => r.status === 'fail').map((r) => `${r.id} ${r.name}: ${r.text}`),
    };
  }, [built, app.dict, app.cfg.rules]);

  const close = () => {
    if (window.confirm('Закрыть мастер? Текущий проект не изменится.')) app.setModal(null);
  };
  const next = () => {
    if (step === 1) {
      if (!roomValid) { app.toast('Проверьте помещения: название, ID, площадь, уставка и нагрузка должны быть > 0', 'error'); return; }
      if (!uniqueIds) { app.toast('ID помещений должны быть уникальными', 'error'); return; }
    }
    if (step === 2) {
      if (!powerOk) { app.toast(`Мощность котла (${model.power} кВт) должна быть не меньше нагрузки дома (${fmt(totalLoad, 2)} кВт)`, 'error'); return; }
    }
    setStep((s) => Math.min(6, s + 1));
  };
  const finish = (live: boolean) => {
    if (!built) { app.toast('Не удалось собрать схему', 'error'); return; }
    if (!name.trim()) { app.toast('Введите название проекта', 'error'); return; }
    app.newProject(name.trim(), built, live);
    app.setHouseProfile({ rooms, model: { ...model, load: totalLoad } }, true);
    app.setModal(null);
  };

  const footer = (
    <>
      <button className="btn sm" onClick={close}>Отмена</button>
      <span className="muted small" style={{ marginRight: 'auto', marginLeft: 6 }}>Шаг {step} из 6 · {STEPS[step - 1]}</span>
      <button className="btn sm" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>Назад</button>
      {step < 6 ? (
        <button className="btn primary sm" onClick={next}>Далее</button>
      ) : (
        <>
          <button className="btn sm" onClick={() => finish(false)}><Check size={14} /> Собрать схему</button>
          <button className="btn primary sm" onClick={() => finish(true)}><Play size={14} /> Собрать и включить живой режим</button>
        </>
      )}
    </>
  );

  return (
    <Modal title="Мастер построения схемы" wide onClose={close} footer={footer}>
      <div className="steps">
        {STEPS.map((s, i) => <span key={s} className={'step-dot' + (step === i + 1 ? ' active' : step > i + 1 ? ' done' : '')}>{i + 1}. {s}</span>)}
      </div>

      {step === 1 && (
        <>
          <div className="muted small" style={{ marginBottom: 8 }}>Комнаты профиля дома: название, зона (1 — радиаторы, 2 — гараж/бассейн, 3 — тёплый пол), площадь, уставка и нагрузка. Нагрузка дома: <b>{fmt(totalLoad, 2)} кВт</b> · площадь: {totalArea.toFixed(0)} м².</div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Название</th><th>ID</th><th>Зона</th><th>Площадь, м²</th><th>Уставка, °C</th><th>Нагрузка, кВт</th><th /></tr></thead>
              <tbody>
                {rooms.map((r, i) => (
                  <tr key={i}>
                    <td><input value={r.name} onChange={(e) => setRoom(i, { name: e.target.value })} style={{ width: '100%', minWidth: 110, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
                    <td><input value={r.id} onChange={(e) => setRoom(i, { id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })} style={{ width: 82, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} className="mono" /></td>
                    <td><input type="number" min={1} max={4} value={r.zone} onChange={(e) => setRoom(i, { zone: Number(e.target.value) || 1 })} style={{ width: 46, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
                    <td><input type="number" value={r.area} onChange={(e) => setRoom(i, { area: Number(e.target.value) || 0 })} style={{ width: 60, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
                    <td><input type="number" value={r.target} onChange={(e) => setRoom(i, { target: Number(e.target.value) || 0 })} style={{ width: 54, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
                    <td><input type="number" step={0.05} value={r.load} onChange={(e) => setRoom(i, { load: Number(e.target.value) || 0 })} style={{ width: 60, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
                    <td><button className="icon-btn" title="Удалить помещение" onClick={() => removeRoom(i)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={addRoom}><Plus size={13} /> Добавить помещение</button>
        </>
      )}

      {step === 2 && (
        <div className="grid2">
          <label className="field">
            <span>Тип котла / источника тепла</span>
            <select value={boilerId} onChange={(e) => setBoilerId(e.target.value)}>
              {boilers.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.params?.brand || ''} {b.params?.power ? b.params.power + ' кВт' : ''}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Мощность котла, кВт</span>
            <input type="number" step={1} min={1} value={model.power} onChange={(e) => setModel({ ...model, power: Number(e.target.value) || 0 })} />
          </label>
          <label className="field">
            <span>Горячее водоснабжение</span>
            <select value={dhw} onChange={(e) => setDhw(e.target.value as any)}>
              <option value="tank">Бойлер косвенного нагрева (КН) + узел подпитки</option>
              <option value="combi">Двухконтурный котёл (без бойлера)</option>
              <option value="none">Без ГВС</option>
            </select>
          </label>
          <div />
          {!powerOk && <div className="trip-box" style={{ gridColumn: '1 / -1' }}><AlertTriangle size={15} /> Мощность котла {model.power} кВт меньше нагрузки дома {fmt(totalLoad, 2)} кВт — увеличьте мощность или уменьшите нагрузку.</div>}
          {dhw === 'combi' && boilerId.includes('_single') && <div className="trip-box" style={{ gridColumn: '1 / -1' }}><AlertTriangle size={15} /> Для двухконтурного ГВС выберите двухконтурный котёл (…_double) или верните бойлер КН.</div>}
          <div className="muted small" style={{ gridColumn: '1 / -1' }}>Нагрузка дома по шагу 1: <b>{fmt(totalLoad, 2)} кВт</b>. Для газовых котлов автоматически добавляется ввод газа.</div>
        </div>
      )}

      {step === 3 && (
        <>
          <div className="grid3">
            <label className="field"><span>Радиаторы, зона 1 (0–10)</span><input type="number" min={0} max={10} value={rads1} onChange={(e) => setRads1(Number(e.target.value) || 0)} /></label>
            <label className="field"><span>Радиаторы, зона 2 гараж/бассейн (0–10)</span><input type="number" min={0} max={10} value={rads2} onChange={(e) => setRads2(Number(e.target.value) || 0)} /></label>
            <label className="field"><span>Петли тёплого пола (0–5)</span><input type="number" min={0} max={5} value={loopsN} onChange={(e) => setLoopsN(Number(e.target.value) || 0)} /></label>
          </div>
          <div className="card muted small">
            Радиаторы подбираются по комнатам зон 1 и 2 (нагрузка комнаты делится на приборы ≤ 1,35 кВт): зона 1 — {rads1} шт., зона 2 — {rads2} шт.; петли ТП — по комнатам зоны 3: {loopsN} шт.
            Радиаторы подключаются к коллектору на 10 выходов (зона 1) и магистралью с тройниками (зона 2); петли — к смесительному узлу.
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <label className="field" style={{ maxWidth: 420 }}>
            <span>Схема включения</span>
            <select value={scheme} onChange={(e) => setScheme(e.target.value as any)}>
              <option value="separator5">С гидрострелкой-коллектором на 5 выходов (2↑ / 2↓ / 1→)</option>
              <option value="direct">Непосредственная (без гидрострелки, общие гребёнки)</option>
            </select>
          </label>
          <div className="card muted small" style={{ lineHeight: 1.55 }}>
            {scheme === 'separator5'
              ? 'Котёл → гидрострелка-коллектор: o1↑ — коллектор отопления на 10 выходов (радиаторы), o2↑ — смесительный узел тёплого пола (5 петель), o3↓ — радиаторы гаража/бассейна, o4↓ — резерв (заглушки), o5→ — бойлер ГВС.'
              : 'Котёл → общие подающая и обратная гребёнки (тройники): от них питаются насосы зон радиаторов, тёплого пола, гаража/бассейна и бойлер ГВС.'}
            {' '}Насосы: по одному на зону (радиаторы, тёплый пол, гараж/бассейн), Ду 25, с обратным клапаном и кранами.
          </div>
        </>
      )}

      {step === 5 && (
        <div className="grid2">
          {([
            ['expansion', 'Расширительный бак отопления (мембранный)'],
            ['safetyValve', 'Предохранительный клапан / группа безопасности'],
            ['airVent', 'Автоматические воздухоотводчики'],
            ['manualVents', 'Краны Маевского на радиаторах'],
            ['filters', 'Фильтр-грязевик'],
            ['gauge', 'Манометры (котёл и узел подпитки)'],
            ['makeUp', 'Узел подпитки: кран → редуктор → фильтр → манометр → обратный клапан'],
            ['drain', 'Сливные краны (гидроузел, коллектор)'],
            ['plugs', 'Резервные выходы и магистрали — заглушки'],
          ] as const).map(([k, label]) => (
            <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 6, background: 'var(--card)', cursor: 'pointer' }}>
              <input type="checkbox" checked={(safety as any)[k]} onChange={(e) => setSafety({ ...safety, [k]: e.target.checked })} style={{ width: 'auto', minHeight: 0 }} />
              <span style={{ fontSize: 12 }}>{label}</span>
            </label>
          ))}
        </div>
      )}

      {step === 6 && (
        <>
          <label className="field" style={{ maxWidth: 420 }}><span>Название нового проекта</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
          {sum && (
            <>
              <div className="grid3" style={{ marginBottom: 10 }}>
                <div className="card"><div className="muted small">Элементов</div><strong style={{ fontSize: 18 }}>{sum.elements}</strong></div>
                <div className="card"><div className="muted small">Связей</div><strong style={{ fontSize: 18 }}>{sum.links}</strong></div>
                <div className="card"><div className="muted small">Типов позиций</div><strong style={{ fontSize: 18 }}>{sum.types}</strong></div>
              </div>
              <div className="grid3" style={{ marginBottom: 10 }}>
                <div className="card"><div className="muted small">Валидатор</div><strong style={{ fontSize: 16, color: check.errors ? 'var(--red, #ef6b5f)' : 'var(--accent)' }}>{check.errors} ошибок · {check.warns} предупр.</strong></div>
                <div className="card"><div className="muted small">Правила</div><strong style={{ fontSize: 16, color: check.rulesFail ? 'var(--yellow, #e7c04a)' : 'var(--accent)' }}>ok {check.rulesOk} · fail {check.rulesFail}</strong></div>
                <div className="card"><div className="muted small">Нагрузка / мощность</div><strong style={{ fontSize: 16 }}>{fmt(totalLoad, 2)} / {fmt(model.power, 0)} кВт</strong></div>
              </div>
              {check.fails.length > 0 && <div className="trip-box" style={{ display: 'block' }}><b>Не пройдены правила:</b><br />{check.fails.map((f) => <div key={f}>{f}</div>)}</div>}
              <div className="grid2">
                <div className="card">
                  <div className="section-title">Состав схемы</div>
                  <table className="table"><tbody>{Object.entries(sum.counts).map(([n, c]) => <tr key={n}><td>{n}</td><td style={{ textAlign: 'right' }}><b>{String(c)}</b></td></tr>)}</tbody></table>
                </div>
                <div className="card muted small">
                  После сборки схема откроется во вкладке «Схема» с вписанной камерой. Кнопка «Собрать и включить живой режим» запустит симуляцию. Проект создаётся отдельно — текущий проект не изменится.
                </div>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
