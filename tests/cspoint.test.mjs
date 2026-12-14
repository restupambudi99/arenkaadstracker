import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHmac,pbkdf2Sync} from 'node:crypto';
import app from '../worker/index.ts';

function fixture() {
  const sqlite=new DatabaseSync(':memory:');
  for(const file of readdirSync(new URL('../migrations',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  for(const id of ['a','b']) {
    sqlite.prepare('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)').run(id,id+'@test.invalid','unusable-test-fixture');
    sqlite.prepare('INSERT INTO workspaces(id,owner_id,name,public_key) VALUES(?,?,?,?)').run(id,id,'Workspace '+id,'test-key-'+id);
  }
  const prepare=(sql,args=[])=>({
    bind:(...values)=>prepare(sql,values),
    first:async column=>{const row=sqlite.prepare(sql).get(...args);return column?row?.[column]??null:row??null;},
    all:async()=>({success:true,results:sqlite.prepare(sql).all(...args),meta:{}}),
    run:async()=>{const result=sqlite.prepare(sql).run(...args);return {success:true,results:[],meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}};},
  });
  const env={DB:{prepare,batch:async statements=>Promise.all(statements.map(s=>s.run()))},SESSION_SECRET:'isolated-test-secret-never-used-in-production',AUTH_RATE:{limit:async()=>({success:true})},TRACKER_RATE:{limit:async()=>({success:true})},ASSETS:{fetch:async()=>new Response('fixture asset')}};
  const cookie=id=>{const payload=Buffer.from(JSON.stringify({sub:id,ver:0,exp:Date.now()+60000})).toString('base64url');return 'arenka_session='+payload+'.'+createHmac('sha256',env.SESSION_SECRET).update(payload).digest('base64url');};
  const pending=[];
  const request=(path,{user='a',method='GET',body,headers={}}={})=>app.fetch(new Request('https://arenka.test'+path,{method,headers:{...(user?{Cookie:cookie(user)}:{}),'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{waitUntil(promise){pending.push(promise)}});
  const cs=(path,options)=>request('/api/cspoint'+path,options);
  return {sqlite,request,cs,pending,env};
}
test('Offline Tracking imports daily Meta metrics and enforces workspace boundaries',async()=>{
  const {sqlite,request}=fixture();
  const digest='a'.repeat(64),report={title:'CTWA November',file_name:'meta.csv',file_digest:digest,goal:'ctwa',currency:'IDR',target_cost_per_result:15000,date_from:'2026-11-01',date_to:'2026-11-02',rows:[{day:'2026-11-01',campaign:'Campaign A',adset:'Broad',ad_name:'Video',spend:300000,impressions:10000,reach:8000,frequency:1.25,link_clicks:120,results:20}]};
  assert.equal((await request('/api/offline-tracking/reports',{user:null})).status,401);
  const created=await request('/api/offline-tracking/reports',{method:'POST',body:report});assert.equal(created.status,201,await created.clone().text());const id=(await created.json()).id;
  assert.equal((await request('/api/offline-tracking/reports',{method:'POST',body:report})).status,409);
  const list=await (await request('/api/offline-tracking/reports')).json();assert.equal(list.length,1);assert.equal(list[0].spend,300000);
  assert.equal((await (await request('/api/offline-tracking/reports',{user:'b'})).json()).length,0);
  assert.equal((await request('/api/offline-tracking/reports/'+id,{user:'b'})).status,404);
  assert.equal((await request('/api/offline-tracking/reports',{method:'POST',body:{...report,file_digest:'b'.repeat(64),rows:[{...report.rows[0],day:'2026-02-30'}]}})).status,400);
  assert.equal((await request('/api/offline-tracking/reports/'+id,{method:'DELETE',user:'b'})).status,404);
  assert.equal((await request('/api/offline-tracking/reports/'+id,{method:'DELETE'})).status,200);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM offline_tracking_rows').get().n,0);
  sqlite.close();
});
test('new namespace retains Arenka session and origin protection',async()=>{
  const {sqlite,request,cs}=fixture();
  assert.equal((await cs('/records/products',{user:null})).status,401);
  assert.equal((await cs('/records/products',{method:'POST',body:{name:'Test'},headers:{Origin:'https://other.invalid'}})).status,403);
  assert.equal((await request('/api/me')).status,200);
  assert.equal((await request('/api/leads')).status,200);
  assert.equal((await request('/api/integrations')).status,200);
  assert.equal((await cs('/missing')).status,404);
  sqlite.close();
});
test('CRUD, search, pagination and workspace boundaries work for every record kind',async()=>{
  const {sqlite,cs}=fixture();
  for(const [kind,input] of Object.entries({products:{name:'Produk uji',price:'Rp 50.000',stock:3},orders:{name:'Pesanan uji',total:50000,status:'Selesai',phone:'081234567890'},contacts:{name:'Kontak uji',phone:'081234567890'},templates:{name:'Template uji',stage:'FU1',body:'Isi uji'},knowledge:{name:'Referensi uji',content:'Informasi produk uji',category:'knowledge'}})) {
    const response=await cs('/records/'+kind,{method:'POST',body:input});assert.equal(response.status,201,await response.clone().text());const created=await response.json();
    const list=await (await cs('/records/'+kind+'?q=uji')).json();assert.equal(list.total,1);assert.equal(list.items[0].id,created.id);
    assert.equal((await (await cs('/records/'+kind,{user:'b'})).json()).total,0);
    assert.equal((await cs('/records/'+kind+'/'+created.id,{user:'b'})).status,404);
    assert.equal((await cs('/records/'+kind+'/'+created.id,{user:'b',method:'PUT',body:input})).status,404);
    assert.equal((await cs('/records/'+kind+'/'+created.id,{user:'b',method:'DELETE'})).status,404);
    assert.equal((await cs('/records/'+kind+'/'+created.id,{method:'PUT',body:{...input,name:'Nama baru'}})).status,200);
    assert.equal((await (await cs('/records/'+kind+'/'+created.id)).json()).name,'Nama baru');
    assert.equal((await cs('/records/'+kind+'/'+created.id,{method:'DELETE'})).status,200);
  }
  for(let i=0;i<27;i++)assert.equal((await cs('/records/contacts',{method:'POST',body:{name:'Kontak '+i}})).status,201);
  const page=await (await cs('/records/contacts?page=2')).json();assert.equal(page.items.length,2);assert.equal(page.total,27);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM leads').get().n,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM events').get().n,0);
  sqlite.close();
});
test('invalid data, unknown kinds, quotas and absent gateway fail visibly',async()=>{
  const {sqlite,cs}=fixture();
  for(const [path,body] of [['products',{name:'x',stock:-1}],['orders',{name:'x',status:'Paid'}],['contacts',{name:'x',phone:'bad'}],['templates',{name:'x',stage:'FU6',body:'x'}],['knowledge',{name:'x',content:''}],['products',{name:12}]])assert.equal((await cs('/records/'+path,{method:'POST',body})).status,400);
  assert.equal((await cs('/records/users',{method:'POST',body:{name:'x'}})).status,404);
  assert.equal((await cs('/gateway/numbers')).status,409);
  assert.equal((await cs('/gateway/login')).status,404);
  assert.equal((await cs('/agent',{method:'PUT',body:{instance:'n11',assistantName:'Kak'}})).status,400);
  assert.equal((await cs('/agent',{method:'PUT',body:{instance:'default',assistantName:'Kak',instructions:'x',enabled:true}})).status,409);
  for(let i=0;i<20;i++)assert.equal((await cs('/records/knowledge',{method:'POST',body:{name:'x'+i,content:'Isi'}})).status,201);
  assert.equal((await cs('/records/knowledge',{method:'POST',body:{name:'extra',content:'Isi'}})).status,409);
  sqlite.close();
});
test('credentials are encrypted, masked, origin-bound and isolated',async()=>{
  const {sqlite,cs,request}=fixture();const key='test-key-do-not-use',token='test-gateway-token-long-enough-for-fixture';
  for(const url of ['http://localhost','https://127.0.0.1','https://[::1]','https://user:pass@router.arenka.biz.id','https://router.arenka.biz.id?url=foo'])assert.equal((await cs('/settings',{method:'PUT',body:{router_url:url}})).status,400);
  const result=await cs('/settings',{method:'PUT',body:{router_url:'https://router.arenka.biz.id/v1',api_key:key,gateway_url:'https://wa.arenka.biz.id',gateway_token:token}});assert.equal(result.status,200);
  const config=await result.json();assert.equal(config.has_api_key,true);assert.equal(config.has_gateway_token,true);assert.ok(!JSON.stringify(config).includes(key));
  const stored=sqlite.prepare('SELECT * FROM cs_settings WHERE workspace_id=?').get('a');assert.notEqual(stored.api_key_cipher,key);assert.notEqual(stored.gateway_token_cipher,token);
  const other=await (await cs('/settings',{user:'b'})).json();assert.equal(other.has_api_key,false);
  assert.equal((await cs('/settings',{user:'b',method:'PUT',body:{gateway_url:'https://wa.arenka.biz.id'}})).status,409);
  assert.equal((await request('/cspoint-bridge/a/reply',{user:null,method:'POST',body:{},headers:{Authorization:'Bearer wrong'}})).status,401);
  const disabled=await request('/cspoint-bridge/a/reply',{user:null,method:'POST',body:{instance:'default'},headers:{Authorization:'Bearer '+token}});assert.equal(disabled.status,200);assert.equal((await disabled.json()).reply,null);
  const changed=await (await cs('/settings',{method:'PUT',body:{router_url:'https://new.arenka.biz.id/v1',gateway_url:'https://wa2.arenka.biz.id'}})).json();assert.equal(changed.has_api_key,false);assert.equal(changed.has_gateway_token,false);
  sqlite.close();
});
test('AI test calls saved provider with workspace references only, never WhatsApp',async()=>{
  const {sqlite,cs}=fixture();const calls=[];const original=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return Response.json({choices:[{message:{content:'Silakan sebutkan produk yang ingin ditanyakan.'}}]});};
  try {
    await cs('/settings',{method:'PUT',body:{router_url:'https://router.arenka.biz.id/v1',api_key:'fixture-key'}});
    await cs('/records/products',{user:'b',method:'POST',body:{name:'PRIVATE-WORKSPACE-B',price:'Rp 1.000'}});
    await cs('/agent',{method:'PUT',body:{instance:'default',assistantName:'Kak',instructions:'Jawab sopan.',enabled:false}});
    const response=await cs('/ai/test',{method:'POST',body:{instance:'default',prompt:'Halo'}});assert.equal(response.status,200,await response.clone().text());assert.equal(typeof (await response.json()).reply,'string');
    assert.ok(calls.length>0);assert.ok(calls.every(call=>call.url==='https://router.arenka.biz.id/v1/chat/completions'));assert.ok(!calls[0].options.body.includes('PRIVATE-WORKSPACE-B'));assert.equal(calls[0].options.redirect,'manual');
  } finally {globalThis.fetch=original;sqlite.close();}
});
test('Meta CAPI consent, secret masking, workspace isolation and Closing event are enforced',async()=>{
  const {sqlite,request,pending}=fixture();
  const rejected=await request('/api/meta-capi/settings',{method:'PUT',body:{pixel_id:'123456789',access_token:'fixture-meta-secret',auto_purchase:true,consent:false}});
  assert.equal(rejected.status,400);
  const saved=await request('/api/meta-capi/settings',{method:'PUT',body:{pixel_id:'123456789',access_token:'fixture-meta-secret',test_event_code:'TEST1',auto_purchase:true,consent:true}});
  assert.equal(saved.status,200);assert.equal((await saved.json()).has_access_token,true);
  const shown=await request('/api/meta-capi/settings'),shownText=await shown.text();assert.equal(JSON.parse(shownText).has_access_token,true);assert.ok(!shownText.includes('fixture-meta-secret'));
  assert.equal((await (await request('/api/meta-capi/settings',{user:'b'})).json()).has_access_token,false);
  const priorFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({events_received:1,fbtrace_id:'fixture-trace'});
  const lead=await request('/api/leads',{method:'POST',body:{name:'Test Closing',email:'closing@example.invalid',status:'Closing',value:85000}});assert.equal(lead.status,201);await Promise.all(pending);
  const event=sqlite.prepare("SELECT event_name,status,workspace_id,payload FROM meta_capi_events").get();assert.equal(event.event_name,'Purchase');assert.equal(event.status,'sent');assert.equal(event.workspace_id,'a');assert.ok(!event.payload.includes('closing@example.invalid'));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM meta_capi_events WHERE workspace_id=?').get('b').n,0);
  globalThis.fetch=priorFetch;sqlite.close();
});
test('CSPoint QR bridge creates an idempotent lead and stores only within authorized workspace',async()=>{
  const {sqlite,request,cs}=fixture(),token='fixture-gateway-token-long-enough';
  const gatewaySettings=await cs('/settings',{method:'PUT',body:{gateway_url:'https://wa.arenka.biz.id',gateway_token:token}});assert.equal(gatewaySettings.status,200);assert.equal((await gatewaySettings.json()).has_gateway_token,true);
  const response=await request('/cspoint-bridge/a/lead',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:{name:'QR Test',phone:'628123456789',ctwa_clid:'clid-123'}});
  assert.equal(response.status,201,await response.clone().text());
  const created=await response.json();assert.equal(created.created,true);
  const duplicate=await request('/cspoint-bridge/a/lead',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:{name:'QR Test',phone:'628123456789'}});assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).created,false);
  const nullableClid=await request('/cspoint-bridge/a/lead',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:{name:'QR Test',phone:'628123456789',ctwa_clid:null}});assert.equal(nullableClid.status,200,'a real gateway message without a CTWA click ID must not be rejected');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM leads WHERE workspace_id=?').get('a').n,1);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM leads WHERE workspace_id=?').get('b').n,0);
  assert.equal(sqlite.prepare('SELECT ctwa_clid FROM leads WHERE workspace_id=?').get('a').ctwa_clid,'clid-123');
  assert.equal((await request('/cspoint-bridge/b/lead',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:{name:'Cross',phone:'628123456789'}})).status,401);
  sqlite.close();
});


