import { CATALOG } from '../catalog.mjs';
import { createSportsAudio } from '../sports-audio.mjs';

const labels = {
  kick: 'בעיטה', pass: 'מסירה', ball: 'כדור על דשא', post: 'קורה', bar: 'משקוף',
  net: 'רשת', save: 'הדיפה או תפיסה', step: 'צעד', release: 'שחרור לזריקה',
  floor: 'כדור על פרקט', rim: 'טבעת', board: 'לוח',
  'crowd-build': 'התלהבות לפני ניסיון', 'crowd-cheer': 'יציע אחרי הצלחה', 'crowd-groan': 'אנחת החטאה',
  'whistle-short': 'שריקה קצרה', 'whistle-double': 'שריקה כפולה', 'whistle-triple': 'שריקה משולשת',
};
const field = document.querySelector('#cues'), sport = document.querySelector('#sport');
const status = document.querySelector('#status'), activity = document.querySelector('#activity');
const mute = document.querySelector('#mute'), bed = document.querySelector('#bed');
let current, muted = false, live = false;

function select() {
  current?.dispose();
  current = createSportsAudio({ sport: sport.value, muted });
  current.setLive(live);
  current.setActivity(+activity.value);
  void current.prepare();
  status.textContent = '';
  for (const node of field.querySelectorAll('button')) node.remove();
  for (const cue of Object.keys(CATALOG[sport.value])) {
    if (cue === 'crowd-bed') continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labels[cue];
    button.onclick = async () => {
      const audio = current;
      if (await audio.unlock() && audio === current) {
        status.textContent = audio.play(cue) ? labels[cue] : 'ממתין עד שאפשר להשמיע שוב';
      }
    };
    field.append(button);
  }
}
sport.onchange = select;
mute.onclick = () => {
  muted = !muted;
  mute.setAttribute('aria-pressed', String(muted));
  current.setMuted(muted);
};
bed.onclick = async () => {
  live = !live;
  bed.setAttribute('aria-pressed', String(live));
  current.setLive(live);
  await current.unlock();
};
activity.oninput = () => current.setActivity(+activity.value);
document.querySelector('#unlock').onclick = async () => {
  status.textContent = await current.unlock() ? 'השמע הופעל' : 'השמע ממתין להפעלה';
};
window.addEventListener('pagehide', () => current.dispose());
select();

if (new URLSearchParams(location.search).get('verify') === '1') {
  const { verifyOffline } = await import('./web-audio-check.mjs');
  window.verifyOffline = verifyOffline;
  window.liveCheck = {
    read: () => current.status,
    play: cue => current.play(cue),
    live: value => current.setLive(value),
    pause: value => current.setPaused(value),
    mute: value => current.setMuted(value),
    dispose: () => current.dispose(),
  };
}
