import type { Provider, ShiftAssignment, ShiftSaleOffer, SwapRequest } from '../types';

export const monthKey = (year:number, index:number) => `${year}-${String(index+1).padStart(2,'0')}`;
export const brDate = (date:string) => date.split('-').reverse().join('/');
export const localToday = () => new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
export const hours = (p:Provider) => p.regime === '5x2' ? 8 : 12;
export function times(p?:Provider) {
  const clock = (s:string) => s.replace('h',':').replace(/:$/,':00').padStart(5,'0');
  return [clock(p?.entryTime || '07:00'),clock(p?.exitTime || '19:00')];
}
export const range = (p?:Provider) => times(p).join(' às ');
export function eligible(a:ShiftAssignment, swaps:SwapRequest[]) {
  return a.shiftTypeId==='st-t' && a.status==='confirmed' && a.date>=localToday() &&
    !swaps.some(s=>s.status==='pending_supervisor' && [s.requesterShiftId,s.targetShiftId].includes(a.id));
}
export function transfer(offer:ShiftSaleOffer, buyer:Provider, rows:ShiftAssignment[], swaps:SwapRequest[]) {
  const source=rows.find(a=>a.id===offer.shiftAssignmentId);
  if (!source || source.providerId!==offer.providerId || source.date!==offer.date ||
      offer.status!=='available' || !eligible(source,swaps) || buyer.id===offer.providerId)
    throw new Error('Plantão indisponível ou em troca. Atualize o mural.');
  const own=rows.filter(a=>a.providerId===buyer.id);
  const same=own.filter(a=>a.date===source.date);
  if (same.length>1 || same.some(a=>a.shiftTypeId!=='st-d' || a.status!=='confirmed'))
    throw new Error('Já existe um compromisso nessa data.');
  if (buyer.regime==='12x36' && own.some(a=>a.shiftTypeId==='st-t' && Math.abs(Date.parse(a.date)-Date.parse(source.date))<2*86400000))
    throw new Error('A transferência não respeita o descanso de 36 horas.');
  const stamp=new Date().toISOString();
  const next=rows.map(a=>a.id===source.id ? {...a,providerId:buyer.id,updatedAt:stamp,notes:`Repasse de ${offer.providerName}`} :
    a.id===same[0]?.id ? {...a,providerId:offer.providerId,updatedAt:stamp} : a);
  return next;
}
