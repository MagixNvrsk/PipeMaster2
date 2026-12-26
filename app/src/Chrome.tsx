import React, { useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ChevronDown, Undo2, Redo2, Save, Sun, Moon, HelpCircle, Play, Pause, RotateCcw,
  Plus, Download, Upload, Image as ImageIcon, FileText, Settings as SettingsIcon, ShieldCheck,
  Waves, House, Eye, EyeOff, Grid3x3, Pencil, Activity, BookOpen, Layers, Printer, ListChecks, Lock, Unlock,
} from 'lucide-react';
import { useApp } from './state';
import { Artwork, Defs, Logo } from './ui';
import { DISCLAIMER, download, fmt, fmtInt, getDef, openJson, timeStr } from './model';
import { docBounds } from './routing';
import { tempColor } from './sim';
import type { Schema } from './types';

const LAYER_NAMES: Record<string, string> = {
  parts: 'Оборудование', pipes: 'Трубы', ports: 'Порты', labels: 'Подписи', notes: 'Заметки', grid: 'Сетка',
};

function schemeToSvg(app: ReturnType<typeof useApp>): { svg: string; w: number; h: number } {
  const { doc, dict, routes, mediaColor, live, sim, theme } = app;
  const bounds = docBounds(doc.elements, dict);
  const pad = 40;
  const bg = theme === 'light' ? '#f5f7f9' : '#1c2530';
  const media = (r: (typeof routes)[number]) => {
    if (r.failed) return '#ef6b5f';
    if (live) {
      if (r.k === 'supply') return tempColor(sim.supply);
      if (r.k === 'return') return tempColor(sim.ret);
      if (r.k === 'hot') return tempColor(sim.dhw);
      if (r.k === 'gas') return '#ffcc57';
      if (r.k === 'cold') return '#48bdd7';
    }
    return mediaColor(r.k) || '#7d8fa0';
  };
  const defs = renderToStaticMarkup(<Defs />);
  const pipes = routes.map((r) => `<path d="${r.path}" fill="none" stroke="${media(r)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"${r.failed ? ' stroke-dasharray="7 5"' : ''} />`).join('');
  const els = doc.elements.map((el) => {
    const def = getDef(el, dict);
    if (!def) return '';
    const inner = renderToStaticMarkup(<Artwork item={def} />);
    let label = '';
    if (!doc.settings.hidden.includes('labels')) {
      label = renderToStaticMarkup(<text x={el.x} y={el.y + def.h / 2 + 13} textAnchor="middle" fontSize="10" fill={theme === 'light' ? '#51606f' : '#9db0c2'} fontFamily="Inter, sans-serif">{el.label}</text>);
    }
    return `<g transform="translate(${el.x} ${el.y}) rotate(${el.rot}) translate(${-def.w / 2} ${-def.h / 2})">${inner}</g>${label}`;
  }).join('');
  const joints = doc.joints.map((j) => {
    const a = app.ports.get(j.a.el + '@' + j.a.port);
    const b = app.ports.get(j.b.el + '@' + j.b.port);
    if (!a || !b) return '';
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#75d78c" stroke-width="2" /><circle cx="${(a.x + b.x) / 2}" cy="${(a.y + b.y) / 2}" r="4" fill="#49be55" />`;
  }).join('');
  const w = Math.round(bounds.w + pad * 2);
  const h = Math.round(bounds.h + pad * 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x - pad} ${bounds.y - pad} ${w} ${h}" width="${w}" height="${h}">${defs}<rect x="${bounds.x - pad}" y="${bounds.y - pad}" width="${w}" height="${h}" fill="${bg}"/><g>${pipes}${joints}${els}</g></svg>`;
  return { svg, w, h };
}

