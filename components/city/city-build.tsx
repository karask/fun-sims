'use client';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n/language';
import { BUILD_COST, BUS_ROUTE, CityEngine, LAND_COST, cornerName, isLoopRoad, roadFromId, streetName, type BuildingKind } from '@/lib/city/engine';
import type { Selection } from '@/lib/city/renderer';

export const KIND_LABEL: Record<BuildingKind, string> = { home: 'Homes', office: 'Office', shop: 'Shop', park: 'Park', service: 'Public service', empty: 'Clear plot' };

/** Construction choices for whatever is selected in the city. Used beside the city and, on phones, over it. */
export default function CityBuild({ engine, selection: chosen, onSelect, onChange, onMessage, onClose }: { engine: CityEngine; selection: Selection; onSelect: (selection: Selection) => void; onChange: () => void; onMessage: (message: string) => void; onClose?: () => void }) {
  const tr = useT(), s = engine.state;
  // Open land may have been built on since it was selected.
  const taken = chosen?.kind === 'land' ? engine.plotAt(chosen.id) : undefined, selection: Selection = taken === undefined ? chosen : { kind: 'building', id: taken };
  if (selection?.kind === 'building' && !s.buildings[selection.id]) return null;
  if (selection?.kind !== 'land' && selection?.kind !== 'building' && selection?.kind !== 'road' && selection?.kind !== 'stop') return null;
  const run = (action: () => void, done: string) => { try { engine.setPaused(true); action(); onMessage(done); } catch (error) { onMessage(error instanceof Error ? error.message : 'The change could not be completed.'); } onChange(); };
  const road = selection.kind === 'road' ? roadFromId(selection.id) : undefined, land = selection.kind === 'land' ? selection.id : undefined, plot = selection.kind === 'building' ? s.buildings[selection.id] : undefined;
  const corners = road ? [road.a, road.b].filter(n => BUS_ROUTE.includes(n)) : selection.kind === 'stop' ? [selection.id] : [];
  const title = land !== undefined ? 'Open land' : plot ? plot.name : road ? streetName(road.key) : cornerName(selection.id);
  return <section className="city-build" aria-label={tr('Build here')}>
    <div className="city-build-heading"><strong>{plot && !onClose ? tr('Build here') : tr(title)}</strong>{onClose && <button className="icon-button" aria-label={tr('Close building choices')} onClick={onClose}><X size={16}/></button>}</div>
    <div className="city-build-options">
      {land !== undefined && <><p>{tr(`Prices include ¤${LAND_COST} for the land and its streets.`)}</p>{(Object.keys(BUILD_COST) as BuildingKind[]).map(kind => { const cost = LAND_COST + (kind === 'empty' ? 0 : BUILD_COST[kind]); return <button key={kind} disabled={s.treasury < cost} onClick={() => run(() => onSelect({ kind: 'building', id: engine.openLand(land, kind).id }), `The town has a new plot. It cost ¤${cost}.`)}><span>{tr(kind === 'empty' ? 'Land only' : KIND_LABEL[kind])}</span><small>¤{cost.toLocaleString()}</small></button>; })}</>}
      {plot && (Object.keys(BUILD_COST) as BuildingKind[]).filter(kind => kind !== plot.kind).map(kind => <button key={kind} disabled={s.treasury < BUILD_COST[kind]} onClick={() => run(() => engine.build(plot.id, kind), `Plot ${plot.id + 1} updated. Construction cost ¤${BUILD_COST[kind]}.`)}><span>{tr(KIND_LABEL[kind])}</span><small>¤{BUILD_COST[kind].toLocaleString()}</small></button>)}
      {road && (isLoopRoad(road.key) ? <p>{tr('The bus Loop runs here, so this street stays open.')}</p> : <button onClick={() => run(() => engine.toggleRoad(road.key), 'Street network updated. Residents are replanning their journeys.')}><span>{tr(engine.hasRoad(road.key) ? 'Remove street' : 'Build street')}</span><small>¤{engine.hasRoad(road.key) ? 50 : 250}</small></button>)}
      {corners.map(node => <button key={node} onClick={() => run(() => engine.toggleStop(node), 'Loop stops updated.')}><span>{tr(s.busStops.includes(node) ? 'Remove bus stop' : 'Add bus stop')}{road && <em>{tr(cornerName(node))}</em>}</span><small>¤250</small></button>)}
    </div>
  </section>;
}
