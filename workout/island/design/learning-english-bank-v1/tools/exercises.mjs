import {lexicon} from './lexicon.mjs';
import {solve, misspellings, oppositePairs} from './rules.mjs';

export const exercises = [];
const add = (age,topic,difficulty,prompt,rule,distractors,hint,explanation) => {
  exercises.push({age,topic,difficulty,prompt,rule,choices:[solve(rule),...distractors],hint,explanation});
};
const complete = (age,topic,difficulty,sentence,rule,distractors,hint,explanation) =>
  add(age,topic,difficulty,`הַשְׁלִימוּ: ${sentence}`,rule,distractors,hint,explanation);

// All English sentences, contexts and distractor sets below were authored here.
// Three rows per age: recognition, application, then a less familiar case.
const beCases = [
  [['I','a child'],['She','six'],['They','at home']],
  [['It','a red ball'],['We','in class'],['He','my friend']],
  [['You','a good reader'],['I','in the garden'],['The cats','under the bed']],
  [['The book','on the shelf'],['My friends','ready'],['The water','cold']],
  [['We','near the library'],['The weather','sunny'],['My brother and I','tired']],
  [['The children','in the yard'],['The soup','still warm'],['Each box','empty']],
  [['The two teams','ready to play'],['This pair of shoes','new'],['There','a bird in the tree']],
];
const presentCases = [
  [['I','like','milk'],['She','eat','an apple'],['He','play','with a ball']],
  [['We','read','books'],['He','drink','water'],['She','watch','the birds']],
  [['They','walk','to school'],['She','wash','her hands'],['He','carry','a bag']],
  [['I','help','at home'],['He','go','to the park'],['She','study','after lunch']],
  [['We','make','sandwiches'],['She','have','a blue bike'],['He','fix','broken toys']],
  [['They','enjoy','the game'],['He','brush','his teeth'],['She','try','a new puzzle']],
  [['We','visit','the library every week'],['It','rain','often in winter'],['She','teach','art on Mondays']],
];
const pastCases = [
  [['play','I ___ at home yesterday.'],['walk','We ___ to the park yesterday.'],['go','He ___ home yesterday.']],
  [['jump','The cat ___ yesterday.'],['look','She ___ at the sky yesterday.'],['eat','I ___ soup yesterday.']],
  [['clean','We ___ the room yesterday.'],['dance','She ___ yesterday.'],['see','They ___ a fox yesterday.']],
  [['visit','I ___ the farm last week.'],['study','He ___ last night.'],['take','She ___ a book yesterday.']],
  [['wash','They ___ the cups yesterday.'],['carry','We ___ the boxes last week.'],['write','He ___ a story yesterday.']],
  [['open','She ___ the window yesterday.'],['try','I ___ the game last week.'],['bring','They ___ fruit yesterday.']],
  [['finish','We ___ the project yesterday.'],['move','He ___ the desk last week.'],['find','I ___ the key yesterday.']],
];
const pluralCases = [
  ['cat','dog','box'],['book','bus','baby'],['tree','dish','child'],['shoe','class','tooth'],
  ['bird','city','foot'],['game','fox','mouse'],['planet','brush','goose'],
];
// The vowelSound flag is an explicit pronunciation rule, not an initial-letter guess.
const articleCases = [
  [['cat',false],['apple',true],['egg',true]],
  [['dog',false],['orange',true],['umbrella',true]],
  [['book',false],['elephant',true],['igloo',true]],
  [['pencil',false],['owl',true],['old house',true]],
  [['red bag',false],['empty box',true],['useful tool',false]],
  [['large tree',false],['hour',true],['university',false]],
  [['small island',false],['honest child',true],['uniform',false]],
];
const comparisonCases = [
  ['tall','small','big'],['short','long','hot'],['old','young','happy'],['fast','slow','heavy'],
  ['cold','warm','easy'],['wide','nice','thin'],['strong','good','bad'],
];
const comparisons = {
  tall:['The tree is ___ than the flower.','הָעֵץ גָּבוֹהַּ יוֹתֵר מֵהַפֶּרַח.'],
  small:['The ant is ___ than the dog.','הַנְּמָלָה קְטַנָּה יוֹתֵר מֵהַכֶּלֶב.'],
  big:['The cow is ___ than the cat.','הַפָּרָה גְּדוֹלָה יוֹתֵר מֵהֶחָתוּל.'],
  short:['This pencil is ___ than that pencil.','זֶהוּ עִפָּרוֹן קָצָר יוֹתֵר.'],
  long:['This rope is ___ than that rope.','זֶהוּ חֶבֶל אָרֹךְ יוֹתֵר.'],
  hot:['The soup is ___ than the milk.','הַמָּרָק חַם יוֹתֵר מֵהֶחָלָב.'],
  old:['This tree is ___ than that tree.','זֶהוּ עֵץ זָקֵן יוֹתֵר.'],
  young:['The puppy is ___ than the dog.','הַגּוּר צָעִיר יוֹתֵר מֵהַכֶּלֶב.'],
  happy:['I am ___ today than yesterday.','אֲנִי שָׂמֵחַ יוֹתֵר הַיּוֹם.'],
  fast:['The train is ___ than the bike.','הָרַכֶּבֶת מְהִירָה יוֹתֵר מֵהָאוֹפַנַּיִם.'],
  slow:['The snail is ___ than the rabbit.','הַחִלָּזוֹן אִטִּי יוֹתֵר מֵהָאַרְנָב.'],
  heavy:['The rock is ___ than the leaf.','הַסֶּלַע כָּבֵד יוֹתֵר מֵהֶעָלֶה.'],
  cold:['The ice is ___ than the water.','הַקֶּרַח קַר יוֹתֵר מֵהַמַּיִם.'],
  warm:['The room is ___ than the yard.','הַחֶדֶר חַם יוֹתֵר מֵהֶחָצֵר.'],
  easy:['This puzzle is ___ than that puzzle.','זֶהוּ תַּצְרֵף קַל יוֹתֵר.'],
  wide:['This river is ___ than that river.','זֶהוּ נָהָר רָחָב יוֹתֵר.'],
  nice:['This room is ___ than the old room.','זֶהוּ חֶדֶר נָעִים יוֹתֵר.'],
  thin:['This book is ___ than the dictionary.','הַסֵּפֶר דַּק יוֹתֵר מֵהַמִּלּוֹן.'],
  strong:['This rope is ___ than that rope.','זֶהוּ חֶבֶל חָזָק יוֹתֵר.'],
  good:['This plan is ___ than the old plan.','זוֹ תָּכְנִית טוֹבָה יוֹתֵר.'],
  bad:['The weather is ___ today than yesterday.','מֶזֶג הָאֲוִיר גָּרוּעַ יוֹתֵר הַיּוֹם.'],
};