export function Chrome() {
  const app = useApp();
  const [saveOpen, setSaveOpen] = useState(false);
  const [scnOpen, setScnOpen] = useState(false);
  const [docExportOpen, setDocExportOpen] = useState(false);
  const { tab, setTab, live, toggleLive, doc, sim, view, paused, setPaused, resetSim, setSpeed, toggleScn, setFeedOn, cfg, sel, linkSel, saveState, theme } = app;

  const exportSvg = () => {
    const { svg } = schemeToSvg(app);
    download((app.project.name || 'shema') + '.svg', svg, 'image/svg+xml');
    setSaveOpen(false);
  };
  const exportPng = async () => {
    setSaveOpen(false);
    const { svg, w, h } = schemeToSvg(app);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = 1.5;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => {
        if (b) download((app.project.name || 'shema') + '.png', b, 'image/png');
        else app.toast('Не удалось экспортировать PNG', 'error');
      }, 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); app.toast('Не удалось экспортировать PNG', 'error'); };
    img.src = url;
  };
  const importJson = () => {
    setSaveOpen(false);
    openJson((data, name) => app.importProject(data, name), (msg) => app.toast(msg, 'error'));
  };
  const saveNow = () => {
    setSaveOpen(false);
    app.toast('Сохранено на устройстве');
  };

  const statusText = view.alarm ? view.alarm : paused ? 'Пауза' : live ? (view.firing ? 'Нагрев' : 'Стабильный режим') : 'Редактирование';
  const rulesFail = app.rulesCounts.fail;

  return (
    <>
      <header className="topbar">
        <button className="brand" onClick={() => app.setModal('start')} title="Проекты и шаблоны" style={{ background: 'transparent', border: 0, color: '#fff', cursor: 'pointer' }}>
          <Logo />
          <span>
            <strong>PipeMaster 2</strong>
            <small>ЖИВОЙ КОНСТРУКТОР КОТЕЛЬНОЙ</small>
          </span>
        </button>
        <button className="project-picker" onClick={() => app.setModal('start')} title="Открыть проекты и шаблоны">
          <span>ПРОЕКТ · {saveState === 'saving' ? 'СОХРАНЕНИЕ…' : saveState === 'error' ? 'ОШИБКА СОХРАНЕНИЯ' : 'СОХРАНЕНО НА УСТРОЙСТВЕ'}</span>
          <strong>{app.project.name} <ChevronDown size={14} /></strong>
        </button>
        <span className="spacer" />
        <button className={'tb live-toggle' + (live ? ' on' : '')} onClick={() => toggleLive()} title="Живой режим (L)">
          <span className="switch"><i /></span>
          <strong>Живой режим</strong>
        </button>
        <button className="icon-btn" title="Отменить (Ctrl+Z)" aria-label="Отменить" disabled={!app.canUndo || live} onClick={app.undo}><Undo2 size={17} /></button>
        <button className="icon-btn" title="Повторить (Ctrl+Y)" aria-label="Повторить" disabled={!app.canRedo || live} onClick={app.redo}><Redo2 size={17} /></button>
        <div style={{ position: 'relative' }}>
          <button className="tb" onClick={() => setSaveOpen((v) => !v)} title="Сохранить и экспорт"><Save size={16} /><span className="hide-m">Сохранить</span><ChevronDown size={14} /></button>
          {saveOpen && (
            <div className="popup" style={{ right: 0, top: 42 }} onMouseLeave={() => setSaveOpen(false)}>
              <button onClick={saveNow}><Save size={15} /> Сохранить (локально)</button>
              <button onClick={app.exportProject}><Download size={15} /> Экспорт проекта JSON</button>
              <button onClick={importJson}><Upload size={15} /> Импорт JSON</button>
              <hr />
              <button onClick={exportSvg}><FileText size={15} /> Экспорт схемы SVG</button>
              <button onClick={exportPng}><ImageIcon size={15} /> Экспорт схемы PNG</button>
              <hr />
              <button onClick={() => { setTab('spec'); setSaveOpen(false); }}><FileText size={15} /> Спецификация</button>
              <button onClick={() => { app.setModal('annotation'); setSaveOpen(false); }}><FileText size={15} /> Аннотация схемы</button>
              <button onClick={() => { app.setModal('saveTpl'); setSaveOpen(false); }}><Layers size={15} /> Сохранить как шаблон</button>
            </div>
          )}
        </div>
        <button className="icon-btn" title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} aria-label="Сменить тему" onClick={app.toggleTheme}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="icon-btn" title="Справка и горячие клавиши (?)" aria-label="Справка" onClick={() => app.setModal('help')}><HelpCircle size={18} /></button>
      </header>

      <nav className="tabs">
        <button className={'nav-tab' + (tab === 'scheme' ? ' active' : '')} onClick={() => setTab('scheme')}><Layers size={15} /> Схема</button>
        <button className={'nav-tab' + (tab === 'spec' ? ' active' : '')} onClick={() => setTab('spec')}><FileText size={15} /> Спецификация</button>
        <button className={'nav-tab' + (tab === 'info' ? ' active' : '')} onClick={() => setTab('info')}><BookOpen size={15} /> Информация</button>
        <span className="spacer" />
        <button className="btn sm outline" onClick={() => app.setModal('start')} title="Создать новый проект из шаблона или мастера"><Plus size={15} /> Новый проект</button>
        <button className="icon-btn only-m" title="Каталог" aria-label="Каталог" onClick={() => document.querySelector('.panel.left')?.classList.toggle('open')}><BookOpen size={17} /></button>
        <button className="icon-btn only-m" title="Инспектор" aria-label="Инспектор" onClick={() => document.querySelector('.panel.right')?.classList.toggle('open')}><ListChecks size={17} /></button>
      </nav>

      {tab === 'scheme' && live && (
        <div className="simbar">
          <button className="tb run-btn" onClick={() => setPaused(!paused)} title={paused ? 'Продолжить (Пробел)' : 'Пауза (Пробел)'}>
            {paused ? <Play size={15} /> : <Pause size={15} />}<span>{paused ? 'Пуск' : 'Пауза'}</span>
          </button>
          {cfg.speeds.map((s, i) => (
            <button key={s} className={'tb' + (doc.settings.speed === s ? ' active' : '')} onClick={() => setSpeed(s)} title={`Скорость ×${s} (клавиша ${i === 0 ? '1' : i === 1 ? '2' : '5'})`}>×{s}</button>
          ))}
          <span className="sb" style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>t={timeStr(sim.time)}</span>
          <span className="sb" style={{ color: view.alarm ? 'var(--red, #ef6b5f)' : 'var(--secondary)' }}>
            <Activity size={14} /> {statusText}
          </span>
          <div style={{ position: 'relative' }}>
            <button className="tb" onClick={() => setScnOpen((v) => !v)} title="Сценарии неисправностей"><ShieldCheck size={15} /><span>Сценарии</span><ChevronDown size={13} /></button>
            {scnOpen && (
              <div className="popup" style={{ left: 0, top: 36 }} onMouseLeave={() => setScnOpen(false)}>
                {cfg.scenarios.map((s) => (
                  <button key={s.id} onClick={() => toggleScn(s.id)} title={s.detail}>
                    <span className={'pill ' + (sim.events[s.id] != null ? 'fail' : 'na')}>{sim.events[s.id] != null ? 'вкл' : '—'}</span> {s.name}
                  </button>
                ))}
                <hr />
                <button onClick={() => setFeedOn(!(sim as any).pendingFeed)}><Waves size={15} /> Подпитка: {(sim as any).pendingFeed ? 'вкл' : 'выкл'}</button>
              </div>
            )}
          </div>
          <button className="tb" onClick={resetSim} title="Сбросить симуляцию к началу"><RotateCcw size={15} /><span>Сбросить</span></button>
          <button className="tb" onClick={() => app.setModal('journal')} title="Журнал событий"><FileText size={15} /><span>Журнал ({sim.log.length})</span></button>
          <span className="sb" style={{ color: 'var(--secondary)', fontSize: 10.5 }}>{DISCLAIMER}</span>
        </div>
      )}

      <footer className="statusbar">
        <span className="sb" title="Сохранение local-first">
          <Save size={13} /> {saveState === 'saving' ? 'Сохранение…' : saveState === 'error' ? 'Ошибка сохранения' : 'Сохранено на устройстве'}
        </span>
        <span className="sb">Масштаб: {Math.round(app.cam.zoom * 100)}%</span>
        <span className="sb">Выбрано: {sel.length || (linkSel ? 1 : 0)}</span>
        <span className="sb">История: {app.histLen}/250</span>
        {cfg.layers.filter((l) => ['parts', 'pipes', 'ports', 'labels', 'notes', 'grid'].includes(l.id)).map((l) => {
          const visible = !doc.settings.hidden.includes(l.id);
          return (
            <button key={l.id} className={'sb' + (visible ? ' sb-active' : '')} onClick={() => app.toggleLayer(l.id)} title={`Слой «${LAYER_NAMES[l.id] || l.name || l.id}»: ${visible ? 'видим' : 'скрыт'}`}>
              {visible ? <Eye size={13} /> : <EyeOff size={13} />} {LAYER_NAMES[l.id] || l.name || l.id}
            </button>
          );
        })}
        {cfg.layers.filter((l) => ['parts', 'pipes', 'ports', 'labels', 'notes', 'grid'].includes(l.id)).map((l) => {
          const locked = (doc.settings.locked || []).includes(l.id);
          return (
            <button key={'lock-' + l.id} className={'sb' + (locked ? ' sb-active' : '')} onClick={() => app.toggleLock(l.id)} title={`Блокировка слоя «${LAYER_NAMES[l.id] || l.name || l.id}»: ${locked ? 'включена' : 'выключена'}`} style={{ color: locked ? 'var(--red, #ef6b5f)' : undefined }}>
              {locked ? <Lock size={12} /> : <Unlock size={12} />} {LAYER_NAMES[l.id] || l.name || l.id}
            </button>
          );
        })}
        <button onClick={() => app.setModal('check')} title="Открыть панель «Проверка» (V)" style={{ color: app.counts.errors ? 'var(--red, #ef6b5f)' : undefined }}>
          <ShieldCheck size={13} /> Ошибки: {app.counts.errors} · Предупр.: {app.counts.warns}{rulesFail ? ` · Правила: ${rulesFail}` : ''}
        </button>
        <button onClick={() => app.setModal('check')} title="Полная проверка схемы"><ListChecks size={13} /> Проверка</button>
        <button onClick={() => app.setModal('hydraulics')} title="Гидравлика и подбор насосов"><Waves size={13} /> Гидравлика</button>
        <button onClick={() => app.setModal('house')} title="Профиль дома"><House size={13} /> Профиль дома</button>
        <button className="icon-btn" style={{ width: 24, height: 24 }} title="Настройки" aria-label="Настройки" onClick={() => app.setModal('settings')}><SettingsIcon size={14} /></button>
        <span className="foot-note">{DISCLAIMER}</span>
      </footer>
    </>
  );
}
