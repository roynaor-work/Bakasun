# מקורות ורישיונות

כל הכוריאוגרפיות של v4 מקוריות למשימה ונוצרו מקומית באמצעות IK אנליטי. אין כאן motion capture מסחרי, קטעי וידאו, הקלטות שמע או נכסים שהורדו מהרשת במהלך המשימה.

| קבצים או רכיב | מקור ורישיון |
|---|---|
| tools/author.mjs, tools/build.mjs, runtime/motions.json, runtime/catalog.json, runtime/tennis-motion-v4.glb | תנועות מקוריות, מסלולי כדור וערוצי אנימציה ב־CC0-1.0. שמאל וימין נכתבו במפורש. |
| runtime/rig.mjs | נגזר מכלי השלד של soccer-clips-v13 בקומיט הבסיס, CC0-1.0. שלד 18 העצמות של design/motion/soccer.json. נתיב הייבוא הותאם, ומרחק IK מזערי לזרוע הוגבל ל־0.135 מ׳ לפי כלי v2 כדי למנוע כיפוף יתר במרפק. |
| runtime/player.mjs, tools/glb.mjs | עותקי CC0-1.0 מ־soccer-clips-v13/runtime/player.mjs ומ־source/glb.mjs בקומיט הבסיס. |
| עקומת הבקרה וכיוון המחבט ב־tools/author.mjs | נגזרי CC0 מ־tennis-motion-v2/source/author.mjs ו־tennis-motion-v3/source/author.mjs שבקומיט הבסיס. הגבלת פרקי הידיים בסיבוב מזערי נכתבה מחדש ב־v4; התנועה עצמה חדשה. |
| runtime/player.glb | עותק ללא שינוי של tennis-motion-v2/source/reference/grip-player.glb בקומיט הבסיס. CC0-1.0 לפי tennis-motion-v2/LICENSES.md. מחבט, אחיזה וידיים מתוך tennis-grip-v1@a096e507b11389fc10272c38101f968820e89f7e. גוף בדיוני, בגדים וטקסטורות ממסלול soccer-header-v1, soccer-motion-v10@57c536e1291803161e069eff97987295c6194466, המבוסס על MakeHuman hm08 ונכסי מערכת CC0 של soccer-motion-v8. |
| vendor/three.module.js, vendor/GLTFLoader.js, vendor/BufferGeometryUtils.js | עותקים מקומיים ללא שינוי של Three.js r160 מתוך tennis-motion-v2/vendor, MIT, Copyright Three.js authors. הנוסח המלא ב־vendor/LICENSE.three. לא נטענת הרחבת דחיסה. |
| תצוגה, מתאם מוצע, כלי צילום ואימות, תיעוד ועדויות verification | יצירה מקורית למשימה ב־CC0-1.0. תצלומי הנכסים לעיל שומרים על רישיונותיהם. |

התרומות המקוריות מוקדשות לנחלת הכלל לפי [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). במידה המותרת בחוק, המחבר מוותר על זכויות היוצרים והזכויות הנלוות בתרומות אלה. קישורי הרישיון הם אסמכתאות בלבד ואינם נדרשים להרצה.

Playwright, Chromium ו־Pillow הם כלי סביבה, ואינם מופצים בערכה. לא נעשה שימוש ב־Draco, Meshopt או WASM. חתימות הקבצים והמקורות נרשמות ב־verification/manifest.json אחרי האימות.
