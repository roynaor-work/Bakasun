# חיבור מוצע בידי Claude

החבילה לא מחוברת. הבסיס הוא `54a94b1c17751b88581f8c91a0cc8697e1498e49`, גרסה `island-v2-20261107-34`. מספרי השורות להלן מתייחסים לבסיס הזה. אין צורך לשנות גוף, משקולות, עצמות, פוזות, מדיניות קלט או סימולציה.

## דגלים ופריסה

| כתובת מוצעת | התנהגות |
|---|---|
| ללא דגל, או `?renderQ=0` | המסלול הקיים |
| `?renderQ=1` | mid עם MSAA |
| `?renderQ=1&renderQLevel=low` | צל מגע, תקרת DPR של 1 |
| `?renderQ=1&renderQLevel=mid` | צל מגע, תקרת DPR של 1.15 |
| `?renderQ=1&renderQLevel=high` | צל מגע ומפת PCF של 512², תקרת DPR של 1.35 |
| `?renderQ=1&renderQAA=fxaa` | ניסוי מסנן הקצוות, מעבר מלא אחד נוסף |

`readRenderQuality(location.search)` מחזיר `enabled`, `level`, `aa`. ערך רמה בלתי מוכר חוזר ל־mid. `rendererOptions({aa})` חייב להיקרא לפני יצירת WebGLRenderer: שינוי `antialias` לאחר יצירת ההקשר אינו מפעיל MSAA. אם getContextAttributes().antialias מחזיר false, לבחור את צינור FXAA לפני יצירת rq; fallback כזה לא נמדד על טלפון.

להעתיק לחבילת הריצה, לאחר ביקורת, את `render-quality.mjs`, `profiles.mjs`, `aa.mjs`, `contrast.mjs` אל `workout/island/assets/render-quality-v1/`. הנתיבים היחסיים ל־`vendor` ול־`minigames/readable-players.mjs` נשארים תקינים בעומק זה. אין להעתיק tools או verification לריצה. הפרסום של design אינו תנאי לחיבור. לעדכן את רשימת האופליין בעבודת החיבור בלבד, בלי להוסיף שירות או בקשה חיצונית.

## כדורסל

| נקודה מדויקת בבסיס | השינוי המוצע בחיבור |
|---|---|
| `minigames/hoops-view.mjs:35`, `createHoopsView` | לקרוא את הדגל ולטעון בעצלות את הערכה רק כשהוא פעיל |
| `hoops-view.mjs:39`, יצירת renderer | להשתמש ב־`rendererOptions` עבור antialias, ולשמור canvas/preserveDrawingBuffer ושאר האפשרויות הקיימות |
| `hoops-view.mjs:120`, `ensureAvatar` | לאחר יצירת שחקן חדש לקרוא `registerPlayer` עם השורש ורשימת חומרים מפורשת; אין לבנות גוף חלופי |
| `hoops-view.mjs:152`, אחרי `mark('feel')` | ליצור את המתאם אחרי שכל האורות, הרצפה ועשרת השחקנים קיימים; אין ליצור לפני שמסתיים load |
| `hoops-view.mjs:154`, `resize` | בסוף הפונקציה לקרוא `rq.resize(w,h,dpr)`; להתאים reflection.resize לגודל הבאפר החדש |
| `hoops-view.mjs:364`, לפני reflection.update | לקרוא `rq.update()` לאחר עדכון הפוזות וקווי המתאר הקיימים |
| `hoops-view.mjs:365`, הציור הראשי | `rq ? rq.render(scene,camera) : renderer.render(scene,camera)`; מעבר ההשתקפות נשאר בנתיב הקיים |
| `hoops-view.mjs:483`, dispose | לסלק rq לפני שחרור השחקנים, החומרים וה־renderer |

בכדורסל להעביר `focusPlayers:()=>outlinePlan.map(o=>o.root)` לאחר עדכון outlinePlan המקורי. להעביר את `blobs` המקורי ב־`contactMeshes` כדי שלא יופיעו שני צללים לשחקן. עבור הכדור אפשר להעביר את `ballShadow` הישן באותה רשימה ו־`{root:ball,shadowScale:[court.ballR*3,court.ballR*3]}` ב־`shadowObjects`. מסלול הדגימה אינו משנה את כיוון הכדור או מסלולו.

ברצפה הפרוצדורלית הצומת הוא `court`; בזירות המוחלפות לרוב `court_surface`. יש למסור את המשטח בפירוש כ־`parquet`. אין להעביר אוטומטית כל חומר שמכיל את המילה court, משום שהקווים, צבע הרחבה ורצפת האולם אינם אותו חומר. את צבע הרחבה יש להעביר כ־paint, עם roughness של 0.72 ו־clearcoat של 0.05, כדי למנוע כתם השתקפות לבן מהתאורה החדשה. חומרים אפויים או unlit בזירה הדחוסה אינם נהפכים ל־PBR על ידי המתאם, והזירה הזו לא נבדקה בגל זה.

