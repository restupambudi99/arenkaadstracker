import test from 'node:test';
import assert from 'node:assert/strict';
import { blankLanding, parseLanding, parseLandingEvent, landingMarkup, landingExtras } from '../shared/landing-page.ts';
import { createCsPoint } from '../worker/cspoint/index.ts';
import { createLandingPages } from '../worker/landing-pages.ts';

test('HTML pages preserve content, allow no WhatsApp, and reject invalid sizes or slug',()=>{
  const draft={...blankLanding,title:'Penawaran',slug:'penawaran',content_mode:'html',html_content:'<h1>Produk</h1>'};
  assert.equal(parseLanding(draft).html_content,draft.html_content);
  assert.equal(parseLanding(draft).cta_phone,'');
  assert.throws(()=>parseLanding({...draft,slug:'../api/me'}));
  assert.throws(()=>parseLanding({...draft,html_content:'x'.repeat(200001)}));
  assert.throws(()=>parseLanding({...draft,cta_phone:'123'}));
  assert.throws(()=>parseLanding({...draft,form_enabled:true}));
  assert.equal(parseLanding({...draft,form_enabled:true,cta_phone:'628123456789'}).form_enabled,true);
  assert.match(landingMarkup({...blankLanding,title:'<script>x</script>'}),/&lt;script&gt;/);
  assert.equal(landingExtras(blankLanding),'');
  assert.equal(landingExtras({...blankLanding,cta_phone:'628123456789'}),'');
  assert.doesNotMatch(landingExtras({...blankLanding,form_enabled:true,cta_phone:'628123456789'}),/Hubungi via WhatsApp|data-arenka-wa/);
});
test('order submissions validate contact consent and address, never trust arbitrary event kinds',()=>{
  const input={kind:'lead',event_id:'lp-'+crypto.randomUUID(),fields:{name:'QA',phone:'+62 812 0000 0000',address:'Alamat fixture',contact_consent:true}};
  assert.equal(parseLandingEvent(input).phone,'6281200000000');
  assert.throws(()=>parseLandingEvent({...input,fields:{...input.fields,contact_consent:false}}));
  assert.throws(()=>parseLandingEvent({...input,fields:{...input.fields,address:''}}));
  assert.throws(()=>parseLandingEvent({...input,kind:'Purchase'}));
  assert.throws(()=>parseLandingEvent({...input,event_id:'<script>'}));
});
test('AI uses workspace provider server-side, returns proposal, and rejects truncated output',async()=>{
  const original=globalThis.fetch,queries=[];
  const app=createCsPoint({encrypt:async v=>v,decrypt:async()=> 'fixture-key'}).api;
  const {Hono}=await import('hono');
  const wrapper=new Hono();wrapper.use('*',async(c,next)=>{c.set('workspaceId','workspace-fixture');await next();});wrapper.route('/',app);
  const env={SESSION_SECRET:'fixture-secret',AUTH_RATE:{limit:async()=>({success:true})},DB:{prepare(sql){return {bind(wid){queries.push(wid);return {first:async()=>({router_url:'https://fixture.invalid/v1',model:'test-model',api_key_cipher:'encrypted'})};}};}}};
  let truncated=false;
  globalThis.fetch=async(url,options)=>{assert.equal(url,'https://fixture.invalid/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer fixture-key');const body=JSON.parse(options.body);assert.equal(body.model,'test-model');assert.ok(body.messages[1].content.includes('Ubah tombol'));return Response.json({choices:[{message:{content:'<h1>Hasil</h1>'},finish_reason:truncated?'length':'stop'}]});};
  try{
    const req=()=>wrapper.request('http://test/ai/landing-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({html:'<h1>Asli</h1>',instruction:'Ubah tombol'})},env);
    const ok=await req();assert.equal(ok.status,200);const body=await ok.json();assert.equal(body.html,'<h1>Hasil</h1>');assert.ok(!JSON.stringify(body).includes('fixture-key'));assert.deepEqual(queries,['workspace-fixture']);
    truncated=true;assert.equal((await req()).status,502);
  }finally{globalThis.fetch=original;}
});
test('9Router combo list is exposed without credentials and selected combo is sent unchanged',async()=>{
  const original=globalThis.fetch,queries=[];
  const app=createCsPoint({encrypt:async v=>v,decrypt:async()=> 'fixture-key'}).api;
  const {Hono}=await import('hono');
  const wrapper=new Hono();wrapper.use('*',async(c,next)=>{c.set('workspaceId','workspace-fallback');await next();});wrapper.route('/',app);
  const env={SESSION_SECRET:'fixture-secret',AUTH_RATE:{limit:async()=>({success:true})},DB:{prepare(sql){return {bind(...args){queries.push({sql,args});return {first:async()=>({router_url:'https://fixture.invalid/v1',model:'Fallback',api_key_cipher:'encrypted',gateway_url:'',gateway_token_cipher:''}),run:async()=>({meta:{changes:1}})};}};}}};
  let requestBody;
  globalThis.fetch=async(url,options)=>{if(url.endsWith('/models'))return Response.json({data:[{id:'Fallback'},{id:'Hermesollama'}]});requestBody=JSON.parse(options.body);return Response.json({choices:[{message:{content:'<h1>Edited</h1>'},finish_reason:'stop'}]});};
  try{
    const models=await wrapper.request('http://test/ai/models',{},env);assert.equal(models.status,200);assert.deepEqual(await models.json(),{models:['Fallback','Hermesollama']});
    const saved=await wrapper.request('http://test/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'Fallback'})},env);assert.equal(saved.status,200);
    const edit=await wrapper.request('http://test/ai/landing-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({html:'<h1>Original</h1>',instruction:'Change headline'})},env);assert.equal(edit.status,200);assert.equal(requestBody.model,'Fallback');assert.equal(requestBody.messages[0].content.includes('optional email'),false);assert.ok(queries.every(({args})=>args.includes('workspace-fallback')));
  }finally{globalThis.fetch=original;}
});
test('website CAPI shares Pixel event ID, honors consent, and excludes postal address',async()=>{
  for(const marketing of [false,true]){
    const queued=[],delivered=[],waits=[],eventId='lp-'+crypto.randomUUID();
    const page={...blankLanding,id:'page-1',workspace_id:'workspace-1',slug:'fixture',published:1,capi_enabled:1};
    const DB={prepare(sql){return {bind(...args){return {sql,args,first:async()=>sql.includes('FROM tracking_landing_pages')?page:sql.includes('FROM meta_capi_settings')?{pixel_id:'123456',access_token_cipher:'encrypted',consent_at:'2026-11-29'}:null};}};},batch:async items=>{queued.push(...items);return [];}};
    const app=createLandingPages({emit:()=>{},deliverMeta:async(...args)=>{delivered.push(args);}}).publicPages;
    const response=await app.request('https://test/fixture/events',{method:'POST',headers:{Origin:'https://test','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({kind:'lead',event_id:eventId,marketing,fields:{name:'Fixture',phone:'6281200000000',address:'Never send address',contact_consent:true}})},{DB,SESSION_SECRET:'fixture',TRACKER_RATE:{limit:async()=>({success:true})}},{waitUntil:p=>waits.push(p),passThroughOnException(){}});
    await Promise.all(waits);assert.equal(response.status,200);
    assert.ok(queued.every(q=>q.args.includes('workspace-1')));
    assert.equal(delivered.length,marketing?1:0);
    if(marketing){const payload=delivered[0][5];assert.equal(payload.data[0].event_id,eventId);assert.equal(payload.data[0].action_source,'website');assert.equal(payload.data[0].event_name,'Lead');assert.ok(!JSON.stringify(payload).includes('Never send address'));assert.ok(!JSON.stringify(payload).includes('6281200000000'));assert.equal(queued.filter(q=>q.sql.includes('INSERT INTO meta_capi_events')).length,1);}
  }
});
