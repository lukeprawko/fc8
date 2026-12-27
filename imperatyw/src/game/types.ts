// Model danych gry. Stan jest zwyklym JSON-em: ten sam format trafia do IndexedDB i do Supabase.

export type Terrain = 'plains' | 'forest' | 'hills' | 'mountains' | 'desert' | 'steppe' | 'savanna' | 'jungle' | 'tundra' | 'marsh';
export type Era = 'medieval' | 'greatwar' | 'ww2' | 'modern';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Government = 'democracy' | 'monarchy' | 'constitutional' | 'autocracy' | 'communism' | 'fascism' | 'theocracy' | 'tribal' | 'merchant';

/** Kolejnosc jednostek w Army.u */
export const UNITS = ['inf', 'tank', 'art', 'spec', 'navy', 'air'] as const;
export type UnitKind = (typeof UNITS)[number];
export type Units = [number, number, number, number, number, number];

/** Kolejnosc budynkow w masce prowincji (3 bity na budynek) */
export const BUILDINGS = ['farm', 'factory', 'port', 'barracks', 'infra', 'admin', 'fort'] as const;
export type BuildingKind = (typeof BUILDINGS)[number];

export const TECHS = ['eco', 'mil', 'adm', 'nav'] as const;
export type TechKind = (typeof TECHS)[number];

export const POLICIES = ['normal', 'invest', 'pacify', 'levy'] as const;
export type Policy = (typeof POLICIES)[number];

export interface ProvinceMeta {
  n: string; x: number; y: number; r: number;
  c?: string; t?: Terrain; a?: number; p?: number; d?: number; cont?: string;
  lon?: number; lat?: number; cut?: string[]; a1?: string; cx?: number; cy?: number;
  adj: number[];
}
export interface WorldMeta {
  width: number; height: number; land: number;
  provinces: ProvinceMeta[];
  straits: [number, number][];
  canals: { n: string; a: number; b: number; y: number }[];
  countries: Record<string, { n: string; iso: string; pop: number; gdp: number; cont: string; sub: string; sov: string; cap: number }>;
}

export interface ScenarioCountry {
  tag: string; name: string; color: string; flag: string; cap: number; gov: Government;
  tech: [number, number, number, number]; mil: number; agg: number; major?: boolean;
}
export type ScriptEffect =
  | { k: 'annex'; by: string; who: string }
  | { k: 'cede'; from: string; to: string; provs: number[] }
  | { k: 'war'; a: string; d: string }
  | { k: 'ally'; a: string; b: string }
  | { k: 'rel'; a: string; b: string; v: number };
export interface ScriptEvent {
  id: string; date: [number, number, number]; title: string; text: string;
  /** Panstwo, ktore podejmuje decyzje (gracz dostaje wybor, AI wykonuje). */
  actor: string; needs: string[]; effects: ScriptEffect[];
}
export interface Scenario {
  id: string; name: string; subtitle: string; desc: string; era: Era;
  start: [number, number, number]; turnDays: number; incomeScale: number; aggression: number; canCustomize: boolean;
  countries: ScenarioCountry[];
  owner: number[]; core: number[]; pop: number[]; dev: number[];
  alliances: [string, string][]; naps: [string, string][]; wars: { a: string[]; d: string[]; name: string }[];
  relations: [string, string, number][];
  script: ScriptEvent[];
  /** Prowincje okupowane na starcie: [prowincja, indeks panstwa]. */
  occ?: [number, number][];
}

export interface Rules {
  difficulty: Difficulty; events: boolean; customize: boolean;
  /** 'none' - bez konca; 'domination' - procent ladu; 'turns' - limit tur */
  victory: 'none' | 'domination' | 'turns'; victoryValue: number;
}

export interface Budget { tax: number; research: number; invest: number; welfare: number }

