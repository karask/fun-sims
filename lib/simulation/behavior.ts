import { Ant, Brood, ColonyState, Debris, Point, Resource, ResourceKind, Task, WORLD, CELL, NEST_CENTER, NEST_LAYER_SIZE } from './types';
import { SpatialIndex, NestRoutes, cellIndex, cellPoint, clamp, distance, isOpen, neighbors,nearestOpenNestPoint } from './spatial';
import { deposit, scentAt, fieldIndex } from './pheromones';
import { random } from './engine';
import {NURSERY,CHAMBERS,FOOD_STORES} from './nest-volume';
import { respondToThreat } from './encounters';
import { localConditions } from './learning';
import { STARVING } from './physiology';
export const MEMORY_ERROR=150;
export const QUEEN_CHAMBER={x:680,y:390,z:NEST_CENTER};
export class BehaviorContext {
 surfaceAnts=new SpatialIndex<Ant>(50);ants=new SpatialIndex<Ant>(40);resources=new SpatialIndex<Resource>(70);brood=new SpatialIndex<Brood>(45);debris=new SpatialIndex<Debris>(50);routes=new NestRoutes();
 rebuild(s:ColonyState){this.surfaceAnts.rebuild(s.ants.filter(a=>a.alive&&a.view==='surface'));this.ants.rebuild(s.ants.filter(a=>a.alive));this.resources.rebuild(s.resources.filter(r=>r.amount>0));this.brood.rebuild(s.brood.filter(b=>b.carriedBy===null));this.debris.rebuild(s.debris.filter(d=>d.carriedBy===null));}
}
export function setTask(a:Ant,task:Task,reason:string){if(a.reason!==reason){a.history.unshift(reason);a.history=a.history.slice(0,4);}if(a.task!==task)a.timer=0;a.task=task;a.reason=reason;}
function steer(a:Ant,target:Point,dt:number,noise=0){const desired=Math.atan2(target.y-a.y,target.x-a.x)+noise;const delta=Math.atan2(Math.sin(desired-a.angle),Math.cos(desired-a.angle));a.angle+=clamp(delta,-4*dt,4*dt);}
export function move(s:ColonyState,a:Ant,dt:number,target:Point|null,ctx:BehaviorContext){
 const speed=a.task==='queen'?1.5:a.cargo?17:22+6*a.tendency;let waypoint=target;
 if(a.view==='nest'&&target)waypoint=ctx.routes.next(s,a,target);
 if(waypoint)steer(a,waypoint,dt);
 const step=speed*dt;
 let p={x:a.x+Math.cos(a.angle)*step,y:a.y+Math.sin(a.angle)*step,z:a.z};
 if(a.view==='nest'){
  if(!waypoint)return;
  const d=distance(a,waypoint),f=Math.min(1,step/(d||1));
  p={x:a.x+(waypoint.x-a.x)*f,y:a.y+(waypoint.y-a.y)*f,z:a.z+((waypoint.z??NEST_CENTER)-a.z)*f};
 }
 if(isOpen(s,p,a.view)){a.x=p.x;a.y=p.y;a.z=p.z;}else{a.angle+=(a.id%2===0?1:-1)*dt*7;if(a.timer>8&&a.view==='surface'&&!a.cargo){a.target=null;a.memory=null;setTask(a,'exploring','A blocked path calls for another route');}}
 if(a.view==='surface'&&s.tick%6===0)s.traffic[fieldIndex(a)]+=.15;
}
/** 1 when a reserve is empty, near 0 when plentiful. Receivers accept scarce food eagerly,
 *  so its carriers mark stronger trails. */
