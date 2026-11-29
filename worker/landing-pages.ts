import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { parseLanding, parseLandingEvent, landingMarkup, landingExtras, escapeLanding, type LandingDraft } from '../shared/landing-page.ts';
import { sha256 } from './meta-capi.ts';

type Bindings = {DB:D1Database; TRACKER_RATE:RateLimit; SESSION_SECRET?:string};
type Vars = {workspaceId:string};
type Page = LandingDraft & {id:string;workspace_id:string};
type Dependencies = {
  deliverMeta:(c:any,wid:string,eventId:string,pixelId:string,cipher:string,payload:unknown)=>Promise<void>;
  emit:(c:any,wid:string,event:string,data:Record<string,unknown>)=>void;
  prepareSheet:(input:{db:D1Database;workspaceId:string;eventId:string;payload:Record<string,unknown>;secret?:string})=>Promise<D1PreparedStatement|null>;
  deliverSheet:(c:any,eventId:string)=>Promise<unknown>;
};
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const boolFields=['form_enabled','pixel_enabled','capi_enabled','published'] as const;
const normalize=(p:any)=>({...p,...Object.fromEntries(boolFields.map(k=>[k,!!p[k]]))}) as Page;
const jsonScript=(v:unknown)=>JSON.stringify(v).replace(/</g,'\\u003c');
const columns='id,slug,title,description,body,cta_label,cta_phone,content_mode,html_content,form_enabled,pixel_enabled,capi_enabled,published,updated_at';

