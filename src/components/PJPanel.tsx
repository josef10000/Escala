import React,{useState,useMemo,useEffect} from 'react';
import {createPortal} from 'react-dom';
import {ClipboardList,X} from 'lucide-react';
import {useSchedule} from '../context/ScheduleContext';
import {monthKey,brDate,localToday,hours} from '../utils/duty';
import {candidates,offset,revision,covers,lastDay,type Operation,type EventKind} from '../utils/operations';
import {getMonthlyScheduleProviders} from '../utils/providerVisibility';

const labels={day:'Folga pontual',week:'Semana de folga',preference:'Indisponibilidade',read:'Ciência',hours:'Ajuste de horas',rate:'Valor por plantão',handover:'Passagem',capacity:'Capacidade'};
const status={cancelled:'Retirada',approved:'Aprovada',rejected:'Recusada',received:'Recebida'};
const money=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const field='min-w-0 rounded-lg bg-zinc-900 border border-white/10 p-2 text-sm text-white [color-scheme:dark]';
const action='rounded-lg bg-[#32d5ce] px-3 py-2.5 text-xs font-semibold text-[#052c30] hover:bg-cyan-200 disabled:bg-zinc-800 disabled:text-zinc-400';
const section='space-y-4 rounded-xl border border-white/10 bg-[#171b24] p-4 sm:p-5';
export function PJPanel({central=false}:{central?:boolean}){
 const {authenticatedProviderId:id,isLeaderAuthenticated:admin,operations,leaderName}=useSchedule();
 const [open,set]=useState(false);
 const trigger=React.useRef<HTMLButtonElement>(null);
 useEffect(()=>{
   if(!open)return;
   const previous=document.body.style.overflow;
   document.body.style.overflow='hidden';
   const root=document.getElementById('root');
   const inert=root?.inert;
   if(root)root.inert=true;
   const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();set(false)}};
   window.addEventListener('keydown',onKey,true);
   return ()=>{
     window.removeEventListener('keydown',onKey,true);
     document.body.style.overflow=previous;
     if(root)root.inert=!!inert;
     trigger.current?.focus({preventScroll:true});
   };
 },[open]);
 const actor=admin?'Gestor · '+leaderName:id;
 if(!actor)return null;
 const count=Object.values(operations).filter(e=>!e.status && (e.kind==='handover'?e.target===actor:admin&&['day','week'].includes(e.kind))).length;
 return <>
 <button ref={trigger} aria-haspopup="dialog" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-cyan-300 hover:bg-cyan-400/10" onClick={()=>set(true)}>
  <ClipboardList size={15}/>{central?'Passagem de turno':admin?'Gestão PJ':'Minha escala PJ'}{count>0 && <b>{count}</b>}
 </button>
 {open && createPortal(<Panel actor={actor} central={central} close={()=>set(false)}/>,document.body)}
 </>;
}

