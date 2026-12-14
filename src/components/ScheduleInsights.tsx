import React,{useState} from 'react';
import {Bell, Expand, Undo2, Redo2, X} from 'lucide-react';
import {useSchedule} from '../context/ScheduleContext';
import {journal} from '../lib/journal';
import {brDate,monthKey,hours} from '../utils/duty';
import {getMonthDaysArray} from '../utils/dateUtils';
import {getMonthlyScheduleProviders} from '../utils/providerVisibility';

export function ScheduleInsights(){
 const {currentYear:y,currentMonthIndex:m,providers,assignments,activeRegime,shiftSaleOffers,swapRequests,
   publishedMonths,setMonthStatus,isLeaderAuthenticated:admin,authenticatedProviderId:id,undoEdit,hasPendingScheduleChanges}=useSchedule();
 const key=monthKey(y,m);
 const [open,show]=useState(false);
 const [other,compare]=useState('');
 const [min,setMin]=useState(1);
 const status=publishedMonths['closed-'+key]?'closed':publishedMonths[key]===false?'draft':'published';
 const seenKey='escala.notices.'+(admin?'admin':id)+'.'+key;

 const since=localStorage.getItem(seenKey)||'';
 const recent=React.useMemo(()=>Object.entries(journal()).filter(([k,c])=>k.includes(':'+key) && (k.startsWith('publicação:') || (id && k.startsWith(id+':'))) && c.changedAt>since),[key,id,since,assignments,publishedMonths]);
 if(!admin && !id) return null;
 const notices=[
   ...recent.map(([k,c])=>k.startsWith('publicação:')?'Publicação · '+c.after:'Sua escala mudou em '+brDate(k.split('@')[0].split(':').pop()!)),
   ...swapRequests.filter(s=>s.status!=='pending_supervisor' && (s.targetProviderId===id || s.requesterProviderId===id) && (s.reviewedAt||'')>since && s.requesterDate.startsWith(key)).map(s=>(s.status==='approved'?'Troca aprovada':'Troca recusada')+' · '+brDate(s.requesterDate)),
   ...swapRequests.filter(s=>s.status==='pending_supervisor' && (admin || s.targetProviderId===id || s.requesterProviderId===id)).map(s=>'Troca pendente · '+brDate(s.requesterDate)),
   ...shiftSaleOffers.filter(o=>o.status==='available' && o.date.startsWith(key)).map(o=>'À venda · '+brDate(o.date)+' · '+o.providerName),
   ...(hasPendingScheduleChanges?['Alterações aguardando sincronização']:[])
 ];
 const members=getMonthlyScheduleProviders(providers,y,m).filter(p=>(p.regime||'12x36')===activeRegime);
 const dates=getMonthDaysArray(y,m);
 const prior=new Date(y,m-1,1);
 const ref=other||monthKey(prior.getFullYear(),prior.getMonth());
 const alerts:string[]=[];
 const rows=open ? members.map(p=>{
   const all=assignments.filter(a=>a.providerId===p.id);
   const work=new Set(all.filter(a=>a.shiftTypeId==='st-t').map(a=>a.date));
   const stats=(prefix:string)=>{
     const list=all.filter(a=>a.date.startsWith(prefix));
     const n=list.filter(a=>a.shiftTypeId==='st-t').length;
     return list.length ? n+' T · '+list.filter(a=>a.shiftTypeId==='st-d').length+' D · '+n*hours(p)+'h':'Sem escala';
   };
   const current=all.filter(a=>a.date.startsWith(key));
   if(!current.length) alerts.push(p.name+' · sem escala');
   if(new Set(current.map(a=>a.date)).size<current.length) alerts.push(p.name+' · dia duplicado');
   if(p.maxMonthlyHours && current.filter(a=>a.shiftTypeId==='st-t').length*hours(p)>p.maxMonthlyHours) alerts.push(p.name+' · acima do limite mensal');
   for(const date of work) if(date.startsWith(key) && activeRegime==='12x36' && work.has(new Date(Date.parse(date)-86400000).toISOString().slice(0,10))) alerts.push(p.name+' · descanso inferior a 36h em '+brDate(date));
   return <tr key={p.id}><td>{p.name}</td><td>{stats(ref)}</td><td>{stats(key)}</td></tr>;
 }):[];
 if(open && activeRegime!=='weekend'){
   const uncovered=dates.filter(d=>assignments.filter(a=>a.date===d.dateStr && a.shiftTypeId==='st-t' && members.some(p=>p.id===a.providerId)).length<min && (activeRegime!=='5x2'|| ![0,6].includes(d.dayOfWeek)));
   if(uncovered.length) alerts.push('Abaixo da cobertura nos dias '+uncovered.map(d=>d.dayNumber).join(', '));
 }
 return <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
   {admin && <>
    <select aria-label="Publicação do mês" className="rounded-lg bg-zinc-900 p-2" value={status} onChange={e=>setMonthStatus(key,e.target.value)}>
     <option value="draft">Rascunho</option><option value="published">Publicado</option><option value="closed">Fechado</option>
    </select>
    <button title="Desfazer edição (Ctrl+Z)" onClick={()=>undoEdit()}><Undo2 size={16}/></button>
    <button title="Refazer edição (Ctrl+Y)" onClick={()=>undoEdit(true)}><Redo2 size={16}/></button>
   </>}
   <button className="flex items-center gap-1 p-1 hover:text-cyan-300" onClick={()=>show(true)}><Bell size={15}/> Avisos {notices.length||''}</button>
   {document.fullscreenEnabled && <button title="Tela cheia" onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}><Expand size={15}/></button>}
   {open && <div className="fixed inset-0 z-[80] flex justify-end bg-black/60" onClick={()=>{localStorage.setItem(seenKey,new Date().toISOString());show(false);}}>
    <aside role="dialog" aria-label="Avisos e análise" className="w-full max-w-xl space-y-4 overflow-auto bg-[#12141a] p-5 text-sm" onClick={e=>e.stopPropagation()}>
     <button className="float-right" aria-label="Fechar avisos" onClick={()=>{localStorage.setItem(seenKey,new Date().toISOString());show(false);}}><X/></button>
     <h2 className="font-bold text-white">Avisos · {key}</h2>
     {notices.length?notices.map((n,i)=><p key={i}>{n}</p>):'Nenhuma pendência.'}
     {admin && activeRegime!=='weekend' && <>
       <h3 className="font-bold text-white">Cobertura e conflitos</h3>
       <label>Mínimo por dia <input className="w-16 rounded bg-zinc-800 p-1" type="number" min="1" value={min} onChange={e=>setMin(Math.max(1,+e.target.value))}/></label>
       {alerts.map((a,i)=><p key={i} className="text-amber-300">{a}</p>)}
       <div>Comparar com <input type="month" className="rounded bg-zinc-800 p-2" value={ref} onChange={e=>compare(e.target.value)}/></div>
       <table className="w-full text-left text-xs [&_td]:py-2"><thead><tr><th>Equipe</th><th>{ref}</th><th>{key}</th></tr></thead><tbody>{rows}</tbody></table>
     </>}
     {admin && <p>Estimativa nesta aba · {sessionStorage.getItem('reads')||0} leituras observadas · {sessionStorage.getItem('writes')||0} tentativas de gravação</p>}
     <h3 className="font-bold text-white">Histórico neste navegador</h3>
     {Object.entries(journal()).filter(([k])=>k.includes(':'+key) && (admin || k.startsWith(id+':'))).sort((a,b)=>b[1].changedAt.localeCompare(a[1].changedAt)).map(([k,c])=><div key={k} className="border-t border-white/10 pt-3 text-xs">
       <strong>{providers.find(p=>k.startsWith(p.id+':'))?.name || 'Escala'} · {k.split('@')[0].split(':').pop()}</strong>
       <p>{c.before} → {c.after}</p><p className="text-zinc-400">{c.changedBy} · {new Date(c.changedAt).toLocaleString('pt-BR')}</p>
     </div>)}
    </aside>
   </div>}
 </div>
}
