const duration = 600;
const ages = [7, 9, 12];
const scenarios = { baseline: 'מחירים בקוד', proposal: 'מחירים מוצעים' };
const kinds = { building: 'מבנה', equipment: 'דרגת ציוד' };
const metrics = [
  ['balance', 'יתרת מטבעות'],
  ['earned', 'מטבעות שהתקבלו במצטבר'],
  ['buildings', 'מבנים חדשים שהוצבו'],
  ['equipment', 'דרגות ציוד שנפתחו'],
];
const plot = { left: 78, right: 445, top: 10, bottom: 153 };
const number = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 });
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function numberCell(value) {
  return `<bdi dir="ltr">${number.format(value)}</bdi>`;
}

function createScale(maximum) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, maximum / 4)));
  const step = [1, 2, 2.5, 5, 10]
    .map(factor => factor * magnitude)
    .find(candidate => Number.isInteger(candidate) && candidate * 4 >= maximum);
  const count = Math.max(1, Math.ceil(maximum / step));
  return { top: count * step, ticks: Array.from({ length: count + 1 }, (_, index) => index * step) };
}

const pixel = value => value.toFixed(1);
const xOf = minute => plot.left + (minute / duration) * (plot.right - plot.left);

function stepPath(points, metric, yOf) {
  let previous = points[0][metric];
  let path = `M${pixel(xOf(0))} ${pixel(yOf(previous))}`;
  for (const point of points.slice(1)) {
    if (point[metric] === previous) continue;
    previous = point[metric];
    path += `H${pixel(xOf(point.minute))}V${pixel(yOf(previous))}`;
  }
  return `${path}H${plot.right}`;
}

function renderPlot(age, runs, key, title, scale) {
  const id = `age-${age}-${key}`;
  const yOf = value => plot.bottom - (value / scale.top) * (plot.bottom - plot.top);
  const minuteTicks = [0, 120, 240, 360, 480, 600];
  const grid = scale.ticks.map(tick => {
    const y = pixel(yOf(tick));
    return `<path class="grid" d="M${plot.left} ${y}H${plot.right}"/><text x="${plot.left - 8}" y="${y}" text-anchor="end" dominant-baseline="middle">${number.format(tick)}</text>`;
  }).join('\n');
  const time = minuteTicks.map(tick => {
    const x = pixel(xOf(tick));
    return `<path class="grid" d="M${x} ${plot.top}V${plot.bottom}"/><text x="${x}" y="170" text-anchor="middle">${tick}</text>`;
  }).join('\n');
  const lines = runs.map(run => `<path class="curve ${run.scenario}" d="${stepPath(run.points, key, yOf)}"/>`).join('\n');
  const totals = runs.map(run => `<div><dt>${scenarios[run.scenario]}</dt><dd>${numberCell(run.points.at(-1)[key])}</dd></div>`).join('');
  return `<figure aria-labelledby="${id}">
    <figcaption id="${id}">${title}</figcaption>
    <svg viewBox="0 0 470 196" role="img" aria-labelledby="${id}-title" aria-describedby="${id}-description" dir="ltr">
      <title id="${id}-title">${title} בפרופיל גיל ${age}</title>
      <desc id="${id}-description">תרשים מדרגות לאורך 600 דקות. קו רציף למחירים בקוד וקו מקווקו למחירים המוצעים, כאשר מוצגים שני תרחישים.</desc>
      ${grid}
      ${time}
      ${lines}
      <text x="${(plot.left + plot.right) / 2}" y="190" text-anchor="middle" lang="he">דקות משחק</text>
    </svg>
    <dl class="totals" aria-label="ערכים בדקה 600">${totals}</dl>
  </figure>`;
}

function renderUnlocks(runs) {
  const events = runs.flatMap(run => run.unlocks.map(unlock => ({ ...unlock, scenario: run.scenario })));
  events.sort((first, second) => first.minute - second.minute);
  if (events.length === 0) return '<p>מספר הפתיחות בפרופיל הזה הוא אפס.</p>';

  const rows = events.map(event => `<tr>
            <td>${numberCell(event.minute)}</td>
            <td>${scenarios[event.scenario]}</td>
            <td>${kinds[event.kind]}</td>
            <td>${escapeHtml(event.name ?? event.id)}</td>
            <td>${event.source === 'stars' ? 'תגמול כוכבים' : numberCell(event.price)}</td>
          </tr>`).join('\n');
  return `<details>
    <summary>פירוט הפתיחות לפי דקה</summary>
    <div class="table-scroll" role="region" aria-label="טבלת פתיחות לפי דקה" tabindex="0">
      <table>
        <thead><tr><th scope="col">דקה</th><th scope="col">תרחיש</th><th scope="col">סוג</th><th scope="col">פריט</th><th scope="col">מחיר במטבעות או תגמול</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </details>`;
}

function renderAge(age, runs, scales) {
  return `<section id="age-${age}" aria-labelledby="age-${age}-heading">
    <h2 id="age-${age}-heading">פרופיל גיל ${age}</h2>
    <div class="plots">
      ${metrics.map(([key, title]) => renderPlot(age, runs, key, title, scales[key])).join('\n')}
    </div>
    ${renderUnlocks(runs)}
  </section>`;
}

