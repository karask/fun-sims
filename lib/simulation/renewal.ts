import { ColonyState, WORLD } from './types';
import { distance, isOpen } from './spatial';
import { random } from './engine';
import { event } from './physiology';

/** Share of its original size that a nectar or water source regains per second at 1x life-cycle rate. */
export const REFILL_PER_SECOND = .0008;
/** Refills arrive in pulses so workers find worthwhile loads instead of endless crumbs. */
const REFILL_TICKS = 300, PREY_TICKS = 900;
const PREY_CHANCE = .15;

/**
 * Nectar and water sources refill where they are. An eaten protein item is gone
 * for good; another one eventually turns up somewhere else. Only sources that
 * exist are renewed, so erasing every source still creates a real famine.
 */
export function renewResources(s:ColonyState){
 const rate=s.settings.lifecycle;
 if(s.tick%REFILL_TICKS===0){
  for(const r of s.resources)if(r.kind!=='protein')r.amount=Math.min(r.initial,r.amount+r.initial*REFILL_PER_SECOND*REFILL_TICKS/30*rate);
 }
 if(s.tick%PREY_TICKS===0){
  for(let i=0;i<s.resources.length;i++){
   const old=s.resources[i];
   if(old.kind!=='protein'||old.amount>0||random(s)>=PREY_CHANCE*rate)continue;
   // A failed search simply waits for the next opportunity.
   for(let attempt=0;attempt<12;attempt++){
    const p={x:60+random(s)*(WORLD.width-120),y:60+random(s)*(WORLD.height-120)};
    if(distance(p,WORLD.entrance)<200||distance(p,WORLD.midden)<70||!isOpen(s,p,'surface',30)||s.resources.some(r=>r!==old&&distance(r,p)<r.radius+60))continue;
    const amount=80+random(s)*100;
    s.resources[i]={id:s.nextId++,...p,kind:'protein',amount,initial:amount,radius:24};
    event(s,'New protein food has appeared on the surface.');
    break;
   }
  }
 }
}
