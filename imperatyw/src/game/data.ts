import type { BuildingKind, Era, Government, Terrain, UnitKind } from './types.ts';

export interface UnitDef { atk: number; def: number; cost: number; upkeep: number; mp: number; siege: number; speed: number; turns: number; mil: number }
export const UNIT: Record<UnitKind, UnitDef> = {
  inf: { atk: 1.0, def: 1.45, cost: 5, upkeep: 0.1, mp: 1, siege: 0.6, speed: 1, turns: 1, mil: 0 },
  tank: { atk: 3.1, def: 1.9, cost: 22, upkeep: 0.42, mp: 1, siege: 0.5, speed: 1.6, turns: 2, mil: 5 },
  art: { atk: 2.5, def: 1.3, cost: 16, upkeep: 0.3, mp: 1, siege: 3, speed: 0.85, turns: 2, mil: 1 },
  spec: { atk: 2.6, def: 2.6, cost: 20, upkeep: 0.36, mp: 1, siege: 1, speed: 1.25, turns: 2, mil: 2 },
  navy: { atk: 5, def: 5, cost: 34, upkeep: 0.55, mp: 1, siege: 0, speed: 1, turns: 3, mil: 0 },
  air: { atk: 4.2, def: 1.4, cost: 36, upkeep: 0.65, mp: 0.5, siege: 1.2, speed: 1.6, turns: 3, mil: 6 },
};
/** W sredniowieczu miejsce czolgow zajmuje jazda. */
export const CAVALRY: UnitDef = { atk: 2.1, def: 1.1, cost: 11, upkeep: 0.22, mp: 1, siege: 0.1, speed: 1.6, turns: 1, mil: 0 };

const STD = { inf: 'Piechota', tank: 'Czołgi', art: 'Artyleria', spec: 'Jednostki specjalne', navy: 'Marynarka wojenna', air: 'Lotnictwo' };
export const UNIT_NAMES: Record<Era, Record<UnitKind, string>> = {
  medieval: { inf: 'Piechota', tank: 'Jazda', art: 'Bombardy', spec: 'Gwardia', navy: 'Flota wojenna', air: 'Lotnictwo' },
  greatwar: { ...STD, spec: 'Oddziały szturmowe' }, ww2: STD, modern: { ...STD, tank: 'Wojska pancerne' },
};

export interface BuildingDef { name: string; desc: string; cost: number; turns: number; upkeep: number }
export const BUILDING: Record<BuildingKind, BuildingDef> = {
  farm: { name: 'Farma', desc: 'Wzrost ludności +25% i dochód +4% na poziom', cost: 22, turns: 3, upkeep: 0.1 },
  factory: { name: 'Fabryka', desc: 'Dochód prowincji +14% na poziom i stały przychód', cost: 46, turns: 5, upkeep: 0.25 },
  port: { name: 'Port', desc: 'Handel morski, budowa floty i zaokrętowanie wojsk', cost: 34, turns: 4, upkeep: 0.2 },
  barracks: { name: 'Koszary', desc: 'Limit rekrutacji +8 na poziom, wojsko tańsze o 5%', cost: 28, turns: 3, upkeep: 0.2 },
  infra: { name: 'Infrastruktura', desc: 'Szybszy ruch wojsk, dochód +5% i rozwój na poziom', cost: 30, turns: 4, upkeep: 0.15 },
  admin: { name: 'Centrum administracyjne', desc: 'Stabilność prowincji i sąsiadów, mniejsze koszty administracji', cost: 52, turns: 5, upkeep: 0.3 },
  fort: { name: 'Umocnienia', desc: 'Dłuższe oblężenie, obrona +12% na poziom', cost: 40, turns: 4, upkeep: 0.2 },
};
export const MAX_LEVEL = 5;

