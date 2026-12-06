import {normalizePlace} from './shipping.mjs';
const topics={district:/kecamatan|distrik/i,village:/desa|kelurahan/i,regency:/kabupaten|\bkota\b/i};
export function addressContext(thread){
 const incoming=thread.filter(x=>!x.outgoing),text=incoming.map(x=>x.text).join('\n');
 const raw=incoming.filter(x=>/alamat|jalan|\bjln?\b|patokan|nomor\s*\d/i.test(x.text)).map(x=>x.text).join('\n');
 const asked=Object.fromEntries(Object.entries(topics).map(([key,re])=>[key,thread.filter(x=>x.outgoing&&/\?|boleh info|mohon|tolong/i.test(x.text)&&re.test(x.text)).length]));
 return {raw,text,asked,districtSupplied:/kecamatan|distrik|benar[^\n]{0,30}utara/i.test(text),nameSupplied:/nama(?: lengkap)?\s*[:,]/i.test(text),streetSupplied:/jalan|\bjln?\b/i.test(raw)};
}
export function addressProblems(reply,context){
 if(!context)return [];
 const questions=reply.split(/(?<=[?.!])\s+|\n/).filter(x=>/\?|boleh|mohon|tolong/i.test(x));
 const problems=[];
 for(const [key,re] of Object.entries(topics))if(questions.some(x=>re.test(x))&&((context.asked[key]??0)>0||(key==='district'&&context.districtSupplied)))problems.push('Jangan tanyakan ulang '+key+'. Pertahankan alamat pelanggan, rangkum yang sudah diketahui; bila data belum bisa diverifikasi, lanjutkan pengecekan admin tanpa mengulang permintaan.');
 if(context.nameSupplied&&questions.some(x=>/nama lengkap|nama penerima/i.test(x)))problems.push('Nama sudah diberikan, jangan diminta lagi.');
 if(context.streetSupplied&&questions.some(x=>/kirim.*alamat lengkap|minta.*alamat lengkap/i.test(x)))problems.push('Alamat sudah diberikan; tanyakan hanya satu bagian yang benar-benar belum ada dan belum ditanyakan.');
 return problems;
}
const cache=new Map();
export async function postalReference(context,shipping={},fetcher=fetch){
 if(!context.raw)return {status:'not_needed'};
 const deadline=Date.now()+5000;
 const get=async path=>{
  if(Date.now()>=deadline)throw Error('timeout');
  if(cache.has(path)&&cache.get(path).expires>Date.now())return cache.get(path).data;
  const response=await fetcher('https://www.emsifa.com/api-wilayah-indonesia/v2/'+path,{signal:AbortSignal.timeout(Math.max(1,Math.min(2500,deadline-Date.now()))),redirect:'error'});
  if(!response.ok)throw Error('lookup');const result=await response.json();
  if(!Array.isArray(result.data))throw Error('format');
  const data=result.data.filter(x=>typeof x.name==='string'&&/^[0-9.]+$/.test(x.id));
  if(cache.size>100)cache.clear();cache.set(path,{expires:Date.now()+3600000,data});return data;
 };
 const source=' '+normalizePlace(context.text)+' ',has=name=>source.includes(' '+normalizePlace(name)+' ');
 try{
  const provinces=(await get('provinces.json')).filter(x=>has(x.name)||normalizePlace(x.name)===normalizePlace(shipping.province)).sort((a,b)=>b.name.length-a.name.length);
  if(!provinces.length)return {status:'unverified'};
  const province=provinces[0],regencies=(await get('regencies/'+province.id+'.json')).filter(x=>has(x.name)||has(x.name.replace(/^(kabupaten|kota) /i,''))).slice(0,2);
  const matches=[];
  for(const regency of regencies){
   const districts=(await get('districts/'+regency.id+'.json')).filter(x=>has(x.name));
   for(const district of districts.slice(0,2)){
    const villages=(await get('villages/'+district.id+'.json')).filter(x=>has(x.name)&&/^\d{5}$/.test(String(x.postal_code)));
    for(const village of villages)matches.push({province:province.name,regency:regency.name,district:district.name,village:village.name,postal_code:village.postal_code});
   }
  }
  return matches.length===1?{status:'verified',source:'https://www.emsifa.com/api-wilayah-indonesia/',...matches[0]}:{status:matches.length?'ambiguous':'unverified'};
 }catch{return {status:'unavailable'};}
}