export function createLandingPages(deps:Dependencies) {
  const api=new Hono<{Bindings:Bindings;Variables:Vars}>();
  const publicPages=new Hono<{Bindings:Bindings}>();
  api.use('*',bodyLimit({maxSize:1500000,onError:c=>c.json({error:'HTML terlalu besar. Maksimal 200.000 karakter.'},413)}));
  api.use('*',async(c,next)=>{c.header('Cache-Control','no-store');await next();});
  api.onError((error,c)=>{console.error('Landing editor',error.name);return c.json({error:'Landing page gagal diproses. Coba lagi.'},500);});
  api.get('/',async c=>{
    const rows=await c.env.DB.prepare(`SELECT ${columns} FROM tracking_landing_pages WHERE workspace_id=? ORDER BY updated_at DESC LIMIT 100`).bind(c.get('workspaceId')).all();
    return c.json({pages:rows.results.map(normalize)});
  });
  const save=async(c:any,editing:boolean)=>{
    let p:LandingDraft;
    try {p=parseLanding(await c.req.json());}catch(error){return c.json({error:error instanceof Error?error.message:'Data tidak valid.'},400);}
    const wid=c.get('workspaceId'),pageId=editing?c.req.param('id'):crypto.randomUUID();
    const values=[p.slug,p.title,p.description,p.body,p.cta_label,p.cta_phone,p.content_mode,p.html_content,p.form_enabled?1:0,p.pixel_enabled?1:0,p.capi_enabled?1:0,p.published?1:0];
    if(p.pixel_enabled||p.capi_enabled){
      const meta=await c.env.DB.prepare('SELECT pixel_id,access_token_cipher,consent_at FROM meta_capi_settings WHERE workspace_id=?').bind(wid).first();
      if(!meta?.pixel_id||!meta?.consent_at||p.capi_enabled&&!meta?.access_token_cipher)return c.json({error:'Simpan Pixel ID, persetujuan penggunaan Meta, dan token CAPI jika digunakan, pada tab Tracking.'},400);
    }
    try {
      const result=editing
        ?await c.env.DB.prepare('UPDATE tracking_landing_pages SET slug=?,title=?,description=?,body=?,cta_label=?,cta_phone=?,content_mode=?,html_content=?,form_enabled=?,pixel_enabled=?,capi_enabled=?,published=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND workspace_id=?').bind(...values,pageId,wid).run()
        :await c.env.DB.prepare('INSERT INTO tracking_landing_pages(slug,title,description,body,cta_label,cta_phone,content_mode,html_content,form_enabled,pixel_enabled,capi_enabled,published,id,workspace_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(...values,pageId,wid).run();
      if(!result.meta.changes)return c.json({error:'Halaman tidak ditemukan.'},404);
      return c.json({id:pageId,slug:p.slug},editing?200:201);
    }catch(error){if(error instanceof Error&&error.message.includes('UNIQUE constraint'))return c.json({error:'Slug sudah digunakan. Pilih slug lain.'},409);throw error;}
  };
  api.post('/',c=>save(c,false));
  api.put('/:id',c=>save(c,true));
  api.delete('/:id',async c=>{
    const result=await c.env.DB.prepare('DELETE FROM tracking_landing_pages WHERE id=? AND workspace_id=?').bind(c.req.param('id'),c.get('workspaceId')).run();
    return result.meta.changes?c.json({ok:true}):c.json({error:'Halaman tidak ditemukan.'},404);
  });
  const published=async(c:any)=>{
    const p=await c.env.DB.prepare('SELECT * FROM tracking_landing_pages WHERE slug=? AND published=1').bind(c.req.param('slug')).first();
    return p?normalize(p):null;
  };
  publicPages.get('/:slug/document',async c=>{
    const page=await published(c);if(!page)return c.text('Halaman tidak ditemukan.',404);
    const nonce=crypto.randomUUID().replaceAll('-',''),script=`
      const post=(kind,data={})=>parent.postMessage({arenka:true,kind,...data},'*');
      if(document.querySelector('form[data-arenka-form]'))document.querySelectorAll('a[href]').forEach(a=>{try{if(['wa.me','api.whatsapp.com'].includes(new URL(a.href).hostname))a.remove();}catch{}});
      document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;try{const u=new URL(a.href);if(['wa.me','api.whatsapp.com'].includes(u.hostname)){e.preventDefault();post('click',{url:u.href});}}catch{}});
      document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;if(!f.matches('[data-arenka-form]'))return;if(!f.reportValidity())return;const d=new FormData(f),button=f.querySelector('[type=submit]');if(f.dataset.pending)return;if(button)button.disabled=true;let status=f.querySelector('[data-arenka-status]');if(!status){status=document.createElement('p');status.setAttribute('data-arenka-status','');status.setAttribute('role','status');f.append(status);}status.textContent='Mengirim…';f.dataset.pending='true';f.dataset.eventId||='lp-'+crypto.randomUUID();post('lead',{event_id:f.dataset.eventId,fields:{name:d.get('name'),phone:d.get('phone'),address:d.get('address'),email:d.get('email'),contact_consent:d.get('contact_consent')==='on'}});});
      window.addEventListener('message',e=>{if(e.source!==parent||!e.data?.arenkaResult)return;for(const f of document.querySelectorAll('form[data-pending]')){if(f.dataset.eventId!==e.data.event_id)continue;delete f.dataset.pending;const b=f.querySelector('[type=submit]');if(b)b.disabled=false;const s=f.querySelector('[data-arenka-status]');if(s)s.textContent=e.data.message;if(e.data.ok){f.reset();delete f.dataset.eventId;}}});
    `;
    const csp=`sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline' https:; img-src https: data:; font-src https: data:; media-src https:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`;
    const response=new Response(landingMarkup(page),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp}});
    let hasForm=false;
    // CSP also protects the direct document URL, not just its dashboard iframe.
    const connectedForm=page.form_enabled||page.content_mode==='html'&&/<form\b[\s\S]*?data-arenka-form(?:\s|=|>)/i.test(page.html_content);
    return new HTMLRewriter()
      .on('script,base,iframe,object,embed,meta[http-equiv]',{element(el){el.remove();}})
      .on('form',{element(el){if(el.hasAttribute('data-arenka-form'))hasForm=true;el.removeAttribute('action');el.removeAttribute('target');}})
      .on('a',{element(el){const href=el.getAttribute('href')??'';let whatsapp=false;try{whatsapp=['wa.me','api.whatsapp.com'].includes(new URL(href,'https://landing.invalid').hostname);}catch{}if(connectedForm&&whatsapp){el.remove();return;}if(href.startsWith('#'))el.removeAttribute('target');else el.setAttribute('target','_blank');el.setAttribute('rel','noopener noreferrer');}})
      .onDocument({end(end){end.append(landingExtras({...page,form_enabled:page.form_enabled&&!hasForm})+`<script nonce="${nonce}">${script}</script>`,{html:true});}})
      .transform(response);
  });
  publicPages.get('/:slug',async c=>{
    const p=await published(c);if(!p)return c.text('Halaman tidak ditemukan.',404);
    const meta=await c.env.DB.prepare('SELECT pixel_id,consent_at FROM meta_capi_settings WHERE workspace_id=?').bind(p.workspace_id).first<any>();
    const config={slug:p.slug,whatsapp:p.cta_phone,pixel:p.pixel_enabled&&meta?.consent_at?meta.pixel_id:'',marketing:!!((p.pixel_enabled||p.capi_enabled)&&meta?.consent_at)};
    const nonce=crypto.randomUUID().replaceAll('-','');
    const html=`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeLanding(p.title)}</title><meta name="description" content="${escapeLanding(p.description)}"><style>body{margin:0;font:14px/1.5 system-ui;color:#202b2c}iframe{border:0;width:100%;height:100dvh;display:block}#consent{position:fixed;bottom:12px;left:12px;right:12px;z-index:2;background:white;border:1px solid #697572;border-radius:10px;padding:16px;box-shadow:0 4px 24px #0002;display:flex;align-items:center;gap:12px;flex-wrap:wrap}#consent p{flex:1;min-width:220px;margin:0}button{min-height:44px;padding:10px 18px;border:1px solid #225c57;border-radius:6px;background:white;color:#225c57;cursor:pointer}button:last-child{background:#225c57;color:white}#status{position:fixed;top:8px;right:8px;background:white;padding:8px;border-radius:6px}#status:empty{display:none}</style></head><body><iframe id="page" title="${escapeLanding(p.title)}" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox" src="/lp/${encodeURIComponent(p.slug)}/document"></iframe><p id="status" role="status"></p>${config.marketing?'<aside id="consent"><p>Izinkan pengukuran iklan melalui Meta Pixel dan Conversions API? Anda tetap dapat menghubungi kami tanpa menyetujuinya.</p><button id="decline">Tanpa Meta</button><button id="accept">Izinkan Meta</button></aside>':''}<script nonce="${nonce}">
      const config=${jsonScript(config)},frame=document.getElementById('page');let marketing=false,visited=false;
      function pixel(name,id){if(!marketing||!config.pixel)return;if(!window.fbq){const f=window.fbq=function(){f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments)};f.queue=[];f.loaded=true;f.version='2.0';const s=document.createElement('script');s.src='https://connect.facebook.net/en_US/fbevents.js';s.nonce=${jsonScript(nonce)};document.head.append(s);fbq('init',config.pixel);}fbq('track',name,{}, {eventID:id});}
      async function send(kind,fields,event_id='lp-'+crypto.randomUUID()){try{const r=await fetch('/lp/'+config.slug+'/events',{method:'POST',keepalive:true,signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,event_id,fields,marketing,query:location.search})});const result=await r.json();if(!r.ok)throw Error(result.error||'Gagal mengirim.');pixel(kind==='lead'?'Lead':kind==='click'?'Contact':'PageView',event_id);if(kind==='lead'){let redirect='';if(config.whatsapp){const target=new URL('https://wa.me/'+config.whatsapp),greeting='Halo, saya '+String(fields.name??'')+'. Saya ingin memesan.\nNomor WhatsApp: '+String(fields.phone??'')+'\nAlamat lengkap: '+String(fields.address??'');target.searchParams.set('text',greeting);redirect=target.href;}frame.contentWindow.postMessage({arenkaResult:true,event_id,ok:true,message:'Data pesanan berhasil disimpan. Membuka WhatsApp…',redirect},'*');if(redirect)setTimeout(()=>location.assign(redirect),250);}}catch(e){if(kind==='lead')frame.contentWindow.postMessage({arenkaResult:true,event_id,ok:false,message:e.message||'Gagal mengirim. Coba lagi.'},'*');else document.getElementById('status').textContent='Tracking belum terkirim. Halaman tetap dapat digunakan.';}}
      const visit=()=>{if(!visited){visited=true;void send('visit');}};
      if(!config.marketing)visit();
      for(const id of ['accept','decline'])document.getElementById(id)?.addEventListener('click',()=>{marketing=id==='accept';document.getElementById('consent').remove();visit();});
      window.addEventListener('message',e=>{if(e.source!==frame.contentWindow||e.data?.arenka!==true)return;const d=e.data;if(d.kind==='lead'){visit();void send('lead',d.fields,d.event_id);}if(d.kind==='click'){try{const url=new URL(d.url);if(url.protocol!=='https:'||!['wa.me','api.whatsapp.com'].includes(url.hostname))return;visit();void Promise.race([send('click'),new Promise(r=>setTimeout(r,1500))]).finally(()=>{location.href=url.href;});}catch{}}});
    </script></body></html>`;
    return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}' https://connect.facebook.net; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self' https://www.facebook.com https://connect.facebook.net; img-src https://www.facebook.com; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});
  });
  publicPages.use('/:slug/events',bodyLimit({maxSize:16000,onError:c=>c.json({error:'Data terlalu besar.'},413)}));
  publicPages.post('/:slug/events',async c=>{
    if(c.req.header('Origin')!==new URL(c.req.url).origin)return c.json({error:'Origin tidak diizinkan.'},403);
    if(!(await c.env.TRACKER_RATE.limit({key:`lp:${c.req.header('CF-Connecting-IP')??'unknown'}`})).success)return c.json({error:'Terlalu banyak permintaan. Coba lagi sebentar.'},429);
    const page=await published(c);if(!page)return c.json({error:'Halaman tidak ditemukan.'},404);
    let input:Record<string,unknown>,event:ReturnType<typeof parseLandingEvent>;
    try {input=await c.req.json();event=parseLandingEvent(input);}catch(error){return c.json({error:error instanceof Error?error.message:'Data tidak valid.'},400);}
    const wid=page.workspace_id,eventName=event.kind==='lead'?'Isi Form':event.kind==='click'?'Click CTA':'Visit LP';
    const duplicate=await c.env.DB.prepare('SELECT event_id FROM landing_page_submissions WHERE workspace_id=? AND event_id=?').bind(wid,event.eventId).first();
    if(duplicate)return c.json({ok:true,duplicate:true});
    const query=new URLSearchParams(String(input.query??'').slice(0,2000)),utm=(k:string)=>query.get('utm_'+k)?.slice(0,160)||null,source=utm('source')||'Landing page';
    const pageUrl=new URL('/lp/'+page.slug,c.req.url).href,leadId=event.kind==='lead'?crypto.randomUUID():null;
    let delivery:{pixel:string;cipher:string;payload:unknown}|null=null;
    if(leadId&&page.capi_enabled&&event.marketing){
      const settings=await c.env.DB.prepare('SELECT pixel_id,access_token_cipher,consent_at,test_event_code FROM meta_capi_settings WHERE workspace_id=?').bind(wid).first<any>();
      if(settings?.pixel_id&&settings.access_token_cipher&&settings.consent_at&&c.env.SESSION_SECRET){
        const user_data:Record<string,unknown>={ph:[await sha256(event.phone)],client_user_agent:c.req.header('User-Agent')??''};
        if(event.email)user_data.em=[await sha256(event.email)];
        const ip=c.req.header('CF-Connecting-IP');if(ip)user_data.client_ip_address=ip;
        const payload={data:[{event_name:'Lead',event_time:Math.floor(Date.now()/1000),event_id:event.eventId,action_source:'website',event_source_url:pageUrl,user_data}],...(settings.test_event_code?{test_event_code:settings.test_event_code}:{})};
        delivery={pixel:settings.pixel_id,cipher:settings.access_token_cipher,payload};
      }
    }
    const batch=[c.env.DB.prepare('INSERT INTO landing_page_submissions(workspace_id,page_id,event_id,event_name) VALUES(?,?,?,?)').bind(wid,page.id,event.eventId,eventName)];
    if(leadId)batch.push(c.env.DB.prepare("INSERT INTO leads(id,workspace_id,name,phone,email,address,status,source,campaign,landing_page,visitor_id,follow_up_note) VALUES(?,?,?,?,?,?,'Prospek',?,?,?,?,?)").bind(leadId,wid,event.name,event.phone,event.email||null,event.address,source,utm('campaign'),pageUrl,event.eventId,'Alamat pesanan: '+event.address));
    let sheetQueued=false;
    if(leadId){
      const sheetStatement=await deps.prepareSheet({db:c.env.DB,workspaceId:wid,eventId:event.eventId,secret:c.env.SESSION_SECRET,payload:{event_id:event.eventId,created_at:new Date().toISOString(),lead_id:leadId,landing_page:page.title,slug:page.slug,name:event.name,phone:event.phone,address:event.address,source,campaign:utm('campaign'),medium:utm('medium'),content:utm('content'),term:utm('term')}});
      if(sheetStatement){batch.push(sheetStatement);sheetQueued=true;}
    }
    batch.push(c.env.DB.prepare('INSERT INTO events(id,workspace_id,lead_id,event_name,page_url,source,medium,campaign,content,term,payload) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),wid,leadId,eventName,pageUrl,source,utm('medium'),utm('campaign'),utm('content'),utm('term'),JSON.stringify({landing_page_id:page.id,event_id:event.eventId,marketing_consent:event.marketing})));
    if(delivery)batch.push(c.env.DB.prepare("INSERT INTO meta_capi_events(id,workspace_id,lead_id,event_name,event_id,payload) VALUES(?,?,?,'Lead',?,?)").bind(crypto.randomUUID(),wid,leadId,event.eventId,JSON.stringify(delivery.payload)));
    try{await c.env.DB.batch(batch);}catch(error){const exists=await c.env.DB.prepare('SELECT event_id FROM landing_page_submissions WHERE workspace_id=? AND event_id=?').bind(wid,event.eventId).first();if(exists)return c.json({ok:true,duplicate:true});throw error;}
    if(leadId){
      deps.emit(c,wid,'lead.created',{id:leadId,name:event.name,phone:event.phone,status:'Prospek',source});
      if(delivery)c.executionCtx.waitUntil(deps.deliverMeta(c,wid,event.eventId,delivery.pixel,delivery.cipher,delivery.payload));
      if(sheetQueued)c.executionCtx.waitUntil(deps.deliverSheet(c,event.eventId));
    }
    return c.json({ok:true,event_id:event.eventId});
  });
  return {api,publicPages};
}