test('QR greeting creates ad Lead and confirmed AI order sends one hashed Purchase without WABA',async()=>{
  const {sqlite,request,cs,pending}=fixture(),token='fixture-gateway-token-long-enough',prior=globalThis.fetch;
  const payloads=[];
  globalThis.fetch=async(url,options)=>{
    if(String(url).includes('graph.facebook.com')){payloads.push(JSON.parse(options.body));return Response.json({events_received:1,fbtrace_id:'test-only'});}
    return Response.json({choices:[{message:{content:'Siap Kak, pesanan akan diproses admin.'},finish_reason:'stop'}]});
  };
  try{
    await cs('/settings',{method:'PUT',body:{gateway_url:'https://wa.arenka.biz.id',gateway_token:token,router_url:'https://router.arenka.biz.id/v1',api_key:'fixture-router-key',model:'Fallback'}});
    sqlite.prepare("INSERT INTO cs_agents(workspace_id,instance,assistant_name,instructions,enabled) VALUES('a','default','Kak','Koyo Kaki harga Rp50.000. Gratis ongkir Pulau Jawa.',1)").run();
    await request('/api/meta-capi/settings',{method:'PUT',body:{pixel_id:'123456789',access_token:'fixture-meta-secret',auto_lead:true,auto_purchase:true,ad_leads_only:true,consent:true}});
    const incoming={name:'Rina Putri',phone:'628123456789',greeting:'Halo (AdsKyV1)',message_id:'default:greeting'};
    for(let i=0;i<2;i++)assert.ok((await request('/cspoint-bridge/a/lead',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:incoming})).ok);
    await Promise.all(pending);
    const lead=sqlite.prepare("SELECT * FROM leads WHERE workspace_id='a'").get();assert.equal(lead.ctwa_ad_code,'ADSKYV1');assert.equal(lead.ctwa_clid,null);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ctwa_ad_codes').get().n,1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ctwa_ad_touches').get().n,1);
    assert.equal(payloads.length,1);assert.equal(payloads[0].data[0].event_name,'ViewContent');
    const thread=[
      {id:'greeting',text:'Halo (AdsKyV1)',outgoing:false},
      {id:'details',text:'Nama: Rina Putri\nAlamat: Jalan Kenanga 12, Kecamatan Melati, Kota Bandung\nPatokan: Samping masjid Al Ikhlas\nSaya pesan Koyo Kaki, 2 pcs',outgoing:false},
      {id:'recap',source:'ai',outgoing:true,text:'Nama: Rina Putri\nAlamat: Jalan Kenanga 12, Kecamatan Melati, Kota Bandung\nPatokan: Samping masjid Al Ikhlas\nProduk: Koyo Kaki\nJumlah: 2 pcs\nTotal: Rp100.000\nBalas YA PESAN jika sudah benar.'},
      {id:'confirmed',text:'YA PESAN',outgoing:false},
    ];
    const body={instance:'default',phone:incoming.phone,name:incoming.name,thread};
    for(let i=0;i<2;i++){
      const response=await request('/cspoint-bridge/a/reply',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body});
      assert.equal(response.status,200,await response.clone().text());assert.equal((await response.json()).tracking.recorded,true);
    }
    await Promise.all(pending);
    const order=sqlite.prepare("SELECT * FROM ctwa_orders WHERE workspace_id='a'").get();assert.equal(order.value,100000);assert.equal(order.origin,'ai');assert.ok(order.confirmed_at);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ctwa_orders').get().n,1);
    assert.equal(sqlite.prepare('SELECT value FROM leads WHERE id=?').get(lead.id).value,100000);
    assert.equal(payloads.filter(p=>p.data[0].event_name==='Purchase').length,1);
    const purchase=payloads.find(p=>p.data[0].event_name==='Purchase').data[0];assert.equal(purchase.action_source,'chat');assert.equal(purchase.custom_data.ad_code,'ADSKYV1');assert.equal(purchase.custom_data.value,100000);
    assert.equal(purchase.user_data.ph.length,64);assert.equal(purchase.user_data.ctwa_clid,undefined);assert.ok(!JSON.stringify(purchase).includes('Jalan Kenanga'));
    assert.equal((await request('/api/ctwa/orders/'+order.id,{user:'b',method:'PATCH',body:{status:'shipped',tracking_number:'TEST123'}})).status,404);
    await request('/api/ctwa/orders/'+order.id,{method:'PATCH',body:{status:'shipped',tracking_number:'TEST123'}});
    await request('/api/ctwa/orders/'+order.id,{method:'PATCH',body:{status:'received'}});await Promise.all(pending);
    assert.equal(payloads.filter(p=>p.data[0].event_name==='Purchase').length,1);
    assert.equal(sqlite.prepare('SELECT value FROM leads WHERE id=?').get(lead.id).value,100000);
    assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM meta_capi_events WHERE workspace_id='b'").get().n,0);
    assert.equal((await request('/cspoint-bridge/b/reply',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body})).status,401);
    const labeled=await request('/cspoint-bridge/a/label-closing',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body:{...body,label_id:'7',label_name:'penting'}});
    assert.equal(labeled.status,200);assert.equal((await labeled.json()).complete,true);await Promise.all(pending);
    assert.equal(payloads.filter(p=>p.data[0].event_name==='Purchase').length,1,'label after AI must reuse the existing Purchase');
  }finally{globalThis.fetch=prior;sqlite.close();}
});


