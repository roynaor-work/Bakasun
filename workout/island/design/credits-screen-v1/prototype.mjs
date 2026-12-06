import {renderCredits} from './credits.mjs';
import entries from './credits.json' with {type: 'json'};

const root = document.querySelector('main');
const enabled = new URLSearchParams(location.search).get('credits') === '1';
function showGate() {
  root.innerHTML = '<section class="panel"><h1>אזור המבוגרים</h1><p>כדי להיכנס, החזיקו את הכפתור למשך שנייה וחצי.</p><button>כניסה לאזור המבוגרים</button></section>';
  const button = root.querySelector('button');
  let timer;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    button.classList.remove('holding');
  }
  function start(event) {
    if (timer || event.repeat) return;
    event.preventDefault();
    button.classList.add('holding');
    timer = setTimeout(() => { cancel(); showParent(); }, 1400);
  }
  button.onpointerdown = event => {
    if (event.button === 0) { button.setPointerCapture(event.pointerId); start(event); }
  };
  button.onkeydown = event => {
    if (['Enter', ' '].includes(event.key)) start(event);
  };
  for (const type of ['keyup', 'pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
    button.addEventListener(type, cancel);
  }
  button.focus();
}

function showParent(returning = false) {
  root.innerHTML = '<section class="panel"><h1 tabindex="-1">הגדרות הורים</h1><div class="actions"></div></section>';
  const actions = root.querySelector('.actions');
  if (enabled) {
    const entry = document.createElement('button');
    entry.textContent = 'תודות ורישיונות';
    entry.onclick = () => renderCredits(root, entries, {onBack: () => showParent(true)});
    actions.append(entry);
  }
  const exit = document.createElement('button');
  exit.textContent = 'יציאה מאזור המבוגרים';
  exit.onclick = showGate;
  actions.append(exit);
  (returning ? actions.firstElementChild : root.querySelector('h1')).focus();
}
showGate();
