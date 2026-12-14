import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openMessages} from '../vendor/messages.mjs';
import {openAutomation,createResponder} from '../automation.mjs';
import {ingressDecision,openPipeline} from '../pipeline.mjs';

test('late deliveries are visible for review, not silently dropped or bulk replayed',()=>{
 const now=Date.now(),event={fresh:true,outgoing:false,owned:false,timestamp:now-130000,now};
 assert.equal(ingressDecision(event),'history_review');assert.equal(ingressDecision({...event,timestamp:now}),'eligible');
 assert.equal(ingressDecision({...event,fresh:false}),'duplicate');assert.equal(ingressDecision({...event,owned:true}),'own_number');
 assert.equal(ingressDecision({...event,timestamp:now+180000}),'invalid_clock');
});

test('temporary model failure retries before sending; uncertain delivery never retries; jobs remain visible',async()=>{
 const db=new DatabaseSync(':memory:'),state=openAutomation(db),socket={},number={id:'default',socket,status:'connected'},incoming={id:'new',jid:'test',text:'Halo',outgoing:false};
 let attempts=0,sent=0;const stages=[];
 const respond=createResponder({state,messages:{thread:()=>[incoming]},sleep:async()=>{},record:(...s)=>stages.push(s),callReply:async()=>{if(++attempts<3)throw Object.assign(new Error('temporary'),{code:'provider_http_429',retryable:true});return 'Balasan';},sendText:async()=>{sent++;}});
 await respond(number,socket,incoming);await respond(number,socket,incoming);
 assert.equal(attempts,3);assert.equal(sent,1);assert.ok(stages.some(s=>s[2]==='retry_wait'));assert.equal(db.prepare('SELECT status FROM arenka_ai_claims').get().status,'sent');
 incoming.id='uncertain';attempts=0;
 const uncertain=createResponder({state,messages:{thread:()=>[incoming]},record:(...s)=>stages.push(s),callReply:async()=> 'Balasan',sendText:async()=>{sent++;throw new Error('ack timeout');}});
 await uncertain(number,socket,incoming);await uncertain(number,socket,incoming);assert.equal(sent,2);assert.ok(stages.some(s=>s[2]==='send_uncertain'));
 incoming.id='exhausted';let calls=0;
 const exhausted=createResponder({state,messages:{thread:()=>[incoming]},sleep:async()=>{},record:(...s)=>stages.push(s),callReply:async()=>{calls++;throw Object.assign(new Error('offline'),{code:'provider_transport',retryable:true});},sendText:async()=>assert.fail('must not send')});
 await exhausted(number,socket,incoming);assert.equal(calls,3);assert.equal(db.prepare('SELECT status FROM arenka_ai_claims WHERE id=?').get('exhausted').status,'failed');db.close();
});

test('health detects read and unread unanswered customers across full history; AI status uses actual provenance',()=>{
 const db=new DatabaseSync(':memory:'),messages=openMessages(':memory:');
 // Health and messages share a database in production; the fixture creates the relevant schema.
 db.exec("CREATE TABLE messages(id TEXT,jid TEXT,name TEXT,instance TEXT,timestamp INTEGER,outgoing INTEGER,read_at INTEGER,source TEXT);CREATE TABLE arenka_phone_links(instance TEXT,jid TEXT,phone TEXT)");
 openAutomation(db);let now=1000000;const logs=[],pipeline=openPipeline(db,{now:()=>now,log:s=>logs.push(s)});
 for(const [id,read] of [['unread',0],['read',1]])db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,?)').run(id,id+'@lid','QA','default',now-181000,0,read,'unknown');
 const health=pipeline.health({list:()=>[{id:'default',status:'connected'}]});assert.equal(health.backlog.total,2);assert.equal(health.backlog.unread,1);assert.equal(health.backlog.read,1);assert.ok(health.alerts.includes('customer_waiting_over_3m'));
 pipeline.record('default','secret-message-id','failed','provider_transport');assert.ok(!logs.join('').includes('secret-message-id'));assert.ok(pipeline.health({list:()=>[]}).alerts.includes('ai_failure'));
 for(let i=0;i<60;i++)pipeline.record('default','noise-'+i,'ingress','history_review');assert.ok(pipeline.health({list:()=>[]}).alerts.includes('ai_failure'),'recent errors must remain visible after more than 50 newer events');
 messages.add({id:'1',jid:'qa',text:'Hello',outgoing:true,source:'cs',timestamp:1});assert.equal(messages.list()[0].aiReplied,false);
 messages.add({id:'2',jid:'qa',text:'Reply',outgoing:true,source:'ai',timestamp:2});assert.equal(messages.list()[0].aiReplied,true);
 messages.close();db.close();
});
