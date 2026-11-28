// Quiet game screens, group A (soccer, basketball, tennis, ski, racing). Roy, 28/11/2026: the words on the screen hide the game.
// While a game is played its screen shows no sentence, explaining word or caption: numbers, the clock, icons, bars and the short
// numbers on the players stay. What a child must know is written on the opening card of the game (quietHelpLines).
// ?quietUi=0 brings every earlier label back. Each game module reads the flag here and marks its own screen with data-quiet-a.

export function quietUiOn(search = globalThis.location?.search) {
  return new URLSearchParams(search || '').get('quietUi') !== '0';
}

/** A word kept for screen readers only: one pixel, nothing to read on the picture. */
const SR = 'position:absolute!important;width:1px!important;height:1px!important;min-width:0!important;min-height:0!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important';
// The word under the pause button (the icon stays; the paused screen keeps its words).
const SCREEN = {alpineRunner: 'alpineRush'};
const S = game => `.game-screen[data-game=${SCREEN[game] || game}][data-quiet-a=${game}]`;
const COMMON = game => `.game-screen.game-screen[data-game=${SCREEN[game] || game}][data-quiet-a=${game}][data-paused=false] .game-header .game-pause[data-kid-ux-pause-label]::after{content:none!important;display:none!important}
`;

export const QUIET_CSS = {
  soccer: `
${S('soccer')} .soccer-action-label{${SR}}
${S('soccer')} :is(.kid-soccer-touch-cue,.soccer-action-feedback,.soccer-move-hint,.soccer-action-key){display:none!important}
${S('soccer')} .soccer-fixture>span:first-child{display:none!important}
${S('soccer')} .soccer-fixture{min-width:0!important;width:auto!important;padding:4px 10px!important;opacity:.82}
${S('soccer')} .soccer-fixture .soccer-objective::before{content:"🎯 "}
${S('soccer')} .soccer-phase-banner{left:50%!important;right:auto!important;top:calc(64px + env(safe-area-inset-top))!important;transform:translateX(-50%)!important;width:auto!important;min-width:0!important;max-width:none!important;padding:4px 14px!important;font-size:22px!important;line-height:1.2!important;opacity:.78}
`,
  streetSlam: `
${S('streetSlam')} :is(.ih-action-label,.hoops-input-help){${SR}}
${S('streetSlam')} .hoops-replay-tag{padding:0 10px!important;opacity:.82}
${S('streetSlam')} .hoops-replay-tag svg{width:20px;height:20px;display:block}
${S('streetSlam')} .hoops-toast[data-kind=timeout-rejected]{opacity:.85}
`,
  tennis: `
${S('tennis')} :is(.tennis-control-caption,.tennis-receive-hint){display:none!important}
${S('tennis')} .tennis-out-sign bdi{${SR}}
`,
  islandRacing: `
${S('islandRacing')} :is(.racing-position-label,.racing-track,.racing-speed-unit,.rb-lights-label,.rb-early,.racing-drift-tip,.racing-pit-notice,.rt-name,.rt-gap){display:none!important}
${S('islandRacing')} :is(.racing-action-copy,.racing-pit-label,.racing-pit-sub,.racing-pit-change-text,.racing-pit-change-hint,.racing-hint b){${SR}}
${S('islandRacing')} .racing-hint:not([data-kid-racing-step]){display:none!important}
${S('islandRacing')}:not([data-racing-text=corner]) .racing-toast{display:none!important}
${S('islandRacing')} .game-controls .racing-auto{font-size:0!important;width:48px!important;min-width:48px!important;gap:4px!important;justify-content:center!important}
${S('islandRacing')} .game-controls .racing-auto::after{content:"⏫";font-size:20px;line-height:1}
${S('islandRacing')} .racing-tower{width:auto!important;min-width:0!important}
`,
  alpineRunner: `
${S('alpineRunner')} .alpine-runner-hud span{font-size:1rem;line-height:1}
${S('alpineRunner')} .alpine-runner-power{opacity:.9}
`,
  alpineRush: `
${S('alpineRush')} :is(.alpine-trick-label,.alpine-boost b,.alpine-boost small,.alpine-boost-caption,.alpine-trick-caption,.kid-alpine-preview b,.alpine-power[data-power=shield] b,.alpine-of small,.alpine-distance small,.alpine-time small,.ih-meter-label){${SR}}
${S('alpineRush')} :is(.alpine-track-line,.alpine-steer-hint span:nth-child(2),.alpine-dial-unit,.alpine-world-label){display:none!important}
${S('alpineRush')} .alpine-distance::before{content:"🏁 "}
${S('alpineRush')} .alpine-lights-go{font-size:0!important}
${S('alpineRush')} .alpine-lights-go::after{content:"▶";font-size:34px;line-height:1}
${S('alpineRush')} .alpine-callout{opacity:.85}
${S('alpineRush')} .alpine-league-goals{flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;width:max-content}
`,
};

