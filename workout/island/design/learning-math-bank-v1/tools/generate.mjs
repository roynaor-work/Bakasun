import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {R, N, F, equation} from './language.mjs';

export const BASE = '6806a715a5507a62b6e07193e89c91b2519187be';
export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const TOPICS = ['numbers','operations','groups','geometry','measurement','parts','place_value','data','patterns','word_problems'];
export const LABELS = ['מִסְפָּרִים וּסְפִירָה','פְּעֻלּוֹת חֶשְׁבּוֹן','קְבוּצוֹת, כֶּפֶל וְחִלּוּק','גֵּאוֹמֶטְרִיָּה','מְדִידוֹת','שְׁבָרִים וַאֲחוּזִים','עֵרֶךְ הַמָּקוֹם','נְתוּנִים וּגְרָפִים','חֲשִׁיבָה וּתְבָנִיּוֹת','בְּעָיוֹת מִלּוּלִיּוֹת'];
const C = (value, error) => ({value, error});
const scalar = value => typeof value === 'object' ? value : N(value);
const plain = s => ({display:s, speech:s});
const plusWrong = (a,b) => !Number.isInteger(a)||!Number.isInteger(b)
  ? [C(Math.abs(a-b),'subtract-instead-of-add'),C(a+b*10,'misalign-decimal-one-place'),C(a+b*100,'misalign-decimal-two-places'),C(a,'ignore-second-quantity')]
  : [C(Math.abs(a-b),'subtract-instead-of-add'), C(a+b-1,'count-start-twice'), C(a+b+1,'one-extra-count'), C(a,'ignore-second-quantity')];
const minusWrong = (a,b) => !Number.isInteger(a)||!Number.isInteger(b)
  ? [C(a+b,'add-instead-of-subtract'),C(a-b/10,'misalign-decimal-one-place'),C(a-b/100,'misalign-decimal-two-places'),C(b,'report-removed-quantity')]
  : [C(a+b,'add-instead-of-subtract'),C(a-b+1,'include-start-in-count'),C(a-b-1,'one-extra-subtraction'),C(b,'report-removed-quantity')];
const timesWrong = (a,b) => [C(a+b,'add-instead-of-multiply'),C((a-1)*b,'omit-one-group'),C(a*(b-1),'omit-one-in-each-group'),C((a+1)*b,'include-extra-group'),C(a*b+1,'one-extra-count')];
const H = {
  count:'סִפְרוּ בְּסֵדֶר וּבִדְקוּ אֶת גֹּדֶל הַצַּעַד.',
  add:'צָרְפוּ אֶת הַכַּמֻּיּוֹת. אֶפְשָׁר לְהַשְׁלִים עֲשֶׂרֶת.',
  sub:'הַתְחִילוּ בַּכַּמּוּת הַגְּדוֹלָה וְהוֹרִידוּ אֶת הַכַּמּוּת הַשְּׁנִיָּה.',
  group:'סִפְרוּ כַּמָּה יֵשׁ בְּכָל קְבוּצָה וְכַמָּה קְבוּצוֹת יֵשׁ.',
  divide:'חַלְּקוּ לִקְבוּצוֹת שָׁווֹת. בִּדְקוּ בְּאֶמְצָעוּת צֵרוּף הַקְּבוּצוֹת.',
  part:'הַחֲלָקִים שָׁוִים בְּגָדְלָם. בִּדְקוּ כַּמָּה חֲלָקִים מַרְכִּיבִים שָׁלֵם.',
  place:'בִּדְקוּ אֶת מְקוֹם הַסִּפְרָה, וְלֹא רַק אֶת הַסִּפְרָה עַצְמָהּ.',
  data:'קִרְאוּ אֶת כָּל הַנְּתוּנִים וּבִדְקוּ מָה בְּדִיּוּק נִשְׁאַל.',
  pattern:'בִּדְקוּ אֶת הַמַּעֲבָר בֵּין כָּל שְׁנֵי אֵיבָרִים סְמוּכִים.',
};

