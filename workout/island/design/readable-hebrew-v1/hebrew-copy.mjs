export const hebrewCopy = Object.freeze({
  chooseGame: 'בחרו משחק',
  chooseStage: 'בחרו שלב',
  start: 'מתחילים',
  play: 'לשחק',
  replay: 'לשחק שוב',
  nextStage: 'לשלב הבא',
  keepPlaying: 'להמשיך לשחק',
  gameHome: 'לתפריט המשחק',
  library: 'לכל המשחקים',
  exit: 'לחזור לאי',
  help: 'איך משחקים',
  close: 'לסגור',
  stages: 'בחירת שלב',
  shortShot: 'מכה קצרה',
  listen: 'לשמוע שוב',
  score: 'ניקוד',
  win: 'ניצחתם',
  loss: 'אפשר לנסות שוב',
});

export function copyForHebrew(key, fallback, { lang, search } = {}) {
  return lang === 'he' && new URLSearchParams(search).get('hebrewCopy') === '1'
    && Object.hasOwn(hebrewCopy, key) ? hebrewCopy[key] : fallback;
}
