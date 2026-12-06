import test from 'node:test';
import assert from 'node:assert/strict';
import { greetingCode } from './ctwa-codes.mjs';
import { confirmedOrder } from './confirmed-order.mjs';

export const orderThread = [
  {id:'greeting',text:'Halo, saya tertarik (AdsKyV1)',outgoing:false},
  {id:'details',text:'Nama: Rina Putri\nAlamat: Jalan Kenanga 12, Kecamatan Melati, Kota Bandung\nPatokan: Samping masjid Al Ikhlas\nSaya pesan Koyo Kaki, 2 pcs',outgoing:false},
  {id:'recap',source:'ai',outgoing:true,text:'Nama: Rina Putri\nAlamat: Jalan Kenanga 12, Kecamatan Melati, Kota Bandung\nPatokan: Samping masjid Al Ikhlas\nProduk: Koyo Kaki\nJumlah: 2 pcs\nTotal: Rp100.000\nBalas YA PESAN jika sudah benar.'},
  {id:'confirmed',text:'YA PESAN',outgoing:false},
];
const context={instructions:'Koyo Kaki harga Rp50.000. Gratis ongkir Pulau Jawa.',shipping:{status:'java'},products:[{name:'Koyo Kaki',price:'50000'}]};

test('greeting recognizes product and creative without mistaking click IDs or partial codes',()=>{
  for(const [text,format,sequence] of [['(AdsKyV1)','V',1],['AdsAbC2','C',2],['Halo AdsKoyoG12 ya','G',12]]){
    const code=greetingCode(text);assert.equal(code.format,format);assert.equal(code.sequence,sequence);
  }
  for(const text of ['xAdsKyV1x','AdsKyV0','AdsKyV1_ads','AdsKyV1 atau AdsKyC2','AdsV1','ctwa_clid'])assert.equal(greetingCode(text),null,text);
});
test('only a customer-approved recap with sourced details and money becomes an order',()=>{
  const result=confirmedOrder(orderThread,context);assert.equal(result.value,100000);assert.equal(result.quantity,2);assert.equal(result.confirmation_key,'recap');
  assert.equal(confirmedOrder(orderThread.slice(0,-1),context),null);
  for(const text of ['belum, alamat salah','nanti dulu','YA PESAN tapi ganti alamat'])assert.equal(confirmedOrder([...orderThread.slice(0,-1),{id:'x',outgoing:false,text}],context),null);
  const natural=orderThread.map(item=>item.id==='details'?{...item,text:'Saya Rina Putri, pesan Koyo Kaki 2 pcs. Kirim ke Jalan Kenanga 12, Kecamatan Melati, Kota Bandung. Patokannya Samping masjid Al Ikhlas.'}:item);
  assert.equal(confirmedOrder(natural,context).value,100000);
  for(const change of [text=>text.replace('Rp100.000','Rp999.999'),text=>text.replace('Rina Putri','Orang Lain'),text=>text.replace('Jumlah: 2 pcs','Jumlah: 3 pcs'),text=>text.replace('Jumlah: 2 pcs',''),text=>text.replace('Total: Rp100.000','Total: belum final')]){
    const altered=orderThread.map(item=>item.id==='recap'?{...item,text:change(item.text)}:item);assert.equal(confirmedOrder(altered,context),null);
  }
});