function exercise(topic, family, age, d) {
  const aIndex = age-6;
  let prompt, hint, explanation, result, wrong, rule, args;
  const set = (p,r,w,op,values,h,e) => {
    prompt=p; result=r; wrong=w; rule=op; args=values; hint=plain(h); explanation=e;
  };
  const calc = (p,a,op,b,w,h) => {
    const raw = op==='+' ? a+b : op==='−' ? a-b : op==='×' ? a*b : a/b;
    const r=Math.round(raw*1e6)/1e6;
    const e=age<=7&&op==='×'?(a===1?R`יֵשׁ קְבוּצָה אַחַת שֶׁל ${N(b)}. בְּסַךְ הַכֹּל ${N(r)}.`:R`מְצָרְפִים ${N(a)} קְבוּצוֹת שֶׁל ${N(b)}. בְּסַךְ הַכֹּל ${N(r)}.`):age<=7&&op==='÷'?R`בּוֹדְקִים אֶת הַחֲלֻקָּה: ${N(b)} פְּעָמִים ${N(r)} הֵן ${N(a)}.`:equation(a,op,b,r);
    set(p,r,w,op,[a,b],h,e);
  };
  const scale = [1,10,100,1000,10000,20000,50000][aIndex];
  const x = topic==='operations'&&age>=11 ? (age===11?3:12)+family+d/10 : age===6 ? 4+d+family : scale+(13+family*3)*d;
  const y = topic==='operations'&&age>=11 ? (d+1)/100 : age===6 ? d+1 : (age===7 ? 5+2*d : 17+3*d);

  if (topic==='numbers') {
    const b = [3,27,113,1207,12317,123407,523417][aIndex]+d*(age===6?2:11)+family;
    if (family===0) calc(R`מָה בָּא מִיָּד אַחֲרֵי ${N(b)}?`,b,'+',1,plusWrong(b,1),H.count);
    if (family===1) calc(R`מָה בָּא מִיָּד לִפְנֵי ${N(b)}?`,b,'−',1,minusWrong(b,1),H.count);
    if (family===2) {
      const step = age<=7 ? 2 : d*5;
      calc(R`סוֹפְרִים מִן הַמִּסְפָּר ${N(b)} בִּקְפִיצָה שֶׁל ${N(step)}. מָה הַמִּסְפָּר הַבָּא?`,b,'+',step,[C(b+1,'count-by-one'),C(b-step,'count-backward'),C(b+2*step,'skip-a-term')],H.count);
    }
    if (family===3 || family===4) {
      const v=[b,b+d,b+2*d,b+3*d];
      const high=family===3, r=high?v[3]:v[0];
      set(R`מָה הַמִּסְפָּר הַ${high?'גָּדוֹל':'קָּטָן'} בַּקְּבוּצָה ${N(v[2])}, ${N(v[0])}, ${N(v[3])}, ${N(v[1])}?`,r,v.filter(n=>n!==r).map(n=>C(n,'compare-place-values-in-wrong-order')),high?'max':'min',v,H.place,R`מַשְׁוִים מִשְּׂמֹאל לְיָמִין. הַמִּסְפָּר הַ${high?'גָּדוֹל':'קָּטָן'} בְּיוֹתֵר הוּא ${N(r)}.`);
    }
    if (family===5) {
      if(age<=7) calc(R`סוֹפְרִים ${N(b)} חֲרוּזִים וְעוֹד ${N(d)}. כַּמָּה חֲרוּזִים יֵשׁ?`,b,'+',d,plusWrong(b,d),H.count);
      else {
        const unit=age<=9?10:100, n=Math.floor(b/unit)*unit+2+d;
        const r=Math.round(n/unit)*unit;
        set(R`עַגְּלוּ אֶת ${N(n)} לַכְּפוּלָה הַקְּרוֹבָה בְּיוֹתֵר שֶׁל ${N(unit)}.`,r,[C(r+unit,'round-up-always'),C(r-unit,'round-down-one-too-far'),C(n,'leave-unrounded')],'round',[n,unit],H.place,R`בּוֹדְקִים אֶת הַמֶּרְחָק לִשְׁתֵּי הַכְּפוּלוֹת. הַקְּרוֹבָה הִיא ${N(r)}.`);
      }
    }
  }
  if (topic==='place_value') {
    const n=age===6?11+d:[0,32,142,2142,32142,132142,432142][aIndex]+family*10+d*3;
    const p=age<=7?10:age===8?100:10**Math.min(age-6,5);
    const units=n%10, digit=Math.floor(n/p)%10;
    if(family===0) set(R`מָהִי סִפְרַת הָאֲחָדוֹת בַּמִּסְפָּר ${N(n)}?`,units,[C(Math.floor(n/10)%10,'read-tens-as-units'),C(n,'report-whole-number'),C(units+1,'advance-digit'),C(0,'assume-empty-place')],'digit',[n,1],H.place,R`סִפְרַת הָאֲחָדוֹת הִיא הַסִּפְרָה הַיְמָנִית: ${N(units)}.`);
    if(family===1) set(R`בַּמִּסְפָּר ${N(n)}, אֵיזוֹ סִפְרָה מְצַיֶּנֶת קְבוּצוֹת שֶׁל ${N(p)}?`,digit,[C(units,'read-units-instead'),C(digit*p,'confuse-digit-and-value'),C(digit+1,'advance-digit'),C(n,'report-whole-number')],'digit',[n,p],H.place,R`מְחַלְּקִים לִקְבוּצוֹת שֶׁל ${N(p)}. הַסִּפְרָה בַּמָּקוֹם הַמְּבֻקָּשׁ הִיא ${N(digit)}.`);
    if(family===2) calc(R`בַּמִּסְפָּר ${N(n)}, מָה עֵרֶךְ הַסִּפְרָה בִּמְקוֹם הַ־${N(p)}?`,digit,'×',p,[C(digit,'ignore-place'),C(p,'ignore-digit'),C(digit*p*10,'shift-place-left'),C(digit+p,'add-instead-of-place')],H.place);
    if(family===3) {
      const t=age===6?1:2+aIndex+d, u=age===6?d+1:d+2;
      const r=t*10+u;
      set((t===1?R`כַּמָּה הֵן עֲשֶׂרֶת אַחַת וְעוֹד ${N(u)} אֲחָדוֹת?`:R`כַּמָּה הֵן ${N(t)} עֲשָׂרוֹת וְעוֹד ${N(u)} אֲחָדוֹת?`),r,[C(t+u,'add-digits-without-place'),C(u*10+t,'swap-tens-and-units'),C(t*10,'omit-units'),C(u,'omit-tens')],'compose',[t,10,u],H.place,R`כָּל עֲשֶׂרֶת הִיא ${N(10)}. מְצָרְפִים ${N(t*10)} וְעוֹד ${N(u)} וּמְקַבְּלִים ${N(r)}.`);
    }
    if(family===4) {
      const step=age===6?1:p;
      calc(R`הוֹסִיפוּ ${N(step)} לַמִּסְפָּר ${N(n)}. מָה הַתּוֹצָאָה?`,n,'+',step,[C(n+step*10,'shift-addend-one-place'),C(n-step,'subtract-place-unit'),C(n,'ignore-increment')],H.place);
    }
    if(family===5) {
      const ten=Math.floor(n/10);
      set(R`כַּמָּה עֲשָׂרוֹת שְׁלֵמוֹת יֵשׁ בַּמִּסְפָּר ${N(n)}?`,ten,[C(n%10,'report-units'),C(ten+1,'round-instead-of-count-complete-tens'),C(ten*10,'report-value-not-count'),C(n,'treat-ones-as-tens')],'floor-divide',[n,10],H.place,R`סוֹפְרִים רַק קְבוּצוֹת שְׁלֵמוֹת שֶׁל ${N(10)}. יֵשׁ ${N(ten)} קְבוּצוֹת כָּאֵלֶּה.`);
    }
  }
  if(topic==='operations') {
    if(family===0) calc(R`כַּמָּה הֵם ${N(x)} וְעוֹד ${N(y)}?`,x,'+',y,plusWrong(x,y),H.add);
    if(family===1) calc(R`כַּמָּה הֵם ${N(x+y)} פָּחוֹת ${N(y)}?`,x+y,'−',y,minusWrong(x+y,y),H.sub);
    if(family===2) calc(R`מָה חָסֵר בַּתַּרְגִּיל ${N(y)} + ? = ${N(x+y)}?`,x+y,'−',y,minusWrong(x+y,y),'חִשְׁבוּ כַּמָּה צָרִיךְ לְהוֹסִיף כְּדֵי לְהַגִּיעַ לַסְּכוּם.');
    if(family===3) calc(R`מָה חָסֵר בַּתַּרְגִּיל ${N(x+y)} − ? = ${N(x)}?`,x+y,'−',x,[C(x,'report-final-quantity'),C(x+y,'report-start'),C(2*x+y,'add-instead-of-difference'),C(y+1,'one-extra-subtraction')],H.sub);
    if(family===4) calc(R`מָהוּ הַסְּכוּם שֶׁל ${N(x)} וְשֶׁל ${N(x)}?`,x,'+',x,[C(x,'omit-one-addend'),C(x+2,'add-two-instead-of-double'),C(2*x-1,'count-start-twice'),C(2*x+1,'one-extra-count')],H.add);
    if(family===5) {
      if(age<=8) {
        const r=x+y+d;
        set(R`חַשְּׁבוּ: ${N(x)} + ${N(y)} + ${N(d)}.`,r,[C(x+y,'omit-last-addend'),C(x+y-d,'subtract-last-addend'),C(r+1,'one-extra-count')],'sum',[x,y,d],H.add,R`מְחַבְּרִים בְּסֵדֶר: ${N(x+y)}, וְאָז עוֹד ${N(d)}. מְקַבְּלִים ${N(r)}.`);
      } else {
        const a=age+d, b=d+2, c=age-5;
        set(R`חַשְּׁבוּ: ${N(a)} + ${N(b)} × ${N(c)}.`,a+b*c,[C((a+b)*c,'evaluate-left-to-right'),C(a+b+c,'add-instead-of-multiply'),C(b*c,'omit-outside-addend')],'multiply-first',[a,b,c],'מְבַצְּעִים כֶּפֶל לִפְנֵי חִבּוּר.',R`תְּחִלָּה ${N(b)} כָּפוּל ${N(c)} הֵם ${N(b*c)}. מוֹסִיפִים ${N(a)} וּמְקַבְּלִים ${N(a+b*c)}.`);
      }
    }
  }
  if(topic==='groups') {
    const a=age<=7?2:age===8?3+d:age===9?5+d:12+aIndex*3+d;
    const b=age===6?d+1:age===7?d+4:age===8?d+2:age===9?d+5:age===10?7+d:12+d;
    if(family===0) calc(R`יֵשׁ ${N(a)} סַלִּים. בְּכָל סַל ${N(b,'m')} כַּדּוּרִים. כַּמָּה כַּדּוּרִים יֵשׁ?`,a,'×',b,timesWrong(a,b),H.group);
    if(family===1) calc(R`מְחַלְּקִים ${N(a*b)} קֻבִּיּוֹת בְּשָׁוֶה לְ־${N(a)} קֻפְסָאוֹת. כַּמָּה בְּכָל קֻפְסָה?`,a*b,'÷',a,[C(a,'report-number-of-groups'),C(a*b-a,'subtract-divisor-once'),C(a*b,'do-not-distribute'),C(b+1,'one-extra-in-each-group'),C(a*a*b,'multiply-instead-of-divide')],H.divide);
    if(family===2) calc(R`אוֹרְזִים ${N(a*b)} חֲרוּזִים, ${N(b)} בְּכָל שַׂקִּית. כַּמָּה שַׂקִּיּוֹת יִתְמַלְּאוּ?`,a*b,'÷',b,[C(b,'report-group-size'),C(a*b-b,'subtract-only-one-group'),C(a*b,'ignore-group-size'),C(a+1,'count-extra-group'),C(a*b*b,'multiply-instead-of-divide')],H.divide);
    if(family===3) {
      if(age<=7) calc(R`לְכָל זוּג יְלָדִים ${N(2)} כַּדּוּרִים. כַּמָּה כַּדּוּרִים לְ־${N(b)} זוּגוֹת?`,b,'×',2,timesWrong(b,2),H.group);
      else calc(R`אֵיזֶה מִסְפָּר מַשְׁלִים: ${N(a)} × ? = ${N(a*b)}?`,a*b,'÷',a,[C(a,'repeat-known-factor'),C(a*b-a,'use-subtraction'),C(b+1,'next-multiplication-fact'),C(a*b,'report-product')],H.divide);
    }
    if(family===4) {
      const c=b+1;
      calc(R`מְסַדְּרִים ${N(c)} שׁוּרוֹת, וּבְכָל שׁוּרָה ${N(a)} קֻבִּיּוֹת. כַּמָּה קֻבִּיּוֹת יֵשׁ?`,c,'×',a,timesWrong(c,a),H.group);
    }
    if(family===5) {
      if(age<=8) { const count=(age-6)*3+d+1; calc(R`בַּקֻּפְסָה ${N(count)} שְׁלָשׁוֹת שֶׁל חֲרוּזִים. כַּמָּה חֲרוּזִים בַּקֻּפְסָה?`,count,'×',3,timesWrong(count,3),H.group); }
      else {
        const remainder=d+1, total=a*b+remainder;
        set(R`מְחַלְּקִים ${N(total)} קֻבִּיּוֹת לִקְבוּצוֹת שֶׁל ${N(b)}. כַּמָּה קֻבִּיּוֹת יִשָּׁאֲרוּ?`,remainder,[C(a,'report-quotient-not-remainder'),C(b-remainder,'report-shortfall-to-next-group'),C(total-b,'remove-one-group-only'),C(0,'ignore-remainder')],'remainder',[total,b],H.divide,R`נוֹצָרוֹת ${N(a)} קְבוּצוֹת שְׁלֵמוֹת. נִשְׁאֲרוֹת ${N(remainder)} קֻבִּיּוֹת.`);
      }
    }
  }
  if(topic==='parts') {
    const den=age<=7?2:age===8?4:age===9?6:age===10?8:10;
    const total=(age<=7?(age-6)*3+d+1:age-5+d)*den*2;
    if(family===0) {
      if(age===12) {
        const amount=100+100*d, percent=10*d;
        set(R`מָה הֵם ${N(percent)} אָחוּזִים מִתּוֹךְ ${N(amount)} נְקֻדּוֹת?`,amount*percent/100,[C(amount-percent,'subtract-percent-as-number'),C(percent,'report-percent-only'),C(amount*percent/10,'divide-by-ten-not-hundred')],'percent-of',[amount,percent],'אָחוּז אֶחָד הוּא מֵאִית מִן הַכַּמּוּת.',R`מְחַלְּקִים ${N(amount)} בְּמֵאָה וּמַכְפִּילִים בְּ־${N(percent)}. מְקַבְּלִים ${N(amount*percent/100)} נְקֻדּוֹת.`);
      } else calc(R`מְחַלְּקִים ${N(total)} פִּסּוֹת פְּרִי לְ־${N(den)} חֲלָקִים שָׁוִים. כַּמָּה פִּסּוֹת בְּכָל חֵלֶק?`,total,'÷',den,[C(den,'report-number-of-parts'),C(total-den,'subtract-instead-of-divide'),C(total,'ignore-partition'),C(total/den+1,'unequal-extra-piece')],H.part);
    }
    if(family===1) {
      const pieces=4*((age-6)*3+d+1), eaten=pieces/2;
      calc(R`יֵשׁ ${N(pieces)} פְּלָחִים. אָכְלוּ חֵצִי מֵהֶם. כַּמָּה פְּלָחִים נִשְׁאֲרוּ?`,pieces,'−',eaten,[C(pieces-2,'half-means-subtract-two'),C(pieces,'ignore-eating'),C(pieces/4,'halve-twice')],H.part);
    }
    if(family===2) {
      if(age<=8) {
        const wholes=(age-6)*3+d+1;
        calc(R`כַּמָּה חֲצָאִים יֵשׁ בְּ־${N(wholes)} עוּגוֹת שְׁלֵמוֹת?`,wholes,'×',2,timesWrong(wholes,2),H.part);
      } else {
        const a=d, b=d+1, denom=age===9?8:age===10?12:age===11?20:24;
        set(R`חַשְּׁבוּ: ${F(a,denom)} + ${F(b,denom)}.`,F(a+b,denom),[C(F(a+b,2*denom),'add-denominators'),C(F(b-a,denom),'subtract-numerators'),C(F(a+b+1,denom),'extra-numerator-unit')],'fraction-add',[a,b,denom],H.part,R`הַמְּכַנֶּה נִשְׁאָר ${N(denom)}. מְחַבְּרִים אֶת הַמּוֹנִים וּמְקַבְּלִים ${F(a+b,denom)}.`);
      }
    }
    if(family===3) {
      const cups=(age-6)*3+d+2;
      if(age<=8) calc(R`מְחַלְּקִים ${N(cups*4)} תּוּתִים לְ־${N(4)} צַלָּחוֹת שָׁווֹת. כַּמָּה בְּכָל צַלַּחַת?`,cups*4,'÷',4,[C(cups*2,'find-half-not-quarter'),C(cups*4-4,'remove-four'),C(cups*4,'report-whole')],H.part);
      else {
        const n=age===9?2:age===10?3:4;
        set(R`מָהוּ ${F(n,den)} מִתּוֹךְ ${N(cups*den)} חֲרוּזִים?`,cups*n,[C(cups,'find-unit-fraction-only'),C(cups*den-n,'subtract-numerator'),C(cups*den,'ignore-fraction')],'fraction-of',[cups*den,n,den],H.part,R`חֵלֶק אֶחָד הוּא ${N(cups)}. לוֹקְחִים ${N(n)} חֲלָקִים וּמְקַבְּלִים ${N(cups*n)}.`);
      }
    }
    if(family===4) {
      if(age<=8) {
        const halves=2*((age-6)*3+d+2);
        calc(R`מְצָרְפִים ${N(halves)} חֲצָאִים שֶׁל תַּפּוּחַ. כַּמָּה תַּפּוּחִים שְׁלֵמִים הֵם?`,halves,'÷',2,[C(halves,'half-is-a-whole'),C(halves*2,'multiply-instead-of-pair'),C(halves-2,'remove-one-pair')],H.part);
      } else if(age===11) {
        const n=d+2;
        set(R`כִּתְבוּ אֶת ${F(n,10)} כְּמִסְפָּר עֶשְׂרוֹנִי.`,n/10,[C(n/100,'tenths-as-hundredths'),C(n,'omit-decimal-point'),C((10-n)/10,'complement-instead-of-fraction'),C(n/1000,'tenths-as-thousandths')],'divide',[n,10],H.place,R`${F(n,10)} הֵם ${N(n/10)}. הַסִּפְרָה ${N(n)} נִמְצֵאת בִּמְקוֹם הָעֲשִׂירִיּוֹת.`);
      } else {
        const num=d+1, denom=age===9?5:age===10?6:8, factor=age-7;
        set(R`מָה הַמּוֹנֶה הֶחָסֵר בַּשִּׁוְיוֹן ${F(num,denom)} = ?/${N(denom*factor)}?`,num*factor,[C(num,'scale-denominator-only'),C(num+factor,'add-scale-factor'),C(denom*factor,'copy-new-denominator'),C(num*factor+1,'one-extra-numerator')],'×',[num,factor],H.part,R`מַכְפִּילִים אֶת הַמּוֹנֶה וְאֶת הַמְּכַנֶּה בְּ־${N(factor)}. הַמּוֹנֶה הַחָדָשׁ הוּא ${N(num*factor)}.`);
      }
    }
    if(family===5) {
      if(age<=8) {
        const all=age===6?4:age===7?6:8;
        calc(R`עוּגָה נֶחְתְּכָה לְ־${N(all)} פִּסּוֹת שָׁווֹת. אָכְלוּ ${N(d)}. כַּמָּה פִּסּוֹת נִשְׁאֲרוּ?`,all,'−',d,minusWrong(all,d),H.part);
      } else if(age===12) {
        const all=40+20*d, part=all*(d+1)/10;
        set(R`מִתּוֹךְ ${N(all)} זְרִיקוֹת, ${N(part)} נִקְלְעוּ. מָהוּ אֲחוּז הַקְּלִיעוֹת?`,100*part/all,[C(part,'count-as-percent'),C(all-part,'misses-as-percent'),C(100-100*part/all,'complement-percent'),C(part/all,'ratio-without-percent-conversion'),C(100*all/part,'reverse-part-and-whole'),C(all,'whole-count-as-percent')],'percent-rate',[part,all],'חַשְּׁבוּ אֶת הַחֵלֶק שֶׁנִּקְלַע, וְהַמִּירוּ לְמֵאִיּוֹת.',R`מְחַלְּקִים ${N(part)} בְּ־${N(all)} וּמַכְפִּילִים בְּמֵאָה. הַתּוֹצָאָה הִיא ${N(100*part/all)} אָחוּזִים.`);
      } else {
        const denom=age===9?7:age===10?9:10;
        set(R`אָכְלוּ ${F(d,denom)} מֵעוּגָה. אֵיזֶה חֵלֶק מִן הָעוּגָה נִשְׁאַר?`,F(denom-d,denom),[C(F(d,denom),'report-eaten-fraction'),C(F(denom-d-1,denom),'subtract-one-too-many-parts'),C(F(denom-d,denom+1),'change-denominator'),C(F(denom,denom),'ignore-eaten-parts')],'fraction-complement',[d,denom],H.part,R`שָׁלֵם הוּא ${F(denom,denom)}. מַחְסִירִים ${F(d,denom)} וּמְקַבְּלִים ${F(denom-d,denom)}.`);
      }
    }
  }
  if(topic==='measurement') {
    const k=age<=8?(age-6)*3+d+1:age*3+d;
    if(family===0) {
      if(age<=8) calc(R`סֶרֶט בְּאֹרֶךְ ${N(k+2)} סֶנְטִימֶטְרִים וְעוֹד ${N(d)}. מָה הָאֹרֶךְ הַכּוֹלֵל?`,k+2,'+',d,plusWrong(k+2,d),H.add);
      else calc(R`כַּמָּה סֶנְטִימֶטְרִים יֵשׁ בְּ־${N(k)} מֶטְרִים?`,k,'×',100,[C(k*10,'meter-as-ten-centimeters'),C(k*1000,'meter-as-thousand-centimeters'),C(k,'do-not-convert')],'בְּמֶטֶר אֶחָד יֵשׁ מֵאָה סֶנְטִימֶטְרִים.');
    }
    if(family===1) {
      if(age<=8) calc(R`שַׂק שׁוֹקֵל ${N(k+3)} קִילוֹגְרָמִים. הוֹצִיאוּ ${N(d)}. כַּמָּה קִילוֹגְרָמִים נִשְׁאֲרוּ?`,k+3,'−',d,minusWrong(k+3,d),H.sub);
      else calc(R`כַּמָּה גְּרָמִים יֵשׁ בְּ־${N(k)} קִילוֹגְרָמִים?`,k,'×',1000,[C(k*100,'kilogram-as-hundred-grams'),C(k*10,'kilogram-as-ten-grams'),C(k,'do-not-convert')],'בְּקִילוֹגְרָם אֶחָד יֵשׁ אֶלֶף גְּרָמִים.');
    }
    if(family===2) {
      if(age<=8) calc(R`כַּד מֵכִיל ${N(k+4)} כּוֹסוֹת מַיִם. מָזְגוּ ${d===1?plain('כּוֹס אַחַת'):R`${N(d)} כּוֹסוֹת`}. כַּמָּה כּוֹסוֹת נוֹתְרוּ?`,k+4,'−',d,minusWrong(k+4,d),H.sub);
      else calc(R`כַּמָּה מִילִילִיטְרִים יֵשׁ בְּ־${N(k)} לִיטְרִים?`,k,'×',1000,[C(k*100,'liter-as-hundred-milliliters'),C(k*10,'liter-as-ten-milliliters'),C(k,'do-not-convert')],'בְּלִיטֶר אֶחָד יֵשׁ אֶלֶף מִילִילִיטְרִים.');
    }
    if(family===3) {
      if(age<=8) calc(R`מִשְׂחָק נִמְשָׁךְ ${N(k+2)} דַּקּוֹת וְעוֹד ${d===1?plain('דַּקָּה אַחַת'):R`${N(d)} דַּקּוֹת`}. כַּמָּה דַּקּוֹת בְּסַךְ הַכֹּל?`,k+2,'+',d,plusWrong(k+2,d),H.add);
      else calc(R`כַּמָּה דַּקּוֹת יֵשׁ בְּ־${N(k)} שָׁעוֹת?`,k,'×',60,[C(k*100,'hour-as-hundred-minutes'),C(k*10,'hour-as-ten-minutes'),C(k+60,'add-unit-factor')],'בְּשָׁעָה אַחַת יֵשׁ שִׁשִּׁים דַּקּוֹת.');
    }
    if(family===4) {
      const price=age===6?d+2:age===7?11+d:age===8?24+2*d:37+age*d;
      const pay=age===6?10:age<=8?50:200;
      calc(R`כַּדּוּר עוֹלֶה ${N(price,'m')} שְׁקָלִים. שִׁלַּמְתֶּם ${N(pay,'m')}. כַּמָּה שְׁקָלִים עֹדֶף תְּקַבְּלוּ?`,pay,'−',price,minusWrong(pay,price),H.sub);
    }
    if(family===5) {
      const start=age===6?5+d:age===7?8+d:age===8?12+d:age+d, duration=age<=8?1:2+d;
      const end=start+duration;
      // Whole hours, less than 24: no ambiguous overnight clock arithmetic.
      calc((duration===1?R`הַמִּשְׂחָק הֵחֵל בְּשָׁעָה ${N(start)} וְנִמְשַׁךְ שָׁעָה אַחַת. בְּאֵיזוֹ שָׁעָה הִסְתַּיֵּם?`:R`הַמִּשְׂחָק הֵחֵל בְּשָׁעָה ${N(start)} וְנִמְשַׁךְ ${N(duration)} שָׁעוֹת. בְּאֵיזוֹ שָׁעָה הִסְתַּיֵּם?`),start,'+',duration,[C(start-duration,'move-clock-backward'),C(duration,'report-duration'),C(end+1,'include-start-hour-twice')],H.add);
    }
  }
  if(topic==='geometry') {
    const k=(age-6)*3+d;
    if(age<=7) {
      const count=d+1+(age===7?3:0);
      if(family===0) calc(R`לְמְשֻׁלָּשׁ ${N(3)} צְלָעוֹת. כַּמָּה צְלָעוֹת בְּ־${N(count)} מְשֻׁלָּשִׁים נִפְרָדִים?`,count,'×',3,timesWrong(count,3),H.group);
      if(family===1) calc(R`לְרִבּוּעַ ${N(4)} קָדְקֳדִים. כַּמָּה קָדְקֳדִים בְּ־${N(count)} רִבּוּעִים נִפְרָדִים?`,count,'×',4,timesWrong(count,4),H.group);
      if(family===2) calc(R`לְמְחֻמָּשׁ ${N(5)} צְלָעוֹת. כַּמָּה צְלָעוֹת בְּ־${N(count)} מְחֻמָּשִׁים נִפְרָדִים?`,count,'×',5,timesWrong(count,5),H.group);
      if(family===3) calc(R`מְחַבְּרִים ${N(k+2)} נְקֻדּוֹת בְּטוּר. כַּמָּה קְטָעִים בֵּין נְקֻדּוֹת סְמוּכוֹת?`,k+2,'−',1,[C(k+2,'count-points-not-gaps'),C(k+3,'add-one-to-points'),C(2*(k+2),'double-point-count')],H.count);
      if(family===4) calc(R`צִיְּרוּ ${N(count)} מַלְבְּנִים נִפְרָדִים. כַּמָּה צְלָעוֹת יֵשׁ לָהֶם בְּסַךְ הַכֹּל?`,count,'×',4,timesWrong(count,4),'לְכָל מַלְבֵּן יֵשׁ אַרְבַּע צְלָעוֹת.');
      if(family===5) calc(R`לְמְשֻׁשֶּׁה ${N(6)} קָדְקֳדִים. כַּמָּה קָדְקֳדִים בְּ־${N(count)} מְשֻׁשִּׁים נִפְרָדִים?`,count,'×',6,timesWrong(count,6),H.group);
    } else {
      const a=(age-8)*3+d+2, b=d+2;
      if(family===0) calc(R`אֹרֶךְ צֶלַע רִבּוּעַ הוּא ${N(a)} סֶנְטִימֶטְרִים. מָה הֶקֵּפוֹ בְּסֶנְטִימֶטְרִים?`,a,'×',4,[C(a*a,'area-instead-of-perimeter'),C(a*2,'count-two-sides-only'),C(a+4,'add-four-instead-of-four-sides'),C(3*a,'omit-one-side'),C(5*a,'repeat-one-side')],'הַהֶקֵּף הוּא סְכוּם אַרְבַּע הַצְּלָעוֹת.');
      if(family===1) set(R`צַלְעוֹת מַלְבֵּן הֵן ${N(a)} וְ־${N(b)} סֶנְטִימֶטְרִים. מָה הֶקֵּפוֹ בְּסֶנְטִימֶטְרִים?`,2*(a+b),[C(a+b,'count-two-sides-only'),C(a*b,'area-instead-of-perimeter'),C(2*a+b,'omit-one-side'),C(2*a*b,'double-area-instead-of-perimeter')],'rectangle-perimeter',[a,b],'מְחַבְּרִים אֶת כָּל אַרְבַּע הַצְּלָעוֹת.',R`פַּעֲמַיִם ${N(a+b)} הֵם ${N(2*(a+b))} סֶנְטִימֶטְרִים.`);
      if(family===2) calc(R`מַלְבֵּן מְכֻסֶּה בְּ־${N(a)} שׁוּרוֹת שֶׁל ${N(b)} רִבּוּעֵי יְחִידָה. מָה שִׁטְחוֹ בְּרִבּוּעֵי יְחִידָה?`,a,'×',b,[C(2*(a+b),'perimeter-instead-of-area'),C(a+b,'add-row-count-and-row-size'),C(a*(b-1),'omit-one-column'),C(a*(b+1),'add-extra-column'),C(b,'one-row-only')],'סוֹפְרִים רִבּוּעֵי יְחִידָה בְּכָל הַשּׁוּרוֹת.');
      if(family===3) {
        if(age<=9) calc(R`לְמְתֻמָּן ${N(8)} צְלָעוֹת. כַּמָּה צְלָעוֹת בְּ־${N(k)} מְתֻמָּנִים נִפְרָדִים?`,k,'×',8,timesWrong(k,8),H.group);
        else {
          const angle=10+(age-10)*20+d*5;
          calc(R`זָוִית יְשָׁרָה חֻלְּקָה לִשְׁתַּיִם. חֵלֶק אֶחָד הוּא ${N(angle)} מַעֲלוֹת. כַּמָּה מַעֲלוֹת בַּחֵלֶק הָאַחֵר?`,90,'−',angle,[C(180-angle,'straight-angle-instead-of-right-angle'),C(90+angle,'add-angle'),C(angle,'assume-equal-angles'),C(360-angle,'full-turn-instead-of-right-angle'),C(90,'report-whole-right-angle')],'בְּזָוִית יְשָׁרָה יֵשׁ תִּשְׁעִים מַעֲלוֹת.');
        }
      }
      if(family===4) {
        if(age<=10) calc(R`אֹרֶךְ צֶלַע רִבּוּעַ הוּא ${N(a+2)} סֶנְטִימֶטְרִים. מָה שִׁטְחוֹ בְּסֶנְטִימֶטְרִים רְבוּעִים?`,a+2,'×',a+2,[C(4*(a+2),'perimeter-instead-of-area'),C(2*(a+2),'double-side-instead-of-square'),C(a+2,'side-instead-of-area')],'מַכְפִּילִים אֶת אֹרֶךְ הַצֶּלַע בְּעַצְמוֹ.');
        else {
          const base=2*a, height=b;
          set(R`לִמְשֻׁלָּשׁ בָּסִיס ${N(base)} סֶנְטִימֶטְרִים וְגֹבַהּ אֵלָיו ${N(height)} סֶנְטִימֶטְרִים. מָה שִׁטְחוֹ בְּסֶנְטִימֶטְרִים רְבוּעִים?`,base*height/2,[C(base*height,'omit-half'),C(base+height,'add-base-and-height'),C((base+height)*2,'use-perimeter-rule')],'triangle-area',[base,height],'שֶׁטַח מְשֻׁלָּשׁ הוּא חֵצִי מִמַּכְפֶּלֶת הַבָּסִיס בַּגֹּבַהּ.',R`מַכְפִּילִים ${N(base)} בְּ־${N(height)} וּמְחַלְּקִים בִּשְׁתַּיִם. הַשֶּׁטַח הוּא ${N(base*height/2)} סֶנְטִימֶטְרִים רְבוּעִים.`);
        }
      }
      if(family===5) {
        if(age<=9) calc(R`בְּרֶשֶׁת יֵשׁ ${N(k)} שׁוּרוֹת שֶׁל ${N(d+2)} רִבּוּעִים. כַּמָּה רִבּוּעִים בְּסַךְ הַכֹּל?`,k,'×',d+2,timesWrong(k,d+2),H.group);
        else {
          const layers=d+1;
          set(R`תֵּבָה בְּנוּיָה מִקֻּבִּיּוֹת יְחִידָה: ${N(a)} בָּאֹרֶךְ, ${N(b)} בָּרֹחַב וְ־${N(layers)} בַּגֹּבַהּ. מָה נִפְחָהּ בְּקֻבִּיּוֹת יְחִידָה?`,a*b*layers,[C(a*b,'count-base-only'),C(a+b+layers,'add-dimensions'),C(2*(a*b+a*layers+b*layers),'surface-area-instead-of-volume')],'box-volume',[a,b,layers],'סִפְרוּ קֻבִּיּוֹת בְּשִׁכְבָה אַחַת, וְאָז בְּכָל הַשְּׁכָבוֹת.',R`בְּכָל שִׁכְבָה ${N(a*b)} קֻבִּיּוֹת. בְּ־${N(layers)} שְׁכָבוֹת יֵשׁ ${N(a*b*layers)} קֻבִּיּוֹת יְחִידָה.`);
        }
      }
    }
  }
  if(topic==='data') {
    const a=2+aIndex*6+d, b=a+d+1, c=b+2;
    if(family===0) calc(R`בַּסַּקֶּר: ${N(a)} בָּחֲרוּ תַּפּוּחַ וְ־${N(b)} בָּחֲרוּ אֲגָס. כַּמָּה בָּחֲרוּ בְּסַךְ הַכֹּל?`,a,'+',b,plusWrong(a,b),H.data);
    if(family===1) calc(R`בַּטַּבְלָה: ${N(c)} כַּדּוּרִים וְ־${N(a)} חֲבָלִים. בְּכַמָּה רַבִּים הַכַּדּוּרִים מֵהַחֲבָלִים?`,c,'−',a,minusWrong(c,a),H.data);
    if(family===2) set(R`בַּנְּתוּנִים ${N(a)}, ${N(c)}, ${N(b)}: מָה הָעֵרֶךְ הַגָּבוֹהַּ בְּיוֹתֵר?`,c,[C(a,'choose-minimum'),C(b,'choose-middle'),C(a+b+c,'sum-instead-of-maximum')],'max',[a,c,b],H.data,R`מַשְׁוִים אֶת הָעֲרָכִים. ${N(c)} הוּא הַגָּבוֹהַּ בְּיוֹתֵר.`);
    if(family===3) set(R`בַּטַּבְלָה ${N(b)}, ${N(a)}, ${N(c)}: מָה הָעֵרֶךְ הַנָּמוּךְ בְּיוֹתֵר?`,a,[C(b,'choose-middle'),C(c,'choose-maximum'),C(c-a,'range-instead-of-minimum')],'min',[b,a,c],H.data,R`מַשְׁוִים אֶת הָעֲרָכִים. ${N(a)} הוּא הַנָּמוּךְ בְּיוֹתֵר.`);
    if(family===4) {
      const bars=d+2, unit=age<=8?1:age-6;
      const p={};
      // Distinct bar counts for the three younger ages, with a unit key.
      const extra=age<=8?(age-6)*3:0;
      p.display=`כָּל ▮ מְיַצֵּג ${unit}. שׁוּרָה: ${'▮'.repeat(bars+extra)}. מָה הַכַּמּוּת?`;
      p.speech=R`בַּגְּרָף ${N(bars+extra)} סִימָנִים. כָּל סִימָן מְיַצֵּג ${N(unit)}. מָה הַכַּמּוּת?`.speech;
      calc(p,bars+extra,'×',unit,[C(bars+extra,'ignore-graph-key'),C((bars+extra)*unit+unit,'count-extra-symbol'),C((bars+extra)*unit-unit,'omit-symbol'),C(bars+extra+unit,'add-key-instead-of-scale'),C(unit,'report-key-not-total')],H.data);
    }
    if(family===5) {
      const base=age*4+d;
      if(age<=9) {
        const r=base+(base+1)+(base+2);
        set(R`בַּטַּבְלָה שָׁלוֹשׁ תּוֹצָאוֹת: ${N(base)}, ${N(base+1)}, ${N(base+2)}. מָה הַסְּכוּם?`,r,[C(base+base+1,'omit-last-value'),C(base+1,'middle-instead-of-sum'),C(r+1,'one-extra-count')],'sum',[base,base+1,base+2],H.data,R`מְחַבְּרִים אֶת שְׁלֹשֶׁת הָעֲרָכִים וּמְקַבְּלִים ${N(r)}.`);
      } else set(R`בִּשְׁלֹשָׁה מִשְׂחָקִים נִצְבְּרוּ ${N(base-2)}, ${N(base)}, ${N(base+2)} נְקֻדּוֹת. מָה הַמְּמֻצָּע?`,base,[C(base*3,'sum-without-dividing'),C(base+2,'maximum-instead-of-mean'),C(base-2,'minimum-instead-of-mean')],'mean',[base-2,base,base+2],'מְחַבְּרִים אֶת הַתּוֹצָאוֹת וּמְחַלְּקִים בְּמִסְפַּר הַמִּשְׂחָקִים.',R`הַסְּכוּם הוּא ${N(base*3)}. מְחַלְּקִים בְּשָׁלוֹשׁ וּמְקַבְּלִים ${N(base)}.`);
    }
  }
  if(topic==='patterns') {
    const start=(age-6)*20+d+family, step=age<=7?d:2*d+age-6;
    if(family===0) calc(R`מָה הַהֶמְשֵׁךְ: ${N(start)}, ${N(start+step)}, ${N(start+2*step)}, ?`,start+2*step,'+',step,[C(start+2*step+1,'switch-to-counting-by-one'),C(start+step,'repeat-previous'),C(start+4*step,'skip-next-term'),C(start+2*step,'repeat-last-term')],H.pattern);
    if(family===1) {
      const top=start+4*step;
      calc(R`מָה הַהֶמְשֵׁךְ: ${N(top)}, ${N(top-step)}, ${N(top-2*step)}, ?`,top-2*step,'−',step,[C(top-step,'reverse-direction'),C(top-2*step-1,'switch-to-counting-by-one'),C(top-4*step,'skip-next-term'),C(top-2*step,'repeat-last-term')],H.pattern);
    }
    if(family===2) {
      const r=start+step;
      set(R`מָה חָסֵר: ${N(start)}, ?, ${N(start+2*step)}, ${N(start+3*step)}?`,r,[C(start+step+1,'one-extra-in-step'),C(start+2*step,'copy-next-term'),C(start,'copy-first-term'),C(start+3*step,'copy-final-term')],'midpoint',[start,start+2*step],H.pattern,R`הַקְּפִיצָה הִיא ${N(step)}. הַמִּסְפָּר הֶחָסֵר הוּא ${N(r)}.`);
    }
    if(family===3) set(R`הַדְּפוּס חוֹזֵר בְּזוּגוֹת: ${N(start)}, ${N(start+step)}, ${N(start)}, ${N(start+step)}, ?`,start,[C(start+step,'repeat-last-instead-of-cycle'),C(start+2*step,'continue-as-arithmetic-sequence'),C(start+3*step,'skip-cycle')],'repeat-first',[start,start+step],H.pattern,R`הַזּוּג חוֹזֵר. אַחֲרֵי ${N(start+step)} חוֹזְרִים לְ־${N(start)}.`);
    if(family===4) {
      if(age<=8) {
        const r=start+4*step;
        set(R`מָה הַהֶמְשֵׁךְ בִּקְפִיצוֹת שָׁווֹת: ${N(start)}, ${N(start+2*step)}, ?`,r,[C(start+3*step,'halve-the-step'),C(start+2*step,'repeat-last-term'),C(start+6*step,'double-the-step')],'next-step',[start,start+2*step],H.pattern,R`מוֹסִיפִים ${N(2*step)} בְּכָל צַעַד. הַמִּסְפָּר הַבָּא הוּא ${N(r)}.`);
      } else {
        const base=(age-9)*3+d+6;
        calc(R`בְּכָל צַעַד מַכְפִּילִים בִּשְׁתַּיִם: ${N(base)}, ${N(2*base)}, ${N(4*base)}, ?`,4*base,'×',2,[C(5*base,'continue-first-difference'),C(6*base,'repeat-previous-difference'),C(4*base+2,'add-two-instead-of-double')],H.pattern);
      }
    }
    if(family===5) {
      const a=age<=8?1:d, b=age<=8?2:d+2;
      const r=start+2*a+b;
      set(R`הַקְּפִיצוֹת הֵן ${N(a)}, ${N(b)}, וְחוֹזְרוֹת. מָה אַחֲרֵי ${N(start)}, ${N(start+a)}, ${N(start+a+b)}?`,r,[C(start+a+2*b,'repeat-last-step'),C(start+2*a+2*b,'apply-both-steps-at-once'),C(start+a+b,'repeat-last-term')],'alternating-next',[start,a,b],H.pattern,R`כָּעֵת חוֹזְרִים לַקְּפִיצָה שֶׁל ${N(a)}. הַמִּסְפָּר הַבָּא הוּא ${N(r)}.`);
    }
  }
  if(topic==='word_problems') {
    const a=age===6?3+d:age===7?12+3*d:(age-6)*20+d*7;
    const b=age<=7?d+1:age+d;
    if(family===0) calc(R`בַּמִּשְׂחָק נֶאֶסְפוּ ${N(a)} קֻבִּיּוֹת. נֶאֶסְפוּ עוֹד ${N(b)}. כַּמָּה קֻבִּיּוֹת יֵשׁ?`,a,'+',b,plusWrong(a,b),H.add);
    if(family===1) calc(R`בַּקְּעָרָה ${N(a+b)} תּוּתִים. אָכְלוּ ${N(b)}. כַּמָּה תּוּתִים נִשְׁאֲרוּ?`,a+b,'−',b,minusWrong(a+b,b),H.sub);
    if(family===2) calc(R`בַּסִּבּוּב הָרִאשׁוֹן נִצְבְּרוּ ${N(a)} נְקֻדּוֹת וּבַשֵּׁנִי ${N(b)}. כַּמָּה נְקֻדּוֹת בְּיַחַד?`,a,'+',b,plusWrong(a,b),H.add);
    if(family===3) {
      const groups=age<=7?2:(age-8)*3+d+2, each=age<=7?d+2+3*(age-6):age+d;
      calc(R`מְחַלְּקִים ${N(groups*each)} פְּלָחִים בְּשָׁוֶה לְ־${N(groups)} צַלָּחוֹת. כַּמָּה בְּכָל צַלַּחַת?`,groups*each,'÷',groups,[C(groups,'report-plates'),C(groups*each-groups,'subtract-plates-once'),C(groups*each,'report-whole'),C(each+1,'one-extra-per-plate')],H.divide);
    }
    if(family===4) {
      const initial=age===6?10:age===7?20:age*10, cost1=age<=7?d+1:age+d, cost2=age<=7?2:2*d+3;
      const r=initial-cost1-cost2;
      set(R`יֵשׁ ${N(initial,'m')} שְׁקָלִים. פְּרִי עוֹלֶה ${N(cost1,'m')} וּמִיץ ${N(cost2,'m')}. כַּמָּה שְׁקָלִים נִשְׁאֲרוּ אַחֲרֵי הַקְּנִיָּה?`,r,[C(initial-cost1,'ignore-second-purchase'),C(initial-cost2,'ignore-first-purchase'),C(initial+cost1+cost2,'add-costs-to-budget'),C(cost1+cost2,'spending-instead-of-change')],'subtract-two',[initial,cost1,cost2],'חַשְּׁבוּ אֶת מְחִיר שְׁנֵי הַפְּרִיטִים וְהַחְסִירוּ מִן הַכֶּסֶף.',R`שְׁנֵי הַפְּרִיטִים עוֹלִים ${N(cost1+cost2,'m')} שְׁקָלִים. נִשְׁאֲרוּ ${N(r,'m')} שְׁקָלִים.`);
    }
    if(family===5) {
      const rounds=age<=7?2:(age-8)*3+d+2, score=age<=7?d+1+3*(age-6):age+d;
      calc(R`בְּכָל סִבּוּב נִצְבְּרוּ ${N(score)} נְקֻדּוֹת. כַּמָּה נְקֻדּוֹת נִצְבְּרוּ בְּ־${N(rounds)} סִבּוּבִים?`,rounds,'×',score,timesWrong(rounds,score),H.group);
    }
  }
  if(!prompt || result===undefined) throw new Error(`Missing family ${topic}/${family}/${age}/${d}`);
  // All operator glyphs in templates have a spoken, pointed equivalent.
  const speakMath=s=>s.replaceAll('לְשְׁ','לִשְׁ').replaceAll('בְּשְׁ','בִּשְׁ').replaceAll('+','וְעוֹד').replaceAll('−','פָּחוֹת').replaceAll('×','כָּפוּל').replaceAll('=','שָׁוֶה').replaceAll('?/', 'הַמּוֹנֶה הֶחָסֵר חֶלְקֵי ').replaceAll('־','').replace(/\?(?!$)/gu,'הַמִּסְפָּר הֶחָסֵר').replaceAll('לְשְׁ','לִשְׁ').replaceAll('בְּשְׁ','בִּשְׁ');
  for(const pair of [prompt,hint,explanation]) pair.speech=speakMath(pair.speech);
  return {topic,family,age,d,rule,args,result:scalar(result),wrong,hint,explanation,prompt};
}