function demand(s:ColonyState,kind:ResourceKind){return 1/(1+s.stores[kind]/50);}
function goHome(s:ColonyState,a:Ant,dt:number,ctx:BehaviorContext){
 if(a.view==='surface'){
 if(a.cargo==='carbohydrate'||a.cargo==='protein'||a.cargo==='water')deposit(s,a,.9*dt*(.4+1.6*demand(s,a.cargo)));
 move(s,a,dt,WORLD.entrance,ctx);if(distance(a,WORLD.entrance)<14){a.view='nest';a.z=NEST_CENTER;a.x=WORLD.nestEntrance.x;a.y=WORLD.nestEntrance.y;a.target={...FOOD_STORES};}
 }else{
 const destination=nearestOpenNestPoint(s,FOOD_STORES);
 move(s,a,dt,destination,ctx);if(distance(a,destination)<35){if(a.cargo==='carbohydrate'||a.cargo==='protein'||a.cargo==='water'){s.stores[a.cargo]+=a.amount;a.amount=0;a.cargo=null;setTask(a,'resting','Unloading the collection in the food stores');a.energy=clamp(a.energy+.1,0,1);a.timer=0;}else if(!a.cargo){setTask(a,'resting','Back in the nest to feed and recover');}}
 }
}
function carryOutside(s:ColonyState,a:Ant,dt:number,ctx:BehaviorContext){
 if(a.view==='nest'){move(s,a,dt,WORLD.nestEntrance,ctx);if(distance(a,WORLD.nestEntrance)<12){a.view='surface';a.z=NEST_CENTER;a.x=WORLD.entrance.x;a.y=WORLD.entrance.y;a.target={...WORLD.midden};}}
 else{move(s,a,dt,WORLD.midden,ctx);if(distance(a,WORLD.midden)<18){if(a.cargo==='soil')s.depositedSoil++;else{const i=s.debris.findIndex(d=>d.id===a.carryingId);if(i>=0)s.debris.splice(i,1);s.removedWaste++;}a.cargo=null;a.carryingId=null;a.target=null;setTask(a,'returning','Waste deposited away from the nest');}}
}
function decide(s:ColonyState,a:Ant,ctx:BehaviorContext){
 if(a.task==='queen'||a.cargo)return;
 const nearby=ctx.ants.query(a,14,16).filter(b=>b.id!==a.id&&b.view===a.view&&b.alive);
 // Food exchange and recruitment require actual local contact.
 const donor=nearby.find(b=>b.hunger<a.hunger-.25);
 if(donor&&a.hunger>.35){const amount=Math.min(.04,(a.hunger-donor.hunger)/3);a.hunger-=amount;donor.hunger+=amount;a.reason='Receiving food from a nearby nestmate';}
 // Contact says that food exists, never where it is: recruits must find the scent trail.
 const recruiter=nearby.find(b=>b.memory&&b.task==='returning'&&b.cargo);
 const foodless=s.stores.carbohydrate<=0&&a.energy>.25;
 if(foodless&&a.hunger>.75&&a.view==='nest'&&distance(a,nearestOpenNestPoint(s,FOOD_STORES))<60){a.target={...WORLD.nestEntrance};setTask(a,'exploring','The food stores are empty: leaving to search');return;}
 if(foodless&&a.hunger>.75&&a.view==='nest'&&a.task==='exploring')return;
 if((a.hunger>.75&&!(foodless&&a.view==='surface'))||a.energy<.18){setTask(a,a.view==='surface'?'returning':'resting','Low reserves: returning to food and rest');a.target={...FOOD_STORES};return;}
 if(a.view==='surface'){
 if(a.task==='returning')return;
 const foods=ctx.resources.query(a,65*s.settings.sensitivity).filter(r=>r.amount>0&&!s.obstacles.some(o=>distance(r,o)<o.radius));
 if(foods.length){foods.sort((x,y)=>distance(a,x)-distance(a,y));const resource=foods[0];a.target={x:resource.x,y:resource.y};a.memory={...a.target};setTask(a,'foraging',`Sensed ${resource.kind==='carbohydrate'?'nectar':resource.kind} nearby`);return;}
 if(a.memory&&distance(a,a.memory)<22){a.memory=null;a.target=null;setTask(a,'exploring','No food near the remembered place');}
 const trail=trailAhead(s,a);
 if(trail&&random(s)>.02+s.settings.exploration*.12){a.target=trail;setTask(a,'foraging','Following a locally sensed pheromone trail');return;}
 if(a.memory){a.target={...a.memory};setTask(a,'foraging','Heading for the remembered area of a food source');return;}
 // A carrier's heading reveals which way it came from, but not how far.
 if(recruiter&&a.task==='exploring'&&random(s)<.5){a.angle=recruiter.angle+Math.PI;a.target=null;setTask(a,'exploring','A returning nestmate signaled that food is available');return;}
 a.angle+=(random(s)-.5)*(1+s.settings.exploration*3);a.target=null;setTask(a,'exploring','Exploring beyond familiar trails');return;
 }
 if(recruiter&&a.age>15&&a.energy>.5&&a.hunger<.6&&['resting','grooming','nursing'].includes(a.task)&&a.carryingId===null&&random(s)<.5){a.target={...WORLD.nestEntrance};setTask(a,'exploring','A returning nestmate signaled that food is available');return;}
 // Once a worker has set out, it keeps going until it reaches the surface.
 if(a.task==='exploring'||a.timer<4/s.settings.flexibility)return;
 if(a.task==='resting'&&(a.energy<.85||a.hunger>.35))return;
 const localBrood=ctx.brood.query(a,95).filter(b=>b.carriedBy===null);
 const dirt=ctx.debris.query(a,70).find(d=>d.view==='nest'&&d.carriedBy===null);
 if(dirt&&(a.tendency>.5||random(s)<.3)){a.target={x:dirt.x,y:dirt.y,z:dirt.z};a.carryingId=dirt.id;setTask(a,'cleaning','Removing waste near occupied chambers');return;}
 const needingCare=localBrood.find(b=>b.care<.75||b.nutrition<.75);
 if(needingCare&&(a.age<35||random(s)<.45)){a.target={x:needingCare.x,y:needingCare.y,z:needingCare.z};a.carryingId=needingCare.id;setTask(a,'nursing','A nearby brood item needs care');return;}
 const crowded=ctx.ants.query(a,45,20).filter(b=>b.view==='nest').length>5;
 if(crowded&&a.tendency>.65){const adjacent=neighbors(cellIndex(a)).filter(i=>!s.nest[i]&&cellPoint(i).y>150);if(adjacent.length){a.target=cellPoint(adjacent[Math.floor(random(s)*adjacent.length)]);setTask(a,'digging','Local crowding is prompting nest expansion');return;}}
 if(random(s)<.065){setTask(a,'grooming','Cleaning antennae and body');return;}
 if(a.age>15&&a.energy>.65&&(a.tendency>.38||a.memory)){
  if(a.memory||random(s)<.05+s.settings.exploration*.2){a.target={...WORLD.nestEntrance};setTask(a,'exploring',a.memory?'Leaving to revisit a learned food source':'Leaving the nest to scout for resources');}
  // Reserves gather by the stores, where returning collectors can recruit them.
  else setTask(a,'resting','Waiting in reserve near the food stores');
  return;
 }
 if(localBrood.length){const b=localBrood[Math.floor(random(s)*localBrood.length)];a.target={x:b.x,y:b.y,z:b.z};a.carryingId=b.id;setTask(a,'nursing','Tending the next generation');return;}
 if(a.task!=='nursing'){a.target={...NURSERY};setTask(a,'nursing','Visiting a familiar brood chamber');}
}
/** Strongest scent just ahead. Ants keep a rough sense of home, so trails are followed outward. */
function trailAhead(s:ColonyState,a:Ant):Point|null{
 const home=distance(a,WORLD.entrance);let best=.2/s.settings.sensitivity,target:Point|null=null;
 for(const offset of [0,-.4,.4,-.8,.8,-1.2,1.2]){
  const angle=a.angle+offset,p={x:a.x+Math.cos(angle)*30,y:a.y+Math.sin(angle)*30};
  if(distance(p,WORLD.entrance)<home+8)continue;
  const value=scentAt(s,p);if(value>best){best=value;target=p;}
 }
 return target;
}
/** At the entrance, choose among all sensed trails in proportion to their strength. */
function departureAngle(s:ColonyState,a:Ant){
 const options=Array.from({length:18},(_,i)=>{const angle=i/18*Math.PI*2;return{angle,value:scentAt(s,{x:a.x+Math.cos(angle)*45,y:a.y+Math.sin(angle)*45})};}).filter(o=>o.value>.2/s.settings.sensitivity);
 let pick=random(s)*options.reduce((sum,o)=>sum+o.value,0);
 for(const o of options){pick-=o.value;if(pick<=0)return o.angle;}
 return a.memory?Math.atan2(a.memory.y-a.y,a.memory.x-a.x):random(s)*Math.PI*2;
}
/** Workers remember the area of a find, not its exact position. */
function roughly(s:ColonyState,p:Point):Point{
 const angle=random(s)*Math.PI*2,error=random(s)*MEMORY_ERROR;
 return{x:clamp(p.x+Math.cos(angle)*error,10,WORLD.width-10),y:clamp(p.y+Math.sin(angle)*error,10,WORLD.height-10)};
}
export function updateBehavior(s:ColonyState,a:Ant,dt:number,ctx:BehaviorContext){
 a.timer+=dt;
 if(respondToThreat(s,a,dt,ctx)){a.decision=0;return;}
 a.decision-=dt;
 if(a.decision<=0){decide(s,a,ctx);a.decision=.7+random(s)*.5;}
 if(a.task==='queen')return;
 if(a.cargo==='soil'||a.cargo==='waste'||a.cargo==='corpse'){carryOutside(s,a,dt,ctx);const d=s.debris.find(d=>d.id===a.carryingId);if(d){d.x=a.x;d.y=a.y;d.z=a.z;d.view=a.view;}return;}
 if(a.cargo==='brood'){
 const b=s.brood.find(b=>b.id===a.carryingId);if(!b){a.cargo=null;a.carryingId=null;return;}move(s,a,dt,a.target,ctx);b.x=a.x;b.y=a.y;b.z=a.z;if(a.target&&distance(a,a.target)<15){b.carriedBy=null;a.carryingId=null;a.cargo=null;a.target=null;setTask(a,'nursing','Brood moved to a more suitable chamber');a.timer=0;}return;
 }
 if(a.cargo==='carbohydrate'||a.cargo==='protein'||a.cargo==='water'||a.task==='returning'){goHome(s,a,dt,ctx);return;}
 if(a.view==='surface'){
 const food=ctx.resources.query(a,35).find(r=>r.amount>0&&distance(a,r)<r.radius+4);
 if(food){const amount=Math.min(.8,food.amount);food.amount-=amount;a.cargo=food.kind;a.amount=amount;a.memory=roughly(s,food);a.target={...WORLD.entrance};a.angle=Math.atan2(WORLD.entrance.y-a.y,WORLD.entrance.x-a.x);setTask(a,'returning','Carrying food home and reinforcing the trail');return;}
 move(s,a,dt,a.target,ctx);return;
 }
 if(a.task==='exploring'||a.task==='foraging'){move(s,a,dt,WORLD.nestEntrance,ctx);if(distance(a,WORLD.nestEntrance)<12){a.view='surface';a.z=NEST_CENTER;a.x=WORLD.entrance.x;a.y=WORLD.entrance.y;a.target=null;a.angle=departureAngle(s,a);a.decision=0;setTask(a,'exploring','Emerging from the nest to forage');}return;}
 if(a.task==='nursing'){
 const b=s.brood.find(b=>b.id===a.carryingId&&b.carriedBy===null);if(b){a.target={x:b.x,y:b.y,z:b.z};if(distance(a,b)<14){b.care=clamp(b.care+dt*.08,0,1);const amount=Math.min(s.stores.protein,dt*.009*s.settings.lifecycle);if(b.stage==='larva'){s.stores.protein-=amount;b.nutrition=clamp(b.nutrition+amount*2.5,0,1);}const comfort=broodComfort(s,b);if(comfort<.55&&a.timer>12){const candidates=[{...NURSERY},{...CHAMBERS[2]},{...QUEEN_CHAMBER}].map(p=>nearestOpenNestPoint(s,p));candidates.sort((x,y)=>broodComfort(s,y)-broodComfort(s,x));if(broodComfort(s,candidates[0])>comfort+.04){a.cargo='brood';a.carryingId=b.id;b.carriedBy=a.id;a.target=candidates[0];a.reason='Moving brood toward better moisture and temperature';}}return;}}
 move(s,a,dt,a.target??{...NURSERY},ctx);return;
 }
 if(a.task==='digging'){
 if(!a.target){a.decision=0;return;}const i=cellIndex(a.target);if(s.nest[i]){a.target=null;a.decision=0;return;}
 if(distance(a,a.target)<Math.max(CELL,NEST_LAYER_SIZE)*1.3){s.excavation[i]+=dt*.12*(.4+s.settings.moisture/100);if(s.excavation[i]>=1){s.nest[i]=1;s.excavation[i]=0;s.excavated++;a.cargo='soil';a.target={...WORLD.nestEntrance};setTask(a,'returning','Carrying excavated soil to the surface');}}
 else move(s,a,dt,a.target,ctx);return;
 }
 if(a.task==='cleaning'){
 const d=s.debris.find(d=>d.id===a.carryingId&&d.carriedBy===null);if(!d){a.carryingId=null;a.decision=0;return;}if(distance(a,d)<12){d.carriedBy=a.id;a.cargo=d.kind;a.target={...WORLD.nestEntrance};a.reason='Carrying refuse away from the colony';}else move(s,a,dt,d,ctx);return;
 }
 if(a.task==='grooming'){if(a.timer>4){setTask(a,'resting','Grooming complete');a.decision=0;}return;}
 if(a.task==='resting'){if(a.hunger<=STARVING)a.energy=clamp(a.energy+dt*.024,0,1);const destination=nearestOpenNestPoint(s,FOOD_STORES);if(distance(a,destination)>35)move(s,a,dt,destination,ctx);}
}
export function broodComfort(s:ColonyState,p:Point){const {temperature,moisture}=localConditions(s,p);return clamp(1-Math.abs(temperature-25)/18-Math.abs(moisture-70)/100,0,1);}
