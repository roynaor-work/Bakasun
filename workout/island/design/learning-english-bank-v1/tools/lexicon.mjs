// Original bilingual teaching inventory. Rows are age bands 6 through 12.
// A lexical entry can be one word or a conventional elementary compound.
// Each explicit English=Hebrew pair is the documented translation rule.
const source = {
  animals: [
    `cat=חָתוּל;dog=כֶּלֶב;bird=צִפּוֹר;fish=דָּג;cow=פָּרָה;horse=סוּס;duck=בַּרְוָז;hen=תַּרְנְגֹלֶת;pig=חֲזִיר;sheep=כֶּבֶשׂ;goat=עֵז;mouse=עַכְבָּר;rabbit=אַרְנָב;lion=אַרְיֵה;bear=דֹּב;frog=צְפַרְדֵּעַ;ant=נְמָלָה;bee=דְּבוֹרָה;snake=נָחָשׁ;turtle=צָב`,
    `tiger=טִיגְרִיס;elephant=פִּיל;monkey=קוֹף;giraffe=גִּ'ירָפָה;zebra=זֶבְרָה;fox=שׁוּעָל;wolf=זְאֵב;deer=אַיָּל;camel=גָּמָל;donkey=חֲמוֹר;goose=אַוָּז;owl=יַנְשׁוּף;parrot=תֻּכִּי;penguin=פִּינְגְּוִין;whale=לִוְיָתָן;shark=כָּרִישׁ;dolphin=דּוֹלְפִין;crab=סַרְטָן;snail=חִלָּזוֹן;butterfly=פַּרְפַּר`,
    `kitten=גּוּר חֲתוּלִים;puppy=גּוּר כְּלָבִים;calf=עֵגֶל;lamb=טָלֶה;chick=אֶפְרוֹחַ;foal=סְיָח;duckling=אֶפְרוֹחַ בַּרְוָז;nest=קֵן;feather=נוֹצָה;wing=כָּנָף;tail=זָנָב;paw=כַּף רֶגֶל שֶׁל חַיָּה;beak=מַקּוֹר;fur=פַּרְוָה;claw=טֹפֶר;hoof=פַּרְסָה;horn=קֶרֶן שֶׁל חַיָּה;pet=חַיַּת מַחְמָד;herd=עֵדֶר;flock=לַהֲקַת צִפּוֹרִים`,
    `crocodile=תַּנִּין;hippopotamus=סוּס יְאוֹר;rhinoceros=קַרְנַף;kangaroo=קֶנְגּוּרוּ;koala=קוֹאָלָה;panda=פַּנְדָּה;gorilla=גּוֹרִילָה;leopard=נָמֵר;cheetah=בַּרְדְּלָס;squirrel=סְנָאִי;hedgehog=קִפּוֹד;bat=עֲטַלֵּף;mole=חֲפַרְפֶּרֶת;otter=לוּטְרָה;seal=כֶּלֶב יָם;walrus=נִיבְתָן;octopus=תְּמָנוּן;jellyfish=מְדוּזָה;starfish=כּוֹכַב יָם;seahorse=סוּסוֹן יָם`,
    `eagle=עַיִט;hawk=נֵץ;falcon=בַּז;swan=בַּרְבּוּר;peacock=טַוָּס;ostrich=יַעֵן;flamingo=פְּלָמִינְגּוֹ;pelican=שַׂקְנַאי;stork=חֲסִידָה;sparrow=דְּרוֹר;crow=עוֹרֵב;pigeon=יוֹנָה;woodpecker=נַקָּר;rooster=תַּרְנְגוֹל;turkey=תַּרְנְגוֹל הֹדּוּ;lobster=הוֹמָר;shrimp=חֲסִילוֹן;squid=דְּיוֹנוּן;clam=צְדָפָה;coral=אַלְמֹג`,
    `insect=חֶרֶק;spider=עַכָּבִישׁ;beetle=חִפּוּשִׁית;ladybug=מוֹשִׁית;mosquito=יַתּוּשׁ;fly=זְבוּב;wasp=צִרְעָה;dragonfly=שַׁפִּירִית;grasshopper=חָגָב;cricket=צְרָצַר;caterpillar=זַחַל;moth=עָשׁ;worm=תּוֹלַעַת;lizard=לְטָאָה;chameleon=זִקִּית;iguana=אִיגוּאַנָה;toad=קַרְפָּדָה;tadpole=רֹאשָׁן;newt=טְרִיטוֹן;salamander=סָלָמַנְדְּרָה`,
    `mammal=יוֹנֵק;reptile=זוֹחֵל;amphibian=דּוּ־חַי;predator=טוֹרֵף;prey=טֶרֶף;wildlife=חַיּוֹת בָּר;habitat=בֵּית גִּדּוּל;burrow=מְחִלָּה;den=מְאוּרָה;hive=כַּוֶּרֶת;web=קוּרֵי עַכָּבִישׁ;cocoon=פְּקַעַת שֶׁל חֶרֶק;antenna=מָחוֹשׁ;whisker=שַׂעֲרַת שָׂפָם שֶׁל חַיָּה;fin=סְנַפִּיר;gill=זִים;scale=קַשְׂקַשׂ;tusk=חַט;trunk=חֵדֶק;mane=רַעֲמָה`,
  ],
  food: [
    `apple=תַּפּוּחַ;banana=בָּנָנָה;pear=אַגָּס;peach=אֲפַרְסֵק;plum=שְׁזִיף;grape=עֵנָב;lemon=לִימוֹן;melon=מֵלוֹן;bread=לֶחֶם;milk=חָלָב;water=מַיִם;egg=בֵּיצָה;rice=אֹרֶז;soup=מָרָק;cheese=גְּבִינָה;carrot=גֶּזֶר;tomato=עַגְבָנִיָּה;potato=תַּפּוּחַ אֲדָמָה;cake=עוּגָה;cookie=עוּגִיָּה`,
    `strawberry=תּוּת שָׂדֶה;cherry=דֻּבְדְּבָן;pineapple=אֲנָנָס;watermelon=אֲבַטִּיחַ;apricot=מִשְׁמֵשׁ;mango=מַנְגּוֹ;kiwi=קִיוִי;avocado=אֲבוֹקָדוֹ;cucumber=מְלָפְפוֹן;onion=בָּצָל;corn=תִּירָס;pea=אֲפוּנָה;bean=שְׁעוּעִית;lettuce=חַסָּה;butter=חֶמְאָה;yogurt=יוֹגוּרְט;juice=מִיץ;salad=סָלָט;pasta=פַּסְטָה;sandwich=כָּרִיךְ`,
    `breakfast=אֲרוּחַת בֹּקֶר;lunch=אֲרוּחַת צָהֳרַיִם;dinner=אֲרוּחַת עֶרֶב;snack=חֲטִיף;meal=אֲרוּחָה;fruit=פְּרִי;vegetable=יֶרֶק;meat=בָּשָׂר;chicken=בְּשַׂר עוֹף;beef=בְּשַׂר בָּקָר;flour=קֶמַח;sugar=סֻכָּר;salt=מֶלַח;oil=שֶׁמֶן;honey=דְּבַשׁ;jam=רִבָּה;toast=צְנִים;cereal=דְּגָנֵי בֹּקֶר;pancake=חֲבִיתִית;omelet=חֲבִיתָה`,
    `broccoli=בְּרוֹקוֹלִי;cauliflower=כְּרוּבִית;cabbage=כְּרוּב;spinach=תֶּרֶד;celery=סֶלֶרִי;garlic=שׁוּם;ginger=זַנְגְּבִיל;pumpkin=דְּלַעַת;zucchini=קִשּׁוּא;eggplant=חָצִיל;radish=צְנוֹנִית;beetroot=סֶלֶק;mushroom=פִּטְרִיָּה;olive=זַיִת;pepper=פִּלְפֵּל;lentil=עֲדָשָׁה;chickpea=גַּרְגִּיר חִמְצָה;sweet potato=בַּטָּטָה;green bean=שְׁעוּעִית יְרֻקָּה;leek=כְּרֵשָׁה`,
    `blueberry=אוּכְמָנִית;raspberry=פֶּטֶל;blackberry=פֶּטֶל שָׁחֹר;grapefruit=אֶשְׁכּוֹלִית;lime=לַיְם;tangerine=מַנְדָּרִינָה;pomegranate=רִמּוֹן;fig=תְּאֵנָה;date=תָּמָר;coconut=אֱגוֹז קוֹקוֹס;raisin=צִמּוּק;almond=שָׁקֵד;walnut=אֱגוֹז מֶלֶךְ;peanut=בֹּטֶן;cashew=אֱגוֹז קָשׁוּ;hazelnut=אֱגוֹז לוּז;sesame=שֻׁמְשֹׁם;oat=שִׁבֹּלֶת שׁוּעָל;wheat=חִטָּה;barley=שְׂעוֹרָה`,
    `noodle=אִטְרִיָּה;dumpling=כִּיסוֹן;stew=נָזִיד;sauce=רֹטֶב;cream=שַׁמֶּנֶת;dessert=קִנּוּחַ;pudding=רַפְרֶפֶת;muffin=מַאֲפֶה אִישִׁי;bagel=כַּעַךְ;bun=לַחְמָנִיָּה;cracker=קְרֶקֶר;popcorn=פַּצְפּוּצֵי תִּירָס;ice cream=גְּלִידָה;chocolate=שׁוֹקוֹלָד;cocoa=קָקָאוֹ;tea=תֵּה;herb=עֵשֶׂב תִּבּוּל;mint=נַעֲנָע;basil=רֵיחָן;cinnamon=קִנָּמוֹן`,
    `recipe=מַתְכּוֹן;ingredient=מַרְכִּיב בְּמַתְכּוֹן;portion=מָנָה;slice=פְּרוּסָה;crumb=פֵּרוּר;bite=נְגִיסָה;sip=לְגִימָה;flavor=טַעַם;appetite=תֵּאָבוֹן;ripe=בָּשֵׁל;raw=נָא;cooked=מְבֻשָּׁל;fresh=טָרִי;frozen=קָפוּא;sweet=מָתוֹק;sour=חָמוּץ;salty=מָלוּחַ;bitter=מַר;crispy=פָּרִיךְ;juicy=עֲסִיסִי`,
  ],
  home: [
    `house=בַּיִת;door=דֶּלֶת;window=חַלּוֹן;room=חֶדֶר;bed=מִטָּה;chair=כִּסֵּא;table=שֻׁלְחָן;sofa=סַפָּה;lamp=מְנוֹרָה;clock=שָׁעוֹן;cup=סֵפֶל;plate=צַלַּחַת;spoon=כַּף;fork=מַזְלֵג;bowl=קְעָרָה;box=קֻפְסָה;key=מַפְתֵּחַ;bag=תִּיק;ball=כַּדּוּר;toy=צַעֲצוּעַ`,
    `kitchen=מִטְבָּח;bathroom=חֲדַר רַחְצָה;bedroom=חֲדַר שֵׁנָה;floor=רִצְפָּה;wall=קִיר;roof=גַּג;ceiling=תִּקְרָה;stairs=מַדְרֵגוֹת;carpet=שָׁטִיחַ;pillow=כָּרִית;blanket=שְׂמִיכָה;sheet=סָדִין;towel=מַגֶּבֶת;soap=סַבּוֹן;mirror=מַרְאָה;brush=מִבְרֶשֶׁת;comb=מַסְרֵק;sink=כִּיּוֹר;bath=אַמְבַּטְיָה;shower=מִקְלַחַת`,
    `shelf=מַדָּף;drawer=מְגֵרָה;cupboard=אָרוֹן מִטְבָּח;wardrobe=אָרוֹן בְּגָדִים;fridge=מְקָרֵר;oven=תַּנּוּר;stove=כִּירַיִם;kettle=קֻמְקוּם;pan=מַחֲבַת;pot=סִיר;lid=מִכְסֶה;knife=סַכִּין;bottle=בַּקְבּוּק;jar=צִנְצֶנֶת;tray=מַגָּשׁ;napkin=מַפִּית;curtain=וִילוֹן;vase=אֲגַרְטָל;picture=תְּמוּנָה;cushion=כָּרִית נוֹי`,
    `garden=גִּנָּה;yard=חָצֵר;fence=גָּדֵר;gate=שַׁעַר;path=שְׁבִיל;garage=חֲנָיָה מְקֹרָה;balcony=מִרְפֶּסֶת;hallway=מִסְדְּרוֹן;attic=עֲלִיַּת גַּג;basement=מַרְתֵּף;chimney=אֲרֻבָּה;doorbell=פַּעֲמוֹן דֶּלֶת;doormat=שְׁטִיחוֹן כְּנִיסָה;mailbox=תֵּבַת דֹּאַר;lock=מַנְעוּל;handle=יָדִית;hinge=צִיר שֶׁל דֶּלֶת;step=מַדְרֵגָה;railing=מַעֲקֶה;porch=מְבוֹאָה מְקֹרָה`,
    `broom=מַטְאֲטֵא;mop=מַגָּב רִצְפָּה;bucket=דְּלִי;sponge=סְפוֹג;cloth=מַטְלִית;dust=אָבָק;laundry=כְּבִיסָה;basket=סַל;iron=מַגְהֵץ;hanger=קוֹלָב;peg=אָטָב;rope=חֶבֶל;bin=פַּח;recycling=מִחְזוּר;vacuum cleaner=שׁוֹאֵב אָבָק;washing machine=מְכוֹנַת כְּבִיסָה;dishwasher=מַדִּיחַ כֵּלִים;freezer=מַקְפִּיא;toaster=מַצְנֵם;microwave=תַּנּוּר מִיקְרוֹגַּל`,
    `armchair=כֻּרְסָה;stool=שְׁרַפְרָף;bench=סַפְסָל;desk=שֻׁלְחַן כְּתִיבָה;bookcase=כּוֹנָנִית סְפָרִים;bedside table=שִׁדַּת לַיְלָה;mattress=מִזְרָן;duvet=שְׂמִיכַת פּוּךְ;rug=שָׁטִיחַ קָטָן;tablecloth=מַפָּה לְשֻׁלְחָן;coaster=תַּחְתִּית לְסֵפֶל;teapot=קֻמְקוּם תֵּה;ladle=מַצֶּקֶת;spatula=מָרִית;whisk=מַטְרֵפָה;grater=מִגְרֶרֶת;peeler=קוֹלְפָן;colander=מִסְנֶנֶת;apron=סִנָּר;rolling pin=מַעֲרוֹךְ`,
    `plug=תֶּקַע;socket=שֶׁקַע;switch=מַתֵּג;wire=חוּט חַשְׁמַל;battery=סוֹלְלָה;flashlight=פָּנָס;candle=נֵר;fan=מְאַוְרֵר;heater=מַפְזֵר חֹם;air conditioner=מַזְגָן;remote control=שַׁלָּט רָחוֹק;screen=מָסָךְ;speaker=רַמְקוֹל;charger=מַטְעֵן;tool=כְּלִי עֲבוֹדָה;hammer=פַּטִּישׁ;screw=בֹּרֶג;nail=מַסְמֵר;screwdriver=מַבְרֵג;ladder=סֻלָּם`,
  ],
  body: [
    `head=רֹאשׁ;face=פָּנִים;eye=עַיִן;ear=אֹזֶן;nose=אַף;mouth=פֶּה;hand=יָד;arm=זְרוֹעַ;leg=רֶגֶל;foot=כַּף רֶגֶל;hair=שֵׂעָר;tooth=שֵׁן`,
    `finger=אֶצְבַּע;thumb=אֲגוּדָל;toe=בֹּהֶן;neck=צַוָּאר;shoulder=כָּתֵף;knee=בֶּרֶךְ;elbow=מַרְפֵּק;back=גַּב;chin=סַנְטֵר;cheek=לֶחִי;lip=שָׂפָה;tongue=לָשׁוֹן`,
    `wrist=פֶּרֶק כַּף הַיָּד;ankle=קַרְסֹל;heel=עָקֵב;palm=כַּף יָד;forehead=מֵצַח;eyebrow=גַּבָּה;eyelash=רִיס;skin=עוֹר;bone=עֶצֶם;heart=לֵב;stomach=קֵבָה;chest=בֵּית הֶחָזֶה`,
    `shirt=חֻלְצָה;skirt=חֲצָאִית;dress=שִׂמְלָה;pants=מִכְנָסַיִם;shorts=מִכְנָסַיִם קְצָרִים;sock=גֶּרֶב;shoe=נַעַל;boot=מַגָּף;hat=כּוֹבַע;coat=מְעִיל;jacket=מִקְטֹרֶן;sweater=סְוֶדֶר`,
    `glove=כְּפָפָה;scarf=צָעִיף;belt=חֲגוֹרָה;pocket=כִּיס;button=כַּפְתּוֹר;zipper=רוֹכְסָן;sleeve=שַׁרְווּל;collar=צַוָּארוֹן;hood=בַּרְדָּס;shoelace=שְׂרוֹךְ נַעַל;sandal=סַנְדָּל;slipper=נַעַל בַּיִת`,
    `brain=מֹחַ;lung=רֵאָה;muscle=שְׁרִיר;blood=דָּם;breath=נְשִׁימָה;pulse=דֹּפֶק;skeleton=שֶׁלֶד;spine=עַמּוּד שִׁדְרָה;rib=צֶלַע;waist=מוֹתֶן;hip=מִפְרַק הַיָּרֵךְ;throat=גָּרוֹן`,
    `healthy=בָּרִיא;tired=עָיֵף;awake=עֵר;asleep=יָשֵׁן;hungry=רָעֵב;thirsty=צָמֵא;calm=רָגוּעַ;worried=מֻדְאָג;proud=גֵּאֶה;surprised=מֻפְתָּע;comfortable=נוֹחַ;dizzy=מְסֻחְרָר`,
  ],
  colors: [
    `red=אָדֹם;blue=כָּחֹל;yellow=צָהֹב;green=יָרֹק;pink=וָרֹד;brown=חוּם`,
    `orange=כָּתֹם;purple=סָגֹל;black=שָׁחֹר;white=לָבָן;gray=אָפֹר;golden=זָהֹב`,
    `silver=כָּסוּף;turquoise=טוּרְקִיז;beige=בֵּז';dark=כֵּהֶה;light=בָּהִיר;colorful=צִבְעוֹנִי`,
    `round=עָגֹל;square=מְרֻבָּעַ;triangular=מְשֻׁלָּשׁ;oval=סְגַלְגַּל;straight=יָשָׁר;curved=מְעֻקָּל`,
    `bright=בּוֹהֵק;pale=חִוֵּר;shiny=נוֹצֵץ;dull=עָמוּם;striped=מְפֻסְפָּס;spotted=מְנֻקָּד`,
    `smooth=חָלָק;rough=מְחֻסְפָּס;soft=רַךְ;hard=קָשֶׁה;thick=עָבֶה;thin=דַּק`,
    `transparent=שָׁקוּף;opaque=אָטוּם לְאוֹר;flat=שָׁטוּחַ;pointed=מְחֻדָּד;hollow=חָלוּל;solid=מוּצָק`,
  ],
  numbers: [
    `one=אַחַת;two=שְׁתַּיִם;three=שָׁלוֹשׁ;four=אַרְבַּע;five=חָמֵשׁ;six=שֵׁשׁ;seven=שֶׁבַע;eight=שְׁמוֹנֶה`,
    `nine=תֵּשַׁע;ten=עֶשֶׂר;eleven=אַחַת עֶשְׂרֵה;twelve=שְׁתֵּים עֶשְׂרֵה;thirteen=שְׁלוֹשׁ עֶשְׂרֵה;fourteen=אַרְבַּע עֶשְׂרֵה;fifteen=חֲמֵשׁ עֶשְׂרֵה;sixteen=שֵׁשׁ עֶשְׂרֵה`,
    `seventeen=שְׁבַע עֶשְׂרֵה;eighteen=שְׁמוֹנֶה עֶשְׂרֵה;nineteen=תְּשַׁע עֶשְׂרֵה;twenty=עֶשְׂרִים;thirty=שְׁלוֹשִׁים;forty=אַרְבָּעִים;fifty=חֲמִשִּׁים;sixty=שִׁשִּׁים`,
    `seventy=שִׁבְעִים;eighty=שְׁמוֹנִים;ninety=תִּשְׁעִים;hundred=מֵאָה;thousand=אֶלֶף;zero=אֶפֶס;half=חֵצִי;quarter=רֶבַע`,
    `first=רִאשׁוֹן;second=שֵׁנִי;third=שְׁלִישִׁי;fourth=רְבִיעִי;fifth=חֲמִישִׁי;sixth=שִׁשִּׁי;seventh=שְׁבִיעִי;eighth=שְׁמִינִי`,
    `ninth=תְּשִׁיעִי;tenth=עֲשִׂירִי;double=כָּפוּל;triple=מְשֻׁלָּשׁ בְּכַמּוּת;pair=זוּג;dozen=תְּרֵיסָר;total=סְכוּם כּוֹלֵל;equal=שָׁוֶה`,
    `plus=וְעוֹד;minus=פָּחוֹת;sum=סְכוּם חֶשְׁבּוֹנִי;difference=הֶפְרֵשׁ;fraction=שֶׁבֶר;percent=אָחוּז;average=מְמֻצָּע;remainder=שְׁאֵרִית`,
  ],
  sports: [
    `run=לָרוּץ;jump=לִקְפֹּץ;walk=לָלֶכֶת;swim=לִשְׂחוֹת;kick=לִבְעֹט;throw=לִזְרֹק;catch=לִתְפֹּס;hop=לְנַתֵּר עַל רֶגֶל אַחַת;clap=לִמְחֹא כַּפַּיִם;dance=לִרְקֹד;stop=לַעֲצֹר;go=לָלֶכֶת אוֹ לִנְסֹעַ;sit=לָשֶׁבֶת;stand=לַעֲמֹד`,
    `soccer=כַּדּוּרֶגֶל;basketball=כַּדּוּרְסַל;tennis=טֶנִיס;volleyball=כַּדּוּרְעָף;baseball=כַּדּוּר בָּסִיס;hockey=הוֹקִי;golf=גּוֹלְף;bowling=כַּדֹּרֶת;cycling=רְכִיבָה עַל אוֹפַנַּיִם;skating=הַחְלָקָה עַל גַּלְגִּלִּיּוֹת;skiing=גְּלִישַׁת שֶׁלֶג;surfing=גְּלִישַׁת גַּלִּים;gymnastics=הִתְעַמְּלוּת;running=רִיצָה`,
    `team=קְבוּצָה;player=שַׂחְקָן;coach=מְאַמֵּן;goal=שַׁעַר בְּמִשְׂחָק;net=רֶשֶׁת;racket=מַחְבֵּט;baton=מַקֵּל שְׁלִיחִים;helmet=קַסְדָּה;whistle=מַשְׁרוֹקִית;field=מִגְרַשׁ דֶּשֶׁא;court=מִגְרַשׁ מְרֻצָּף;pool=בְּרֵכָה;race=מֵרוֹץ;match=מִשְׂחָק תַּחֲרוּתִי`,
    `win=לְנַצֵּחַ;lose=לְהַפְסִיד;pass=לִמְסֹר;shoot=לִבְעֹט לַשַּׁעַר;dribble=לְכַדְרֵר;bounce=לְהַקְפִּיץ;roll=לְגַלְגֵּל;climb=לְטַפֵּס;stretch=לִמְתֹּחַ;balance=לְאַזֵּן;lift=לְהָרִים;bend=לְכוֹפֵף;reach=לְהַגִּיעַ;turn=לְהִסְתּוֹבֵב`,
    `score=תּוֹצָאַת מִשְׂחָק;point=נְקֻדָּה;medal=מֵדַלְיָה;trophy=גָּבִיעַ;prize=פְּרָס;winner=מְנַצֵּחַ;referee=שׁוֹפֵט סְפּוֹרְט;opponent=יָרִיב;captain=רֹאשׁ הַקְּבוּצָה;supporter=אוֹהֵד;stadium=אִצְטַדְיוֹן;track=מַסְלוּל רִיצָה;lane=נָתִיב;finish line=קַו סִיּוּם`,
    `exercise=תַּרְגִּיל גּוּפָנִי;practice=אִמּוּן;warmup=חִמּוּם לִפְנֵי אִמּוּן;rest=מְנוּחָה;speed=מְהִירוּת;strength=כֹּחַ;skill=מְיֻמָּנוּת;effort=מַאֲמָץ;fitness=כֹּשֶׁר גּוּפָנִי;competition=תַּחֲרוּת;tournament=טוּרְנִיר;semifinal=חֲצִי גְּמָר;tie=תֵּיקוּ;record=שִׂיא`,
    `goalkeeper=שׁוֹעֵר;defender=שַׂחְקַן הֲגָנָה;forward=חָלוּץ;teammate=חָבֵר לַקְּבוּצָה;substitute=שַׂחְקָן מַחֲלִיף;timeout=פְּסַק זְמַן;halftime=הַפְסָקַת מַחֲצִית;relay=מֵרוֹץ שְׁלִיחִים;hurdle=מְשׂוּכָה;sprint=מָאוֹץ;jog=רִיצָה קַלָּה;lap=הַקָּפָה;distance=מֶרְחָק;endurance=סִבֹּלֶת`,
  ],
  school: [
    `book=סֵפֶר;pen=עֵט;pencil=עִפָּרוֹן;paper=נְיָר;eraser=מַחַק;ruler=סַרְגֵּל;school=בֵּית סֵפֶר;teacher=מוֹרֶה;child=יֶלֶד;class=כִּתָּה;read=לִקְרֹא;write=לִכְתֹּב;draw=לְצַיֵּר;sing=לָשִׁיר;play=לְשַׂחֵק;look=לְהַבִּיט;open=לִפְתֹּחַ;close=לִסְגֹּר;yes=כֵּן;no=לֹא`,
    `notebook=מַחְבֶּרֶת;workbook=חוֹבֶרֶת עֲבוֹדָה;page=עַמּוּד;letter=אוֹת;word=מִלָּה;name=שֵׁם;lesson=שִׁעוּר;student=תַּלְמִיד;friend=חָבֵר;classroom=חֲדַר כִּתָּה;board=לוּחַ;chalk=גִּיר;marker=טוּשׁ;crayon=צֶבַע שַׁעֲוָה;paint=צֶבַע לִצְבִיעָה;glue=דֶּבֶק;scissors=מִסְפָּרַיִם;folder=תִּקִּיָּה;backpack=יַלְקוּט;pencil case=קַלְמָר`,
    `question=שְׁאֵלָה;answer=תְּשׁוּבָה;sentence=מִשְׁפָּט;story=סִפּוּר;poem=שִׁיר כָּתוּב;title=כּוֹתֶרֶת;picture book=סֵפֶר תְּמוּנוֹת;dictionary=מִלּוֹן;library=סִפְרִיָּה;homework=שִׁעוּרֵי בַּיִת;test=מִבְחָן;quiz=בֹּחַן;learn=לִלְמֹד;teach=לְלַמֵּד אֲחֵרִים;think=לַחְשֹׁב;know=לָדַעַת;remember=לִזְכֹּר;forget=לִשְׁכֹּחַ;ask=לִשְׁאֹל;help=לַעֲזֹר`,
    `math=חֶשְׁבּוֹן;science=מַדָּע;art=אָמָּנוּת;music=מוּזִיקָה;history=הִיסְטוֹרְיָה;geography=גֵּאוֹגְרַפְיָה;language=שָׂפָה;reading=קְרִיאָה;writing=כְּתִיבָה;spelling=אִיּוּת;grammar=דִּקְדּוּק;alphabet=אָלֶף־בֵּית;vowel=אוֹת תְּנוּעָה;consonant=עִצּוּר;syllable=הֲבָרָה;capital letter=אוֹת גְּדוֹלָה;lowercase letter=אוֹת קְטַנָּה;period=נְקֻדָּה בְּסוֹף מִשְׁפָּט;comma=פְּסִיק;question mark=סִימַן שְׁאֵלָה`,
    `computer=מַחְשֵׁב;keyboard=מִקְלֶדֶת;printer=מַדְפֶּסֶת;tablet=מַחְשֵׁב לוּחַ;file=קֹבֶץ;document=מִסְמָךְ;website=אֲתַר אִינְטֶרְנֶט;password=סִסְמָה;program=תָּכְנָה;code=קוֹד;type=לְהַקְלִיד;click=לִלְחֹץ;save=לִשְׁמֹר;print=לְהַדְפִּיס;copy=לְהַעְתִּיק;paste=לְהַדְבִּיק;search=לְחַפֵּשׂ;choose=לִבְחֹר;check=לִבְדֹּק;correct=לְתַקֵּן`,
    `timetable=מַעֲרֶכֶת שָׁעוֹת;schedule=לוּחַ זְמַנִּים;recess=הַפְסָקָה בְּבֵית הַסֵּפֶר;playground=מִגְרַשׁ מִשְׂחָקִים;canteen=חֲדַר אֹכֶל;office=מִשְׂרָד;principal=מְנַהֵל בֵּית סֵפֶר;classmate=חָבֵר לַכִּתָּה;partner=בֶּן זוּג לְמְשִׂימָה;group=חֲבוּרָה;project=מֵיזָם;task=מְשִׂימָה;instruction=הוֹרָאָה;example=דֻּגְמָה;mistake=טָעוּת;solution=פִּתְרוֹן;rule=כְּלָל;result=תּוֹצָאָה;goal setting=הַצָּבַת יְעָדִים;progress=הִתְקַדְּמוּת`,
    `compare=לְהַשְׁווֹת;describe=לְתָאֵר;explain=לְהַסְבִּיר;predict=לַחֲזוֹת;observe=לְהִתְבּוֹנֵן;measure=לִמְדֹּד;sort=לְמַיֵּן;collect=לֶאֱסֹף;create=לִיצֹר;design=לְתַכְנֵן;improve=לְשַׁפֵּר;solve=לִפְתֹּר;review=לַחֲזֹר עַל הַחֹמֶר;discuss=לָדוּן;share=לְשַׁתֵּף;agree=לְהַסְכִּים;disagree=לַחֲלֹק עַל דֵּעָה;reason=נִמּוּק;evidence=רְאָיָה;conclusion=מַסְקָנָה`,
  ],
  nature: [
    `sun=שֶׁמֶשׁ;moon=יָרֵחַ;star=כּוֹכָב;sky=שָׁמַיִם;cloud=עָנָן;rain=גֶּשֶׁם;snow=שֶׁלֶג;wind=רוּחַ;tree=עֵץ;flower=פֶּרַח;leaf=עָלֶה;grass=דֶּשֶׁא;rock=סֶלַע;stone=אֶבֶן;sand=חוֹל;sea=יָם;river=נָהָר;lake=אֲגַם;hill=גִּבְעָה;mountain=הַר;day=יוֹם;night=לַיְלָה;hot=חַם;cold=קַר`,
    `forest=יַעַר;beach=חוֹף;island=אִי;desert=מִדְבָּר;farm=חַוָּה;park=פַּארְק;pond=בְּרֵכַת חֹרֶף;stream=פֶּלֶג;bridge=גֶּשֶׁר;cave=מְעָרָה;valley=עֵמֶק;waterfall=מַפַּל;morning=בֹּקֶר;afternoon=אַחַר הַצָּהֳרַיִם;evening=עֶרֶב;today=הַיּוֹם;tomorrow=מָחָר;yesterday=אֶתְמוֹל;week=שָׁבוּעַ;month=חֹדֶשׁ;year=שָׁנָה;season=עוֹנָה;spring=אָבִיב;summer=קַיִץ`,
    `autumn=סְתָו;winter=חֹרֶף;weather=מֶזֶג אֲוִיר;sunny=שִׁמְשִׁי;rainy=גָּשׁוּם;cloudy=מְעֻנָּן;windy=סוֹעֵר בְּרוּחַ;snowy=מֻשְׁלָג;foggy=עֲרָפִלִּי;storm=סְעָרָה;thunder=רַעַם;lightning=בָּרָק;rainbow=קֶשֶׁת בֶּעָנָן;ice=קֶרַח;frost=כְּפוֹר;dew=טַל;drop=טִפָּה;puddle=שְׁלוּלִית;mud=בֹּץ;soil=אֲדָמָה;seed=זֶרַע;root=שֹׁרֶשׁ;branch=עָנָף;bark=קְלִפַּת עֵץ`,
    `plant=צֶמַח;bush=שִׂיחַ;stem=גִּבְעוֹל;petal=עָלֶה כּוֹתֶרֶת;bud=נִצָּן;thorn=קוֹץ;pine=אֹרֶן;oak=אַלּוֹן;palm tree=עֵץ דֶּקֶל;willow=עֲרָבָה;maple=אֶדֶר;birch=שַׁדָּר;rose=וֶרֶד;daisy=חִנָּנִית;sunflower=חַמָּנִית;tulip=צִבְעוֹנִי;lily=שׁוֹשָׁן;poppy=פָּרָג;clover=תִּלְתָּן;fern=שָׁרָךְ;moss=טַחַב;cactus=צַבָּר;reed=קָנֶה;vine=גֶּפֶן`,
    `ocean=אוֹקְיָנוֹס;coast=רְצוּעַת חוֹף;bay=מִפְרָץ;cliff=צוּק;shore=שְׂפַת יָם;wave=גַּל;tide=גֵּאוּת וָשֵׁפֶל;current=זֶרֶם מַיִם;reef=שׁוּנִית;pebble=חַלּוּק נַחַל;shell=קוֹנְכִיָּה;driftwood=עֵץ סָחוּף;meadow=אָחוּ;field mouse=עַכְבַּר שָׂדֶה;plain=מִישׁוֹר;plateau=רָמָה;peak=פִּסְגָּה;slope=מִדְרוֹן;volcano=הַר גַּעַשׁ;crater=לוֹעַ הַר גַּעַשׁ;lava=לָבָה;glacier=קַרְחוֹן;dune=דִּיוּנָה;oasis=נְוֵה מִדְבָּר`,
    `air=אֲוִיר;earth=כַּדּוּר הָאָרֶץ;planet=כּוֹכַב לֶכֶת;space=חָלָל;comet=שָׁבִיט;meteor=מֵטֵאוֹר;orbit=מַסְלוּל הַקָּפָה;gravity=כֹּחַ הַכְּבִידָה;sunrise=זְרִיחָה;sunset=שְׁקִיעָה;dawn=שַׁחַר;dusk=דִּמְדּוּמִים;shadow=צֵל;sunlight=אוֹר שֶׁמֶשׁ;moonlight=אוֹר יָרֵחַ;heat=חֹם;temperature=טֶמְפֶּרָטוּרָה;degree=מַעֲלָה;forecast=תַּחֲזִית;climate=אַקְלִים;drought=בַּצֹּרֶת;flood=שִׁיטָפוֹן;breeze=רוּחַ קַלָּה;hail=בָּרָד`,
    `environment=סְבִיבָה;nature=טֶבַע;energy=אֶנֶרְגִּיָּה;resource=מַשְׁאָב;pollution=זִהוּם;waste=פְּסֹלֶת;compost=דְּשֹׁנֶת;ecosystem=מַעֲרֶכֶת אֵקוֹלוֹגִית;species=מִין שֶׁל בַּעֲלֵי חַיִּים אוֹ צְמָחִים;growth=צְמִיחָה;cycle=מַחֲזוֹר;surface=פְּנֵי שֶׁטַח;layer=שִׁכְבָה;mineral=מִינֵרָל;crystal=גָּבִישׁ;fossil=מְאֻבָּן;erosion=סְחִיפָה;evaporation=אִדּוּי;condensation=עִבּוּי;moisture=לַחוּת;oxygen=חַמְצָן;carbon dioxide=פַּחְמָן דּוּ־חַמְצָנִי;protect=לְהָגֵן;conserve=לְשַׁמֵּר`,
  ],
};