export interface Country {
  tag: string; name: string; color: string; flag: string; cap: number; gov: Government;
  /** true gdy krajem steruje czlowiek */
  human: boolean; alive: boolean;
  gold: number; mp: number; budget: Budget;
  tech: [number, number, number, number]; focus: number; rp: number;
  stab: number; infamy: number; exhaustion: number; agg: number;
  improve: number[]; // indeksy panstw, z ktorymi poprawia relacje
  debt: number; // tury z rzedu z ujemnym budzetem
  last: { inc: number; exp: number; army: number; admin: number; bld: number; res: number; inv: number; wel: number; trade: number };
  ai?: { target?: number; since?: number; ult?: number };
}

export interface Army {
  id: number; c: number; p: number; u: Units; m: number; x: number;
  /** pozostala trasa (kolejne prowincje) */
  path: number[]; left?: number; name?: string;
}
/** acc: bit 1 - mniejszy indeks wpuszcza wiekszego, bit 2 - odwrotnie; cb: kto ma casus belli i do kiedy */
export interface Rel { o: number; al?: 1; nap?: number; truce?: number; acc?: number; cb?: [number, number] }
export interface War { id: number; a: number[]; d: number[]; start: number; sa: number; sd: number; name: string }

export type OfferKind = 'alliance' | 'nap' | 'access' | 'peace' | 'trade' | 'ultimatum' | 'call';
export interface Terms { give?: number[]; take?: number[]; gold?: number /* >0: proponujacy placi */; war?: number }
export interface Offer { id: number; from: number; to: number; kind: OfferKind; terms: Terms; turn: number }

export interface Construction { p: number; b: number; left: number; c: number }
export interface Recruit { p: number; u: number; n: number; left: number; c: number }
export interface PendingEvent { id: number; c: number; key: string; title: string; text: string; options: string[]; turn: number; data?: number }

export type LogKind = 'war' | 'peace' | 'battle' | 'diplo' | 'econ' | 'event' | 'conquest' | 'system';
export interface LogEntry { t: number; k: LogKind; m: string; /** panstwa ktorych dotyczy */ c: number[]; p?: number }

export interface GameState {
  v: 1; scenario: string; era: Era; turn: number; day: number; turnDays: number; seed: number; rules: Rules;
  incomeScale: number; aggression: number;
  countries: Country[];
  owner: number[]; ctrl: number[]; core: number[];
  pop: number[]; dev: number[]; stab: number[]; bld: number[]; policy: Record<number, number>;
  siege: Record<number, [number, number]>; // prowincja -> [panstwo, postep]
  armies: Army[]; build: Construction[]; recruit: Recruit[];
  rel: Record<string, Rel>; wars: War[]; offers: Offer[]; events: PendingEvent[];
  log: LogEntry[]; script: string[]; nextId: number;
  hist: { t: number; top: [number, number, number, number][] }[]; // [panstwo, prowincje, dochod, sila]
  over?: { winner: number; reason: string };
}

export type Command =
  | { t: 'budget'; tax?: number; research?: number; invest?: number; welfare?: number }
  | { t: 'focus'; tech: number }
  | { t: 'gov'; gov: Government }
  | { t: 'custom'; name?: string; color?: string; flag?: string }
  | { t: 'build'; p: number; b: number }
  | { t: 'cancelBuild'; p: number }
  | { t: 'policy'; p: number; v: number }
  | { t: 'recruit'; p: number; u: number; n: number }
  | { t: 'move'; a: number; to: number }
  | { t: 'halt'; a: number }
  | { t: 'merge'; a: number[] }
  | { t: 'split'; a: number; u: Units }
  | { t: 'disband'; a: number }
  | { t: 'rename'; a: number; name: string }
  | { t: 'war'; c: number }
  | { t: 'offer'; kind: OfferKind; c: number; terms?: Terms }
  | { t: 'respond'; id: number; yes: boolean }
  | { t: 'break'; what: 'alliance' | 'nap' | 'access'; c: number }
  | { t: 'improve'; c: number; on: boolean }
  | { t: 'event'; id: number; opt: number };

export type Result = { ok: true } | { ok: false; error: string };
