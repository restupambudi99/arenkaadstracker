import test from 'node:test';
import assert from 'node:assert/strict';
import readExcelFile from 'read-excel-file/node';
import {summaryExcel,summaryCsv,summaryTsv,summaryExportTable,summaryExportFilename} from '../src/features/summary/summary-export.ts';

const fixture=()=>({from:'2026-12-06',to:'2026-12-08',offset:420,generated_at:'2026-12-08T08:00:00Z',leads:35,closing:4,revenue:951000,spend:0,roas:null,events:40,daily:[{day:'2026-12-06',leads:1,closing:1},{day:'2026-12-07',leads:31,closing:3},{day:'2026-12-08',leads:3,closing:0}],monthly:Array.from({length:12},(_,i)=>({month:'2026-'+String(i+1).padStart(2,'0'),leads:i===11?35:0,closing:i===11?4:0})),sources:[{source:'WhatsApp QR',count:35}],stages:[{status:'Masuk WA',count:31},{status:'Closing',count:4}]});

test('XLSX opens with four sheets and preserves dates, numeric values, blanks and cohort totals',async()=>{
 const source=fixture();source.sources[0].source='=1+1';
 const bytes=await summaryExcel(source);assert.equal(String.fromCharCode(bytes[0],bytes[1]),'PK');
 const sheets=await readExcelFile(Buffer.from(bytes));assert.deepEqual(sheets.map(s=>s.sheet),['Ringkasan','Leads harian','Riwayat bulanan','Sumber dan tahap']);
 const overview=sheets[0].data;assert.equal(overview[1][1],source.from);assert.equal(overview[2][1],source.to);assert.equal(overview[3][1],'WIB (UTC+7)');assert.equal(overview[7][1],35);assert.equal(overview[8][1],4);assert.equal(overview[9][1],951000);assert.equal(overview[10][1],0);assert.equal(overview[11][1],null);
 const daily=sheets[1].data;assert.equal(daily.length,5);assert.ok(daily[1][0] instanceof Date);assert.equal(daily[1][0].toISOString(),'2026-12-06T00:00:00.000Z');assert.equal(daily[2][1],'Senin');assert.equal(daily[2][4],2026);assert.equal(daily[2][5],31);assert.equal(daily[3][6],0);assert.equal(daily.at(-1)[5],35);assert.equal(daily.slice(1,-1).reduce((s,r)=>s+r[5],0),overview[7][1]);
 const monthly=sheets[2].data;assert.equal(monthly.length,14);assert.equal(monthly[12][0],'Desember');assert.equal(monthly.at(-1)[2],35);assert.equal(sheets[3].data[1][1],'=1+1');
 assert.equal(source.daily[1].leads,31);
});

test('CSV and clipboard exports follow day/month/year mode and retain timezone and zero counts',()=>{
 const source=fixture(),table=summaryExportTable(source,'month');assert.equal(table.length,4);assert.equal(table[2][0],'2026-12-07');assert.equal(table[2][1],'Senin');assert.equal(table[2][5],31);assert.equal(table[3][6],0);assert.equal(table[2].at(-1),'WIB (UTC+7)');
 const yearly=summaryExportTable(source,'year');assert.equal(yearly.length,13);assert.deepEqual(yearly[12].slice(0,4),['Desember',2026,35,4]);
 const csv=summaryCsv(source,'month');assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('"2026-12-07","Senin"'));assert.ok(csv.includes('\r\n'));assert.ok(summaryTsv(source,'month').includes('2026-12-07\tSenin\t7\tDesember\t2026\t31\t3'));
 assert.ok(summaryExportFilename(source,'xlsx').endsWith('UTC7.xlsx'));
 const day={...source,from:'2026-12-08',daily:[source.daily[2]],leads:3,closing:0};assert.equal(summaryExportTable(day,'day').length,2);
 const safe=summaryCsv({...source,from:'=1+1'},'month');assert.ok(safe.includes('"\'=1+1"'));
});

test('a real zero ROAS remains numeric zero rather than being exported as missing',async()=>{
 const source={...fixture(),roas:0,revenue:0,spend:100000};const sheets=await readExcelFile(Buffer.from(await summaryExcel(source)));assert.equal(sheets[0].data[11][1],0);assert.equal(sheets[0].data[10][1],100000);
});