test('second workspace admin shares data and reset tokens are single-use and revoke old sessions',async()=>{
 const {sqlite,request,env}=fixture();
 const salt=Buffer.alloc(16,42),hash=salt.toString('base64url')+':'+pbkdf2Sync('Old-QA-Password!',salt,100000,32,'sha256').toString('base64url');
 sqlite.prepare('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)').run('admin2','admin2@test.invalid',hash);
 sqlite.prepare('INSERT INTO workspace_admins(workspace_id,user_id) VALUES(?,?)').run('a','admin2');
 const me=await (await request('/api/me',{user:'admin2'})).json();assert.equal(me.workspace.id,'a');assert.equal(me.role,'admin');
 assert.equal((await (await request('/api/me',{user:'b'})).json()).workspace.id,'b');
 const sent=[];env.APP_ORIGIN='https://arenka.test';env.RESET_EMAIL_FROM='no-reply@arenka.test';env.EMAIL={send:async content=>{sent.push(content);return {messageId:'fixture'};}};
 const response=await request('/api/auth/forgot-password',{user:null,method:'POST',body:{email:'admin2@test.invalid'}});assert.equal(response.status,200);assert.equal(sent.length,1);
 const unknown=await request('/api/auth/forgot-password',{user:null,method:'POST',body:{email:'unknown@test.invalid'}});assert.equal(unknown.status,200);assert.equal(sent.length,1);
 const token=new URL(sent[0].text.match(/https:\/\/arenka.test\/reset-password\?token=([A-Za-z0-9_-]+)/)[0]).searchParams.get('token');
 assert.equal((await request('/api/auth/reset-password',{user:null,method:'POST',body:{token,password:'New-QA-Password!'}})).status,200);
 assert.equal((await request('/api/auth/reset-password',{user:null,method:'POST',body:{token,password:'Other-QA-Password!'}})).status,400);
 assert.equal((await request('/api/me',{user:'admin2'})).status,401);
 assert.equal((await request('/api/me',{user:'a'})).status,200);
 assert.equal((await request('/api/auth/login',{user:null,method:'POST',body:{email:'admin2@test.invalid',password:'New-QA-Password!'}})).status,200);
 assert.equal((await request('/api/auth/login',{user:null,method:'POST',body:{email:'admin2@test.invalid',password:'Old-QA-Password!'}})).status,401);
 sqlite.close();
});

