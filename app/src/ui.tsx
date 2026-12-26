import React, { useEffect, useRef } from 'react';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import type { Item, Shape } from './types';
import { useApp } from './state';

export function Defs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="pm-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dce5ec" /><stop offset="0.45" stopColor="#93a2ad" /><stop offset="1" stopColor="#c8d3dc" />
        </linearGradient>
        <linearGradient id="pm-chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7fafc" /><stop offset="0.5" stopColor="#9fadb8" /><stop offset="1" stopColor="#e9eff4" />
        </linearGradient>
        <linearGradient id="pm-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" /><stop offset="0.55" stopColor="#c99a3c" /><stop offset="1" stopColor="#f2cf7a" />
        </linearGradient>
        <linearGradient id="pm-brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f5dc96" /><stop offset="0.6" stopColor="#a67c3a" /><stop offset="1" stopColor="#e2bf72" />
        </linearGradient>
        <linearGradient id="pm-graphite" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#56666f" /><stop offset="1" stopColor="#1f2a31" />
        </linearGradient>
        <linearGradient id="pm-iron" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#67757e" /><stop offset="1" stopColor="#2c363d" />
        </linearGradient>
        <linearGradient id="pm-tank" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbfdfe" /><stop offset="0.5" stopColor="#c8d2db" /><stop offset="1" stopColor="#9aa8b3" />
        </linearGradient>
        <linearGradient id="pm-white" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dce4e9" />
        </linearGradient>
        <linearGradient id="pm-bronze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2c08b" /><stop offset="1" stopColor="#7d5a2f" />
        </linearGradient>
        <linearGradient id="pm-fire" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe07a" /><stop offset="0.45" stopColor="#ff9a3c" /><stop offset="1" stopColor="#e2452f" />
        </linearGradient>
        <linearGradient id="pm-flame-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2bc" /><stop offset="0.55" stopColor="#ffc45a" /><stop offset="1" stopColor="#ff8a3d" />
        </linearGradient>
        <linearGradient id="pm-hot-rad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd2c9" /><stop offset="0.5" stopColor="#f07a6e" /><stop offset="1" stopColor="#c8453c" />
        </linearGradient>
        <linearGradient id="pm-blue-tank" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6f2fb" /><stop offset="0.5" stopColor="#a9c7dc" /><stop offset="1" stopColor="#6e93b0" />
        </linearGradient>
        <linearGradient id="pm-coil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7d8a8" /><stop offset="0.55" stopColor="#c38248" /><stop offset="1" stopColor="#8a5228" />
        </linearGradient>
        <linearGradient id="pm-porcelain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor="#eef2f5" /><stop offset="1" stopColor="#d6dde3" />
        </linearGradient>
        <linearGradient id="pm-pump" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7b8b95" /><stop offset="0.5" stopColor="#3f4d56" /><stop offset="1" stopColor="#222c33" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export interface FxState {
  live?: boolean;
  on?: boolean;
  mod?: number;
  spin?: number;
  paused?: boolean;
  temp?: number | null;
  handleColor?: string;
  level?: number;
}

