import { z } from 'zod';
export type BuildingKind = 'home' | 'office' | 'shop' | 'park' | 'service' | 'empty';
export type TravelMode = 'walk' | 'car' | 'bus';
export type Activity = 'home' | 'work' | 'shopping' | 'relaxing' | 'traveling';
export type Layer = 'city' | 'traffic' | 'happiness' | 'pollution';
export interface Point { x: number; y: number }
export interface Building extends Point { id: number; kind: BuildingKind; name: string; node: number; district: string; capacity: number; rent: number; cash: number; open: boolean; badDays: number }
export interface Road { a: number; b: number; key: string }
export interface Trip {
  destination: number; purpose: Activity; mode: TravelMode; stage: 'direct' | 'to-stop' | 'waiting' | 'riding' | 'from-stop' | 'parking' | 'blocked';
  path: Point[]; index: number; started: number; startStop: number; endStop: number; busId: number | null; parkingUntil?: number; waitingSince?: number;
}
export interface Citizen extends Point {
  id: number; active: boolean; strugglingDays: number; name: string; age: number; home: number; job: number | null; ownsCar: boolean; offset: number;
  money: number; happiness: number; energy: number; hunger: number; activity: Activity; location: number;
  trip: Trip | null; workDay: number; shopDay: number; parkDay: number; arrived: number; commute: number;
  reason: string; log: { time: number; text: string }[];
  /** When this resident last bought groceries and last spent time in a park. */
  fedAt: number; outdoorsAt: number;
}
export interface Bus extends Point { id: number; /** Clockwise (1) or counter-clockwise (-1) around the Loop. */ direction: 1 | -1; routeIndex: number; dwell: number; riders: number[] }
export interface Policies { /** Private builders may extend the town onto open land. */ growth: boolean; buses: number; fare: number; tax: number; services: number; rain: boolean; roadClosed: boolean }
export interface Metrics { population: number; happiness: number; traffic: number; pollution: number; commute: number; employed: number; walking: number; driving: number; riding: number; waiting: number; trips: number }
export interface Sample { time: number; happiness: number; traffic: number; commute: number; treasury: number }
export interface CityState {
  version: 2; name: string; buildings: Building[]; roads: string[]; busStops: number[]; revision: number; arrivals: number; departures: number; remainder: number; seed: number; rng: number; time: number; citizens: Citizen[]; buses: Bus[]; policies: Policies;
  treasury: number; fares: number; wages: number; trips: number; commuteTimes: number[];
  events: { time: number; text: string }[]; history: Sample[];
}
export const WIDTH = 1230, HEIGHT = 850, STEP = .25;
export const NODES: Point[] = Array.from({ length: 63 }, (_, i) => ({ x: 95 + (i % 9) * 130, y: 95 + Math.floor(i / 9) * 110 }));
export const edgeKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
/** The street grid has no edge. Corners of the founding town keep the ids 0-62; every other corner encodes its position. */
export function nodeId(column: number, row: number) { return column >= 0 && column < 9 && row >= 0 && row < 7 ? row * 9 + column : 1000 + (row + 500) * 1000 + column + 500; }
export function gridOf(node: number): [column: number, row: number] { return node < 63 ? [node % 9, Math.floor(node / 9)] : [(node - 1000) % 1000 - 500, Math.floor((node - 1000) / 1000) - 500]; }
const points = new Map<number, Point>(NODES.map((p, i) => [i, p]));
export function nodeAt(node: number): Point { let p = points.get(node); if (!p) { const [c, r] = gridOf(node); p = { x: 95 + c * 130, y: 95 + r * 110 }; points.set(node, p); } return p; }
const around = new Map<number, number[]>();
function neighbors(node: number) { let list = around.get(node); if (!list) { const [c, r] = gridOf(node); list = [nodeId(c - 1, r), nodeId(c + 1, r), nodeId(c, r - 1), nodeId(c, r + 1)]; around.set(node, list); } return list; }
/** The four street segments around the plot whose top-left corner is this node. */
function plotEdges(node: number) { const [c, r] = gridOf(node), right = nodeId(c + 1, r), below = nodeId(c, r + 1), across = nodeId(c + 1, r + 1); return [edgeKey(node, right), edgeKey(node, below), edgeKey(right, across), edgeKey(below, across)]; }
/** A street from its key, running left to right or top to bottom. Null when the key is not a grid segment. */
export function roadOf(key: string): Road | null {
  const [a, b] = key.split('-').map(Number); if (!Number.isInteger(a) || !Number.isInteger(b) || edgeKey(a, b) !== key) return null;
  const [ac, ar] = gridOf(a), [bc, br] = gridOf(b); if (nodeId(ac, ar) !== a || nodeId(bc, br) !== b || Math.abs(ac - bc) + Math.abs(ar - br) !== 1) return null;
  return ac + ar < bc + br ? { a, b, key } : { a: b, b: a, key };
}
/** Streets are selected by number: the first corner, doubled, plus one when the street runs down the map. */
export function roadId(key: string) { const { a, b } = roadOf(key)!; return a * 2 + (gridOf(a)[0] === gridOf(b)[0] ? 1 : 0); }
export function roadFromId(id: number): Road { const a = Math.floor(id / 2), [c, r] = gridOf(a), b = id % 2 ? nodeId(c, r + 1) : nodeId(c + 1, r); return { a, b, key: edgeKey(a, b) }; }
export const ROADS: Road[] = NODES.flatMap((_, i) => [i % 9 < 8 ? i + 1 : -1, i < 54 ? i + 9 : -1].filter(n => n >= 0).map(n => ({ a: i, b: n, key: edgeKey(i, n) })));
export const CLOSED_ROAD = edgeKey(30, 31);
// The closure covers the downtown stretch of Market Street, long enough to force real detours.
export const CLOSED_ROADS = [edgeKey(29, 30), CLOSED_ROAD, edgeKey(31, 32), edgeKey(32, 33)];
export const BUS_ROUTE = [10, 11, 12, 13, 14, 15, 16, 25, 34, 43, 42, 41, 40, 39, 38, 37, 28, 19];
export const BUS_STOPS = [10, 12, 14, 16, 25, 34, 43, 41, 39, 37, 28, 19];
export const BUS_CAPACITY = 30;
const WALK_SPEED = 5.5, DRIVE_SPEED = 18, BUS_SPEED = 25, DWELL = 1;
/** Minutes of travel that residents would give up to save one ¤. */
/** Market Street is the main road: two lanes each way and faster traffic. */
const mainRoads = new Map<string, boolean>();
export function isMainRoad(key: string) { let main = mainRoads.get(key); if (main === undefined) { main = key.split('-').every(n => gridOf(Number(n))[1] === 3); mainRoads.set(key, main); } return main; }
const MINUTES_PER_COIN = 8;
/** Distance along the Loop from its first corner to each corner, plus the full lap. */
const LOOP_AT = BUS_ROUTE.reduce<number[]>((sum, n, i) => { const next = NODES[BUS_ROUTE[(i + 1) % BUS_ROUTE.length]]; return [...sum, sum[i] + Math.hypot(next.x - NODES[n].x, next.y - NODES[n].y)]; }, [0]);
export const LOOP_LENGTH = LOOP_AT[BUS_ROUTE.length];
export function loopDistance(from: number, to: number, direction: 1 | -1) { const d = (LOOP_AT[BUS_ROUTE.indexOf(to)] - LOOP_AT[BUS_ROUTE.indexOf(from)]) * direction; return (d + LOOP_LENGTH) % LOOP_LENGTH; }
export const nextOnLoop = (bus: Pick<Bus, 'routeIndex' | 'direction'>) => (bus.routeIndex + bus.direction + BUS_ROUTE.length) % BUS_ROUTE.length;
const STREETS = ['North Street', 'Linden Street', 'Park Street', 'Market Street', 'Mill Street', 'River Street', 'South Street'];
const rowName = (row: number) => row < 0 ? `Street N${-row}` : STREETS[row] ?? `Street S${row - 6}`;
const blockName = (n: number, before: string) => n < 0 ? `${before}${-n}` : String(n + 1);
/** Readable names for grid pieces, so nobody has to know the node numbers. */
export function streetName(key: string) { const road = roadOf(key)!, [c, r] = gridOf(road.a); return gridOf(road.b)[1] === r ? `${rowName(r)}, block ${blockName(c, 'W')}` : `Avenue ${blockName(c, 'W')}, block ${blockName(r, 'N')}`; }
export const cornerName = (node: number) => (() => { const [c, r] = gridOf(node); return `${rowName(r)} & Avenue ${blockName(c, 'W')}`; })();
export const isLoopRoad = (key: string) => BUS_ROUTE.some((n, i) => edgeKey(n, BUS_ROUTE[(i + 1) % BUS_ROUTE.length]) === key);
export const SIGNALS = [10, 13, 16, 28, 31, 34, 37, 40, 43];
export const BUILD_COST: Record<BuildingKind, number> = { home: 1200, office: 2400, shop: 1500, park: 600, service: 2200, empty: 120 };
/** Daily running costs paid by the city treasury. */
export const UPKEEP = { /** Utilities for each resident beyond the founding town's 200. */ utilities: 5, road: 10, park: 35, service: 130, bus: 130 };
export const MAX_HOME_CAPACITY = 12;
/** Price of opening a new plot at the edge of town, including its streets. */
export const LAND_COST = 400;
/** The land is open-ended. These limits keep saves small and playback smooth on ordinary computers. */
export const MAX_RESIDENTS = 2000;
const MAX_PLOTS = 1500, FARTHEST = 450, RESIDENTS_PER_SERVICE = 130;
const CAPACITY: Record<BuildingKind, number> = { home: 8, office: 22, shop: 10, park: 0, service: 0, empty: 0 };
function districtOf(node: number) { const [c, r] = gridOf(node); return c < 0 ? 'Westside' : c > 7 ? 'Eastside' : r < 0 ? 'Northside' : r > 5 ? 'Southside' : r < 2 ? c < 4 ? 'Linden Quarter' : 'East Gardens' : r < 4 ? 'Market District' : 'Southside'; }
/** Extent of the town in world units, with the same margin on every side. */
export function cityBounds(buildings: Pick<Building, 'node'>[]) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const b of buildings) { const [c, r] = gridOf(b.node); left = Math.min(left, c); right = Math.max(right, c); top = Math.min(top, r); bottom = Math.max(bottom, r); }
  return { minX: left * 130, maxX: right * 130 + 320, minY: top * 110, maxY: bottom * 110 + 300 };
}
const GREEN_RANGE = 270;
export const DEFAULT_POLICIES: Policies = { growth: true, buses: 4, fare: 2, tax: 15, services: 70, rain: false, roadClosed: false };
const layout: BuildingKind[][] = [
  ['home','home','home','park','home','home','home','home'],
  ['home','shop','office','office','office','shop','park','home'],
  ['home','park','office','service','office','office','shop','home'],
  ['home','shop','office','park','office','service','office','home'],
  ['home','home','shop','office','shop','park','home','home'],
  ['home','home','home','park','home','home','home','home'],
];
const names: Record<BuildingKind, string[]> = { home: ['Linden House','Maple Court','Willow Apartments','Cedar Place'], office: ['Design Studio','Workshop','Northstar Office','Market Works'], shop: ['Corner Grocer','Daily Bread','Market Café','Green Basket'], park: ['Pocket Garden','Commons','Linden Park','Reading Garden'], service: ['Community Clinic','Civic Center'], empty: ['Vacant plot'] };
export const BUILDINGS: Building[] = layout.flatMap((row, r) => row.map((kind, c) => {
  const id = r * 8 + c;
  return { id, kind, rent: 20, cash: 1200, open: true, badDays: 0, name: `${names[kind][id % names[kind].length]} ${kind === 'home' ? id + 1 : ''}`.trim(), x: 160 + c * 130, y: 150 + r * 110, node: r * 9 + c, district: r < 2 ? (c < 4 ? 'Linden Quarter' : 'East Gardens') : r < 4 ? 'Market District' : 'Southside', capacity: kind === 'home' ? 8 : kind === 'office' ? 22 : kind === 'shop' ? 10 : 0 };
}));
const firstNames = ['Maya','Theo','Alex','Sofia','Noah','Leila','Leo','Aria','Sam','Iris','Omar','Ada','Eli','Zoe','Kai','Nina','Luca','Ava','Finn','Mila','Jude','Emma','Max','Rosa'];
const lastNames = ['Chen','Patel','Rivera','Morgan','Kim','Silva','Reed','Park','Costa','Taylor','Haddad','Ellis'];
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function clockTime(time: number) { const m = Math.floor(time % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
export function dayNumber(time: number) { return Math.floor(time / 1440) + 1; }

// Fixed timesteps and seeded choices make reset/checkpoint comparisons repeatable.
export class CityEngine {
  state: CityState;
  paused = false;
  speed = 1;
  private accumulated = 0;
  private accessKey = '';
  private accessState: CityState | null = null;
  private roads = new Map<string, number>();
  private greenCache = new Map<number, boolean>();
  private routeCache = new Map<string, number[]>();
  private roadSet = new Set<string>();
  private roadSource: string[] | null = null;
  private connected: Set<number> | null = null;
  private layout: { plots: Map<number, number>; frontier: number[]; segments: Road[] } | null = null;
  private carsOn = new Map<string, Citizen[]>();
  constructor(seed = 1847) {
    this.state = { version: 2, name: 'Linden', buildings: structuredClone(BUILDINGS), roads: ROADS.map(r => r.key), busStops: [...BUS_STOPS], revision: 0, arrivals: 0, departures: 0, remainder: 0, seed: seed >>> 0, rng: seed >>> 0, time: 420, citizens: [], buses: [], policies: { ...DEFAULT_POLICIES }, treasury: 18000, fares: 0, wages: 0, trips: 0, commuteTimes: [], events: [], history: [] };
    const jobs = this.state.buildings.filter(b => b.kind === 'office' || b.kind === 'shop' && b.open);
    this.state.buildings.filter(b => b.kind === 'home').forEach(home => {
      for (let n = 0; n < 8; n++) {
        const id = this.state.citizens.length;
        const job = id % 9 === 0 ? null : jobs[Math.floor(this.random() * jobs.length)].id;
        this.state.citizens.push({ id, active: true, strugglingDays: 0, name: `${firstNames[id % firstNames.length]} ${lastNames[Math.floor(id / firstNames.length) % lastNames.length]}`, age: 21 + Math.floor(this.random() * 48), home: home.id, job, ownsCar: this.random() < .49, offset: Math.floor(this.random() * 85), x: home.x + (n % 4 - 1.5) * 10, y: home.y + (Math.floor(n / 4) - .5) * 12, money: 130 + this.random() * 240, happiness: 70 + this.random() * 15, energy: 90, hunger: 15, activity: 'home', location: home.id, trip: null, workDay: -1, shopDay: -1, parkDay: -1, arrived: 420, commute: 0, reason: 'At home, getting ready for the day.', log: [], fedAt: 0, outdoorsAt: 0 });
      }
    });
    const employed = new Map<number, number>();
    for (const c of this.state.citizens) if (c.job !== null) { if ((employed.get(c.job) ?? 0) >= this.state.buildings[c.job].capacity) c.job = null; else employed.set(c.job, (employed.get(c.job) ?? 0) + 1); }
    this.syncBuses();
    this.event('Good morning, Linden. The first commuters are getting ready.');
    this.sample();
  }
  private random() { this.state.rng = (Math.imul(1664525, this.state.rng) + 1013904223) >>> 0; return this.state.rng / 4294967296; }
  setPaused(value: boolean) { this.paused = value; }
  setSpeed(value: number) { if (![1, 2, 4, 8].includes(value)) throw new Error('Choose a supported simulation speed.'); this.speed = value; }
  event(text: string) { this.state.events.unshift({ time: this.state.time, text }); this.state.events = this.state.events.slice(0, 30); }
  private explain(c: Citizen, text: string) { c.reason = text; c.log.unshift({ time: this.state.time, text }); c.log = c.log.slice(0, this.state.citizens.length > 600 ? 3 : 8); }
  reset(seed = this.state.seed) { this.state = new CityEngine(seed).state; this.accumulated = 0; this.paused = false; this.roads.clear(); }
  checkpoint() { this.state.remainder = this.accumulated; return JSON.stringify(this.state); }
  restore(snapshot: string) {
    const s = validateSnapshot(snapshot);
    this.state = s; this.accumulated = s.remainder; this.roads.clear(); this.paused = true;
  }
  setPolicy<K extends keyof Policies>(key: K, value: Policies[K]) {
    const numeric: Partial<Record<keyof Policies, [number, number]>> = { buses: [0, 6], fare: [0, 6], tax: [0, 35], services: [0, 100] };
    if (numeric[key]) { const [min, max] = numeric[key]!; if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (key === 'buses' && !Number.isInteger(value))) throw new Error('Policy value is out of range.'); }
    else if (typeof value !== 'boolean') throw new Error('Policy must be on or off.');
    this.state.policies[key] = value;
    if (key === 'buses') this.syncBuses();
    if (key === 'roadClosed') {
      for (const c of this.state.citizens) if (c.trip && c.trip.mode !== 'bus') {
        c.trip.path = this.makePath(c, this.state.buildings[c.trip.destination], c.trip.mode === 'car'); c.trip.index = 0; if (c.trip.stage === 'blocked' && c.trip.path.length) c.trip.stage = 'direct';
      }
      this.event(value ? 'Market Street is closed. New routes avoid the blocked section.' : 'Market Street has reopened.');
    }
    if (key === 'growth') this.event(value ? 'Private builders may extend the town again.' : 'Private building on open land is paused.');
    if (key === 'rain') this.event(value ? 'Rain slows traffic and walking. Indoor time feels more appealing.' : 'The rain has cleared.');
  }
  private syncBuses() {
    const count = this.state.policies.buses;
    while (this.state.buses.length > count) {
      const bus = this.state.buses.pop()!;
      for (const id of bus.riders) { const c = this.state.citizens[id]; if (c.trip) this.walkInstead(c, 'This bus left service. Continuing on foot.'); }
    }
    for (let id = this.state.buses.length; id < count; id++) {
      const direction = id % 2 ? -1 : 1, peers = this.state.buses.filter(b => b.direction === direction);
      // Join the widest gap between buses running the same way, so waits stay even.
      const gap = (i: number) => peers.length ? Math.min(...peers.map(b => { const d = Math.abs(b.routeIndex - i); return Math.min(d, BUS_ROUTE.length - d); })) : 0;
      const routeIndex = BUS_ROUTE.reduce((best, _, i) => gap(i) > gap(best) ? i : best, 0);
      this.state.buses.push({ id, direction, ...nodeAt(BUS_ROUTE[routeIndex]), routeIndex, dwell: 1, riders: [] });
    }
    if (!count) for (const c of this.state.citizens) if (c.trip?.mode === 'bus') this.walkInstead(c, 'The bus service is off. Walking to my destination.');
  }
  private nearestNode(p: Point) { return nodeId(Math.round((p.x - 95) / 130 - 1e-9), Math.round((p.y - 95) / 110 - 1e-9)); }
  private currentRoad(c: Citizen) {
    const trip = c.trip; if (!trip || trip.index < 1) return null;
    const from = trip.path[trip.index - 1], to = trip.path[trip.index]; if (!to) return null;
    const a = this.nearestNode(from), b = this.nearestNode(to);
    return a !== b && distance(from, nodeAt(a)) < 1 && distance(to, nodeAt(b)) < 1 ? edgeKey(a, b) : null;
  }
  hasRoad(key: string) { if (this.roadSource !== this.state.roads) { this.roadSource = this.state.roads; this.roadSet = new Set(this.state.roads); } return this.roadSet.has(key); }
  private passable(key: string) { return this.hasRoad(key) && !(this.state.policies.roadClosed && CLOSED_ROADS.includes(key)); }
  /** Forget everything derived from the layout once streets, buildings or closures change. */
  private refreshLayout() {
    const key = `${this.state.revision}:${this.state.policies.roadClosed}`;
    if (this.accessState === this.state && key === this.accessKey) return;
    this.accessState = this.state; this.accessKey = key; this.greenCache.clear(); this.routeCache.clear(); this.connected = null; this.layout = null;
  }
  route(start: number, end: number): number[] {
    this.refreshLayout();
    const cacheKey = `${start}:${end}`, known = this.routeCache.get(cacheKey); if (known) return known;
    const queue = [start], previous = new Map<number, number>([[start, -1]]);
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]; if (n === end) break;
      for (const to of neighbors(n)) if (!previous.has(to) && this.passable(edgeKey(n, to))) { previous.set(to, n); queue.push(to); }
    }
    const path: number[] = [];
    if (previous.has(end)) { for (let n = end; n !== -1; n = previous.get(n)!) path.push(n); path.reverse(); }
    if (this.routeCache.size > 20000) this.routeCache.clear();
    this.routeCache.set(cacheKey, path); return path;
  }
  private surveyLand() {
    this.refreshLayout(); if (this.layout) return this.layout;
    const plots = new Map(this.state.buildings.map(b => [b.node, b.id])), edge = new Set<number>(), keys = new Set<string>();
    for (const node of plots.keys()) {
      for (const n of neighbors(node)) if (!plots.has(n) && gridOf(n).every(v => Math.abs(v) < FARTHEST)) edge.add(n);
      for (const key of plotEdges(node)) keys.add(key);
    }
    for (const key of this.state.roads) keys.add(key);
    return this.layout = { plots, frontier: [...edge], segments: [...keys].map(key => roadOf(key)!) };
  }
  /** Open land next to the town, by top-left corner. It moves outward as the town grows. */
  frontier() { return this.surveyLand().frontier; }
  /** Every street segment beside a plot, built or missing. */
  segments() { return this.surveyLand().segments; }
  plotAt(node: number) { return this.surveyLand().plots.get(node); }
  /** Drivers take the quickest streets, favoring Market Street and avoiding queues. */
  private driveRoute(start: number, end: number): number[] {
    const minutes = new Map([[start, 0]]), previous = new Map<number, number>(), open = new Set([start]);
    while (open.size) {
      let n = -1; for (const k of open) if (n < 0 || minutes.get(k)! < minutes.get(n)!) n = k;
      if (n === end) { const path = [end]; while (path[0] !== start) path.unshift(previous.get(path[0])!); return path; }
      open.delete(n);
      for (const to of neighbors(n)) {
        const key = edgeKey(n, to); if (!this.passable(key)) continue;
        const cost = minutes.get(n)! + distance(nodeAt(n), nodeAt(to)) / this.driveSpeed(key);
        if (cost < (minutes.get(to) ?? Infinity) - 1e-9) { minutes.set(to, cost); previous.set(to, n); open.add(to); }
      }
    }
    return [];
  }
  private driveSpeed(key: string | null) { const load = this.roads.get(key ?? '') ?? 0; return key && isMainRoad(key) ? DRIVE_SPEED * 1.6 / (1 + load * .16) : DRIVE_SPEED / (1 + load * .32); }
  private makePath(from: Point, destination: Building, driving = false): Point[] { const start = this.nearestNode(from), route = driving ? this.driveRoute(start, destination.node) : this.route(start, destination.node); return route.length ? [...route.map(i => ({ ...nodeAt(i) })), { x: destination.x, y: destination.y }] : []; }
  /** Best pair of stops for a journey, counting the walk, the likely wait and the ride in either direction. */
  private planBus(from: Point, to: Point): { start: number; end: number; minutes: number } | null {
    // Walks start or end at the corner beside a plot, then follow the grid.
    const walk = (p: Point, stop: Point) => { const corner = nodeAt(this.nearestNode(p)); return (distance(p, corner) + Math.abs(corner.x - stop.x) + Math.abs(corner.y - stop.y)) / WALK_SPEED; }, stops = this.state.busStops;
    const lap = LOOP_LENGTH / BUS_SPEED + stops.length * DWELL + 12;
    let best: { start: number; end: number; minutes: number } | null = null;
    for (const direction of [1, -1] as const) {
      const buses = this.state.buses.filter(b => b.direction === direction).length; if (!buses) continue;
      for (const start of stops) for (const end of stops) {
        if (start === end) continue;
        const minutes = walk(from, nodeAt(start)) + lap / buses / 2 + loopDistance(start, end, direction) / LOOP_LENGTH * lap + walk(to, nodeAt(end));
        if (!best || minutes < best.minutes) best = { start, end, minutes };
      }
    }
    return best;
  }
  private startTrip(c: Citizen, destination: Building | undefined, purpose: Activity) {
    if (!destination || destination.kind === 'empty' || !destination.open || (purpose === 'shopping' && destination.kind !== 'shop') || (purpose === 'relaxing' && destination.kind !== 'park')) { destination = this.state.buildings[c.home]; purpose = 'home'; }
    const path = this.makePath(c, destination), p = this.state.policies;
    if (!path.length) { c.trip = { destination: destination.id, purpose, mode: 'walk', stage: 'blocked', path: [], index: 0, started: this.state.time, startStop: 0, endStop: 0, busId: null }; c.activity = 'traveling'; this.explain(c, 'No connected road reaches my destination. Waiting for road access.'); return; }
    const dist = distance(c, destination), bus = this.planBus(c, destination);
    const roadDistance = path.reduce((n, point, i) => n + distance(i ? path[i - 1] : c, point), 0);
    // Every option is weighed in minutes, with money converted to time. Tastes differ a little between residents.
    const walkCost = roadDistance / WALK_SPEED * (p.rain ? 1.4 : 1);
    const canDrive = c.ownsCar && c.money > 5 + this.parkingCost(destination.id), drive = canDrive ? this.makePath(c, destination, true) : [];
    const driveTime = drive.reduce((n, point, i) => n + distance(i ? drive[i - 1] : c, point) / this.driveSpeed(i ? edgeKey(this.nearestNode(drive[i - 1]), this.nearestNode(point)) : null), 0);
    const carCost = driveTime * 1.15 + this.parkingDelay(destination.id) + MINUTES_PER_COIN * (1.5 + this.parkingCost(destination.id));
    const busCost = bus && c.money >= p.fare && this.route(this.nearestNode(c), bus.start).length && this.route(bus.end, destination.node).length ? (bus.minutes + p.fare * MINUTES_PER_COIN) * (1 + (c.id % 7 - 3) * .05) : Infinity;
    const mode: TravelMode = dist < 200 ? 'walk' : canDrive && carCost <= Math.min(busCost, walkCost) ? 'car' : busCost < walkCost ? 'bus' : 'walk';
    const startStop = mode === 'bus' ? bus!.start : 0, endStop = mode === 'bus' ? bus!.end : 0;
    c.activity = 'traveling';
    c.trip = { destination: destination.id, purpose, mode, stage: mode === 'bus' ? 'to-stop' : 'direct', path: mode === 'bus' ? this.route(this.nearestNode(c), startStop).map(n => ({ ...nodeAt(n) })) : mode === 'car' ? drive : path, index: 0, started: this.state.time, startStop, endStop, busId: null };
    if (mode === 'car') c.money -= 1.5;
    this.explain(c, `${purpose === 'work' ? 'Heading to work' : purpose === 'shopping' ? 'Picking up food' : purpose === 'relaxing' ? 'Taking a break' : 'Heading home'} at ${destination.name}. ${mode === 'car' ? 'Taking the car for this longer trip.' : mode === 'bus' ? `Taking the Loop bus${this.state.policies.fare === 0 ? ' — the fare is free' : ''}.` : dist < 200 ? 'It is close enough to walk.' : 'Walking is the best option for this trip.'}`);
  }
  private walkInstead(c: Citizen, reason: string) { if (!c.trip) return; c.trip.mode = 'walk'; c.trip.stage = 'direct'; c.trip.busId = null; c.trip.path = this.makePath(c, this.state.buildings[c.trip.destination]); c.trip.index = 0; this.explain(c, reason); }
  private move(p: Point, target: Point, amount: number) { const d = distance(p, target); if (d <= amount) { p.x = target.x; p.y = target.y; return true; } p.x += (target.x - p.x) / d * amount; p.y += (target.y - p.y) / d * amount; return false; }
  private arrive(c: Citizen) {
    const t = c.trip!; if (t.purpose === 'work' && (!this.state.buildings[t.destination].open || c.job !== t.destination)) { this.startTrip(c, this.state.buildings[c.home], 'home'); return; } c.location = t.destination; c.activity = t.purpose; c.arrived = this.state.time;
    const elapsed = this.state.time - t.started; this.state.trips++;
    if (t.purpose === 'work') { c.commute = elapsed; this.state.commuteTimes.push(elapsed); // Cover more than a full day, or the average would show only the last people to arrive.
      this.state.commuteTimes = this.state.commuteTimes.slice(-Math.max(250, this.state.citizens.length)); c.happiness = clamp(c.happiness - Math.max(0, elapsed - 45) * .07); }
    c.trip = null;
    if (c.activity === 'shopping') { const price = 9 + clamp((c.money - 120) * .03, 0, 12); if (c.money >= price) { c.money -= price; this.state.buildings[c.location].cash += price; c.hunger = 0; c.fedAt = this.state.time; c.happiness = clamp(c.happiness + 3); this.explain(c, `Bought groceries at ${this.state.buildings[c.location].name}. Food cost ¤${Math.round(price)}.`); } else this.explain(c, 'Money is tight. I could not afford groceries today.'); }
    else if (c.activity === 'work') this.explain(c, `Arrived at work after ${Math.round(elapsed)} minutes${this.state.time % 1440 > 540 + c.offset ? '. The commute made me late.' : '. On time for my shift.'}`);
    else { if (c.activity === 'relaxing') c.outdoorsAt = this.state.time; this.explain(c, c.activity === 'home' ? 'Home again. Time to eat and recharge.' : `Enjoying ${this.state.buildings[c.location].name}. A little green space helps.`); }
  }
  private tickBus(bus: Bus) {
    const node = BUS_ROUTE[bus.routeIndex];
    if (bus.dwell > 0) {
      bus.dwell -= STEP;
      const opposite = this.state.buses.some(b => b.direction !== bus.direction);
      for (const id of [...bus.riders]) { const c = this.state.citizens[id]; if (c.trip?.endStop === node) { bus.riders = bus.riders.filter(n => n !== id); c.trip.stage = 'from-stop'; c.trip.busId = null; c.trip.path = this.makePath(c, this.state.buildings[c.trip.destination]); c.trip.index = 0; this.explain(c, 'Off the bus. Walking the last stretch.'); } }
      for (const c of this.state.citizens) if (c.trip?.stage === 'waiting' && c.trip.startStop === node && bus.riders.length < BUS_CAPACITY) {
        // Let a bus pass when the one going the other way is clearly shorter.
        if (opposite && loopDistance(node, c.trip.endStop, bus.direction) > LOOP_LENGTH * .6) continue;
        if (c.money < this.state.policies.fare) { this.walkInstead(c, 'The new bus fare is above my budget. Walking instead.'); continue; }
        bus.riders.push(c.id); c.trip.stage = 'riding'; c.trip.busId = bus.id; c.money -= this.state.policies.fare; this.state.fares += this.state.policies.fare; this.state.treasury += this.state.policies.fare;
        this.explain(c, `On Loop bus ${bus.id + 1}. Next: ${this.state.buildings[c.trip.destination].name}.`);
      }
    } else {
      const next = nextOnLoop(bus);
      const load = this.roads.get(edgeKey(node, BUS_ROUTE[next])) ?? 0;
      const target = nodeAt(BUS_ROUTE[next]), horizontal = Math.abs(target.x - bus.x) > Math.abs(target.y - bus.y);
      const movement = BUS_SPEED * STEP / (1 + load * .1) * (this.state.policies.rain ? .75 : 1);
      const permitted = this.signalGreen(BUS_ROUTE[next], horizontal) ? movement : Math.min(movement, Math.max(0, distance(bus, target) - 9));
      if (this.move(bus, target, permitted)) { bus.routeIndex = next; bus.dwell = this.state.busStops.includes(BUS_ROUTE[next]) ? DWELL : 0; }
    }
    for (const id of bus.riders) { const c = this.state.citizens[id]; c.x = bus.x; c.y = bus.y; }
  }
  private step() {
    const before = this.state.time, treasuryBefore = this.state.treasury; this.state.time += STEP;
    const minute = this.state.time % 1440, day = Math.floor(this.state.time / 1440), p = this.state.policies;
    const serviceCoverage = Math.min(1.4, this.state.buildings.filter(b => b.kind === 'service' && this.hasAccess(b.id)).length / this.servicesNeeded());
    const funded = this.fundedServices(), taxStrain = this.taxStrain(), output = this.officeOutput();
    this.roads.clear(); this.carsOn.clear();
    for (const c of this.state.citizens) if (c.trip?.mode === 'car') { const key = this.currentRoad(c); if (key) { this.roads.set(key, (this.roads.get(key) ?? 0) + 1); const queue = this.carsOn.get(key); if (queue) queue.push(c); else this.carsOn.set(key, [c]); } }
    for (const bus of this.state.buses) this.tickBus(bus);
    for (const c of this.state.citizens) {
      if (!c.active) continue;
      c.hunger = clamp(c.hunger + STEP * .025); c.energy = clamp(c.energy + STEP * (c.activity === 'home' ? .1 : -.035));
      // Meals at home need groceries bought within the last two days.
      if (c.activity === 'home' && this.state.time - c.fedAt < 2880 && (minute < 460 || minute > 1140)) c.hunger = clamp(c.hunger - STEP * .08);
      const mood = 60 + funded * .2 * serviceCoverage + (c.activity === 'relaxing' && !p.rain ? 14 : 0) + this.parkMood(c) - taxStrain - c.hunger * .25 - Math.max(0, 35 - c.energy) * .3 - (c.money < 20 ? 14 : 0) - (p.rain ? 4 : 0) - Math.max(0, c.commute - 45) * .12;
      c.happiness = clamp(c.happiness + (mood - c.happiness) * STEP * .006);
      if (c.trip) {
        const t = c.trip;
        if (t.stage === 'blocked') continue;
        if (t.stage === 'parking') { if (this.state.time >= (t.parkingUntil ?? 0)) { c.money -= this.parkingCost(t.destination); this.arrive(c); } continue; }
        if (!t.path.length && t.stage !== 'waiting' && t.stage !== 'riding') { t.stage = 'blocked'; continue; }
        if (t.stage === 'waiting') { if (this.state.time - (t.waitingSince ?? t.started) > 85) this.walkInstead(c, 'The wait is too long. Continuing on foot.'); continue; }
        if (t.stage === 'riding') continue;
        const target = t.path[t.index];
        const velocity = t.mode === 'car' ? this.driveSpeed(this.currentRoad(c)) : WALK_SPEED;
        if (!target || this.move(c, target, t.mode === 'car' ? this.carStep(c, velocity * STEP * (p.rain ? .72 : 1)) : velocity * STEP * (p.rain ? .72 : 1))) {
          t.index++;
          if (t.index >= t.path.length) { if (t.stage === 'to-stop') { t.stage = 'waiting'; t.waitingSince = this.state.time; this.explain(c, 'Waiting at the Loop bus stop.'); } else if (t.mode === 'car') { t.stage = 'parking'; t.parkingUntil = this.state.time + this.parkingDelay(t.destination); this.explain(c, 'Looking for parking near my destination.'); } else this.arrive(c); }
        }
        continue;
      }
      if (c.activity === 'work' && c.job !== null && this.state.buildings[c.location].open) { const wage = .24 * STEP, tax = wage * p.tax / 100; c.money += wage - tax; this.state.treasury += tax; this.state.wages += wage; const business = this.state.buildings[c.location]; business.cash += (business.kind === 'office' ? output * (this.cutOff(business) ? .78 : 1) : .22) * STEP - wage; }
      if (c.job !== null && c.workDay !== day && minute >= 450 + c.offset && minute < 900) { c.workDay = day; this.startTrip(c, this.state.buildings[c.job], 'work'); }
      else if (c.activity === 'work' && minute >= 1020 + c.offset) { const shops = this.state.buildings.filter(b => b.kind === 'shop' && b.open); const shop = this.pickShop(c, shops, day); c.shopDay = day; this.startTrip(c, shop, 'shopping'); }
      else if (c.activity === 'shopping' && this.state.time - c.arrived > 20) { const parks = this.state.buildings.filter(b => b.kind === 'park'); if (parks.length && c.parkDay !== day && !p.rain && minute < 1260) { c.parkDay = day; this.startTrip(c, parks.length ? parks.reduce((a, b) => distance(c, a) < distance(c, b) ? a : b) : this.state.buildings[c.home], 'relaxing'); } else this.startTrip(c, this.state.buildings[c.home], 'home'); }
      else if (c.activity === 'relaxing' && (this.state.time - c.arrived > 65 || p.rain)) this.startTrip(c, this.state.buildings[c.home], 'home');
      else if (c.job === null && c.parkDay !== day && minute > 590 + c.offset && minute < 1100) { const parks = this.state.buildings.filter(b => b.kind === 'park'); c.parkDay = day; if (parks.length && !p.rain) this.startTrip(c, parks[Math.floor(this.random() * parks.length)], 'relaxing'); }
      else if (c.job === null && c.shopDay !== day && minute > 1050 && minute < 1250) { const shops = this.state.buildings.filter(b => b.kind === 'shop' && b.open); c.shopDay = day; if (shops.length) this.startTrip(c, this.pickShop(c, shops, day), 'shopping'); }
    }
    this.state.treasury -= STEP / 1440 * this.dailyCosts();
    if (treasuryBefore >= 0 && this.state.treasury < 0) this.event('The treasury is empty. Public services are cut back until the budget recovers.');
    if (Math.floor(before / 1440) !== day) {
      this.dailyEconomy();
      this.event(`Day ${day + 1}. Rents, business accounts and job vacancies updated.`);
    }
    if (Math.floor(before / 15) !== Math.floor(this.state.time / 15)) this.sample();
  }
  /** Meals, parks, taxes and services shape the mood that keeps residents in town or drives them away. */
  private parkMood(c: Citizen) { return (this.state.time - c.outdoorsAt < 2880 ? 4 : -4) + (this.nearPark(c.home) ? 3 : -2); }
  nearPark(id: number) {
    this.refreshLayout();
    if (!this.greenCache.has(id)) { const home = this.state.buildings[id]; this.greenCache.set(id, this.state.buildings.some(b => b.kind === 'park' && distance(b, home) <= GREEN_RANGE)); }
    return this.greenCache.get(id)!;
  }
  /** Taxes above 10% weigh on well-being, and more steeply as they climb. */
  taxStrain(tax = this.state.policies.tax) { return tax * .1 + Math.max(0, tax - 15) * .55; }
  /** Employers earn less per worker once taxes pass 20%. */
  private officeOutput() { return .31 * (1 - Math.max(0, this.state.policies.tax - 20) * .02); }
  /** Employers fronting the closed stretch of Market Street miss deliveries and clients. */
  cutOff(b: Building) { return this.state.policies.roadClosed && b.node >= 29 && b.node <= 33; }
  /** With an empty treasury, only part of the planned services can run. */
  fundedServices() { return this.state.policies.services * (this.state.treasury < 0 ? .4 : 1); }
  /** Rent, stock and equipment. It varies between premises, so weak businesses fail one at a time. */
  private overhead(b: Building) { return (b.kind === 'office' ? 45 : 270) + b.id * 13 % 60; }
  private population() { let n = 0; for (const c of this.state.citizens) if (c.active) n++; return n; }
  /** Public service buildings that keep a town of this size well looked after. */
  servicesNeeded() { return Math.max(2, Math.round(this.population() / RESIDENTS_PER_SERVICE)); }
  dailyCosts() {
    const count = (kind: BuildingKind) => this.state.buildings.filter(b => b.kind === kind).length, people = this.population();
    return this.fundedServices() * 18 * Math.max(1, people / 200) + Math.max(0, people - 200) * UPKEEP.utilities + this.state.policies.buses * UPKEEP.bus + this.state.roads.length * UPKEEP.road + count('park') * UPKEEP.park + count('service') * UPKEEP.service;
  }
  /** Residents weigh distance and queues, and like some variety, so trade spreads between shops. */
  private pickShop(c: Citizen, shops: Building[], day: number) {
    const score = (shop: Building) => distance(c, shop) + (c.id * 37 + shop.id * 53 + day * 29) % 260;
    return shops.length ? shops.reduce((a, b) => score(b) < score(a) ? b : a) : this.state.buildings[c.home];
  }
  hasAccess(id: number) {
    this.refreshLayout();
    if (!this.connected) {
      const reached = this.connected = new Set([BUS_ROUTE[0]]);
      for (const n of reached) for (const to of neighbors(n)) if (!reached.has(to) && this.passable(edgeKey(n, to))) reached.add(to);
    }
    return this.connected.has(this.state.buildings[id].node);
  }
  private reachable(node: number) { this.hasAccess(0); return this.connected!.has(node); }
  parkingCost(id: number) { const b = this.state.buildings[id]; return b.kind === 'office' || b.kind === 'shop' ? 2 : 0; }
  parkingDelay(id: number) { return 2 + Math.max(0, this.state.citizens.filter(c => c.active && c.ownsCar && !c.trip && c.location === id).length - 6) * 2; }
  signalGreen(node: number, horizontal: boolean) { return !SIGNALS.includes(node) || (Math.floor((this.state.time + node * .13) / .75) % 2 === 0) === horizontal; }
  private carStep(c: Citizen, amount: number) {
    const t = c.trip!, target = t.path[t.index]; if (!target) return amount;
    const d = distance(c, target), node = this.nearestNode(target), horizontal = Math.abs(target.x - c.x) > Math.abs(target.y - c.y);
    if (distance(target, nodeAt(node)) < 1 && !this.signalGreen(node, horizontal)) amount = Math.min(amount, Math.max(0, d - 9));
    const key = this.currentRoad(c);
    if (key) for (const other of this.carsOn.get(key) ?? []) {
      if (other.id === c.id || other.trip?.mode !== 'car' || this.currentRoad(other) !== key) continue;
      const otherTarget = other.trip.path[other.trip.index];
      if (otherTarget && distance(target, otherTarget) < 1) { const ahead = d - distance(other, target); if (ahead > 0) amount = Math.min(amount, Math.max(0, ahead - 13)); }
    }
    return amount;
  }
  private reroute() {
    this.state.revision++; // First, so new routes never come from the old street plan.
    for (const c of this.state.citizens) if (c.active && c.trip) {
      for (const bus of this.state.buses) bus.riders = bus.riders.filter(id => id !== c.id);
      this.walkInstead(c, 'The street network changed. Replanning my route on foot.');
      if (!c.trip!.path.length) c.trip!.stage = 'blocked';
    }
  }
  build(id: number, kind: BuildingKind) {
    const b = this.state.buildings[id];
    if (!b || !Object.hasOwn(BUILD_COST, kind)) throw new Error('Choose a valid plot and building.');
    if (b.kind === kind) throw new Error('This plot already has that building type.');
    if (this.state.treasury < BUILD_COST[kind]) throw new Error('The city treasury cannot cover this construction.');
    if (kind !== 'empty' && !this.hasAccess(id)) throw new Error('Connect this plot to the street network first.');
    const residents = this.state.citizens.filter(c => c.active && c.home === id);
    const spaces = this.state.buildings.filter(h => h.kind === 'home' && h.id !== id && this.hasAccess(h.id)).flatMap(h => Array(Math.max(0, h.capacity - this.state.citizens.filter(c => c.active && c.home === h.id).length)).fill(h.id) as number[]);
    if (residents.length > spaces.length) throw new Error('Build enough replacement homes before moving these residents.');
    this.state.treasury -= BUILD_COST[kind];
    residents.forEach((c, i) => { c.home = spaces[i]; this.explain(c, 'Moved into another home during redevelopment.'); });
    for (const c of this.state.citizens) {
      if (c.job === id) { c.job = null; this.explain(c, 'My workplace was redeveloped. Looking for a new job.'); }
      if (c.location === id || c.trip?.destination === id) { const home = this.state.buildings[c.home]; c.trip = null; c.activity = 'home'; c.location = c.home; c.x = home.x; c.y = home.y; }
    }
    for (const bus of this.state.buses) bus.riders = bus.riders.filter(id => this.state.citizens[id].trip?.stage === 'riding');
    Object.assign(b, { kind, name: `${names[kind][id % names[kind].length]} ${id + 1}`, capacity: CAPACITY[kind], rent: 20, cash: 1200, open: true, badDays: 0 });
    this.state.revision++; this.event(`${b.name}: construction completed for ¤${BUILD_COST[kind]}.`);
  }
  /** Add a plot beyond the current edge of town, with the streets around it. Returns the new building. */
  openLand(node: number, kind: BuildingKind) {
    if (!Object.hasOwn(CAPACITY, kind)) throw new Error('Choose a valid plot and building.');
    const cost = LAND_COST + (kind === 'empty' ? 0 : BUILD_COST[kind]);
    if (this.state.treasury < cost) throw new Error('The city treasury cannot cover this construction.');
    const b = this.settle(node, kind); this.state.treasury -= cost;
    this.event(`${b.name}: new land opened for ¤${cost}.`); return b;
  }
  private settle(node: number, kind: BuildingKind): Building {
    const s = this.state;
    if (!this.frontier().includes(node)) throw new Error('Choose open land beside the town.');
    if (s.buildings.length >= MAX_PLOTS) throw new Error('This town has reached the largest size the simulation can run.');
    const id = s.buildings.length, p = nodeAt(node), before = s.roads;
    s.roads = [...before, ...plotEdges(node).filter(key => !this.hasRoad(key))];
    s.buildings.push({ id, kind, name: `${names[kind][id % names[kind].length]} ${id + 1}`, node, x: p.x + 65, y: p.y + 55, district: districtOf(node), capacity: CAPACITY[kind], rent: 20, cash: 1200, open: true, badDays: 0 });
    s.revision++;
    if (!this.hasAccess(id)) { s.buildings.pop(); s.roads = before; s.revision++; throw new Error('Connect this side of town to the street network first.'); }
    return s.buildings[id];
  }
  toggleRoad(key: string) {
    if (!this.segments().some(r => r.key === key)) throw new Error('Choose a street segment on the grid.');
    if (isLoopRoad(key)) throw new Error('This street carries the Loop. Its route must remain connected.');
    const exists = this.hasRoad(key), cost = exists ? 50 : 250;
    if (this.state.treasury < cost) throw new Error('Insufficient construction budget.');
    this.state.treasury -= cost; this.state.roads = exists ? this.state.roads.filter(r => r !== key) : [...this.state.roads, key];
    this.reroute(); this.event(`Street ${exists ? 'removed' : 'built'}: ${streetName(key)} (¤${cost}).`);
  }
  toggleStop(node: number) {
    if (!BUS_ROUTE.includes(node)) throw new Error('Place stops along the marked Loop route.');
    const exists = this.state.busStops.includes(node);
    if (exists && this.state.busStops.length <= 2) throw new Error('Keep at least two stops on the Loop.');
    if (this.state.treasury < 250) throw new Error('A stop change costs ¤250.');
    this.state.treasury -= 250; this.state.busStops = exists ? this.state.busStops.filter(n => n !== node) : [...this.state.busStops, node]; this.reroute();
    this.event(`Bus stop ${exists ? 'removed' : 'added'}: ${cornerName(node)}.`);
  }
  buildingIssues(id: number): { title: string; detail: string; residents: number[] }[] {
    const b = this.state.buildings[id], residents = this.state.citizens.filter(c => c.active && (c.home === id || c.job === id)), result = [];
    if (b.kind === 'empty') return [{ title: 'Ready for construction', detail: 'Choose a building type to develop this plot.', residents: [] }];
    if (!this.hasAccess(id)) result.push({ title: 'No road access', detail: 'Reconnect the entrance to the main street network. Trips cannot reach this property.', residents: residents.map(c => c.id) });
    if (!b.open) result.push({ title: 'Business closed', detail: 'Losses exhausted its cash reserve. A connected property can reopen when demand recovers.', residents: [] });
    if (b.kind === 'home' && !this.nearPark(id)) result.push({ title: 'No park nearby', detail: 'A park within two blocks would lift the mood of everyone living here.', residents: [] });
    if (this.cutOff(b) && b.kind === 'office') result.push({ title: 'Cut off from Market Street', detail: 'The closure keeps clients and deliveries away, so this business earns less.', residents: [] });
    const poor = residents.filter(c => c.money < b.rent + 12);
    if (b.kind === 'home' && poor.length) result.push({ title: 'Housing is unaffordable', detail: `Daily rent is ¤${b.rent.toFixed(0)} plus ¤12 household costs. Improve employment or fund support.`, residents: poor.map(c => c.id) });
    const late = residents.filter(c => c.commute > 60);
    if (late.length) result.push({ title: 'Long commutes', detail: 'These residents spend over an hour reaching work. Try more buses, a stop near their home, or homes closer to work.', residents: late.map(c => c.id) });
    if ((b.kind === 'office' || b.kind === 'shop') && b.open && residents.length < b.capacity / 3) result.push({ title: 'Workers needed', detail: `${b.capacity - residents.length} vacancies. More housing and road access help employers hire.`, residents: [] });
    return result;
  }
  private dailyEconomy() {
    const s = this.state, live = () => s.citizens.filter(c => c.active);
    const tenantsOf = new Map<number, Citizen[]>(), staff = new Map<number, number>();
    for (const c of live()) { const list = tenantsOf.get(c.home); if (list) list.push(c); else tenantsOf.set(c.home, [c]); }
    for (const b of s.buildings) {
      if (b.kind === 'home') {
        const tenants = tenantsOf.get(b.id) ?? [], occupancy = tenants.length / b.capacity, savings = tenants.reduce((n, c) => n + c.money, 0) / Math.max(1, tenants.length);
        // Demand lifts rents only while tenants can still afford them.
        b.rent = clamp(b.rent + (occupancy < .5 || tenants.length && savings < b.rent * 3 ? -1 : occupancy > .9 && savings > b.rent * 6 ? 1 : 0), 12, 48);
      }
      if (b.kind === 'office' || b.kind === 'shop') {
        if (b.open) { b.cash = Math.min(4000, b.cash - this.overhead(b)); b.badDays = b.cash < 0 ? b.badDays + 1 : 0; if (b.badDays >= 2) { b.open = false; b.badDays = 0; for (const c of live()) if (c.job === b.id) { c.job = null; if (c.activity === 'work') this.startTrip(c, s.buildings[c.home], 'home'); } this.event(`${b.name} closed after sustained losses.`); } }
        else {
          // A closed business comes back after a few days, once customers or job seekers justify it.
          b.badDays++;
          const openShops = s.buildings.filter(o => o.kind === 'shop' && o.open).length, demand = b.kind === 'shop' ? live().length / (openShops + 1) >= 20 : live().filter(c => c.job === null).length >= 3 && s.policies.tax <= 25;
          if (b.badDays >= 4 && demand && this.hasAccess(b.id) && this.metrics().happiness > 50) { b.open = true; b.cash = 800; b.badDays = 0; this.event(`${b.name} reopened with new private investment.`); }
        }
      }
    }
    // A troubled city empties over days, leaving time to change course. Larger towns change faster in both directions.
    let leaving = Math.max(8, Math.round(live().length * .04));
    for (const c of live()) {
      c.money = Math.max(-300, c.money - s.buildings[c.home].rent - 12);
      if (c.job === null) { const support = this.fundedServices() * .35; c.money += support; s.treasury -= support; }
      c.strugglingDays = c.money < -80 || c.happiness < 45 ? c.strugglingDays + 1 : 0;
      if (c.strugglingDays >= 2 && leaving-- > 0) { c.active = false; c.trip = null; s.departures++; for (const bus of s.buses) bus.riders = bus.riders.filter(id => id !== c.id); this.event(`${c.name} moved away after struggling with costs or well-being.`); }
    }
    const tenants = new Map<number, number>(), count = (map: Map<number, number>, id: number) => map.set(id, (map.get(id) ?? 0) + 1);
    for (const c of live()) { count(tenants, c.home); if (c.job !== null) count(staff, c.job); }
    const free = (b: Building) => b.capacity - ((b.kind === 'home' ? tenants : staff).get(b.id) ?? 0);
    const employers = () => s.buildings.filter(b => b.open && (b.kind === 'office' || b.kind === 'shop') && free(b) > 0 && this.hasAccess(b.id));
    // People look for work near home first.
    const vacancy = (home: Building) => employers().reduce<Building | null>((best, b) => !best || distance(home, b) < distance(home, best) ? b : best, null);
    for (const c of live()) if (c.job === null && this.hasAccess(c.home)) { const job = vacancy(s.buildings[c.home]); if (!job) break; c.job = job.id; count(staff, job.id); this.explain(c, `Hired at ${job.name}. Starting on the next workday.`); }
    const happiness = this.metrics().happiness, newcomers = happiness > 60 ? Math.max(4, Math.round(live().length * .02)) : 0;
    if (happiness > 62) this.develop(newcomers, () => s.buildings.filter(b => b.kind === 'home' && this.hasAccess(b.id)).reduce((n, b) => n + free(b), 0), () => employers().reduce((n, b) => n + free(b), 0));
    for (let i = 0; i < newcomers; i++) {
      const home = s.buildings.find(b => b.kind === 'home' && free(b) > 0 && this.hasAccess(b.id)), job = home && vacancy(home);
      if (!home || !job) break;
      const reusable = s.citizens.find(c => !c.active), id = reusable?.id ?? s.citizens.length;
      if (id >= MAX_RESIDENTS) { this.event('The town has reached 2,000 residents, the most this simulation can hold.'); break; }
      const c: Citizen = { id, active: true, strugglingDays: 0, name: `${firstNames[(id + s.arrivals) % firstNames.length]} ${lastNames[(id + s.arrivals) % lastNames.length]}`, age: 22 + Math.floor(this.random() * 40), home: home.id, job: job.id, ownsCar: this.random() < .49, offset: Math.floor(this.random() * 85), x: home.x, y: home.y, money: 200, happiness: 75, energy: 90, hunger: 15, activity: 'home', location: home.id, trip: null, workDay: -1, shopDay: -1, parkDay: -1, arrived: s.time, commute: 0, reason: 'Moved here for a home and a job.', log: [], fedAt: s.time, outdoorsAt: s.time };
      s.citizens[id] = c; s.arrivals++; count(tenants, home.id); count(staff, job.id); this.event(`${c.name} moved into ${home.name}.`);
    }
  }
  /** Private builders answer whatever the town is short of: homes, workplaces, shops, then parks for the new streets. */
  private develop(newcomers: number, bedsFree: () => number, jobsFree: () => number) {
    const s = this.state, people = this.population(), day = Math.floor(s.time / 1440), number = (kind: BuildingKind) => s.buildings.filter(b => b.kind === kind).length;
    if (people >= MAX_RESIDENTS) return;
    for (let project = 0; project < 1 + Math.floor(people / 250); project++) {
      const kind: BuildingKind | null = people / Math.max(1, number('shop')) > 42 ? 'shop' : jobsFree() < newcomers * 3 ? 'office' : bedsFree() >= newcomers ? null : number('home') / Math.max(1, number('park')) > 6 ? 'park' : 'home';
      if (!kind) return;
      // Every third day landlords add rooms to an existing home. On the others the town spreads outward.
      if (kind === 'home' && (!s.policies.growth || day % 3 === 0)) {
        const home = s.buildings.filter(b => b.kind === 'home' && b.capacity < MAX_HOME_CAPACITY && this.hasAccess(b.id)).sort((a, b) => a.capacity - b.capacity || b.rent - a.rent || a.id - b.id)[0];
        if (home) { home.capacity += 2; this.event(`${home.name} added rooms for two more residents.`); continue; }
      }
      if (!s.policies.growth) return;
      const site = this.findSite(kind); if (site === null) return;
      const b = this.settle(site, kind); this.event(`${b.name}: private builders extended the town.`);
    }
  }
  private findSite(kind: BuildingKind) {
    if (this.state.buildings.length >= MAX_PLOTS) return null;
    const same = this.state.buildings.filter(b => b.kind === kind), middle = { x: WIDTH / 2, y: HEIGHT / 2 };
    let best: number | null = null, lowest = Infinity;
    for (const node of this.frontier()) {
      // The land must touch a street that is already connected to the rest of town.
      if (!plotEdges(node).some(key => key.split('-').some(n => this.reachable(Number(n))))) continue;
      const p = nodeAt(node), site = { x: p.x + 65, y: p.y + 55 }, beside = neighbors(node).filter(n => this.plotAt(n) !== undefined).length;
      // Stay compact but irregular. Workplaces, shops and parks go where the last one is far away.
      const gap = kind !== 'home' ? Math.min(6, ...same.map(b => distance(b, site) / 120)) : 0;
      const score = distance(site, middle) / 120 - beside * .6 - gap * 1.5 + this.random() * 1.6;
      if (score < lowest) { lowest = score; best = node; }
    }
    return best;
  }
  advance(minutes: number) { if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440 * 7) throw new Error('Advance between zero and seven days.'); this.accumulated += minutes; while (this.accumulated + 1e-9 >= STEP) { this.step(); this.accumulated -= STEP; } }
  tick(seconds: number) { if (!this.paused && Number.isFinite(seconds) && seconds > 0) this.advance(Math.min(seconds, .15) * 8 * this.speed); }
  roadLoad(key: string) { return this.roads.get(key) ?? 0; }
  metrics(): Metrics {
    const cs = this.state.citizens.filter(c => c.active), cars = cs.filter(c => c.trip?.mode === 'car').length;
    const density = [...this.roads.values()];
    return { population: cs.length, happiness: cs.reduce((s, c) => s + c.happiness, 0) / Math.max(1, cs.length), traffic: density.length ? clamp(density.reduce((s, n) => s + Math.max(0, n - 1), 0) / Math.max(1, cars) * 100) : 0, pollution: clamp(cars * 1.2 + this.state.buses.length * 1.8), commute: this.state.commuteTimes.length ? this.state.commuteTimes.reduce((s, n) => s + n, 0) / this.state.commuteTimes.length : 0, employed: cs.filter(c => c.job !== null).length, walking: cs.filter(c => c.trip && (c.trip.mode === 'walk' || ['to-stop','from-stop'].includes(c.trip.stage))).length, driving: cars, riding: cs.filter(c => c.trip?.stage === 'riding').length, waiting: cs.filter(c => c.trip?.stage === 'waiting').length, trips: this.state.trips };
  }
  private sample() { const m = this.metrics(); this.state.history.push({ time: this.state.time, happiness: m.happiness, traffic: m.traffic, commute: m.commute, treasury: this.state.treasury }); this.state.history = this.state.history.slice(-192); }
}

