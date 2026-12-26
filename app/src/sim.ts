import type { Item, Library, Part, Room, Schema } from './types';
import { clamp, getDef } from './model';

export interface PlantRoom extends Room {
  capacity: number;
}
export interface Plant {
  boiler?: Part;
  sources: { part: Part; gas: boolean; supplied: boolean; power: number }[];
  pumps: Part[];
  valves: Part[];
  valve?: Part;
  zones: Record<string, number>;
  connected: Set<string>;
  vent?: Part;
  tank?: Part;
  volume: number;
  roomCount: number;
  rooms: PlantRoom[];
  flows: number[];
  model: Library['model'];
  power: number;
}

export interface SimState {
  time: number;
  supply: number;
  ret: number;
  dhw: number;
  pressure: number;
  fires: boolean;
  temps: Record<string, number>;
  events: Record<string, number>;
  switches: Record<string, boolean>;
  feed: boolean;
  trip: string;
  log: { t: number; text: string; level: 'info' | 'warn' | 'error'; el?: string }[];
  graph: number[];
  noflow?: number;
  pendingFeed?: number;
}

export interface SimView {
  blackout: boolean;
  gasCut: boolean;
  cutGas: boolean;
  burners: Map<string, { rate: number; gas: number }>;
  capacity: number;
  factors: number[];
  flow: number;
  flows: number[];
  frost: number;
  load: number;
  firing: boolean;
  modulation: number;
  gas: number;
  power: number;
  alarm: string;
  draw: boolean;
  tankOpen: boolean;
  inletOpen: boolean;
  enabled: boolean;
  price: number;
  heat: number;
}

export const hasEvent = (s: SimState, id: string) => s.events[id] != null;
export const isOn = (s: SimState, part: Part) => s.switches[part.id] ?? !part.closed;

export function appendLog(s: SimState, text: string, level: 'info' | 'warn' | 'error' = 'info', el?: string): SimState {
  return { ...s, log: [{ t: s.time, text, level, el }, ...s.log].slice(0, 200) };
}

/** Построение модели котельной по схеме (роли, связи, профиль дома). */
export function plant(doc: Schema, dict: Record<string, Item>, cfg: Library, roomsArg?: Room[], modelOverride?: Partial<Library['model']>): Plant {
  const rolesOf = (p: Part) => getDef(p, dict)?.roles || [];
  const byRole = (role: string) => doc.elements.filter((e) => rolesOf(e).includes(role));
  const boilers = byRole('boiler');
  const boiler = boilers[0];
  const pumps = byRole('pump');
  const valves = byRole('valve');
  const conns = [...doc.links, ...doc.joints];
  const model = { ...cfg.model, ...(modelOverride || {}) } as Library['model'];
  const roomsCfg: Room[] = roomsArg && roomsArg.length ? roomsArg : cfg.rooms;

  const sources = boilers.map((b) => {
    const gp = getDef(b, dict)?.ports.find((p) => p.k === 'gas');
    const supplied =
      !gp ||
      conns.some((c) => (c.a.el === b.id && c.a.port === gp.id) || (c.b.el === b.id && c.b.port === gp.id));
    return { part: b, gas: !!gp, supplied, power: Math.max(0, b.load) };
  });

  const byEl = new Map(doc.elements.map((e) => [e.id, e]));
  const adj = new Map<string, string[]>();
  for (const e of doc.elements) adj.set(e.id, []);
  for (const c of conns) {
    adj.get(c.a.el)?.push(c.b.el);
    adj.get(c.b.el)?.push(c.a.el);
  }
  // «связанные» элементы — от котлов и насосов
  const seed = new Set([...boilers.map((b) => b.id), ...pumps.map((p) => p.id)]);
  const connected = new Set(seed);
  let frontier = [...seed];
  while (frontier.length) {
    const next: string[] = [];
    for (const id of frontier) for (const n of adj.get(id) || []) if (!connected.has(n)) { connected.add(n); next.push(n); }
    frontier = next;
  }

  const zones: Record<string, number> = {};
  const queue: Part[] = [];
  pumps.forEach((p, i) => {
    const z = p.zone || i + 1;
    zones[p.id] = z;
    queue.push(p);
  });
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    for (const nid of adj.get(cur.id) || []) {
      const n = byEl.get(nid);
      if (!n || zones[nid]) continue;
      const rs = rolesOf(n);
      if (rs.includes('boiler') || rs.includes('separator') || (rs.includes('manifold') && !rs.includes('mixer'))) continue;
      zones[nid] = zones[cur.id];
      queue.push(n);
    }
  }
  for (const e of doc.elements) if (e.zone && !zones[e.id]) zones[e.id] = e.zone;

  const consumers = [...byRole('radiator'), ...byRole('loop')];
  const rooms: PlantRoom[] = roomsCfg.map((r) => {
    const list = consumers.filter((c) => c.roomId === r.id && connected.has(c.id));
    return { ...r, zone: zones[list[0]?.id] || r.zone, capacity: list.reduce((s, c) => s + (c.load || 0), 0) };
  });

  const flows = Array.from({ length: Math.max(cfg.flows.length, pumps.length) }, (_, i) => cfg.flows[i] || cfg.flows[0]);
  const valve = valves.find((v) => zones[v.id] === 1);
  const vent = byRole('vent').find((v) => connected.has(v.id));
  const tank = byRole('tank')[0];
  const volume = (tank && getDef(tank, dict)?.params?.volume) || model.volume;
  const roomCount = new Set(doc.elements.filter((e) => e.roomId).map((e) => e.roomId)).size;

  return { boiler, sources, pumps, valves, valve, zones, connected, vent, tank, volume, roomCount, rooms, flows, model, power: Math.max(0, boiler?.load || model.power) };
}

