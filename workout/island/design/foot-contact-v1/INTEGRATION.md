# חיבור למנוע הכדורסל

נקודות החיבור מתייחסות לקומיט `c59996e92114cbe2f5d1d7dae6c311126e6bef71` ולגרסה `island-v2-20261107-30`. קוד האינטגרציה כאן מיועד לחיבור עתידי. ניסוי המדידה יכול להחיל את אותם חיבורים בזיכרון.

## הפעלה ואתחול

1. ב־`minigames/hoops-view.mjs`, בתוך `createHoopsView` ואחרי `loadPlayerAssets` בשורה 112, הציבו `assets.footContact = params.get('hoopsFootContact') === '1'`. ברירת המחדל של הדגל כבויה. השתמשו ב־`hoopsFootContact=0` למדידת הבסיס וב־`hoopsFootContact=1` למדידת המועמד, עם אותם דגלים נוספים.
2. ב־`minigames/hoops-tall.mjs`, יבאו את `createCanonicalFootContact` ואת `hoopsLoopClipSpeed` מ־`../design/foot-contact-v1/canonical-foot-contact.mjs`. בתוך `createAvatarTall`, אחרי איתור העצמות בשורה 267 ולפני דגימת המיקסר, צרו מופע אחד לכל דמות. השתמשו בשלד הקנוני של גוף הספורטאי (`characterVersion >= 11`) או של גוף `tall` בעל שרשראות ישירות. מסלול הגיבוי של גוף `v10` והרכבים הוותיקים ממשיכים במסלול האנימציה הקיים.

```js
const canonical = !body || root.userData.characterVersion >= 11;
const footContact = assets.footContact && canonical
  ? createCanonicalFootContact(root)
  : null;
```

מיד אחרי הגדרת `av` בשורה 294 הציבו `av.resetFootContact = () => footContact?.reset()`. האתחול מכייל נקודה אחת לכל סוליה לפי הקודקודים התחתונים של הנעל בתנוחת המנוחה. הממשק מקבל גם `soleOffsets` עבור גוף עם סמנים שנמדדו במערכת הצירים המקומית של `LeftFoot` ושל `RightFoot`. שרשראות הרגליים הן `LeftUpLeg → LeftLeg → LeftFoot` ו־`RightUpLeg → RightLeg → RightFoot`, עם `Hips` כהורה משותף. סקאלה אחידה לאורך השרשרת מאפשרת ל־IK לשמור על אורכי הירך והשוק, כולל הסקאלה של `BodyScale` וגובה השחקן.

## קצב דגימת הקליפ

ב־`av.pose`, שמרו את `dt` שנמסר לפני החיתוך בשורה 319 בתור `frameDt`. אחרי בחירת התוכנית ופרק ההמתנה למעבר קליפ (שורות 330–336), לפני ההתקדמות של `gaitPhase` וזמני הפעולות (שורות 345–355), חשבו קצב ללולאות תנועה עם מהירות ייחוס.

```js
if (footContact) {
  const clipSpeed = hoopsLoopClipSpeed(plan, {
    profileGaits: assets.gaits13?.[profile],
    clipData: clipData(plan.clip),
    stopClips: SCa,
    scale,
  });
  const cadenceActive = ctx.phase === 'live' && !ctx.replaying && clipSpeed != null;
  const rate = footContact.playbackRate({
    dt: frameDt,
    bodySpeed: Math.hypot(p.vx, p.vz),
    clipSpeed,
    active: cadenceActive,
    previousRate: plan.rate,
  });
  if (cadenceActive) plan = { ...plan, rate };
}
```

טבלאות `gaits13` ב־`hoops-motion-v13.mjs:78` כבר כוללות את הסקאלה של גוף הבסיס. הערך `scale` הוא יחס הגובה של השחקן המסוים לגוף הבסיס. בהחלקה מהירה משתמשים במהירות הייחוס של `slideFastPlan` ובסקאלה שלה. התאמת הקצב פועלת לפי יחס המהירויות ומסננת שינויי קצב בין פריימים. קליפים חד־פעמיים שומרים על העוגנים של זמני הפעולה, ועמידה וכדרור במקום שומרים על הקצב שנבחר במנוע.