export function renderCharts(runs) {
  const grouped = ages.map(age => Object.keys(scenarios)
    .flatMap(scenario => runs.filter(run => run.age === age && run.scenario === scenario)));
  const scales = Object.fromEntries(metrics.map(([key]) => {
    const maximum = runs.reduce((largest, run) => Math.max(largest, ...run.points.map(point => point[key])), 0);
    return [key, createScale(maximum)];
  }));
  const legend = Object.entries(scenarios).filter(([id]) => runs.some(run => run.scenario === id))
    .map(([id, label]) => `<li><span class="swatch ${id}" aria-hidden="true"></span>${label}</li>`).join('');
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>עקומות כלכלת האי</title>
  <style>
    :root { color-scheme: light; font: 100%/1.55 Arial, sans-serif; background: #f4f6f8; color: #192d3d; }
    body { margin: 0 auto; padding: 1.5rem clamp(0.875rem, 4vw, 3rem) 3rem; max-width: 69rem; }
    h1, h2 { line-height: 1.2; }
    h1 { margin: 0; font-size: clamp(1.8rem, 5vw, 2.6rem); }
    h2 { font-size: 1.4rem; margin: 0 0 0.9rem; }
    p { margin: 0.65rem 0; max-width: 66ch; }
    nav, .legend { display: flex; flex-wrap: wrap; gap: 0.55rem 1.25rem; }
    nav { margin: 1.15rem 0; }
    a { color: #234d82; text-underline-offset: 0.2em; }
    a:focus-visible, summary:focus-visible, .table-scroll:focus-visible { outline: 2px solid #234d82; outline-offset: 3px; }
    .legend { list-style: none; padding: 0; margin: 1rem 0 0; }
    .legend li { display: flex; align-items: center; gap: 0.45rem; }
    .swatch { width: 1.7rem; border-block-start: 3px solid #234d82; }
    .swatch.proposal { border-block-start: 3px dashed #966020; }
    section { margin-top: 1.6rem; border-top: 1px solid #cdd8e2; padding-top: 1.2rem; }
    .plots { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr)); gap: 0.7rem; }
    figure { background: #fff; border: 1px solid #d5dde6; border-radius: 0.45rem; margin: 0; padding: 0.65rem 0.85rem; min-width: 0; }
    figcaption { font-weight: 700; }
    svg { display: block; width: 100%; height: auto; margin-block: 0.25rem; overflow: visible; direction: ltr; }
    svg text { fill: #33495a; font-size: 16px; }
    .grid { stroke: #e1e7ed; fill: none; }
    .curve { stroke: #234d82; stroke-width: 2.65; stroke-linejoin: round; fill: none; }
    .curve.proposal { stroke: #966020; stroke-width: 2.25; stroke-dasharray: 7 4; }
    .totals { border-top: 1px solid #e1e7ed; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; margin: 0; padding-top: 0.45rem; font-size: 0.9rem; }
    .totals div { display: flex; align-items: baseline; gap: 0.35rem; }
    .totals dd { margin: 0; font-weight: 700; }
    details { margin-top: 0.8rem; }
    summary { cursor: pointer; width: fit-content; font-weight: 700; padding: 0.35rem 0; }
    .table-scroll { overflow-x: auto; border: 1px solid #d5dde6; border-radius: 0.45rem; }
    table { border-collapse: collapse; width: 100%; background: #fff; font-size: 0.92rem; }
    td, th { text-align: start; padding: 0.45rem 0.7rem; }
    th { background: #e9eff5; }
    td { border-top: 1px solid #e1e7ed; }
    @media print { section { break-inside: avoid; } body { padding: 0; } }
  </style>
</head>
<body>
  <header>
    <h1>עקומות כלכלת האי</h1>
    <p>עשר שעות משחק מדומות לכל פרופיל. יתרת המטבעות כוללת את תקציב ההתחלה ופוחתת לאחר רכישות. הסכום המצטבר סופר מטבעות שהתקבלו במהלך ההרצה. המצב נדגם בכל דקה. המספרים מתחת לתרשימים מציגים את הערך בדקה 600.</p>
    <p>ספירת הפתיחות מתחילה מאפס בשמירה חדשה. מבנה שנרכש נספר בעת הצבתו, ודרגת ציוד נספרת בעת הרכישה או קבלת תגמול כוכבים. טבלת הפתיחות מציגה גם את שדרוגי המבנים ואת זמן כל פעולה.</p>
    <nav aria-label="מעבר לפרופיל גיל">${ages.map(age => `<a href="#age-${age}">גיל ${age}</a>`).join('')}</nav>
    <ul class="legend" aria-label="מקרא תרחישים">${legend}</ul>
  </header>
  <main>
    ${grouped.map((ageRuns, index) => renderAge(ages[index], ageRuns, scales)).join('\n')}
  </main>
</body>
</html>
`;
}
