import {useEffect,useState} from 'react';
import {Button} from '../../components/ui/button';
import {csApi,errorMessage} from './api';

type Health={checkedAt:number;service:string;lastAiSentAt:number|null;connections:{id:string;status:string}[];alerts:string[];jobs:{status:string;count:number}[];events:{correlation:string;stage:string;code:string;created_at:number}[];backlog:{total:number;unread:number;read:number;oldestMinutes:number;items:{initials:string;suffix:string|null;instance:string;at:number;waitingMinutes:number;read:boolean;status:string}[]}};
const date=(value:number)=>new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'});
export function PipelineHealth(){
  const [health,setHealth]=useState<Health|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  useEffect(()=>{const controller=new AbortController();let busy=false;
    const load=async()=>{if(busy)return;busy=true;try{const result=await csApi<Health>('/gateway/health',{signal:controller.signal});if(!controller.signal.aborted){setHealth(result);setError('');}}catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{busy=false;}};
    void load();const timer=setInterval(()=>void load(),30000);return()=>{controller.abort();clearInterval(timer);};
  },[revision]);
  return <section className="cs-panel" aria-label="Kesehatan balasan AI" style={{marginBottom:20}}><div className="cs-heading"><div><h3>Kesehatan balasan AI</h3><p>Koneksi WhatsApp dan pemrosesan AI diperiksa terpisah. Tidak ada balasan backlog otomatis.</p></div><Button type="button" variant="secondary" onClick={()=>setRevision(v=>v+1)}>Periksa ulang</Button></div>
    {error&&<p role="alert">Pemantauan belum tersedia: {error}</p>}
    {!health&&!error&&<p role="status">Memeriksa pipeline…</p>}
    {health&&<><p>Gateway: {health.service==='running'?'berjalan':'belum diketahui'} · WhatsApp: {health.connections.every(n=>n.status==='connected')?'terhubung':'perlu diperiksa'} · AI terakhir terkirim: {health.lastAiSentAt?date(health.lastAiSentAt):'belum tercatat'}</p>
      <p className="cs-hint">Diperiksa {date(health.checkedAt)}. Koneksi terhubung tidak membuktikan model sedang sehat; lihat hasil pemrosesan di bawah.</p>
      {health.backlog.total>0&&<p role="alert" className="cs-notice"><strong>{health.backlog.total} percakapan menunggu lebih dari 3 menit</strong> · {health.backlog.unread} belum dibaca · {health.backlog.read} sudah dibaca · terlama {health.backlog.oldestMinutes} menit. Tinjau di Inbox sebelum membalas.</p>}
      {health.alerts.includes('ai_failure')&&<p role="alert">Ada pemrosesan AI gagal/terputus dalam 15 menit terakhir. Periksa tahap dan kode di riwayat berikut.</p>}
      {health.alerts.includes('whatsapp_probe_failed')&&<p role="alert">Uji respons server WhatsApp gagal walaupun sesi tampak terhubung. Koneksi perlu diperiksa; jangan mengirim ulang pesan dengan status belum pasti.</p>}
      <details><summary>Rincian backlog dan pemrosesan</summary><p>{health.jobs.map(j=>`${j.status}: ${j.count}`).join(' · ')||'Belum ada pekerjaan AI.'}</p><div style={{overflowX:'auto'}}><table><thead><tr><th>Kontak</th><th>Masuk</th><th>Menunggu</th><th>Dibaca</th><th>Pemrosesan</th></tr></thead><tbody>{health.backlog.items.map((m,i)=><tr key={i}><td>{m.initials} · {m.suffix?`…${m.suffix}`:'nomor belum terpetakan'}</td><td>{date(m.at)}</td><td>{m.waitingMinutes} menit</td><td>{m.read?'Ya':'Belum'}</td><td>{m.status}</td></tr>)}</tbody></table></div><p className="cs-hint">Maksimal 100 rincian terbaru; jumlah di atas mencakup seluruh histori tersimpan. Chat yang sudah tidak relevan tetap perlu peninjauan manusia.</p>
      <ul>{health.events.slice(0,15).map((e,i)=><li key={i}>{date(e.created_at)} · {e.correlation} · {e.stage} {e.code}</li>)}</ul></details>
    </>}
  </section>;
}
