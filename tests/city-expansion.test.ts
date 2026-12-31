import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUILD_COST, BUILDINGS, CityEngine, LAND_COST, NODES, ROADS, cityBounds, cornerName, gridOf, nodeAt, nodeId, roadFromId, roadId, roadOf, streetName } from '../lib/city/engine';
import { CityScene, fitCityDistance } from '../lib/city/scene';
import { transform } from '../lib/city/renderer';

let passed = 0;
function test(name: string, run: () => void) { run(); passed++; console.log(`PASS city expansion: ${name}`); }
const sceneOf = (city: CityEngine) => new CityScene(city.state.citizens.length, undefined, city.state, { segments: city.segments(), frontier: city.frontier() });

test('grid positions work in every direction and keep the founding ids', () => {
  for (let i = 0; i < 63; i++) { assert.equal(nodeId(...gridOf(i)), i); assert.deepEqual(nodeAt(i), NODES[i]); }
  for (const [c, r] of [[-1, 0], [-40, -7], [9, 6], [300, -300], [0, 7]] as const) { assert.deepEqual(gridOf(nodeId(c, r)), [c, r]); assert.deepEqual(nodeAt(nodeId(c, r)), { x: 95 + c * 130, y: 95 + r * 110 }); }
  for (const { key } of ROADS) assert.deepEqual(roadFromId(roadId(key)), roadOf(key));
  assert.equal(roadOf('0-2'), null); assert.equal(roadOf('x-1'), null); assert.equal(roadOf('1-0'), null);
  assert.deepEqual(cityBounds(BUILDINGS), { minX: 0, maxX: 1230, minY: 0, maxY: 850 });
});
test('open land costs its price, adds streets and works as part of town', () => {
  const city = new CityEngine(), before = city.state.treasury, west = nodeId(-1, 0), b = city.openLand(west, 'home');
  assert.equal(before - city.state.treasury, LAND_COST + BUILD_COST.home); assert.equal(b.district, 'Westside'); assert.equal(city.hasAccess(b.id), true); assert.equal(city.plotAt(west), b.id);
  assert.ok(city.frontier().includes(nodeId(-2, 0)) && !city.frontier().includes(west)); assert.ok(city.route(b.node, 62).length > 10);
  const key = city.segments().find(r => r.a === west)!.key; city.toggleRoad(key); assert.equal(city.hasRoad(key), false); city.toggleRoad(key);
  const copy = new CityEngine(); copy.restore(city.checkpoint()); assert.equal(copy.checkpoint(), city.checkpoint());
});
test('land away from town, or without a budget, is refused without changes', () => {
  const city = new CityEngine(), before = city.checkpoint();
  assert.throws(() => city.openLand(nodeId(20, 20), 'home'), /beside the town/); assert.throws(() => city.openLand(0, 'home'), /beside the town/); assert.equal(city.checkpoint(), before);
  city.state.treasury = 100; const poor = city.checkpoint(); assert.throws(() => city.openLand(nodeId(-1, 0), 'home'), /treasury/); assert.equal(city.checkpoint(), poor);
});
test('a contented town spreads by itself, and stops when told to', () => {
  const free = new CityEngine(), held = new CityEngine(); held.setPolicy('growth', false);
  for (let day = 0; day < 30; day++) { free.advance(1440); held.advance(1440); }
  assert.equal(held.state.buildings.length, BUILDINGS.length);
  const added = free.state.buildings.slice(BUILDINGS.length); assert.ok(added.length >= 15, String(added.length)); assert.ok(added.filter(b => b.kind === 'home').length > added.length / 2, 'Mostly homes');
  assert.ok(free.metrics().population > held.metrics().population + 50); assert.ok(added.every(b => free.hasAccess(b.id)));
  assert.equal(new Set(free.state.buildings.map(b => b.node)).size, free.state.buildings.length);
  const suburb = added.find(b => b.kind === 'home')!; assert.ok(free.state.citizens.some(c => c.active && c.home === suburb.id && c.commute > 0), 'Suburban residents reach their jobs');
  const copy = new CityEngine(); copy.restore(free.checkpoint()); copy.advance(600); free.advance(600); assert.equal(copy.checkpoint(), free.checkpoint());
});
test('a larger town needs more public services', () => {
  const small = new CityEngine(); assert.equal(small.servicesNeeded(), 2);
  const template = small.state.citizens[0]; for (let i = 0; i < 400; i++) small.state.citizens.push({ ...structuredClone(template), id: small.state.citizens.length }); assert.equal(small.servicesNeeded(), 5);
});
test('street names stay readable and unique beyond the old town', () => {
  const city = new CityEngine(); city.state.treasury = 1e6; for (const [c, r] of [[-1, 0], [-1, -1], [8, 5], [8, 6], [3, -1]]) city.openLand(nodeId(c, r), 'park');
  const names = city.segments().map(r => streetName(r.key)); assert.equal(new Set(names).size, names.length); assert.equal(cornerName(nodeId(-1, -1)), 'Street N1 & Avenue W1');
});
test('the 3D view covers an expanded town and offers its open land', () => {
  const city = new CityEngine(); city.state.treasury = 1e6; for (let i = 1; i <= 5; i++) city.openLand(nodeId(-i, 2), i % 2 ? 'home' : 'office');
  const model = sceneOf(city), display = { layer: 'happiness' as const, labels: true, busRoute: true, selection: { kind: 'land' as const, id: nodeId(-6, 2) }, follow: false }; model.update(city, display);
  assert.equal(model.buildings.size, 53); assert.equal(model.roads.size, city.state.roads.length); const { minX, maxX, minY, maxY } = model.bounds; assert.equal(minX, -650);
  const at = (x: number, y: number) => model.pick(new THREE.Raycaster(new THREE.Vector3(x, 500, y), new THREE.Vector3(0, -1, 0)));
  const plot = city.state.buildings[52]; assert.deepEqual(at(plot.x, plot.y), { kind: 'building', id: 52 });
  const land = nodeAt(nodeId(-6, 2)); assert.deepEqual(at(land.x + 65, land.y + 55), { kind: 'land', id: nodeId(-6, 2) });
  const street = roadOf(city.segments().find(r => r.a === nodeId(-5, 2))!.key)!, p = nodeAt(street.a), q = nodeAt(street.b); assert.deepEqual(at((p.x + q.x) / 2, (p.y + q.y) / 2), { kind: 'road', id: roadId(street.key) });
  const camera = new THREE.PerspectiveCamera(42, 1.4, 1, 20000); camera.position.copy(model.center).add(new THREE.Vector3(.82, 1.08, 1).normalize().multiplyScalar(fitCityDistance(1.4, 42, maxX - minX, maxY - minY))); camera.lookAt(model.center); camera.updateMatrixWorld();
  for (const x of [minX, maxX]) for (const z of [minY, maxY]) { const v = new THREE.Vector3(x, 0, z).project(camera); assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1); }
  let meshes = 0; model.scene.traverse(o => { if (o instanceof THREE.Mesh && o.visible) meshes++; }); assert.ok(meshes < 220, `${meshes} separate meshes`); model.dispose();
  assert.ok(transform(800, 600, { x: 0, y: 0, zoom: .1 }).scale > 0);
});
test('saves from before open land still load', () => {
  const city = new CityEngine(); city.advance(300); const old = JSON.parse(city.checkpoint()); delete old.policies.growth; const loaded = new CityEngine(); loaded.restore(JSON.stringify(old)); assert.equal(loaded.state.policies.growth, true); loaded.advance(1440);
  for (const change of [(s: typeof old) => { s.buildings[47].node = 5; }, (s: typeof old) => { s.roads.push('0-2'); }, (s: typeof old) => { s.citizens[0].home = 900; }]) { const bad = JSON.parse(city.checkpoint()); change(bad); assert.throws(() => new CityEngine().restore(JSON.stringify(bad))); }
});
console.log(`TOTAL ${passed} city expansion checks passed.`);
