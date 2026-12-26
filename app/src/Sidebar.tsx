import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, Plus, Search, Copy, Trash2, Unlink, House, Waves, Star } from 'lucide-react';
import { useApp } from './state';
import { Preview } from './ui';
import { DISCLAIMER, fmt, fmtInt, getDef } from './model';
import { isOn } from './sim';
import { elementRect, groupMembers } from './routing';
import type { Item, Link, Part } from './types';

export function CatalogPanel() {
  const app = useApp();
  const { catalog, cfg, dict } = app;
  const [q, setQ] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [cardMenu, setCardMenu] = useState<{ x: number; y: number; item: Item } | null>(null);
  const favs = app.favorites;
  const visible = catalog.filter((i) => !i.hidden);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = onlyFav ? visible.filter((i) => favs.includes(i.id)) : visible;
    if (s) list = list.filter((i) => (i.name + ' ' + i.id + ' ' + i.note + ' ' + (i.params?.title || '')).toLowerCase().includes(s));
    return list;
  }, [q, visible, onlyFav, favs]);
  const groups = cfg.categories.map((c) => ({ cat: c, items: filtered.filter((i) => i.category === c.id) })).filter((g) => g.items.length);
  const toggle = (id: string) => setCollapsed((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <aside className="panel left">
      <div className="panel-head">
        <strong>Каталог</strong>
        <span className="cnt">{visible.length}</span>
        <button className="icon-btn" title="Редактор каталога" aria-label="Редактор каталога" onClick={() => app.openCatalog()}><Pencil size={16} /></button>
      </div>
      <div className="cat-tools">
        <label className="find">
          <Search size={14} />
          <input placeholder="Поиск по каталогу…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск по каталогу" />
        </label>
        <button className={'btn sm' + (onlyFav ? ' primary' : ' outline')} style={{ marginTop: 6, width: '100%' }} onClick={() => setOnlyFav(!onlyFav)} title="Показать только избранные позиции">
          ★ Избранное ({favs.length})
        </button>
      </div>
      <div className="cat-list">
        {groups.map(({ cat, items }) => {
          const open = !collapsed.has(cat.id);
          return (
            <div key={cat.id}>
              <button className="group-title" onClick={() => toggle(cat.id)}>
                {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                {cat.name} <span style={{ marginLeft: 'auto', opacity: 0.8 }}>{items.length}</span>
              </button>
              {open && items.map((item) => (
                <div
                  key={item.id}
                  className="catalog-item"
                  role="button"
                  tabIndex={0}
                  title="Клик — добавить в центр схемы; правый клик — редактировать позицию"
                  onClick={() => app.addElement(item.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') app.addElement(item.id); }}
                  onContextMenu={(e) => { e.preventDefault(); setCardMenu({ x: e.clientX, y: e.clientY, item: item }); }}
                >
                  <Preview item={item} width={38} height={43} mediaColor={app.mediaColor} />
                  <span className="meta">
                    <strong>{item.name}</strong>
                    <small>{item.cls} · {item.ports.length} порт. · Ду {item.params?.dn ?? '—'}</small>
                  </span>
                  <button
                    className="icon-btn"
                    title={favs.includes(item.id) ? 'Убрать из избранного' : 'В избранное'}
                    aria-label="В избранное"
                    onClick={(e) => { e.stopPropagation(); app.toggleFavorite(item.id); }}
                    style={{ color: favs.includes(item.id) ? 'var(--yellow, #e7c04a)' : undefined }}
                  >
                    <Star size={14} fill={favs.includes(item.id) ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    className="icon-btn"
                    title="Редактировать позицию"
                    aria-label={`Редактировать позицию ${item.name}`}
                    onClick={(e) => { e.stopPropagation(); app.openCatalog(item.id); }}
                  >
                    <Pencil size={13} />
                  </button>
                </div>
              ))}
            </div>
          );
        })}
        {!groups.length && <div className="muted" style={{ padding: 12 }}>Ничего не найдено</div>}
      </div>
      <div className="catalog-foot">
        <button className="btn primary" onClick={() => app.openCatalog('new')}><Plus size={15} /> Создать компонент</button>
        <button className="btn outline" onClick={() => setCollapsed(new Set(groups.map((g) => g.cat.id)))}>Свернуть группы</button>
      </div>
      {cardMenu && (
        <div className="popup" style={{ position: 'fixed', left: Math.min(cardMenu.x, window.innerWidth - 210), top: Math.min(cardMenu.y, window.innerHeight - 120), zIndex: 60 }} onMouseLeave={() => setCardMenu(null)}>
          <button onClick={() => { app.openCatalog(cardMenu.item.id); setCardMenu(null); }}><Pencil size={14} /> Редактировать позицию</button>
          <button onClick={() => { app.addElement(cardMenu.item.id); setCardMenu(null); }}><Plus size={14} /> Добавить на схему</button>
        </div>
      )}
    </aside>
  );
}

function portRows(app: ReturnType<typeof useApp>, el: Part, def: Item) {
  return def.ports.map((p) => (
    <div key={p.id} className="port-row" title={`${p.id} — ${app.mediaName(p.k)}${p.opt ? ' (необязательный)' : ''}`}>
      <i className="dot" style={{ background: app.mediaColor(p.k) }} />
      <span className="nm">{p.id} — {app.mediaName(p.k)}</span>
      <span className="muted small">{p.opt ? 'opt' : ''}</span>
    </div>
  ));
}

function ElementInspector() {
  const app = useApp();
  const { doc, dict, sel, live, pl, view, sim, house } = app;
  const el = doc.elements.find((e) => e.id === sel[0]);
  if (!el) return null;
  const def = getDef(el, dict);
  if (!def) return <div className="inspector-inner muted">Модель не найдена: {el.type}</div>;
  const lockedParts = doc.settings.locked.includes('parts');
  const patch = (p: Partial<Part>) => {
    if (lockedParts) { app.toast('Слой «Оборудование» заблокирован — снимите замок в статус-баре', 'warn'); return; }
    app.commit((d) => ({ ...d, elements: d.elements.map((e) => (e.id === el.id ? { ...e, ...p } : e)) }));
  };
  const group = groupMembers(doc, el.id);
  const jointsCount = doc.joints.filter((j) => j.a.el === el.id || j.b.el === el.id).length;
  const roles: string[] = def.roles || [];
  const pumpIdx = pl.pumps.findIndex((p) => p.id === el.id);
  const rooms = house.rooms;

  return (
    <div className="inspector-inner">
      {lockedParts && <div className="trip-box" style={{ marginBottom: 8 }}>Слой «Оборудование» заблокирован — снимите замок в статус-баре.</div>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
        <Preview item={def} width={56} height={60} mediaColor={app.mediaColor} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 620, fontSize: 13.5 }}>{el.label}</div>
          <div className="muted small">{def.name} · {def.cls} · {def.category}</div>
          {group.length > 1 && <div className="small" style={{ color: 'var(--accent)', marginTop: 3 }}>Группа: {group.length} элементов</div>}
        </div>
      </div>

      {live && (
        <>
          <div className="section-title">Состояние в схеме</div>
          {roles.includes('boiler') && (
            <>
              <div className="metric">Подача <strong>{fmt(sim.supply, 1)} °C</strong></div>
              <div className="metric">Обратка <strong>{fmt(sim.ret, 1)} °C</strong></div>
              <div className="metric">Модуляция <strong>{Math.round(view.modulation * 100)} %</strong></div>
              <div className="metric">Газ <strong>{fmt(view.gas, 2)} м³/ч</strong></div>
              <div className="metric">Горелка <strong>{view.firing ? 'работает' : 'выключена'}</strong></div>
            </>
          )}
          {roles.includes('pump') && pumpIdx >= 0 && (
            <>
              <div className="metric">Расход <strong>{fmtInt(view.flows[(pl.zones[el.id] || pumpIdx + 1) - 1] ?? 0)} л/ч</strong></div>
              <div className="metric">Фактор зоны <strong>{Math.round((view.factors[pumpIdx] ?? 0) * 100)} %</strong></div>
              <div className="metric">Напор <strong>{fmt(el.dP_kPa || def.params?.dP_kPa || 32, 0)} кПа</strong></div>
              <div className="metric">Зона <strong>{pl.zones[el.id] || el.zone || pumpIdx + 1}</strong></div>
            </>
          )}
          {roles.includes('radiator') && (
            <>
              <div className="metric">Мощность <strong>{fmt(el.load, 2)} кВт</strong></div>
              <div className="metric">Комната <strong>{rooms.find((r) => r.id === el.roomId)?.name || '—'} {el.roomId && sim.temps[el.roomId] != null ? fmt(sim.temps[el.roomId], 1) + ' °C' : ''}</strong></div>
              <div className="metric">Теплоноситель <strong>{fmt(sim.supply, 1)} / {fmt(sim.ret, 1)} °C</strong></div>
            </>
          )}
          {roles.includes('loop') && (
            <>
              <div className="metric">Температура пола <strong>{el.roomId && sim.temps[el.roomId] != null ? fmt(sim.temps[el.roomId], 1) + ' °C' : '—'}</strong></div>
              <div className="metric">Петля <strong>{el.loopLen} м · шаг {el.loopStep} мм</strong></div>
            </>
          )}
          {roles.includes('tank') && (
            <>
              <div className="metric">Температура ГВС <strong>{fmt(sim.dhw, 1)} °C</strong></div>
              <div className="metric">Объём <strong>{pl.volume} л</strong></div>
              <div className="metric">Разбор <strong>{view.draw ? 'идёт' : 'нет'}</strong></div>
            </>
          )}
          {roles.includes('valve') && (
            <>
              <div className="metric">Положение <strong>{isOn(sim, el) ? 'открыт' : 'закрыт'}</strong></div>
              <button className="btn sm" style={{ marginTop: 4 }} onClick={() => app.toggleEq(el)}>{isOn(sim, el) ? 'Закрыть кран' : 'Открыть кран'}</button>
            </>
          )}
          {(roles.includes('boiler') || roles.includes('pump')) && (
            <button className="btn sm" style={{ marginTop: 4 }} onClick={() => app.toggleEq(el)}>Переключить оборудование</button>
          )}
          <div className="muted small" style={{ marginTop: 6 }}>{DISCLAIMER}</div>
        </>
      )}

      <div className="section-title">Параметры</div>
      <label className="field"><span>Подпись</span><input value={el.label} disabled={live} onChange={(e) => patch({ label: e.target.value })} /></label>
      {!live && (
        <>
          <div className="row2">
            <label className="field"><span>Ду, мм</span><input type="number" value={el.dn} onChange={(e) => patch({ dn: Number(e.target.value) || 0 })} /></label>
            <label className="field"><span>Поворот, °</span><input type="number" step={15} value={el.rot} onChange={(e) => patch({ rot: ((Number(e.target.value) % 360) + 360) % 360 })} /></label>
          </div>
          <div className="row2">
            <label className="field"><span>Зона</span><input type="number" value={el.zone ?? 0} onChange={(e) => patch({ zone: Number(e.target.value) || 0 })} /></label>
            <label className="field"><span>Нагрузка, кВт</span><input type="number" step={0.05} value={el.load} onChange={(e) => patch({ load: Number(e.target.value) || 0 })} /></label>
          </div>
          {(roles.includes('radiator') || roles.includes('loop')) && (
            <label className="field">
              <span>Помещение</span>
              <select value={el.roomId} onChange={(e) => patch({ roomId: e.target.value })}>
                <option value="">— не выбрано —</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.area} м²)</option>)}
              </select>
            </label>
          )}
          {roles.includes('loop') && (
            <div className="row3">
              <label className="field"><span>Длина, м</span><input type="number" value={el.loopLen} onChange={(e) => patch({ loopLen: Number(e.target.value) || 0 })} /></label>
              <label className="field"><span>Шаг, мм</span><input type="number" value={el.loopStep} onChange={(e) => patch({ loopStep: Number(e.target.value) || 0 })} /></label>
              <label className="field"><span>Поток, л/ч</span><input type="number" value={el.flux} onChange={(e) => patch({ flux: Number(e.target.value) || 0 })} /></label>
            </div>
          )}
          {roles.includes('pump') && (
            <div className="row2">
              <label className="field"><span>Поток, л/ч</span><input type="number" value={el.flux} onChange={(e) => patch({ flux: Number(e.target.value) || 0 })} /></label>
              <label className="field"><span>Напор, кПа</span><input type="number" value={el.dP_kPa} onChange={(e) => patch({ dP_kPa: Number(e.target.value) || 0 })} /></label>
            </div>
          )}
          {roles.includes('valve') && (
            <div style={{ marginBottom: 9 }}>
              <button className={'btn sm' + (el.closed ? ' primary' : '')} style={{ width: '100%' }} onClick={() => patch({ closed: !el.closed })}>{el.closed ? 'Открыть кран' : 'Закрыть кран'}</button>
              <div className="muted small" style={{ marginTop: 3 }}>Сейчас: {el.closed ? 'закрыт' : 'открыт'}. В живом режиме кран переключается кнопкой в инспекторе или кликом по крану на схеме.</div>
            </div>
          )}
        </>
      )}

      <div className="section-title">Порты ({def.ports.length})</div>
      {portRows(app, el, def)}

      {!live && (
        <>
          <div className="section-title">Действия</div>
          <div style={{ display: 'grid', gap: 6 }}>
            <button className="btn" onClick={() => app.openCatalog(el.type)}><Pencil size={14} /> Редактировать позицию</button>
            <div className="row2">
              <button className="btn sm" onClick={() => { app.setSel([el.id]); app.duplicateSelection(); }} title="Ctrl+D"><Copy size={13} /> Дублировать</button>
              <button className="btn sm" disabled={!jointsCount} onClick={() => app.detachElement(el.id)} title="Разорвать стыки элемента"><Unlink size={13} /> Отвязать</button>
            </div>
            <button className="btn sm danger" onClick={() => { app.setSel([el.id]); app.deleteSelection(); }}><Trash2 size={13} /> Удалить</button>
          </div>
        </>
      )}
    </div>
  );
}