## כדורגל

| נקודה מדויקת בבסיס | השינוי המוצע בחיבור |
|---|---|
| `minigames/soccer-view.mjs:51`, `createSoccerView` | לקרוא דגל ולהחזיק rq מקומי |
| `soccer-view.mjs:62`, יצירת renderer | לבחור MSAA או FXAA בזמן יצירת ההקשר |
| `soccer-view.mjs:205`, promise בשם ready | לאחר יצירת כל characters וחימום הנכסים, ליצור rq; before/after חייבים לטעון אותו גוף ואותו LOD |
| `soccer-view.mjs:317`, `resize` | להעביר ל־rq.resize את rect.width ו־rect.height של הקנבס המלא, ואז לקרוא שוב renderer.setViewport לאזור area המקורי; camera.aspect נשאר יחס area, וב־insets צריך לאמת את מסלול FXAA בנפרד |
| `soccer-view.mjs:324`, `lowerQuality` | rq יהיה הבעלים היחיד של pixelRatio כשהדגל פעיל; אפשר להשאיר את ה־LOD והקהל תחת בקר האיכות הקיים |
| `soccer-view.mjs:572`, הציור הראשי | `rq.update()` ואז `rq.render(scene,camera)` באותו פריים, לאחר כל עדכוני הדמות; מסלול split אינו מאומת |
| `soccer-view.mjs:600`, dispose | לסלק rq לפני lighting.dispose, שחרור characters וה־renderer |

רשימת players היא `characters.map(c=>c.pivot)`. בשני המשחקים חובה להעביר גם `focusPlayers`, פונקציה המחזירה רק את שורש הנשלט ואת שורש המחזיק בכדור במצב המוצג. לעדכן רשימת focus קטנה לפני rq.update בכל render, על פי controlled ו־ball.owner, ולקרוא אותה דרך הפונקציה. אם אין צופה כזה, לכבות contours בפירוש. מסגרת לכל השחקנים אינה כלולה בפרופיל המאומת בתקציב. אפשר להשתמש ברשימת outlinePlan הקיימת כמקור שורשים לאחר שהמארח עדכן אותה, בלי לבנות מנגנון בחירת שחקן נוסף. צל הבסיס `shadows` הוא batch של שחקנים וכדור: להעביר אותו ב־`contactMeshes`, ואת `ballRoot` כ־shadowObject בגודל הנגזר מ־config.physics.ballRadius. יש 32 מקומות ב־batch החדש כברירת מחדל, מספיק ל־22 שחקנים וכדור. החבילה אינה מגדילה כדור לפי מצלמה.

בתוך lowerQuality, בשורה 327, יש לדלג על `lighting.setQuality(quality)` ועל כתיבת `renderer.setPixelRatio` כאשר rq פעיל. createSoccerLighting כותב גם ל־renderer.shadowMap.enabled, ולכן השארתו כבקר נוסף תבטל את בחירת הצל של הערכה. החימום המקורי בשורות 289–295 מתרחש לפני יצירת rq ונשאר שם. שאר הורדות ה־LOD והקהל יכולות להישאר בבקר המקורי.

הצומת `soccer-v24-turf` כולל דשא וקווים באותה רשת. להעביר רק אותו כ־grass: משמרים את האטלס הקיים, כולל הדשא והקווים הלבנים. אין לפרוס מחדש UV או לשנות את פסי הכיסוח, סימוני המגרש ומידות הערכה. ההוכחה של soccer-pitch-v1 על מידות ורישוי נשמרת כפי שהיא.

במסלול הבדיקה ללא האצטדיון הדחוס הוסתר משטח הדשא הפרוצדורלי החופף בשתי הגרסאות. זו פעולת בידוד של כלי הבדיקה בלבד. בחיבור רגיל יש להמשיך להשתמש במדיניות החלפת המשטחים הקיימת, ולא להוסיף משטח דשא נוסף.

## חוזה חומרים, מחזור חיים וביצועים

```js
const rq = createRenderQuality({
  renderer, scene, sport: 'hoops', level: flags.level, aa: flags.aa,
  players: playerRoots,
  focusPlayers: () => focusRoots,
  surfaces: explicitBindings,
  contactMeshes: previousContactBatches,
  shadowObjects: [{root: ball, shadowScale: [.4, .4]}],
});
rq.resize(cssWidth, cssHeight, devicePixelRatio);
// after the host has updated animation, positions and LOD:
rq.update();
rq.render(scene, camera);
// once per presented frame, outside the draw call:
rq.sample(rafIntervalMs, {active: paused === false && document.hidden === false && assetsReady});
```

