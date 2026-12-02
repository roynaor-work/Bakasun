# מקורות ורישיונות

נתוני התנועה בחבילה הם חילוץ של קליפים קיימים ברישיון CC0-1.0. לא נוצרו קליפים חדשים ולא הורדו נכסים. כל התרומות המקוריות לחבילה זו, ובהן ספריית המעברים, כלי החילוץ והאימות, התיעוד וראיות המדידה, מוקדשות לנחלת הכלל לפי [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode). במידה המותרת בדין מוותרים על זכויות היוצרים והזכויות הנלוות; כשוויתור מלא אינו אפשרי חל רישיון הגיבוי שבמסמך CC0. התוכן מסופק ללא אחריות. קישורי הרישוי הם תיעוד בלבד ואינם נדרשים להפעלת הספרייה.

| נתונים | קומיט קבוע | רישיון המקור |
|---|---|---|
| 16 קליפי תנועה בכדורסל, נתיבי שורש, תמיכות ואירועים | `0d3c3cfd43bbaf4e609e08dbcac6da5175482d6e` | [hoops-locomotion-v2/LICENSES.md](https://github.com/roynaor-work/Bakasun/blob/0d3c3cfd43bbaf4e609e08dbcac6da5175482d6e/workout/island/design/hoops-locomotion-v2/LICENSES.md), CC0-1.0 |
| 20 פעולות כדורסל ותנועת ייחוס בעולם | `8650faa60ba23ae1f3e12c9d7ed54cc60e239f3f` | [hoops-motion-v14/LICENSES.md](https://github.com/roynaor-work/Bakasun/blob/8650faa60ba23ae1f3e12c9d7ed54cc60e239f3f/workout/island/design/hoops-motion-v14/LICENSES.md), CC0-1.0 |
| 17 פעולות כדורגל, תמיכות ואירועים | `2215b2e8fa4fead5e90bb79b67b0bdfdcae09cd3` | [soccer-animation-v2/LICENSES.md](https://github.com/roynaor-work/Bakasun/blob/2215b2e8fa4fead5e90bb79b67b0bdfdcae09cd3/workout/island/design/soccer-animation-v2/LICENSES.md), CC0-1.0 |
| שמונה פעולות כדורגל, ריצה ועמידה | `54a94b1c17751b88581f8c91a0cc8697e1498e49` | [soccer-clips-v13/LICENSES.md](https://github.com/roynaor-work/Bakasun/blob/54a94b1c17751b88581f8c91a0cc8697e1498e49/workout/island/design/soccer-clips-v13/LICENSES.md), CC0-1.0 |
| `foot-contact-v1.mjs`, העתק בתים מלא של מכונת מצבי המגע הטהורה | `8176ebbc4be1604c3d676bd229a5ef7169ecfc9b` | [foot-contact-v1/LICENSES.md](https://github.com/roynaor-work/Bakasun/blob/8176ebbc4be1604c3d676bd229a5ef7169ecfc9b/workout/island/design/foot-contact-v1/LICENSES.md), CC0-1.0 |

הנתונים שומרים את המפתחות המקוריים ב־30 הרץ ללא עיגול נוסף, כולל סיבובי כל 18 העצמות והזזת האגן. ריצה ועמידה חולצו מערוצי FLOAT של ה־GLB המקוריים בלבד. אין בנתוני החילוץ רשת, עור, מרקם או חומר, ואין בהם העתק של Three.js. חלונות התמיכה, האירועים, נתיבי השורש ו־referenceTravel נשמרים כשקיימים במקור. ל־GLB של שני קליפי הייחוס אין חלונות תמיכה; רשימות התמיכה שלהם נשארות ריקות.

מוסכמות השלד נגזרות מהשלד האנליטי הקנוני CC0 של soccer-clips-v13. כלי החילוץ משווה שמות, הורים ומיקומי מנוחה בין כל ארבע הספריות ובין שני קובצי הייחוס. הוא אינו משנה שלד, משקלי עור או תנועה. נתיבי המקור, גודליהם, חתימות SHA-256 המקוריות וחתימת כל קליפ נגזר נמצאים ב־[provenance.json](provenance.json).

המודול הטהור `foot-contact-v1/foot-contact.mjs` מועתק אל [foot-contact-v1.mjs](foot-contact-v1.mjs) באותם בתים בדיוק, ללא שינוי בספי הכניסה והיציאה, זמני הנחיתה והשחרור, התאמת קצב הניגון או פותר שתי החוליות. `tools/extract-sources.py` משחזר גם העתק זה מקומיט המקור המקומי; חתימתו וחתימת מסמך רישיון המקור נמצאות ב־provenance.json. אין למודול ייבוא חיצוני. המתאם הקנוני המבוסס על Three.js אינו מועתק, והעתקה זו אינה חיבור לקוד משחק.

המתאם של [foot-contact-v1](https://github.com/roynaor-work/Bakasun/tree/8176ebbc4be1604c3d676bd229a5ef7169ecfc9b/workout/island/design/foot-contact-v1) ופותר המגע של [athlete-body-v5](https://github.com/roynaor-work/Bakasun/tree/aca7ef59d3938a78a36e3f70d4b92c9db6b566a2/workout/island/design/athlete-body-v5) נקראו כייחוס בלבד. קוד שני המתאמים אינו מועתק. סקירתם אינה מעניקה רישיון חדש לקוד אחר במאגר.

תצוגת הביקורת משתמשת ב־`soccer-clips-v13/runtime/clips/goal_kick.glb` מהבסיס הקבוע, כנכס קיים ללא העתקה או שינוי. הסקין הבדיוני הוא CC0 לפי רישיון soccer-clips-v13 ושרשרת soccer-header-v1 / MakeHuman המתועדת בו. גיליונות הצילום נגזרים מסקין זה לאחר החלת הפוזות הקנוניות של המעברים. Three.js ו־GLTFLoader הם תלויות מקומיות קיימות ב־`soccer-motion-v8/runtime/vendor`, ברישיון [MIT הקיים](../soccer-motion-v8/runtime/vendor/LICENSE.three), Copyright Three.js authors; הם אינם מועתקים לחבילה זו.

Python, Node.js, Chromium וכלי הצילום המקומיים הם כלי סביבה ולא נכסים מצורפים. אין כאן לכידת תנועה מסחרית, אדם מזוהה, סימן מסחרי, גופן חיצוני או נכס רשת. ספריית המעברים אינה אוספת מידע ואינה משתמשת בקלט שמע.