const sentences = [
  [['I drink ___.','water','אֲנִי שׁוֹתֶה מַיִם.'],['A cat can ___.','run','חָתוּל יָכוֹל לָרוּץ.'],['I read a ___.','book','אֲנִי קוֹרֵא סֵפֶר.']],
  [['I eat an ___.','apple','אֲנִי אוֹכֵל תַּפּוּחַ.'],['The bird has two ___.','wings','לַצִּפּוֹר יֵשׁ שְׁתֵּי כְנָפַיִם.'],['We sleep in a ___.','bed','אָנוּ יְשֵׁנִים בְּמִטָּה.']],
  [['I write with a ___.','pencil','אֲנִי כּוֹתֵב בְּעִפָּרוֹן.'],['A fish can ___.','swim','דָּג יָכוֹל לִשְׂחוֹת.'],['It is cold. I need a ___.','coat','קַר. אֲנִי צָרִיךְ מְעִיל.']],
  [['We borrow books from the ___.','library','אָנוּ שׁוֹאֲלִים סְפָרִים מֵהַסִּפְרִיָּה.'],['A carrot is a ___.','vegetable','גֶּזֶר הוּא יֶרֶק.'],['A bee makes ___.','honey','דְּבוֹרָה מְיַצֶּרֶת דְּבַשׁ.']],
  [['A cook follows a ___.','recipe','טַבָּח עוֹקֵב אַחַר מַתְכּוֹן.'],['A helmet protects your ___.','head','קַסְדָּה מְגִנָּה עַל הָרֹאשׁ.'],['We cross the river on a ___.','bridge','אָנוּ חוֹצִים אֶת הַנָּהָר עַל גֶּשֶׁר.']],
  [['A thermometer measures ___.','temperature','מַדְחוֹם מוֹדֵד טֶמְפֶּרָטוּרָה.'],['The roots take water from the ___.','soil','הַשָּׁרָשִׁים קוֹלְטִים מַיִם מֵהָאֲדָמָה.'],['We use a dictionary to find a word\'s ___.','meaning','אָנוּ מוֹצְאִים פֵּרוּשׁ בַּמִּלּוֹן.']],
  [['To solve a problem, first read the ___.','instructions','קוֹדֶם קוֹרְאִים אֶת הַהוֹרָאוֹת.'],['Plants need sunlight to ___.','grow','צְמָחִים זְקוּקִים לְאוֹר שֶׁמֶשׁ כְּדֵי לִגְדֹּל.'],['After checking the evidence, we write a ___.','conclusion','לְאַחַר בְּדִיקַת הָרְאָיוֹת כּוֹתְבִים מַסְקָנָה.']],
];
const sentenceDistractors = [
  ['stone','chair','shelf'],['plate','window','cupboard'],['shoe','cloud','carrot'],
];
const positions = [
  [['The ball is inside the box. It is ___ the box.','in'],['The cat is below the bed. It is ___ the bed.','under'],['The cup rests on the table top. It is ___ the table.','on']],
  [['The dog is inside the house. It is ___ the house.','in'],['The bag is below the chair. It is ___ the chair.','under'],['The book rests on the shelf. It is ___ the shelf.','on']],
  [['The toy is at the back of the box. It is ___ it.','behind'],['The dog is at my side. It is ___ me.','beside'],['The ball has a box on each side. It is ___ them.','between']],
  [['The bird is higher than the roof. It is ___ it.','above'],['The box is at the back of the chair. It is ___ it.','behind'],['The tree is at the side of the gate. It is ___ it.','beside']],
  [['The bridge goes from one bank to the other. It goes ___ the river.','across'],['We enter one end of a tunnel and leave the other. We go ___ it.','through'],['The bee stays outside the jar. It is not ___ it.','inside']],
  [['The leaf is higher than my head. It is ___ my head.','above'],['The path circles the lake. It goes ___ the lake.','around'],['The shop has the school on the other side of the road. It is ___ the school.','opposite']],
  [['The child moves from outside to inside the room. The child goes ___ it.','into'],['The ball moves from inside to outside the box. It comes ___ the box.','out of'],['The road follows the river bank. It runs ___ the river.','along']],
];
const phrases = [
  [['good ___','morning','בֹּקֶר טוֹב'],['thank ___','you','תּוֹדָה לְךָ'],['see you ___','soon','לְהִתְרָאוֹת בְּקָרוֹב']],
  [['good ___','night','לַיְלָה טוֹב'],['you are ___','welcome','בְּבַקָּשָׁה, כְּתַשׁוּבָה לְתוֹדָה'],['excuse ___','me','סְלַח לִי']],
  [['have a nice ___','day','שֶׁיִּהְיֶה לְךָ יוֹם נָעִים'],['how are ___','you','מַה שְּׁלוֹמְךָ'],['my name ___','is','הַשֵּׁם שֶׁלִּי הוּא']],
  [['take a ___','break','לָקַחַת הַפְסָקָה'],['brush your ___','teeth','לְצַחְצֵחַ שִׁנַּיִם'],['make the ___','bed','לְסַדֵּר אֶת הַמִּטָּה']],
  [['do your ___','homework','לַעֲשׂוֹת שִׁעוּרֵי בַּיִת'],['catch a ___','ball','לִתְפֹּס כַּדּוּר'],['water the ___','plants','לְהַשְׁקוֹת אֶת הַצְּמָחִים']],
  [['pay ___','attention','לְשִׂים לֵב'],['keep in ___','touch','לִשְׁמֹר עַל קֶשֶׁר'],['give it a ___','try','לְנַסּוֹת']],
  [['make a ___','decision','לְקַבֵּל הַחְלָטָה'],['take ___','turns','לַעֲשׂוֹת בְּתוֹרוֹת'],['work ___','together','לַעֲבֹד בְּיַחַד']],
];
const phraseDistractors=[
  [['night','evening','afternoon'],['me','them','us'],['yesterday','always','never']],
  [['morning','day','afternoon'],['ready','tired','hungry'],['him','her','them']],
  [['night','week','weekend'],['we','they','the children'],['are','am','be']],
  [['seat','walk','photo'],['hair','shoes','coat'],['soup','cake','salad']],
  [['best','job','shopping'],['bus','cold','fish'],['leaves','roots','soil']],
  [['money','price','taxes'],['line','mind','shape'],['name','rest','push']],
  [['mistake','plan','list'],['notes','photos','breaks'],['alone','quietly','quickly']],
];
const oppositeDistractors=[
  ['warm','dry','wet'],['long','tall','wide'],['near','over','behind'],
  ['tired','proud','calm'],['dirty','brown','heavy'],['early','loud','strong'],
  ['wide','round','tall'],['cold','soft','dirty'],['morning','summer','week'],
  ['empty','clean','small'],['closed','thick','heavy'],['shiny','cold','quiet'],
  ['above','below','beside'],['quick','bright','safe'],['heavy','fast','hard'],
  ['large','strong','tall'],['thick','bright','deep'],['quiet','warm','round'],
  ['simple','soft','fresh'],['calm','soft','rough'],['narrow','small','high'],
];