function Panel({actor,central,close}:{actor:string;central:boolean;close:()=>void}){
 const {isLeaderAuthenticated:admin,providers,assignments,shiftSaleOffers,swapRequests,operations,saveOperation,
   attendanceIncidents,currentYear:y,currentMonthIndex:m,publishedMonths,activeRegime,applyTeamGroupsSchedule,hasPendingScheduleChanges}=useSchedule();
 const key=monthKey(y,m);
 const team=getMonthlyScheduleProviders(providers,y,m).filter(p=>p.status!=='inactive');
 const events=useMemo(()=>Object.values(operations).sort((a,b)=>b.created.localeCompare(a.created)),[operations]);
 const monthly=events.filter(e=>e.date.slice(0,7)<=key && lastDay(e).slice(0,7)>=key);
 const person=(uid:string)=>providers.find(p=>p.id===uid)?.name||uid;
 const [tab,select]=useState(central?'Passagem':admin?'Resumo':'Meu mês');
 const [date,setDate]=useState(central||localToday().startsWith(key)?localToday():key+'-01');
 const [kind,choose]=useState<EventKind>('week');
 const [text,note]=useState('');
 const [target,sendTo]=useState('');
 const [category,categorySet]=useState('Retorno de cliente');
 const [member,pick]=useState(admin?team[0]?.id||'':actor);
 const [busy,wait]=useState(false);
 const [message,tell]=useState('');
 const [versions,versionsSet]=useState<Record<string,string>>({});
 const rows=useMemo(()=>assignments.filter(a=>a.date.startsWith(key)),[assignments,key]);
 useEffect(()=>{
   let valid=true;
   Promise.all(providers.map(async p=>[p.id,await revision(rows.filter(a=>a.providerId===p.id),p)]))
     .then(list=>{if(valid)versionsSet(Object.fromEntries(list))});
   return ()=>{valid=false};
 },[rows,providers]);
 const read=(uid:string)=>monthly.some(e=>e.owner===uid && e.kind==='read' && e.text===versions[uid]);
 const shifts=(uid:string)=>rows.filter(a=>a.providerId===uid && a.shiftTypeId==='st-t');
 const hoursBalance=(uid:string)=>monthly.filter(e=>e.owner===uid && e.kind==='hours').reduce((n,e)=>n+(e.amount||0),0);
 const [rates,setRates]=useState<Record<string,number>>({});
 const rate=(uid:string)=>rates[key+uid];
 const waiting=events.filter(e=>['day','week'].includes(e.kind) && !e.status);
 const gaps=Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>key+'-'+String(i+1).padStart(2,'0'))
  .filter(date=>!rows.some(a=>a.date===date && a.shiftTypeId==='st-t' && team.some(p=>p.id===a.providerId)));
 const selected=team.find(p=>p.id===member);
 const available=selected?candidates(team,assignments,events,date,selected,shiftSaleOffers,swapRequests):[];
 const item=(kind:EventKind,owner=actor,day=date):Operation=>({id:crypto.randomUUID(),kind,owner,date:day,text:text.trim(),created:new Date().toISOString()});
 async function save(e:Operation){
   wait(true);tell('');
   try{if(e.kind==='rate'){setRates(r=>({...r,[key+e.owner]:e.amount!}));tell('Simulação atualizada.');return}await saveOperation(e);tell('Registro confirmado.');note('');}
   catch(err){tell(err instanceof Error?err.message:'Não foi possível salvar.');}
   finally{wait(false);}
 }
 const dateField=<input aria-label="Data da operação" type="date" className={field} value={date} onChange={e=>{setDate(e.target.value);sendTo('')}}/>;
 const input=<textarea className={field+' w-full'} maxLength={350} placeholder="Observação ou referência interna" value={text} onChange={e=>note(e.target.value)}/>;
 const picker=<select aria-label="Prestador PJ" className={field+' w-full'} value={member} onChange={e=>pick(e.target.value)}>{team.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select>;
 const summary=(uid:string)=>monthly.filter(e=>e.owner===uid&&['week','day','preference','hours'].includes(e.kind)).map(e=><p className="border-t border-white/10 pt-2" key={e.id}>
  {labels[e.kind]} · {brDate(e.date)} {e.kind==='week'&&' até '+brDate(lastDay(e))} · {e.status?status[e.status]:e.kind==='hours'?e.amount+'h':e.kind==='preference'?'Informada':'Pendente'} {e.text}
 {e.kind==='preference'&&!e.status&&e.owner===actor&&<button disabled={busy} className={action} onClick={()=>save({...e,status:'cancelled'})}>Retirar indisponibilidade</button>}
 </p>);
 return <div className="fixed inset-0 z-[110] flex justify-end bg-black/60" onClick={e=>{e.stopPropagation();close()}}>
 <aside role="dialog" aria-modal="true" aria-label="Operação PJ" className="w-full max-w-2xl overflow-y-auto overscroll-contain border-l border-white/10 bg-[#101218] p-4 text-sm text-zinc-300 sm:p-6 space-y-4 [&_h3]:font-bold [&_h3]:text-white" onClick={e=>e.stopPropagation()}>
 <button aria-label="Fechar operação" autoFocus className="float-right rounded-lg p-2 hover:bg-white/10" onClick={e=>{e.stopPropagation();close()}}><X size={19}/></button>
 <h2 className="text-xl font-bold text-white">Operação PJ · {key.split('-').reverse().join('/')}</h2>
 <nav aria-label="Seções PJ" className="flex flex-wrap gap-1 border-b border-white/10 pb-3">{[...(admin?['Resumo','Solicitações','Cobertura']:['Meu mês','Solicitações']),'Passagem'].map(t=><button key={t} aria-pressed={t===tab} className="rounded-lg px-2 py-2 text-xs font-medium hover:bg-white/5 aria-pressed:bg-cyan-400/10 aria-pressed:text-cyan-300 sm:px-3"  onClick={()=>{select(t);note('');tell('')}}>{t}</button>)}</nav>
 {message && <p role="status" className="text-cyan-300">{message}</p>}
 {tab==='Meu mês' && <section className={section}>
 <h3>{person(actor)}</h3>
 <p>{shifts(actor).length} plantões previstos · Saldo de ajustes {hoursBalance(actor)}h</p>
 <button className={action} disabled={busy||!versions[actor]||read(actor)||hasPendingScheduleChanges||publishedMonths[key]===false||!rows.some(a=>a.providerId===actor)}
 onClick={()=>save({...item('read',actor,key+'-01'),text:versions[actor]})}>{read(actor)?'Leitura confirmada':'Confirmar leitura da escala'}</button>
 {summary(actor)}
 </section>}
 {tab==='Resumo' && admin && <>
 <section className={section}><h3>Escala prevista para hoje</h3>
 <p>{providers.filter(p=>assignments.some(a=>a.providerId===p.id&&a.date===localToday()&&a.shiftTypeId==='st-t')).map(p=>p.name).join(' · ')||'Sem plantões previstos'}</p>
 <p>{waiting.length} solicitações de folga pendentes · {team.filter(p=>read(p.id)).length} leituras confirmadas</p>
 {gaps.length>0 && <p className="text-amber-300">Dias sem nenhum plantão previsto no mês · {gaps.map(d=>d.slice(-2)).join(', ')}</p>}
 <p>{swapRequests.filter(r=>r.status==='pending_supervisor').length} trocas aguardando revisão</p>
 {events.filter(e=>e.status==='approved' && lastDay(e)>=localToday()).sort((a,b)=>a.date.localeCompare(b.date)).map(e=><p key={e.id}>{person(e.owner)} · {labels[e.kind]} de {brDate(e.date)} até {brDate(lastDay(e))}</p>)}
 <p>Estimativa parcial de repasses · {team.some(p=>rate(p.id)!==undefined)?money(team.reduce((n,p)=>n+shifts(p.id).length*(rate(p.id)??0),0)):'Informe um valor por plantão'}</p>
 <p>{team.filter(p=>shifts(p.id).length&&rate(p.id)===undefined).length} prestadores escalados sem valor informado</p>
 {activeRegime!=='weekend' && <button className={action} disabled={!!publishedMonths['closed-'+key]||hasPendingScheduleChanges} onClick={()=>{
   if(confirm('Preencher somente os dias sem escala do regime '+activeRegime+' em '+key+'?'))tell(applyTeamGroupsSchedule(y,m)+' dias preenchidos. Confira a cobertura em Avisos.');
 }}>Completar dias sem escala · {activeRegime}</button>}
 </section>
 <section className={section}><h3>Horas e valores do mês</h3>
 {team.map(p=><p key={p.id}>{p.name} · {shifts(p.id).length*hours(p)}h previstas · ajuste {hoursBalance(p.id)}h · {read(p.id)?'Leitura confirmada':'Sem confirmação'} · {rate(p.id)===undefined?'Sem valor':money(rate(p.id)!)+'/plantão'}</p>)}
 <p>Os valores por plantão são apenas para simulação e serão apagados ao fechar este painel. Os ajustes de horas são registrados.</p>
 {picker}
 <form className="flex flex-wrap gap-2" onSubmit={e=>{
   e.preventDefault();const data=new FormData(e.currentTarget);const type=data.get('type') as EventKind;const amount=Number(data.get('amount'));
   if(!member || !Number.isFinite(amount) || (type==='rate' && amount<0))return;
   if(type==='hours' && !String(data.get('reason')).trim()){tell('Informe a justificativa do ajuste.');return}
   void save({...item(type,member,key+'-01'),amount,text:String(data.get('reason'))});
 }}>
 <select className={field} name="type"><option value="hours">Crédito (+) ou compensação (−) em horas</option><option value="rate">Valor por plantão em R$</option></select>
 <input className={field} type="number" step="0.01" required placeholder="Valor" name="amount"/>
 <input className={field} name="reason" maxLength={120} placeholder="Justificativa"/>
 <button disabled={busy} className={action}>Registrar</button></form>
 {summary(member)}
 <h3>Ocorrências registradas no mês</h3>
 {attendanceIncidents.filter(i=>i.date.startsWith(key)).map(i=><p key={i.id}>{brDate(i.date)} · {person(i.providerId)} · {i.type.replaceAll('_',' ')} {i.durationMinutes||0} min</p>)}
 </section></>}
 {tab==='Solicitações' && <section className={section}>
 {admin?<><h3>Folgas para revisão</h3>{!waiting.length&&<p>Sem pedidos pendentes.</p>}
 {waiting.map(e=>{
   const affected=assignments.filter(a=>a.providerId===e.owner && covers(e,a.date)&&a.shiftTypeId==='st-t');
   const overlap=events.filter(o=>o.owner!==e.owner && o.status==='approved' && o.date<=lastDay(e)&&lastDay(o)>=e.date);
   return <div key={e.id} className="space-y-2 border-t border-white/10 pt-3"><strong>{person(e.owner)} · {brDate(e.date)} até {brDate(lastDay(e))}</strong><p>{e.text}</p>
   <p>{affected.length} plantões afetados · {overlap.length} folgas coincidentes</p>
   <button className={action} disabled={busy} onClick={()=>{if(confirm('Aplicar folga de '+person(e.owner)+' de '+brDate(e.date)+' até '+brDate(lastDay(e))+' e substituir '+affected.length+' plantões?'))void save({...e,status:'approved'})}}>Aprovar</button>
   <button className={action} disabled={busy} onClick={()=>save({...e,status:'rejected'})}>Recusar</button></div>
 })}
 <h3>Planejamento do mês</h3>{team.map(p=><details key={p.id}><summary>{p.name}</summary>{summary(p.id)}</details>)}</>:<>
 <h3>Disponibilidade e folga</h3>
 <div className="flex flex-wrap gap-2"><select className={field} value={kind} onChange={e=>choose(e.target.value as EventKind)}>
 <option value="week">Semana de folga</option><option value="day">Folga pontual</option><option value="preference">Indisponibilidade</option>
 </select>{dateField}</div>
 {date && kind==='week'&&<p>Sete dias corridos · {brDate(date)} até {brDate(offset(date,6))}</p>}
 {input}
 <button className={action} disabled={busy||!date||date<localToday()||events.some(e=>e.kind===kind&&e.owner===actor&&e.date===date&&e.status!=='rejected'&&e.status!=='cancelled')} onClick={()=>save(item(kind))}>{kind==='preference'?'Informar indisponibilidade':'Solicitar folga'}</button>
 {summary(actor)}</>}
 </section>}
 {tab==='Cobertura' && admin && <section className={section}><h3>Substituição emergencial</h3>{picker}{dateField}
 <p>Possíveis substitutos pela escala. Confirme a disponibilidade antes da troca.</p>
 {!date||!assignments.some(a=>a.providerId===member&&a.date===date&&a.shiftTypeId==='st-t')?<p>Selecione um dia de trabalho.</p>:available.length?available.map(p=><p key={p.id}>{p.name} · {p.whatsapp||p.phone||'Sem contato'}</p>):<p>Nenhuma folga elegível neste regime.</p>}
 </section>}
 {tab==='Passagem'&&<section className={section}><h3>Passagem de turno</h3>
 {dateField}
 <select className={field+' w-full'} aria-label="Destinatário" value={target} onChange={e=>sendTo(e.target.value)}><option value="">Quem vai receber?</option>
 {providers.filter(p=>p.id!==actor && p.status!=='inactive' && !p.excludedScheduleMonths?.includes(date.slice(0,7))).map(p=><option key={p.id} value={p.id}>{p.name}{assignments.some(a=>a.providerId===p.id&&a.date===date&&a.shiftTypeId==='st-t')?' · escalado':''}</option>)}</select>
 <select className={field+' w-full'} value={category} onChange={e=>categorySet(e.target.value)}>{['Retorno de cliente','Encaixe pendente','Técnico sem resposta','Ocorrência','Confirmar agendamento','Orientação'].map(t=><option key={t}>{t}</option>)}</select>
 <p>Use referências internas. Evite dados pessoais e informações confidenciais.</p>
 {input}<button className={action} disabled={busy||!target||!date||!text.trim()} onClick={()=>save({...item('handover'),target,text:category+' · '+text.trim()})}>Registrar passagem</button>
 {events.filter(e=>e.kind==='handover'&&(admin||e.target===actor||e.owner===actor)).map(e=><div key={e.id} className="space-y-2 border-t border-white/10 pt-3 break-words">
 <strong>{brDate(e.date)} · {person(e.owner)} → {person(e.target!)}</strong><p>{e.text}</p>
 {e.reviewed?'Recebida em '+new Date(e.reviewed).toLocaleString('pt-BR'):actor===e.target?<button className={action} disabled={busy} onClick={()=>save({...e,status:'received'})}>Confirmar recebimento</button>:'Aguardando recebimento'}
 </div>)}
 </section>}
 </aside></div>;
}