export function build() {
  const entries=[];
  for(let age=6;age<=12;age++) for(const [topicIndex,topic] of TOPICS.entries()) {
    for(let family=0;family<6;family++) for(let d=1;d<=3;d++) {
      const e=exercise(topic,family,age,d);
      const serial=topicIndex*18+family*3+d;
      const id=`math-${age}-${String(serial).padStart(2,'0')}`;
      const seen=new Set([e.result.display]);
      const selected=[];
      for(const candidate of e.wrong) {
        const option=scalar(candidate.value);
        if(seen.has(option.display) || /^-/u.test(option.display)) continue;
        seen.add(option.display);
        selected.push({...option,error:candidate.error});
        if(selected.length===3) break;
      }
      if(selected.length!==3) throw new Error(`Insufficient misconception options: ${id}`);
      const answer=(serial+age)%4;
      selected.splice(answer,0,{...e.result,error:null});
      const q={id,domain:'math',topic,age,difficulty:d,prompt:e.prompt.display,
        options:selected.map(v=>v.display),hint:e.hint.display,explanation:e.explanation.display,answer,
        speech:{prompt:e.prompt.speech,options:selected.map(v=>v.speech),hint:e.hint.speech,explanation:e.explanation.speech},
        followUps:{correct:'',incorrect:''}};
      entries.push({question:q,evidence:{rule:e.rule,args:e.args,family,misconceptions:selected.map(v=>v.error)}});
    }
  }
  // Levels 1->2->3 in the same family. At the ceiling, rotate to another
  // level-3 family in the same topic (documented practice, not a fourth level).
  for(const {question:q,evidence:e} of entries) {
    const peer=(family,d)=>entries.find(v=>v.question.age===q.age && v.question.topic===q.topic && v.evidence.family===family && v.question.difficulty===d).question.id;
    q.followUps.correct= q.difficulty<3 ? peer(e.family,q.difficulty+1) : peer((e.family+1)%6,3);
    q.followUps.incorrect= q.difficulty>1 ? peer(e.family,q.difficulty-1) : peer((e.family+5)%6,1);
  }
  return entries;
}

export function writeBank() {
  const questions=build().map(e=>e.question);
  mkdirSync(resolve(ROOT,'data'),{recursive:true});
  writeFileSync(resolve(ROOT,'data/math.json'),JSON.stringify(questions,null,2)+'\n');
  const families=[0,5,1,4,4,0,2,4,5,4];
  const sample=questions.filter(q=>{
    const i=TOPICS.indexOf(q.topic);
    const family=q.topic==='parts'&&q.age>=9&&q.age<12?2:families[i];
    return Number(q.id.split('-').at(-1))===i*18+family*3+(i%3)+1;
  });
  const payload={bank:sample,labels:Object.fromEntries(TOPICS.map((t,i)=>[t,LABELS[i]]))};
  const template=readFileSync(resolve(ROOT,'tools/sample-template.html'),'utf8');
  writeFileSync(resolve(ROOT,'sample.html'),template.replace('/*__SAMPLE_DATA__*/',JSON.stringify(payload).replaceAll('<','\\u003c')));
  return questions;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const questions=writeBank();
  console.log(`Generated ${questions.length} original questions (180 per age).`);
}
