/** v25.16: smaller downloads for 22 sports assets behind `?assetDiet=1` (Codex asset-diet-v1, design/asset-diet-v1/INTEGRATION.md).
 * Off by default: nothing is imported or installed without the flag. With the flag, and only when the browser has
 * DecompressionStream and crypto.subtle, one fetch wrapper answers requests for the listed island paths with the packed
 * copy in assets/asset-diet-v1/ (ADI1 header + gzip), decoded and SHA-256 checked by asset-diet-decode.mjs (identical copy
 * of the pack's tools/decode.mjs). The loaders keep their own URL (so GLTFLoader resolves atlases and relative resources
 * from the original folder) and receive the same bytes as before (the crowd GLB comes back without Draco, as the pack
 * documents). No entry, a packed file that is missing or truncated, or a hash mismatch: the original request is made
 * unchanged. The query string is ignored for the lookup only. Counters in globalThis.__assetDiet. */
const VERSION_TAG='island-v2-20261107-43';
const ROOT=new URL('../',import.meta.url);
const PACK=new URL('../assets/asset-diet-v1/',import.meta.url);

export function assetDietEnabled(search=globalThis.location?.search||''){
  return new URLSearchParams(search).get('assetDiet')==='1';
}
export function assetDietCapable(g=globalThis){
  return typeof g.DecompressionStream==='function'&&Boolean(g.crypto?.subtle);
}
/** Island-relative path of a same-origin URL under the island root, without query or hash; null otherwise. */
export function islandPath(url,root=ROOT){
  let u;try{u=new URL(url,root);}catch{return null;}
  if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return null;
  try{return decodeURIComponent(u.pathname.slice(root.pathname.length));}catch{return null;}
}
const typeOf=path=>path.endsWith('.json')?'application/json':path.endsWith('.glb')?'model/gltf-binary':'application/octet-stream';

/** Builds the fetch replacement. Exported for tests (any fetch, decoder and index can be injected). */
export function createAssetDietFetch({fetch:baseFetch,index,decode,root=ROOT,pack=PACK,tag=VERSION_TAG,stats={hits:0,fallbacks:0,packedBytes:0,originalBytes:0,errors:[]}}){
  const anchors=new Map();
  const packed=path=>{
    const entry=index[path];
    const url=new URL(entry.file,pack);url.searchParams.set('v',tag);
    return baseFetch(url.href).then(r=>{if(!r.ok)throw new Error(`packed ${r.status}`);return r.arrayBuffer();})
      .then(bytes=>decode(bytes,entry,source));
  };
  // Pair bases (guard, wing, front-left wheel) stay decoded for the session so their partners can be rebuilt; a rejected
  // promise is removed so the next request tries again.
  const source=path=>{
    if(!index[path])return Promise.reject(new Error('Missing paired model'));
    if(!anchors.has(path))anchors.set(path,packed(path).catch(error=>{anchors.delete(path);throw error;}));
    return anchors.get(path);
  };
  const isAnchor=path=>Object.values(index).some(e=>e.anchor===path);
  const wrapped=async function assetDietFetch(input,init){
    const method=(init?.method||(typeof input==='object'&&input?.method)||'GET').toUpperCase();
    const url=typeof input==='string'?input:input instanceof URL?input.href:input?.url;
    const path=method==='GET'&&url?islandPath(url,root):null;
    if(!path||!Object.hasOwn(index,path))return baseFetch(input,init);
    try{
      const bytes=await (isAnchor(path)?source(path):packed(path));
      const entry=index[path];
      stats.hits++;stats.packedBytes+=entry.candidateBytes;stats.originalBytes+=entry.decodedBytes;
      return new Response(bytes.slice(0),{status:200,headers:{'Content-Type':typeOf(path),'Content-Length':String(bytes.byteLength)}});
    }catch(error){
      stats.fallbacks++;stats.errors.push(`${path}: ${error?.message||error}`);
      return baseFetch(input,init);
    }
  };
  wrapped.stats=stats;
  return wrapped;
}

let installed=null;
/** Installs the wrapper once per page when the flag is on and the browser can decode. Returns the stats or null. */
export async function installAssetDiet(g=globalThis){
  if(installed)return installed;
  if(!assetDietEnabled(g.location?.search||'')||!assetDietCapable(g)||typeof g.fetch!=='function')return null;
  const baseFetch=g.fetch.bind(g);
  try{
    const indexUrl=new URL('index.json',PACK);indexUrl.searchParams.set('v',VERSION_TAG);
    const response=await baseFetch(indexUrl.href);if(!response.ok)return null;
    const index=await response.json();
    const {decodeAsset}=await import('./asset-diet-decode.mjs?v=island-v2-20261107-43');
    const fetch=createAssetDietFetch({fetch:baseFetch,index,decode:decodeAsset});
    g.fetch=fetch;
    installed=Object.assign(fetch.stats,{entries:Object.keys(index).length});
    g.__assetDiet=installed;
    return installed;
  }catch{return null;}
}
