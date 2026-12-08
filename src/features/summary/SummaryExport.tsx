import {useEffect,useId,useRef,useState} from 'react';
import {summaryCsv,summaryTsv,summaryExcel,summaryExportFilename,type SummaryExportData,type ExportMode} from './summary-export';

function download(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
export default function SummaryExport({data,mode,loading}:{data:SummaryExportData|null;mode:ExportMode;loading:boolean}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState('');
 const ref=useRef<HTMLDivElement>(null),id=useId(),running=useRef(false);
 useEffect(()=>{const outside=(event:PointerEvent)=>{if(ref.current&&!ref.current.contains(event.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[]);
 useEffect(()=>{setStatus('');setError('');setOpen(false)},[data?.from,data?.to,data?.offset,mode]);
 const run=async(format:'xlsx'|'csv'|'copy')=>{
  if(!data||loading||running.current)return;
  const snapshot=data,exportMode=mode;running.current=true;setBusy(true);setStatus('');setError('');
  try{
   if(format==='xlsx'){const bytes=await summaryExcel(snapshot);download(new Blob([new Uint8Array(bytes).buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),summaryExportFilename(snapshot,'xlsx'));setStatus('File Excel disiapkan untuk diunduh: ringkasan, leads harian, riwayat bulanan, sumber dan tahap.');}
   else if(format==='csv'){download(new Blob([summaryCsv(snapshot,exportMode)],{type:'text/csv;charset=utf-8'}),summaryExportFilename(snapshot,'csv'));setStatus('File CSV disiapkan. Di Google Sheets pilih File → Import → Upload.');}
   else{if(!navigator.clipboard?.writeText)throw new Error('Clipboard tidak tersedia. Gunakan CSV untuk membuka data di spreadsheet.');await navigator.clipboard.writeText(summaryTsv(snapshot,exportMode));setStatus('Tabel disalin. Tempel mulai sel A1 pada Google Sheets atau Excel.');}
   setOpen(false);
  }catch(e){setError(format==='copy'?'Tabel belum dapat disalin. Izinkan akses clipboard atau gunakan CSV.':((e as Error).message||'Ekspor belum berhasil. Coba kembali atau pilih CSV.'));}
  finally{running.current=false;setBusy(false)}
 };
 return <div className="summary-export" ref={ref} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);ref.current?.querySelector<HTMLButtonElement>('button')?.focus()}}}>
  <button type="button" className="summary-export-trigger" aria-expanded={open} aria-controls={id} disabled={loading||!data||busy} onClick={()=>setOpen(!open)}>{busy?'Menyiapkan ekspor…':'Export'} <span aria-hidden="true">⌄</span></button>
  {open&&<div id={id} className="summary-export-menu" role="group" aria-label="Pilihan export"><strong>Ekspor periode terpilih</strong><button type="button" disabled={busy} onClick={()=>void run('xlsx')}>Excel (.xlsx)<small>4 tab lengkap, angka dan tanggal tetap bertipe data</small></button><button type="button" disabled={busy} onClick={()=>void run('csv')}>CSV untuk Google Sheets<small>Rincian harian atau bulanan sesuai tampilan</small></button><button type="button" disabled={busy} onClick={()=>void run('copy')}>Salin tabel ke spreadsheet<small>Tempel langsung di Google Sheets atau Excel</small></button></div>}
  {status&&<p className="summary-export-status" role="status">{status}</p>}{error&&<p className="summary-export-error" role="alert">{error}</p>}
 </div>;
}
