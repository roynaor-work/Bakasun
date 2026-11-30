// Original, local Hebrew number rendering. No speech APIs are called.
const female = ['אֶפֶס','אַחַת','שְׁתַּיִם','שָׁלוֹשׁ','אַרְבַּע','חָמֵשׁ','שֵׁשׁ','שֶׁבַע','שְׁמוֹנֶה','תֵּשַׁע'];
const male = ['אֶפֶס','אֶחָד','שְׁנַיִם','שְׁלוֹשָׁה','אַרְבָּעָה','חֲמִשָּׁה','שִׁשָּׁה','שִׁבְעָה','שְׁמוֹנָה','תִּשְׁעָה'];
const tens = ['','','עֶשְׂרִים','שְׁלוֹשִׁים','אַרְבָּעִים','חֲמִשִּׁים','שִׁשִּׁים','שִׁבְעִים','שְׁמוֹנִים','תִּשְׁעִים'];
const hundreds = ['','מֵאָה','מָאתַיִם','שְׁלוֹשׁ מֵאוֹת','אַרְבַּע מֵאוֹת','חֲמֵשׁ מֵאוֹת','שֵׁשׁ מֵאוֹת','שְׁבַע מֵאוֹת','שְׁמוֹנֶה מֵאוֹת','תְּשַׁע מֵאוֹת'];
const thousands = ['','אֶלֶף','אַלְפַּיִם','שְׁלֹשֶׁת אֲלָפִים','אַרְבַּעַת אֲלָפִים','חֲמֵשֶׁת אֲלָפִים','שֵׁשֶׁת אֲלָפִים','שִׁבְעַת אֲלָפִים','שְׁמוֹנַת אֲלָפִים','תִּשְׁעַת אֲלָפִים'];
const and = s => (/^(שְׁ|מ[ְֵ]|בְּ|פְּ)/u.test(s) ? 'וּ' : 'וְ') + s;
export function words(n, gender = 'f') {
  if (!Number.isFinite(Number(n))) throw new Error(`Not a number: ${n}`);
  if(typeof n==='number') n=Number(n.toFixed(6));
  const raw = String(n);
  if (raw.startsWith('-')) return `מִינוּס ${words(raw.slice(1), gender)}`;
  if (raw.includes('.')) {
    const [whole, fraction] = raw.split('.');
    return `${words(Number(whole), gender)} נְקֻדָּה ${[...fraction].map(v => female[Number(v)]).join(' ')}`;
  }
  n = Number(n);
  const units = gender === 'm' ? male : female;
  if (n < 10) return units[n];
  if (n === 10) return gender === 'm' ? 'עֲשָׂרָה' : 'עֶשֶׂר';
  if (n < 20) {
    if (n === 11) return gender === 'm' ? 'אַחַד עָשָׂר' : 'אַחַת עֶשְׂרֵה';
    if (n === 12) return gender === 'm' ? 'שְׁנֵים עָשָׂר' : 'שְׁתֵּים עֶשְׂרֵה';
    return `${units[n % 10]} ${gender === 'm' ? 'עָשָׂר' : 'עֶשְׂרֵה'}`;
  }
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ` ${and(units[n % 10])}` : '');
  if (n < 1000) return hundreds[Math.floor(n / 100)] + (n % 100 ? ` ${and(words(n % 100, gender))}` : '');
  if (n < 1_000_000) {
    const k = Math.floor(n / 1000);
    const prefix = k < 10 ? thousands[k] : `${words(k, 'm')} אֶלֶף`;
    return prefix + (n % 1000 ? ` ${and(words(n % 1000, gender))}` : '');
  }
  if (n < 10_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const prefix = millions === 1 ? 'מִילְיוֹן' : millions === 2 ? 'שְׁנֵי מִילְיוֹן' : `${words(millions, 'm')} מִילְיוֹן`;
    return prefix + (n % 1_000_000 ? ` ${and(words(n % 1_000_000, gender))}` : '');
  }
  throw new RangeError(`Number outside documented vocabulary: ${n}`);
}
export const N = (n, gender) => {
  if(typeof n==='number')n=Number(n.toFixed(6));
  return {display:String(n),speech:words(n,gender??'f'),number:n,gender};
};
export const F = (a, b) => ({display: `${a}/${b}`, speech: `${words(a, 'm')} חֶלְקֵי ${words(b, 'm')}`});
const masculine = new Set(['חרוזים','תפוחים','כדורים','סלים','ילדים','זוגות','משלשים','מחמשים','מששים','מתמנים','מלבנים','רבועים','רבועי','קדקדים','חלקים','חצאים','תותים','פלחים','מטרים','סנטימטרים','מיליליטרים','ליטרים','גרמים','קילוגרמים','שקלים','סבובים','סימנים','משחקים']);
const feminine = new Set(['קביות','קפסאות','שקיות','שורות','פסות','צלחות','עוגות','כוסות','דקות','שעות','צלעות','עשיריות','עשרות','אחדות','שכבות','נקדות','קבוצות','פעמים']);
export function R(strings, ...values) {
  const join = key => strings.reduce((s, part, i) => {
    if(i>=values.length)return s+part;
    const v=values[i];
    let rendered=v?.[key]??String(v);
    if(key==='speech'&&typeof v?.number==='number') {
      const next=(strings[i+1].trim().match(/^[א-ת\u0591-\u05C7]+/u)?.[0]??'').replace(/[\u0591-\u05C7]/gu,'');
      const gender=v.gender??(masculine.has(next)?'m':'f');
      rendered=v.number===2&&(masculine.has(next)||feminine.has(next))?(gender==='m'?'שְׁנֵי':'שְׁתֵּי'):words(v.number,gender);
    }
    return s+part+rendered;
  }, '');
  return {display: join('display'), speech: join('speech')};
}
export function equation(a, op, b, result) {
  const spoken = {'+':'וְעוֹד','−':'פָּחוֹת','×':'כָּפוּל','÷':'חֶלְקֵי'}[op];
  return {display:`${N(a).display} ${op} ${N(b).display} = ${N(result).display}.`, speech:`${words(a)} ${spoken} ${words(b)} שָׁוֶה ${words(result)}.`};
}
