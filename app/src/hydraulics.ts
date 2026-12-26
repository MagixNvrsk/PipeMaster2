import type { Item, PumpModel, Route, Schema } from './types';
import { getDef } from './model';
import { plant, type Plant } from './sim';

export interface PumpCandidate {
  model: string;
  speed: number;
  hmaxM: number;
  qmaxM3h: number;
  headM: number;
  reservePct: number;
  note: string;
}

export interface HydroZone {
  zone: number;
  pump: string;
  pumpLabel: string;
  consumers: { id: string; label: string; type: string; loadKw: number }[];
  loadKw: number;
  dtK: number;
  flowLh: number;
  flowM3h: number;
  availableHeadKpa: number;
  requiredHeadKpa: number;
  pumpSpeed: number;
  candidates: PumpCandidate[];
}

export interface HydroSection {
  id: string;
  zone: number;
  label: string;
  dn: number;
  material: string;
  lengthM: number;
  flowLh: number;
  velocityMs: number;
  dropKpa: number;
}

export interface HydroResult {
  zones: HydroZone[];
  sections: HydroSection[];
  pumpModels: PumpModel[];
  message?: string;
}

export const DEFAULT_PUMP_MODELS: PumpModel[] = [
  { model: 'UPS 25-40', name: 'Grundfos UPS 25-40', speeds: [{ speed: 1, hmaxM: 2.0, qmaxM3h: 1.5 }, { speed: 2, hmaxM: 3.0, qmaxM3h: 2.5 }, { speed: 3, hmaxM: 4.0, qmaxM3h: 3.5 }] },
  { model: 'UPS 25-50', name: 'Grundfos UPS 25-50', speeds: [{ speed: 1, hmaxM: 2.5, qmaxM3h: 2.0 }, { speed: 2, hmaxM: 3.8, qmaxM3h: 3.0 }, { speed: 3, hmaxM: 5.0, qmaxM3h: 4.0 }] },
  { model: 'UPS 25-60', name: 'Grundfos UPS 25-60', speeds: [{ speed: 1, hmaxM: 3.0, qmaxM3h: 2.5 }, { speed: 2, hmaxM: 4.5, qmaxM3h: 3.5 }, { speed: 3, hmaxM: 6.0, qmaxM3h: 4.5 }] },
  { model: 'UPS 25-80', name: 'Grundfos UPS 25-80', speeds: [{ speed: 1, hmaxM: 4.0, qmaxM3h: 3.0 }, { speed: 2, hmaxM: 6.0, qmaxM3h: 4.5 }, { speed: 3, hmaxM: 8.0, qmaxM3h: 6.0 }] },
];

/** Расход по тепловой мощности: G = 0,86·P/Δt, л/ч. */
export const flowFromPower = (powerKw: number, dtK: number) => (0.86 * powerKw * 1000) / Math.max(1, dtK);

/** Скорость воды в трубе, м/с (по внутреннему диаметру ≈ Ду − 2·стенка). */
export function pipeVelocity(flowLh: number, dn: number): number {
  const d = Math.max(0.006, (dn - 4) / 1000);
  const q = flowLh / 1000 / 3600;
  return q / (Math.PI * d * d / 4);
}

/** Линейные потери давления, кПа (упрощённо Дарси–Вейсбах, λ≈0,03 + местные 30 %). */
export function pipePressureDrop(flowLh: number, dn: number, lengthM: number): number {
  const v = pipeVelocity(flowLh, dn);
  const d = Math.max(0.006, (dn - 4) / 1000);
  const rho = 970;
  const lambda = 0.03;
  const dp = lambda * (lengthM / d) * (rho * v * v / 2) * 1.3;
  return dp / 1000;
}

export function pumpModels(dict: Record<string, Item>): PumpModel[] {
  const pump = dict['pump_circulation'];
  const sc = pump?.speedCurves;
  if (Array.isArray(sc) && sc.length) {
    if (sc[0]?.speeds) return sc as PumpModel[];
    return [{ model: 'Pump', name: pump?.name, speeds: sc }];
  }
  return DEFAULT_PUMP_MODELS;
}

/** Кривая напора насоса: H(Q) = hmax·(1 − Q/qmax) для выбранной скорости. */
export function pumpHead(model: PumpModel, speed: number, flowM3h: number): number {
  const curve = model.speeds.find((s) => s.speed === speed) || model.speeds[model.speeds.length - 1];
  if (!curve) return 0;
  return Math.max(0, curve.hmaxM * (1 - flowM3h / Math.max(0.01, curve.qmaxM3h)));
}

