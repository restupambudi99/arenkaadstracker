import { mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import makeWASocket, {DEFAULT_CONNECTION_CONFIG,DisconnectReason,fetchLatestWaWebVersion,generateMessageIDV2,normalizeMessageContent,useMultiFileAuthState} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import {openMessages} from './vendor/messages.mjs';
import {openNumbers} from './vendor/wa-numbers.mjs';
import {createGateway} from './http.mjs';
import {openAutomation,createResponder,outgoingSource} from './automation.mjs';
import {createWaVersion} from './wa-version.mjs';
import {openBusinessLabels} from './business-labels.mjs';
import {openPipeline,ingressDecision} from './pipeline.mjs';

const {GATEWAY_TOKEN:token,ARENKA_WORKSPACE_ID:workspace,ARENKA_ORIGIN:origin}=process.env;
const testPhone=process.env.AI_TEST_PHONE||'';
if (!token || token.length<32 || !workspace || !origin || new URL(origin).protocol!=='https:') throw new Error('Set GATEWAY_TOKEN (32+ characters), ARENKA_WORKSPACE_ID and ARENKA_ORIGIN (HTTPS).');
const data=resolve(process.env.DATA_DIR||'./data');
await mkdir(data,{recursive:true,mode:0o700});
const dbPath=join(data,'cspoint.sqlite'),messages=openMessages(dbPath),db=new DatabaseSync(dbPath),state=openAutomation(db);
const pipeline=openPipeline(db);
for(const row of db.prepare("SELECT instance,id FROM arenka_ai_claims WHERE status='processing'").all()){
  state.finish(row.instance,row.id,'interrupted');pipeline.record(row.instance,row.id,'interrupted','restart_requires_review');
}
function phoneAliases(instance,jid){
  if(jid.endsWith('@lid')){const p=db.prepare('SELECT phone FROM arenka_phone_links WHERE instance=? AND jid=?').get(instance,jid)?.phone;return p?[p+'@s.whatsapp.net']:[];}
  return db.prepare('SELECT jid FROM arenka_phone_links WHERE instance=? AND phone=?').all(instance,jid.split('@')[0]).map(r=>r.jid);
}
const businessLabels=openBusinessLabels(db,{aliases:phoneAliases});
db.exec('CREATE TABLE IF NOT EXISTS arenka_identity(id INTEGER PRIMARY KEY CHECK(id=1),workspace TEXT NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS arenka_phone_links(instance TEXT NOT NULL,jid TEXT NOT NULL,phone TEXT NOT NULL,PRIMARY KEY(instance,jid))');
db.prepare('INSERT OR IGNORE INTO arenka_identity VALUES(1,?)').run(workspace);
if(db.prepare('SELECT workspace FROM arenka_identity WHERE id=1').get().workspace!==workspace) throw new Error('DATA_DIR belongs to another workspace. Use a separate empty directory.');
const logger=pino({level:'warn'},{write(line){
  try{const entry=JSON.parse(line),detail=[entry.msg,entry.err?.message,entry.error?.message].join(' ');
    const code=/bad mac/i.test(detail)?'bad_mac':/decrypt/i.test(detail)?'decryption':/pre.?key/i.test(detail)?'prekey':/tim(e|ed).?out/i.test(detail)?'timeout':/app.?state|sync/i.test(detail)?'sync':/retry/i.test(detail)?'retry':'protocol_warning';
    pipeline.record('system','protocol-'+Date.now(),'protocol',code);
  }catch{console.error('WhatsApp protocol diagnostic failed');}
}});
async function reportIncomingLead(number,jid,message) {
  const digits=jid.endsWith('@s.whatsapp.net')?jid.split('@')[0]:db.prepare('SELECT phone FROM arenka_phone_links WHERE instance=? AND jid=?').get(number.id,jid)?.phone;
  if(!digits)return;
  if(digits===testPhone)return;
  if(digits.length<7||digits.length>16)return;
  const context=message.message?.extendedTextMessage?.contextInfo||message.message?.imageMessage?.contextInfo||message.message?.videoMessage?.contextInfo||{};
  const ad=context.externalAdReply||{};
  const clid=String(context.ctwaClid||context.ctwa_clid||ad.ctwaClid||ad.ctwa_clid||'').trim().slice(0,500);
  const content=normalizeMessageContent(message.message);
  const response=await fetch(`${origin.replace(/\/$/,'')}/cspoint-bridge/${encodeURIComponent(workspace)}/lead`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({name:String(message.pushName||digits).slice(0,120),phone:digits,ctwa_clid:clid||null,greeting:String(content?.conversation||content?.extendedTextMessage?.text||'').slice(0,4000),message_id:`${number.id}:${message.key.id}`})});
  if(!response.ok)throw Object.assign(new Error('Lead endpoint failed'),{code:`lead_http_${response.status}`});
}
async function sendText(number,jid,text,source) {
  const messageId=generateMessageIDV2(number.socket.user?.id);
  messages.registerOutbound(messageId,jid,number.id,source);
  const result=await number.socket.sendMessage(jid,{text},{messageId});
  messages.add({id:result.key.id,jid,text,name:'',outgoing:true,source,status:result.status,timestamp:Date.now(),instance:number.id});
  return result.key.id;
}
const respond=createResponder({state,messages,sendText,callReply:async(instance,thread)=>{
  const last=thread.findLast(item=>!item.outgoing),phone=last?.jid.endsWith('@s.whatsapp.net')?last.jid.split('@')[0]:db.prepare('SELECT phone FROM arenka_phone_links WHERE instance=? AND jid=?').get(instance,last?.jid??'')?.phone;
  const response=await fetch(`${origin.replace(/\/$/,'')}/cspoint-bridge/${encodeURIComponent(workspace)}/reply`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({instance,phone:phone===testPhone?undefined:phone,name:last?.name,thread:thread.map(m=>({id:m.id,text:m.text.slice(0,4000),outgoing:!!m.outgoing,source:m.source}))})}).catch(()=>{throw Object.assign(new Error('Bridge transport failed'),{code:'bridge_transport',retryable:true});});
  if(!response.ok){const detail=await response.json().catch(()=>({}));throw Object.assign(new Error('Bridge request failed'),{code:detail.code||`bridge_http_${response.status}`,retryable:detail.retryable===true||[429,503,504].includes(response.status)});}
  const result=await response.json();
  if(result.reply!==null&&(typeof result.reply!=='string'||!result.reply.trim()))throw Object.assign(new Error('Empty bridge reply'),{code:'empty_reply',retryable:true});
  return typeof result.reply==='string'?result.reply:null;
},record:pipeline.record,onError:()=>console.error('AI reply failed; inspect authenticated pipeline health. No uncertain send is retried.')});
const waVersion=createWaVersion({lookup:fetchLatestWaWebVersion,fallback:DEFAULT_CONNECTION_CONFIG.version});
let syncingClosings=false;
async function syncClosings(){
  if(syncingClosings)return;syncingClosings=true;
  try{for(const row of businessLabels.pending()){
    let phone=row.jid.endsWith('@s.whatsapp.net')?row.jid.split('@')[0]:db.prepare('SELECT phone FROM arenka_phone_links WHERE instance=? AND jid=?').get(row.instance,row.jid)?.phone;
    if(!phone&&row.jid.endsWith('@lid')){try{const pn=await numbers.get(row.instance).socket?.signalRepository?.lidMapping?.getPNForLID(row.jid);if(pn&&/^[1-9]\d{7,14}@s\.whatsapp\.net$/.test(pn)){phone=pn.split('@')[0];db.prepare('INSERT INTO arenka_phone_links VALUES(?,?,?) ON CONFLICT(instance,jid) DO UPDATE SET phone=excluded.phone').run(row.instance,row.jid,phone);}}catch{}}
    if(!phone){businessLabels.finish(row,{reason:'waiting_phone_mapping'});continue;}
    const thread=[row.jid,...phoneAliases(row.instance,row.jid)].flatMap(jid=>messages.thread(jid,row.instance)).sort((a,b)=>a.timestamp-b.timestamp).slice(-30);
    if(!thread.length){businessLabels.finish(row,{reason:'waiting_conversation'});continue;}
    try{
      const response=await fetch(`${origin.replace(/\/$/,'')}/cspoint-bridge/${encodeURIComponent(workspace)}/label-closing`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({instance:row.instance,label_id:row.label_id,label_name:row.name,phone,name:thread.findLast(m=>!m.outgoing)?.name??'',thread:thread.map(m=>({id:m.id,text:m.text,outgoing:!!m.outgoing,source:m.source}))})});
      businessLabels.finish(row,response.ok?await response.json():{reason:'bridge_http_'+response.status});
    }catch{businessLabels.finish(row,{reason:'bridge_unreachable'});}
  }}finally{syncingClosings=false;}
}
const numbers=await openNumbers({sessionDir:join(data,'session'),makeSocket:async auth=>makeWASocket({auth,version:await waVersion.get(),logger,markOnlineOnConnect:false,syncFullHistory:false}),onVersionRejected:()=>waVersion.invalidate(),useAuth:useMultiFileAuthState,closeCodes:DisconnectReason,messages,
  onConnection(number,status,code){pipeline.record(number.id,'socket-'+Date.now(),'connection',status+(code?'_'+code:''));},
  onContacts(number,contacts){for(const c of contacts){const lid=c.lid??(c.id?.endsWith('@lid')?c.id:null),pn=c.phoneNumber??(c.id?.endsWith('@s.whatsapp.net')?c.id:null);if(lid&&pn&&/^\d+@lid$/.test(lid)&&/^[1-9]\d{7,14}@s\.whatsapp\.net$/.test(pn))db.prepare('INSERT INTO arenka_phone_links VALUES(?,?,?) ON CONFLICT(instance,jid) DO UPDATE SET phone=excluded.phone').run(number.id,lid,pn.split('@')[0]);}},
  onLabelEdit(number,label){businessLabels.edit(number.id,label);},
  onLabelAssociation(number,event){businessLabels.associate(number.id,event);},
  onMessages(number,current,batch) {
    for(const message of batch) {
      const jid=message.key?.remoteJid,content=normalizeMessageContent(message.message),text=content?.conversation||content?.extendedTextMessage?.text;
      if(!jid || !message.key?.id || !text || !/\@(s\.whatsapp\.net|lid)$/.test(jid))continue;
      const alt=String(message.key.remoteJidAlt||'');
      if(jid.endsWith('@lid')&&/^[1-9]\d{7,14}@s\.whatsapp\.net$/.test(alt))db.prepare('INSERT INTO arenka_phone_links VALUES(?,?,?) ON CONFLICT(instance,jid) DO UPDATE SET phone=excluded.phone').run(number.id,jid,alt.split('@')[0]);
      const outgoing=!!message.key.fromMe,timestamp=Number(message.messageTimestamp)*1000||Date.now();
      const source=outgoing?outgoingSource(messages,number.id,jid,message.key.id,timestamp):'unknown';
      const saved={id:message.key.id,jid,text:text.slice(0,4000),name:message.pushName||'',outgoing,status:message.status,timestamp,instance:number.id,source:source||'unknown'};
      const fresh=messages.add(saved);
      const decision=ingressDecision({fresh,outgoing,owned:numbers.owns(jid),timestamp});
      if(fresh&&!outgoing)pipeline.received(saved,decision);
      if(fresh)businessLabels.refresh(number.id,jid);
      if(fresh&&!outgoing&&Math.abs(Date.now()-timestamp)<120000)void reportIncomingLead(number,jid,message).then(()=>pipeline.record(number.id,saved.id,'lead_sync_complete')).catch(error=>pipeline.record(number.id,saved.id,'lead_sync_failed',error?.code||'lead_transport'));
      if(decision==='eligible')void respond(number,current,saved);
    }
  },onOpen(number){void number.syncBusinessLabels(!businessLabels.synced(number.id)).then(()=>businessLabels.markSynced(number.id)).catch(()=>console.error('Business label sync failed; retry from dashboard.'));},
});
const closingTimer=setInterval(()=>void syncClosings(),15000);
let previousAlert='';
const monitorTimer=setInterval(()=>{
  try{const health=pipeline.health(numbers),signature=JSON.stringify([health.alerts,health.backlog.total]);
    if(signature!==previousAlert){previousAlert=signature;console.warn(JSON.stringify({event:'ai_health',at:health.checkedAt,alerts:health.alerts,backlog:health.backlog.total,oldestMinutes:health.backlog.oldestMinutes,lastAiSentAt:health.lastAiSentAt}));}
  }catch{console.error(JSON.stringify({event:'ai_health',error:'monitor_failed'}));}
},30000);
const probeTimer=setInterval(()=>{for(const number of numbers.list())if(number.status==='connected')void number.probe().then(result=>pipeline.record(number.id,'probe-'+Date.now(),'transport_probe',result.ok?'ok':'failed',result.durationMs));},60000);
const server=createGateway({workspace,token,messages,numbers,qrImage:QRCode.toDataURL,state,sendText,businessLabels,pipeline});
server.requestTimeout=30000;
server.listen(Number(process.env.PORT||18181),process.env.HOST||'127.0.0.1',()=>console.log('Arenka QR gateway listening.'));
void numbers.start();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(closingTimer);clearInterval(monitorTimer);clearInterval(probeTimer);numbers.close();server.close(()=>{messages.close();db.close();process.exit(0);});setTimeout(()=>process.exit(0),3000).unref();});