test('monthly reconciliation keeps lead cohorts, verified Meta, costs and receipts isolated and idempotent',async()=>{
 const {sqlite,request}=fixture();
 for(const [id,address] of [['one','Alamat lengkap'],['two','Alamat pending'],['three','']])sqlite.prepare("INSERT INTO leads(id,workspace_id,name,source,address,first_seen,ctwa_ad_code) VALUES(?,'a',?,'WhatsApp QR',?,'2026-10-31T18:00:00Z','ADSKYV1')").run(id,id,address);
 sqlite.prepare("INSERT INTO leads(id,workspace_id,name,source,first_seen) VALUES('foreign','b','Private','WhatsApp QR','2026-11-01')").run();
 sqlite.prepare("INSERT INTO ctwa_orders(id,workspace_id,lead_id,ctwa_clid,product_name,quantity,value,address,confirmed_at,tracking_number) VALUES('order-one','a','one','','Produk',1,100000,'Alamat','2026-11-01','RESI-1')").run();
 for(const [id,event,payload] of [['purchase','Purchase','{}'],['view','ViewContent','{}'],['test','Purchase','{"test_event_code":"TEST"}']])sqlite.prepare("INSERT INTO meta_capi_events(id,workspace_id,lead_id,event_name,event_id,payload,status,response_status,events_received) VALUES(?,'a',?,?,?,?,'sent',200,1)").run(id,id==='test'?'two':'one',event,id,payload);
 const path='/api/reconciliation?from=2026-11-01&to=2026-11-02';
 let report=await(await request(path)).json();assert.equal(report.totals.leads,3);assert.equal(report.totals.closing,1);assert.equal(report.totals.view_only,1);assert.equal(report.totals.address_pending,1);assert.equal(report.totals.purchase_sent,1);assert.equal(report.totals.roas,null);
 assert.equal((await request('/api/reconciliation/meta-daily',{method:'POST',body:{rows:[{day:'2026-11-01',spend:30000,meta_leads:4},{day:'2026-11-02',spend:0}]}})).status,200);
 sqlite.prepare("INSERT INTO ad_costs(id,workspace_id,platform,campaign,spend,spend_date) VALUES('cost','a','Meta','Campaign',99000,'2026-11-01')").run();
 report=await(await request(path)).json();assert.equal(report.totals.cost,30000);assert.equal(report.totals.roas,100000/30000);assert.equal(report.days[0].leads,3);assert.equal(report.days[0].meta_leads,4);
 const receipt={rows:[{order_id:'order-one',day:'2026-11-05',net_value:60000,status:'received'}]};
 assert.equal((await request('/api/reconciliation/receipts',{method:'POST',body:{...receipt,preview:true}})).status,200);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM report_receipts').get().n,0);
 assert.equal((await request('/api/reconciliation/receipts',{user:'b',method:'POST',body:receipt})).status,400);
 for(let i=0;i<2;i++)assert.equal((await request('/api/reconciliation/receipts',{method:'POST',body:receipt})).status,200);
 report=await(await request(path)).json();assert.equal(report.totals.real_roas,2);assert.equal(report.days[0].received_revenue,60000);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM report_receipts').get().n,1);assert.equal(sqlite.prepare("SELECT status FROM ctwa_orders WHERE id='order-one'").get().status,'received');assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM meta_capi_events').get().n,3);
 assert.equal((await request('/api/reconciliation/receipts',{method:'POST',body:{rows:[receipt.rows[0],{...receipt.rows[0],order_id:'missing'}]}})).status,400);
 assert.equal((await request('/api/reconciliation/receipts',{method:'POST',body:{rows:[{...receipt.rows[0],status:'returned'}]}})).status,200);
 report=await(await request(path)).json();assert.equal(report.totals.received_revenue,0);assert.equal(report.totals.revenue,0);
 assert.equal((await request('/api/reconciliation?from=2026-02-30&to=2026-03-01')).status,400);assert.equal((await request(path,{user:null})).status,401);
 const other=await(await request(path,{user:'b'})).json();assert.equal(other.totals.leads,1);assert.equal(other.totals.cost,0);assert.equal(other.totals.received_revenue,0);
 sqlite.close();
});