// Each reading passage contains 2–4 original sentences. Facts are explicit
// certificates; inference rows state the short inference in their explanation.
const readings = [
  [
    ['The cat is in a box. It is warm.','אֵיפֹה הֶחָתוּל?','place','in a box',['in a tree','in a bag','in a cup'],'הֶחָתוּל בְּתוֹךְ קֻפְסָה.'],
    ['I have a red ball. My bag is blue.','מָה אָדֹם?','object','the ball',['the bag','the bed','the hat'],'הַכַּדּוּר אָדֹם.'],
    ['A dog is wet. It was in the rain.','מַדּוּעַ הַכֶּלֶב רָטֹב?','cause','the rain',['the sun','the book','the bed'],'הַגֶּשֶׁם הִרְטִיב אֶת הַכֶּלֶב.'],
  ],
  [
    ['A bird is on a tree. It has a nest.','אֵיפֹה הַצִּפּוֹר?','place','on a tree',['under a bed','in a shoe','on a plate'],'הַצִּפּוֹר עַל עֵץ.'],
    ['I eat a pear. My cat drinks milk.','מָה הֶחָתוּל שׁוֹתֶה?','drink','milk',['juice','soup','water'],'הֶחָתוּל שׁוֹתֶה חָלָב.'],
    ['The sun is hot. I sit in the shade.','מַדּוּעַ אֲנִי בַּצֵּל?','cause','it is hot',['it is cold','it is dark','it is wet'],'בַּחוֹם נָעִים יוֹתֵר בַּצֵּל.'],
  ],
  [
    ['We go to the park. We take a ball.','לְאָן הוֹלְכִים?','place','to the park',['to the shop','to the farm','to the sea'],'הוֹלְכִים לַפַּארְק.'],
    ['The bus is late. We wait at the stop.','לְמָה מְחַכִּים?','object','the bus',['the rain','the bird','the dog'],'מְחַכִּים לָאוֹטוֹבּוּס.'],
    ['I plant a seed. I water it each day.','מָה עוֹזֵר לַזֶּרַע?','need','water',['paint','salt','glue'],'הַמַּיִם עוֹזְרִים לַזֶּרַע לִצְמֹחַ.'],
  ],
  [
    ['A girl walks to the library. She borrows a book about birds. She reads it at home.','עַל מָה הַסֵּפֶר?','topic','birds',['cars','food','sport'],'הַסֵּפֶר עוֹסֵק בְּצִפּוֹרִים.'],
    ['We made a fruit salad. First we washed the fruit. Then we cut it into pieces.','מָה עָשִׂינוּ לִפְנֵי הַחִתּוּךְ?','before','washed the fruit',['ate the salad','put it away','set the table'],'רָחַצְנוּ אֶת הַפֵּרוֹת לִפְנֵי הַחִתּוּךְ.'],
    ['The path is muddy after the rain. A child puts on boots. The boots keep the feet dry.','מַדּוּעַ הַיֶּלֶד נוֹעֵל מַגָּפַיִם?','purpose','to keep the feet dry',['to fly','to read','to hear birds'],'הַמַּגָּפַיִם שׁוֹמְרִים עַל רַגְלַיִם יְבֵשׁוֹת.'],
  ],
  [
    ['Our class grows beans in small pots. The pots stand near the window. We measure the plants each week.','מָה הַכִּתָּה מְגַדֶּלֶת?','plant','beans',['roses','trees','carrots'],'הַכִּתָּה מְגַדֶּלֶת שְׁעוּעִית.'],
    ['A team practiced passing before the match. In the match, each player shared the ball. The team scored after three passes.','מָה הַקְּבוּצָה תִּרְגְּלָה?','skill','passing',['swimming','reading','painting'],'הַקְּבוּצָה תִּרְגְּלָה מְסִירוֹת.'],
    ['Two cups hold the same amount of water. One is in the sun and one is in the shade. Later, the cup in the sun feels warmer.','אֵיזֶה סֵפֶל הִתְחַמֵּם יוֹתֵר?','warmer','the cup in the sun',['the cup in the shade','both equally','neither cup'],'הַסֵּפֶל בַּשֶּׁמֶשׁ הִתְחַמֵּם יוֹתֵר.'],
  ],
  [
    ['A family planned a picnic by the lake. The forecast said rain. They packed raincoats and chose a covered table.','מָה אָמְרָה הַתַּחֲזִית?','weather','rain',['snow','heat','fog'],'הַתַּחֲזִית אָמְרָה שֶׁיֵּרֵד גֶּשֶׁם.'],
    ['A child found a torn book in the classroom. The teacher helped repair it. The child returned it to the library the next day.','מָה קָרָה לְאַחַר הַתִּקּוּן?','after','the book was returned',['the book was torn','the child found it','the book was lost'],'לְאַחַר הַתִּקּוּן הַסֵּפֶר הֻחְזַר לַסִּפְרִיָּה.'],
    ['We planted two seeds in identical pots. Only one pot received water. A green shoot appeared only in that pot.','מָה הַהֶבְדֵּל שֶׁעָזַר לַצְּמִיחָה?','difference','water',['pot size','pot color','seed color'],'רַק הָעָצִיץ שֶׁקִּבֵּל מַיִם הֵצְמִיחַ נֶבֶט.'],
  ],
  [
    ['The class sorted paper and food scraps into different bins. The paper went for recycling. The food scraps became compost for the garden.','מָה הָפַךְ לְדְשֹׁנֶת?','material','food scraps',['paper','glass','metal'],'שְׁאֵרִיּוֹת הָאֹכֶל הָפְכוּ לְדְשֹׁנֶת.'],
    ['A group wanted to compare plant growth. They used equal pots and the same soil. They changed only the amount of sunlight. They recorded the height each week.','מָה שֻׁנָּה בַּנִּסּוּי?','variable','sunlight',['pot size','soil type','measurement day'],'רַק כַּמּוּת אוֹר הַשֶּׁמֶשׁ שֻׁנְּתָה.'],
    ['A trail sign asked visitors to stay on the path. Small plants grew beside it. The group followed the sign, so their shoes did not crush those plants.','מָה הָיְתָה תּוֹצָאַת הַהֲלִיכָה בַּשְּׁבִיל?','result','the plants were protected',['the path disappeared','the plants were picked','the sign was moved'],'הַהֲלִיכָה בַּשְּׁבִיל מָנְעָה דְּרִיכָה עַל הַצְּמָחִים.'],
  ],
];