export function initialSim(pl: Plant): SimState {
  const m = pl.model;
  const sim: SimState = {
    time: 0,
    supply: pl.boiler ? m.target - 1.6 : 20,
    ret: pl.boiler ? m.return - 1.4 : 20,
    dhw: m.dhw,
    pressure: m.pressure,
    fires: true,
    temps: Object.fromEntries(pl.rooms.map((r) => [r.id, r.target])),
    events: {},
    switches: {},
    feed: false,
    trip: '',
    log: [],
    graph: [],
  };
  return appendLog(sim, 'Система подготовлена к запуску', 'info', pl.boiler?.id);
}

/** Расчётный срез состояния (расходы, мощность, газ, аварии). */
export function read(sim: SimState, pl: Plant): SimView {
  const m = pl.model;
  const blackout = hasEvent(sim, 'power');
  const gasCut = hasEvent(sim, 'gas');
  const boilerPart = pl.boiler;
  const boilerOn = !!boilerPart && isOn(sim, boilerPart);
  const zoneOpen = (z: number) =>
    !pl.valves.some(
      (v) =>
        (pl.zones[v.id] === z || (!pl.zones[v.id] && v.medium && v.medium !== 'cold' && pl.connected.has(v.id))) &&
        !isOn(sim, v),
    ) && !(z === 0 && pl.valve && !isOn(sim, pl.valve));

  const airOn = hasEvent(sim, 'air');
  const pumpEvent = hasEvent(sim, 'pump');
  // Все массивы — по номерам зон (индекс = зона − 1), иначе при числе насосов меньше числа зон получался NaN.
  const maxZones = Math.max(
    1,
    pl.flows.length,
    pl.pumps.length,
    ...pl.pumps.map((p, i) => pl.zones[p.id] || i + 1),
  );
  const factors = Array.from({ length: maxZones }, (_, zi) => {
    const z = zi + 1;
    const pumpsZ = pl.pumps.filter((p, i) => (pl.zones[p.id] || i + 1) === z);
    const pumpOk = pumpsZ.some((p) => isOn(sim, p) && !(pumpEvent && pl.pumps.indexOf(p) === 0) && pl.connected.has(p.id));
    const open = zoneOpen(z);
    if (!pumpOk || !open || blackout) return 0;
    if (airOn && z === 1) return m.airFlow;
    return 1;
  });
  const flows = factors.map((f, zi) => {
    const z = zi + 1;
    return pl.pumps
      .filter((p, i) => (pl.zones[p.id] || i + 1) === z && isOn(sim, p) && !(pumpEvent && i === 0))
      .reduce((s, p) => s + (p.flux || 0), 0) * f;
  });
  const flow = flows.reduce((a, b) => a + b, 0);
  const tankOpen = !!pl.tank && !pl.valves.some((v) => (pl.zones[v.id] === 4 || v.medium === 'return' && v.zone === 4) && false ? false : v.zone === 4 && !isOn(sim, v));
  const inletOpen = !pl.valves.some((v) => v.medium === 'cold' && !isOn(sim, v)) && !(pl.valves.some((v) => v.zone === 0 && v.medium === 'return' && !isOn(sim, v)));
  const frost = hasEvent(sim, 'cold') ? m.frostFactor : 1;
  const load = m.load * frost;
  const draw = hasEvent(sim, 'dhw') && inletOpen && !!pl.tank;
  const enabled = boilerOn && !blackout && !sim.trip;
  const firing = enabled && sim.fires && !gasCut;
  const capacity = pl.power || m.power;
  const demand = Math.max(0, load + (draw && tankOpen ? 5 : 0) + Math.max(0, m.target - sim.supply - m.hysteresis) * 0.44);
  const modulation = firing ? clamp(demand / capacity, 0.12, 1) : 0;
  const burners = new Map<string, { rate: number; gas: number }>();
  for (const s of pl.sources) {
    burners.set(s.part.id, { rate: modulation, gas: s.gas && firing ? (m.gas * modulation * s.power) / Math.max(0.1, m.load) : 0 });
  }
  const power = capacity * modulation;
  const gas = [...burners.values()].reduce((s, b) => s + b.gas, 0);
  const alarm =
    sim.trip ||
    (blackout && 'Нет питания') ||
    (gasCut && 'Нет газа') ||
    (!flow && firing && 'Нет циркуляции') ||
    (hasEvent(sim, 'leak') && 'Утечка') ||
    (pumpEvent && factors.every((f) => f === 0) && 'Насос остановлен') ||
    (hasEvent(sim, 'valve') && 'Кран закрыт') ||
    (airOn && 'Воздушная пробка') ||
    '';
  return {
    blackout,
    gasCut,
    cutGas: gasCut,
    burners,
    capacity,
    factors,
    flow,
    flows,
    frost,
    load,
    firing,
    modulation,
    gas,
    power,
    alarm,
    draw,
    tankOpen,
    inletOpen,
    enabled,
    price: gas * m.price,
    heat: clamp((sim.supply - 20) / Math.max(1, m.target - 20), 0, 1),
  };
}