test('summary filters every metric by local lead cohort and exposes complete monthly history',async()=>{
 const {sqlite,request}=fixture();
 const add=(id,wid,stamp,status='Masuk WA',value=0)=>sqlite.prepare('INSERT INTO leads(id,workspace_id,name,first_seen,status,value,source) VALUES(?,?,?,?,?,?,?)').run(id,wid,id,stamp,status,value,'WhatsApp QR');
 add('boundary','a','2025-12-31T18:30:00Z');add('closing','a','2026-01-15T12:00:00Z','Closing',150000);add('next-month','a','2026-01-31T18:00:00Z');add('february','a','2026-02-02T10:00:00Z');add('history','a','2024-05-01T10:00:00Z');add('other','b','2026-01-15T10:00:00Z','Closing',999000);
 for(const [id,wid,day,spend] of [['jan','a','2026-01-15',50000],['feb','a','2026-02-01',90000],['private','b','2026-01-15',900000]])sqlite.prepare('INSERT INTO ad_costs(id,workspace_id,platform,campaign,spend,spend_date) VALUES(?,?,?,?,?,?)').run(id,wid,'Meta','Test',spend,day);
 sqlite.prepare("INSERT INTO events(id,workspace_id,event_name,created_at) VALUES('event','a','ViewContent','2025-12-31T18:30:00Z')").run();
 const path='/api/summary?from=2026-01-01&to=2026-01-31&offset=420';
 const result=await request(path);assert.equal(result.status,200);const report=await result.json();
 assert.equal(report.leads,2);assert.equal(report.closing,1);assert.equal(report.revenue,150000);assert.equal(report.spend,50000);assert.equal(report.roas,3);assert.equal(report.events,1);assert.equal(report.daily.length,31);assert.equal(report.daily[0].leads,1);assert.equal(report.daily[14].closing,1);assert.equal(report.daily.reduce((s,r)=>s+r.leads,0),2);assert.equal(report.sources.reduce((s,r)=>s+r.count,0),2);assert.equal(report.stages.reduce((s,r)=>s+r.count,0),2);
 assert.equal(report.monthly.length,12);assert.equal(report.monthly[0].leads,2);assert.equal(report.monthly[1].leads,2);assert.equal(report.monthly[2].leads,0);assert.deepEqual(report.available_years,[2026,2024]);
 const day=await(await request('/api/summary?from=2026-01-01&to=2026-01-01&offset=420')).json();assert.equal(day.leads,1);assert.equal(day.daily.length,1);assert.equal(day.revenue,0);assert.equal(day.spend,0);assert.equal(day.roas,null);
 const year=await(await request('/api/summary?from=2026-01-01&to=2026-12-31')).json();assert.equal(year.leads,4);assert.equal(year.daily.length,365);assert.equal(year.monthly.reduce((s,r)=>s+r.leads,0),4);assert.equal(year.spend,140000);
 const historic=await(await request('/api/summary?from=2024-05-01&to=2024-05-31')).json();assert.equal(historic.leads,1);assert.equal(historic.history_year,2024);assert.equal(historic.monthly[4].leads,1);
 const empty=await(await request('/api/summary?from=2025-11-01&to=2025-11-30')).json();assert.equal(empty.leads,0);assert.equal(empty.daily.length,30);assert.ok(empty.daily.every(r=>r.leads===0));
 for(const query of ['from=2026-02-30&to=2026-03-01','from=2026-02-02&to=2026-01-01','from=2024-01-01&to=2026-12-31','offset=999'])assert.equal((await request('/api/summary?'+query)).status,400);
 assert.equal((await request(path,{user:null})).status,401);const other=await(await request(path,{user:'b'})).json();assert.equal(other.leads,1);assert.equal(other.revenue,999000);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM leads').get().n,6);sqlite.close();
});

