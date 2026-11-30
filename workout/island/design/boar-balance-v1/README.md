# איזון שלבי הגנה על החווה

חבילת איזון ל־40 שלבי הקמפיין על בסיס קומיט `6806a715a5507a62b6e07193e89c91b2519187be`.

- [דוח המדידה והבדיקות](REPORT.md)
- [ביקורת הכללים מול קוד המשחק](verification/audit.md)
- [טלאי הקושי](level-patch.json)
- [תוצאות כל הריצות](verification/results.json)
- [רישוי ומקורות](LICENSES.md)

## שימוש בטלאי

כל רשומה ב־`level-patch.json` מכילה מספר שלב וערכי `difficulty` מוחלטים. הערכים משתמשים בשמות וביחידות של `levels.mjs`. בשלבים 1–20 `gap` מכפיל את זמני ההופעה. בשלבים 21–40 `spawnGap` ו־`interWave` נמדדים בשניות. כאשר קיים `bossHp`, הוא מציין את בריאות הבוס ביחידות משחק.

`getStageData(stage, difficulty)` מדגים את החלת הרשומה על תוכנית השלב ועל האויבים. בחיבור עתידי אפשר למזג את רשומת `difficulty` לתוך אובייקט השלב המתאים. החבילה מיועדת לבדיקה ולהשוואה של המועמד.

## שחזור מקומי

מתוך תיקייה זו, עם Node.js 24.

```sh
node verification/check.mjs --replay
node --test verification/*.test.mjs
node tools/measure.mjs
node tools/measure.mjs --sensitivity
```

החיפוש המלא בוחן מראש אפשרויות רבות לכל שלב ועשוי להימשך כמה דקות. אפשר לשמור את המועמדים לשימוש חוזר.

```sh
node tools/tune.mjs --cache /tmp/boar-balance-v1-candidates.json --write
```

להרצת בדיקת המשחק המקורית נדרש Chromium מקומי. הבדיקה קוראת את קובצי המשחק דרך צינור מקומי של Chromium.

```sh
node verification/game-probe.mjs
node verification/game-probe.mjs --patch
```
