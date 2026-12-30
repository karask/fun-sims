import { Body, Elements, G, MAX_DAY, MIN_DAY, PLANETS, Vec, add, integrate, length, position, referenceBodies, scale, sub } from './engine';

/** A launch relative to Earth that reaches Mars. Distances in AU, times in days. */
export interface MarsTransfer { day: number; flightDays: number; offset: Vec; velocity: Vec; }

/** Release point: outside most of Earth's pull, about 900,000 km away. */
const RELEASE = .006;
/** Earth and Mars line up again every 780 days, so this always contains a launch window. */
const SEARCH_DAYS = 800;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const velocityOf = (planet: Elements, day: number) => scale(sub(position(planet, day + .001), position(planet, day - .001)), 500);

/** Lambert's problem around the Sun with universal variables: the departure and
 * arrival velocities joining two positions in a given time, prograde, under one turn. */
function lambert(from: Vec, to: Vec, days: number): { depart: Vec; arrive: Vec } | null {
  const r1 = length(from), r2 = length(to);
  const turn = Math.acos(Math.max(-1, Math.min(1, dot(from, to) / r1 / r2)));
  const angle = from[0] * to[1] - from[1] * to[0] >= 0 ? turn : 2 * Math.PI - turn;
  const A = Math.sin(angle) * Math.sqrt(r1 * r2 / (1 - Math.cos(angle)));
  if (!Number.isFinite(A) || Math.abs(A) < 1e-9) return null;
  const at = (z: number) => {
    const s = Math.sqrt(Math.abs(z));
    const C = z > 1e-6 ? (1 - Math.cos(s)) / z : z < -1e-6 ? (Math.cosh(s) - 1) / -z : 1 / 2 - z / 24;
    const S = z > 1e-6 ? (s - Math.sin(s)) / s ** 3 : z < -1e-6 ? (Math.sinh(s) - s) / s ** 3 : 1 / 6 - z / 120;
    const y = r1 + r2 + A * (z * S - 1) / Math.sqrt(C);
    return { y, time: y < 0 ? -1 : ((y / C) ** 1.5 * S + A * Math.sqrt(y)) / Math.sqrt(G) };
  };
  let low = -30, high = 4 * Math.PI ** 2 - 1e-6;
  for (let i = 0; i < 50; i++) { const middle = (low + high) / 2; if (at(middle).time < days) low = middle; else high = middle; }
  const { y, time } = at((low + high) / 2);
  if (Math.abs(time - days) > .01) return null;
  const f = 1 - y / r1, g = A * Math.sqrt(y / G), gDot = 1 - y / r2;
  return { depart: scale(sub(to, scale(from, f)), 1 / g), arrive: scale(sub(scale(to, gDot), from), 1 / g) };
}

/** Miss vector at Mars, using the sandbox's gravity. The outer moons are merged into
 * their planets: their pull on the probe is almost the same, without the tiny steps they need. */
function miss(start: Body[], offset: Vec, velocity: Vec, days: number): Vec {
  const bodies: Body[] = start.map(b => ({ ...b, p: [...b.p], v: [...b.v] }));
  const earth = bodies.find(b => b.id === 'earth')!, mars = bodies.find(b => b.id === 'mars')!;
  const probe: Body = { ...earth, id: 'probe', mass: 0, p: add(earth.p, offset), v: add(earth.v, velocity) };
  bodies.push(probe);
  // Leaving out Mars's own pull keeps the correction smooth. In the sandbox it only draws the probe in.
  mars.mass = 0;
  for (let t = 0; t < days;) {
    const nearEarth = length(sub(probe.p, earth.p));
    const dt = Math.min(days - t, Math.max(.02, Math.min(.25, nearEarth * 2)));
    integrate(bodies, dt); t += dt;
  }
  return sub(probe.p, mars.p);
}

/** Solve a 3×3 linear system whose columns are given, by Cramer's rule. */
function solve(columns: Vec[], right: Vec): Vec {
  const det = (a: Vec, b: Vec, c: Vec) => a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
  const [a, b, c] = columns, d = det(a, b, c);
  return [det(right, b, c) / d, det(a, right, c) / d, det(a, b, right) / d];
}

/** Find the most economical launch to Mars on or after a date, then correct it for the
 * pull of the other bodies. Searches earlier only when the reference dates run out. */
export function planMarsTransfer(from: number): MarsTransfer {
  const earthOrbit = PLANETS.find(p => p.id === 'earth')!, marsOrbit = PLANETS.find(p => p.id === 'mars')!;
  const first = Math.max(MIN_DAY, Math.min(from, MAX_DAY - SEARCH_DAYS));
  let best = { cost: Infinity, day: first, flight: 0, excess: [0, 0, 0] as Vec };
  const consider = (day: number, flight: number) => {
    const earth = position(earthOrbit, day), path = lambert(earth, position(marsOrbit, day + flight), flight);
    if (!path) return;
    const excess = sub(path.depart, velocityOf(earthOrbit, day));
    const cost = length(excess) + length(sub(path.arrive, velocityOf(marsOrbit, day + flight)));
    if (cost < best.cost) best = { cost, day, flight, excess };
  };
  for (let day = first; day <= first + SEARCH_DAYS; day += 8) for (let flight = 140; flight <= 340; flight += 10) consider(day, flight);
  const { day, flight, excess } = best;
  const bodies = referenceBodies(day);
  for (const moon of bodies.filter(b => b.kind === 'moon' && b.id !== 'moon')) bodies.find(b => b.id === moon.parent)!.mass += moon.mass;
  const start = bodies.filter(b => b.kind !== 'moon' || b.id === 'moon');
  const earthMass = start.find(b => b.id === 'earth')!.mass;
  const offset = scale(excess, RELEASE / length(excess));
  // Leaving Earth's gravity costs speed, so start above the speed wanted far away.
  let velocity = scale(excess, Math.sqrt(length(excess) ** 2 + 2 * G * earthMass / RELEASE) / length(excess));
  for (let round = 0; round < 6; round++) {
    const error = miss(start, offset, velocity, flight);
    if (length(error) < 1e-7) break;
    const h = 1e-6;
    const columns = [0, 1, 2].map(k => { const v: Vec = [...velocity]; v[k] += h; return scale(sub(miss(start, offset, v, flight), error), 1 / h); });
    velocity = sub(velocity, solve(columns, error));
  }
  return { day, flightDays: flight, offset, velocity };
}
