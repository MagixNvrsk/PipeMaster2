import React, { useEffect } from 'react';
import { AppProvider, useApp } from './state';
import { Chrome } from './Chrome';
import { Board } from './Board';
import { CatalogPanel, InspectorPanel } from './Sidebar';
import { CatalogEditor } from './Library';
import { StartDialog, SettingsDialog, HelpDialog, TourDialog, JournalDialog, SaveTplDialog, CheckPanel, HydraulicsDialog, HouseDialog, Specification, Information, AnnotationPanel } from './Dialogs';
import { Wizard } from './Wizard';
import { Defs, Toasts } from './ui';

function Shell() {
  const app = useApp();
  const { tab, live, modal, setModal, toggleLive, setTab, catEdit } = app;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('input,textarea,select,[contenteditable]')) return;
      if (catEdit.open) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'z') { e.preventDefault(); if (!live) app.undo(); }
        else if (k === 'y') { e.preventDefault(); if (!live) app.redo(); }
        else if (k === 'c') { if (!live) app.copySelection(); }
        else if (k === 'v') { e.preventDefault(); if (!live) app.pasteClipboard(); }
        else if (k === 'd') { e.preventDefault(); if (!live) app.duplicateSelection(); }
        else if (k === 'a') { e.preventDefault(); app.selectAll(); }
        return;
      }
      if (modal) { if (e.key === 'Escape' && modal !== 'wizard') setModal(null); return; }
      const key = e.key.toLowerCase();
      if (key === 'l' || key === 'д') { toggleLive(); }
      else if (e.key === ' ' && live && tab === 'scheme') { e.preventDefault(); app.setPaused(!app.paused); }
      else if (key === '1') app.setSpeed(app.cfg.speeds[0]);
      else if (key === '2') app.setSpeed(app.cfg.speeds[1] ?? app.cfg.speeds[0]);
      else if (key === '5') app.setSpeed(app.cfg.speeds[2] ?? app.cfg.speeds[0]);
      else if (key === 'f' || key === 'а') app.fitView();
      else if (key === 'v' || key === 'м') setModal('check');
      else if (key === 'h' || key === 'р') app.setTool('pan');
      else if (e.key === 'Delete' || e.key === 'Backspace') { if (!live) app.deleteSelection(); }
      else if (e.key === 'Escape') {
        if (app.portFrom) { app.setPortFrom(null); app.setTool('select'); }
        else if (app.sel.length || app.linkSel) { app.setSel([]); app.setLinkSel(null); }
        else setModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, modal, live, tab, catEdit.open, setModal, toggleLive]);

  useEffect(() => {
    if (tab !== 'scheme') return;
    const t = window.setTimeout(() => app.fitView(), 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.work.active, tab]);

  return (
    <div className="app-shell">
      <Chrome />
      <div className="workspace">
        {tab === 'scheme' ? (
          <>
            <CatalogPanel />
            <Board />
            <InspectorPanel />
          </>
        ) : tab === 'spec' ? (
          <Specification />
        ) : (
          <Information />
        )}
      </div>
      {modal === 'start' && <StartDialog />}
      {modal === 'settings' && <SettingsDialog />}
      {modal === 'help' && <HelpDialog />}
      {modal === 'tour' && <TourDialog />}
      {modal === 'journal' && <JournalDialog />}
      {modal === 'saveTpl' && <SaveTplDialog />}
      {modal === 'check' && <CheckPanel />}
      {modal === 'hydraulics' && <HydraulicsDialog />}
      {modal === 'house' && <HouseDialog />}
      {modal === 'annotation' && <AnnotationPanel />}
      {modal === 'wizard' && <Wizard />}
      <CatalogEditor />
      <Defs />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
