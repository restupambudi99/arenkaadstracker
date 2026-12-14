import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openBusinessLabels} from '../business-labels.mjs';
import {labelClosingValue} from '../../../shared/cspoint/label-closing.mjs';

test('native label names and associations remain scoped and do not invent default labels',()=>{
 const db=new DatabaseSync(':memory:'),s=openBusinessLabels(db),jid='contact@s.whatsapp.net';
 assert.deepEqual(s.list(),[]);
 s.associate('default',{type:'add',association:{type:'label_jid',chatId:jid,labelId:'7'}});
 assert.equal(s.pending().length,0);
 s.edit('default',{id:'7',name:'penting',color:4});s.edit('n2',{id:'7',name:'Nama label lain',color:2});
 assert.equal(s.forChat('default',jid)[0].name,'penting');assert.deepEqual(s.forChat('n2',jid),[]);assert.equal(s.pending().length,1);
 s.finish(s.pending()[0],{complete:true,reason:'purchase_queued'});
 s.associate('default',{type:'remove',association:{type:'label_jid',chatId:jid,labelId:'7'}});assert.deepEqual(s.forChat('default',jid),[]);
 s.associate('default',{type:'add',association:{type:'label_jid',chatId:jid,labelId:'7'}});assert.deepEqual(s.pending(),[]);
 s.edit('default',{id:'7',name:'PENTING',color:4,deleted:true});assert.deepEqual(s.forChat('default',jid),[]);
 s.associate('default',{type:'add',association:{type:'label_message',chatId:jid,labelId:'9'}});assert.equal(s.list().length,1);
 db.close();
});
test('Purchase value comes from an explicit business total, never a quantity, shipping fee or customer claim',()=>{
 const out=text=>({text,outgoing:true});
 assert.equal(labelClosingValue([out('Jumlah: 40 pcs\nOngkir Rp110.000')]),null);
 assert.equal(labelClosingValue([{outgoing:false,text:'Total: Rp259.000'}]),null);
 assert.equal(labelClosingValue([out('Total: Rp259.000 (COD)')]),259000);
 assert.equal(labelClosingValue([out('Total: Rp259.000'),out('Total: Rp249.000')]),249000);
 assert.equal(labelClosingValue([out('Total: Rp100.000 atau Rp200.000')]),null);
 assert.equal(labelClosingValue([out('COD: Rp0')]),null);
});
test('verified phone aliases attach the same native label to an LID conversation without duplicates',()=>{
 const db=new DatabaseSync(':memory:'),s=openBusinessLabels(db,{aliases:()=>['628000000000@s.whatsapp.net']});
 s.edit('default',{id:'7',name:'Penting',color:11});s.associate('default',{type:'add',association:{type:'label_jid',chatId:'628000000000@s.whatsapp.net',labelId:'7'}});
 assert.equal(s.forChat('default','123@lid')[0].name,'Penting');assert.deepEqual(s.forChat('n2','123@lid'),[]);db.close();
});
