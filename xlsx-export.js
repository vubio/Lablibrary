// Minimal dependency-free Excel (.xlsx) export for a static GitHub Pages site.
// All cells use inline strings: catalogue numbers, dates, IDs and text beginning
// with "=" remain literal text. The only font styling is a bold header row.
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const UTF8=new TextEncoder();

export const XLSX_MIME=MIME;

function xml(value){
  return String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'')
    .replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
function text(value){
  const s=String(value??'');
  if(s.length>32767)throw new Error('An inventory cell exceeds Excel’s 32,767-character limit.');
  return s;
}
function excelColumn(index){
  let n=index+1,label='';
  while(n){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26);}
  return label;
}
function sheetName(label,used){
  let base=String(label||'Uncategorized').replace(/[\[\]:*?/\\]/g,'-')
    .replace(/^'+|'+$/g,'').trim().slice(0,31)||'Uncategorized';
  if(base.toLocaleLowerCase()==='history')base='History data';
  let name=base,n=2;
  while(used.has(name.toLocaleLowerCase())){
    const suffix=' ('+(n++)+')';
    name=base.slice(0,31-suffix.length)+suffix;
  }
  used.add(name.toLocaleLowerCase());
  return name;
}

/** Build one worksheet per populated category, containing every saved version. */
export function categoryWorksheets(db){
  const items=Array.isArray(db?.items)?db.items:[];
  const groups=new Map();
  for(const item of items){
    const category=String(item.category||'Uncategorized').trim()||'Uncategorized';
    if(!groups.has(category))groups.set(category,[]);
    groups.get(category).push(item);
  }
  const usedNames=new Set();
  const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  return [...groups.entries()].sort((a,b)=>collator.compare(a[0],b[0]))
    .map(([category,records])=>{
      const custom=(Array.isArray(db?.columns)?db.columns:[])
        .filter(col=>col&&typeof col.id==='string'&&typeof col.label==='string')
        .filter(col=>records.some(item=>String(item.values?.[col.id]??'').trim()!==''));
      const columns=[{id:'name',label:'Name'},...custom.map(col=>({id:col.id,label:col.label}))];
      if(records.some(item=>item.gone===true))
        columns.push({id:'gone',label:'Gone / used up'});
      if(records.some(item=>String(item.enteredAt||'').trim()))
        columns.push({id:'enteredAt',label:'Entry date and time'});
      const values=records.slice().sort((a,b)=>collator.compare(a.name,b.name)||
        (Date.parse(b.enteredAt||'')||0)-(Date.parse(a.enteredAt||'')||0));
      const rows=values.map(item=>columns.map(col=>{
        if(col.id==='name')return text(item.name);
        if(col.id==='gone')return item.gone===true?'Yes':'';
        if(col.id==='enteredAt')return text(item.enteredAt||'');
        return text(item.values?.[col.id]??'');
      }));
      return {name:sheetName(category,usedNames),category,columns,rows};
    });
}
function worksheetXml(sheet){
  const headers=sheet.columns.map(col=>col.label);
  const values=[headers,...sheet.rows];
  const widths=headers.map((header,i)=>{
    let longest=String(header).length;
    for(const row of sheet.rows)longest=Math.max(longest,String(row[i]??'').length);
    return Math.max(12,Math.min(38,longest+2));
  });
  const cols=widths.map((width,i)=>
    '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
  const rows=values.map((row,r)=>{
    const cells=row.map((value,c)=>{
      if(r>0&&(value===''||value==null))return '';
      const addr=excelColumn(c)+(r+1);
      return '<c r="'+addr+'" t="inlineStr"'+(r===0?' s="1"':'')+
        '><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
    }).join('');
    return '<row r="'+(r+1)+'">'+cells+'</row>';
  }).join('');
  const last=excelColumn(headers.length-1)+values.length;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="'+NS+'"><dimension ref="A1:'+last+'"/>'+
    '<cols>'+cols+'</cols><sheetData>'+rows+'</sheetData></worksheet>';
}
const STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<styleSheet xmlns="'+NS+'">'+
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'+
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'+
  '<fills count="2"><fill><patternFill patternType="none"/></fill>'+
  '<fill><patternFill patternType="gray125"/></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'+
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function filesForSheets(sheets){
  const relationships=sheets.map((sheet,i)=>
    '<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('');
  const workbookSheets=sheets.map((sheet,i)=>
    '<sheet name="'+xml(sheet.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('');
  const types=sheets.map((_,i)=>
    '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('');
  return [
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?>'+
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+types+'</Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?>'+
      '<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?>'+
      '<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets>'+workbookSheets+'</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?>'+
      '<Relationships xmlns="'+PKG+'">'+relationships+
      '<Relationship Id="rId'+(sheets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',STYLES],
    ...sheets.map((sheet,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',worksheetXml(sheet)])
  ];
}

function crc32(bytes){
  let crc=0xFFFFFFFF;
  for(const b of bytes){
    crc^=b;
    for(let bit=0;bit<8;bit++)crc=crc&1?0xEDB88320^(crc>>>1):crc>>>1;
  }
  return (crc^0xFFFFFFFF)>>>0;
}
// ZIP "stored" entries are fully supported by Excel and need no external library.
function zip(files){
  const chunks=[],central=[];
  let offset=0,centralBytes=0;
  for(const [name,content] of files){
    const filename=UTF8.encode(name),data=UTF8.encode(content);
    const crc=crc32(data),length=data.length;
    const local=new Uint8Array(30+filename.length);
    const l=new DataView(local.buffer);
    l.setUint32(0,0x04034B50,true);l.setUint16(4,20,true);
    l.setUint32(14,crc,true);l.setUint32(18,length,true);l.setUint32(22,length,true);
    l.setUint16(26,filename.length,true);
    local.set(filename,30);
    chunks.push(local,data);
    const record=new Uint8Array(46+filename.length);
    const c=new DataView(record.buffer);
    c.setUint32(0,0x02014B50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);
    c.setUint32(16,crc,true);c.setUint32(20,length,true);c.setUint32(24,length,true);
    c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
    record.set(filename,46);central.push(record);
    offset+=local.length+length;centralBytes+=record.length;
  }
  if(files.length>65535||offset+centralBytes>0xFFFFFFFF)
    throw new Error('Excel export exceeds this browser exporter’s ZIP size limit.');
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054B50,true);e.setUint16(8,files.length,true);
  e.setUint16(10,files.length,true);e.setUint32(12,centralBytes,true);
  e.setUint32(16,offset,true);
  const result=new Uint8Array(offset+centralBytes+end.length);
  let cursor=0;
  for(const chunk of [...chunks,...central,end]){result.set(chunk,cursor);cursor+=chunk.length;}
  return result;
}

/** Returns a valid .xlsx file as bytes; no library data is sent to any server. */
export function exportCategoryWorkbook(db){
  const sheets=categoryWorksheets(db);
  if(!sheets.length)throw new Error('Add at least one inventory record before exporting Excel.');
  return zip(filesForSheets(sheets));
}
