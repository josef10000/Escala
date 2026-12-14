import type { ScheduleCellChanges } from '../utils/scheduleCellChanges';

const key='escala.journal.1';
export function journal():ScheduleCellChanges {
  try { return JSON.parse(localStorage.getItem(key)||'{}'); } catch { return {}; }
}
export function recordChanges(changes:ScheduleCellChanges){
  const entries=journal();
  let dirty=false;
  for(const [cell,change] of Object.entries(changes)){
    const id=cell+'@'+change.changedAt;
    if(!entries[id]){ entries[id]=change; dirty=true; }
  }
  if(dirty){
    try{localStorage.setItem(key,JSON.stringify(entries));}
    catch{console.warn('Histórico local sem espaço');}
  }
}
export function countSync(kind:'reads'|'writes'){
  try{sessionStorage.setItem(kind,String(Number(sessionStorage.getItem(kind)||0)+1));}catch{}
}
