export const HTML_LIMIT = 200_000;
export type LandingDraft = {
  title: string; slug: string; description: string; body: string;
  cta_label: string; cta_phone: string; content_mode: 'text' | 'html';
  html_content: string; form_enabled: boolean; pixel_enabled: boolean; capi_enabled: boolean; published: boolean;
};
export const blankLanding: LandingDraft = {title:'',slug:'',description:'',body:'',cta_label:'Hubungi via WhatsApp',cta_phone:'',content_mode:'text',html_content:'',form_enabled:false,pixel_enabled:false,capi_enabled:false,published:false};
export function parseLanding(input: Record<string, unknown>): LandingDraft {
  const str = (key: string, max: number) => {const value=String(input[key]??'').trim();if(value.length>max)throw new Error(`${key} melebihi batas ${max} karakter.`);return value;};
  const yes=(key:string)=>input[key]===true||input[key]===1;
  const title=str('title',120),slug=str('slug',80).toLowerCase(),phone=str('cta_phone',30).replace(/[^0-9]/g,''),label=str('cta_label',60);
  if(!title||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length<3)throw new Error('Isi judul dan slug minimal 3 karakter, huruf kecil, angka, atau tanda hubung.');
  if(phone&&!/^[1-9]\d{7,14}$/.test(phone))throw new Error('Nomor WhatsApp harus memakai kode negara, misalnya 628123456789.');
  if(phone&&!label)throw new Error('Isi teks tombol WhatsApp.');
  const content_mode=input.content_mode==='html'?'html':'text',html_content=str('html_content',HTML_LIMIT);
  if(content_mode==='html'&&!/<[a-z][\s\S]*>/i.test(html_content))throw new Error('Masukkan kode HTML yang berisi elemen halaman.');
  const form_enabled=yes('form_enabled'),hasConnectedForm=content_mode==='html'&&/<form\b[\s\S]*?data-arenka-form(?:\s|=|>)/i.test(html_content);
  if((form_enabled||hasConnectedForm)&&!phone)throw new Error('Isi nomor WhatsApp tujuan dengan kode negara. Pelanggan diarahkan ke nomor ini setelah form berhasil disimpan.');
  return {title,slug,description:str('description',240),body:str('body',5000),cta_label:label,cta_phone:phone,content_mode,html_content,form_enabled,pixel_enabled:yes('pixel_enabled'),capi_enabled:yes('capi_enabled'),published:yes('published')};
}
export function escapeLanding(value: unknown) {return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
export function landingMarkup(page: LandingDraft) {
  if(page.content_mode==='html') return page.html_content;
  const esc=escapeLanding;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.7 system-ui;margin:0;background:#f5f6f4;color:#202b2c}main{max-width:720px;margin:60px auto;padding:32px;background:white;border:1px solid #dce3de;border-radius:12px}h1{line-height:1.15;font-size:clamp(30px,5vw,48px)}p{white-space:pre-line}@media(max-width:760px){main{margin:20px;padding:24px}}</style></head><body><main><h1>${esc(page.title)}</h1><p>${esc(page.description)}</p>${page.body.split(/\n{2,}/).map(s=>`<p>${esc(s)}</p>`).join('')}</main></body></html>`;
}
export function landingExtras(page: LandingDraft) {
  if(!page.form_enabled)return '';
  return `<section id="arenka-actions" style="font:16px/1.5 system-ui;max-width:720px;margin:24px auto;padding:24px;color:#202b2c;background:white;border:1px solid #dce3de;border-radius:12px">
    ${page.form_enabled?`<form data-arenka-form style="display:grid;gap:12px;margin-top:20px">
      <h2 style="margin:0">Form pemesanan</h2>
      <label>Nama<input name="name" required maxlength="120" style="display:block;width:100%;box-sizing:border-box;padding:12px"></label>
      <label>Nomor WhatsApp yang dapat dihubungi<input name="phone" type="tel" autocomplete="tel" required pattern="[+0-9 ()-]{8,30}" placeholder="628123456789" style="display:block;width:100%;box-sizing:border-box;padding:12px"></label>
      <label>Alamat lengkap beserta patokan rumah<textarea name="address" autocomplete="street-address" required maxlength="1000" rows="3" placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota, kode pos, dan patokan rumah" style="display:block;width:100%;box-sizing:border-box;padding:12px"></textarea></label>
      <label><input type="checkbox" name="contact_consent" required> Saya bersedia dihubungi mengenai pesanan ini.</label>
      <button type="submit" style="padding:12px;background:#225c57;color:white;border:0;border-radius:8px">Kirim pesanan</button>
      <p data-arenka-status role="status" aria-live="polite"></p>
    </form>`:''}</section>`;
}
export function parseLandingEvent(input: Record<string, unknown>) {
  const kind=String(input.kind),eventId=String(input.event_id??'');
  if(!['visit','click','lead'].includes(kind)||!/^lp-[a-f0-9-]{36}$/.test(eventId))throw new Error('Event tidak valid.');
  const fields=(input.fields&&typeof input.fields==='object'?input.fields:{}) as Record<string,unknown>;
  const name=String(fields.name??'').trim().slice(0,120),phone=String(fields.phone??'').replace(/[^0-9]/g,''),email=String(fields.email??'').trim().toLowerCase().slice(0,254),address=String(fields.address??'').trim();
  if(kind==='lead'&&(!name||!/^[1-9]\d{7,14}$/.test(phone)||fields.contact_consent!==true||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw new Error('Periksa nama, nomor WhatsApp, dan persetujuan dihubungi.');
  if(kind==='lead'&&(!address||address.length>1000))throw new Error('Isi alamat pemesanan, maksimal 1.000 karakter.');
  return {kind,eventId,name,phone,email,address,marketing:input.marketing===true};
}
