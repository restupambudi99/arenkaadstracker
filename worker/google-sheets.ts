import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

type Bindings={DB:D1Database;SESSION_SECRET?:string};
type Vars={workspaceId:string};
type Cipher={encrypt:(value:string,secret:string)=>Promise<string>;decrypt:(value:string,secret:string)=>Promise<string>};
type C=any;
type SheetConfig={spreadsheet_id:string;script_url:string;token_cipher:string};
const safeConfig=(row:SheetConfig|null)=>row?{spreadsheet_id:row.spreadsheet_id,script_url:row.script_url,connected:true}:null;
const validSheetId=(value:unknown)=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,120}$/.test(value);
function validScriptUrl(value:unknown) {
  if(typeof value!=='string'||value.length>500)return false;
  try{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='script.google.com'&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(url.pathname)}catch{return false;}
}
async function responseJson(response:Response) {
  if(response.status>=300&&response.status<400){
    const location=response.headers.get('Location');await response.body?.cancel();
    if(!location)throw new Error('sheet_redirect_missing');
    const target=new URL(location);
    if(target.protocol!=='https:'||target.hostname!=='script.googleusercontent.com'||!target.pathname.startsWith('/macros/echo'))throw new Error('sheet_redirect_rejected');
    response=await fetch(target,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000)});
  }
  if(!response.ok)throw new Error(`sheet_http_${response.status}`);
  const raw=await response.text();if(raw.length>4000)throw new Error('sheet_response_too_large');
  const result=JSON.parse(raw);if(result?.ok!==true)throw new Error(result?.error==='unauthorized'?'sheet_secret_rejected':'sheet_request_rejected');
  return result;
}