## כתיבת התנוחה

ב־`hoops-view.mjs:261–276` מעבירים ל־`av.pose` גם `phase: s.phase` וגם `replaying: Boolean(state.replay)`. באותה לולאה, לפני `av.root.visible = true`, קראו ל־`av.resetFootContact?.()` אם הדמות הייתה מוסתרת. בתוך `createAvatarTall` עקבו אחר מיקום הגוף והאם הפריים הקודם היה בשידור חוזר. אפסו את המופע בתחילת או בסיום שידור חוזר, בדילוג בזמן ובמיקום מחדש של שחקן. סף אופקי של 0.3 מטר מתאים לדגימת האימות ב־60 הרץ. בתצוגה השתמשו בסף שתלוי גם ב־`frameDt` כדי להבחין בין דילוג לתנועה מהירה לאורך פריים איטי.

ב־`hoops-tall.mjs`, אחרי `mixer.update(0)` בשורה 357 ואחרי החלת הסיבוב, גובה הגוף והטייתו בשורות 359–364, הפעילו את המתאם על התנוחה שנדגמה. הרצפה הפיזית בתצוגה נמצאת ב־`y = 0.008` לפי `hoops-view.mjs:132`. יש להעביר את גובה המשטח הפעיל אם הזירה משתנה. הפעולה מתבצעת לפני שהמשך התצוגה קורא נקודות עצם.

```js
footContact?.update({
  dt: frameDt,
  groundY: 0.008,
  bodySpeed: Math.hypot(p.vx, p.vz),
  active: ctx.phase === 'live' && !ctx.replaying && !ownsJump && !p.air && p.y < 0.02,
});
```

המתאם קורא מיקומי מפרקים ונקודות סוליה מהתנוחה הגולמית במרחב העולם. הוא כותב סיבובים מקומיים של הירך והשוק ומחזיק את אוריינטציית כף הרגל שנמדדה בתחילת המגע. `lockFootRotation: false` משאיר לכף הרגל את האוריינטציה שהקליפ סיפק. יש להזין תנוחה טרייה מהמיקסר בכל פריים. בהרמה שזוהתה מהגובה ומהמהירות, משקל האחיזה מתאפס בהדרגה ומחזיר את הסוליה והאוריינטציה לתנועת הקליפ. כשהסימולציה מעבירה את השחקן לאוויר או לקליפ שמנהל בעצמו את הקפיצה, יש לנקות את האחיזה כדי לכבד את מסלול הקפיצה.

המתאם מגביל שינוי זווית שנוצר בזמן התיקון לפי `maxJointRadiansPerSecond`. ברירת המחדל שקולה ל־24 מעלות לפריים ב־60 הרץ, עם מרווח לשינוי מהיר יותר שהקליפ הגולמי כבר מבצע. `legs[side].limited` מסמן פריים שבו הוחלה ההגבלה. בפריים כזה `update` מחזיר את יעדי ה־IK ו־`sample()` מודד את התנוחה שהוחלה בפועל.

`hoops-engine.mjs:749` מעדכן את מהירות ומיקום השחקנים. `snapshotPlayers` בשורה 1183 ו־`snapshot` בשורה 1219 מעבירים את הנתונים לשכבת התצוגה. התיקון מיושם בשכבת התנוחה בלבד. אפסו את המתאם בדילוגים או בהחלפת שחקן לפני חישוב הקצב, כך שתנוחת הפריים הבא תתחיל עם היסטוריה נקייה.

## מדידה

`tools/hoops-v250-touch.mjs:182–221` דוגם את הקרסוליים של עשרת השחקנים ומשווה פריימים רצופים על הקרקע. `feet=1 seed=4242 feetTicks=900` מחמם את הריצה ב־120 צעדים נוספים. מצב זה מפיק `feet.json`. כלי האימות בתיקייה זו משחזר את המדד הזה, לוכד את תנועת המפרקים ואת צילומי ההשוואה בפריימים תואמים, ומשווה גם סוליות לפי מכנה קבוע שנבחר בריצת הבסיס.