/** Шаг модельного времени dt = 1 с. */
export function tick(sim: SimState, pl: Plant): SimState {
  const view = read(sim, pl);
  const m = pl.model;
  let next: SimState = { ...sim, time: sim.time + 1, temps: { ...sim.temps }, events: { ...sim.events } };

  if (hasEvent(sim, 'leak') && !(sim.pendingFeed && view.inletOpen)) {
    next.pressure = Math.max(0, Math.round((sim.pressure - m.leakRate) * 100) / 100);
  } else if (sim.pendingFeed && view.inletOpen) {
    next.pressure = Math.min(m.pressure, Math.round((sim.pressure + 0.05) * 100) / 100);
    if (next.pressure >= m.pressure - 0.02) next.pendingFeed = 0;
  }
  if (next.pressure < 0.9 && !next.trip) {
    next.trip = 'Низкое давление';
    next = appendLog(next, 'Блокировка котла: давление ниже 0,9 бар', 'error', pl.boiler?.id);
  }

  if (view.firing) {
    if (view.flow > 0) {
      next.supply += (m.target - sim.supply) * 0.047 + (view.draw && view.tankOpen ? -0.07 : 0);
      next.noflow = 0;
    } else {
      next.supply += 0.83;
      next.noflow = (sim.noflow || 0) + 1;
    }
    if (next.supply > 90 && !next.trip) {
      next.trip = 'Перегрев';
      next = appendLog(next, 'Перегрев свыше 90 °C. Защита отключила горелку', 'error', pl.boiler?.id);
    }
    if (!next.trip && next.supply > m.target + m.hysteresis && view.flow) next.fires = false;
    if (!next.trip && (next.noflow || 0) > 15) {
      next.trip = 'Нет циркуляции';
      next = appendLog(next, 'Аварийный останов: нет циркуляции более 15 с', 'error', pl.boiler?.id);
    }
  } else {
    next.supply += (20 - sim.supply) * (view.flow ? 0.0038 : 0.002);
    if (next.supply <= m.target - m.hysteresis && !next.trip) next.fires = true;
  }
  next.ret += ((view.flow ? Math.max(20, next.supply - (m.target - m.return)) : 20) - sim.ret) * (view.flow ? 0.095 : 0.004);

  const heatingTank = view.firing && view.flow > 0 && view.tankOpen;
  if (pl.tank) {
    next.dhw +=
      ((heatingTank ? Math.min(m.dhw, next.supply - 4) : 20) - sim.dhw) * (heatingTank ? 0.002 : 0.0002) -
      (view.draw ? ((sim.dhw - 10) * m.drawRate) / 60 / Math.max(1, pl.volume) : 0);
  }
  for (const room of pl.rooms) {
    const T = sim.temps[room.id] ?? room.target;
    const C = room.area * m.heatCapacity;
    const loss = 1000 * room.load * view.frost * Math.max(0, (T + 15) / (room.target + 15));
    const supplyW =
      room.capacity > 0 && view.flow
        ? 1000 *
          Math.max(0, room.capacity * view.frost + (room.target - T) * 1.4) *
          (view.factors[Math.max(0, room.zone - 1)] ?? 0) *
          view.heat *
          Math.min(1, (view.capacity || m.power) / Math.max(0.1, view.load))
        : 0;
    next.temps[room.id] = T + (supplyW - loss) / (3600 * Math.max(1, C));
  }

  if (hasEvent(sim, 'air') && pl.vent && next.time - sim.events.air >= m.purgeSeconds) {
    delete next.events.air;
    next = appendLog(next, 'Автовоздушник удалил пробку', 'info', pl.vent.id);
  }
  if (hasEvent(sim, 'dhw') && next.time - sim.events.dhw >= m.drawSeconds) {
    delete next.events.dhw;
    next = appendLog(next, 'Разбор ГВС завершён', 'info', pl.tank?.id);
  }
  if (next.time % 3 === 0) next.graph = [...sim.graph.slice(-89), view.power];
  return next;
}