export function createGoogleSheets(cipher:Cipher) {
  const api=new Hono<{Bindings:Bindings;Variables:Vars}>();
  api.use('*',bodyLimit({maxSize:12000,onError:c=>c.json({error:'Permintaan terlalu besar.'},413)}));
  api.use('*',async(c,next)=>{c.header('Cache-Control','no-store');await next();});
  api.onError((error,c)=>{console.error('Google Sheets integration',error.name);return c.json({error:'Integrasi Google Sheets gagal diproses.'},500);});
  const getConfig=(c:C)=>c.env.DB.prepare('SELECT spreadsheet_id,script_url,token_cipher FROM landing_sheet_settings WHERE workspace_id=?').bind(c.get('workspaceId')).first() as Promise<SheetConfig|null>;
  const invoke=async(config:SheetConfig,secret:string,request:Record<string,unknown>)=>{
    const response=await fetch(config.script_url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify({...request,secret,spreadsheet_id:config.spreadsheet_id})});
    return responseJson(response);
  };
  api.get('/settings',async c=>{
    const row=await getConfig(c);return c.json({spreadsheet_id:row?.spreadsheet_id??'',script_url:row?.script_url??'',connected:!!row,has_secret:!!row?.token_cipher});
  });
  api.put('/settings',async c=>{
    const input=await c.req.json().catch(()=>null) as Record<string,unknown>|null;
    if(!input||!validSheetId(input.spreadsheet_id)||!validScriptUrl(input.script_url))return c.json({error:'Masukkan ID spreadsheet valid dan URL Web App Apps Script resmi.'},400);
    const old=await getConfig(c),rawSecret=typeof input.secret==='string'?input.secret.trim():'';
    if(!old&&!rawSecret||rawSecret&&rawSecret.length<32||rawSecret.length>4096)return c.json({error:'Secret bersama wajib minimal 32 karakter.'},400);
    if(!c.env.SESSION_SECRET)return c.json({error:'SESSION_SECRET belum dikonfigurasi.'},503);
    const tokenCipher=rawSecret?await cipher.encrypt(rawSecret,c.env.SESSION_SECRET):old!.token_cipher;
    await c.env.DB.prepare('INSERT INTO landing_sheet_settings(workspace_id,spreadsheet_id,script_url,token_cipher) VALUES(?,?,?,?) ON CONFLICT(workspace_id) DO UPDATE SET spreadsheet_id=excluded.spreadsheet_id,script_url=excluded.script_url,token_cipher=excluded.token_cipher,updated_at=CURRENT_TIMESTAMP').bind(c.get('workspaceId'),input.spreadsheet_id,input.script_url,tokenCipher).run();
    const saved=await getConfig(c);return c.json({...safeConfig(saved),has_secret:true});
  });
  api.post('/test',async c=>{
    const config=await getConfig(c);if(!config||!c.env.SESSION_SECRET)return c.json({error:'Simpan URL Apps Script dan secret terlebih dahulu.'},409);
    try{const secret=await cipher.decrypt(config.token_cipher,c.env.SESSION_SECRET);const result=await invoke(config,secret,{action:'verify'});return c.json({ok:true,spreadsheet_name:String(result.spreadsheet_name??'Google Sheet').slice(0,160)});}
    catch(error){console.warn('Google Sheets connection check failed',error instanceof Error?error.message:'unknown');return c.json({error:'Uji koneksi gagal. Periksa URL deployment, ID spreadsheet, dan secret Apps Script.'},502);}
  });
  api.get('/status',async c=>{
    const wid=c.get('workspaceId'),[summary,rows]=await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) total,SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) sent,SUM(CASE WHEN status IN ('pending','failed') THEN 1 ELSE 0 END) waiting,SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) failed FROM landing_sheet_deliveries WHERE workspace_id=?").bind(wid).first() as Promise<Record<string,unknown>|null>,
      c.env.DB.prepare('SELECT event_id,status,attempts,response_status,last_error,created_at,sent_at FROM landing_sheet_deliveries WHERE workspace_id=? ORDER BY created_at DESC LIMIT 20').bind(wid).all() as Promise<{results:Array<Record<string,unknown>>}>
    ]);return c.json({total:Number(summary?.total??0),sent:Number(summary?.sent??0),waiting:Number(summary?.waiting??0),failed:Number(summary?.failed??0),deliveries:rows.results});
  });
  const deliver=async(c:C,eventId:string)=>{
    const wid=c.get('workspaceId'),config=await getConfig(c);if(!config||!c.env.SESSION_SECRET)return {ok:false,error:'not_configured'};
    const row=await c.env.DB.prepare("SELECT payload_cipher,status,attempts FROM landing_sheet_deliveries WHERE workspace_id=? AND event_id=? AND status<>'sent'").bind(wid,eventId).first() as {payload_cipher:string;status:string;attempts:number}|null;
    if(!row)return {ok:false,error:'delivery_not_found'};
    await c.env.DB.prepare("UPDATE landing_sheet_deliveries SET status='pending',attempts=attempts+1,updated_at=CURRENT_TIMESTAMP,last_error=NULL WHERE workspace_id=? AND event_id=?").bind(wid,eventId).run();
    try{
      const payload=JSON.parse(await cipher.decrypt(row.payload_cipher,c.env.SESSION_SECRET));
      const secret=await cipher.decrypt(config.token_cipher,c.env.SESSION_SECRET);
      await invoke(config,secret,{action:'lead',data:payload});
      await c.env.DB.prepare("UPDATE landing_sheet_deliveries SET status='sent',response_status=200,last_error=NULL,sent_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND event_id=?").bind(wid,eventId).run();
      return {ok:true};
    }catch(error){
      const reason=error instanceof Error&&/^sheet_(?:http_\d+|secret_rejected|redirect_rejected|redirect_missing|response_too_large|request_rejected)$/.test(error.message)?error.message:'sheet_network_error';
      await c.env.DB.prepare("UPDATE landing_sheet_deliveries SET status='failed',response_status=?,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND event_id=?").bind(/^sheet_http_(\d+)$/.test(reason)?Number(reason.slice(10)):null,reason,wid,eventId).run();
      console.warn('Google Sheets delivery failed',reason);return {ok:false,error:reason};
    }
  };
  api.post('/retry/:eventId',async c=>{
    if(!/^lp-[a-f0-9-]{36}$/.test(c.req.param('eventId')))return c.json({error:'ID pengiriman tidak valid.'},400);
    const result=await deliver(c,c.req.param('eventId'));return result.ok?c.json(result):c.json({error:'Pengiriman ulang gagal. Periksa koneksi Sheets lalu coba lagi.'},502);
  });
  return {api,deliver,config:getConfig};
}

export async function prepareSheetDelivery(input:{db:D1Database;workspaceId:string;eventId:string;payload:Record<string,unknown>;secret?:string;encrypt:Cipher['encrypt']}) {
  if(!input.secret)return null;
  const connected=await input.db.prepare('SELECT 1 FROM landing_sheet_settings WHERE workspace_id=?').bind(input.workspaceId).first();if(!connected)return null;
  const encrypted=await input.encrypt(JSON.stringify(input.payload),input.secret);
  return input.db.prepare('INSERT INTO landing_sheet_deliveries(workspace_id,event_id,payload_cipher) VALUES(?,?,?)').bind(input.workspaceId,input.eventId,encrypted);
}