const installed = new Set();
/** Marks the screen of one game as quiet and installs the rules of that game once. Returns the undo for dispose. */
export function quietMark(screen, game, on = quietUiOn()) {
  if (!on || !screen?.ownerDocument) return () => {};
  const doc = screen.ownerDocument;
  if (!installed.has(game) && QUIET_CSS[game]) {
    installed.add(game);
    const style = doc.createElement('style');
    style.dataset.quietUiA = game;
    style.textContent = COMMON(game) + QUIET_CSS[game];
    doc.head.append(style);
  }
  screen.dataset.quietA = game;
  return () => { if (screen.dataset.quietA === game) delete screen.dataset.quietA; };
}

/** What left the playing screen and a child still has to know: one more line on the opening card of the game. */
export const QUIET_HELP = {
  soccer: 'בַּכַּפְתּוֹרִים יֵשׁ רַק צִיּוּרִים: נַעַל לִבְעִיטָה, כַּדּוּר לִמְסִירָה, בָּרָק לְרִיצָה מְהִירָה, שְׁנֵי חִצִּים לְהַחְלָפַת שַׂחְקָן. בַּהֲגַנָּה: יָד לַחֲטִיפָה וְשַׂחְקָן גּוֹלֵשׁ לִגְלִישָׁה. בְּשִׁדּוּר חוֹזֵר נוֹגְעִים בַּמִּגְרָשׁ כְּדֵי לְדַלֵּג. בִּבְעִיטָה חָפְשִׁית וּבְקֶרֶן הַמַּקֵּל מְכַוֵּן. הַמַּטָּרָה בַּפִּנָּה סוֹפֶרֶת אֶת מְשִׂימַת הַמִּשְׂחָק.',
  streetSlam: 'בכפתורים יש רק ציורים: ברק לריצה מהירה, מגן לחסימה. מסירה: נגיעה לשחקן קרוב, נגיעה כפולה למסירת קרקע, החזקה למסירה רחוקה. שעון עם איקס אומר שאי אפשר לקחת פסק זמן עכשיו.',
  tennis: 'בכפתורים יש רק ציורים: ברק לחבטה, מחבט וכדור להגשה, קשת להגבהה, חץ מתעגל למכה קצרה ליד הרשת. כשהיריב מגיש זזים בג׳ויסטיק ימינה או שמאלה כדי לבחור איפה לעמוד. כשהכדור יוצא או נתקע ברשת מופיע שלט קטן והשופט קורא.',
  islandRacing: 'בכפתורים יש רק ציורים. בזינוק מחכים שהאורות ייכבו. בסיבוב חד מחזיקים דריפט ומסובבים. הכפתור עם שני החצים למעלה מדליק ומכבה האצה אוטומטית. דגל הוא ההקפה, שעון הוא זמן ההקפה האחרונה, כוכב הוא השיא. משולש אזהרה אומר שיצאתם מהמסלול.',
  alpineRunner: 'בזמן הגלישה יש רק ציורים ומספרים: סרגל הוא המרחק במטרים, מטבע הוא המטבעות, כוכב הוא הניקוד. מגן, מגנט ומטבע כפול מופיעים עם השניות שנשארו להם.',
  alpineRush: 'בזמן הגלישה יש רק ציורים ומספרים. בכפתורים: ברק להאצה, וארבעה טריקים סביבו שלוחצים עליהם רק באוויר. כשמופיעים חצים מסתובבים ליד מד המהירות, זה הזמן לבחור טריק. חץ למטה בג׳ויסטיק מאט. דגל הוא המרחק לסיום. פתית שלג הוא קרח חלק, ענן הוא שלג עמוק, משולש אזהרה הוא מפריעים בדרך, והמספר לידם הוא המרחק במטרים. חץ חוזר אומר נפילה וחזרה למסלול.',
};
export function quietHelpLine(id, on = quietUiOn()) {
  return on ? QUIET_HELP[id] || null : null;
}
