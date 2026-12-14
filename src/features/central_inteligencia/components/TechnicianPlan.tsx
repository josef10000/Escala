import React, {useState} from 'react';
import {useSchedule} from '../../../context/ScheduleContext';
import {localToday,brDate} from '../../../utils/duty';
import type {Prestador} from '../../prestadores_regional/types';
import {getStoredPontosFixos} from '../../prestadores_regional/utils/storage';
import {lookupCep} from '../../prestadores_regional/utils/cepLookup';
import type {EncaixeRecord,DailyAgendaEntry} from '../types';

type Props={people:Prestador[];records:EncaixeRecord[];agendas:DailyAgendaEntry[]};
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const field='min-w-0 rounded-lg bg-zinc-900 border border-white/10 p-2 [color-scheme:dark]';
const avg=(a:number[])=>Math.round(a.reduce((n,t)=>n+t,0)/a.length);
const mapUrl=(q:string)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);
export function TechnicianPlan(props:Props){
 const [open,setOpen]=useState(false);
 return <details className="my-3 rounded-xl border border-white/10 p-3 text-xs text-zinc-200" onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary className="cursor-pointer font-semibold text-cyan-300">Cobertura técnica e capacidade por dia</summary>
 {open&&<Plan {...props}/>}
 </details>;
}

