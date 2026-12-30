'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
/** Full screen for a simulation panel. The whole document goes full screen so menus and dialogs,
 * which render at its root, stay visible. Where the browser cannot (iPhone), the panel still fills the window. */
export function useExpanded(active:boolean){
 const [expanded,setExpanded]=useState(false);const expandedRef=useRef(false);
 const toggleExpanded=useCallback(()=>{
  if(expandedRef.current){expandedRef.current=false;setExpanded(false);if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});}
  else{expandedRef.current=true;setExpanded(true);void document.documentElement.requestFullscreen?.().catch(()=>{});}
 },[]);
 useEffect(()=>{const change=()=>{if(!document.fullscreenElement){expandedRef.current=false;setExpanded(false);}};document.addEventListener('fullscreenchange',change);return()=>document.removeEventListener('fullscreenchange',change);},[]);
 useEffect(()=>{if(!active&&expandedRef.current)toggleExpanded();},[active,toggleExpanded]);
 return {expanded,toggleExpanded};
}
