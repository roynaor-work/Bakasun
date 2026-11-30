# תוצרי אימות

[נתוני הסימולציה](simulation.json) כוללים תוצאה לכל תא, התפלגות הניצחון הראשון ומספר החישובים לכל תא. [פלט בדיקות היחידה](node-test.tap) נוצר עם מדווח TAP. שיטת המדידה והממצאים מרוכזים ב־[דוח](../REPORT.md).

בדיקות המאגר הממוקדות הורצו משורש המאגר.

```sh
node --test tests/island-kids-level.test.mjs tests/island-boars-levels.test.mjs \
  tests/island-aliens-naval-v24.test.mjs tests/island-tennis-v25.test.mjs \
  workout/island/tests/racing-league-integration.test.mjs tests/island-fire-levels-rescue.test.mjs \
  tests/island-hoops-v250.test.mjs tests/island-soccer-league.test.mjs tests/island-catch-v8.test.mjs
```