function Plan({people,records,agendas}:Props){
 const {operations,saveOperation,isLeaderAuthenticated:admin}=useSchedule();
 const [date,setDate]=useState(localToday());
 const [region,select]=useState('');
 const [query,search]=useState('');
 const [message,notify]=useState('');
 const [busy,setBusy]=useState(false);
 const bases=getStoredPontosFixos();
 const q=norm(query);
 const real=records.filter(r=>!/^enc-(10[1-6]|09[0-5])$/.test(r.id) && !/^Simulado/i.test(r.notes||'') && !/^Cliente Simulado/i.test(r.clientName||'')).sort((a,b)=>b.requestedAt.localeCompare(a.requestedAt));
 const matches=real.filter(r=>q && [r.clientName,r.phone,r.plate,r.address,r.cep,r.city,r.neighborhood,r.subRegion].some(s=>norm(s||'').includes(q)));
 const caps=Object.values(operations).filter(o=>o.kind==='capacity'&&o.date===date).sort((a,b)=>b.created.localeCompare(a.created));
 const rows=people.filter(t=>t.ativo!==false).map(t=>{
   const area=t.regiao||'Sem região';
   const agenda=agendas.find(a=>a.technicianId===t.id && a.date===date && !/^agd-[1-6]$/.test(a.id) && !a.history?.some(e=>e.author.startsWith('Simulador')));
   const history=real.filter(r=>r.technicianId===t.id);
   const reserved=history.filter(r=>r.desiredDate?.slice(0,10)===date && ['aceito','tecnico_acionado'].includes(r.status)).length;
   const cap=caps.find(o=>o.owner===t.id)?.amount;
   const closed=agenda && ['fechada','sem_servico'].includes(agenda.status);
   const free=closed?0:cap===undefined?undefined:Math.max(0,cap-reserved);
   const replies=history.filter(r=>['aceito','recusado','sem_resposta'].includes(r.status));
   const rate=replies.length>=3?Math.round(100*replies.filter(r=>r.status==='aceito').length/replies.length):undefined;
   const times=replies.flatMap(r=>typeof r.responseMinutes==='number'?[r.responseMinutes]:[]);
   const slow=times.length>=6 && avg(times.slice(0,3))>Math.max(5,1.5*avg(times.slice(3,6)));
   const known=matches.some(r=>r.technicianId===t.id&&r.status==='aceito');
   const relevant=known || [t.nome,area,agenda?.dailyCoverage].some(s=>norm(s||'').includes(q)) ||
    matches.some(r=>r.technicianId===t.id || norm(r.region||'')===norm(area) || norm(r.subRegion||'')===norm(area));
   const rank=free===0?-1:free===undefined||agenda?.needsReview?0:1;
   return {t,area,agenda,free,cap,reserved,known,relevant,rate,slow,rank,minutes:times.length?avg(times):undefined};
 });
 const shown=rows.filter(r=>(!region||region===r.area)&&r.relevant).sort((a,b)=>b.rank-a.rank||Number(b.known)-Number(a.known)||
   (b.rate??50)-(a.rate??50)||(a.minutes??Infinity)-(b.minutes??Infinity));
 async function consult(){
   setBusy(true);
   try{
     const r=await lookupCep(q,bases);
     notify([r.logradouro,r.bairro,r.cidade,'Base sugerida · '+r.baseRecomendada.nome].filter(Boolean).join(' · '));
     search(r.bairro||r.cidade);select('');
   }catch{notify('CEP não localizado. Confira a região manualmente.')}
   finally{setBusy(false)}
 }
 return <div className="mt-4 space-y-3">
 <p>Planejamento por região. Vagas informadas menos encaixes aceitos ou aguardando resposta. Simulações não entram no cálculo. Confirme com o técnico antes de agendar.</p>
 <div className="flex flex-wrap gap-2">
 <input className={field} type="date" aria-label="Dia da cobertura" value={date} onChange={e=>{setDate(e.target.value);notify('')}}/>
 <input className={field+' grow'} placeholder="Endereço, CEP, cliente, placa, telefone ou técnico" value={query} onChange={e=>{search(e.target.value);notify('')}}/>
 {/^[0-9]{8}$/.test(q)&&<button disabled={busy} onClick={consult}>Consultar CEP</button>}
 </div>
 <div className="flex flex-wrap gap-2">{['',...new Set(rows.map(r=>r.area))].map(area=>{
   const group=rows.filter(r=>!area||r.area===area);
   return <button key={area} className={field+(region===area?' text-cyan-300 ring-1 ring-cyan-500':'')} onClick={()=>select(area)}>
    {area||'Todas'} · {group.reduce((n,r)=>n+(r.free??0),0)} vagas {group.some(r=>r.free===undefined)?' + pendentes':''}
   </button>
 })}</div>
 <details><summary className="cursor-pointer">Mapa das bases · Google Maps</summary>
 {bases.map(b=><a className="block py-1 text-cyan-300" target="_blank" rel="noopener noreferrer" key={b.id} href={mapUrl(b.mapsQuery||b.endereco)}>{b.nome} · {b.endereco} ↗</a>)}</details>
 {message&&<p role="status" className="text-cyan-300">{message}</p>}
 {matches.length>0&&<details><summary className="cursor-pointer">Histórico encontrado ({matches.length})</summary>
 {matches.map(r=><p key={r.id}>{r.requestedAt.slice(0,10)} · {r.clientName} · {r.neighborhood} · {r.technicianName} · {r.status.replaceAll('_',' ')}</p>)}</details>}
 {!shown.length&&<p>Nenhum resultado. Selecione a região e limpe a busca para consultar sua equipe.</p>}
 <div className="grid max-h-96 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
 {shown.map(({t,area,agenda,free,cap,reserved,known,rate,slow,minutes,rank})=>
 <article key={t.id} className="min-w-0 space-y-2 rounded-xl bg-white/5 p-3 break-words">
 <strong>{t.nome} · {area}</strong>
 <p className={rank>0?'text-emerald-300':'text-zinc-400'}>{rank>0?'Sugestão · ':''}{free===undefined?'Capacidade não informada':free+' vagas'} · {reserved} reservados</p>
 <p>{agenda?agenda.status.replaceAll('_',' ')+' · '+agenda.dailyCoverage:'Sem agenda registrada'}{agenda?.needsReview?' · revisar':''}</p>
 <p>{rate===undefined?'Poucos dados de aceite':rate+'% de aceite'}{minutes!==undefined?' · resposta em média '+minutes+' min':''}{known?' · Já aceitou nesta busca':''}</p>
 {slow&&<p className="text-amber-300">Tempo de resposta aumentou mais de 50% nos últimos três retornos.</p>}
 {admin&&<form key={date+'-'+cap} className="flex gap-2" onSubmit={async e=>{
   e.preventDefault();setBusy(true);
   const amount=Number(new FormData(e.currentTarget).get('limit'));
   try{await saveOperation({id:crypto.randomUUID(),kind:'capacity',owner:t.id,date,amount,created:new Date().toISOString(),text:''});notify('Capacidade salva para '+brDate(date))}
   catch{notify('Erro ao salvar a capacidade. Confira a conexão.')}
   finally{setBusy(false)}
 }}>
 <input className={field+' w-20'} aria-label={'Limite diário de '+t.nome} name="limit" type="number" required min="0" defaultValue={cap} placeholder="Total"/>
 <button className="text-cyan-300" disabled={!date||busy}>Salvar limite</button>
 </form>}
 </article>)}
 </div>
 </div>
}