`surfaces` היא רשימת `{mesh,kind}`. סוגים: skin, leather, cloth, parquet, paint, grass ו־athlete-v2. הסוג האחרון מיועד רק לחומר v2 הקיים בעל varying בשם `vAthleteRegion`; הוא שומר את שיידר המספרים והמדים ומבדיל roughness של עור ובד בתוך אותה רשת. אין להעביר גוף אחר בסוג הזה. מפת leather נוצרת רק אם לא קיימת normalMap ואם יש UV. מפות ו־sampler state משוכפלים, נתוני התמונה נשארים משותפים. לא כותבים לגאומטריה או למשקולות.

קו המתאר הדו־גוני משתמש ישירות ב־createPlayerOutlines הקיים. מסגרת כהה 2 פיקסלים ומסגרת בהירה 0.85 פיקסלים, ברוחב CSS קבוע. המסגרת הבהירה מוגבלת לרשתות בעלות תוויות region; תסרוקות מתויגות יכולות לשמור הילה בהירה דקה. לא נבדק כל קטלוג השיער. בכדורסל גם קליפת הראש הבהירה של גוף v2 מדורגת לאפס מעל הצוואר, בקואורדינטות המנוחה של קליפת קו המתאר בלבד. הגוף והשלד אינם משתנים. קווי המתאר הישנים מוסתרים בזמן פעילות הערכה ומוחזרים בסילוק. בשני המשחקים מסגרות ניתנות לנשלט ולמחזיק בכדור בלבד, עד שני שחקני מוקד. זה מוסיף קריאות ציור, ויש להשאיר את מדידת התקציב כתנאי חיבור. `contours:false` מסיר את התוספת; במקרה זה אין להסתמך על תוצאות הניגודיות של המסגרות.

`setEnabled(false/true)` מאפשר A/B באותה סצנה בלי לקמפל מחדש בכל החלפה. בסיום יש לקרוא dispose, שמחזיר חומרים, אורות, צללים, חשיפה וגודל באפר ומשחרר רק משאבים שבבעלות הערכה. שחקנים שמצטרפים מאוחר נרשמים דרך `registerPlayer(root,bindings)` פעם אחת. מעבר לפרופיל אחר מיועד לסילוק ובנייה מחדש או לטעינה מחדש, ולא ליצירה בכל פריים.

הבקר מקבל את מרווח ה־RAF הכולל. הוא מדלג על 30 דגימות פתיחה, מוריד scale אחרי עומס רצוף של 0.65 שניות, ממתין 1.2 שניות בין שינויים ומעלה רק לאחר שלוש שניות של מרווח ביצועים. הצעד למטה 0.05, למעלה 0.025. אין הקצאה או resize בכל פריים. supersample ברירת מחדל הוא 1 בשני המשחקים, עם תקרת DPR לפי הרמה; `supersample:1` מבטל דגימת יתר במסך DPR=1. אין כאן שינוי קצב קליפים. באולם יש אור חצי כדור ושלושה אורות כיוון; בכדורגל אור חצי הכדור משמש למילוי לצד שמש ואור אחורי, כדי לשמור על שלושה אורות בסך הכול.

ב־high מפת הצל עוקבת אחרי מרכז השחקנים בתחום 40×30 מ׳. הצללים שמעבר לו נשענים על blob, ולכן אין לצפות לצל שמש ארוך בכל 105 מטרי המגרש. mapSize ו־PCFSoft אינם מבטיחים penumbra פיזיקלית. זו חלופה בתקציב נתון, בלי PCSS, SSAO, bloom, TAA או שרשרת post-processing.

לפני חיבור יש לבדוק את שערי REPORT, את הזירה המלאה, החלפה בין רמות, מחליפים בכדורסל, שני כיווני התקפה בכדורגל, replay, אובדן וחזרת WebGL, insets ומכשיר טלפון. נתוני SwiftShader אינם אישור FPS בטלפון. יחס הניגודיות בליבת הדמות ומדד השפה נמסרים בנפרד; אין להציג את מדד השפה כאישור WCAG מלא למשחק.

לשחזור תקציב GPU יש להשתמש במסלול readPixels המסונכרן של tools/repeat-frames.mjs ובסבב low/high של tools/verify-tiers.mjs. gl.finish לבדו לא סנכרן את SwiftShader בסביבה זו. אין להעתיק קריאות פיקסלים לכל פריים של המשחק; זה כלי מדידה בלבד. מדידות השליחה הראשוניות אינן אישור תקציב GPU. שערי הרמות המסונכרנים נמצאים בדוח.