export const TERRAIN: Record<Terrain, { name: string; def: number; move: number; tank: number; color: string }> = {
  plains: { name: 'Równina', def: 1, move: 1, tank: 1.1, color: '#7f9155' },
  steppe: { name: 'Step', def: 0.95, move: 0.95, tank: 1.15, color: '#a89f61' },
  savanna: { name: 'Sawanna', def: 1, move: 1.1, tank: 1, color: '#a8944c' },
  forest: { name: 'Las', def: 1.2, move: 1.3, tank: 0.8, color: '#4d6b45' },
  hills: { name: 'Wzgórza', def: 1.3, move: 1.4, tank: 0.8, color: '#8f7d55' },
  mountains: { name: 'Góry', def: 1.6, move: 1.9, tank: 0.5, color: '#7a6c62' },
  desert: { name: 'Pustynia', def: 1.05, move: 1.35, tank: 1, color: '#cbb27a' },
  jungle: { name: 'Dżungla', def: 1.35, move: 1.7, tank: 0.5, color: '#3d6440' },
  tundra: { name: 'Tundra', def: 1.15, move: 1.5, tank: 0.8, color: '#9aa39c' },
  marsh: { name: 'Bagna', def: 1.3, move: 1.7, tank: 0.5, color: '#5f7560' },
};

export interface GovDef { name: string; income: number; stab: number; research: number; mp: number; war: number }
export const GOV: Record<Government, GovDef> = {
  democracy: { name: 'Demokracja', income: 1.08, stab: 6, research: 1.15, mp: 0.8, war: 1.5 },
  constitutional: { name: 'Monarchia konstytucyjna', income: 1.05, stab: 6, research: 1.08, mp: 0.9, war: 1.2 },
  monarchy: { name: 'Monarchia', income: 1, stab: 4, research: 1, mp: 1, war: 1 },
  autocracy: { name: 'Autokracja', income: 0.97, stab: 2, research: 0.95, mp: 1.15, war: 0.8 },
  communism: { name: 'Państwo komunistyczne', income: 0.95, stab: 3, research: 1, mp: 1.3, war: 0.8 },
  fascism: { name: 'Państwo faszystowskie', income: 1, stab: 1, research: 1, mp: 1.3, war: 0.6 },
  theocracy: { name: 'Teokracja', income: 0.95, stab: 7, research: 0.9, mp: 0.95, war: 1 },
  tribal: { name: 'Związek plemienny', income: 0.85, stab: 0, research: 0.8, mp: 1.25, war: 0.7 },
  merchant: { name: 'Republika kupiecka', income: 1.15, stab: 3, research: 1.05, mp: 0.75, war: 1.2 },
};
export const GOV_BY_ERA: Record<Era, Government[]> = {
  medieval: ['monarchy', 'merchant', 'theocracy', 'tribal'],
  greatwar: ['monarchy', 'constitutional', 'democracy', 'autocracy', 'theocracy'],
  ww2: ['democracy', 'constitutional', 'monarchy', 'autocracy', 'communism', 'fascism', 'theocracy'],
  modern: ['democracy', 'constitutional', 'monarchy', 'autocracy', 'communism', 'theocracy'],
};
export const TECH_NAMES = ['Gospodarka', 'Wojsko', 'Administracja', 'Flota i lotnictwo'];
export const TECH_DESC = ['Dochód +4% na poziom', 'Siła bojowa +5% na poziom, nowe typy jednostek', 'Koszty administracji -4%, stabilność +1 na poziom', 'Siła floty i lotnictwa +7%, zasięg na oceanach'];
export const MAX_TECH = 20;
export const POLICY_NAMES = ['Zwykły zarząd', 'Inwestycje', 'Pacyfikacja', 'Pobór'];
export const POLICY_DESC = ['Bez zmian', 'Rozwój szybszy, dochód prowincji -30%', 'Stabilność rośnie szybciej, dochód -40%', 'Rezerwy ludzkie +60%, stabilność spada'];
/** Bazowy zasieg marszu na ture (km). */
export const ERA_SPEED: Record<Era, number> = { medieval: 150, greatwar: 190, ww2: 240, modern: 300 };
export const OCEAN_TECH = 5;
export const TRUCE_TURNS = 24;
export const NAP_TURNS = 40;
