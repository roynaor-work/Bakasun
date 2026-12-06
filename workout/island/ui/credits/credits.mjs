const copy = {
  he: {title: 'תודות ורישיונות', back: 'חזרה', language: 'English', details: 'מקור ורישיון', source: 'מקור הדגם', terms: 'רישיון הייחוס'},
  en: {title: 'Credits and licences', back: 'Back', language: 'עברית', details: 'Source and licence', source: 'Model source', terms: 'Attribution licence'}
};

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

export function renderCredits(root, entries, {language = 'he', onBack} = {}) {
  const labels = copy[language];
  const english = language === 'en';
  const screen = element('section', '', 'credits');
  screen.lang = language;
  screen.dir = english ? 'ltr' : 'rtl';

  const bar = element('nav');
  bar.setAttribute('aria-label', labels.title);
  const back = element('button', labels.back);
  back.onclick = onBack;
  const toggle = element('button', labels.language);
  toggle.lang = english ? 'he' : 'en';
  toggle.onclick = () => renderCredits(root, entries, {language: toggle.lang, onBack});
  bar.append(back, toggle);

  const title = element('h1', labels.title);
  title.tabIndex = -1;
  screen.append(bar, title);
  for (const entry of entries) {
    const card = element('article');
    const header = element('header');
    const name = element('h2', entry.name);
    name.dir = 'ltr';
    name.lang = 'en';
    const licence = element('span', entry.licence, 'licence');
    licence.dir = 'ltr';
    licence.lang = 'en';
    header.append(name, licence);
    card.append(header, element('p', entry[language]));
    if (entry.source && entry.terms) {
      const details = element('details');
      details.append(element('summary', labels.details));
      for (const [label, url] of [[labels.source, entry.source], [labels.terms, entry.terms]]) {
        const address = element('p', url, 'address');
        address.dir = 'ltr';
        details.append(element('strong', label), address);
      }
      card.append(details);
    }
    screen.append(card);
  }
  root.replaceChildren(screen);
  window.scrollTo(0, 0);
  title.focus({preventScroll: true});
}
