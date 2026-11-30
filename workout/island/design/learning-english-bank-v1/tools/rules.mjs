// These deliberately small rules cover only the authored cases, not all English.
export const irregularPast = Object.freeze({go:'went', eat:'ate', see:'saw', take:'took', make:'made',
  write:'wrote', read:'read', run:'ran', swim:'swam', buy:'bought', bring:'brought', find:'found',
  drink:'drank', give:'gave', have:'had', do:'did', come:'came', get:'got', sit:'sat', sleep:'slept', draw:'drew'});
export const irregularPlural = Object.freeze({child:'children', tooth:'teeth', foot:'feet', mouse:'mice',
  sheep:'sheep', fish:'fish', person:'people', goose:'geese'});
export const oppositePairs = Object.freeze([
  ['hot','cold'],['big','small'],['up','down'],['happy','sad'],['old','new'],['fast','slow'],
  ['long','short'],['wet','dry'],['day','night'],['open','closed'],['full','empty'],['clean','dirty'],
  ['near','far'],['early','late'],['strong','weak'],['heavy','light'],['wide','narrow'],['safe','dangerous'],
  ['easy','difficult'],['quiet','noisy'],['deep','shallow'],
]);
export function present(verb, subject) {
  if (!['he','she','it'].includes(subject.toLowerCase())) return verb;
  if (verb === 'have') return 'has';
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0,-1)+'ies';
  return verb + (/(s|sh|ch|x|z|o)$/.test(verb) ? 'es' : 's');
}
export function past(verb) {
  if (irregularPast[verb]) return irregularPast[verb];
  if (verb.endsWith('e')) return verb+'d';
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0,-1)+'ied';
  // No unlisted consonant-doubling cases are generated.
  return verb+'ed';
}
export function plural(noun) {
  if (irregularPlural[noun]) return irregularPlural[noun];
  if (/[^aeiou]y$/.test(noun)) return noun.slice(0,-1)+'ies';
  return noun + (/(s|sh|ch|x|z)$/.test(noun) ? 'es' : 's');
}
export function comparative(adjective) {
  const irregular = {good:'better', bad:'worse', big:'bigger', hot:'hotter', thin:'thinner'};
  if (irregular[adjective]) return irregular[adjective];
  if (adjective.endsWith('e')) return adjective+'r';
  if (/[^aeiou]y$/.test(adjective)) return adjective.slice(0,-1)+'ier';
  return adjective+'er';
}
export function solve(rule) {
  switch (rule.kind) {
    case 'to_be': return rule.subject === 'I' ? 'am' : ['he','she','it'].includes(rule.subject.toLowerCase()) ? 'is' : 'are';
    case 'present_simple': return rule.negative ? 'does not' : present(rule.verb,rule.subject);
    case 'past_simple': return past(rule.verb);
    case 'plurals': return plural(rule.noun);
    case 'articles': return rule.definite ? 'the' : rule.vowelSound ? 'an' : 'a';
    case 'comparatives': return comparative(rule.adjective);
    case 'opposites': {
      const pair = oppositePairs.find(p=>p.includes(rule.word));
      if (!pair) throw new Error('Unknown opposite');
      return pair.find(w=>w!==rule.word);
    }
    // Explicit lexical/factual certificates: the source carries the complete
    // word, relation, collocation, or story fact, never an answer index.
    case 'spelling': return rule.word;
    case 'sentence': return rule.meaning;
    case 'prepositions': return rule.relation;
    case 'phrases': return rule.completion;
    case 'reading': return rule.facts[rule.ask];
    default: throw new Error('Unknown rule '+rule.kind);
  }
}
export const stripPoints = s => s.normalize('NFD').replace(/[\u0591-\u05C7]/g,'').normalize('NFC');
export function misspellings(word) {
  const chars = [...word];
  const firstWordLength=word.split(' ')[0].length;
  const i=Math.min(firstWordLength-1,Math.max(1,Math.floor(firstWordLength/2)));
  const swapped=[...chars],other=i===firstWordLength-1?i-1:i+1;
  [swapped[i],swapped[other]]=[swapped[other],swapped[i]];
  // Local letter-order, omission and doubling errors preserve familiar starts.
  const candidates = [swapped.join(''),word.slice(0,i)+word.slice(i+1),
    word.slice(0,i)+chars[i]+word.slice(i),word.slice(0,i)+(chars[i]==='e'?'a':'e')+word.slice(i+1),word+'e'];
  return [...new Set(candidates)].filter(s=>s!==word).slice(0,3);
}
