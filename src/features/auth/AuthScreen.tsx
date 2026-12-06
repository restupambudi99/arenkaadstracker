import {useEffect,useState,type FormEvent} from 'react';
import {Eye,EyeOff,ArrowRight,ArrowLeft,Check,Mail} from 'lucide-react';
import {api} from '../../lib/utils';
import './auth.css';

type Mode='login'|'register'|'forgot'|'reset';
type Props={mode:Mode;setMode:(mode:Mode)=>void;error:string;setError:(error:string)=>void;onSuccess:()=>Promise<void>;onResetDone:()=>void};
const titles={login:'Masuk ke Arenka',register:'Buat workspace',forgot:'Lupa kata sandi?',reset:'Kata sandi baru'};
const descriptions={login:'Lanjutkan mengelola chat, pesanan, dan hasil iklan Anda.',register:'Mulai mencatat perjalanan dari iklan sampai pesanan.',forgot:'Masukkan email akun Anda untuk menerima tautan pemulihan.',reset:'Buat kata sandi baru untuk kembali mengakses workspace Anda.'};

export default function AuthScreen({mode,setMode,error,setError,onSuccess,onResetDone}:Props){
  const [busy,setBusy]=useState(false),[visible,setVisible]=useState(false),[email,setEmail]=useState(''),[sent,setSent]=useState(false),[complete,setComplete]=useState(false);
  const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(!cooldown)return;const timer=window.setTimeout(()=>setCooldown(n=>n-1),1000);return()=>clearTimeout(timer);},[cooldown]);
  const change=(next:Mode)=>{setError('');setSent(false);setComplete(false);setVisible(false);setMode(next);};
  const token=new URLSearchParams(location.search).get('token')??'';
  const missingToken=mode==='reset'&&!/^[A-Za-z0-9_-]{40,50}$/.test(token);
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError('');
    const data=new FormData(event.currentTarget),password=String(data.get('password')??'');
    if((mode==='register'||mode==='reset')&&password!==data.get('confirmation')){setError('Kedua kata sandi belum sama. Periksa kembali.');return;}
    setBusy(true);
    try{
      if(mode==='forgot'){await api('/api/auth/forgot-password',{method:'POST',body:JSON.stringify({email})});setSent(true);setCooldown(30);return;}
      if(mode==='reset'){await api('/api/auth/reset-password',{method:'POST',body:JSON.stringify({token,password})});setComplete(true);return;}
      await api(`/api/auth/${mode==='register'?'register':'login'}`,{method:'POST',body:JSON.stringify({email,password,workspace:data.get('workspace')})});await onSuccess();
    }catch(error){setError(error instanceof Error?error.message:'Permintaan belum dapat diproses. Coba lagi.');}finally{setBusy(false);}
  };
  const showPassword=mode==='login'||mode==='register'||mode==='reset';
  return <main className="access-page">
    <header className="access-header"><a className="access-brand" href="/" aria-label="Arenka Trackers"><span className="access-mark">a</span><span>arenka<span className="access-brand-light">trackers</span></span></a><span className="access-header-note">Workspace bisnis Anda</span></header>
    <div className="access-grid">
      <aside className="access-context" aria-label="Tentang Arenka Trackers">
        <h2>Dari chat pertama <br/>sampai pesanan.</h2>
        <p>Satu tempat untuk membaca asal pelanggan dan mengelola hasil iklan.</p>
        <dl className="access-flow"><div><dt>Kode iklan</dt><dd>Kenali creative yang membawa pelanggan.</dd></div><div><dt>Percakapan</dt><dd>Kelola chat dan data pelanggan di workspace.</dd></div><div><dt>Pesanan</dt><dd>Catat konfirmasi dan kirim hasilnya ke Meta.</dd></div></dl>
        <p className="access-context-note">Masuk memakai akun yang terdaftar di workspace Anda.</p>
      </aside>
      <section className="access-panel" aria-labelledby="access-title">
        {mode!=='login'&&<button className="access-back" type="button" disabled={busy} onClick={()=>mode==='reset'?onResetDone():change('login')}><ArrowLeft size={16}/>Kembali ke masuk</button>}
        <h1 id="access-title">{complete?'Kata sandi diperbarui':sent?'Periksa email Anda':titles[mode]}</h1>
        <p className="access-description">{complete?'Kata sandi baru sudah tersimpan. Silakan masuk kembali.':sent?'Jika email terdaftar, tautan pemulihan dikirim ke alamat berikut.':descriptions[mode]}</p>
        {complete?<div className="access-result"><Check aria-hidden="true"/><p>Sesi lama sudah berakhir untuk melindungi akun Anda.</p><button className="access-primary" onClick={onResetDone}>Kembali ke masuk<ArrowRight size={17}/></button></div>:<form onSubmit={submit} aria-busy={busy}>
          {sent&&<div className="access-mail" role="status"><Mail size={18}/><span>{email}</span></div>}
          {sent&&<p className="access-help">Tautan berlaku 30 menit dan hanya bisa dipakai sekali. Periksa juga folder Spam.</p>}
          <fieldset disabled={busy} className={sent?'access-hidden-fields':''}>
            {mode==='register'&&<label>Nama workspace<input name="workspace" required maxLength={80} autoComplete="organization" placeholder="Nama bisnis atau tim"/></label>}
            {mode!=='reset'&&<label>Email<input name="email" type="email" required maxLength={160} autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@perusahaan.com"/></label>}
            {showPassword&&<label>Kata sandi<span className="access-password"><input name="password" type={visible?'text':'password'} required minLength={mode==='login'?1:12} maxLength={128} autoComplete={mode==='login'?'current-password':'new-password'} aria-describedby={mode==='login'?undefined:'password-help'}/><button type="button" aria-label={visible?'Sembunyikan kata sandi':'Tampilkan kata sandi'} aria-pressed={visible} onClick={()=>setVisible(n=>!n)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></label>}
            {(mode==='reset'||mode==='register')&&<><p id="password-help" className="access-help">Gunakan minimal 12 karakter. Gabungkan beberapa kata yang mudah Anda ingat.</p><label>Ulangi kata sandi<input name="confirmation" type={visible?'text':'password'} required minLength={12} maxLength={128} autoComplete="new-password"/></label></>}
          </fieldset>
          {mode==='login'&&<div className="access-forgot"><button type="button" onClick={()=>change('forgot')}>Lupa kata sandi?</button></div>}
          {missingToken&&<div className="access-error" role="alert">Tautan pemulihan tidak valid. Minta tautan baru melalui Lupa kata sandi.</div>}
          {error&&<div className="access-error" role="alert">{error}</div>}
          <button className="access-primary" disabled={busy||missingToken||(sent&&cooldown>0)} type="submit">{busy?'Memproses…':sent?(cooldown?`Kirim ulang dalam ${cooldown} dtk`:'Kirim ulang tautan'):mode==='login'?'Masuk ke workspace':mode==='register'?'Buat workspace':mode==='forgot'?'Kirim tautan pemulihan':'Simpan kata sandi baru'}{!busy&&!sent&&<ArrowRight size={17}/>}</button>
          {sent&&<button className="access-text-action" type="button" onClick={()=>setSent(false)}>Gunakan email lain</button>}
          {mode==='login'&&<p className="access-switch">Belum punya workspace? <button type="button" onClick={()=>change('register')}>Buat akun</button></p>}
          {mode==='register'&&<p className="access-switch">Sudah punya akun? <button type="button" onClick={()=>change('login')}>Masuk</button></p>}
        </form>}
      </section>
    </div>
    <footer className="access-footer"><span>Arenka Trackers</span><span>Akses pribadi untuk data bisnis Anda.</span></footer>
  </main>;
}
