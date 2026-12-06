import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTariffText,resolveShipping} from './shipping.mjs';
test('uploaded province/regency/district PDF table resolves Baguala',()=>{
 const doc=parseTariffText('#### Kabupaten/Kota Ambon\nProvinsi   Kabupaten/Kota   Kecamatan/Distrik   Tarif dari Jakarta\nMaluku   Ambon   Baguala   Rp65.000\nMaluku   Ambon   Sirimau   Rp65.000');
 assert.equal(doc.entries.length,2);
 const result=resolveShipping([{text:'Alamat pengiriman: Baguala',outgoing:false}],[doc]);
 assert.equal(result.status,'found');assert.equal(result.value,65000);
});
