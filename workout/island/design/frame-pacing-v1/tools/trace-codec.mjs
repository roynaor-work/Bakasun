/** Lossless, column-wise XOR of IEEE-754 binary64 bits. Node built-ins only.
 * Gzip then compresses small inter-frame bit changes instead of decimal strings.
 * Each .jsonl.gz record is decoded with decodeTraceRun; no numeric rounding.
 */
import assert from 'node:assert/strict';

function flatten(value,prefix='',out={}){
  for(const [key,child] of Object.entries(value)){
    const at=prefix?prefix+'/'+key:key;
    if(child&&typeof child==='object'&&!Array.isArray(child))flatten(child,at,out);
    else out[at]=child;
  }
  return out;
}
function encodeRows(rows){
  const flat=rows.map(row=>flatten(row)),paths=[...new Set(flat.flatMap(Object.keys))];
  const columns=paths.map(path=>{
    const values=flat.map(row=>row[path]),missing=flat.flatMap((row,i)=>Object.hasOwn(row,path)?[]:[i]);
    if(values.every(value=>typeof value==='number'&&Number.isFinite(value))){
      const buffer=Buffer.alloc(values.length*8),one=new DataView(new ArrayBuffer(8));let previous=0n;
      for(let i=0;i<values.length;i++){one.setFloat64(0,values[i],true);const bits=one.getBigUint64(0,true);buffer.writeBigUInt64LE(bits^previous,i*8);previous=bits;}
      return {path,xor64:buffer.toString('base64')};
    }
    return {path,values,...(missing.length?{missing}:{})};
  });
  return {rows:rows.length,columns};
}
function decodeRows(data){
  const rows=Array.from({length:data.rows},()=>({}));
  for(const column of data.columns){
    let values=column.values;
    if(column.xor64){
      const bytes=Buffer.from(column.xor64,'base64'),one=new DataView(new ArrayBuffer(8));let previous=0n;values=[];
      if(bytes.length!==data.rows*8)throw Error('Invalid binary64 trace length');
      for(let i=0;i<data.rows;i++){const bits=bytes.readBigUInt64LE(i*8)^previous;previous=bits;one.setBigUint64(0,bits,true);values.push(one.getFloat64(0,true));}
    }
    const missing=new Set(column.missing||[]),keys=column.path.split('/');
    for(let i=0;i<rows.length;i++)if(!missing.has(i)){
      let target=rows[i];for(const key of keys.slice(0,-1))target=target[key]??=( {} );target[keys.at(-1)]=values[i];
    }
  }
  return rows;
}
export function encodeTraceRun(run){
  if(run.codec==='xor64-columns-v1')return run;
  const {frames,skipped,...metadata}=run;
  const encoded={...metadata,codec:'xor64-columns-v1',frameColumns:encodeRows(frames),skippedColumns:encodeRows(skipped)};
  // Exact round-trip check on every real recorded frame, not a sampled test.
  const decoded=decodeTraceRun(encoded);assert.deepStrictEqual(decoded.frames,frames);assert.deepStrictEqual(decoded.skipped,skipped);
  return encoded;
}
export function decodeTraceRun(run){
  if(!run.codec)return run;
  if(run.codec!=='xor64-columns-v1')throw Error('Unknown trace codec');
  const {codec,frameColumns,skippedColumns,...metadata}=run;
  return {...metadata,frames:decodeRows(frameColumns),skipped:decodeRows(skippedColumns)};
}
