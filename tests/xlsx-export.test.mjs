import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryWorksheets,exportCategoryWorkbook,XLSX_MIME} from '../xlsx-export.js';

const db={
  columns:[
    {id:'storage',label:'Storage'},{id:'lot',label:'Lot #'},
    {id:'url',label:'Link'},{id:'unused',label:'Never filled'}
  ],
  items:[
    {id:'a',name:'C11 BODIPY',category:'Fluorescent probe',enteredAt:'2026-10-22T00:00:00Z',
      values:{storage:'-80 °C',lot:'00012',url:'https://example.org/?x=1&y=2'}},
    {id:'b',name:'C11 BODIPY',category:'Fluorescent probe',enteredAt:'2026-10-26T00:00:00Z',
      gone:true,values:{storage:'4 °C',lot:'00013'}},
    {id:'c',name:'A549',category:'Cell line',enteredAt:'2026-10-25T00:00:00Z',
      values:{url:'=SUM(1,2)'}}
  ]
};
function readStoredZip(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const decoder=new TextDecoder(),entries=new Map();
  let cursor=0;
  while(cursor+30<bytes.length&&view.getUint32(cursor,true)===0x04034b50){
    const compression=view.getUint16(cursor+8,true);
    assert.equal(compression,0,'entries should use stored compression');
    const length=view.getUint32(cursor+18,true);
    const nameLen=view.getUint16(cursor+26,true);
    const extra=view.getUint16(cursor+28,true);
    const name=decoder.decode(bytes.subarray(cursor+30,cursor+30+nameLen));
    const first=cursor+30+nameLen+extra;
    entries.set(name,decoder.decode(bytes.subarray(first,first+length)));
    cursor=first+length;
  }
  assert.equal(view.getUint32(bytes.length-22,true),0x06054b50,'missing ZIP central-directory ending');
  assert.equal(view.getUint16(bytes.length-12,true),entries.size,'central-directory entry count differs');
  return entries;
}

test('splits all versions by populated category and excludes completely empty fields',()=>{
  const sheets=categoryWorksheets(db);
  assert.equal(sheets.length,2);
  const probes=sheets.find(x=>x.name==='Fluorescent probe');
  const cells=sheets.find(x=>x.name==='Cell line');
  assert.equal(probes.rows.length,2,'both versions must be retained');
  assert.deepEqual(probes.columns.map(c=>c.label),
    ['Name','Storage','Lot #','Link','Gone / used up','Entry date and time']);
  assert.deepEqual(cells.columns.map(c=>c.label),['Name','Link','Entry date and time']);
  assert.equal(probes.rows[0][0],'C11 BODIPY');
  assert.equal(probes.rows[0][1],'4 °C','newest version is first');
  assert.equal(probes.rows[1][2],'00012','catalogue-like strings remain exact');
  assert.equal(probes.rows[0][4],'Yes');
  assert.equal(probes.rows[1][4],'');
});

test('creates a valid .xlsx ZIP package with Excel workbook, relationships and style parts',()=>{
  assert.equal(XLSX_MIME,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const bytes=exportCategoryWorkbook(db);
  assert.ok(bytes instanceof Uint8Array);
  const files=readStoredZip(bytes);
  for(const path of ['[Content_Types].xml','_rels/.rels','xl/workbook.xml',
    'xl/_rels/workbook.xml.rels','xl/styles.xml','xl/worksheets/sheet1.xml',
    'xl/worksheets/sheet2.xml'])assert.ok(files.has(path),path+' absent');
  assert.match(files.get('xl/workbook.xml'),/Fluorescent probe/);
  assert.match(files.get('xl/workbook.xml'),/Cell line/);
  assert.match(files.get('xl/styles.xml'),/<b\/>/);
  assert.match(files.get('xl/worksheets/sheet1.xml'),/<row r="1">/);
  assert.match(files.get('xl/worksheets/sheet1.xml'),/s="1"/);
  assert.doesNotMatch(files.get('xl/worksheets/sheet1.xml').split('</row>')[1],/s="1"/);
});

test('preserves Unicode and treats text beginning with equals as text, not a formula',()=>{
  const files=readStoredZip(exportCategoryWorkbook(db));
  const xml=[...files.entries()].filter(([name])=>name.startsWith('xl/worksheets/'))
    .map(([,s])=>s).join('');
  assert.match(xml,/-80 °C/);
  assert.match(xml,/https:\/\/example\.org\/\?x=1&amp;y=2/);
  assert.match(xml,/<t xml:space="preserve">=SUM\(1,2\)<\/t>/);
  assert.doesNotMatch(xml,/<f(?:\s|>)/);
});

test('sanitizes and deduplicates illegal or overlong worksheet names',()=>{
  const sample={columns:[],items:[
    {name:'1',category:'A/B',values:{}},
    {name:'2',category:'A:B',values:{}},
    {name:'3',category:'A very long category name that exceeds thirty one characters',values:{}},
    {name:'4',category:'History',values:{}}
  ]};
  const sheets=categoryWorksheets(sample);
  assert.equal(sheets.length,4);
  assert.equal(new Set(sheets.map(s=>s.name.toLowerCase())).size,4);
  for(const sheet of sheets){
    assert.ok(sheet.name.length<=31);
    assert.doesNotMatch(sheet.name,/[\[\]:*?/\\]/);
    assert.notEqual(sheet.name.toLowerCase(),'history');
  }
});

test('does not change the original database and refuses an empty export',()=>{
  const snapshot=JSON.stringify(db);
  exportCategoryWorkbook(db);
  assert.equal(JSON.stringify(db),snapshot);
  assert.throws(()=>exportCategoryWorkbook({columns:[],items:[]}),/at least one/);
});
