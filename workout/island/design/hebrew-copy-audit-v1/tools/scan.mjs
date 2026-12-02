import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

// Node's bundled parser. This audit runs locally with Node 24 --expose-internals.
const require = createRequire(import.meta.url);
const {parse,parseExpressionAt} = require('internal/deps/acorn/acorn/dist/acorn');
const BASE = '589b632ee2de36de772a72ce31e38a1010d3abf5';
const prefix = 'workout/island/';
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {encoding:'utf8'}).trim();
const paths = execFileSync('git', ['ls-tree', '-rz', '--name-only', BASE, '--', prefix], {
  cwd:root, encoding:'utf8', maxBuffer:8_000_000
}).split('\0').filter(Boolean).map(path=>path.slice(prefix.length));
const metadataFile = /(?:^|\/)(?:provenance|LICENSE|measurements|evidence)\.json$/i;
const archive = /^(?:tests|tools|notes|verification|vendor)\//;
const copyScript = /\.[cm]?js$/;
const excluded = /(?:^|\/)(?:vendor|qa-[^/]+|tests?|verification|docs?)\//;
const bankPath = /^assets\/learning-v[23]\/data\/[^/]+\.json$/;
const importedDesign = /^design\/(?:hud-kit\/(?!demo)|viewer\/(?:animation|retarget)\.js$|variants\/apply-variant\.js$|ui-kit-v2\/ui-kit\.css$|racing-tracks-v2\/tracks\.mjs$|controls\/(?:soccer|interaction)\.json$|screens\/manifest\.json$)/;
const vectorPath = /^[Mm]\s*[-\d.]+.*[LlCcQqZz]/;
const uppercaseWords = /^[A-Z][A-Z0-9 /.-]{2,}$/;
const Semitic = /\p{Script=Hebrew}|\p{Script=Arabic}/u;
const proseKey = /^(?:alt|label|caption|description|title|subtitle|displayName|hint|message|prompt|voice|heading|instructions|shortName|longName|accessibleName|buttonText)$/i;
const sinkProperty = /^(?:textContent|innerText|innerHTML|outerHTML|title|alt|placeholder|ariaLabel)$/;
const sinkAttribute = /^(?:aria-label|aria-description|alt|title|placeholder|label)$/i;
const compare = (a,b)=>a<b?-1:a>b?1:0;
const rows = [];
const files = {};
const parseErrors = [];

function add(path, line, column, kind, anchor, value) {
  if (!value.trim()) return;
  rows.push({path,line,column,kind,anchor,text:value});
}

function offsets(source) {
  const starts = [0];
  for (const match of source.matchAll(/\n/g)) starts.push(match.index+1);
  return index=>{
    let lo=0, hi=starts.length;
    while(lo+1<hi) {
      const mid=(lo+hi)>>1;
      if(starts[mid]<=index)lo=mid; else hi=mid;
    }
    return [lo+1,index-starts[lo]+1];
  };
}

function entities(value) {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos|nbsp|excl));/gi, (match,decimal,hex,name)=>{
    const number=decimal?Number(decimal):hex?parseInt(hex,16):null;
    if(number!==null)return number<=0x10ffff?String.fromCodePoint(number):match;
    return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',excl:'!'}[name.toLowerCase()];
  });
}