// Reject malformed local files before replacing a running city.
const finite = z.number().finite(), index = z.number().int().nonnegative();
const pointSchema = z.object({ x: finite.min(-60000).max(60000), y: finite.min(-60000).max(60000) });
const activitySchema = z.enum(['home', 'work', 'shopping', 'relaxing', 'traveling']);
const logSchema = z.array(z.object({ time: finite.nonnegative(), text: z.string().max(2000) }));
const snapshotSchema = z.object({
  version: z.literal(2), name: z.string().min(1).max(60), seed: index, rng: index, time: finite.nonnegative(), revision: index, arrivals: index, departures: index, remainder: finite.min(-1e-6).max(STEP),
  treasury: finite, fares: finite, wages: finite, trips: index, commuteTimes: z.array(finite.nonnegative()).max(MAX_RESIDENTS),
  roads: z.array(z.string()).max(MAX_PLOTS * 4), busStops: z.array(index).min(2).max(18),
  buildings: z.array(pointSchema.extend({ id: index, kind: z.enum(['home','office','shop','park','service','empty']), name: z.string().max(120), node: index, district: z.string().max(120), capacity: index.max(100), rent: finite.min(0).max(100), cash: finite, open: z.boolean(), badDays: index } )).min(48).max(MAX_PLOTS),
  policies: z.object({ growth: z.boolean(), buses: index.max(6), fare: finite.min(0).max(6), tax: finite.min(0).max(35), services: finite.min(0).max(100), rain: z.boolean(), roadClosed: z.boolean() }),
  citizens: z.array(pointSchema.extend({ id: index, active: z.boolean(), strugglingDays: index, name: z.string().max(120), age: finite.min(0).max(120), home: index, job: index.nullable(), ownsCar: z.boolean(), offset: finite, money: finite, happiness: finite.min(0).max(100), energy: finite.min(0).max(100), hunger: finite.min(0).max(100), activity: activitySchema, location: index, workDay: finite, shopDay: finite, parkDay: finite, arrived: finite, commute: finite, reason: z.string().max(2000), log: logSchema.max(8), fedAt: finite, outdoorsAt: finite, trip: z.object({ destination: index, purpose: activitySchema, mode: z.enum(['walk','car','bus']), stage: z.enum(['direct','to-stop','waiting','riding','from-stop','parking','blocked']), path: z.array(pointSchema).max(1000), index: index.max(1000), started: finite, startStop: index.max(62), endStop: index.max(62), busId: index.max(5).nullable(), parkingUntil: finite.optional(), waitingSince: finite.optional() }).nullable() })).min(1).max(MAX_RESIDENTS),
  buses: z.array(pointSchema.extend({ id: index.max(5), direction: z.union([z.literal(1), z.literal(-1)]), routeIndex: index.max(17), dwell: finite, riders: z.array(index).max(BUS_CAPACITY) })).max(6),
  events: logSchema.max(30), history: z.array(z.object({ time: finite, happiness: finite, traffic: finite, commute: finite, treasury: finite })).max(192),
});
export const MAX_SAVE_SIZE = 6000000;
export function validateSnapshot(snapshot: string): CityState {
  if (snapshot.length > MAX_SAVE_SIZE) throw new Error('This city save is too large.');
  const raw = JSON.parse(snapshot);
  if (raw.version === 1) { Object.assign(raw, { version: 2, name: 'Linden', buildings: structuredClone(BUILDINGS), roads: ROADS.map(r => r.key), busStops: [...BUS_STOPS], revision: 0, arrivals: 0, departures: 0, remainder: 0 }); if (Array.isArray(raw.citizens)) raw.citizens.forEach((c: Citizen) => Object.assign(c, { active: true, strugglingDays: 0 })); }
  // Saves from before two-way buses and lasting needs: put buses back on a corner and start everyone fed and rested.
  if (Array.isArray(raw.buses)) raw.buses.forEach((b: Bus, i: number) => { if (b && b.direction === undefined && NODES[BUS_ROUTE[b.routeIndex]]) Object.assign(b, { direction: i % 2 ? -1 : 1, ...NODES[BUS_ROUTE[b.routeIndex]] }); });
  if (Array.isArray(raw.citizens)) raw.citizens.forEach((c: Citizen) => { if (c && c.fedAt === undefined) Object.assign(c, { fedAt: raw.time, outdoorsAt: raw.time }); });
  if (raw.policies && raw.policies.growth === undefined) raw.policies.growth = true;
  const result = snapshotSchema.safeParse(raw);
  if (!result.success) throw new Error('This city save is incomplete or damaged. Your current city was kept.');
  const s = result.data as CityState, plots = s.buildings.length, near = (node: number) => gridOf(node).every(v => Math.abs(v) <= FARTHEST) && nodeId(...gridOf(node)) === node;
  const bad = s.buildings.some((b, i) => b.id !== i || !near(b.node) || i < BUILDINGS.length && b.node !== BUILDINGS[i].node || b.x !== nodeAt(b.node).x + 65 || b.y !== nodeAt(b.node).y + 55) || new Set(s.buildings.map(b => b.node)).size !== plots
    || s.roads.some(key => { const road = roadOf(key); return !road || !near(road.a) || !near(road.b); }) || new Set(s.roads).size !== s.roads.length
    || s.busStops.some(n => !BUS_ROUTE.includes(n)) || new Set(s.busStops).size !== s.busStops.length
    || BUS_ROUTE.some((n, i) => !s.roads.includes(edgeKey(n, BUS_ROUTE[(i + 1) % BUS_ROUTE.length])))
    || s.buses.length !== s.policies.buses || s.buses.some((b, i) => b.id !== i || new Set(b.riders).size !== b.riders.length || b.riders.some(id => !s.citizens[id]?.active || s.citizens[id].trip?.busId !== b.id || s.citizens[id].trip?.stage !== 'riding'))
    || s.citizens.some((c, i) => c.id !== i || c.home >= plots || c.location >= plots || (c.job !== null && c.job >= plots) || (c.trip !== null && c.trip.destination >= plots) || (c.active && (s.buildings[c.home].kind !== 'home' || (c.job !== null && !['office','shop'].includes(s.buildings[c.job].kind)))) || (c.trip?.stage === 'riding' && !s.buses.some(b => b.id === c.trip?.busId && b.riders.includes(i))));
  if (bad) throw new Error('This city save has invalid references. Your current city was kept.');
  return raw as CityState;
}
