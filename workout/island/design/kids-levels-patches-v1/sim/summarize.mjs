/** Validate paired raw evidence, hash its inputs, and replace only REPORT's table markers. */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {BASE,bundle as defaultBundle} from './prepare.mjs';
export const PROFILES=['k7','k9','k12'];
const ARMS=['before','after','adaptive','policy'];
const LABELS={tennis:'טניס',aliens:'חלליות',hoops:'כדורסל',naval:'ספינות',racing:'מרוצים',farm:'הגנת החווה'};
export const TARGET_RULES={tennis:{first:[1],early:[10],late:[25,26,27,28,29,30]},aliens:{first:[1],early:[10],late:[28,29,30]},hoops:{first:[1],guardLate:[25,30]},naval:{late:[25,30]},racing:{first:[1],early:[2]},farm:{first:[1],early:[3,10],late:[25,30,40]}};
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const round=(x,d=2)=>+x.toFixed(d);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const key=r=>[r.game,r.stage,r.profile,r.arm].join('/');
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
export function parseRows(text){
 let parsed;try{parsed=JSON.parse(text);}catch{parsed=text.trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));}
 const rows=Array.isArray(parsed)?parsed:parsed.rows;
 requireValue(Array.isArray(rows)&&rows.length>0,'Evidence must contain nonempty rows');return {rows,metadata:Array.isArray(parsed)?{}:parsed};
}
function wilson(wins,n){const z=1.96,p=wins/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [round(100*(c-h),1),round(100*(c+h),1)];}
function validatePolicyTrace(row){
 requireValue(row.series==='sequential-attempts','Policy row must identify its dependent series '+key(row));
 let state={step:0,losses:0,wins:0};
 const same=(a,b)=>a&&['step','losses','wins'].every(k=>a[k]===b[k]);
 for(const sample of row.samples){
  requireValue(same(sample.adaptiveBefore,state),'Policy before-state mismatch '+key(row)+' seed '+sample.seed);
  state={...state,losses:sample.win?0:state.losses+1,wins:sample.win?state.wins+1:0};
  if(state.losses===2){state.step=Math.min(2,state.step+1);state.losses=0;}
  if(state.wins===3){state.step=Math.max(0,state.step-1);state.wins=0;}
  requireValue(same(sample.adaptiveAfter,state),'Policy after-state mismatch '+key(row)+' seed '+sample.seed);
 }
}
export function validateRows(rows){
 const seen=new Set(),cases=new Map();
 for(const r of rows){
  const id=key(r);requireValue(!seen.has(id),'Duplicate cell '+id);seen.add(id);
  requireValue(Object.hasOwn(LABELS,r.game)&&Number.isInteger(r.stage)&&r.stage>=1&&PROFILES.includes(r.profile)&&ARMS.includes(r.arm),'Invalid identity '+id);
  requireValue(Number.isInteger(r.n)&&r.n>=30&&Array.isArray(r.samples)&&r.samples.length===r.n,'Sample count mismatch '+id);
  requireValue(r.samples.every(s=>Number.isInteger(s.seed)&&s.seed>=0&&typeof s.win==='boolean'&&Number.isFinite(s.seconds)&&s.seconds>=0),'Invalid sample '+id);
  if(r.game==='farm')requireValue(r.samples.every(s=>Number.isInteger(s.firePresses)&&Number.isInteger(s.lostTaps)&&s.lostTaps>=0&&s.firePresses>=s.lostTaps),'Invalid farm press/retry counters '+id);
  requireValue(new Set(r.samples.map(s=>s.seed)).size===r.n,'Duplicate seed '+id);
  if(r.seed0!==undefined)requireValue(Number.isInteger(r.seed0)&&r.seed0>=0&&r.samples.map(s=>s.seed).sort((a,b)=>a-b).every((seed,i)=>seed===r.seed0+i),'Seed range mismatch '+id);
  const wins=r.samples.filter(s=>s.win).length,pct=round(100*wins/r.n),seconds=round(mean(r.samples.map(s=>s.seconds)));
  requireValue(r.wins===wins&&r.winPct===pct,'Win count mismatch '+id);
  requireValue(Number.isFinite(r.meanSeconds)&&Math.abs(r.meanSeconds-seconds)<.011,'Mean seconds mismatch '+id);
  if(r.arm==='policy')validatePolicyTrace(r);
  if(r.arm==='policy')requireValue(r.ci95===null&&r.intervalAssumption==='dependent-series-no-binomial-interval','Policy must not claim an independent-sample interval '+id);
  else{const ci=wilson(wins,r.n);requireValue(Array.isArray(r.ci95)&&r.ci95.length===2&&r.ci95.every((x,i)=>Number.isFinite(x)&&Math.abs(x-ci[i])<=.11),'Wilson interval mismatch '+id);}
  const ck=[r.game,r.stage].join('/');if(!cases.has(ck))cases.set(ck,new Map());cases.get(ck).set(`${r.profile}/${r.arm}`,r);
 }
 for(const [id,cells]of cases){
  const optional=['adaptive','policy'].filter(arm=>[...cells.values()].some(r=>r.arm===arm));
  for(const profile of PROFILES){
   const required=['before','after',...optional];
   for(const arm of required)requireValue(cells.has(`${profile}/${arm}`),'Missing paired profile/arm '+id+'/'+profile+'/'+arm);
   const baseline=cells.get(`${profile}/after`).samples.map(s=>s.seed).sort((a,b)=>a-b).join(',');
   for(const arm of required)requireValue(cells.get(`${profile}/${arm}`).samples.map(s=>s.seed).sort((a,b)=>a-b).join(',')===baseline,'Unpaired seeds '+id+'/'+profile+'/'+arm);
  }
 }
 return cases;
}
function targetResults(rows){
 const map=new Map(rows.map(r=>[key(r),r])),results=[];
 for(const [game,types]of Object.entries(TARGET_RULES))for(const [type,stages]of Object.entries(types))for(const stage of stages){
  const late=type==='late'||type==='guardLate',profiles=late?['k7','k12']:['k7'];
  for(const profile of profiles){
   const bounds=type==='first'?[80,100]:late?(profile==='k7'?[30,50]:[40,60]):[60,80],row=map.get(key({game,stage,profile,arm:'after'}));
   results.push({game,stage,profile,type,guard:type==='guardLate',bounds,winPct:row?.winPct??null,n:row?.n??0,status:!row?'missing':row.winPct>=bounds[0]&&row.winPct<=bounds[1]?'pass':'fail'});
  }
 }
 return results;
}
function compactRow({samples,...row}){
 const times=samples.filter(s=>s.win).map(s=>s.seconds).sort((a,b)=>a-b);
 return {...row,durationKind:row.game==='hoops'?'nominal-game-clock':'elapsed-model-time',meanWinSeconds:times.length?round(mean(times)):null,p95WinSeconds:times.length?times[Math.ceil(times.length*.95)-1]:null,samplesSha256:hash(JSON.stringify(samples)),ci95:row.arm==='policy'?null:wilson(row.wins,row.n),intervalInterpretation:row.arm==='policy'?'dependent-series-no-binomial-interval':'Wilson-95-percent'};
}
export function buildSummary(bundle=defaultBundle){
 const sim=resolve(bundle,'sim'),inputs=readdirSync(sim).filter(p=>/-results\.(json|jsonl)$/.test(p)).sort();
 requireValue(inputs.length>0,'No raw *-results.json evidence files');
 const raw=[],sources=[],pairedReferences=[],holdoutRaw=[];
 for(const file of inputs){
  const bytes=readFileSync(resolve(sim,file)),{rows,metadata}=parseRows(bytes.toString('utf8'));
  if(rows.some(r=>r.game==='farm'))requireValue(metadata.firePressModel==='edge-triggered-retry-v1','Farm evidence must use edge-triggered-retry-v1 '+file);
  if(metadata.base!==undefined)requireValue(metadata.base===BASE,'Unexpected main base '+file);
  if(metadata.pairedAfter!==undefined){requireValue(Array.isArray(metadata.pairedAfter),'Invalid pairedAfter references '+file);pairedReferences.push(...metadata.pairedAfter);}
  const source='sim/'+file;sources.push({path:source,sha256:hash(bytes),bytes:bytes.length,rows:rows.length});
  rows.forEach((r,index)=>raw.push({...r,...(r.game==='farm'?{firePressModel:metadata.firePressModel}:{}),source,sourceRow:index}));
  if(metadata.holdout!==undefined){const h=metadata.holdout;requireValue(h&&Array.isArray(h.rows),'Invalid holdout '+file);validateRows(h.rows);requireValue(h.rows.every(r=>r.n===h.n&&r.seed0===h.seed0),'Holdout metadata mismatch '+file);holdoutRaw.push({source,seed0:h.seed0,n:h.n,rows:h.rows.map((r,index)=>({...r,source,sourceSection:'holdout.rows',sourceRow:index}))});}
 }
 validateRows(raw);
 for(const reference of pairedReferences){const canonical=raw.find(r=>key(r)===key({...reference,arm:'after'}));requireValue(canonical&&canonical.n===reference.n&&hash(JSON.stringify(canonical.samples))===reference.samplesSha256,'Adaptive baseline reference mismatch '+key(reference));}
 const patches=readdirSync(resolve(bundle,'patches')).filter(p=>p.endsWith('.patch')).sort().map(file=>{const bytes=readFileSync(resolve(bundle,'patches',file));return {path:'patches/'+file,sha256:hash(bytes),bytes:bytes.length};});
 const scripts=readdirSync(sim).filter(file=>file.endsWith('.mjs')).sort().map(file=>{const bytes=readFileSync(resolve(sim,file));return {path:'sim/'+file,sha256:hash(bytes),bytes:bytes.length};});
 const manifest={sources,patches,scripts},manifestSha256=hash(JSON.stringify(manifest));
 const rows=raw.map(compactRow).sort((a,b)=>key(a).localeCompare(key(b),undefined,{numeric:true}));
 const holdoutSeen=new Set();
 const holdouts=holdoutRaw.map(h=>{for(const r of h.rows){for(const sample of r.samples){const token=key(r)+'/'+sample.seed;requireValue(!holdoutSeen.has(token),'Repeated holdout cell/seed '+token);holdoutSeen.add(token);}const calibration=raw.find(c=>key(c)===key(r));requireValue(calibration,'Holdout has no calibration cell '+key(r));const seeds=new Set(calibration.samples.map(s=>s.seed));requireValue(r.samples.every(s=>!seeds.has(s.seed)),'Holdout seeds overlap calibration '+key(r));}const compact=h.rows.map(compactRow);return {...h,rows:compact,targets:targetResults(compact).filter(t=>compact.some(r=>r.game===t.game&&r.stage===t.stage))};});
 const targets=targetResults(rows),policyTargets=targetResults(rows.filter(r=>r.arm==='policy').map(r=>({...r,arm:'after'}))).filter(t=>rows.some(r=>r.arm==='policy'&&r.game===t.game&&r.stage===t.stage)),durationTargets=[];
 for(const stage of [25,30])for(const profile of PROFILES){const row=rows.find(r=>r.game==='naval'&&r.stage===stage&&r.profile===profile&&r.arm==='after');durationTargets.push({game:'naval',stage,profile,criterion:'meanWinSeconds < 240',n:row?.n??0,wins:row?.wins??0,meanWinSeconds:row?.meanWinSeconds??null,p95WinSeconds:row?.p95WinSeconds??null,status:!row?'missing':row.meanWinSeconds!==null&&row.meanWinSeconds<240?'pass':'fail'});}
 const counts={holdoutCells:holdouts.reduce((n,h)=>n+h.rows.length,0),holdoutRuns:holdouts.reduce((n,h)=>n+h.rows.reduce((m,r)=>m+r.n,0),0),cells:rows.length,runs:raw.reduce((n,r)=>n+r.n,0),cases:new Set(rows.map(r=>r.game+'/'+r.stage)).size,adaptiveCases:new Set(rows.filter(r=>r.arm==='adaptive').map(r=>r.game+'/'+r.stage)).size,policyCases:new Set(rows.filter(r=>r.arm==='policy').map(r=>r.game+'/'+r.stage)).size,targetsPassed:targets.filter(r=>r.status==='pass').length,targetsFailed:targets.filter(r=>r.status==='fail').length,targetsMissing:targets.filter(r=>r.status==='missing').length,durationTargetsPassed:durationTargets.filter(r=>r.status==='pass').length,durationTargetsFailed:durationTargets.filter(r=>r.status==='fail').length,durationTargetsMissing:durationTargets.filter(r=>r.status==='missing').length};
 return {base:BASE,manifestSha256,manifest,counts,rows,targets,durationTargets,policyTargets,holdouts};
}
const pct=x=>Number.isInteger(x)?String(x):x.toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
const sec=x=>Number.isInteger(x)?String(x):x.toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
function comparisonTable(summary,from,to){
 const index=new Map(summary.rows.map(r=>[key(r),r])),cases=[...new Set(summary.rows.filter(r=>r.arm===to).map(r=>r.game+'/'+r.stage))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const lines=['| משחק | שלב | בן 7, אחוז | בן 7, שניות | בן 9, אחוז | בן 9, שניות | בן 12, אחוז | בן 12, שניות | n לכל זרוע |','|---|---:|---:|---:|---:|---:|---:|---:|---|'];
 for(const id of cases){
  const [game,stageText]=id.split('/'),stage=Number(stageText),values=[],sizes=[];
  for(const profile of PROFILES){const a=index.get(key({game,stage,profile,arm:from})),b=index.get(key({game,stage,profile,arm:to}));requireValue(a&&b,'Missing table pair '+id+'/'+profile);values.push(`${pct(a.winPct)} → ${pct(b.winPct)}`,`${sec(a.meanSeconds)}${a.durationKind==='nominal-game-clock'?' (שעון)':''} → ${sec(b.meanSeconds)}${b.durationKind==='nominal-game-clock'?' (שעון)':''}`);sizes.push(`${a.n} / ${b.n}`);}
  lines.push(`| ${LABELS[game]} | ${stage} | ${values.join(' | ')} | ${new Set(sizes).size===1?sizes[0]:sizes.join('; ')} |`);
 }
 return lines.join('\n');
}
export function renderTables(summary){
 const lines=['## תוצאות לפני ואחרי','',comparisonTable(summary,'before','after'),'','כל תא הוא אחוז ניצחונות וזמן ממוצע בשניות. בכדורסל 360 הוא שעון משחק נומינלי קבוע, ואינו משך משחק שנמדד במנוע; ערכים אלה מסומנים בשעון. בשאר המשחקים מוצג זמן הסימולציה שחלף. אותם זרעים משמשים בשתי הזרועות. רווחי Wilson של 95 אחוז וכל הדגימות נמצאים בקובצי הנתונים. בסדרה אדפטיבית תלויה לא מוצג רווח סמך בינומי.'];
 for(const cohort of summary.holdouts){
  lines.push('','## זרעים נפרדים מהכיול','',`מקור: [${cohort.source.split('/').at(-1)}](${cohort.source}), seed0=${cohort.seed0}. ריצות אלה נבדקות בנפרד מהנתונים ששימשו לכיול. הן כוללות ${cohort.rows.reduce((n,r)=>n+r.n,0)} ריצות ואינן נכללות בספירת תאי הכיול. תוצאה מחוץ לטווח נשארת חריגה גם כשהכיול הראשי בתוך הטווח.`,'',comparisonTable(cohort,'before','after'),'','| משחק | שלב | פרופיל | יעד, אחוז | אחרי בזרעים הנפרדים, אחוז | סטטוס |','|---|---:|---|---|---:|---|');
  for(const t of cohort.targets)lines.push(`| ${LABELS[t.game]} | ${t.stage} | ${t.profile} | ${t.bounds.join('–')} | ${t.winPct===null?'—':pct(t.winPct)} | ${{pass:'בתוך הטווח',fail:'מחוץ לטווח',missing:'חסר'}[t.status]} |`);
 }
 if(summary.counts.adaptiveCases)lines.push('','## צעד אדפטיבי 0 לעומת 1','',comparisonTable(summary,'after','adaptive'));
 if(summary.counts.policyCases){
  lines.push('','## כיול קבוע לעומת סדרת ניסיונות אדפטיבית','','כל פרופיל מתחיל בצעד 0 ומשלים סדרה של 30 ניסיונות לפחות באותו שלב. המצב נשמר בין ניסיונות, ולכן הדגימות תלויות. הטבלה משווה אחרי התיקון בצעד קבוע מול הסדרה, ואינה מחליפה את בדיקת היעדים של הכיול הקבוע. לא מוצג בסדרה רווח סמך של דגימות בלתי תלויות.','',comparisonTable(summary,'after','policy'),'','| משחק | שלב | פרופיל | יעד השוואה, אחוז | סדרה, אחוז | n תלוי | אבחון הסדרה |','|---|---:|---|---|---:|---:|---|');
  for(const t of summary.policyTargets)lines.push(`| ${LABELS[t.game]} | ${t.stage} | ${t.profile} | ${t.bounds.join('–')} | ${t.winPct===null?'—':pct(t.winPct)} | ${t.n} | ${{pass:'בתוך הטווח',fail:'מחוץ לטווח',missing:'חסר'}[t.status]} |`);
 }
 lines.push('','## משך ריצות ניצחון בספינות','','משך מחושב בריצות שהסתיימו בניצחון בלבד. הקריטריון הוא ממוצע קטן מ-240 שניות לאחר התיקון. זמן של ריצת הפסד אינו מקצר מדד זה.','','| שלב | פרופיל | ניצחונות לפני / n | ניצחונות אחרי / n | ממוצע, שניות לפני → אחרי | אחוזון 95, שניות לפני → אחרי | סטטוס |','|---:|---|---|---|---:|---:|---|');
 const durationIndex=new Map(summary.rows.map(r=>[key(r),r]));
 for(const t of summary.durationTargets){const a=durationIndex.get(key({...t,arm:'before'})),b=durationIndex.get(key({...t,arm:'after'})),fmt=v=>v===undefined||v===null?'—':sec(v);lines.push(`| ${t.stage} | ${t.profile} | ${a?a.wins+' / '+a.n:'—'} | ${b?b.wins+' / '+b.n:'—'} | ${fmt(a?.meanWinSeconds)} → ${fmt(b?.meanWinSeconds)} | ${fmt(a?.p95WinSeconds)} → ${fmt(b?.p95WinSeconds)} | ${{pass:'קטן מ-240',fail:'לא הושג',missing:'חסר'}[t.status]} |`);}
 lines.push('','## בדיקת היעדים','',`${summary.counts.targetsPassed} תאים בתוך הטווח, ${summary.counts.targetsFailed} מחוץ לטווח, ${summary.counts.targetsMissing} חסרים. סטטוס היעד נבדק בנפרד מתקינות הנתונים. שלבי בקרת רגרסיה בכדורסל מסומנים בטבלה.`, '','| משחק | שלב | פרופיל | תחום | יעד, אחוז | אחרי, אחוז | n | סטטוס |','|---|---:|---|---|---|---:|---:|---|');
 for(const t of summary.targets)lines.push(`| ${LABELS[t.game]} | ${t.stage} | ${t.profile} | ${t.guard?'בקרת רגרסיה':t.type==='first'?'ראשון':t.type==='early'?'מוקדם':'מאוחר'} | ${t.bounds.join('–')} | ${t.winPct===null?'—':pct(t.winPct)} | ${t.n} | ${{pass:'בתוך הטווח',fail:'מחוץ לטווח',missing:'חסר'}[t.status]} |`);
 lines.push('','## קובצי המדידה','',`סה״כ ${summary.counts.runs} ריצות ב-${summary.counts.cells} תאים, ובנוסף ${summary.counts.holdoutRuns} ריצות ב-${summary.counts.holdoutCells} תאים של זרעים נפרדים. מזהה מניפסט SHA-256: \`${summary.manifestSha256}\`. המניפסט ב-[results.json](sim/results.json) מתעד את קובצי המקור, קובצי ה-patch וסקריפטי ההרצה בזמן האיגוד.`, '','| קובץ | תאים | בתים | SHA-256 |','|---|---:|---:|---|');
 for(const s of summary.manifest.sources)lines.push(`| [${s.path.split('/').at(-1)}](${s.path}) | ${s.rows} | ${s.bytes} | \`${s.sha256}\` |`);
 return lines.join('\n');
}
export function generate(bundle=defaultBundle){
 const summary=buildSummary(bundle),reportPath=resolve(bundle,'REPORT.md'),report=readFileSync(reportPath,'utf8');
 const pattern=/<!-- TABLES -->[\s\S]*?<!-- \/TABLES -->/g;requireValue([...report.matchAll(pattern)].length===1,'REPORT must contain exactly one TABLES marker pair');
 writeFileSync(resolve(bundle,'sim/results.json'),JSON.stringify(summary,null,2)+'\n');
 writeFileSync(reportPath,report.replace(pattern,'<!-- TABLES -->\n\n'+renderTables(summary)+'\n\n<!-- /TABLES -->'));
 return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('='))),summary=generate(args.bundle?resolve(args.bundle):defaultBundle);
 console.log(JSON.stringify(summary.counts));
}
