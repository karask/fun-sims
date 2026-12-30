import assert from 'node:assert/strict';
import {AntSimulation} from '../lib/simulation/engine';
import {ColonyState} from '../lib/simulation/types';
import {validateSave} from '../lib/simulation/validation';
import {isOpen} from '../lib/simulation/spatial';
// The runner splits these long checks between processes; each one is independent.
const [part,parts]=(process.env.SURVIVAL_PART??'0/1').split('/').map(Number);
let passed=0,index=0;
function test(name:string,fn:()=>void){if(index++%parts!==part)return;const start=performance.now();fn();passed++;console.log(`PASS ${name} (${((performance.now()-start)/1000).toFixed(1)} s)`);}
const workers=(s:ColonyState)=>s.ants.filter(a=>a.task!=='queen').length;
const alive=(s:ColonyState)=>s.ants.some(a=>a.task==='queen');

test('nectar and water refill in place without exceeding their original size',()=>{
 const sim=new AntSimulation(5,0);sim.state.ants=[];
 for(const r of sim.state.resources)r.amount=r.kind==='water'?r.initial:0;
 const ids=sim.state.resources.map(r=>r.id);sim.step(1800);
 for(const r of sim.state.resources){
  if(r.kind==='carbohydrate'){assert.ok(r.amount>r.initial*.03&&r.amount<r.initial*.1);assert.ok(ids.includes(r.id));}
  if(r.kind==='water')assert.equal(r.amount,r.initial);
 }
});
test('eaten protein is replaced elsewhere on open ground, and erased food stays gone',()=>{
 const sim=new AntSimulation(6,0);sim.state.ants=[];const old=sim.state.resources.find(r=>r.kind==='protein')!;old.amount=0;
 sim.step(36000);
 const next=sim.state.resources.filter(r=>r.kind==='protein');assert.equal(next.length,1);
 assert.notEqual(next[0].id,old.id);assert.ok(next[0].amount>0);assert.ok(isOpen(sim.state,next[0],'surface',25));
 validateSave(sim.state);sim.state.resources=[];sim.step(36000);assert.equal(sim.state.resources.length,0);
});
test('workers without food die of hunger instead of resting forever',()=>{
 const sim=new AntSimulation(28471);sim.state.resources=[];sim.state.brood=[];sim.state.stores={carbohydrate:0,protein:0,water:0};
 sim.step(500*30);const early=workers(sim.state);sim.step(1300*30);
 assert.ok(early>150,`Famine was abrupt: ${early} left after 500 s`);
 assert.ok(workers(sim.state)<20,`${workers(sim.state)} workers survived 30 minutes without food`);
});
test('a hungry colony with empty stores searches for food and recovers',()=>{
 const sim=new AntSimulation(28471);const s=sim.state;s.stores={carbohydrate:0,protein:0,water:0};
 for(const a of s.ants){a.view='nest';a.x=680;a.y=380;a.hunger=.8;a.task=a.task==='queen'?'queen':'resting';}
 sim.step(600*30);assert.ok(alive(s));assert.ok(workers(s)>150,`Only ${workers(s)} recovered`);assert.ok(s.stores.carbohydrate>0);
});
test('scent trails bring home clearly more food than the same colony without scent',()=>{
 const collect=(seed:number,scent:boolean)=>{
  const sim=new AntSimulation(seed),s=sim.state;for(const k of ['carbohydrate','protein','water'] as const)s.stores[k]=0;
  let total=0;const last={...s.stores};s.stores.carbohydrate=45;last.carbohydrate=45;
  for(let i=1;i<=600*30;i++){sim.step();if(!scent&&i%6===0)s.pheromones.fill(0);for(const k of ['carbohydrate','protein','water'] as const){total+=Math.max(0,s.stores[k]-last[k]);last[k]=s.stores[k];}}
  return total;
 };
 let withScent=0,without=0;for(const seed of [1,2,3]){withScent+=collect(seed,true);without+=collect(seed,false);}
 console.log(`Collected with scent ${withScent.toFixed(0)}, without ${without.toFixed(0)}: ${((withScent/without-1)*100).toFixed(0)}% more`);
 assert.ok(withScent>without*1.15);
});
test('an untouched default colony keeps its queen and grows for 75 simulated minutes',()=>{
 const sim=new AntSimulation();for(let i=0;i<75;i++){sim.step(1800);assert.ok(alive(sim.state),`Queen died in minute ${i+1}`);}
 const s=sim.state;assert.ok(workers(s)>300);assert.ok(s.brood.length>10);assert.ok(s.stores.carbohydrate>0&&s.stores.protein>0);validateSave(s);
 console.log(JSON.stringify({workers:workers(s),brood:s.brood.length,stores:s.stores}));
});
test('a colony at the fastest life-cycle rate survives 40 simulated minutes',()=>{
 const sim=new AntSimulation();sim.command({type:'settings',settings:{lifecycle:4}});sim.step(40*1800);
 assert.ok(alive(sim.state));assert.ok(workers(sim.state)>150,`Only ${workers(sim.state)} workers left`);assert.ok(sim.state.brood.length>0);validateSave(sim.state);
});
console.log(`${passed} survival checks passed.`);
