import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openMessages} from '../vendor/messages.mjs';
import {outgoingSource,openAutomation,createResponder} from '../automation.mjs';
import {buildAiMessages} from '../../../shared/cspoint/prompt.mjs';
import {csShipping} from '../../../shared/cspoint/reply-rules.mjs';

test('current phone replies are CS context; registered AI and old unknown history retain provenance',()=>{
  const messages=openMessages(':memory:'),now=Date.now(),jid='customer@s.whatsapp.net';
  messages.registerOutbound('ai',jid,'default','ai');
  assert.equal(outgoingSource(messages,'default',jid,'ai',now,now),'ai');
  assert.equal(outgoingSource(messages,'default',jid,'phone',now,now),'cs');
  assert.equal(outgoingSource(messages,'default',jid,'old',now-180000,now),'unknown');
  messages.add({id:'address',jid,instance:'default',outgoing:false,text:'Alamat: Baguala, Kota Ambon',timestamp:now-2000});
  messages.add({id:'phone',jid,instance:'default',outgoing:true,text:'Ongkir final Rp75.000 ya Kak.',timestamp:now-1000,source:outgoingSource(messages,'default',jid,'phone',now-1000,now)});
  messages.add({id:'question',jid,instance:'default',outgoing:false,text:'Total berapa?',timestamp:now});
  const thread=messages.thread(jid,'default');
  assert.equal(csShipping(thread,{destination:'Baguala',status:'confirm'}).value,75000);
  const prompt=buildAiMessages({instructions:'Paket Rp99.000'},thread);
  assert.ok(prompt.some(m=>m.role==='assistant'&&m.content.includes('[Pesan CS manusia] Ongkir final Rp75.000')));
  assert.match(prompt[0].content,/bekerja bersama CS manusia/);
  messages.close();
});

test('manual reply cancels an outdated AI draft; the next customer reply uses admin context without auto pause',async()=>{
  const db=new DatabaseSync(':memory:'),state=openAutomation(db),socket={},number={id:'default',socket,status:'connected'};
  const incoming={id:'first',jid:'customer',outgoing:false,text:'Ongkir berapa?'};
  const thread=[incoming],sent=[];let finishDraft,started;
  const ready=new Promise(resolve=>{started=resolve});
  const respond=createResponder({state,messages:{thread:()=>thread},callReply:async()=>{started();return new Promise(resolve=>{finishDraft=resolve})},sendText:async(...args)=>sent.push(args)});
  const pending=respond(number,socket,incoming);await ready;
  thread.push({id:'manual',jid:'customer',outgoing:true,source:'cs',text:'Ongkir Rp75.000'});
  finishDraft('Draf lama');await pending;assert.equal(sent.length,0);assert.equal(state.paused('default','customer'),false);
  const next={id:'next',jid:'customer',outgoing:false,text:'Baik, totalnya berapa?'};thread.push(next);
  const follow=createResponder({state,messages:{thread:()=>thread},callReply:async(instance,history)=>{assert.equal(history.at(-2).source,'cs');return 'Total sesuai rincian';},sendText:async(...args)=>sent.push(args)});
  await follow(number,socket,next);assert.equal(sent.length,1);
  state.pause('default','customer',true);const paused={...next,id:'paused'};thread.push(paused);await follow(number,socket,paused);assert.equal(sent.length,1);
  db.close();
});