for (let age=6; age<=12; age++) {
  const band=age-6;
  for (let d=1; d<=3; d++) {
    const i=d-1;
    const word=lexicon.filter(w=>w.age===age && w.topic==='food')[i];
    add(age,'spelling',d,`אֵיךְ כּוֹתְבִים בְּאַנְגְּלִית ${word.he}?`,{kind:'spelling',word:word.en},misspellings(word.en),
      'בִּדְקוּ אֶת סֵדֶר הָאוֹתִיּוֹת.',`כָּךְ כּוֹתְבִים ${word.he}: ${word.en}.`);

    const [subject,rest]=beCases[band][i];
    const subjectKey=['I','You','He','She','It','We','They'].includes(subject) ? subject :
      ['The cats','My friends','My brother and I','The children','The two teams'].includes(subject) ? 'they' : 'it';
    const beRule={kind:'to_be',subject:subjectKey};
    complete(age,'to_be',d,`${subject} ___ ${rest}.`,beRule,['am','is','are','be'].filter(x=>x!==solve(beRule)),
      'הַתְאִימוּ אֶת הַפֹּעַל לְנוֹשֵׂא.',`הַנּוֹשֵׂא ${subject} מַתְאִים לַצּוּרָה ${solve(beRule)}.`);

    const [ps,pv,po]=presentCases[band][i];
    const negative=age===12&&d===3;
    const pr={kind:'present_simple',subject:ps,verb:pv,negative};
    add(age,'present_simple',d,`בְּהוֹוֶה פָּשׁוּט${negative?' וּבִשְׁלִילָה':''}, הַשְׁלִימוּ: ${ps} ___ ${negative?pv+' ':''}${po} every day.`,pr,
      negative?['do not','is not','are not']:[...new Set([pv,pv+'s',pv+'ing','to '+pv])].filter(x=>x!==solve(pr)).slice(0,3),
      'זוֹ פְּעֻלָּה שֶׁחוֹזֶרֶת בְּכָל יוֹם. בִּדְקוּ מִי עוֹשֶׂה אוֹתָה.',
      `בְּהוֹוֶה פָּשׁוּט, לְיַד ${ps} כּוֹתְבִים ${solve(pr)}.`);

    const [verb,pastSentence]=pastCases[band][i];
    const pa={kind:'past_simple',verb};
    complete(age,'past_simple',d,pastSentence,pa,[verb,verb+'s','will '+verb].filter(x=>x!==solve(pa)),
      'הַזְּמַן הוּא עָבָר. חַפְּשׂוּ אֶת צוּרַת הֶעָבָר.',
      `צוּרַת הֶעָבָר שֶׁל ${verb} הִיא ${solve(pa)}.`);

    const noun=pluralCases[band][i], pl={kind:'plurals',noun};
    add(age,'plurals',d,`מָה צוּרַת הָרַבִּים שֶׁל ${noun}?`,pl,
      [...new Set([noun,noun+'s',noun+'es',noun+'ies','a '+noun])].filter(x=>x!==solve(pl)).slice(0,3),
      'חִשְׁבוּ עַל יוֹתֵר מֵאֶחָד. לְעִתִּים הַצּוּרָה מִשְׁתַּנָּה.',
      `צוּרַת הָרַבִּים שֶׁל ${noun} הִיא ${solve(pl)}.`);

    const [articleNoun,vowelSound]=articleCases[band][i];
    const definite=age>=9&&d===3;
    const ar={kind:'articles',vowelSound,definite};
    add(age,'articles',d,definite?`לְפֶרֶט שֶׁכְּבָר הֻזְכַּר, הַשְׁלִימוּ: I see ${vowelSound?'an':'a'} ${articleNoun}. I like ___ ${articleNoun}.`:
      `בַּאֲזָכּוּר רִאשׁוֹן, הַשְׁלִימוּ: I see ___ ${articleNoun}.`,ar,
      (definite?['a','an','some']:['a','an','some','these'].filter(x=>x!==solve(ar))),
      'לִפְנֵי שֵׁם יָחִיד לֹא מְסֻיָּם, בִּדְקוּ אֶת הַצְּלִיל הָרִאשׁוֹן.',
      definite?`מְדֻבָּר בְּאוֹתוֹ פֶּרֶט שֶׁכְּבָר הֻזְכַּר, וְלָכֵן כּוֹתְבִים the.`:
      `הַצְּלִיל הָרִאשׁוֹן שֶׁל ${articleNoun} הוּא ${vowelSound?'תְּנוּעָה':'עִצּוּר'}, וְלָכֵן כּוֹתְבִים ${solve(ar)}.`);

    const adjective=comparisonCases[band][i], cr={kind:'comparatives',adjective};
    const [cs,ch]=comparisons[adjective];
    add(age,'comparatives',d,`הַשְׁלִימוּ לְפִי ${adjective}: ${cs}`,cr,
      [adjective,adjective+'est','most '+adjective],ch,
      `בְּהַשְׁוָאָה בֵּין שְׁנַיִם, צוּרַת הַהַשְׁוָאָה שֶׁל ${adjective} הִיא ${solve(cr)}.`);

    const [ss,meaning,sh]=sentences[band][i];
    add(age,'sentence',d,`הַשְׁלִימוּ לְפִי הַפֵּרוּשׁ ${sh} ${ss}`,{kind:'sentence',meaning},sentenceDistractors[i],
      'הַתְאִימוּ אֶת הַמִּלָּה לַמַּשְׁמָעוּת וְלַמִּשְׁפָּט.',
      `${ss.replace('___',meaning)} פֵּרוּשׁ הַמִּשְׁפָּט: ${sh}`);

    const [position,relation]=positions[band][i];
    complete(age,'prepositions',d,position,{kind:'prepositions',relation},
      ['in','under','on','behind','beside','between','above','across','through','inside','around','opposite','into','out of','along']
        .filter(x=>x!==relation && !(['inside','into'].includes(relation) && x==='in')).slice(0,3),
      'הַמִּשְׁפָּט הָרִאשׁוֹן מְתָאֵר אֶת הַמָּקוֹם אוֹ הַתְּנוּעָה.',
      `לְפִי תֵּאוּר הַמָּקוֹם אוֹ הַתְּנוּעָה, הַמִּלָּה הַמַּתְאִימָה הִיא ${relation}.`);

    const pair=oppositePairs[band*3+i];
    add(age,'opposites',d,`מָה הַהֵפֶךְ שֶׁל ${pair[0]}?`,{kind:'opposites',word:pair[0]},
      oppositeDistractors[band*3+i],
      'חַפְּשׂוּ מַשְׁמָעוּת הֲפוּכָה.',`הַמִּלִּים ${pair[0]} וְ־${pair[1]} הֵן נִגּוּדִים.`);

    const [phrase,completion,translation]=phrases[band][i];
    add(age,'phrases',d,`הַשְׁלִימוּ לְפִי הַפֵּרוּשׁ ${translation}: ${phrase}`,{kind:'phrases',completion},
      phraseDistractors[band][i],
      'קִרְאוּ אֶת הַפֵּרוּשׁ בְּעִבְרִית וְאֶת הַצֵּרוּף כֻּלּוֹ.',
      `הַצֵּרוּף ${phrase.replace('___',completion)} פֵּרוּשׁוֹ ${translation}.`);

    const [passage,query,ask,value,rd,explanation]=readings[band][i];
    add(age,'reading',d,`קִרְאוּ: ${passage} ${query}`,{kind:'reading',facts:{[ask]:value},ask,passage},rd,
      'חִזְרוּ לַקֶּטַע וְחַפְּשׂוּ אֶת הַפְּרָט הַמַּתְאִים.',explanation);
  }
}