export const TOPIC_LABELS = {
  animals: 'חַיּוֹת', food: 'אֹכֶל', home: 'בַּיִת', body: 'גּוּף וּבְגָדִים',
  colors: 'צְבָעִים וּתְאָרִים', numbers: 'מִסְפָּרִים', sports: 'סְפּוֹרְט',
  school: 'בֵּית סֵפֶר', nature: 'טֶבַע', spelling: 'אִיּוּת',
  sentence: 'הַשְׁלָמַת מִשְׁפָּט', to_be: 'פֹּעַל הַקִּיּוּם', present_simple: 'הוֹוֶה פָּשׁוּט',
  past_simple: 'עָבָר פָּשׁוּט', plurals: 'רַבִּים', articles: 'תָּוִיּוֹת',
  prepositions: 'מִלּוֹת יַחַס', comparatives: 'הַשְׁוָאָה', opposites: 'נִגּוּדִים',
  reading: 'הֲבָנַת הַנִּקְרָא', phrases: 'צֵרוּפִים',
};
export const PER_AGE = {animals:20, food:20, home:20, body:12, colors:6, numbers:8, sports:14, school:20, nature:24};
export const lexicon = Object.entries(source).flatMap(([topic, rows]) => rows.flatMap((row, band) =>
  row.split(';').map(pair => {
    const [en, he] = pair.split('=');
    return {topic, age:band + 6, en, he};
  })
));
