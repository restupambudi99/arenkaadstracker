import { Hono } from 'hono';

export const validDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const phone=(v:unknown)=>String(v??'').replace(/\D/g,'').replace(/^0/,'62');
const amount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=1e12;
const accepted="e.status='sent' AND e.events_received>0 AND e.response_status BETWEEN 200 AND 299 AND json_extract(e.payload,'$.test_event_code') IS NULL";

export function createReconciliation(){
 const app=new Hono<any>();
 app.get('/',async c=>{
  const from=c.req.query('from'),to=c.req.query('to'),offset=Number(c.req.query('offset')??420),scope=c.req.query('scope')==='all'?'all':'ctwa',basis=c.req.query('basis')==='budget'?'budget':'actual';
  if(!validDay(from)||!validDay(to)||from>to||(Date.parse(to)-Date.parse(from))/864e5>366||![420,480,540].includes(offset))return c.json({error:'Pilih rentang tanggal maksimal 367 hari dan zona WIB/WITA/WIT.'},400);
  const wid=c.get('workspaceId'),shift=`+${offset} minutes`;
  const leads=await c.env.DB.prepare(`SELECT l.id,date(l.first_seen,?) day,l.ctwa_ad_code ad_code,l.address,
   EXISTS(SELECT 1 FROM ctwa_orders o WHERE o.workspace_id=l.workspace_id AND o.lead_id=l.id AND (o.confirmed_at IS NOT NULL OR o.status='received') AND o.status!='cancelled') closing,
   EXISTS(SELECT 1 FROM meta_capi_events e WHERE e.workspace_id=l.workspace_id AND e.lead_id=l.id AND e.event_name='ViewContent' AND ${accepted}) view_sent,
   EXISTS(SELECT 1 FROM meta_capi_events e WHERE e.workspace_id=l.workspace_id AND e.lead_id=l.id AND e.event_name='Purchase' AND ${accepted}) purchase_sent
   FROM leads l WHERE l.workspace_id=? AND date(l.first_seen,?) BETWEEN ? AND ? ${scope==='ctwa'?"AND (l.ctwa_ad_code IS NOT NULL OR l.ctwa_clid IS NOT NULL OR l.source LIKE '%WhatsApp%')":''}`).bind(shift,wid,shift,from,to).all();
  const orders=await c.env.DB.prepare(`SELECT o.id,o.lead_id,o.value,o.status,o.received_at,r.net_value,r.status receipt_status FROM ctwa_orders o LEFT JOIN report_receipts r ON r.workspace_id=o.workspace_id AND r.order_id=o.id WHERE o.workspace_id=? AND (o.confirmed_at IS NOT NULL OR o.status='received')`).bind(wid).all();
  const costs=await c.env.DB.prepare("SELECT spend_date day,SUM(spend) spend FROM ad_costs WHERE workspace_id=? AND lower(platform) IN ('meta','facebook','instagram') AND spend_date BETWEEN ? AND ? GROUP BY spend_date").bind(wid,from,to).all();
  const meta=await c.env.DB.prepare('SELECT day,spend,budget,meta_leads FROM report_meta_daily WHERE workspace_id=? AND day BETWEEN ? AND ?').bind(wid,from,to).all();
  const days:any[]=[],byDay=new Map<string,any>(),byLead=new Map<string,any>();
  for(let d=Date.parse(from);d<=Date.parse(to);d+=864e5){const day=new Date(d).toISOString().slice(0,10),row={day,leads:0,view_only:0,address_pending:0,closing:0,view_sent:0,purchase_sent:0,orders:0,revenue:0,received_orders:0,received_revenue:0,spend:null,budget:null,meta_leads:null,cost_source:'missing'};days.push(row);byDay.set(day,row)}
  for(const lead of leads.results){const row=byDay.get(lead.day);if(!row)continue;row.leads++;row.closing+=Number(lead.closing);row.view_only+=!lead.closing&&!String(lead.address??'').trim()?1:0;row.address_pending+=!lead.closing&&!!String(lead.address??'').trim()?1:0;row.view_sent+=Number(lead.view_sent);row.purchase_sent+=Number(lead.purchase_sent);byLead.set(lead.id,row)}
  for(const order of orders.results){const row=byLead.get(order.lead_id);if(!row||order.status==='cancelled')continue;row.orders++;if(!['returned','cancelled'].includes(order.receipt_status))row.revenue+=order.value;const received=order.receipt_status?order.receipt_status==='received':order.status==='received';if(received){row.received_orders++;row.received_revenue+=order.net_value??order.value}}
  for(const cost of costs.results){const row=byDay.get(cost.day);if(row){row.spend=cost.spend;row.cost_source='campaign_report'}}
  for(const item of meta.results){const row=byDay.get(item.day);if(row){if(item.spend!==null){row.spend=item.spend;row.cost_source='meta_daily'}row.budget=item.budget;row.meta_leads=item.meta_leads}}
  const today=new Date(Date.now()+offset*60_000).toISOString().slice(0,10);
  const totals:any={required_days:days.filter(r=>r.day<=today).length,leads:0,view_only:0,address_pending:0,closing:0,view_sent:0,purchase_sent:0,orders:0,revenue:0,received_orders:0,received_revenue:0,cost:0,covered_days:0,meta_leads:0,meta_days:0};
  for(const row of days){row.cost=basis==='budget'?row.budget:row.spend;row.roas=row.cost>0?row.revenue/row.cost:null;row.real_roas=row.cost>0?row.received_revenue/row.cost:null;for(const key of ['leads','view_only','address_pending','closing','view_sent','purchase_sent','orders','revenue','received_orders','received_revenue'])totals[key]+=row[key];if(row.cost!==null&&row.day<=today){totals.cost+=row.cost;totals.covered_days++}if(row.meta_leads!==null){totals.meta_leads+=row.meta_leads;totals.meta_days++}}
  totals.roas=totals.covered_days===totals.required_days&&totals.cost>0?totals.revenue/totals.cost:null;totals.real_roas=totals.covered_days===totals.required_days&&totals.cost>0?totals.received_revenue/totals.cost:null;
  return c.json({from,to,offset,scope,basis,days,totals,generated_at:new Date().toISOString()});
 });
 app.post('/meta-daily',async c=>{
  const b=await c.req.json().catch(()=>({})),rows=b.rows;
  if(!Array.isArray(rows)||!rows.length||rows.length>367)return c.json({error:'Isi 1–367 baris biaya harian.'},400);
  const seen=new Set();for(const r of rows){if(!r||typeof r!=='object'||!validDay(r.day)||seen.has(r.day)||!['spend','budget','meta_leads'].some(k=>r[k]!=null)||['spend','budget','meta_leads'].some(k=>r[k]!=null&&!amount(r[k])))return c.json({error:'Tanggal harus unik dan nilai angka non-negatif. Kolom kosong berarti belum tersedia.'},400);seen.add(r.day)}
  await c.env.DB.batch(rows.map(r=>c.env.DB.prepare('INSERT INTO report_meta_daily(workspace_id,day,spend,budget,meta_leads) VALUES(?,?,?,?,?) ON CONFLICT(workspace_id,day) DO UPDATE SET spend=excluded.spend,budget=excluded.budget,meta_leads=excluded.meta_leads,updated_at=CURRENT_TIMESTAMP').bind(c.get('workspaceId'),r.day,r.spend??null,r.budget??null,r.meta_leads??null)));
  return c.json({saved:rows.length});
 });
 app.post('/receipts',async c=>{
  const b=await c.req.json().catch(()=>({})),wid=c.get('workspaceId');
  if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>500)return c.json({error:'Maksimal 500 baris pengiriman per impor.'},400);
  const orders=await c.env.DB.prepare('SELECT o.id,o.tracking_number,o.status,o.created_at,l.phone FROM ctwa_orders o JOIN leads l ON l.id=o.lead_id AND l.workspace_id=o.workspace_id WHERE o.workspace_id=?').bind(wid).all();
  const resolved:any[]=[],errors:any[]=[],seen=new Set();
  for(const [index,r] of b.rows.entries()){
   if(!r||typeof r!=='object'||!validDay(r.day)||!amount(r.net_value)||!['received','returned','cancelled','shipped'].includes(r.status)){errors.push({row:index+2,error:'Periksa tanggal, nominal, atau status.'});continue}
   const matches=orders.results.filter((o:any)=>r.order_id?o.id===r.order_id:r.tracking_number?o.tracking_number===r.tracking_number:phone(r.phone).length>=10&&phone(o.phone)===phone(r.phone));
   if(matches.length!==1||seen.has(matches[0]?.id)){errors.push({row:index+2,error:matches.length>1?'Lebih dari satu pesanan cocok; gunakan ID pesanan.':'Pesanan tidak cocok atau berulang.'});continue}
   const order=matches[0];if(r.status==='received'&&order.status==='cancelled'){errors.push({row:index+2,error:'Pesanan sudah dibatalkan; periksa secara manual.'});continue}
   seen.add(order.id);resolved.push({...r,order_id:order.id});
  }
  if(errors.length)return c.json({error:'Impor belum disimpan. Perbaiki baris berikut.',errors},400);
  if(b.preview)return c.json({matched:resolved.length});
  const statements=[];for(const r of resolved){statements.push(c.env.DB.prepare('INSERT INTO report_receipts(workspace_id,order_id,received_day,net_value,status,source_name) VALUES(?,?,?,?,?,?) ON CONFLICT(workspace_id,order_id) DO UPDATE SET received_day=excluded.received_day,net_value=excluded.net_value,status=excluded.status,source_name=excluded.source_name,updated_at=CURRENT_TIMESTAMP').bind(wid,r.order_id,r.day,r.net_value,r.status,String(b.source_name??'Impor report').slice(0,160)));if(r.status==='received')statements.push(c.env.DB.prepare("UPDATE ctwa_orders SET status='received',received_at=COALESCE(received_at,?),updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=? AND status!='cancelled'").bind(r.day+'T12:00:00Z',wid,r.order_id))}
  await c.env.DB.batch(statements);return c.json({saved:resolved.length});
 });
 return app;
}