export function ShapeView({ s, fx }: { s: Shape; fx?: FxState }) {
  let fill = s.fill ?? 'none';
  const stroke = s.stroke ?? 'none';
  const sw = s.sw ?? 0;
  let opacity = s.opacity ?? 1;
  let rotDeg = s.rot || 0;
  let sx = s.x, sy = s.y, swid = s.w, shei = s.h;
  let className: string | undefined;
  let style: React.CSSProperties | undefined;
  let label = s.text ?? s.label ?? '';
  const isLive = !!fx?.live;
  const isOnState = fx?.on !== false;
  if (s.fx === 'handle') {
    if (fx?.handleColor) fill = fx.handleColor;
    if (fx?.on === false) rotDeg += 90;
  } else if (s.fx === 'temp') {
    if (fx?.temp != null) label = `${Math.round(fx.temp)}°`;
  } else if (s.fx === 'fire') {
    opacity *= isLive && isOnState ? 0.4 + 0.6 * (fx?.mod || 0) : 0;
    if (isLive) className = 'fire';
  } else if (s.fx === 'lit') {
    opacity *= isLive && isOnState ? 1 : 0;
  } else if (s.fx === 'spin') {
    if (isLive && isOnState) { className = 'rotor'; style = { animationDuration: `${1.25 / (fx?.spin || 1)}s` }; }
  } else if (s.fx === 'coil') {
    if (isLive && !isOnState) opacity *= 0.47;
  } else if (s.fx === 'fill') {
    if (isLive) opacity *= 0.85;
  } else if (s.fx === 'level') {
    if (isLive && fx?.level != null) {
      const lv = Math.max(0.02, Math.min(1, fx.level));
      const nh = shei * lv;
      sy = s.y + (s.h - nh);
      shei = nh;
    }
  }
  if (className && fx?.paused) style = { ...style, animationPlayState: 'paused' };
  const rot = rotDeg ? `rotate(${rotDeg} ${s.x + s.w / 2} ${s.y + s.h / 2})` : undefined;
  const common = { fill, stroke, strokeWidth: sw, opacity, transform: rot, className, style };
  switch (s.type) {
    case 'rect':
      return <rect x={sx} y={sy} width={Math.max(0, swid)} height={Math.max(0, shei)} rx={s.rx ?? 0} {...common} />;
    case 'circle':
      return <circle cx={s.x + s.w / 2} cy={s.y + s.h / 2} r={Math.min(s.w, s.h) / 2} {...common} />;
    case 'ellipse':
      return <ellipse cx={s.x + s.w / 2} cy={s.y + s.h / 2} rx={s.w / 2} ry={s.h / 2} {...common} />;
    case 'line':
      return (
        <line x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h} stroke={stroke === 'none' ? 'currentColor' : stroke} strokeWidth={sw || 1} opacity={s.opacity} transform={rot} strokeLinecap="round" />
      );
    case 'path': {
      // Для path координаты d — в собственных единицах; смещение от перемещения задаётся translate (после rotate).
      const pathTf = [(s.x || s.y) ? `translate(${s.x} ${s.y})` : '', rot || ''].filter(Boolean).join(' ') || undefined;
      return <path d={s.d || ''} {...common} transform={pathTf} strokeLinecap="round" strokeLinejoin="round" />;
    }
    case 'text': {
      const anchor: 'start' | 'middle' | 'end' = s.anchor === 'end' ? 'end' : s.anchor === 'start' ? 'start' : 'middle';
      const tx = anchor === 'middle' ? s.x + s.w / 2 : anchor === 'end' ? s.x + s.w : s.x;
      const size = s.size ?? 11;
      return (
        <text x={tx} y={s.y + size} fontSize={size} fill={fill === 'none' ? 'currentColor' : fill} stroke={stroke === 'none' ? 'none' : stroke} strokeWidth={stroke === 'none' ? 0 : sw || 0.4} textAnchor={anchor} fontFamily="Inter, system-ui, sans-serif" fontWeight={s.bold ? 700 : 500} opacity={opacity} className={className} style={style}>
          {label}
        </text>
      );
    }
    default:
      return null;
  }
}

export function Artwork({ item, fx }: { item: Pick<Item, 'shapes'>; fx?: FxState }) {
  return <g>{item.shapes.map((s, i) => <ShapeView key={i} s={s} fx={fx} />)}</g>;
}

export function Preview({ item, width = 46, height = 46, ports = false, mediaColor }: { item: Pick<Item, 'w' | 'h' | 'shapes' | 'ports'>; width?: number; height?: number; ports?: boolean; mediaColor?: (k: string) => string }) {
  const pad = 8;
  return (
    <svg className="part-preview" width={width} height={height} viewBox={`${-pad} ${-pad} ${item.w + pad * 2} ${item.h + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <Artwork item={item} />
      {ports && item.ports.map((p) => (
        <circle key={p.id} cx={p.x} cy={p.y} r={Math.max(3.2, Math.min(item.w, item.h) * 0.025)} fill={mediaColor ? mediaColor(p.k) : '#8a99aa'} stroke="#0e151b" strokeWidth={1} />
      ))}
    </svg>
  );
}

export function Modal({ title, onClose, children, wide, footer, icon }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode; icon?: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    boxRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={boxRef}>
        <div className="modal-head">
          {icon}
          <strong>{title}</strong>
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} title="Закрыть" aria-label="Закрыть"><X size={17} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="9" fill="#ffffff22" stroke="#ffffff66" />
      <path d="M9 27V13h7a5 5 0 0 1 0 10h-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 13v14M24 20h7M31 20v7" fill="none" stroke="#d9ffe2" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={'toast ' + (t.kind === 'ok' ? '' : t.kind)}>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            {t.kind === 'ok' ? <CheckCircle2 size={15} /> : t.kind === 'warn' ? <AlertTriangle size={15} /> : <Info size={15} />}
            {t.text}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

export function Num({ label, value, onChange, min, max, step = 1, warn, disabled }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; warn?: string; disabled?: boolean }) {
  return (
    <label className={'field' + (warn ? ' bad' : '')}>
      <span>{label}{warn && <em className="warn" style={{ fontStyle: 'normal' }}>{warn}</em>}</span>
      <input type="number" value={Number.isFinite(value) ? value : 0} min={min} max={max} step={step} disabled={disabled} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(v); }} />
    </label>
  );
}
