import assert from 'node:assert/strict';
import { BUS_ROUTE, CityEngine, LOOP_LENGTH, ROADS, cornerName, loopDistance, nextOnLoop, streetName, type BuildingKind, type Policies } from '../lib/city/engine';

// Every choice offered to the player should move the city, and in the direction a player would expect.
let passed = 0;
function test(name: string, run: () => void) { run(); passed++; console.log(`PASS city balance: ${name}`); }
interface Outcome { commute: number; happiness: number; treasury: number; population: number; busTrips: number; city: CityEngine }
function simulate(days: number, policies: Partial<Policies> = {}, prepare?: (city: CityEngine) => void, seed?: number): Outcome {
  const city = new CityEngine(seed); prepare?.(city);
  for (const [key, value] of Object.entries(policies)) city.setPolicy(key as keyof Policies, value as never);
  const trips = new Set<unknown>();
  for (let i = 0; i < days * 72; i++) { city.advance(20); for (const c of city.state.citizens) if (c.trip?.mode === 'bus') trips.add(c.trip); }
  const m = city.metrics(); return { commute: m.commute, happiness: m.happiness, treasury: city.state.treasury, population: m.population, busTrips: trips.size, city };
}
const without = (kind: BuildingKind) => (city: CityEngine) => { city.state.treasury = 1e6; for (const b of city.state.buildings) if (b.kind === kind) city.build(b.id, 'empty'); city.state.treasury = 18000; };
const DAYS = 5, usual = simulate(DAYS);

test('buses run both ways, and the shorter way around is known', () => {
  const city = new CityEngine(); assert.deepEqual(city.state.buses.map(b => b.direction), [1, -1, 1, -1]);
  assert.equal(loopDistance(10, 12, 1), 260); assert.equal(loopDistance(10, 12, -1), LOOP_LENGTH - 260);
  for (const bus of city.state.buses) assert.equal(Math.abs(nextOnLoop(bus) - bus.routeIndex) % (BUS_ROUTE.length - 2), 1);
});
test('more buses shorten commutes and no buses lengthen them', () => {
  const none = simulate(DAYS, { buses: 0 }), many = simulate(DAYS, { buses: 6, fare: 0 });
  assert.ok(none.commute > usual.commute + 8, `${none.commute} vs ${usual.commute}`); assert.ok(many.commute < usual.commute, `${many.commute} vs ${usual.commute}`);
  assert.ok(none.happiness < usual.happiness); assert.ok(many.treasury < usual.treasury);
});
test('high fares cost riders and longer commutes', () => {
  const dear = simulate(DAYS, { fare: 6 }); assert.ok(dear.busTrips < usual.busTrips * .7, `${dear.busTrips} vs ${usual.busTrips}`); assert.ok(dear.commute > usual.commute);
});
test('closing Market Street slows commutes and starves its offices', () => {
  const closed = simulate(DAYS, { roadClosed: true }), cash = (o: Outcome) => o.city.state.buildings.filter(b => b.kind === 'office' && b.node >= 29 && b.node <= 33).reduce((n, b) => n + b.cash, 0);
  assert.ok(closed.commute > usual.commute + 2, `${closed.commute} vs ${usual.commute}`); assert.ok(cash(closed) < cash(usual) * .8);
});
test('no tax drains the treasury and cuts services; a heavy tax drives employers and residents away', () => {
  const free = simulate(8, { tax: 0 }); assert.ok(free.treasury < 0); assert.ok(free.city.fundedServices() < free.city.state.policies.services);
  const heavy = simulate(18, { tax: 35 }); assert.ok(heavy.city.state.buildings.some(b => b.kind === 'office' && !b.open)); assert.ok(heavy.population < 192, String(heavy.population));
  heavy.city.setPolicy('tax', 15); for (let i = 0; i < 14; i++) heavy.city.advance(1440);
  assert.ok(heavy.city.metrics().happiness > heavy.happiness + 10); assert.ok(heavy.city.state.buildings.filter(b => b.kind === 'office' && b.open).length >= 5, 'Employers return once taxes fall');
});
test('residents need shops and parks', () => {
  const hungry = simulate(DAYS, { growth: false }, without('shop')), grey = simulate(DAYS, { growth: false }, without('park'));
  assert.ok(hungry.happiness < usual.happiness - 15); assert.ok(hungry.population < usual.population - 5); assert.ok(grey.happiness < usual.happiness - 8);
  new CityEngine().restore(hungry.city.checkpoint());
});
test('a closed shop reopens when enough customers are left', () => {
  const city = new CityEngine(), shop = city.state.buildings.find(b => b.kind === 'shop')!; shop.cash = -5000; shop.badDays = 1; city.advance(1440); assert.equal(shop.open, false);
  for (let i = 0; i < 5; i++) city.advance(1440); assert.equal(shop.open, true);
});
test('a contented city stays solvent and keeps growing', () => {
  for (const seed of [1847, 3]) { const city = simulate(14, {}, undefined, seed); assert.ok(city.population > 198, String(city.population)); assert.ok(city.treasury > 10000 && city.treasury < 40000, String(city.treasury)); assert.ok(city.city.state.buildings.every(b => b.open)); }
});
test('saves from before two-way buses still load and keep running', () => {
  const city = new CityEngine(); city.advance(200); const old = JSON.parse(city.checkpoint());
  for (const bus of old.buses) delete bus.direction; for (const c of old.citizens) { delete c.fedAt; delete c.outdoorsAt; }
  const loaded = new CityEngine(); loaded.restore(JSON.stringify(old)); assert.deepEqual(loaded.state.buses.map(b => b.direction), [1, -1, 1, -1]); loaded.advance(1440); assert.ok(Number.isFinite(loaded.metrics().happiness));
});
test('every street and corner has its own readable name', () => {
  assert.equal(new Set(ROADS.map(r => streetName(r.key))).size, ROADS.length); assert.equal(streetName('30-31'), 'Market Street, block 4'); assert.equal(cornerName(10), 'Linden Street & Avenue 2');
});
console.log(`TOTAL ${passed} city balance checks passed.`);
