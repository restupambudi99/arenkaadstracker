import SummaryExport from './SummaryExport';
import {useEffect,useMemo,useState} from 'react';
import {api} from '../../lib/utils';
import './summary-period.css';

type Mode='day'|'month'|'year';
type Daily={day:string;leads:number;closing:number};
type Monthly={month:string;leads:number;closing:number};
type Summary={generated_at:string;leads:number;closing:number;revenue:number;spend:number;roas:number|null;events:number;stages:{status:string;count:number}[];sources:{source:string;count:number}[];daily:Daily[];monthly:Monthly[];available_years:number[];from:string;to:string;offset:number;history_year:number};
const currentDay=(offset=420)=>new Date(Date.now()+offset*60_000).toISOString().slice(0,10);
const dateText=(day:string,options:Intl.DateTimeFormatOptions={dateStyle:'long'})=>new Intl.DateTimeFormat('id-ID',{...options,timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
const monthText=(month:string)=>dateText(month+'-01',{month:'long',year:'numeric'});
const number=(value:number)=>value.toLocaleString('id-ID');

export function useSummaryPeriod(){
 const [mode,setMode]=useState<Mode>('month'),[anchor,setAnchor]=useState(currentDay),[offset,setOffset]=useState(420),[summary,setSummary]=useState<Summary|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const year=Number(anchor.slice(0,4)),month=anchor.slice(0,7);
 const {from,to}=useMemo(()=>mode==='day'?{from:anchor,to:anchor}:mode==='year'?{from:`${year}-01-01`,to:`${year}-12-31`}:{from:month+'-01',to:new Date(Date.UTC(year,Number(month.slice(5)),0)).toISOString().slice(0,10)},[mode,anchor,month,year]);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setSummary(null);api<Summary>(`/api/summary?from=${from}&to=${to}&offset=${offset}`,{signal:controller.signal}).then(setSummary).catch(e=>{if(e.name!=='AbortError')setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[from,to,offset,refresh]);
 const shift=(delta:number)=>{const [y,m,d]=anchor.split('-').map(Number);setAnchor(new Date(Date.UTC(y+(mode==='year'?delta:0),m-1+(mode==='month'?delta:0),mode==='day'?d+delta:1)).toISOString().slice(0,10))};
 const title=mode==='day'?dateText(anchor,{weekday:'long',day:'numeric',month:'long',year:'numeric'}):mode==='month'?monthText(month):`Tahun ${year}`;
 return {mode,setMode,anchor,setAnchor,offset,setOffset,summary,loading,error,year,month,from,to,title,shift,reload:()=>setRefresh(n=>n+1)};
}
type State=ReturnType<typeof useSummaryPeriod>;
export function SummaryFilters({state:s}:{state:State}){
 const years=Array.from(new Set([new Date().getFullYear(),s.year,...(s.summary?.available_years??[])])).sort((a,b)=>b-a);
 return <section className="summary-period" aria-label="Periode Ringkasan">
  <div className="summary-filter-row"><div className="summary-mode" role="group" aria-label="Kelompokkan berdasarkan">{([['day','Hari'],['month','Bulan'],['year','Tahun']] as const).map(([mode,label])=><button key={mode} aria-pressed={s.mode===mode} onClick={()=>s.setMode(mode)}>{label}</button>)}</div>
  {s.mode==='day'?<label>Tanggal<input type="date" value={s.anchor} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))s.setAnchor(e.target.value)}}/></label>:<>{s.mode==='month'&&<label>Bulan<select value={s.month.slice(5)} onChange={e=>s.setAnchor(`${s.year}-${e.target.value}-01`)}>{Array.from({length:12},(_,i)=>{const value=String(i+1).padStart(2,'0');return <option key={value} value={value}>{dateText(`2026-${value}-01`,{month:'long'})}</option>})}</select></label>}<label>Tahun<select value={s.year} onChange={e=>s.setAnchor(`${e.target.value}-${s.month.slice(5)}-01`)}>{years.map(y=><option key={y}>{y}</option>)}</select></label></>}
  <label>Zona waktu<select value={s.offset} onChange={e=>s.setOffset(Number(e.target.value))}><option value={420}>WIB · UTC+7</option><option value={480}>WITA · UTC+8</option><option value={540}>WIT · UTC+9</option></select></label>
  <div className="summary-period-actions"><button aria-label="Periode sebelumnya" onClick={()=>s.shift(-1)}>←</button><button onClick={()=>{s.setAnchor(currentDay(s.offset));s.setMode('day')}}>Hari ini</button><button aria-label="Periode berikutnya" onClick={()=>s.shift(1)}>→</button><button disabled={s.loading} onClick={s.reload}>Muat ulang</button><SummaryExport data={s.summary} mode={s.mode} loading={s.loading||s.summary?.from!==s.from||s.summary?.to!==s.to||s.summary?.offset!==s.offset}/></div></div>
  <p className="summary-period-title"><strong>{s.title}</strong><span>{dateText(s.from)}{s.from!==s.to?` – ${dateText(s.to)}`:''}</span></p>
  <p className="summary-period-note">Leads dihitung dari tanggal pertama masuk. Status closing adalah status terkini dari leads pada periode tersebut.</p>
  {s.loading&&<p role="status">Memuat leads periode ini…</p>}{s.error&&<p role="alert" className="summary-period-error">{s.error} <button onClick={s.reload}>Coba lagi</button></p>}
 </section>;
}
export function SummaryHistory({state:s}:{state:State}){
 const [selectedDay,setSelectedDay]=useState<string|null>(null);
 useEffect(()=>setSelectedDay(null),[s.from,s.to]);
 if(!s.summary)return null;
 const rows=s.mode==='year'?s.summary.monthly.map(r=>({key:r.month,label:monthText(r.month),leads:r.leads,closing:r.closing})):s.summary.daily.map(r=>({key:r.day,label:dateText(r.day,{weekday:'long',day:'numeric',month:'long',year:'numeric'}),leads:r.leads,closing:r.closing}));
 const max=Math.max(1,...rows.map(r=>r.leads));
 const active=rows.find(r=>r.key===selectedDay);
 return <div className="summary-history">
 <section className="summary-history-panel"><div className="summary-history-heading"><div><h2>{s.mode==='year'?'Leads per bulan':'Leads per tanggal'}</h2><p>{s.title} · {number(s.summary.leads)} leads</p></div><span>{s.mode==='year'?'12 bulan':`${rows.length} hari`}</span></div>
 <div className="summary-bars" role="group" aria-label="Grafik jumlah leads; pilih batang untuk tanggal lengkap">{rows.map(r=><button key={r.key} aria-pressed={selectedDay===r.key} aria-label={`${r.label}: ${r.leads} leads, ${r.closing} closing`} title={`${r.label}: ${r.leads} leads`} onClick={()=>setSelectedDay(r.key)}><span className="summary-bar-value">{r.leads?number(r.leads):''}</span><span className="summary-bar-track"><i style={{height:`${r.leads/max*100}%`}}/></span><span className="summary-bar-label">{s.mode==='year'?r.label.split(' ')[0].slice(0,3):Number(r.key.slice(8))}</span></button>)}</div>
 <p className="summary-bar-detail" role="status">{active?`${active.label}: ${number(active.leads)} leads · ${number(active.closing)} closing`:'Pilih batang untuk rincian; geser grafik untuk tanggal lainnya.'}</p>
 <div className="summary-daily-scroll" tabIndex={0} aria-label="Rincian leads berdasarkan tanggal"><table><thead><tr><th>{s.mode==='year'?'Bulan dan tahun':'Tanggal lengkap'}</th>{s.mode!=='year'&&<th>Hari</th>}<th>Leads masuk</th><th>Closing</th></tr></thead><tbody>{rows.map(r=><tr key={r.key} className={selectedDay===r.key?'summary-row-selected':''}><th scope="row"><button onClick={()=>{if(s.mode==='year'){s.setAnchor(r.key+'-01');s.setMode('month')}else{s.setAnchor(r.key);s.setMode('day')}}}>{s.mode==='year'?r.label:dateText(r.key)}</button></th>{s.mode!=='year'&&<td>{dateText(r.key,{weekday:'long'})}</td>}<td>{number(r.leads)}</td><td>{number(r.closing)}</td></tr>)}</tbody><tfoot><tr><th>Total {s.title}</th>{s.mode!=='year'&&<td/>}<td>{number(s.summary.leads)}</td><td>{number(s.summary.closing)}</td></tr></tfoot></table></div>
 </section>
 <section className="summary-history-panel"><h2>Riwayat bulanan · {s.year}</h2><p>Pilih bulan untuk melihat tanggal-tanggalnya. Total setahun: <strong>{number(s.summary.monthly.reduce((sum,r)=>sum+r.leads,0))} leads</strong>.</p><div className="summary-months">{s.summary.monthly.map(r=><button key={r.month} aria-pressed={s.mode==='month'&&s.month===r.month} onClick={()=>{s.setAnchor(r.month+'-01');s.setMode('month')}}><span>{monthText(r.month)}</span><strong>{number(r.leads)}</strong><small>leads</small></button>)}</div><p className="summary-period-note">Hari atau bulan tanpa leads tetap ditampilkan sebagai 0. Riwayat tidak dihapus ketika periode diganti.</p></section>
 </div>;
}
