import {createHash} from 'node:crypto';

export function ingressDecision({fresh,outgoing,owned,timestamp,now=Date.now()}) {
  if(!fresh)return 'duplicate';
  if(outgoing)return 'outgoing';
  if(owned)return 'own_number';
  if(!Number.isFinite(timestamp)||timestamp>now+120000)return 'invalid_clock';
  return now-timestamp>=120000?'history_review':'eligible';
}

export function openPipeline(db,{now=Date.now,log=console.log}={}) {
  db.exec(`CREATE TABLE IF NOT EXISTS arenka_pipeline_events(sequence INTEGER PRIMARY KEY,instance TEXT NOT NULL,correlation TEXT NOT NULL,stage TEXT NOT NULL,code TEXT NOT NULL,duration_ms INTEGER,created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS arenka_pipeline_time ON arenka_pipeline_events(created_at);
    CREATE TABLE IF NOT EXISTS arenka_ingress(instance TEXT NOT NULL,id TEXT NOT NULL,jid TEXT NOT NULL,decision TEXT NOT NULL,received_at INTEGER NOT NULL,message_at INTEGER NOT NULL,PRIMARY KEY(instance,id));`);
  const record=(instance,id,stage,code='',duration=null)=>{
    const correlation=createHash('sha256').update(instance+':'+id).digest('hex').slice(0,20);
    db.prepare('INSERT INTO arenka_pipeline_events(instance,correlation,stage,code,duration_ms,created_at) VALUES(?,?,?,?,?,?)').run(instance,correlation,stage,code,duration,now());
    log(JSON.stringify({event:'ai_pipeline',instance,correlation,stage,code,duration_ms:duration,at:now()}));
  };
  return {
    record,
    received(message,decision){
      const result=db.prepare('INSERT OR IGNORE INTO arenka_ingress VALUES(?,?,?,?,?,?)').run(message.instance,message.id,message.jid,decision,now(),message.timestamp);
      if(result.changes)record(message.instance,message.id,'ingress',decision);
    },
    health(numbers){
      const time=now();
      const backlog=db.prepare(`SELECT m.instance,m.jid,m.name,m.id,m.timestamp,m.read_at,c.status,c.updated_at FROM messages m LEFT JOIN arenka_ai_claims c ON c.instance=m.instance AND c.id=m.id
        WHERE m.rowid=(SELECT n.rowid FROM messages n WHERE n.instance=m.instance AND n.jid=m.jid ORDER BY n.timestamp DESC,n.rowid DESC LIMIT 1)
        AND m.outgoing=0 AND m.timestamp<=? ORDER BY m.timestamp DESC`).all(time-180000);
      const events=db.prepare('SELECT instance,correlation,stage,code,duration_ms,created_at FROM arenka_pipeline_events ORDER BY sequence DESC LIMIT 50').all();
      const stats=db.prepare(`SELECT status,count(*) count FROM arenka_ai_claims GROUP BY status`).all();
      const failures=db.prepare("SELECT count(*) count FROM arenka_pipeline_events WHERE created_at>? AND stage IN ('failed','send_uncertain','interrupted')").get(time-900000).count;
      const modelErrors=db.prepare("SELECT count(*) count FROM arenka_pipeline_events WHERE created_at>? AND stage='model_error'").get(time-900000).count;
      const latest=db.prepare("SELECT MAX(timestamp) at FROM messages WHERE source='ai' AND outgoing=1").get()?.at??null;
      const oldest=backlog.length?Math.floor((time-backlog.at(-1).timestamp)/60000):0;
      const connections=numbers.list().map(n=>({id:n.id,status:n.status,lastClose:n.lastClose?.code??null,connectedAt:n.connectedAt,transportProbe:n.lastProbe??null}));
      return {checkedAt:time,service:'running',lastAiSentAt:latest,connections,jobs:stats,events,
        alerts:[...(connections.some(n=>n.status!=='connected')?['whatsapp_disconnected']:[]),...(connections.some(n=>n.transportProbe?.ok===false)?['whatsapp_probe_failed']:[]),...(backlog.length?['customer_waiting_over_3m']:[]),...(failures>0||modelErrors>=3?['ai_failure']:[])],
        backlog:{total:backlog.length,unread:backlog.filter(m=>!m.read_at).length,read:backlog.filter(m=>m.read_at).length,oldestMinutes:oldest,items:backlog.slice(0,100).map(m=>{
          const pn=m.jid.endsWith('@s.whatsapp.net')?m.jid.split('@')[0]:db.prepare('SELECT phone FROM arenka_phone_links WHERE instance=? AND jid=?').get(m.instance,m.jid)?.phone;
          return {initials:(m.name||'?').trim().split(/\s+/).slice(0,2).map(s=>[...s][0]).join('').toUpperCase(),suffix:pn?.slice(-4)??null,instance:m.instance,at:m.timestamp,waitingMinutes:Math.floor((time-m.timestamp)/60000),read:!!m.read_at,status:m.status??'not_triggered'};
        })}};
    },
  };
}
