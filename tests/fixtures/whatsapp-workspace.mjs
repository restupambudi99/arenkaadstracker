// Local browser fixture. No requests are forwarded to WhatsApp or any external service.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const root=resolve('dist/client');
const numbers=[{id:'default',label:'Nomor 1',phone:'',status:'idle'},{id:'n2',label:'Nomor 2',phone:'6200000000000',status:'connected'}];
const jid='6200000000001@s.whatsapp.net';
const conversations=[{jid,instance:'n2',name:'Pelanggan Uji',text:'Pesan contoh dari Nomor 2',unreadCount:1,labels:[],aiPaused:false}];
const messages=[{id:'incoming-test',text:'Pesan contoh dari Nomor 2',outgoing:0,timestamp:Date.now(),status:3,source:'unknown'}];
const sends=[];
let scenario='connected';
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
  if(url.pathname==='/__qa'){
    if(url.searchParams.has('scenario'))scenario=url.searchParams.get('scenario');
    res.writeHead(200,{'Content-Type':'text/html'});
    return res.end(`<h1>WhatsApp workspace fixture</h1><p>Scenario: ${scenario}</p><nav><a href="/__qa?scenario=connected">Connected</a> · <a href="/__qa?scenario=disconnected">Disconnected</a> · <a href="/__qa?scenario=offline">Gateway unavailable</a> · <a href="/__qa?scenario=both">QR and Cloud API</a> · <a href="/inbox">Open Inbox</a></nav><pre>${JSON.stringify({sends},null,2)}</pre>`);
  }
  if(url.pathname==='/api/me')return json({workspace:{id:'fixture',name:'Arenka QA',public_key:'local-only',currency:'IDR'}});
  if(url.pathname==='/api/cspoint/settings')return json({gateway_url:'https://fixture.invalid',has_gateway_token:true});
  if(url.pathname==='/api/whatsapp/connection')return json({connected:scenario==='both',connection:scenario==='both'?{phone_number_id:'00000'}:null});
  if(url.pathname.startsWith('/api/cspoint/records/'))return json({items:[]});
  if(url.pathname==='/api/whatsapp/quick-replies'||url.pathname==='/api/inbox/conversations')return json([]);
  if(url.pathname.startsWith('/api/cspoint/gateway/')){
    if(scenario==='offline')return json({error:'Gateway uji tidak dapat dihubungi.'},502);
    const path=url.pathname.split('/gateway/')[1];
    if(path==='numbers')return json({numbers:numbers.map(number=>scenario==='disconnected'?{...number,status:'disconnected'}:number)});
    if(path==='conversations')return json(conversations);
    if(path==='messages')return json(url.searchParams.get('instance')==='n2'?messages:[]);
    if(path==='labels')return json([]);
    if(path==='send'){
      let body='';for await(const chunk of req)body+=chunk;
      const input=JSON.parse(body);
      if(input.instance!=='n2')return json({error:'Balasan memakai nomor yang salah.'},409);
      sends.push(input);
      messages.push({id:'outgoing-'+sends.length,text:input.text,outgoing:1,timestamp:Date.now(),status:2,source:'cs'});
      conversations[0].aiPaused=true;
      return json({id:messages.at(-1).id,status:'submitted',aiPaused:true});
    }
    return json({error:'Fixture endpoint not implemented'},404);
  }
  if(url.pathname.startsWith('/api/'))return json({error:'Fixture endpoint not implemented'},404);
  try{
    const file=resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(root))return json({error:'Forbidden'},403);
    const target=await stat(file).catch(()=>null);
    const resolved=target?.isFile()?file:resolve(root,'index.html');
    const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.html':'text/html'}[extname(resolved)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(await readFile(resolved));
  }catch{json({error:'Fixture file error'},500);}
});
server.listen(8791,'127.0.0.1',()=>console.log('Local WhatsApp fixture: http://127.0.0.1:8791/__qa'));
