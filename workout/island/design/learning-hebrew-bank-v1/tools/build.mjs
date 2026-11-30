import {nouns,adjectives,contrasts,synonyms,verbs,letterNames,letters,strip,byAge} from './lexicon.mjs';
import {passages} from './passages.mjs';
import {rhymes,images,proverbs,links} from './language.mjs';
import {scenes} from './scenes.mjs';

export const BASE = '6806a715a5507a62b6e07193e89c91b2519187be';
export const TOPICS = ['inflection','reading','connectives','opposites','word-family','punctuation','rhyme','vocabulary','context','figurative','word-formation','editing','sounds','alphabet','synonyms','spelling','verbs','agreement','sentence-synonym','niqqud','proverbs','completion'];
export const LEVELS = [1,1,1,2,2,2,3,3];
export const spelling = `כדור בובה חלון מיטה סל סירה פרח מפה
עיפרון מחברת סרגל מגבת מפתח צלחת בקבוק שמיכה
שעון מברשת מסרק קערה תרמיל מטרייה ספסל כרית
מדף מעטפה שביל מרפסת גשרון מגירה מצפן משקפת
שלט תחנה מסלול תערוכה תרשים הזמנה יצור אלומה
מפגש הצעה ממצא תצפית ניסוי מסקנה פתרון השערה
טיעון עדות תהליך מגמה מחקר השוואה הסבר הכללה`.split(/\s+/);
export const normalize = s=>s.normalize('NFC').replace(/\s+/g,' ').trim();
export const bare = s=>strip(s).replace(/[ךםןףץ]/g,c=>({'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'}[c]));
export const spoken = s=>normalize(s.replace(/___/g,'הַמִּלָּה הַחֲסֵרָה').replace(/[״״"“”]/g,'').replace(/:/g,'.'));
export const spellSpeech = s=>[...s].map(c=>{
 const final={'ך':'כַּף סוֹפִית','ם':'מֵם סוֹפִית','ן':'נוּן סוֹפִית','ף':'פֵּא סוֹפִית','ץ':'צָדִי סוֹפִית'};
 return final[c]??letterNames[letters.indexOf(c)];
}).join(', ');

export function onset(word) {
 const clusters=word.normalize('NFD').match(/[א-ת][\u0591-\u05c7]*/g);
 const [c]=clusters;
 const l=c[0];
 if(l==='ב') return c.includes('ּ')?'b':'v';
 if(l==='כ') return c.includes('ּ')?'k':'ch';
 if(l==='פ') return c.includes('ּ')?'p':'f';
 if(l==='ש') return c.includes('ׂ')?'s':'sh';
 return ({א:'glottal',ע:'glottal',ט:'t',ת:'t',ק:'k',ח:'ch',ס:'s'})[l]??l;
}

function distractors(pool,correct,count=3) {
 const used=new Set([normalize(correct)]), out=[];
 for(const value of pool){const s=normalize(value);if(!used.has(s)){used.add(s);out.push(value);}if(out.length===count) break;}
 if(out.length!==count) throw Error(`Insufficient distractors for ${correct}`);
 return out;
}
const rotate=(xs,n)=>[...xs.slice(n),...xs.slice(0,n)];
const agreementIndex=(gender,plural)=>(plural?2:0)+(gender==='f'?1:0);
const timeWords=['אֶתְמוֹל','הַיּוֹם','מָחָר'];
const timeKeys=['past','present','future'];
// These rules apply only to the explicitly curated future stems in lexicon.mjs.
export function futureFor(verb,person){
 if(person==='she')return verb.future.replace(/^י/u,'תּ');
 if(person==='we')return verb.future.replace(/^י/u,'נ');
 if(person==='I'){
  const match=verb.future.match(/^י([ְִַ])/u);
  if(!match)throw Error(`Undocumented future prefix: ${verb.future}`);
  return verb.future.replace(/^י[ְִַ]/u,'א'+({'ִ':'ֶ','ַ':'ַ','ְ':'ֲ'}[match[1]]));
 }
 return verb.future;
}
const relations=['סִבָּה','תּוֹצָאָה','נִגּוּד','תְּנַאי','מַטָּרָה','סֵדֶר בַּזְּמַן','זְמַן','הַשְׁוָאָה','הוֹסָפָה','וִתּוּר'];
const simpleRelations=['לָמָּה זֶה קָרָה','מָה קָרָה בִּגְלַל זֶה','דָּבָר שׁוֹנֶה מִמַּה שֶּׁצִּפִּינוּ','מָה צָרִיךְ לִקְרוֹת כְּדֵי שֶׁזֶּה יִקְרֶה','מָה רוֹצִים לְהַשִּׂיג','מָה קָרָה אַחֲרֵי מָה','מָתַי זֶה קוֹרֶה','מָה דּוֹמֶה','עוֹד דָּבָר','מָה קָרָה לַמְרוֹת הַקֹּשִׁי'];
const relationLabel=(relation,age)=>age<=8?simpleRelations[relations.indexOf(relation)]:relation;
// Attach the subordinate prefix and point its following consonant where needed.
function connectedSentence(l){
 let right=l.right;
 if(l.word.endsWith('שֶׁ')){
  right=right.replace(/^([א-ת])([\u05b0-\u05c7]*)/u,(all,c,marks)=>/[אהחער]/.test(c)||marks.includes('ּ')?all:c+marks+'ּ');
  return `${l.left}, ${l.word}${right}`;
 }
 return `${l.left}, ${l.word} ${right}`;
}
const punctuation=['נְקֻדָּה','סִימַן שְׁאֵלָה','פְּסִיק','נְקוּדָתַיִם'];
const soundWords='מָטוֹס בַּיִת חָתוּל חֶבֶל גֶּשֶׁר גֶּזֶר צָב צִפּוֹר עֵץ עָנָן שֶׁמֶשׁ שָׁעוֹן סוּס סֵפֶר פַּרְפַּר פַּעֲמוֹן כֶּלֶב כּוֹבַע תּוּת תַּפּוּחַ רַכֶּבֶת רֶגֶל נֵר נַעַל אֲרוֹן אֶבֶן הַר הֶרֶס לֶחֶם לַיְלָה זֶבְרָה זַיִת דָּג דֶּלֶת יֶלֶד יָם'.split(' ');
const tips={
 inflection:'בִּדְקוּ אִם מְדֻבָּר בְּאֶחָד אוֹ בְּכַמָּה.',
 reading:'חִזְרוּ לַקֶּטַע וְחַפְּשׂוּ רֶמֶז לַתְּשׁוּבָה.',
 connectives:'חִשְׁבוּ אֵיךְ שְׁנֵי הַחֲלָקִים קְשׁוּרִים.',
 opposites:'חַפְּשׂוּ מַשְׁמָעוּת הֲפוּכָה.',
 'word-family':'חַפְּשׂוּ אוֹתִיּוֹת שֹׁרֶשׁ וּמַשְׁמָעוּת קְרוֹבָה.',
 punctuation:'בִּדְקוּ אִם יֵשׁ כָּאן שְׁאֵלָה, דִּוּוּחַ אוֹ רְשִׁימָה.',
 rhyme:'חִשְׁבוּ עַל הַצְּלִילִים בְּסוֹף הַמִּלָּה.',
 vocabulary:'חִשְׁבוּ מָה הַמִּלָּה מְתָאֶרֶת.',
 context:'קִרְאוּ אֶת כָּל הַמִּשְׁפָּט וְלֹא רַק אֶת הַמִּלָּה.',
 figurative:'הַבִּטּוּי מְצַיֵּר רַעְיוֹן בְּעֶזְרַת מִלִּים.',
 'word-formation':'חַפְּשׂוּ שֵׁם שֶׁל פְּעֻלָּה מֵאוֹתָהּ מִשְׁפָּחָה.',
 editing:'בִּדְקוּ הַתְאָמָה בְּמִין וּבְמִסְפָּר.',
 sounds:'חִשְׁבוּ עַל הָעִצּוּר שֶׁבִּתְחִלַּת הַמִּלָּה.',
 alphabet:'חִשְׁבוּ עַל סֵדֶר הָאוֹתִיּוֹת.',
 synonyms:'חַפְּשׂוּ מַשְׁמָעוּת קְרוֹבָה.',
 spelling:'בִּדְקוּ שֶׁלֹּא חֲסֵרָה אוֹ נוֹסְפָה אוֹת בָּאֶמְצַע.',
 verbs:'מִלַּת הַזְּמַן עוֹזֶרֶת לִבְחֹר אֶת הַנְּטִיָּה.',
 agreement:'שֵׁם הַתֹּאַר מַתְאִים לְשֵׁם הָעֶצֶם בְּמִין וּבְמִסְפָּר.',
 'sentence-synonym':'שִׁמְרוּ עַל מִי שֶׁפָּעַל וְעַל מַה שֶּׁקָּרָה.',
 niqqud:'בִּדְקוּ אֵיךְ אוֹמְרִים אֶת הַמִּלָּה הַמֻּכֶּרֶת.',
 proverbs:'חִשְׁבוּ עַל הַמֶּסֶר שֶׁל הַמִּקְרֶה.',
 completion:'קִרְאוּ אֶת הַמִּשְׁפָּט עִם כָּל אֶפְשָׁרוּת.',
};

/** Small construction records, retained as source rather than another generated answer-key file. */
export function specifications() {
 const out=[];
 for(let age=6;age<=12;age++){
  const ns=byAge(nouns,age), vs=byAge(verbs,age), ss=byAge(synonyms,age), os=byAge(contrasts,age), rs=byAge(rhymes,age), ps=byAge(passages,age), ims=byAge(images,age), ls=byAge(links,age), sc=byAge(scenes,age);
  for(const rows of [ns,vs,ss,os,rs,ps,ims,ls,sc]) if(rows.length!==8) throw Error(`Seed count ${age}`);
  for(const topic of TOPICS) for(let j=0;j<8;j++){
   const n=ns[j],v=vs[j],s=ss[j],o=os[j],r=rs[j],p=ps[j],im=ims[j],l=ls[j];
   const global=(age-6)*8+j;
   const difficulty=LEVELS[j];
   let prompt,correct,wrong,explanation,proof;
   const a=adjectives[(j+age-6)%adjectives.length];
   const plural=j>=3;
   const ai=agreementIndex(n.gender,plural);
   const noun=plural?n.plural:n.singular;
   if(topic==='inflection'){
    if(j<3){
     prompt=`מָה צוּרַת הָרַבִּים שֶׁל ״${n.singular}״?`;correct=n.plural;wrong=distractors(ns.map(x=>x.plural),correct);
     proof={rule:'noun',global,form:'plural'};
    }else if(j<6){
     prompt=`מָה צוּרַת הַיָּחִיד שֶׁל ״${n.plural}״?`;correct=n.singular;wrong=distractors(ns.map(x=>x.singular),correct);
     proof={rule:'noun',global,form:'singular'};
    }else{
     prompt=`אֵיךְ אוֹמְרִים ״${n.singular} ${a[agreementIndex(n.gender,false)]}״ בְּרַבִּים?`;
     correct=`${n.plural} ${a[agreementIndex(n.gender,true)]}`;
     wrong=[`${n.plural} ${a[agreementIndex(n.gender,false)]}`,`${n.singular} ${a[agreementIndex(n.gender,true)]}`,`${n.singular} ${a[agreementIndex(n.gender,false)]}`];
     proof={rule:'phrase-plural',global,adjective:adjectives.indexOf(a)};
    }
    explanation=`צוּרַת הַיָּחִיד הִיא ${n.singular}. צוּרַת הָרַבִּים הִיא ${n.plural}.`;
   }else if(topic==='reading'){
    prompt=`${p.passage} ${p.question}`;correct=p.correct;wrong=p.wrong;explanation=p.evidence;proof={rule:'reading',global};
   }else if(topic==='connectives'){
    prompt=`״${connectedSentence(l)}״. מָה הַקֶּשֶׁר?`;
    correct=relationLabel(l.relation,age);wrong=distractors(rotate(relations,j%relations.length).map(x=>relationLabel(x,age)),correct);
    explanation=`הַבִּטּוּי ״${l.word}״ מְקַשֵּׁר בֵּין הַחֲלָקִים. הַקֶּשֶׁר כָּאן הוּא: ${correct}.`;proof={rule:'relation',global};
   }else if(topic==='opposites'){
    prompt=j<6?`מָה הַהֵפֶךְ שֶׁל ״${o.left}״?`:`אֵיזֶה בִּטּוּי הָפוּךְ בְּמַשְׁמָעוּתוֹ לְ״${o.left}״?`;
    correct=o.right;wrong=distractors(rotate(os,j+1).map(x=>x.right),correct);explanation=`${o.left} וְגַם ${o.right} מְצַיְּנִים מַשְׁמָעוּיוֹת הֲפוּכוֹת.`;proof={rule:'opposite',global};
   }else if(topic==='word-family'){
    prompt=age<9?`מָה שַׁיָּךְ לַמִּשְׁפָּחָה שֶׁל ״${v.past}״?`:`אֵיזוֹ מִלָּה חוֹלֶקֶת שֹׁרֶשׁ עִם ״${v.infinitive}״?`;correct=v.relative;wrong=distractors(rotate(vs,j+1).map(x=>x.relative),correct);
    explanation=`${v.past} וְגַם ${v.relative} חוֹלְקִים שֹׁרֶשׁ וּמַשְׁמָעוּת קְרוֹבָה.`;proof={rule:'family',global};
   }else if(topic==='punctuation'){
    const statement=`${n.gender==='f'?'זוֹ':'זֶה'} ${n.singular}`;
    if(j===0||j===3){prompt=`״אֵיפֹה ${n.singular}״. אֵיזֶה סִימָן חָסֵר בַּסּוֹף?`;correct=punctuation[1];}
    else if(j===1||j===4){prompt=`״${statement}״. אֵיזֶה סִימָן מְסַיֵּם דִּוּוּחַ רָגִיל?`;correct=punctuation[0];}
    else if(j===2||j===5){prompt=`״הֵבֵאנוּ ${n.singular}, ${ns[(j+1)%8].singular} וְסֵפֶר״. מָה מַפְרִיד בֵּין הַפְּרִיטִים?`;correct=punctuation[2];}
    else if(j===6){prompt=`״הֵבֵאנוּ פְּרִיטִים ${n.singular} וְסֵפֶר״. מָה לִפְנֵי הַפֵּרוּט?`;correct=punctuation[3];}
    else {prompt=`״הוּא שָׁאַל אִם יֵשׁ ${n.singular}״. מָה מְסַיֵּם דִּוּוּחַ זֶה?`;correct=punctuation[0];}
    wrong=distractors(punctuation,correct);explanation=correct===punctuation[1]?'שְׁאֵלָה יְשִׁירָה מִסְתַּיֶּמֶת בְּסִימַן שְׁאֵלָה.':correct===punctuation[2]?'פְּסִיק מַפְרִיד בֵּין פְּרִיטִים בִּרְשִׁימָה.':correct===punctuation[3]?'נְקוּדָתַיִם יְכוֹלוֹת לָבוֹא לִפְנֵי פֵּרוּט.':'דִּוּוּחַ רָגִיל מִסְתַּיֵּם בִּנְקֻדָּה. גַּם דִּוּוּחַ עַל שְׁאֵלָה אֵינוֹ שְׁאֵלָה יְשִׁירָה.';
    proof={rule:'punctuation',kind:j===0||j===3?'question':j===2||j===5?'list':j===6?'detail':'statement'};
   }else if(topic==='rhyme'){
    prompt=`אֵיזוֹ מִלָּה מִתְחָרֶזֶת עִם ״${r.word}״?`;correct=r.mate;
    wrong=distractors(rotate(rhymes,j+age).filter(x=>x.ending!==r.ending).map(x=>x.mate),correct);
    explanation=`${r.word} וְגַם ${r.mate} מִסְתַּיְּמוֹת בִּצְלִילִים מַתְאִימִים לְחָרוּז.`;proof={rule:'rhyme',global};
   }else if(topic==='vocabulary'){
    prompt=`מָה פֵּרוּשׁ הַמִּלָּה ״${n.singular}״?`;correct=n.definition;wrong=distractors(rotate(ns,j+1).map(x=>x.definition),correct);
    explanation=`${n.singular}: ${n.definition}.`;proof={rule:'definition',global};
   }else if(topic==='context'){
    prompt=`״${s.sentence}״. מָה פֵּרוּשׁ ״${s.word}״ כָּאן?`;correct=s.equivalent;wrong=s.wrong;
    explanation=`בַּמִּשְׁפָּט הַזֶּה ״${s.word}״ קָרוֹב בְּמַשְׁמָעוּתוֹ לְ״${s.equivalent}״.`;proof={rule:'synonym',global};
   }else if(topic==='figurative'){
    prompt=`מָה הַכַּוָּנָה בַּבִּטּוּי ״${im.phrase}״?`;correct=im.meaning;wrong=im.wrong;
    explanation=`זֶה בִּטּוּי צִיּוּרִי. הַכַּוָּנָה הִיא: ${im.meaning}.`;proof={rule:'image',global};
   }else if(topic==='word-formation'){
    prompt=age<9?`מָה שֵׁם הַפְּעֻלָּה שֶׁל ״${v.infinitive}״?`:`מָה שֵׁם הַפְּעֻלָּה בְּמִשְׁפַּחַת ״${v.present}״?`;correct=v.action;wrong=distractors(rotate(vs,j+1).map(x=>x.action),correct);
    explanation=`שֵׁם הַפְּעֻלָּה הוּא ${v.action}. הַפֹּעַל הַמַּתְאִים הוּא ${v.infinitive}.`;proof={rule:'action',global};
   }else if(topic==='editing'){
    const bad=a[(ai+1)%4];
    prompt=j<6?`מָה מְתַקֵּן אֶת ״${noun} ${bad}״?`:`תַּקְּנוּ: ״${noun} ${noun} ${bad}״.`;
    correct=`${noun} ${a[ai]}`;wrong=a.filter((_,i)=>i!==ai).map(x=>`${noun} ${x}`);
    explanation=`הַצֵּרוּף הַתַּקִּין הוּא ״${correct}״. שֵׁם הַתֹּאַר מַתְאִים בְּמִין וּבְמִסְפָּר.`;proof={rule:'phrase',global,adjective:adjectives.indexOf(a),plural};
   }else if(topic==='sounds'){
    prompt=`אֵיזוֹ מִלָּה מַתְחִילָה בְּאוֹתוֹ עִצּוּר כְּמוֹ ״${n.singular}״?`;
    const pool=rotate(soundWords,j);
    correct=pool.find(x=>x!==n.singular&&onset(x)===onset(n.singular));
    if(!correct) throw Error(`No onset mate: ${n.singular}`);
    wrong=distractors(pool.filter(x=>onset(x)!==onset(n.singular)),correct);
    explanation=`${n.singular} וְגַם ${correct} מַתְחִילוֹת בְּאוֹתוֹ עִצּוּר.`;proof={rule:'onset',global};
   }else if(topic==='alphabet'){
    if(age<=8&&j<6){
     const last=j>=3, c=bare(n.singular)[last?bare(n.singular).length-1:0];correct=letterNames[letters.indexOf(c)];
     prompt=`מָה שֵׁם הָאוֹת ${last?'הָאַחֲרוֹנָה':'הָרִאשׁוֹנָה'} בַּמִּלָּה ״${n.singular}״?`;
     wrong=distractors(rotate(letterNames,j+age),correct);proof={rule:'letter',global,last};
     explanation=`שֵׁם הָאוֹת ${last?'הָאַחֲרוֹנָה':'הָרִאשׁוֹנָה'} בְּ״${n.singular}״ הוּא ${correct}.`;
    }else{
     const choices=[n.singular,...distractors(rotate(nouns.filter(x=>x.age<=age),global%16).map(x=>x.singular),n.singular)];
     const sorted=[...choices].sort((a,b)=>bare(a)<bare(b)?-1:bare(a)>bare(b)?1:0);
     correct=sorted[j>=6?3:0];wrong=choices.filter(x=>x!==correct);
     prompt=`מָה בָּא ${j>=6?'אַחֲרוֹן':'רִאשׁוֹן'} בַּמִּלּוֹן: ${choices.join(', ')}?`;
     explanation=`מַשְׁוִים אוֹת אַחַר אוֹת. הַסֵּדֶר הוּא: ${sorted.join(', ')}.`;proof={rule:'sort',last:j>=6};
    }
   }else if(topic==='synonyms'){
    prompt=`מָה קָרוֹב בְּמַשְׁמָעוּתוֹ לְ״${s.equivalent}״?`;correct=s.word;wrong=s.wrong;
    explanation=`${s.word} קָרוֹב בְּמַשְׁמָעוּתוֹ לְ״${s.equivalent}״ בַּהֶקְשֵׁר: ${s.sentence}.`;proof={rule:'reverse-synonym',global};
   }else if(topic==='spelling'){
    prompt=`מָה הַכְּתִיב הַמָּלֵא שֶׁל ״${n.singular}״?`;correct=spelling[global];
    const i=Math.max(1,Math.floor(correct.length/2));
    const candidates=[correct.slice(0,i)+correct[i]+correct.slice(i),correct.slice(0,i)+'י'+correct.slice(i),correct.slice(0,i)+'ו'+correct.slice(i),correct.slice(0,i)+'א'+correct.slice(i)];
    if(correct.length>2)candidates.unshift(correct.slice(0,i)+correct.slice(i+1));
    wrong=distractors(candidates,correct);
    explanation=`הַכְּתִיב הַמָּלֵא הַתַּקִּין נִקְרָא כָּאן כְּשֵׁמוֹת אוֹתִיּוֹת: ${spellSpeech(correct)}.`;proof={rule:'spelling',global};
   }else if(topic==='verbs'){
    if(j<6){
     const t=j<3?0:2;
     const person=j<3?'he':j===3?'she':j===4?'we':'I';
     const pronoun=({he:'הוּא',she:'הִיא',we:'אֲנַחְנוּ',I:'אֲנִי'})[person];
     prompt=`הַשְׁלִימוּ: ״${timeWords[t]} ${pronoun} ___״. הַפֹּעַל: ${v.infinitive}.`;
     correct=t===2?futureFor(v,person):v.past;wrong=distractors([v.past,v.present,v.future,v.action],correct);proof={rule:'tense',global,tense:timeKeys[t],person};
     explanation=`בַּמִּשְׁפָּט הַזֶּה הַצּוּרָה הַמַּתְאִימָה הִיא: ${pronoun} ${correct}. מִלַּת הַזְּמַן הִיא ${timeWords[t]}.`;
    }else{
     prompt=`מָה הַסֵּדֶר עָבָר, הֹוֶה, עָתִיד שֶׁל ״${v.infinitive}״?`;
     correct=[v.past,v.present,v.future].join(', ');
     wrong=[[v.future,v.present,v.past],[v.present,v.past,v.future],[v.past,v.future,v.present]].map(x=>x.join(', '));proof={rule:'tense-order',global};
     explanation=`בֶּעָבָר: ${v.past}. בַּהֹוֶה: ${v.present}. בֶּעָתִיד: ${v.future}.`;
    }
   }else if(topic==='agreement'){
    prompt=`הַשְׁלִימוּ שֵׁם תֹּאַר: ״${noun} ___״.`;correct=a[ai];wrong=a.filter((_,i)=>i!==ai);
    explanation=`${noun} ${correct} הוּא צֵרוּף עִם הַתְאָמָה בְּמִין וּבְמִסְפָּר.`;proof={rule:'agreement',global,adjective:adjectives.indexOf(a),plural};
   }else if(topic==='sentence-synonym'){
    prompt=`מָה אוֹמֵר דָּבָר דּוֹמֶה: ״${s.sentence}״?`;
    correct=s.sentence.replace(s.word,s.equivalent);wrong=s.wrong.map(x=>s.sentence.replace(s.word,x));
    if(correct===s.sentence) throw Error(`Missing replacement in ${s.sentence}`);
    explanation=`הַהַחְלָפָה בְּ״${s.equivalent}״ שׁוֹמֶרֶת עַל הָרַעְיוֹן הָעִקָּרִי.`;proof={rule:'paraphrase',global};
   }else if(topic==='niqqud'){
    prompt=`מָה הַנִּקּוּד לַפֵּרוּשׁ: ${n.definition}?`;correct=n.singular;
    const vowel=/[\u05b0-\u05bb\u05c7]/u, original=n.singular.match(vowel)?.[0];
    wrong=distractors([... 'ִֵֶַָֻ'].filter(c=>c!==original).map(c=>n.singular.replace(vowel,c)),correct);
    explanation=`לְפִי הַפֵּרוּשׁ הַמִּלָּה הִיא ${n.singular}. שְׁאָר הַצּוּרוֹת מְשַׁנּוֹת אֶת הַתְּנוּעָה.`;proof={rule:'niqqud',global};
   }else if(topic==='proverbs'){
    const row=sc[j],pr=proverbs[row.index];
    prompt=`${row.text} מָה מַתְאִים בְּיוֹתֵר?`;correct=pr[0];
    wrong=distractors(proverbs.filter((_,i)=>i!==row.index&&!(row.index===0&&i===10)&&!(row.index===10&&i===0)).map(x=>x[0]),correct);
    explanation=`הַמֶּסֶר הוּא: ${pr[1]}.`;proof={rule:'proverb',global};
   }else if(topic==='completion'){
    prompt=`הַשְׁלִימוּ: ״___ ${n.gender==='f'?'הִיא':'הוּא'} ${n.definition}״.`;correct=n.singular;
    wrong=distractors(rotate(ns,j+1).map(x=>x.singular),correct);explanation=`${n.singular}: ${n.definition}.`;proof={rule:'completion',global};
   }
   out.push({age,topic,difficulty,prompt:normalize(prompt),correct:normalize(correct),wrong:wrong.map(normalize),hint:tips[topic],explanation:normalize(explanation),proof});
  }
 }
 return out;
}

/** Determine acceptable options from a documented relation, without using q.answer. */
export function acceptable(q,proof) {
 const g=proof.global,n=nouns[g],v=verbs[g],s=synonyms[g];
 let expected;
 switch(proof.rule){
  case 'noun':expected=n[proof.form];break;
  case 'phrase-plural':expected=`${n.plural} ${adjectives[proof.adjective][agreementIndex(n.gender,true)]}`;break;
  case 'reading':expected=passages[g].correct;break;
  case 'relation':expected=relationLabel(links[g].relation,q.age);break;
  case 'opposite':expected=contrasts[g].right;break;
  case 'family':expected=v.relative;break;
  case 'punctuation':expected=({question:'סִימַן שְׁאֵלָה',list:'פְּסִיק',detail:'נְקוּדָתַיִם',statement:'נְקֻדָּה'})[proof.kind];break;
  case 'rhyme':return q.options.map((option,i)=>rhymes.some(x=>normalize(x.mate)===option&&x.ending===rhymes[g].ending)?i:-1).filter(i=>i>=0);
  case 'definition':expected=n.definition;break;
  case 'synonym':expected=s.equivalent;break;
  case 'image':expected=images[g].meaning;break;
  case 'action':expected=v.action;break;
  case 'phrase':expected=`${proof.plural?n.plural:n.singular} ${adjectives[proof.adjective][agreementIndex(n.gender,proof.plural)]}`;break;
  case 'onset':return q.options.map((option,i)=>onset(option)===onset(n.singular)?i:-1).filter(i=>i>=0);
  case 'letter':{const word=bare(n.singular);expected=letterNames[letters.indexOf(word[proof.last?word.length-1:0])];break;}
  case 'sort':{const sorted=[...q.options].sort((a,b)=>bare(a)<bare(b)?-1:bare(a)>bare(b)?1:0);expected=sorted[proof.last?3:0];break;}
  case 'reverse-synonym':expected=s.word;break;
  case 'spelling':expected=spelling[g];break;
  case 'tense':expected=proof.tense==='future'?futureFor(v,proof.person):v[proof.tense];break;
  case 'tense-order':expected=[v.past,v.present,v.future].join(', ');break;
  case 'agreement':expected=adjectives[proof.adjective][agreementIndex(n.gender,proof.plural)];break;
  case 'paraphrase':expected=s.sentence.replace(s.word,s.equivalent);break;
  case 'niqqud':expected=n.singular;break;
  case 'proverb':expected=proverbs[scenes[g].index][0];break;
  case 'completion':expected=n.singular;break;
  default:throw Error(`Unknown rule: ${proof.rule}`);
 }
 return q.options.flatMap((option,i)=>option===normalize(expected)?[i]:[]);
}

export function build() {
 const specs=specifications(), proofs=new Map();
 const questions=specs.map((spec,index)=>{
  const number=index%176+1,id=`hebrew-${spec.age}-${String(number).padStart(3,'0')}`;
  const options=rotate([spec.correct,...spec.wrong],(spec.age+index)%4);
  const q={id,domain:'hebrew',topic:spec.topic,age:spec.age,difficulty:spec.difficulty,prompt:spec.prompt,options,answer:options.indexOf(spec.correct),hint:normalize(spec.hint),explanation:spec.explanation,
   speech:{prompt:spoken(spec.prompt),options:options.map(x=>spec.topic==='spelling'?normalize(spellSpeech(x)):spoken(x)),hint:spoken(spec.hint),explanation:spoken(spec.explanation)},followUps:{correct:'',incorrect:''}};
  const accepted=acceptable(q,spec.proof);
  if(accepted.length!==1||accepted[0]!==q.answer) throw Error(`Answer rule failed: ${id} ${spec.topic}`);
  proofs.set(id,spec.proof);return q;
 });
 for(const q of questions){
  const group=questions.filter(x=>x.age===q.age&&x.topic===q.topic);
  const pos=group.indexOf(q),next=group.filter(x=>x.difficulty===Math.min(3,q.difficulty+1)&&x.id!==q.id);
  const back=group.filter(x=>x.difficulty===Math.max(1,q.difficulty-1)&&x.id!==q.id);
  q.followUps.correct=next[pos%next.length].id;
  q.followUps.incorrect=back[pos%back.length].id;
 }
 return {questions,proofs};
}
