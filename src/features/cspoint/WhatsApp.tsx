import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { csApi, errorMessage, write } from './api';
import { Dialog, ErrorBox, Field } from './Records';
import {useQrConnection,type NumberSlot} from './useQrConnection';

type Label={id:string;name:string;color:string};
type Conversation={jid:string;instance:string;name:string;text:string;unreadCount:number;labels:Label[];aiPaused:boolean};
type Message={id:string;text:string;outgoing:number;timestamp:number;status:number;source:string};
const gw=<T,>(path:string,options?:RequestInit)=>csApi<T>('/gateway/'+path,options);
const statusNames:Record<string,string>={idle:'Belum terhubung',connecting:'Menghubungkan',connected:'Terhubung',awaiting_scan:'Menunggu scan QR',disconnected:'Terputus',logged_out:'Keluar dari perangkat'};

export function WhatsAppPage({go,showInbox=true}:{go:(path:string)=>void;showInbox?:boolean}) {
  const {numbers,loading,configured,error:connectionError,reload}=useQrConnection();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[pairing,setPairing]=useState<string|null>(null),[disconnect,setDisconnect]=useState<NumberSlot|null>(null),[confirmation,setConfirmation]=useState(''),[notice,setNotice]=useState('');
  const addNumber=async()=>{setBusy(true);setError('');try{const result=await gw<NumberSlot>('numbers',write('POST',{}));setPairing(result.id);await reload();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
  const connected=useCallback(()=>{setNotice('WhatsApp berhasil terhubung.');void reload();},[reload]);
  return <section className="cs-module"><div className="cs-heading"><div><h2>Nomor WhatsApp (Instance)</h2><p>Hubungkan hingga 10 nomor. Scan QR melalui WhatsApp, Perangkat tertaut, Tautkan perangkat.</p></div><div className="cs-row-actions"><Button variant="secondary" disabled={busy} onClick={()=>void reload()}>Perbarui status</Button>{window.location.pathname!=='/cspoint/settings'&&<Button variant="secondary" onClick={()=>go('/cspoint/settings')}>Pengaturan gateway</Button>}</div></div>
    {(error||connectionError)&&<ErrorBox message={error||connectionError} retry={()=>{setError('');void reload();}}/>}{notice&&<p className="cs-notice" role="status">{notice}</p>}
    {loading?<p role="status">Memuat nomor…</p>:!configured?<p>Konfigurasi gateway WhatsApp QR belum lengkap. Isi URL dan token di Pengaturan CSPoint untuk memulai.</p>:<><p className="cs-notice">{connectionError?'Status nomor belum dapat diperiksa':`${numbers.filter(number=>number.status==='connected').length} terhubung · ${numbers.length} dari 10 nomor`}</p><div className="cs-number-list">{numbers.map(number=><article key={number.id} className="cs-number-row"><div><b>{number.label}</b><small>{number.phone||'Nomor belum dipasangkan'} · {connectionError?'Status belum diketahui':statusNames[number.status]??number.status}</small>{number.lastClose&&<small>Koneksi terakhir terputus{number.lastClose.code?` (kode ${number.lastClose.code})`:''}. Hubungkan kembali untuk melanjutkan.</small>}{number.notice&&<small>{number.notice}</small>}</div><div className="cs-row-actions">{number.status!=='connected'&&<Button disabled={busy||!!connectionError} onClick={()=>{setNotice('');setPairing(number.id);}}>{number.status==='awaiting_scan'?'Tampilkan QR':number.status==='connecting'?'Lihat proses koneksi':'Hubungkan WhatsApp'}</Button>}{number.status!=='idle'&&<Button variant="ghost" disabled={busy||!!connectionError} onClick={()=>{setConfirmation('');setDisconnect(number);}}>Putuskan</Button>}</div></article>)}</div><div className="cs-row-actions"><Button variant="secondary" disabled={busy||numbers.length>=10||!!connectionError} onClick={()=>void addNumber()}>{busy?'Memproses…':`Tambah nomor (${numbers.length}/10)`}</Button><Button variant="secondary" onClick={()=>go('/inbox')}>Buka Inbox</Button></div>{showInbox&&<QrInbox numbers={connectionError?numbers.map(number=>({...number,status:'unknown'})):numbers}/>}</>}
    {pairing&&<QrPairing id={pairing} close={()=>{setPairing(null);void reload();}} connected={connected}/>}
    {disconnect&&<Dialog title={`Putuskan ${disconnect.label}`} close={()=>!busy&&setDisconnect(null)}><form className="cs-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await gw(`disconnect?number=${disconnect.id}`,write('POST',{confirm:confirmation}));setDisconnect(null);await reload();}catch(e){setError(errorMessage(e));setDisconnect(null);}finally{setBusy(false);}}}><p>Nomor perlu dipasangkan ulang untuk menerima dan mengirim pesan. Ketik PUTUSKAN untuk melanjutkan.</p><Input aria-label="Konfirmasi putuskan nomor" required pattern="PUTUSKAN" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/><Button variant="danger" disabled={busy||confirmation!=='PUTUSKAN'}>Putuskan nomor</Button></form></Dialog>}
  </section>;
}

function QrPairing({id,close,connected}:{id:string;close:()=>void;connected:()=>void}) {
  const [image,setImage]=useState(''),[status,setStatus]=useState('connecting'),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
    const options={signal:controller.signal};
    setImage('');setError('');setStatus('connecting');
    const poll=async()=>{
      let finished=false;
      try{
        const number=await gw<NumberSlot>(`status?number=${id}`,options);
        if(controller.signal.aborted)return;
        setStatus(number.status);
        if(number.status==='connected'){setImage('');setError('');finished=true;connected();return;}
        if(number.status==='awaiting_scan'){
          const qr=await gw<{image:string}>(`qr?number=${id}`,options);
          if(controller.signal.aborted)return;
          if(!qr.image.startsWith('data:image/png;base64,'))throw new Error('Gambar QR tidak valid. Coba hubungkan kembali.');
          setImage(qr.image);setError('');
        }else{
          setImage('');
          if(number.status==='idle'||number.status==='logged_out'){
            finished=true;
            setError(number.lastClose?.code===405?'WhatsApp menolak versi koneksi. Coba lagi untuk mengambil versi terbaru.':'QR sudah berakhir atau koneksi terputus. Tekan Buat QR baru.');
          }
        }
      }catch(e){if(!controller.signal.aborted){setImage('');setError(errorMessage(e));}}
      finally{if(!controller.signal.aborted&&!finished)timer=setTimeout(()=>void poll(),2000);}
    };
    const start=async()=>{
      try{
        const current=await gw<NumberSlot>(`status?number=${id}`,options);
        if(controller.signal.aborted)return;
        if(current.status!=='connected'&&(attempt>0||!['connecting','awaiting_scan'].includes(current.status)))await gw(`connect?number=${id}`,{...write('POST',{}),...options});
        if(!controller.signal.aborted)await poll();
      }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}
    };
    void start();
    return()=>{controller.abort();clearTimeout(timer);};
  },[id,attempt,connected]);
  return <Dialog title={status==='connected'?'WhatsApp terhubung':'Hubungkan WhatsApp'} close={close} error={error}>
    {status==='connected'?<p role="status" className="cs-notice">Nomor berhasil ditautkan. Percakapan akan masuk ke Inbox QR.</p>:<>
      <ol className="cs-pair-steps"><li>Buka WhatsApp di ponsel Anda.</li><li>Pilih <strong>Perangkat tertaut → Tautkan perangkat</strong>.</li><li>Arahkan kamera ke QR di bawah.</li></ol>
      <div className="cs-qr-stage" aria-busy={!image&&!error}>{image?<img className="cs-qr" src={image} alt="QR untuk menautkan nomor WhatsApp"/>:<p role="status">{error?'QR belum tersedia.':'Menyiapkan QR WhatsApp…'}</p>}</div>
      <p className="cs-hint">QR diperbarui otomatis. Setelah dipindai, status koneksi akan muncul di sini.</p>
    </>}
    <div className="cs-actions">{status!=='connected'&&(image||error)&&<Button variant="secondary" onClick={()=>setAttempt(value=>value+1)}>Buat QR baru</Button>}<Button variant={status==='connected'?'default':'secondary'} onClick={close}>{status==='connected'?'Selesai':'Tutup'}</Button></div>
  </Dialog>;
}
export function QrInbox({numbers}:{numbers:NumberSlot[]}) {
  const [conversations,setConversations]=useState<Conversation[]>([]),[messages,setMessages]=useState<Message[]>([]),[labels,setLabels]=useState<Label[]>([]),[selected,setSelected]=useState<Conversation|null>(null),[instance,setInstance]=useState('default'),[phone,setPhone]=useState(''),[message,setMessage]=useState(''),[search,setSearch]=useState(''),[labelFilter,setLabelFilter]=useState(''),[unread,setUnread]=useState(false);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(''),[manage,setManage]=useState(false),[labelName,setLabelName]=useState(''),[labelColor,setLabelColor]=useState('green'),[assignment,setAssignment]=useState<string[]|null>(null),[templates,setTemplates]=useState<Array<{id:string;name:string;stage:string;body:string}>>([]),[templateId,setTemplateId]=useState('');
  useEffect(()=>{if(!numbers.some(number=>number.id===instance&&number.status==='connected')){const first=numbers.find(number=>number.status==='connected');if(first)setInstance(first.id);}},[numbers,instance]);
  const reload=useCallback(async()=>{setError('');try{const [threads,labelList]=await Promise.all([gw<Conversation[]>('conversations'),gw<Label[]>('labels')]);setConversations(threads);setLabels(labelList);}catch(e){setError(errorMessage(e));}finally{setLoading(false);}},[]);
  useEffect(()=>{void reload();const timer=setInterval(()=>{if(document.visibilityState==='visible')void reload();},10000);return()=>clearInterval(timer);},[reload]);
  useEffect(()=>{let active=true;void csApi<{items:Array<{id:string;name:string;stage:string;body:string}>}>('/records/templates').then(result=>{if(active)setTemplates(result.items);}).catch(e=>{if(active)setError(errorMessage(e));});return()=>{active=false;};},[]);
  useEffect(()=>{let active=true;setMessages([]);if(!selected)return;const read=async()=>{try{const result=await gw<Message[]>(`messages?jid=${encodeURIComponent(selected.jid)}&instance=${selected.instance}`);if(active)setMessages(result);}catch(e){if(active)setError(errorMessage(e));}};void read();const timer=setInterval(()=>{if(document.visibilityState==='visible')void read();},6000);return()=>{active=false;clearInterval(timer);};},[selected?.jid,selected?.instance]);
  const current=selected?conversations.find(c=>c.jid===selected.jid&&c.instance===selected.instance)??selected:null;
  const mutate=async(path:string,data:unknown)=>{setBusy(true);setError('');try{await gw(path,write('POST',data));await reload();return true;}catch(e){setError(errorMessage(e));return false;}finally{setBusy(false);}};
  const context={jid:current?.jid,instance:current?.instance};
  const filtered=conversations.filter(c=>(!unread||c.unreadCount>0)&&(!labelFilter||c.labels.some(l=>l.id===labelFilter))&&`${c.name} ${c.jid} ${c.text}`.toLowerCase().includes(search.toLowerCase()));
  return <section style={{marginTop:24}}><div className="cs-heading"><div><h2>Percakapan WhatsApp QR</h2><p>Pesan dari nomor yang sudah dipindai tersedia di sini dan di CSPoint. Balasan manual menjeda AI pada percakapan tersebut.</p></div><Button variant="secondary" onClick={()=>{setSelected(null);setMessages([]);setPhone('');setMessage('');}}>Pesan baru</Button></div>
    <div className="cs-toolbar"><Input aria-label="Cari percakapan QR" placeholder="Cari nama, nomor, atau pesan" value={search} onChange={e=>setSearch(e.target.value)}/><Select aria-label="Filter label" style={{width:180}} value={labelFilter} onChange={e=>setLabelFilter(e.target.value)}><option value="">Semua label</option>{labels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</Select><label className="cs-check"><input type="checkbox" checked={unread} onChange={e=>setUnread(e.target.checked)}/>Belum dibaca</label><Button variant="ghost" onClick={()=>setManage(true)}>Kelola label</Button><Button variant="ghost" onClick={()=>void reload()}>Muat ulang</Button></div>
    {error&&<ErrorBox message={error} retry={()=>{setError('');void reload();}}/>}{notice&&<p role="status" className="cs-notice">{notice}</p>}
    <div className="cs-inbox"><div className="cs-thread-list" aria-label="Daftar percakapan">{loading?<p role="status">Memuat percakapan…</p>:!filtered.length?<p>Belum ada percakapan yang cocok.</p>:filtered.map(c=><button key={c.instance+c.jid} aria-pressed={c.jid===selected?.jid&&c.instance===selected?.instance} onClick={()=>{setSelected(c);setMessage('');setTemplateId('');setError('');}}><b>{c.name||c.jid.split('@')[0]}</b><small>{numbers.find(n=>n.id===c.instance)?.label??c.instance}{c.unreadCount?` · ${c.unreadCount} belum dibaca`:''}</small><span>{c.text.slice(0,90)}</span>{c.labels.length>0&&<small>{c.labels.map(l=>l.name).join(', ')}</small>}</button>)}</div>
    <div className="cs-thread">{current?<><b>{current.name||current.jid.split('@')[0]}</b><div className="cs-row-actions"><Button variant="ghost" disabled={busy} onClick={()=>void mutate('conversations/read',{...context,ids:messages.filter(m=>!m.outgoing).map(m=>m.id)})}>Tandai dibaca</Button><Button variant="ghost" disabled={busy} onClick={()=>void mutate('conversations/unread',context)}>Belum dibaca</Button><Button variant="ghost" disabled={busy} onClick={()=>void mutate('conversations/ai',{...context,paused:!current.aiPaused})}>{current.aiPaused?'Lanjutkan AI':'Jeda AI'}</Button><Button variant="ghost" onClick={()=>setAssignment(current.labels.map(l=>l.id))}>Label</Button></div><div className="cs-messages" aria-label="Riwayat pesan">{messages.map(m=><div key={m.id} className={`cs-message ${m.outgoing?'cs-message-out':''}`}><p>{m.text}</p><small>{new Date(m.timestamp).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}{m.outgoing?` · ${m.status>=4?'Dibaca':m.status>=3?'Diterima':m.status>=2?'Terkirim':'Diajukan'}`:''}{m.source==='ai'?' · AI':''}</small></div>)}</div></>:<h2>Kirim pesan baru</h2>}
    <form className="cs-form" onSubmit={async e=>{e.preventDefault();const target=current?{jid:current.jid,instance:current.instance}:{instance,phone};const text=message;if(await mutate('send',{...target,text})){if(!current||current.jid===target.jid&&current.instance===target.instance)setMessage('');setNotice('Pesan diajukan ke WhatsApp. Status pengiriman akan diperbarui dari gateway.');if(current&&current.jid===target.jid&&current.instance===target.instance){try{const latest=await gw<Message[]>(`messages?jid=${encodeURIComponent(target.jid!)}&instance=${target.instance}`);if(selected?.jid===target.jid&&selected?.instance===target.instance)setMessages(latest);}catch(e){setError(errorMessage(e));}}}}}>
      {!current&&<><Field label="Kirim dari"><Select value={instance} onChange={e=>setInstance(e.target.value)}>{numbers.map(n=><option key={n.id} value={n.id}>{n.label} · {statusNames[n.status]??n.status}</option>)}</Select></Field><Field label="Nomor tujuan"><Input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="628…" maxLength={30}/></Field></>}
      {current&&templates.length>0&&<Field label="Sisipkan template follow-up"><Select value={templateId} onChange={e=>{const item=templates.find(row=>row.id===e.target.value);setTemplateId(e.target.value);if(item)setMessage(value=>value?`${value}\n${item.body}`:item.body);}}><option value="">Pilih template FU</option>{templates.map(item=><option key={item.id} value={item.id}>{item.stage} · {item.name}</option>)}</Select></Field>}
      <Field label="Pesan"><textarea rows={3} required maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)}/></Field><Button disabled={busy||!numbers.some(n=>n.id===(current?.instance??instance)&&n.status==='connected')}>{busy?'Memproses…':'Kirim pesan'}</Button>
    </form></div></div>
    {manage&&<Dialog title="Label percakapan" error={error} close={()=>!busy&&setManage(false)}><div className="cs-form">{labels.map(l=><div className="cs-row-actions" key={l.id}><span>{l.name} ({l.color})</span><Button variant="ghost" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await gw(`labels/${l.id}`,write('DELETE'));await reload();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}}>Hapus {l.name}</Button></div>)}<form className="cs-form" onSubmit={async e=>{e.preventDefault();if(await mutate('labels',{name:labelName,color:labelColor}))setLabelName('');}}><Field label="Nama label"><Input maxLength={40} required value={labelName} onChange={e=>setLabelName(e.target.value)}/></Field><Field label="Warna label"><Select value={labelColor} onChange={e=>setLabelColor(e.target.value)}>{['blue','green','amber','purple','rose','slate','orange','red','yellow','lime','teal','cyan','indigo','pink','lavender','brown'].map(color=><option key={color}>{color}</option>)}</Select></Field><Button disabled={busy||labels.length>=15}>Tambah label ({labels.length}/15)</Button></form></div></Dialog>}
    {assignment&&current&&<Dialog title="Label untuk percakapan" error={error} close={()=>!busy&&setAssignment(null)}><form className="cs-form" onSubmit={async e=>{e.preventDefault();if(await mutate('conversations/labels',{...context,labelIds:assignment}))setAssignment(null);}}>{!labels.length?<p>Tambahkan label melalui Kelola label terlebih dahulu.</p>:labels.map(l=><label key={l.id} className="cs-check"><input type="checkbox" checked={assignment.includes(l.id)} onChange={e=>setAssignment(e.target.checked?[...assignment,l.id]:assignment.filter(id=>id!==l.id))}/>{l.name}</label>)}<Button disabled={busy}>Simpan label</Button></form></Dialog>}
  </section>;
}