export function scenarioName(pl: Plant, cfg: Library, id: string) {
  return cfg.scenarios.find((s) => s.id === id)?.name || id;
}

/** Включить/отменить сценарий неисправности. */
export function toggleScenario(sim: SimState, pl: Plant, cfg: Library, id: string): SimState {
  const events = { ...sim.events };
  const on = !hasEvent(sim, id);
  if (on) events[id] = sim.time;
  else delete events[id];
  const target =
    id === 'pump' ? pl.pumps[0] : id === 'air' ? pl.vent : id === 'valve' ? pl.valves.find((v) => pl.zones[v.id] === 1) : id === 'dhw' ? pl.tank : pl.boiler;
  return appendLog(
    { ...sim, events },
    scenarioName(pl, cfg, id) + (on ? ' · включено' : ' · отменено'),
    on ? 'warn' : 'info',
    target?.id,
  );
}

export function toggleEquipment(sim: SimState, part: Part): SimState {
  const on = !isOn(sim, part);
  return appendLog(
    { ...sim, switches: { ...sim.switches, [part.id]: on } },
    `${part.label}: ${on ? 'вкл.' : 'выкл.'}`,
    on ? 'info' : 'warn',
    part.id,
  );
}

/** Включить подпитку (для сценария утечки). */
export function setFeed(sim: SimState, on: boolean): SimState {
  return { ...sim, pendingFeed: on ? 1 : 0 };
}

/** Температурный цвет потока (20…70 °C). */
export function tempColor(t: number): string {
  const o = clamp((t - 20) / 50, 0, 1);
  const a = o < 0.5 ? [54, 145, 249] : [255, 195, 66];
  const b = o < 0.5 ? [255, 195, 66] : [249, 80, 74];
  const f = o < 0.5 ? o * 2 : o * 2 - 1;
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`;
}
