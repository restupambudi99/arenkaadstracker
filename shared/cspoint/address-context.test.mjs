import test from 'node:test';
import assert from 'node:assert/strict';
import {addressContext,addressProblems,postalReference} from './address-context.mjs';
test('confirmed district and already asked village do not cause another address interrogation',()=>{
 const thread=[{outgoing:false,text:'Nama lengkap, Bekti Mulyani, kecamatan Trikora Utara, alamat jln Mandala nomor 10 Jayapura Papua, di atas gedung negara'}, {outgoing:true,text:'Boleh info desa/kelurahannya serta Kota atau Kabupaten Jayapura?'},{outgoing:false,text:'Benar Trikora utara'}];
 const context=addressContext(thread);
 assert.ok(addressProblems('Boleh info nama kecamatan dan kelurahannya, Kak?',context).length);
 assert.ok(addressProblems('Boleh nama lengkap penerima?',context).length);
 assert.equal(addressProblems('Alamat yang Kakak kirim sudah saya catat. Admin membantu pengecekan wilayah.',context).length,0);
 assert.ok(context.raw.includes('jln Mandala nomor 10'));
});
test('postal lookup uses public numeric region IDs and only accepts one verified village',async()=>{
 const fixtures={'provinces.json':[{id:'91',name:'Papua'}],'regencies/91.json':[{id:'91.71',name:'Kota Jayapura'}],'districts/91.71.json':[{id:'91.71.01',name:'Jayapura Utara'}],'villages/91.71.01.json':[{id:'91.71.01.1001',name:'Gurabesi',postal_code:'99111'}]};
 const calls=[]; const fetcher=async url=>{calls.push(url);return Response.json({data:fixtures[url.split('/v2/')[1]]??[]})};
 const result=await postalReference(addressContext([{outgoing:false,text:'Alamat: jalan Melati, Gurabesi, Jayapura Utara, Kota Jayapura, Papua'}]),{},fetcher);
 assert.equal(result.status,'verified');assert.equal(result.postal_code,'99111');assert.ok(calls.every(url=>!url.includes('Melati')));
 const ambiguous=await postalReference(addressContext([{outgoing:false,text:'Alamat: jalan Melati, Jayapura Utara, Kota Jayapura, Papua'}]),{},fetcher);assert.equal(ambiguous.status,'unverified');
});
