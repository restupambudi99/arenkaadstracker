import {useEffect,useState,type ReactNode} from 'react';
import {Button} from '../../components/ui/button';
import {Badge} from '../../components/ui/badge';
import {api} from '../../lib/utils';
import {ErrorBox} from './Records';
import {QrInbox,WhatsAppPage} from './WhatsApp';
import {useQrConnection} from './useQrConnection';
import './cspoint.css';

export default function WhatsAppWorkspace({mode,go,cloud}:{mode:'inbox'|'sessions';go:(path:string)=>void;cloud:ReactNode}) {
  return mode==='sessions'?<Sessions go={go} cloud={cloud}/>:<Inbox go={go} cloud={cloud}/>;
}

function Sessions({go,cloud}:{go:(path:string)=>void;cloud:ReactNode}) {
  return <section className="cs-module wa-workspace">
    <div className="cs-heading"><div><span className="eyebrow">WHATSAPP / SESSIONS</span><h1>Koneksi WhatsApp</h1><p>Nomor yang Anda tautkan di sini digunakan oleh Inbox dan CSPoint.</p></div></div>
    <WhatsAppPage go={go} showInbox={false}/>
    <details className="wa-cloud-settings"><summary>WhatsApp Cloud API · koneksi tambahan</summary><p>Gunakan bagian ini jika Anda juga memakai nomor WhatsApp Business melalui Meta.</p>{cloud}</details>
  </section>;
}

function Inbox({go,cloud}:{go:(path:string)=>void;cloud:ReactNode}) {
  const qr=useQrConnection();
  const [cloudState,setCloudState]=useState({configured:false,loading:true,error:''});
  const [chosen,setChosen]=useState<'qr'|'cloud'|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    void api<{connected:boolean}>('/api/whatsapp/connection',{signal:controller.signal}).then(result=>{
      if(!controller.signal.aborted)setCloudState({configured:result.connected,loading:false,error:''});
    }).catch(error=>{if(!controller.signal.aborted)setCloudState({configured:false,loading:false,error:error.message});});
    return()=>controller.abort();
  },[]);
  const loading=qr.loading||cloudState.loading;
  const active=chosen??(qr.configured?'qr':cloudState.configured?'cloud':'qr');
  const connected=qr.numbers.filter(number=>number.status==='connected');
  const status=qr.loading?'Memeriksa koneksi…':qr.error?'Status QR belum dapat diperiksa':connected.length?`${connected.length} nomor WhatsApp terhubung`:qr.configured?'Nomor belum terhubung':'Belum ada koneksi WhatsApp';
  return <section className="cs-module wa-workspace">
    <div className="cs-heading"><div><span className="eyebrow">WORKSPACE / INBOX</span><h1>Inbox WhatsApp</h1><p>Percakapan dari nomor WhatsApp workspace Anda. Balasan memakai nomor tempat percakapan masuk.</p></div><div className="cs-row-actions"><Button variant="secondary" onClick={()=>go('/whatsapp/sessions')}>Kelola koneksi</Button></div></div>
    {loading?<p role="status">Memeriksa koneksi WhatsApp…</p>:<>
      {cloudState.configured&&<div className="wa-inbox-channels" role="group" aria-label="Sumber percakapan"><Button variant={active==='qr'?'default':'secondary'} aria-pressed={active==='qr'} onClick={()=>setChosen('qr')}>WhatsApp QR</Button><Button variant={active==='cloud'?'default':'secondary'} aria-pressed={active==='cloud'} onClick={()=>setChosen('cloud')}>Cloud API</Button></div>}
      {active==='cloud'?cloud:<>
        <div className="wa-inbox-connection" role="status"><Badge className={connected.length&&!qr.error?'code-status':''}><i/>{status}</Badge>{connected.map(number=><span key={number.id}>{number.label} · {number.phone}</span>)}<Button variant="ghost" onClick={()=>void qr.reload()}>Perbarui status</Button></div>
        {qr.error&&<ErrorBox message={qr.error} retry={()=>void qr.reload()}/>}
        {qr.configured?<><p className="cs-hint">Tersinkron dengan nomor dan percakapan di CSPoint → WhatsApp QR.</p><QrInbox numbers={qr.error?qr.numbers.map(number=>({...number,status:'unknown'})):qr.numbers}/></>:!qr.error&&<div className="cs-empty"><h2>Hubungkan nomor WhatsApp</h2><p>Scan QR satu kali dari menu koneksi. Percakapan kemudian tersedia di Inbox ini.</p><Button onClick={()=>go('/whatsapp/sessions')}>Hubungkan WhatsApp</Button></div>}
      </>}
      {cloudState.error&&<ErrorBox message={`Status Cloud API belum dapat diperiksa: ${cloudState.error}`}/>}
    </>}
  </section>;
}
