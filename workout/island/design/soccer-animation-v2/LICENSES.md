# רישיונות ומקורות

כל 17 תנועות הפעולה נוצרו במיוחד לחבילה זו ב־`tools/build.mjs`, ללא לכידת תנועה חיצונית, וידאו, שירות יצירה חיצוני או נכסי רשת. התנועות, הסמנים, כלי הבנייה והבדיקה המקוריים, התיעוד וצילומי הבדיקה מוקדשים לנחלת הכלל לפי [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). במידה המותרת בחוק, מוותרים על זכויות היוצרים והזכויות הנלוות בתרומות המקוריות.

| קבצים | מקור ורישיון |
|---|---|
| `runtime/clips/*.glb` | תנועה מקורית CC0; שלד, עור, משקלים וגאומטריה CC0 מהייחוס המקומי להלן |
| `runtime/reference/idle_relaxed.glb`, `run.glb` | עותקים מותאמים מ־[soccer-clips-v13 באותו בסיס main](https://github.com/roynaor-work/Bakasun/tree/6806a715a5507a62b6e07193e89c91b2519187be/workout/island/design/soccer-clips-v13/runtime/reference), לפי [רישיון CC0 של החבילה](../soccer-clips-v13/LICENSES.md). חתימות המקור והפלט ב־`verification/provenance.json` |
| `tools/rig.mjs`, `tools/glb.mjs`, `runtime/player.mjs` | עותקים מ־soccer-clips-v13 באותו קומיט, CC0; הייבוא של rig הופנה לעותק המקומי של Three.js |
| `runtime/vendor/three.module.js`, `GLTFLoader.js`, `BufferGeometryUtils.js` | עותקים מקומיים מ־soccer-motion-v8, Three.js r160, MIT. הודעת הזכויות והנוסח המלא ב־[LICENSE.three](runtime/vendor/LICENSE.three) |
| יתר קובצי החבילה | תוכן מקורי CC0, כולל נתוני התנועה, הגשר המוגבל, התצוגה, בדיקות וצילומים |

שרשרת המקור המתועדת של הדמות הבדיונית: soccer-clips-v13 ← soccer-header-v1 (`d759582c171600dd7c7df7906c2fb38ae7f8b88a`) ← soccer-motion-v10 (`57c536e1291803161e069eff97987295c6194466`) ← soccer-motion-v8 / soccer-v7. טופולוגיית MakeHuman hm08 ונכסי מערכת CC0 מתועדים ב־[ASSETS של המקור](../soccer-v7/characters/ASSETS.md) וב־[רישיון v8](../soccer-motion-v8/LICENSE.md). קוד MakeHuman אינו מועתק. הדמות אינה אדם מצולם.

השינוי בנכסי הייחוס מוגבל לחומר: הסרת מפות normal ו־ORM והקטנת אטלס הצבע הקיים ל־512 פיקסלים באמצעות sharp מקומי. הגאומטריה, UV, המשקלים והשלד נשמרים. קובצי ה־GLB העצמאיים כוללים אטלס מוטמע. Three.js הוא תלות MIT של התצוגה וכלי המתמטיקה, ואינו קליפ ברישיון חיצוני.

Playwright, Chromium ו־sharp הם כלי סביבה ואינם מועתקים לחבילה. אין כאן מפענחי דחיסה או קובצי WebAssembly. קישורי הרישוי אינם נטענים בידי התצוגה ואינם תלות רשת.