function LinkInspector() {
  const app = useApp();
  const link = app.doc.links.find((l) => l.id === app.linkSel);
  if (!link) return null;
  const route = app.routes.find((r) => r.l.id === link.id);
  const lockedLink = app.doc.settings.locked.includes('pipes');
  const patch = (p: Partial<Link>) => {
    if (lockedLink) { app.toast('Слой «Трубы» заблокирован — снимите замок в статус-баре', 'warn'); return; }
    app.commit((d) => ({ ...d, links: d.links.map((l) => (l.id === link.id ? { ...l, ...p } : l)) }));
  };
  const a = app.doc.elements.find((e) => e.id === link.a.el);
  const b = app.doc.elements.find((e) => e.id === link.b.el);
  const len = route ? route.length : 0;
  return (
    <div className="inspector-inner">
      {lockedLink && <div className="trip-box" style={{ marginBottom: 8 }}>Слой «Трубы» заблокирован — снимите замок в статус-баре.</div>}
      <div className="section-title">Труба</div>
      <div className="card" style={{ marginBottom: 10 }}>
        <div style={{ fontWeight: 600 }}>{a?.label || link.a.el} → {b?.label || link.b.el}</div>
        <div className="muted small" style={{ marginTop: 3 }}>{link.a.port} → {link.b.port} · {app.mediaName(route?.k || link.k || 'any')}</div>
      </div>
      {app.live ? (
        <>
          <div className="metric">Длина <strong>{fmt(len, 1)} м</strong></div>
          <div className="metric">Среда <strong>{app.mediaName(route?.k || link.k || 'any')}</strong></div>
          <div className="metric">Зона <strong>{route?.zone || link.zone || 0}</strong></div>
        </>
      ) : (
        <>
          <label className="field">
            <span>Материал</span>
            <select value={link.material} onChange={(e) => patch({ material: e.target.value })}>
              {app.cfg.materials.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <div className="row2">
            <label className="field"><span>Ду, мм</span><input type="number" value={link.dn} onChange={(e) => patch({ dn: Number(e.target.value) || 10 })} /></label>
            <label className="field">
              <span>Направление</span>
              <select value={link.dir ?? 1} onChange={(e) => patch({ dir: Number(e.target.value) })}>
                <option value={1}>a → b</option>
                <option value={-1}>b → a</option>
              </select>
            </label>
          </div>
          <label className="field"><span>Зона</span><input type="number" value={link.zone ?? 0} onChange={(e) => patch({ zone: Number(e.target.value) || 0 })} /></label>
          <label className="field"><span>Длина для гидравлики, м (0 — по трассе)</span><input type="number" min={0} step={0.5} value={link.lengthM ?? 0} onChange={(e) => patch({ lengthM: Number(e.target.value) || 0 })} /></label>
          <div className="metric">Длина (расчётная) <strong>{fmt(link.lengthM && link.lengthM > 0 ? link.lengthM : len, 1)} м</strong>{link.lengthM && link.lengthM > 0 ? <small> трасса {fmt(len, 1)} м</small> : null}</div>
          <div className="metric">Среда <strong>{app.mediaName(route?.k || link.k || 'any')}</strong></div>
          {route?.failed && <div className="trip-box" style={{ marginTop: 8 }}>Не удалось обойти корпус — проверьте маршрут</div>}
          <button className="btn sm danger" style={{ marginTop: 10 }} onClick={app.deleteSelection}><Trash2 size={13} /> Удалить трубу</button>
        </>
      )}
    </div>
  );
}

function Summary() {
  const app = useApp();
  const { view, pl, sim, live, house, counts, rulesCounts, cfg } = app;
  const loadPct = Math.min(100, Math.round((view.load / Math.max(1, view.capacity)) * 100));
  return (
    <div className="inspector-inner">
      {live && view.alarm && (
        <div className="trip-box">
          {view.alarm}
          {sim.trip && <button onClick={app.resetSim}>Сбросить</button>}
        </div>
      )}
      <div className="section-title">Тепловой баланс</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <strong style={{ fontSize: 22, fontWeight: 700 }}>{fmt(view.load, 1)}</strong>
        <span className="muted">/ {fmt(view.capacity, 0)} кВт · {loadPct}%</span>
      </div>
      <div className="bar"><i style={{ width: loadPct + '%' }} /></div>
      <div className="metric">Подача <strong>{fmt(sim.supply, 1)} °C</strong></div>
      <div className="metric">Обратка <strong>{fmt(sim.ret, 1)} °C</strong></div>
      <div className="metric">Расход <strong>{fmtInt(view.flow)} л/ч</strong></div>
      <div className="metric">Давление <strong>{fmt(sim.pressure, 2)} бар</strong></div>
      <div className="metric">Газ <strong>{fmt(view.gas, 2)} м³/ч</strong></div>
      <div className="metric">Стоимость <strong>{fmt(view.price, 2)} ₽/ч</strong></div>
      <div className="metric">ГВС <strong>{fmt(sim.dhw, 1)} °C</strong></div>
      <div className="muted small" style={{ marginTop: 6 }}>{DISCLAIMER}</div>

      <div className="section-title">Помещения (профиль дома)</div>
      <div className="rooms">
        {pl.rooms.map((r: any) => {
          const t = sim.temps[r.id];
          const off = live && t != null && Math.abs(t - r.target) > 1.5;
          return (
            <div key={r.id} className="room">
              <i className={off ? 'off' : ''} />
              {r.name}
              <small>{r.area} м² · {fmt(r.load, 1)} кВт</small>
              <strong>{live && t != null ? fmt(t, 1) + ' °C' : fmt(r.target, 0) + ' °C'}</strong>
            </div>
          );
        })}
      </div>
      <button className="btn sm" style={{ marginTop: 8 }} onClick={() => app.setModal('house')}><House size={13} /> Профиль дома</button>

      <div className="section-title">Проверка</div>
      <div className="metric">Ошибки валидатора <strong style={{ color: counts.errors ? 'var(--red, #ef6b5f)' : undefined }}>{counts.errors}</strong></div>
      <div className="metric">Предупреждения <strong style={{ color: counts.warns ? 'var(--yellow, #e7c04a)' : undefined }}>{counts.warns}</strong></div>
      <div className="metric">Правила: ok / fail <strong>{rulesCounts.ok} / {rulesCounts.fail}</strong></div>
      <div className="row2" style={{ marginTop: 8 }}>
        <button className="btn sm" onClick={() => app.setModal('check')}>Проверка</button>
        <button className="btn sm" onClick={() => app.setModal('hydraulics')}><Waves size={13} /> Гидравлика</button>
      </div>
      <div className="muted small" style={{ marginTop: 10 }}>Элементов: {app.doc.elements.length} · Труб: {app.doc.links.length} · Стыков: {app.doc.joints.length} · Каталог: {app.catalog.filter((i) => !i.hidden).length} из {cfg.categories.length} категорий</div>
    </div>
  );
}

function MultiInspector() {
  const app = useApp();
  return (
    <div className="inspector-inner">
      <div className="section-title">Выбрано: {app.sel.length}</div>
      <div className="muted small" style={{ marginBottom: 10 }}>Выделение можно перетаскивать; элементы, связанные стыками, двигаются группой.</div>
      <div style={{ display: 'grid', gap: 6 }}>
        <button className="btn sm" onClick={app.duplicateSelection}><Copy size={13} /> Дублировать</button>
        <button className="btn sm" onClick={() => app.rotateSelection(90)}>Повернуть на 90°</button>
        <button className="btn sm danger" onClick={app.deleteSelection}><Trash2 size={13} /> Удалить</button>
        <button className="btn sm outline" onClick={() => app.setSel([])}>Снять выделение</button>
      </div>
    </div>
  );
}

export function InspectorPanel() {
  const app = useApp();
  return (
    <aside className="panel right">
      <div className="panel-head">
        <strong>{app.live ? 'Живой режим' : app.sel.length > 1 ? 'Выделение' : app.linkSel ? 'Труба' : app.sel.length === 1 ? 'Инспектор' : 'Сводка'}</strong>
        <span className="cnt">{app.live ? 'live' : app.linkSel ? 'труба' : app.sel.length ? app.sel.length + ' эл.' : ''}</span>
        <button className="icon-btn only-m" title="Закрыть инспектор" aria-label="Закрыть инспектор" onClick={() => document.querySelector('.panel.right')?.classList.remove('open')}>✕</button>
      </div>
      {app.linkSel ? <LinkInspector /> : app.sel.length === 1 ? <ElementInspector /> : app.sel.length > 1 ? <MultiInspector /> : <Summary />}
    </aside>
  );
}
