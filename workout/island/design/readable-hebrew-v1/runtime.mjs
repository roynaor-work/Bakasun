export { copyForHebrew, hebrewCopy } from './hebrew-copy.mjs';

export function installReadable({ document: doc, search }) {
  if (new URLSearchParams(search).get('readable') !== '1') return;
  const root = doc.documentElement;
  if (root.dataset.islandReadable === '1') return;
  const stylesheet = doc.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./readable.css', import.meta.url).href;
  root.dataset.islandReadable = '1';
  doc.head.append(stylesheet);
}
