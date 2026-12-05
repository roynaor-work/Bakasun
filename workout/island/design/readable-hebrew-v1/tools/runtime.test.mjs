import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyForHebrew, hebrewCopy, withHebrewCopy, installReadable } from '../runtime.mjs';

test('independent exact opt-in for the Hebrew dictionary', () => {
  const strings = { 'minigame.again': 'עוד פעם', 'minigame.stage': 'שלב {stage}' };
  for (const search of ['', '?readable=1', '?hebrewCopy=0', '?hebrewCopy=true']) {
    assert.equal(withHebrewCopy(strings, {lang:'he',search}), strings);
    assert.equal(copyForHebrew('start', 'התחל', {lang:'he',search}), 'התחל');
  }
  const flags = {lang:'he',search:'?hebrewCopy=1'};
  const result = withHebrewCopy(strings, flags);
  assert.equal(result['minigame.again'], 'לשחק שוב');
  assert.equal(result['minigame.stage'], strings['minigame.stage']);
  assert.equal(copyForHebrew('start', 'התחל', flags), 'מתחילים');
  assert.equal(copyForHebrew('toString', 'ברירת מחדל', flags), 'ברירת מחדל');
  assert.equal(withHebrewCopy(strings, {...flags,lang:'en'}), strings);
  assert.equal(strings['minigame.again'], 'עוד פעם');
});

test('copy uses short sentences without Arabic script or exclamation marks', () => {
  for (const text of Object.values(hebrewCopy)) {
    assert.doesNotMatch(text, /[!\p{Script=Arabic}]/u);
    for (const sentence of text.split(/[.?]/)) {
      assert.ok((sentence.trim().match(/\S+/g) ?? []).length <= 8, text);
    }
  }
});

test('readability stylesheet installs only once and only on the CSS flag', () => {
  const links = [];
  const document = {
    documentElement:{dataset:{}}, head:{append:node=>links.push(node)},
    createElement: tag => ({tag}),
  };
  for (const search of ['', '?hebrewCopy=1', '?readable=0', '?readable=true'])
    installReadable({document,search});
  assert.equal(links.length,0);
  assert.deepEqual(document.documentElement.dataset,{});
  installReadable({document,search:'?readable=1'});
  installReadable({document,search:'?readable=1'});
  assert.equal(links.length,1);
  assert.equal(document.documentElement.dataset.islandReadable,'1');
  assert.equal(links[0].rel,'stylesheet');
  assert.match(links[0].href,/readable\.css$/);
});
