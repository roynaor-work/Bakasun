# כוונון קושי באי, גרסה 2

בסיס `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסת האי `island-v2-20261107-34`.

החבילה מיועדת למרוצים בשלבים 15 ו־30, לטניס בשלב 30, לספינות בשלב 15 ולסקי בשלב 3. היא כוללת הצעות לערכי הקושי וחומר לשחזור בדיקת הדפדפן. שילוב במוצר באחריות Claude.

הדגל `?kidsLevelV2=1` מיועד להפעלת הכוונון. השמטת הדגל או ערך אחר מחזירים את ערכי הבסיס בטעינה מחדש של הדף.

- [דוח המדידה](REPORT.md)
- [הוראות חיבור](INTEGRATION.md)
- [תיעוד האימות](verification/README.md)

## שחזור מקומי

נדרשים Node.js 22 ומעלה, Git, tar, Playwright ו־Chromium מותקנים מקומית. פענוח נכסי Draco משתמש ב־Python 3 וב־`libassimp.so.5` עם תמיכת Draco. אובייקט ה־Git של ענף הבוטים צריך להיות זמין בעותק המקומי ב־`c58394eb488221e6cf9a06a142ec0153b5ac5a71`. החבילה מריצה את מדיניות הבוטים מאותו קומיט.

משורש הריפו, מציגים את מזהי המשחקים והשלבים הזמינים.

```sh
node workout/island/design/kids-levels-patches-v2/tools/verify.mjs --list
```

בדיקה מהירה לפני ואחרי. קובצי הפלט צריכים להיות חדשים בכל הרצה.

```sh
node workout/island/design/kids-levels-patches-v2/tools/verify.mjs --quick --fast-repeat --games alpineRush,tennis,navalDuel,islandRacing --out /tmp/kids-v2-before-quick.json
node workout/island/design/kids-levels-patches-v2/tools/verify.mjs --quick --fast-repeat --games alpineRush,tennis,navalDuel,islandRacing --kids-level-v2 1 --out /tmp/kids-v2-after-quick.json
```

משמיטים `--quick` למדידה של 20 זרעים בכל תא. אפשר לפצל לפי `--games`, `--stages` ו־`--ages`, ולכתוב כל תוצאה מיד בעזרת `--journal`. מצב `--kids-level-v2 0` טוען את המניפסטים ומריץ את ערכי הבסיס. התיעוד בתיקיית האימות מפרט את הגדרות ההרצות שבדוח.
