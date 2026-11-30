# חבילת patches למדידת רמות

הענף מכיל רק קבצים חדשים בתיקייה זו. קובצי המקור של המשחקים לא משתנים בענף. התיקונים מיועדים לבדיקה בעותק נפרד של main בקומיט שמופיע ב־REPORT.md.

## שחזור

נדרש Node.js 22 ומעלה, Git, Bash ו־tar. ללא התקנת חבילות וללא WASM.

```bash
node workout/island/design/kids-levels-patches-v1/sim/prepare.mjs
```

הפקודה מחלצת את המקור מהקומיט הנעול לתיקייה זמנית, מחילה שם בלבד את ה־patches ומדפיסה את הנתיב. מחליפים בפקודות הבאות את `/tmp/clean-copy` בנתיב שהתקבל.

```bash
PATCHED_REPO=/tmp/clean-copy node --test workout/island/design/kids-levels-patches-v1/tests/*.test.mjs
```

```bash
node workout/island/design/kids-levels-patches-v1/sim/run.mjs root=/tmp/clean-copy n=30 seed0=1
```

להחלה ידנית על checkout נקי ונפרד של אותו קומיט:

```bash
bash workout/island/design/kids-levels-patches-v1/apply.sh /tmp/clean-copy
```

`?kidsPatches=0` מחזיר את התנהגות main עם ההקלות הקיימות. `?kidsLevel=0` מחזיר את המצב שלפני ההקלות הקיימות. `?kidsAdaptive=0` משבית רק את שינוי הרצפים והפעלתם, תוך שימור הנתונים שכבר נשמרו.

המדידה משתמשת בפרופילים הקיימים k7, k9, k12 ובריצות מזווגות לפי seed. אחוזי ניצחון הם תוצאות בוט, ללא הסקת תוצאה על שחקנים אנושיים. אין קלט שמע בסביבה.
