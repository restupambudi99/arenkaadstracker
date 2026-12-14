export function openBusinessLabels(db, {aliases = () => []} = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS arenka_business_labels(instance TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,color INTEGER NOT NULL DEFAULT 0,deleted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(instance,id));
    CREATE TABLE IF NOT EXISTS arenka_business_label_chats(instance TEXT NOT NULL,jid TEXT NOT NULL,label_id TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL DEFAULT 'pending',reason TEXT NOT NULL DEFAULT '',next_attempt INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(instance,jid,label_id));
    CREATE TABLE IF NOT EXISTS arenka_label_sync(instance TEXT PRIMARY KEY,synced_at INTEGER NOT NULL);`);
  const important = name => String(name).trim().toLocaleLowerCase('id-ID') === 'penting';
  const store = {
    edit(instance, label) {
      if (!label || typeof label.id !== 'string' || !label.id || label.id.length > 100) return;
      const old=db.prepare('SELECT * FROM arenka_business_labels WHERE instance=? AND id=?').get(instance,label.id);
      const name=typeof label.name==='string'?label.name:old?.name??'';
      db.prepare('INSERT INTO arenka_business_labels VALUES(?,?,?,?,?) ON CONFLICT(instance,id) DO UPDATE SET name=excluded.name,color=excluded.color,deleted=excluded.deleted').run(instance,label.id,name,Number.isInteger(label.color)?label.color:old?.color??0,label.deleted?1:0);
      if(important(name)&&!label.deleted)db.prepare("UPDATE arenka_business_label_chats SET status=CASE WHEN status='complete' THEN status ELSE 'pending' END,next_attempt=0 WHERE instance=? AND label_id=?").run(instance,label.id);
    },
    associate(instance, event) {
      const a=event?.association;
      if(a?.type!=='label_jid'||typeof a.chatId!=='string'||typeof a.labelId!=='string'||!['add','remove'].includes(event.type))return;
      if(!/@(s\.whatsapp\.net|lid)$/.test(a.chatId))return;
      db.prepare("INSERT INTO arenka_business_label_chats(instance,jid,label_id,active) VALUES(?,?,?,?) ON CONFLICT(instance,jid,label_id) DO UPDATE SET active=excluded.active").run(instance,a.chatId,a.labelId,event.type==='add'?1:0);
    },
    list() {return db.prepare('SELECT * FROM arenka_business_labels WHERE deleted=0 ORDER BY name').all().map(l=>({id:`wa:${l.instance}:${l.id}`,nativeId:l.id,instance:l.instance,name:l.name,color:l.color,source:'whatsapp'}));},
    forChat(instance,jid) {
      const rows=[jid,...aliases(instance,jid)].flatMap(key=>db.prepare('SELECT l.*,a.status,a.reason FROM arenka_business_label_chats a JOIN arenka_business_labels l ON l.instance=a.instance AND l.id=a.label_id WHERE a.instance=? AND a.jid=? AND a.active=1 AND l.deleted=0 ORDER BY l.name').all(instance,key));
      return [...new Map(rows.map(l=>[l.id,l])).values()].map(l=>({id:`wa:${instance}:${l.id}`,nativeId:l.id,instance,name:l.name,color:l.color,source:'whatsapp',closingStatus:important(l.name)?l.status:undefined,reason:l.reason||undefined}));
    },
    pending() {return db.prepare("SELECT a.*,l.name FROM arenka_business_label_chats a JOIN arenka_business_labels l ON l.instance=a.instance AND l.id=a.label_id WHERE a.active=1 AND l.deleted=0 AND lower(trim(l.name))='penting' AND a.status<>'complete' AND a.next_attempt<=? ORDER BY a.next_attempt LIMIT 20").all(Date.now());},
    finish(row,result) {db.prepare('UPDATE arenka_business_label_chats SET status=?,reason=?,next_attempt=? WHERE instance=? AND jid=? AND label_id=?').run(result.complete?'complete':'pending',String(result.reason||'').slice(0,160),Date.now()+60000,row.instance,row.jid,row.label_id);},
    refresh(instance,jid) {db.prepare("UPDATE arenka_business_label_chats SET next_attempt=0 WHERE instance=? AND jid=? AND status<>'complete'").run(instance,jid);},
    synced(instance) {return !!db.prepare('SELECT 1 FROM arenka_label_sync WHERE instance=?').get(instance);},
    markSynced(instance) {db.prepare('INSERT INTO arenka_label_sync VALUES(?,?) ON CONFLICT(instance) DO UPDATE SET synced_at=excluded.synced_at').run(instance,Date.now());},
    recheck(instance) {db.prepare("UPDATE arenka_business_label_chats SET status='pending',next_attempt=0 WHERE instance=? AND active=1 AND label_id IN(SELECT id FROM arenka_business_labels WHERE instance=? AND deleted=0 AND lower(trim(name))='penting')").run(instance,instance);},
  };
  return store;
}