function markup(path, source, at, base=0, asset=false, original=source) {
  const emit = (index,kind,anchor,value) => {
    const clean=entities(value.replace(/\s+/g,' ').trim());
    if(clean && (!asset || Semitic.test(clean) || /[A-Za-z]/.test(clean))) {
      add(path,...at(base+index),kind,anchor,clean);
    }
  };
  let silent=null, visibleTag=null;
  const pattern=/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</gi;
  for(const match of source.matchAll(pattern)) {
    const value=match[0];
    if(value.startsWith('<!'))continue;
    const tag=value.match(/^<(\/?)([\w:-]+)/);
    if(tag) {
      const [,close,name]=tag;
      if(['script','style'].includes(name))silent=close?null:name;
      if(['title','desc','text','tspan'].includes(name))visibleTag=close?null:name;
      if(close||silent)continue;
      for(const attr of value.matchAll(/\b([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        if(sinkAttribute.test(attr[1])||attr[1]==='content'&&/\bname=["'](?:description|application-name)["']/.test(value)) {
          emit(match.index+attr.index,asset?'asset-metadata':'attribute',attr[1],(attr[2]??attr[3]??attr[4]));
        }
      }
    } else if(!silent&&(!asset||visibleTag)) {
      const raw=original.slice(match.index,match.index+value.length);
      const trimmed=raw.trim();
      if(trimmed)emit(match.index+raw.indexOf(trimmed),asset?(visibleTag==='text'||visibleTag==='tspan'?'asset-text':'asset-metadata'):'markup',visibleTag??'',trimmed);
    }
  }
}

function inspectScript(path, source, at) {
  let tree;
  try {tree=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true});}
  catch(error){parseErrors.push({path,error:error.message});return;}
  function name(node){return node?.name??node?.value??node?.property?.name??node?.property?.value??'';}
  function usage(node, parents) {
    let child=node;
    for(const parent of parents) {
      if(parent.type==='Property'&&parent.key===child)return null;
      if(parent.type==='CallExpression'||parent.type==='NewExpression') {
        const callee=name(parent.callee);
        const index=parent.arguments.indexOf(child);
        const [attribute]=parent.arguments;
        if(callee==='t'||callee==='translate')return /^[a-z][\w.-]*$/.test(node.value??'')?null:'candidate';
        if(callee==='setAttribute'&&index===1&&sinkAttribute.test(attribute?.value??''))return 'attribute';
        if(path==='minigames/boar-island/weapon-polish.mjs'&&callee==='label'&&index===1)return 'canvas';
        if(['fillText','strokeText','createTextNode','SpeechSynthesisUtterance','speak','alert','confirm','prompt'].includes(callee)&&index===0)return callee==='speak'||callee==='SpeechSynthesisUtterance'?'voice':callee.endsWith('Text')?'canvas':'direct';
        if((['el','node','element','create','appendText'].includes(callee)&&index===2||['button','btn','label','toastText'].includes(callee)&&index===0))return 'direct';
        break;
      }
      if(parent.type==='AssignmentExpression'&&parent.right===child&&sinkProperty.test(name(parent.left)))return 'direct';
      if(parent.type==='Property'&&parent.value===child&&proseKey.test(name(parent.key)))return /voice/i.test(name(parent.key))?'voice':'data-label';
      if(parent.type==='VariableDeclarator'&&proseKey.test(name(parent.id)))return 'data-label';
      if(!['ArrayExpression','ConditionalExpression','LogicalExpression','SequenceExpression','BinaryExpression','ChainExpression'].includes(parent.type))break;
      child=parent;
    }
    return 'candidate';
  }
  function walk(node,parents=[]) {
    const parent=parents[0];
    if(node.type==='Literal'&&typeof node.value==='string'||node.type==='TemplateLiteral') {
      if(!['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression','TaggedTemplateExpression'].includes(parent?.type)) {
        const kind=usage(node,parents);
        const value=node.type==='Literal'?node.value:node.quasis.map((part,i)=>{
          const expr=node.expressions[i];
          return (part.value.cooked??part.value.raw)+(expr?'$'+'{'+source.slice(expr.start,expr.end)+'}':'');
        }).join('');
        const comparable=value.replace(/\$\{[^}]*\}/g,'');
        const isMarkup=/<(?:button|div|span|svg|img|p|strong|small|section|h[1-6]|style|input|label|li|a|b|i|dialog|table|article|br|kbd)(?:\s|>|\/)/i.test(comparable);
        if(kind&&isMarkup) {
          // Put every dynamic expression back into its own source span for line attribution.
          const raw=node.type==='TemplateLiteral'?source.slice(node.start+1,node.end-1):value;
          const safe=node.type==='TemplateLiteral'?node.expressions.reduceRight((text,expr)=>{
            const start=expr.start-node.start-1;
            const end=expr.end-node.start-1;
            return text.slice(0,start)+text.slice(start,end).replace(/[<>"']/g,'·')+text.slice(end);
          },raw):raw;
          markup(path,safe,at,node.start+1,false,raw);
        } else if(kind&&(Semitic.test(comparable)||(kind!=='candidate'&&/[^\s]/.test(comparable)||uppercaseWords.test(comparable)&&comparable.includes(' ')&&!vectorPath.test(comparable)))) {
          if(!/^[-#./\w]+\.(?:m?js|css|json|png|webp|glb|svg)$/i.test(value)) {
            add(path,node.loc.start.line,node.loc.start.column+1,kind,'',value);
          }
        }
      }
    }
    for(const [key,child] of Object.entries(node)) {
      if(key==='loc')continue;
      if(Array.isArray(child)) {for(const item of child)if(item?.type)walk(item,[node,...parents]);}
      else if(child?.type)walk(child,[node,...parents]);
    }
  }
  walk(tree);
}

function inspectJson(path, source, at) {
  if(bankPath.test(path)) {
    const bank=parseExpressionAt(source,0,{ecmaVersion:'latest'});
    function leaves(node,locator,kind) {
      if(node.type==='Literal'&&typeof node.value==='string') {
        add(path,...at(node.start),kind,locator,node.value);
      } else if(node.type==='ArrayExpression') {
        node.elements.forEach((child,index)=>leaves(child,locator+'/'+index,kind));
      } else if(node.type==='ObjectExpression') {
        for(const {key,value} of node.properties) {
          if(key.value!=='lang')leaves(value,locator+'/'+key.value,kind);
        }
      }
    }
    for(const question of bank.elements) {
      const id=question.properties.find(({key})=>key.value==='id').value.value;
      for(const {key,value} of question.properties) {
        if(['prompt','options','hint','explanation','speech'].includes(key.value)) {
          leaves(value,id+'/'+key.value,key.value==='speech'?'bank-voice':'bank-display');
        }
      }
    }
  } else if(/^data\/strings\.he(?:\.v246)?\.json$/.test(path)) {
    const dictionary=JSON.parse(source);
    const keys=[];
    for(const m of source.matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")\s*,?/gm)) {
      const key=JSON.parse(m[1]);
      keys.push(key);
      add(path,...at(m.index+m[0].indexOf(m[1])),path.includes('v246')?'dictionary-legacy':'dictionary',key,JSON.parse(m[2]));
    }
    const duplicates=keys.filter((key,i)=>keys.indexOf(key)!==i);
    const dictionaryKeys=Object.keys(dictionary).length;
    const metric=path.includes('v246')?'legacyDictionary':'dictionary';
    files[metric+'Keys']=dictionaryKeys;
    files[metric+'DuplicateKeys']=[...new Set(duplicates)];
    if(new Set(keys).size!==dictionaryKeys)throw Error('Dictionary source locator is incomplete');
  } else {
    const token=/"(?:[^"\\]|\\.)*"/g;
    for(const m of source.matchAll(token)) {
      if(/^\s*:/.test(source.slice(m.index+m[0].length)))continue;
      const value=JSON.parse(m[0]);
      const key=source.slice(Math.max(0,m.index-80),m.index).match(/"([^"]+)"\s*:\s*$/)?.[1]??'';
      if(Semitic.test(value)||path.endsWith('.webmanifest')&&/^(?:name|short_name|description)$/.test(key)||proseKey.test(key)&&/\s/.test(value)) {
        add(path,...at(m.index),path.endsWith('.webmanifest')?'manifest':'data',key,value);
      }
    }
  }
}

for(const path of paths) {
  const area=path.includes('/')?path.split('/')[0]:'(root)';
  files[area]=(files[area]??0)+1;
  if(archive.test(path)||excluded.test(path)||metadataFile.test(path)||path.startsWith('design/')&&!importedDesign.test(path))continue;
  if(path.startsWith('assets/')&&!/\.(?:svg|json|[cm]?js|css)$/.test(path))continue;
  if(!/\.(?:[cm]?js|html?|webmanifest|json|svg|css)$/.test(path))continue;
  const source=readFileSync(resolve(root,prefix,path),'utf8');
  const at=offsets(source);
  files.scanned=(files.scanned??0)+1;
  if(copyScript.test(path)) inspectScript(path,source,at);
  else if(/\.(?:html?|svg)$/.test(path)) markup(path,source,at,0,path.endsWith('.svg'));
  else if(path.endsWith('.css')) {
    for(const m of source.matchAll(/(?<![-\w])content\s*:\s*(['"])((?:\\.|(?!\1).)*?)\1/g)) {
      const value=m[2].replace(/\\([0-9a-f]{1,6})\s?/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)));
      add(path,...at(m.index),'css','content',value);
    }
  } else inspectJson(path,source,at);
}

rows.sort((a,b)=>compare(a.path,b.path)||a.line-b.line||a.column-b.column||compare(a.kind,b.kind));
console.log(JSON.stringify({base:BASE,files,parseErrors,rows}));
