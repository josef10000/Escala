import type { Provider, ShiftAssignment, ShiftSaleOffer, SwapRequest } from '../types';

export type EventKind = 'week'|'day'|'preference'|'handover'|'read'|'hours'|'capacity'|'rate';
export interface Operation {
  id:string;
  kind:EventKind;
  owner:string;
  date:string;
  text:string;
  created:string;
  amount?:number;
  target?:string;
  status?:'cancelled'|'approved'|'rejected'|'received';
  reviewed?:string;
  reviewer?:string;
}
export type Operations=Record<string,Operation>;
export const offset=(date:string,n:number)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
export const lastDay=(e:Operation)=>e.kind==='week'?offset(e.date,6):e.date;
export const covers=(e:Operation,date:string)=>date>=e.date && date<=lastDay(e);
export const unavailable=(events:Operation[],id:string,date:string)=>events.some(e=>e.owner===id && covers(e,date) &&
 ((e.kind==='preference' && !e.status) || (['day','week'].includes(e.kind) && e.status==='approved')));

export function candidates(team:Provider[],rows:ShiftAssignment[],events:Operation[],date:string,source:Provider,
  offers:ShiftSaleOffer[],swaps:SwapRequest[]){
  return team.filter(p=>{
    if(!date || p.excludedScheduleMonths?.includes(date.slice(0,7)) || p.id===source.id || p.status==='inactive' || p.status==='vacation' ||
      (p.regime||'12x36')!==(source.regime||'12x36') || unavailable(events,p.id,date)) return false;
    const own=rows.filter(a=>a.providerId===p.id);
    const day=own.filter(a=>a.date===date);
    if(day.length!==1 || day[0].shiftTypeId!=='st-d' || day[0].status!=='confirmed' || day[0].notes?.trim()) return false;
    if(offers.some(o=>o.status==='available' && o.providerId===p.id && o.date===date) ||
      swaps.some(s=>s.status==='pending_supervisor' && [s.requesterProviderId,s.targetProviderId].includes(p.id) &&
        [s.requesterDate,s.targetDate].includes(date))) return false;
    const work=own.filter(a=>a.shiftTypeId==='st-t');
    if(p.regime!=='5x2' && work.some(a=>Math.abs(Date.parse(a.date)-Date.parse(date))===86400000)) return false;
    const count=work.filter(a=>a.date.startsWith(date.slice(0,7))).length;
    return !p.maxMonthlyHours || (count+1)*(p.regime==='5x2'?8:12)<=p.maxMonthlyHours;
  });
}

export function fillBlanks(existing:ShiftAssignment[],generated:ShiftAssignment[],team:Provider[],events:Operation[]){
  const used=new Set(existing.map(a=>a.providerId+':'+a.date));
  const work=new Set(existing.filter(a=>a.shiftTypeId==='st-t').map(a=>a.providerId+':'+a.date));
  const result:ShiftAssignment[]=[];
  for(const a of generated){
    const p=team.find(p=>p.id===a.providerId);
    const key=a.providerId+':'+a.date;
    if(!p || p.excludedScheduleMonths?.includes(a.date.slice(0,7)) || p.status==='inactive'||p.status==='vacation'||used.has(key)) continue;
    const blocked=unavailable(events,p.id,a.date);
    if(a.shiftTypeId==='st-t' && !blocked){
      if(p.regime!=='5x2' && [-1,1].some(n=>work.has(p.id+':'+offset(a.date,n)))) continue;
      const count=[...work].filter(k=>k.startsWith(p.id+':'+a.date.slice(0,7))).length;
      if(p.maxMonthlyHours && (count+1)*(p.regime==='5x2'?8:12)>p.maxMonthlyHours) continue;
      work.add(key);
    }
    used.add(key);
    result.push({...a,shiftTypeId:blocked?'st-d':a.shiftTypeId,acknowledgedByProvider:false});
  }
  return result;
}

export async function revision(rows:ShiftAssignment[],p:Provider){
  const data=rows.map(a=>[a.date,a.shiftTypeId,a.workModality||'presencial',a.notes||'']).sort();
  const bytes=new TextEncoder().encode(JSON.stringify([p.entryTime,p.exitTime,data]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
