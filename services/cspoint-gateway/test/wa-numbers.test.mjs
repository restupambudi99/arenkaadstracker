import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openNumbers } from '../vendor/wa-numbers.mjs';

function mockSocket() {
  return { ev: new EventEmitter(), ended: 0, end() { this.ended++; } };
}
async function setup(t, makeSocket, extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cspoint-wa-numbers-test-'));
  const numbers = await openNumbers({ sessionDir: join(dir, 'session'), makeSocket,
    useAuth: async () => ({ state: { creds: {} }, saveCreds: async () => {} }),
    closeCodes: { loggedOut: 401, restartRequired: 515 }, messages: {}, onMessages: () => {}, onOpen: () => {}, ...extra });
  t.after(async () => { numbers.close(); await rm(dir, { recursive: true }); });
  return numbers;
}

test('405 invalidates the version without deleting the session or looping an unpaired slot', async t => {
  const socket = mockSocket(); let invalidations = 0;
  const numbers = await setup(t, async () => socket, { onVersionRejected: () => invalidations++ });
  const number = numbers.get('default');
  await number.connect();
  socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 405 }, message: 'Connection Failure' } } });
  assert.equal(invalidations, 1);
  assert.equal(number.view().lastClose.code, 405);
  assert.equal(number.status, 'idle');
  assert.equal(number.view().retryPending, false);
  assert.equal(number.socket, null);
  assert.equal(socket.ended, 0, 'a closed WhatsApp stream must not receive another close frame');
});

test('shutdown retires an asynchronously created socket before it can update slot state', async t => {
  let finish; const socket = mockSocket();
  const numbers = await setup(t, () => new Promise(resolve => { finish = resolve; }));
  const number = numbers.get('default');
  const connecting = number.connect();
  numbers.close(); finish(socket); await connecting;
  assert.equal(socket.ended, 1);
  assert.equal(number.socket, null);
  assert.equal(socket.ev.listenerCount('connection.update'), 0);
});

test('405 on a paired number preserves authentication and schedules a retry', async t => {
  const socket = mockSocket(); let loads = 0;
  const creds = { registered: true, me: { id: '6280000000000:1@s.whatsapp.net' } };
  const numbers = await setup(t, async auth => { assert.equal(auth.creds, creds); return socket; }, {
    useAuth: async () => { loads++; return { state: { creds }, saveCreds: async () => {} }; },
  });
  const number = numbers.get('default');
  await number.connect();
  socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 405 } } } });
  assert.equal(number.status, 'disconnected');
  assert.equal(number.hasSession, true);
  assert.equal(number.view().retryPending, true);
  assert.equal(loads, 1, 'authentication must not be reset or reloaded after a protocol rejection');
});

test('concurrent requests share one socket and a successful connection clears the old close', async t => {
  let finish, calls = 0; const socket = mockSocket();
  const numbers = await setup(t, () => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const number = numbers.get('default');
  const connecting = number.connect();
  await number.request(); await number.connect(); assert.equal(calls, 1);
  finish(socket); await connecting;
  number.lastClose = { code: 405 };
  socket.ev.emit('connection.update', { connection: 'open' });
  assert.equal(number.status, 'connected');
  assert.equal(number.lastClose, null);
  assert.equal(number.socket, socket);
});

test('business label events are forwarded only by the current socket and snapshot sync is scoped to regular',async t=>{
 const socket=mockSocket(),edits=[],associations=[],writes=[],sync=[],contacts=[];
 socket.resyncAppState=async(...args)=>sync.push(args);
 const numbers=await setup(t,async()=>socket,{useAuth:async()=>({state:{creds:{},keys:{set:async value=>writes.push(value)}},saveCreds:async()=>{}}),onContacts:(n,c)=>contacts.push([n.id,c]),onLabelEdit:(n,l)=>edits.push([n.id,l]),onLabelAssociation:(n,a)=>associations.push([n.id,a])});
 const n=numbers.get('default');await n.connect();socket.ev.emit('connection.update',{connection:'open'});
 socket.ev.emit('labels.edit',{id:'7',name:'penting',color:1});socket.ev.emit('labels.association',{type:'add',association:{type:'label_jid',chatId:'test@s.whatsapp.net',labelId:'7'}});
 assert.equal(edits[0][1].name,'penting');assert.equal(associations.length,1);
 socket.ev.emit('lid-mapping.update',{lid:'123@lid',pn:'628000000000@s.whatsapp.net'});assert.deepEqual(contacts[0],['default',[{id:'123@lid',phoneNumber:'628000000000@s.whatsapp.net'}]]);
 await n.syncBusinessLabels(true);assert.deepEqual(writes,[{'app-state-sync-version':{regular:null}}]);assert.deepEqual(sync,[[['regular'],false]]);
 const old=n.detach();old.ev.emit('labels.edit',{id:'8',name:'stale'});assert.equal(edits.length,1);
});

test('transport health requires an actual WhatsApp ping response, not the connected flag',async t=>{
 const socket=mockSocket();let fail=false;
 socket.query=async(node,timeout)=>{assert.equal(node.attrs.xmlns,'w:p');assert.equal(timeout,8000);if(fail)throw new Error('timeout');return {attrs:{type:'result'}};};
 const numbers=await setup(t,async()=>socket),number=numbers.get('default');await number.connect();socket.ev.emit('connection.update',{connection:'open'});
 assert.equal((await number.probe()).ok,true);fail=true;assert.equal((await number.probe()).ok,false);assert.equal(number.view().transportProbe.ok,false);
 assert.equal(number.status,'connected','a failed health probe must not log out or erase the session');
});

test('two failed transport probes reconnect a paired socket without deleting or reloading credentials',async t=>{
 const socket=mockSocket();socket.query=async()=>{throw new Error('timeout');};let loads=0;
 const numbers=await setup(t,async()=>socket,{useAuth:async()=>{loads++;return {state:{creds:{registered:true}},saveCreds:async()=>{}};}}),number=numbers.get('default');
 await number.connect();socket.ev.emit('connection.update',{connection:'open'});
 await number.probe();assert.equal(number.status,'connected');await number.probe();
 assert.equal(number.status,'disconnected');assert.equal(number.view().retryPending,true);assert.equal(number.lastClose.reason,'transport-probe-failed');
 assert.equal(number.hasSession,true);assert.equal(loads,1);assert.equal(socket.ended,1);
});
