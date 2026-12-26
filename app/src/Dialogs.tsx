import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Copy, Upload, Download, Printer, Play, House, Waves, ShieldCheck, Check, AlertTriangle, Info, Pencil, BookOpen } from 'lucide-react';
import { useApp } from './state';
import { Modal, Preview } from './ui';
import { DISCLAIMER, download, fmt, fmtInt, openJson } from './model';
import type { Issue, Room } from './types';

function csvEscape(v: any): string {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
function exportCsv(name: string, rows: any[][]) {
  const csv = '\uFEFF' + rows.map((r) => r.map(csvEscape).join(';')).join('\r\n');
  download(name, csv, 'text/csv');
}
function printHtml(title: string, html: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#1d2730}h1{font-size:20px}h2{font-size:14px;margin-top:20px}table{border-collapse:collapse;width:100%;font-size:12px;margin-top:8px}th,td{border:1px solid #ccd4da;padding:5px 7px;text-align:left;vertical-align:top}th{background:#eef2f5}@media print{body{padding:0}}</style></head><body>${html}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

// ---------------- Старт: проекты и шаблоны ----------------
export function StartDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  const currentId = app.work.active;
  return (
    <Modal title="Проекты и шаблоны" onClose={close} wide>
      <div className="section-title">Шаблоны</div>
      <div className="grid2" style={{ marginBottom: 14 }}>
        {app.templates.map((t) => (
          <div key={t.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>{t.name}</strong>
              {(t as any).mode === 'custom' && <span className="pill info">пользовательский</span>}
              <span className="spacer" />
              {app.customTemplates.some((c) => c.id === t.id) && (
                <button className="icon-btn" title="Удалить пользовательский шаблон" onClick={() => app.removeTemplate(t.id)}><Trash2 size={14} /></button>
              )}
            </div>
            <div className="muted small">{t.description || ''} · {t.doc?.elements?.length || 0} эл. · {t.doc?.links?.length || 0} связей</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn primary sm" onClick={() => { app.createFromTemplate(t); close(); }}><Plus size={13} /> Создать проект</button>
              {t.id === 'main' && <button className="btn sm" onClick={() => { app.createFromTemplate(t, true); close(); }}><Play size={13} /> С живым режимом</button>}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button className="btn" onClick={() => { app.setModal('wizard'); }}><ShieldCheck size={15} /> Пройти мастер (6 шагов)</button>
        <button className="btn" onClick={() => openJson((data, name) => app.importProject(data, name), (m) => app.toast(m, 'error'))}><Upload size={15} /> Импорт проекта JSON</button>
        <button className="btn" onClick={() => openJson((data) => app.importTemplate(data), (m) => app.toast(m, 'error'))}><Upload size={15} /> Импорт шаблона JSON</button>
      </div>

      <div className="section-title">Мои проекты ({app.work.projects.length})</div>
      <div style={{ display: 'grid', gap: 6 }}>
        {app.work.projects.map((p) => (
          <div key={p.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ fontSize: 12.5 }}>{p.name}</strong>{p.id === currentId && <span className="pill ok" style={{ marginLeft: 6 }}>открыт</span>}
              <div className="muted small">{p.doc.elements.length} эл. · {p.doc.links.length} труб · {p.live ? 'живой режим' : 'редактирование'}</div>
            </div>
            {p.id !== currentId && <button className="btn sm primary" onClick={() => app.activateProject(p.id)}>Открыть</button>}
            <button className="icon-btn" title="Переименовать" onClick={() => { const n = window.prompt('Название проекта', p.name); if (n) app.renameProject(p.id, n); }}><Pencil size={14} /></button>
            <button className="icon-btn" title="Дублировать проект" onClick={() => app.duplicateProject(p.id)}><Copy size={14} /></button>
            <button className="icon-btn" title="Удалить проект" onClick={() => { if (window.confirm(`Удалить проект «${p.name}»?`)) app.deleteProject(p.id); }}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---------------- Настройки ----------------
export function SettingsDialog() {
  const app = useApp();
  const s = app.doc.settings;
  const close = () => app.setModal(null);
  return (
    <Modal title="Настройки" onClose={close}>
      <div className="grid2">
        <label className="field">
          <span>Тема</span>
          <select value={app.theme} onChange={app.toggleTheme}>
            <option value="dark">тёмная</option>
            <option value="light">светлая</option>
          </select>
        </label>
        <label className="field">
          <span>Скорость симуляции</span>
          <select value={s.speed} onChange={(e) => app.setSpeed(Number(e.target.value))}>
            {app.cfg.speeds.map((v) => <option key={v} value={v}>×{v}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Шаг сетки, px (2–100)</span>
          <input type="number" min={2} max={100} value={s.grid} onChange={(e) => { const v = Math.max(2, Math.min(100, Number(e.target.value) || 10)); app.setSetting('grid', v); }} />
        </label>
        <label className="field"><span>Привязка к сетке</span><select value={s.snap ? '1' : '0'} onChange={(e) => app.setSetting('snap', e.target.value === '1')}><option value="1">включена</option><option value="0">выключена</option></select></label>
        <label className="field"><span>Пересчёт трасс при перемещении</span><select value={s.liveRoutes ? '1' : '0'} onChange={(e) => app.setSetting('liveRoutes', e.target.value === '1')}><option value="1">включён</option><option value="0">выключен</option></select></label>
      </div>
      <div className="muted small" style={{ marginTop: 8 }}>Сохранение — local-first: данные хранятся в браузере (localStorage, ключи pm2_*), сервер не обязателен.</div>
      <div className="section-title">Прочее</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => { app.setModal('house'); }}><House size={14} /> Профиль дома</button>
        <button className="btn sm" onClick={() => { app.setModal('check'); }}><ShieldCheck size={14} /> Панель «Проверка»</button>
        <button className="btn sm" onClick={() => { app.setModal('hydraulics'); }}><Waves size={14} /> Гидравлика</button>
        <button className="btn sm" onClick={() => { app.setModal('tour'); }}><BookOpen size={14} /> Быстрый тур</button>
      </div>
    </Modal>
  );
}

// ---------------- Справка и тур ----------------
export function HelpDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  const keys: [string, string][] = [
    ['L', 'Живой режим вкл/выкл'],
    ['Пробел', 'Пауза / пуск симуляции (в живом режиме)'],
    ['1 / 2 / 5', 'Скорость симуляции ×1 / ×5 / ×20'],
    ['F', 'Вписать схему'],
    ['V', 'Панель «Проверка»'],
    ['Alt', 'Отключить магнитный снап при перетаскивании'],
    ['Esc', 'Отменить перетаскивание / создание трубы'],
    ['Delete', 'Удалить выделенное'],
    ['Ctrl+Z / Ctrl+Y', 'Отменить / повторить'],
    ['Ctrl+C / Ctrl+V / Ctrl+D', 'Копировать / вставить / дублировать'],
    ['Ctrl+A', 'Выбрать всё'],
    ['Колесо мыши', 'Зум к курсору; Space+drag — панорама'],
    ['ПКМ', 'Контекстное меню элемента / схемы'],
  ];
  return (
    <Modal title="Справка и горячие клавиши" onClose={close}>
      <div className="muted small" style={{ marginBottom: 10 }}>PipeMaster 2 — офлайн-конструктор котельной: редактор схемы с портами, стыками и автотрассировкой, каталог оборудования, редактор каталога, мастер из 6 шагов, полный валидатор с правилами, гидравлика, профиль дома и учебный живой режим.</div>
      <div className="grid2">
        <div>
          <div className="section-title">Горячие клавиши</div>
          <table className="table">
            <tbody>
              {keys.map(([k, v]) => <tr key={k}><td style={{ width: 130 }}><span className="pill">{k}</span></td><td>{v}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div>
          <div className="section-title">Порядок работы</div>
          <ol className="muted small" style={{ paddingLeft: 16, display: 'grid', gap: 4 }}>
            <li>Создайте проект из шаблона или пройдите мастер (6 шагов).</li>
            <li>Порты видны по умолчанию; перетаскивайте элементы — совместимые порты соединяются магнитом (18 px), при отпускании создаётся стык.</li>
            <li>Элементы, связанные стыками, образуют группу и перетаскиваются целиком; двойной клик по стыку — «Отвязать».</li>
            <li>Трубы: клик по порту, затем по второму (или инструмент «Труба»).</li>
            <li>Проверка (V): 11 проверок валидатора и 14 исполняемых правил, экспорт отчёта.</li>
            <li>Живой режим (L): сценарии неисправностей, KPI, журнал; топология блокируется.</li>
          </ol>
          <div className="trip-box" style={{ marginTop: 10 }}><Info size={14} /> {DISCLAIMER}</div>
        </div>
      </div>
    </Modal>
  );
}

export function TourDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  const steps = app.cfg.tour?.length
    ? app.cfg.tour
    : [
        { title: '1. Каталог слева', text: 'Кликните позицию каталога — элемент появится в центре схемы. Карандаш на карточке открывает редактор позиции.' },
        { title: '2. Порты и стыки', text: 'Порты видны постоянно. Перетащите элемент к совместимому порту — магнит подтянет и создаст стык. Группа по стыкам едет целиком.' },
        { title: '3. Проверка и живой режим', text: 'Счётчики ошибок в статус-баре открывают панель «Проверка». Переключатель «Живой режим» запускает учебную симуляцию.' },
      ];
  return (
    <Modal title="Быстрый тур" onClose={close}>
      <div style={{ display: 'grid', gap: 10 }}>
        {steps.map((s: any, i: number) => (
          <div key={i} className="card">
            <strong>{s.title || s.name || `Шаг ${i + 1}`}</strong>
            <div className="muted small" style={{ marginTop: 4 }}>{s.text || s.body || s.description || ''}</div>
          </div>
        ))}
      </div>
      <div className="muted small" style={{ marginTop: 10 }}>{DISCLAIMER}</div>
    </Modal>
  );
}

export function JournalDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  return (
    <Modal title={`Журнал событий (${app.sim.log.length})`} onClose={close}>
      {!app.sim.log.length && <div className="muted">Событий пока нет — включите живой режим.</div>}
      <div style={{ display: 'grid', gap: 4 }}>
        {app.sim.log.map((e, i) => (
          <button key={i} className="port-row" style={{ textAlign: 'left' }} onClick={() => { if (e.el) { app.setSel([e.el]); app.setTab('scheme'); close(); } }}>
            <span className={'pill ' + (e.level === 'error' ? 'fail' : e.level === 'warn' ? 'warn' : 'info')}>{e.level}</span>
            <span className="mono">{String(Math.floor(e.t / 60)).padStart(2, '0')}:{String(e.t % 60).padStart(2, '0')}</span>
            <span className="nm">{e.text}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function SaveTplDialog() {
  const app = useApp();
  const [name, setName] = useState(app.project.name);
  const close = () => app.setModal(null);
  return (
    <Modal title="Сохранить как шаблон" onClose={close} footer={<><button className="btn" onClick={close}>Отмена</button><button className="btn primary" onClick={() => { if (!name.trim()) return; app.saveAsTemplate(name); close(); }}>Сохранить шаблон</button></>}>
      <label className="field"><span>Название шаблона</span><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      <div className="muted small">Шаблон сохраняется в localStorage (pm2_templates_v1) и появится в стартовом диалоге после встроенных. Проект не изменится.</div>
    </Modal>
  );
}

// ---------------- Панель «Проверка» ----------------
export function CheckPanel() {
  const app = useApp();
  const close = () => app.setModal(null);
  const [level, setLevel] = useState<'all' | 'error' | 'warn'>('all');
  const [status, setStatus] = useState<'all' | 'fail' | 'ok' | 'info' | 'na'>('all');
  const [q, setQ] = useState('');
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  const issues = useMemo(() => app.issues.filter((i) => (level === 'all' || i.level === level) && (!q || i.message.toLowerCase().includes(q.toLowerCase()))), [app.issues, level, q]);
  const rules = useMemo(() => app.rules.filter((r) => (status === 'all' || r.status === status) && (!q || (r.name + ' ' + r.text + ' ' + r.id).toLowerCase().includes(q.toLowerCase()))), [app.rules, status, q]);

  const focusTarget = (i: Issue) => {
    if (i.target?.kind === 'link') { app.setLinkSel(i.target.id); app.setTab('scheme'); return; }
    const id = i.target?.kind === 'el' ? i.target.id : i.id;
    if (app.doc.elements.some((e) => e.id === id)) { app.setSel([id]); app.setTab('scheme'); }
  };
  const focusRule = (r: any) => {
    if (r.where?.length) { app.setSel(r.where); app.setTab('scheme'); }
  };

  const reportRows = () => {
    const rows: any[][] = [['Тип', 'Код', 'Уровень / статус', 'Текст', 'Элементы']];
    for (const i of app.issues) rows.push(['Валидатор', i.code, i.level === 'error' ? 'ошибка' : 'предупреждение', i.message, i.id]);
    for (const r of app.rules) rows.push(['Правило', r.id, r.status, r.text, r.where.join(', ')]);
    return rows;
  };
  const exportJson = () => download('pm2-check-report.json', JSON.stringify({ checkedAt: checkedAt.toISOString(), counts: app.counts, rulesCounts: app.rulesCounts, issues: app.issues, rules: app.rules }, null, 2));
  const exportTxt = () => {
    const lines = [`PipeMaster 2 — отчёт проверки (${checkedAt.toLocaleString('ru-RU')})`, `Ошибок: ${app.counts.errors}, предупреждений: ${app.counts.warns}; правила: ok ${app.rulesCounts.ok}, fail ${app.rulesCounts.fail}, info ${app.rulesCounts.info}, na ${app.rulesCounts.na}`, '', 'ВАЛИДАТОР:'];
    for (const i of app.issues) lines.push(`  [${i.level === 'error' ? 'ОШИБКА' : 'ПРЕДУПР.'}] ${i.code} — ${i.message} (${i.id})`);
    lines.push('', 'ПРАВИЛА:');
    for (const r of app.rules) lines.push(`  [${r.status.toUpperCase()}] ${r.id} ${r.name} — ${r.text}`);
    download('pm2-check-report.txt', lines.join('\r\n'), 'text/plain');
  };
  const printReport = () => {
    const rows = reportRows().map((r) => `<tr>${r.map((c) => `<td>${String(c)}</td>`).join('')}</tr>`).join('');
    printHtml('PipeMaster 2 — Проверка схемы', `<h1>Проверка схемы «${app.project.name}»</h1><p>${checkedAt.toLocaleString('ru-RU')} · ошибок: ${app.counts.errors}, предупреждений: ${app.counts.warns} · правила: fail ${app.rulesCounts.fail}</p><table><thead><tr><th>Тип</th><th>Код</th><th>Уровень / статус</th><th>Текст</th><th>Элементы</th></tr></thead><tbody>${rows}</tbody></table>`);
  };

  return (
    <Modal title="Проверка схемы" onClose={close} wide
      footer={<>
        <span className="muted small" style={{ marginRight: 'auto' }}>Проверено: {checkedAt.toLocaleTimeString('ru-RU')}</span>
        <button className="btn sm" onClick={() => { setCheckedAt(new Date()); app.toast('Проверка выполнена: ' + app.counts.errors + ' ошибок, ' + app.counts.warns + ' предупреждений'); }}>Проверить снова</button>
        <button className="btn sm" onClick={() => exportCsv('pm2-check-report.csv', reportRows())}><Download size={13} /> CSV</button>
        <button className="btn sm" onClick={exportJson}><Download size={13} /> JSON</button>
        <button className="btn sm" onClick={exportTxt}><Download size={13} /> TXT</button>
        <button className="btn sm" onClick={printReport}><Printer size={13} /> Печать</button>
      </>}>
      <div className="grid3" style={{ marginBottom: 10 }}>
        <div className="card"><div className="muted small">Валидатор</div><strong style={{ fontSize: 18 }}>{app.counts.errors} ошибок · {app.counts.warns} предупр.</strong></div>
        <div className="card"><div className="muted small">Правила (14)</div><strong style={{ fontSize: 18 }}>ok {app.rulesCounts.ok} · fail {app.rulesCounts.fail} · info {app.rulesCounts.info} · na {app.rulesCounts.na}</strong></div>
        <div className="card"><div className="muted small">Схема</div><strong style={{ fontSize: 18 }}>{app.doc.elements.length} эл. · {app.doc.links.length} труб · {app.doc.joints.length} стыков</strong></div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <label className="find" style={{ flex: 1, minWidth: 180 }}><input placeholder="Поиск по тексту…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="btn sm" value={level} onChange={(e) => setLevel(e.target.value as any)} style={{ background: 'var(--card)', color: 'var(--text)' }}>
          <option value="all">Все уровни</option><option value="error">Только ошибки</option><option value="warn">Только предупреждения</option>
        </select>
        <select className="btn sm" value={status} onChange={(e) => setStatus(e.target.value as any)} style={{ background: 'var(--card)', color: 'var(--text)' }}>
          <option value="all">Все статусы правил</option><option value="fail">fail</option><option value="ok">ok</option><option value="info">info</option><option value="na">na</option>
        </select>
      </div>

      <div className="section-title">Валидатор (V-01…V-09) — {issues.length}</div>
      {!issues.length ? <div className="card muted">Замечаний нет.</div> : (
        <table className="table" style={{ marginBottom: 14 }}>
          <thead><tr><th>Уровень</th><th>Код</th><th>Сообщение</th><th>Элемент</th></tr></thead>
          <tbody>
            {issues.map((i) => (
              <tr key={i.code + i.id + i.message + i.level} className="clickable" onClick={() => focusTarget(i)} title="Клик — выделить и перейти к схеме">
                <td><span className={'pill ' + (i.level === 'error' ? 'fail' : 'warn')}>{i.level === 'error' ? 'ошибка' : 'предупреждение'}</span></td>
                <td className="mono">{i.code}</td>
                <td>{i.message}</td>
                <td className="mono">{i.target?.kind === 'link' ? 'труба ' : i.target?.kind === 'joint' ? 'стык ' : ''}{i.target?.id || i.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="section-title">Правила (R-S01…R-N02) — {rules.length}</div>
      <table className="table">
        <thead><tr><th>Кат.</th><th>Правило</th><th>Severity</th><th>Статус</th><th>Текст</th></tr></thead>
        <tbody>
          {rules.map((r) => (
            <tr key={r.id} className="clickable" onClick={() => focusRule(r)} title="Клик — подсветить проблемные элементы">
              <td>{r.category}</td>
              <td><b>{r.id}</b> {r.name}</td>
              <td>{r.severity}</td>
              <td><span className={'pill ' + (r.status === 'fail' ? 'fail' : r.status === 'ok' ? 'ok' : r.status === 'info' ? 'info' : 'na')}>{r.status}</span></td>
              <td>{r.text}</td>
            </tr>
          ))}
          {!rules.length && <tr><td colSpan={5} className="muted">Нет правил под выбранный фильтр</td></tr>}
        </tbody>
      </table>
      <div className="muted small" style={{ marginTop: 8 }}>Правила data-driven: добавляются правкой library.json → rules[] без изменения движка. Проверка пересчитывается автоматически после изменений схемы.</div>
    </Modal>
  );
}

// ---------------- Гидравлика ----------------
export function HydraulicsDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  const h = app.hydro;
  const rows: any[][] = [['Зона', 'Насос', 'Потребители', 'Нагрузка, кВт', 'Δt, K', 'Расход, л/ч', 'Треб. напор, кПа', 'Доступный, кПа', 'Подбор насоса']];
  for (const z of h.zones) {
    const c = z.candidates[0];
    rows.push([z.zone, z.pumpLabel, z.consumers.map((x: any) => x.label).join('; ') || '—', z.loadKw, z.dtK, z.flowLh, z.requiredHeadKpa, z.availableHeadKpa, c ? `${c.model} · скорость ${c.speed} · H=${c.headM} м (запас ${c.reservePct}%)` : 'нет подходящего из каталога']);
  }
  const secRows: any[][] = [['Труба', 'Ду', 'Материал', 'Длина, м', 'Расход, л/ч', 'Скорость, м/с', 'Потери, кПа']];
  for (const s of h.sections) secRows.push([s.label, s.dn, s.material, s.lengthM, s.flowLh, s.velocityMs, s.dropKpa]);
  const exportJson = () => download('pm2-hydraulics.json', JSON.stringify(h, null, 2));
  const exportTxt = () => {
    const lines = ['PipeMaster 2 — Гидравлика', `Допущения: Δt радиаторов 15 K, ТП 10 K, прочих 10 K; расчётная подача 70 °C; длина по трассе 2 мм/px.`, ''];
    if (h.message) lines.push(h.message);
    for (const z of h.zones) {
      lines.push(`Зона ${z.zone} (${z.pumpLabel}): ${z.loadKw} кВт, Δt ${z.dtK} K, расход ${z.flowLh} л/ч (${z.flowM3h} м³/ч), требуемый напор ${z.requiredHeadKpa} кПа, доступный ${z.availableHeadKpa} кПа`);
      lines.push(`  потребители: ${z.consumers.map((c: any) => `${c.label} (${c.loadKw} кВт)`).join(', ') || '—'}`);
      for (const c of z.candidates.slice(0, 4)) lines.push(`  насос: ${c.model}, скорость ${c.speed}, H=${c.headM} м, Qmax=${c.qmaxM3h} м³/ч, запас ${c.reservePct}% ${c.note}`);
      if (!z.candidates.length) lines.push('  подходящих насосов по кривым не найдено — увеличьте мощность/скорость или снизьте потери');
    }
    lines.push('', 'Участки:');
    for (const s of h.sections) lines.push(`  ${s.label}: Ду${s.dn} ${s.material}, ${s.lengthM} м, ${s.flowLh} л/ч, v=${s.velocityMs} м/с, Δp=${s.dropKpa} кПа`);
    download('pm2-hydraulics.txt', lines.join('\r\n'), 'text/plain');
  };
  const printReport = () => {
    const zonesHtml = h.zones.map((z) => `<tr><td>${z.zone}</td><td>${z.pumpLabel}</td><td>${z.consumers.map((c: any) => c.label).join('; ') || '—'}</td><td>${z.loadKw}</td><td>${z.flowLh}</td><td>${z.requiredHeadKpa}</td><td>${z.candidates.slice(0, 3).map((c) => `${c.model} ск.${c.speed} H=${c.headM}м`).join('<br>') || 'нет'}</td></tr>`).join('');
    const secHtml = h.sections.map((s) => `<tr><td>${s.label}</td><td>${s.dn}</td><td>${s.material}</td><td>${s.lengthM}</td><td>${s.flowLh}</td><td>${s.velocityMs}</td><td>${s.dropKpa}</td></tr>`).join('');
    printHtml('PipeMaster 2 — Гидравлика', `<h1>Гидравлика — ${app.project.name}</h1>${h.message ? `<p>${h.message}</p>` : ''}<h2>Зоны и подбор насосов</h2><table><thead><tr><th>Зона</th><th>Насос</th><th>Потребители</th><th>кВт</th><th>л/ч</th><th>Hreq, кПа</th><th>Кандидаты</th></tr></thead><tbody>${zonesHtml}</tbody></table><h2>Участки</h2><table><thead><tr><th>Труба</th><th>Ду</th><th>Материал</th><th>Длина, м</th><th>л/ч</th><th>м/с</th><th>Δp, кПа</th></tr></thead><tbody>${secHtml}</tbody></table>`);
  };
  return (
    <Modal title="Гидравлика и подбор насосов" onClose={close} wide
      footer={<>
        <button className="btn sm" onClick={() => exportCsv('pm2-hydraulics.csv', rows)}><Download size={13} /> CSV (зоны)</button>
        <button className="btn sm" onClick={() => exportCsv('pm2-hydraulics-sections.csv', secRows)}><Download size={13} /> CSV (участки)</button>
        <button className="btn sm" onClick={exportJson}><Download size={13} /> JSON</button>
        <button className="btn sm" onClick={exportTxt}><Download size={13} /> TXT</button>
        <button className="btn sm" onClick={printReport}><Printer size={13} /> Печать</button>
      </>}>
      {h.message && <div className="trip-box"><AlertTriangle size={15} /> {h.message}</div>}
      <div className="muted small" style={{ marginBottom: 8 }}>Допущения: Δt радиаторов 15 K, ТП 10 K, прочих 10 K; расчётная подача 70 °C; длина трубы по трассе (2 мм/px). Подбор: Q ≤ 0,85·qmax, H ≥ 1,15·H_req; первая строка — минимально достаточный.</div>
      <div className="section-title">Зоны ({h.zones.length})</div>
      {!h.zones.length ? <div className="card muted">Зоны не найдены — добавьте циркуляционные насосы.</div> : (
        <table className="table" style={{ marginBottom: 14 }}>
          <thead><tr><th>Зона</th><th>Насос</th><th>Потребители</th><th>кВт</th><th>Δt</th><th>л/ч</th><th>H_req, кПа</th><th>H_дост., кПа</th><th>Подбор насоса</th></tr></thead>
          <tbody>
            {h.zones.map((z) => (
              <tr key={z.zone}>
                <td>{z.zone}</td>
                <td>{z.pumpLabel}</td>
                <td>{z.consumers.map((c: any) => c.label).join(', ') || '—'}</td>
                <td>{fmt(z.loadKw, 2)}</td>
                <td>{z.dtK} K</td>
                <td>{z.flowLh}</td>
                <td>{z.requiredHeadKpa}</td>
                <td>{z.availableHeadKpa}</td>
                <td>
                  {z.candidates.length ? (
                    <>
                      <b>{z.candidates[0].model}</b> · ск. {z.candidates[0].speed} · H={z.candidates[0].headM} м · запас {z.candidates[0].reservePct}% <span className="pill ok">минимально достаточный</span>
                      {z.candidates.length > 1 && <div className="muted small">ещё вариантов: {z.candidates.length - 1} ({z.candidates.slice(1, 4).map((c) => `${c.model}/${c.speed}`).join(', ')})</div>}
                    </>
                  ) : <span className="pill fail">нет подходящего</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="section-title">Участки ({h.sections.length})</div>
      <table className="table">
        <thead><tr><th>Труба</th><th>Ду</th><th>Материал</th><th>Длина, м</th><th>Расход, л/ч</th><th>Скорость, м/с</th><th>Потери, кПа</th></tr></thead>
        <tbody>
          {h.sections.map((s) => (
            <tr key={s.id}>
              <td className="mono">{s.label}</td><td>{s.dn}</td><td>{s.material}</td><td>{s.lengthM}</td><td>{s.flowLh}</td>
              <td style={{ color: s.velocityMs > 1.5 ? 'var(--red, #ef6b5f)' : s.velocityMs > 1 ? 'var(--yellow, #e7c04a)' : undefined }}>{s.velocityMs}</td>
              <td>{s.dropKpa}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted small" style={{ marginTop: 8 }}>Кривые насосов: {h.pumpModels.map((m) => m.model).join(', ')} (из speedCurves каталога). Скорости &gt; 1,5 м/с выделены красным.</div>
    </Modal>
  );
}

// ---------------- Профиль дома ----------------
export function HouseDialog() {
  const app = useApp();
  const close = () => app.setModal(null);
  const [rooms, setRooms] = useState<Room[]>(() => app.house.rooms.map((r) => ({ ...r })));
  const [model, setModel] = useState(() => ({ ...app.house.model }));
  const total = rooms.reduce((s, r) => s + (Number(r.load) || 0), 0);
  const area = rooms.reduce((s, r) => s + (Number(r.area) || 0), 0);
  const setRoom = (i: number, patch: Partial<Room>) => setRooms((list) => list.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRoom = () => setRooms((list) => [...list, { id: 'room_' + Math.random().toString(36).slice(2, 6), name: 'Новое помещение', zone: 1, area: 12, target: 21, load: 0.8 }]);
  const removeRoom = (i: number) => setRooms((list) => list.filter((_, idx) => idx !== i));
  const fillExample = () => { setRooms(app.cfg.rooms.map((r) => ({ ...r }))); setModel({ ...app.cfg.model }); };
  const save = () => {
    const clean = rooms.filter((r) => r.name.trim() && r.id.trim());
    const totalLoad = Math.round(clean.reduce((s, r) => s + (Number(r.load) || 0), 0) * 100) / 100;
    app.setHouseProfile({ rooms: clean, model: { ...model, load: totalLoad } });
    close();
  };
  const exportRows = () => [['id', 'name', 'zone', 'area', 'target', 'load'], ...rooms.map((r) => [r.id, r.name, r.zone, r.area, r.target, r.load])];
  const exportJson = () => download('pm2-house.json', JSON.stringify({ rooms, model }, null, 2));
  const exportTxt = () => download('pm2-house.txt', [`Профиль дома`, ...rooms.map((r) => `${r.name} (${r.id}): зона ${r.zone}, ${r.area} м², уставка ${r.target} °C, нагрузка ${r.load} кВт`), `Итого: ${rooms.length} помещений, ${area.toFixed(0)} м², ${total.toFixed(2)} кВт`, `Котёл: ${model.power} кВт, уставка подачи ${model.target} °C, ГВС ${model.dhw} °C, бак ${model.volume} л`].join('\r\n'), 'text/plain');
  return (
    <Modal title="Профиль дома" onClose={close} wide
      footer={<>
        <span className={'pill ' + (total > model.power ? 'fail' : 'ok')} style={{ marginRight: 'auto' }}>Нагрузка дома: {fmt(total, 2)} кВт {total > model.power ? `> мощности котла ${model.power} кВт` : `≤ ${model.power} кВт`}</span>
        <button className="btn sm" onClick={fillExample}>Заполнить примером (мой дом)</button>
        <button className="btn sm" onClick={() => exportCsv('pm2-house.csv', exportRows())}><Download size={13} /> CSV</button>
        <button className="btn sm" onClick={exportJson}><Download size={13} /> JSON</button>
        <button className="btn sm" onClick={exportTxt}><Download size={13} /> TXT</button>
        <button className="btn primary" onClick={save}><Check size={14} /> Сохранить</button>
      </>}>
      <div className="muted small" style={{ marginBottom: 8 }}>Изменения влияют на живой режим (комнаты и уставки) и учитываются при следующей сборке схемы мастером. Площадь: {area.toFixed(0)} м² · помещений: {rooms.length}.</div>
      <table className="table" style={{ marginBottom: 8 }}>
        <thead><tr><th>Название</th><th>ID</th><th>Зона</th><th>Площадь, м²</th><th>Уставка, °C</th><th>Нагрузка, кВт</th><th /></tr></thead>
        <tbody>
          {rooms.map((r, i) => (
            <tr key={i}>
              <td><input value={r.name} onChange={(e) => setRoom(i, { name: e.target.value })} style={{ width: '100%', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
              <td><input value={r.id} onChange={(e) => setRoom(i, { id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })} style={{ width: 88, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} className="mono" /></td>
              <td><input type="number" min={1} max={4} value={r.zone} onChange={(e) => setRoom(i, { zone: Number(e.target.value) || 1 })} style={{ width: 48, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
              <td><input type="number" value={r.area} onChange={(e) => setRoom(i, { area: Number(e.target.value) || 0 })} style={{ width: 64, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
              <td><input type="number" value={r.target} onChange={(e) => setRoom(i, { target: Number(e.target.value) || 0 })} style={{ width: 56, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
              <td><input type="number" step={0.05} value={r.load} onChange={(e) => setRoom(i, { load: Number(e.target.value) || 0 })} style={{ width: 64, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 4, padding: '3px 6px' }} /></td>
              <td><button className="icon-btn" title="Удалить помещение" onClick={() => removeRoom(i)}><Trash2 size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn sm" onClick={addRoom}><Plus size={13} /> Добавить помещение</button>
      <div className="section-title">Параметры модели</div>
      <div className="grid3">
        <label className="field"><span>Мощность котла, кВт</span><input type="number" value={model.power} onChange={(e) => setModel({ ...model, power: Number(e.target.value) || 0 })} /></label>
        <label className="field"><span>Нагрузка дома, кВт (авто)</span><input type="number" value={Math.round(total * 100) / 100} readOnly /></label>
        <label className="field"><span>Уставка подачи, °C</span><input type="number" value={model.target} onChange={(e) => setModel({ ...model, target: Number(e.target.value) || 0 })} /></label>
        <label className="field"><span>Уставка ГВС, °C</span><input type="number" value={model.dhw} onChange={(e) => setModel({ ...model, dhw: Number(e.target.value) || 0 })} /></label>
        <label className="field"><span>Бойлер, л</span><input type="number" value={model.volume} onChange={(e) => setModel({ ...model, volume: Number(e.target.value) || 0 })} /></label>
        <label className="field"><span>Цена газа, ₽/м³</span><input type="number" step={0.01} value={model.price} onChange={(e) => setModel({ ...model, price: Number(e.target.value) || 0 })} /></label>
      </div>
      <div className="muted small" style={{ marginTop: 6 }}>В живом режиме уставки подачи, ГВС и комнат (столбец «Уставка») можно менять прямо здесь и сохранять — симуляция сразу отреагирует.</div>
    </Modal>
  );
}

// ---------------- Спецификация ----------------
export function Specification() {
  const app = useApp();
  const { doc, dict, cfg, routes } = app;
  const rows = useMemo(() => {
    const counts = new Map<string, { name: string; category: string; qty: number; note: string; cls: string }>();
    for (const el of doc.elements) {
      const def = dict[el.type];
      const cat = cfg.categories.find((c) => c.id === def?.category)?.name || def?.category || 'Прочее';
      const cur = counts.get(el.type) || { name: def?.name || el.type, category: cat, qty: 0, note: def?.note || '', cls: def?.cls || '' };
      cur.qty++;
      counts.set(el.type, cur);
    }
    return [...counts.entries()].map(([type, v]) => ({ type, ...v })).sort((a, b) => a.category.localeCompare(b.category, 'ru') || a.name.localeCompare(b.name, 'ru'));
  }, [doc, dict, cfg]);
  const pipes = useMemo(() => {
    const map = new Map<string, { material: string; dn: number; length: number; count: number }>();
    for (const r of routes) {
      const key = `${r.l.material}|${r.l.dn}`;
      const cur = map.get(key) || { material: r.l.material, dn: r.l.dn, length: 0, count: 0 };
      cur.length += r.length;
      cur.count++;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.material.localeCompare(b.material) || a.dn - b.dn);
  }, [routes]);
  const loops = doc.elements.filter((e) => (dict[e.type]?.roles || []).includes('loop'));
  const loopLen = loops.reduce((s, e) => s + (Number(e.loopLen) || 0), 0);
  const pipeLen = pipes.reduce((s, p) => s + p.length, 0);
  const units = rows.reduce((s, r) => s + r.qty, 0);

  const exportRows = () => [['Категория', 'Наименование', 'Тип', 'Количество', 'Примечание'], ...rows.map((r) => [r.category, r.name, r.type, r.qty, r.note])];
  const exportJson = () => download('pm2-specification.json', JSON.stringify({ project: app.project.name, items: rows, pipes, loops: loops.map((e) => ({ label: e.label, roomId: e.roomId, length: e.loopLen, step: e.loopStep })), totals: { positions: rows.length, units, pipeLength: Math.round(pipeLen * 10) / 10, loopLength: loopLen } }, null, 2));
  const exportTxt = () => download('pm2-specification.txt', [`Спецификация — ${app.project.name}`, `Позиций: ${rows.length}, единиц: ${units}, труб по трассам: ${fmt(pipeLen, 1)} м, петли ТП: ${loops.length} шт. / ${loopLen} м`, '', ...rows.map((r) => `${r.category} · ${r.name} — ${r.qty} шт.${r.note ? ' (' + r.note + ')' : ''}`), '', 'Трубы:', ...pipes.map((p) => `${p.material}, Ду ${p.dn}: ${p.count} участков, ${fmt(p.length, 1)} м`)].join('\r\n'), 'text/plain');
  const printSpec = () => {
    const html = `<h1>Спецификация — ${app.project.name}</h1><p>Позиций: ${rows.length} · единиц: ${units} · труб: ${fmt(pipeLen, 1)} м · петель ТП: ${loops.length} (${loopLen} м)</p><table><thead><tr><th>Категория</th><th>Наименование</th><th>Кол-во</th><th>Примечание</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.category}</td><td>${r.name}</td><td>${r.qty}</td><td>${r.note}</td></tr>`).join('')}</tbody></table><h2>Трубы</h2><table><thead><tr><th>Материал</th><th>Ду</th><th>Участков</th><th>Длина, м</th></tr></thead><tbody>${pipes.map((p) => `<tr><td>${p.material}</td><td>${p.dn}</td><td>${p.count}</td><td>${fmt(p.length, 1)}</td></tr>`).join('')}</tbody></table><p style="font-size:11px;color:#666">Длины труб — по трассам (2 мм/px); петли ТП учтены отдельно. ${DISCLAIMER}</p>`;
    printHtml('PipeMaster 2 — Спецификация', html);
  };

  return (
    <div className="page" style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Спецификация · {app.project.name}</h2>
          <span className="spacer" />
          <button className="btn sm" onClick={() => exportCsv('pm2-specification.csv', exportRows())}><Download size={13} /> CSV</button>
          <button className="btn sm" onClick={exportJson}><Download size={13} /> JSON</button>
          <button className="btn sm" onClick={exportTxt}><Download size={13} /> TXT</button>
          <button className="btn sm" onClick={printSpec}><Printer size={13} /> Печать</button>
        </div>
        <div className="grid3" style={{ marginBottom: 14 }}>
          <div className="card"><div className="muted small">Позиций</div><strong style={{ fontSize: 20 }}>{rows.length}</strong></div>
          <div className="card"><div className="muted small">Единиц оборудования</div><strong style={{ fontSize: 20 }}>{units}</strong></div>
          <div className="card"><div className="muted small">Длина труб / петель ТП</div><strong style={{ fontSize: 20 }}>{fmt(pipeLen, 1)} м / {loopLen} м</strong></div>
        </div>
        <div className="card" style={{ marginBottom: 14, overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Категория</th><th>Наименование</th><th>Кол-во</th><th>Примечание</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.type}><td>{r.category}</td><td>{r.name}<div className="muted small mono">{r.type}</div></td><td><b>{r.qty}</b></td><td className="small muted">{r.note}</td></tr>
              ))}
              {!rows.length && <tr><td colSpan={4} className="muted">Схема пуста</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="grid2">
          <div className="card">
            <div className="section-title">Трубы по материалу и Ду</div>
            <table className="table">
              <thead><tr><th>Материал</th><th>Ду</th><th>Участков</th><th>Длина, м</th></tr></thead>
              <tbody>{pipes.map((p) => <tr key={p.material + p.dn}><td>{p.material}</td><td>{p.dn}</td><td>{p.count}</td><td>{fmt(p.length, 1)}</td></tr>)}{!pipes.length && <tr><td colSpan={4} className="muted">Труб нет</td></tr>}</tbody>
            </table>
          </div>
          <div className="card">
            <div className="section-title">Петли тёплого пола ({loops.length})</div>
            <table className="table">
              <thead><tr><th>Петля</th><th>Длина, м</th><th>Шаг, мм</th></tr></thead>
              <tbody>{loops.map((e) => <tr key={e.id}><td>{e.label}</td><td>{e.loopLen}</td><td>{e.loopStep}</td></tr>)}{!loops.length && <tr><td colSpan={3} className="muted">Петель нет</td></tr>}</tbody>
            </table>
          </div>
        </div>
        <div className="muted small" style={{ marginTop: 10 }}>Длины труб рассчитаны по трассам (масштаб 2 мм/px); петли ТП учтены отдельно по параметрам позиций. {DISCLAIMER}.</div>
      </div>
    </div>
  );
}

// ---------------- Информация ----------------
export function Information() {
  const app = useApp();
  const visibleCatalog = app.catalog.filter((i) => !i.hidden).length;
  const features = [
    ['Каталог оборудования', `${visibleCatalog} видимых позиций в ${app.cfg.categories.length} категориях; коллекторы 10/8 выходов и гидрострелка-коллектор 5 выходов.`, () => app.setTab('scheme')],
    ['Магнитный снап портов', 'Совместимые порты притягиваются в радиусе 18 px (Alt — отключить), при отпускании создаётся стык; группы по стыкам едут целиком.', () => app.setModal('tour')],
    ['Мастер из 6 шагов', 'Дом и нагрузки → котёл и ГВС → потребители → гидравлика и обвязка → безопасность → сводка с проверкой.', () => app.setModal('wizard')],
    ['Полный валидатор и 14 правил', 'Проверки V-01…V-09 и исполняемые правила R-S01…R-N02 с отчётом, фильтрами и экспортом CSV/JSON/TXT.', () => app.setModal('check')],
    ['Гидравлика', 'Зоны, расходы, требуемый напор, скорости, потери и подбор насосов по кривым UPS 25-40/50/60/80.', () => app.setModal('hydraulics')],
    ['Профиль дома', '9 помещений, уставки, нагрузки и параметры модели; влияет на живой режим и гидравлику.', () => app.setModal('house')],
    ['Живой режим', 'Учебная симуляция котла, насосов, зон, бойлера и комнат: 8 сценариев, KPI, журнал, пауза и скорости ×1/×5/×20.', () => app.toggleLive(true)],
    ['Офлайн-версия', 'local-ofline: сайт и один автономный HTML-файл (монолит) с вшитым library.json; 0 внешних запросов.', () => app.setModal('help')],
  ];
  return (
    <div className="page" style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>PipeMaster 2 — живой конструктор котельной</h2>
        <div className="muted small" style={{ marginBottom: 14 }}>Офлайн-приложение для проектирования и проверки схемы котельной частного дома с учебным живым режимом.</div>
        <div className="grid2" style={{ marginBottom: 14 }}>
          {features.map(([title, text, action]: any) => (
            <div key={title} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>{title}</strong>
              <div className="muted small" style={{ flex: 1 }}>{text}</div>
              <button className="btn sm outline" style={{ alignSelf: 'flex-start' }} onClick={action}>Открыть</button>
            </div>
          ))}
        </div>
        <div className="grid3" style={{ marginBottom: 14 }}>
          <div className="card"><div className="muted small">Каталог</div><strong style={{ fontSize: 20 }}>{visibleCatalog} / {app.cfg.catalog.length} видимых</strong></div>
          <div className="card"><div className="muted small">Категорий / правил / сценариев</div><strong style={{ fontSize: 20 }}>{app.cfg.categories.length} / {app.cfg.rules?.length || 0} / {app.cfg.scenarios.length}</strong></div>
          <div className="card"><div className="muted small">Схема проекта</div><strong style={{ fontSize: 20 }}>{app.doc.elements.length} эл. · {app.doc.links.length} труб</strong></div>
        </div>
        <div className="grid2">
          <div className="card">
            <div className="section-title">Входы в редактор каталога</div>
            <div style={{ display: 'grid', gap: 6 }}>
              <button className="btn sm" onClick={() => app.openCatalog()}><Pencil size={14} /> Открыть редактор каталога</button>
              <button className="btn sm" onClick={() => app.openCatalog('new')}><Plus size={14} /> Создать компонент</button>
            </div>
            <div className="muted small" style={{ marginTop: 8 }}>Также редактор открывается карандашом у заголовка «Каталог», правым кликом на карточке каталога и кнопкой «Редактировать позицию» в инспекторе элемента схемы.</div>
          </div>
          <div className="card">
            <div className="section-title">Быстрые действия</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn sm" onClick={() => app.setModal('tour')}>Быстрый тур</button>
              <button className="btn sm" onClick={() => app.setModal('help')}>Горячие клавиши</button>
              <button className="btn sm" onClick={() => app.setModal('check')}>Проверка</button>
              <button className="btn sm" onClick={() => app.setModal('hydraulics')}>Гидравлика</button>
              <button className="btn sm" onClick={() => app.setModal('house')}>Профиль дома</button>
            </div>
            <div className="trip-box" style={{ marginTop: 10 }}><Info size={14} /> {DISCLAIMER}. Не заменяет проектирование и расчёт специалистом.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------- Аннотация схемы ----------------
const ROLE_LABELS: Record<string, string> = {
  boiler: 'Источник тепла', heatpump: 'Источник тепла', pump: 'Циркуляция', expansion: 'Расширительный бак', safety: 'Безопасность',
  valve: 'Запорная арматура', check: 'Обратный клапан', drain: 'Слив', water: 'Подпитка', filter: 'Фильтрация', vent: 'Воздухоотвод',
  air: 'Воздухоотвод', radiator: 'Потребитель · радиатор', loop: 'Потребитель · тёплый пол', tank: 'Бак / бойлер', separator: 'Распределение',
  manifold: 'Распределение', mixer: 'Смешение', gauge: 'КИП', reducer: 'Редуктор', tee: 'Фитинг', plug: 'Заглушка',
};
function roleLabel(def?: any) {
  for (const r of def?.roles || []) if (ROLE_LABELS[r]) return ROLE_LABELS[r];
  return def?.category || 'Оборудование';
}

export function AnnotationPanel() {
  const app = useApp();
  const close = () => app.setModal(null);
  const { doc, dict, routes } = app;
  const equipment = useMemo(() => doc.elements.map((el, i) => {
    const def = dict[el.type];
    return {
      n: i + 1, id: el.id, label: el.label, type: el.type, name: def?.name || el.type, purpose: roleLabel(def),
      zone: el.zone || app.pl.zones[el.id] || 0, room: app.house.rooms.find((r) => r.id === el.roomId)?.name || '',
      x: Math.round(el.x), y: Math.round(el.y),
    };
  }), [doc, dict, app.pl, app.house]);
  const pipes = useMemo(() => {
    const map = new Map<string, { material: string; dn: number; count: number; length: number; manual: number }>();
    for (const r of routes) {
      const key = `${r.l.material}|${r.l.dn}`;
      const cur = map.get(key) || { material: r.l.material, dn: r.l.dn, count: 0, length: 0, manual: 0 };
      const len = r.l.lengthM && r.l.lengthM > 0 ? r.l.lengthM : r.length;
      cur.count++;
      cur.length += len;
      if (r.l.lengthM && r.l.lengthM > 0) cur.manual++;
      map.set(key, cur);
    }
    return [...map.values()].map((p) => ({ ...p, length: Math.round(p.length * 10) / 10 })).sort((a, b) => a.material.localeCompare(b.material, 'ru') || a.dn - b.dn);
  }, [routes]);
  const pipeRows = useMemo(() => routes.map((r, i) => {
    const a = doc.elements.find((e) => e.id === r.l.a.el), b = doc.elements.find((e) => e.id === r.l.b.el);
    const manual = !!(r.l.lengthM && r.l.lengthM > 0);
    return { n: i + 1, from: a?.label || r.l.a.el, to: b?.label || r.l.b.el, dn: r.l.dn, material: r.l.material, medium: app.mediaName(r.k), length: Math.round((manual ? r.l.lengthM : r.length) * 100) / 100, manual, zone: r.zone || 0 };
  }), [routes, doc, app]);
  const selectedEl = app.sel.length ? doc.elements.find((e) => e.id === app.sel[0]) : null;
  const selectedLink = app.linkSel ? doc.links.find((l) => l.id === app.linkSel) : null;
  const selectedText = selectedEl
    ? `${selectedEl.label} — ${dict[selectedEl.type]?.name || selectedEl.type}; назначение: ${roleLabel(dict[selectedEl.type])}; зона ${selectedEl.zone || app.pl.zones[selectedEl.id] || 0}; координаты (${Math.round(selectedEl.x)}; ${Math.round(selectedEl.y)})`
    : selectedLink
      ? `Труба ${doc.elements.find((e) => e.id === selectedLink.a.el)?.label || selectedLink.a.el}:${selectedLink.a.port} → ${doc.elements.find((e) => e.id === selectedLink.b.el)?.label || selectedLink.b.el}:${selectedLink.b.port}; Ду${selectedLink.dn} ${selectedLink.material}; длина ${fmt(selectedLink.lengthM && selectedLink.lengthM > 0 ? selectedLink.lengthM : (routes.find((r) => r.l.id === selectedLink.id)?.length || 0), 1)} м`
      : 'Ничего не выбрано — выберите элемент или трубу на схеме.';

  const csvRows = () => [
    ['Раздел', '№', 'Позиция / от', 'Тип / к', 'Назначение / среда', 'Кол-во / Ду', 'Длина, м', 'Примечание'],
    ...equipment.map((e) => ['Оборудование', e.n, e.label, e.name, e.purpose, '1', '', `зона ${e.zone}, (${e.x}; ${e.y})${e.room ? ', ' + e.room : ''}`]),
    ...pipes.map((p) => ['Трубы (сводно)', '', p.material, '', '', `${p.dn} / ${p.count} уч.`, p.length, p.manual ? `ручная длина у ${p.manual}` : '']),
    ...pipeRows.map((p) => ['Трубы (участки)', p.n, `${p.from} → ${p.to}`, p.medium, '', `Ду${p.dn} ${p.material}`, p.length, p.manual ? 'ручная длина' : 'по трассе']),
  ];
  const exportJson = () => download('pm2-annotation.json', JSON.stringify({ project: app.project.name, equipment, pipes, pipeRows, selected: selectedText, disclaimer: DISCLAIMER }, null, 2));
  const exportTxt = () => {
    const lines = [`Аннотация схемы — ${app.project.name}`, '', 'ОБОРУДОВАНИЕ:'];
    for (const e of equipment) lines.push(`${e.n}. ${e.label} — ${e.name}; назначение: ${e.purpose}; зона ${e.zone}; (${e.x}; ${e.y})`);
    lines.push('', 'ТРУБЫ (сводно):');
    for (const p of pipes) lines.push(`Ду${p.dn} ${p.material}: ${p.count} уч., ${fmt(p.length, 1)} м`);
    lines.push('', 'ТРУБЫ (участки):');
    for (const p of pipeRows) lines.push(`${p.n}. ${p.from} → ${p.to}: ${p.medium}, Ду${p.dn} ${p.material}, ${fmt(p.length, 2)} м${p.manual ? ' (ручная длина)' : ''}`);
    lines.push('', 'ВЫБРАННЫЙ ЭЛЕМЕНТ:', selectedText, '', DISCLAIMER);
    download('pm2-annotation.txt', lines.join('\r\n'), 'text/plain');
  };
  const printAnn = () => {
    const eq = equipment.map((e) => `<tr><td>${e.n}</td><td>${e.label}</td><td>${e.name}</td><td>${e.purpose}</td><td>${e.zone}</td></tr>`).join('');
    const pi = pipes.map((p) => `<tr><td>${p.material}</td><td>${p.dn}</td><td>${p.count}</td><td>${fmt(p.length, 1)}</td></tr>`).join('');
    printHtml('PipeMaster 2 — Аннотация схемы', `<h1>Аннотация схемы — ${app.project.name}</h1><p>${selectedText}</p><h2>Оборудование (${equipment.length})</h2><table><thead><tr><th>№</th><th>Позиция</th><th>Тип</th><th>Назначение</th><th>Зона</th></tr></thead><tbody>${eq}</tbody></table><h2>Трубы</h2><table><thead><tr><th>Материал</th><th>Ду</th><th>Участков</th><th>Длина, м</th></tr></thead><tbody>${pi}</tbody></table>`);
  };

  return (
    <Modal title="Аннотация схемы" onClose={close} wide
      footer={<>
        <button className="btn sm" onClick={() => exportCsv('pm2-annotation.csv', csvRows())}><Download size={13} /> CSV</button>
        <button className="btn sm" onClick={exportJson}><Download size={13} /> JSON</button>
        <button className="btn sm" onClick={exportTxt}><Download size={13} /> TXT</button>
        <button className="btn sm" onClick={printAnn}><Printer size={13} /> Печать</button>
      </>}>
      <div className="card" style={{ marginBottom: 10 }}><b>Выбранный элемент:</b> {selectedText}</div>
      <div className="section-title">Оборудование ({equipment.length})</div>
      <div style={{ maxHeight: 260, overflowY: 'auto', marginBottom: 12 }}>
        <table className="table">
          <thead><tr><th>№</th><th>Позиция</th><th>Тип</th><th>Назначение</th><th>Зона</th><th>(x; y)</th></tr></thead>
          <tbody>
            {equipment.map((e) => (
              <tr key={e.id}><td>{e.n}</td><td>{e.label}</td><td>{e.name}</td><td>{e.purpose}</td><td>{e.zone || '—'}</td><td className="mono">{e.x}; {e.y}</td></tr>
            ))}
            {!equipment.length && <tr><td colSpan={6} className="muted">Схема пуста</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="section-title">Трубы — сводно ({pipes.length} групп, {pipeRows.length} участков)</div>
      <table className="table" style={{ marginBottom: 8 }}>
        <thead><tr><th>Материал</th><th>Ду</th><th>Участков</th><th>Длина, м</th><th>Ручная длина</th></tr></thead>
        <tbody>
          {pipes.map((p) => <tr key={p.material + p.dn}><td>{p.material}</td><td>{p.dn}</td><td>{p.count}</td><td>{fmt(p.length, 1)}</td><td>{p.manual ? `у ${p.manual} уч.` : '—'}</td></tr>)}
          {!pipes.length && <tr><td colSpan={5} className="muted">Труб нет</td></tr>}
        </tbody>
      </table>
      <div className="muted small">Экспорт аннотации: CSV/JSON/TXT — оборудование (позиция, тип, назначение, зона, координаты), трубы (сводно по материалу и Ду с учётом ручной длины, и по участкам), выбранный элемент. Данные соответствуют текущему состоянию схемы.</div>
    </Modal>
  );
}
