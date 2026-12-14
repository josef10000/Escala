import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lastDay,covers,candidates,fillBlanks,revision,unavailable} from '../src/utils/operations.ts';

const provider={id:'p',regime:'12x36'};
const week={date:'2026-12-28',owner:'p',kind:'week',status:'approved'};
const row=(date,shiftTypeId='st-t')=>({providerId:'p',status:'confirmed',date,shiftTypeId});
test('Folga atravessa o ano com sete dias corridos',()=>{
 assert.equal(lastDay(week),'2027-01-03');
 assert(covers(week,'2027-01-03'));
 assert(!covers(week,'2027-01-04'));
 assert(!unavailable([{...week,status:'rejected'}],'p',week.date));
});
test('Geração respeita registros, folga, descanso e limite mensal',()=>{
 const add=fillBlanks([row('2027-01-04')],Array.from({length:8},(_,i)=>row('2027-01-0'+(i+1))),[{...provider,maxMonthlyHours:24}],[week]);
 assert.deepEqual(add.map(a=>[a.date,a.shiftTypeId]),[['2027-01-01','st-d'],['2027-01-02','st-d'],['2027-01-03','st-d'],['2027-01-06','st-t']]);
});
test('Cobertura exclui indisponíveis, venda, meses excluídos e trabalho adjacente',()=>{
 const check=(events=[],extra=[],offers=[],p=provider)=>candidates([p],[row(week.date,'st-d'),...extra],events,week.date,{id:'q'},offers,[]).length;
 assert.equal(check(),1);
 assert.equal(check([week]),0);
 assert.equal(check([{date:week.date,owner:'p',kind:'preference'}]),0);
 assert.equal(check([{...week,kind:'preference',status:'cancelled'}]),1);
 assert.equal(check([],[row('2026-12-27')]),0);
 assert.equal(check([],[],[{providerId:'p',date:week.date,status:'available'}]),0);
 assert.equal(check([],[],[],{...provider,excludedScheduleMonths:['2026-12']}),0);
});
test('Leitura é invalidada por mudança da escala, não por reordenação',async()=>{
 const a=row(week.date),b=row('2026-12-30');
 const v=await revision([a,b],provider);
 assert.equal(await revision([b,a],provider),v);
 assert.notEqual(await revision([a,{...b,shiftTypeId:'st-d'}],provider),v);
});
