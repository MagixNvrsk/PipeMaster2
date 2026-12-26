export type Pt = { x: number; y: number };

export interface Port {
  id: string;
  k: string;
  x: number;
  y: number;
  opt?: boolean;
  role?: string;
}
export interface Shape {
  type: 'rect' | 'circle' | 'ellipse' | 'line' | 'path' | 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  fill?: string;
  stroke?: string;
  sw?: number;
  opacity?: number;
  rx?: number;
  d?: string;
  text?: string;
  label?: string;
  size?: number;
  vw?: number;
  vh?: number;
  reverse?: boolean;
  bold?: boolean;
  anchor?: string;
  [k: string]: any;
}
export interface Item {
  id: string;
  pos?: number;
  name: string;
  category: string;
  cls: string;
  w: number;
  h: number;
  shapes: Shape[];
  ports: Port[];
  roles: string[];
  params: Record<string, any>;
  note: string;
  hidden: boolean;
  alternatives?: string[];
  speedCurves?: any;
}
export interface Part {
  id: string;
  type: string;
  x: number;
  y: number;
  rot: number;
  label: string;
  dn: number;
  load: number;
  loopLen: number;
  loopStep: number;
  flux: number;
  roomId: string;
  closed: boolean;
  dP_kPa: number;
  zone?: number;
  medium?: string;
  locked?: boolean;
  original?: Item;
}
export interface LinkEnd {
  el: string;
  port: string;
}
export interface Link {
  id: string;
  a: LinkEnd;
  b: LinkEnd;
  dn: number;
  material: string;
  dir?: number;
  plan?: Pt[];
  /** ручная длина трубы для гидравлики, м (0/не задано — по трассе 2 мм/px) */
  lengthM?: number;
  k?: string;
  zone?: number;
  locked?: boolean;
}
export interface Joint {
  id: string;
  a: LinkEnd;
  b: LinkEnd;
}
export interface Note {
  id: string;
  x: number;
  y: number;
  text: string;
}
export interface Settings {
  grid: number;
  snap: boolean;
  liveRoutes: boolean;
  speed: number;
  hidden: string[];
  locked: string[];
}
export interface Schema {
  v: 1;
  elements: Part[];
  links: Link[];
  joints: Joint[];
  notes?: Note[];
  settings: Settings;
}
export interface Project {
  id: string;
  name: string;
  doc: Schema;
  live?: boolean;
}
export interface Workspace {
  active: string;
  projects: Project[];
  catalog: Item[] | null;
  stamp: number;
  theme: 'dark' | 'light';
}
export interface Room {
  id: string;
  name: string;
  zone: number;
  area: number;
  target: number;
  load: number;
}
export interface MediaDef {
  id: string;
  name: string;
  color: string;
}
export interface RuleDef {
  id: string;
  name: string;
  category: string;
  severity: 'error' | 'warn' | 'note' | 'info';
  kind: 'presence' | 'count' | 'order' | 'info';
  text: string;
  okText?: string;
  failText?: string;
  types?: string[];
  typePrefix?: string;
  minTypes?: string[];
  minPrefix?: string;
  anchor?: string;
  anchorTypes?: string[];
  upstream?: { within: number; types: string[]; mode?: string };
  downstream?: { within: number; types: string[]; mode?: string };
  sequence?: { within: number; types: string[][] }[];
  allowSkipRoles?: string[];
  allowSkipTypes?: string[];
  [k: string]: any;
}
export interface Library {
  categories: { id: string; name: string }[];
  flows: number[];
  layers: { id: string; name: string }[];
  materials: string[];
  media: MediaDef[];
  model: Record<string, number>;
  roles: Record<string, string>;
  rooms: Room[];
  scenarios: { id: string; name: string; detail: string }[];
  settings: Settings;
  shortcuts: { keys?: string; k?: string; title?: string; text?: string; name?: string }[];
  speeds: number[];
  templates: {
    id: string;
    mode?: string;
    name: string;
    description: string;
    rads?: number;
    loops?: number;
    rads2?: number;
    boiler?: string;
    doc: Schema;
  }[];
  tour: { title?: string; text?: string }[];
  catalog: Item[];
  rules?: RuleDef[];
}
export interface TemplateDef {
  id: string;
  mode?: string;
  name: string;
  description?: string;
  rads?: number;
  loops?: number;
  rads2?: number;
  boiler?: string;
  doc: Schema;
}
export interface Issue {
  id: string;
  code: string;
  level: 'error' | 'warn';
  message: string;
  where?: string[];
  target?: { kind: 'el' | 'link' | 'joint'; id: string };
}
export interface Route {
  l: Link;
  k: string;
  zone: number;
  pts: Pt[];
  failed: boolean;
  path: string;
  length: number;
}
export interface RuleResult {
  id: string;
  name: string;
  category: string;
  severity: string;
  kind: string;
  status: 'ok' | 'fail' | 'na' | 'info';
  text: string;
  where: string[];
}
export interface PumpModel {
  model: string;
  name?: string;
  speeds: { speed: number; hmaxM: number; qmaxM3h: number }[];
}