/** Подбор насосов: Q ≤ 0,85·qmax, H ≥ 1,15·H_req; первая строка — минимально достаточный. */
export function selectPumpCandidates(flowM3h: number, requiredHeadM: number, models: PumpModel[]): PumpCandidate[] {
  const out: PumpCandidate[] = [];
  for (const model of models) {
    for (const sp of model.speeds) {
      if (flowM3h > 0.85 * sp.qmaxM3h) continue;
      const head = pumpHead(model, sp.speed, flowM3h);
      if (head < 1.15 * requiredHeadM) continue;
      out.push({
        model: model.model,
        speed: sp.speed,
        hmaxM: sp.hmaxM,
        qmaxM3h: sp.qmaxM3h,
        headM: Math.round(head * 100) / 100,
        reservePct: Math.round(((head - requiredHeadM) / Math.max(0.01, requiredHeadM)) * 100),
        note: 'минимально достаточный',
      });
    }
  }
  out.sort((a, b) => a.headM - b.headM || a.hmaxM - b.hmaxM);
  if (out.length) out[0].note = 'минимально достаточный';
  return out;
}

export function computeHydraulics(doc: Schema, dict: Record<string, Item>, pl: Plant, routes: Route[]): HydroResult {
  const models = pumpModels(dict);
  const zonesOut: HydroZone[] = [];
  if (!pl.pumps.length) {
    return { zones: [], sections: [], pumpModels: models, message: 'В схеме нет циркуляционных насосов — гидравлический расчёт недоступен.' };
  }
  const consumers = doc.elements.filter((e) => {
    const roles = getDef(e, dict)?.roles || [];
    return roles.includes('radiator') || roles.includes('loop') || roles.includes('exchanger') || roles.includes('basin');
  });
  const pumpZones = [...new Set(pl.pumps.map((p, i) => pl.zones[p.id] || i + 1))];
  /** ручная длина трубы (link.lengthM), иначе длина по трассе */
  const effLen = (r: Route) => (r.l.lengthM && r.l.lengthM > 0 ? r.l.lengthM : r.length);
  for (const zone of pumpZones) {
    const pump = pl.pumps.find((p, i) => (pl.zones[p.id] || i + 1) === zone)!;
    const list = consumers.filter((c) => pl.zones[c.id] === zone);
    const loadKw = list.reduce((s, c) => s + (c.load || 0), 0) || 1;
    const hasLoop = list.some((c) => (getDef(c, dict)?.roles || []).includes('loop'));
    const dtK = hasLoop ? 10 : zone === 2 ? 10 : 15;
    const flowLh = Math.round(flowFromPower(loadKw, dtK));
    const flowM3h = flowLh / 1000;
    const dn = pump.dn || 25;
    const availableHeadKpa = pump.dP_kPa || getDef(pump, dict)?.params?.dP_kPa || 32;
    // потери: магистраль 30 м + ветки; оцениваем по скоростям
    const zoneRoutes = routes.filter((r) => (r.zone || 0) === zone);
    const totalLen = zoneRoutes.reduce((s, r) => s + effLen(r), 0);
    const drop =
      (totalLen > 0 ? pipePressureDrop(flowLh, dn, Math.max(1, totalLen * 0.5)) : pipePressureDrop(flowLh, dn, 30)) +
      list.reduce((s, c) => s + pipePressureDrop(flowLh / Math.max(1, list.length), getDef(c, dict)?.params?.dn || 16, 25), 0);
    const requiredHeadKpa = Math.round(drop * 1.15);
    const requiredHeadM = (requiredHeadKpa * 1000) / (970 * 9.81);
    const candidates = selectPumpCandidates(flowM3h, requiredHeadM, models);
    zonesOut.push({
      zone,
      pump: pump.id,
      pumpLabel: pump.label,
      consumers: list.map((c) => ({ id: c.id, label: c.label, type: c.type, loadKw: c.load || 0 })),
      loadKw: Math.round(loadKw * 100) / 100,
      dtK,
      flowLh,
      flowM3h: Math.round(flowM3h * 1000) / 1000,
      availableHeadKpa,
      requiredHeadKpa,
      pumpSpeed: pl.model.pumpSpeed,
      candidates,
    });
  }
  const sections: HydroSection[] = routes.map((r) => {
    const zone = r.zone || 0;
    const zoneInfo = zonesOut.find((z) => z.zone === zone);
    const flowLh = zoneInfo ? zoneInfo.flowLh : 0;
    const dn = r.l.dn;
    const len = effLen(r);
    return {
      id: r.l.id,
      zone,
      label: `${r.l.a.el} → ${r.l.b.el}`,
      dn,
      material: r.l.material,
      lengthM: Math.round(len * 10) / 10,
      flowLh,
      velocityMs: Math.round(pipeVelocity(flowLh, dn) * 100) / 100,
      dropKpa: Math.round(pipePressureDrop(flowLh, dn, Math.max(0.1, len)) * 100) / 100,
    };
  });
  return { zones: zonesOut, sections, pumpModels: models };
}

export function simulPlantForHydro(doc: Schema, dict: Record<string, Item>, cfg: any) {
  return plant(doc, dict, cfg);
}