test('native important label closes independently from AI, waits for money and deduplicates Purchase',async()=>{
 const {sqlite,request,cs,pending}=fixture(),token='fixture-label-gateway-token-long',prior=globalThis.fetch,purchases=[];
 globalThis.fetch=async(url,options)=>{assert.ok(String(url).includes('graph.facebook.com'));const p=JSON.parse(options.body);purchases.push(p);return Response.json({events_received:1,fbtrace_id:'label-test'});};
 try{
  await cs('/settings',{method:'PUT',body:{gateway_url:'https://wa.arenka.biz.id',gateway_token:token}});
  await request('/api/meta-capi/settings',{method:'PUT',body:{pixel_id:'123456789',access_token:'fixture-meta-secret',auto_lead:false,auto_purchase:true,consent:true}});
  const send=(body,workspace='a')=>request('/cspoint-bridge/'+workspace+'/label-closing',{user:null,method:'POST',headers:{Authorization:'Bearer '+token},body});
  const base={instance:'default',label_id:'7',label_name:'penting',phone:'628000000001',name:'Fixture',thread:[{id:'g',outgoing:false,text:'Halo AdsKyV1'}]};
  assert.equal((await send(base,'b')).status,401);
  assert.equal((await send({...base,label_name:'Label lokal'})).status,400);
  let r=await send(base);assert.equal(r.status,200);assert.equal((await r.json()).reason,'waiting_verified_total');assert.equal(purchases.length,0);
  const final={...base,thread:[...base.thread,{id:'total',outgoing:true,text:'Jumlah: 20 pcs\nTotal COD: Rp159.000',source:'cs'}]};
  for(let i=0;i<2;i++){r=await send(final);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).complete,true);}
  await Promise.all(pending);
  assert.equal(purchases.length,1);assert.equal(purchases[0].data[0].event_name,'Purchase');assert.equal(purchases[0].data[0].custom_data.value,159000);assert.equal(purchases[0].data[0].custom_data.ad_code,'ADSKYV1');
  assert.ok(!JSON.stringify(purchases).includes(base.phone));
  const lead=sqlite.prepare("SELECT * FROM leads WHERE workspace_id='a'").get();assert.equal(lead.status,'Closing');assert.equal(lead.value,159000);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM events WHERE event_name='Closing'").get().n,1);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM wa_business_closings').get().n,1);
  assert.equal(sqlite.prepare('SELECT status FROM meta_capi_events').get().status,'sent');
 }finally{globalThis.fetch=prior;sqlite.close();}
});
