import test from 'node:test';
import assert from 'node:assert/strict';
import {transfer,eligible,range} from '../src/utils/duty.ts';

const buyer={id:'B',regime:'12x36',entryTime:'08h00',exitTime:'20h00'};
const shift={id:'work',date:'2099-01-01',providerId:'A',shiftTypeId:'st-t',status:'confirmed'};
const rest={...shift,id:'rest',providerId:'B',shiftTypeId:'st-d'};
const offer={providerId:'A',shiftAssignmentId:'work',date:shift.date,status:'available'};
test('repasse preserva uma célula por pessoa e não modifica os originais',()=>{
 const result=transfer(offer,buyer,[shift,rest],[]);
 assert.deepEqual(result.map(a=>[a.providerId,a.shiftTypeId]),[['B','st-t'],['A','st-d']]);
 assert.equal(shift.providerId,'A');
 assert.equal(range(buyer),'08:00 às 20:00');
});
test('recusa dia duplicado, venda já concluída, vendedor errado e falta de descanso na virada do ano',()=>{
 for(const rows of [[shift,{...rest,shiftTypeId:'st-t'}],[{...shift,providerId:'C'}],[],[shift,{...rest,shiftTypeId:'st-t',date:'2098-12-31'}]]){
   assert.throws(()=>transfer(offer,buyer,rows,[]));
 }
 assert.throws(()=>transfer({...offer,status:'sold'},buyer,[shift],[]));
});
test('folga, plantão passado e troca pendente não entram no mural',()=>{
 assert.equal(eligible(rest,[]),false);
 assert.equal(eligible({...shift,date:'2000-01-02'},[]),false);
 assert.equal(eligible(shift,[{status:'pending_supervisor',requesterShiftId:shift.id}]),false);
});
