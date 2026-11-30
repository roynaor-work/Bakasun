# נקודות חיבור לקושי אדפטיבי

מיפוי לקומיט `6806a715a5507a62b6e07193e89c91b2519187be`. הנתיבים בטבלה יחסיים ל־`workout/island/`.

הכוונון האדפטיבי מקבל ערך אחרי `applyKidsLevel` מתוך `engine/load-data.mjs`. העזר `adaptiveEase` ב־`kids-level.mjs` משתמש בשלושה ניצחונות וברצפה 0. מחזור החיים כאן מבוסס על מכונת המצבים החדשה ועל הבחנה בין ניצחון קל לניצחון צמוד.

## מחזור חיים

1. אתחלו מופע אחד במארח האי, אחרי טעינת התצורה. קראו ל־`adaptiveDifficultyEnabled(location.search)` מתוך `adaptive-difficulty.mjs` ואתחלו את `createAdaptiveDifficulty` מתוך `storage.mjs`. השיגו את `localStorage` בתוך `try` רק כשהדגל פעיל. הדגל `kidsLevel` נשאר עצמאי.
2. בכניסה לניסיון אמיתי, אחרי שבוחרים שלב, קושי וציוד, קראו ל־`startAttempt` עם מזהה המשחק וערך המאזן המקורי. בנו עותק עם הערך המוחזר. בכל ניסיון חוזרים לערך המקורי לפני הכפלתו. שימוש נוסף באותו משחק פוסל דיווח מאוחר מניסיון שכבר הוחלף.
3. שמרו את מדד המרווח מהמודל לפני סגירת המסך. במודולים שמסיימים דרך `ctx.finish(raw)`, העבירו תוצאה רק לאחר `ok: true`. בביטול שלחו `null` או שחררו את הניסיון. המארח בונה את הניסיון רק אחרי בחירת מצב המשחק. פתיחת מסך, תרגול, השהיה וטעינה חוזרת של התצוגה אינם ניסיונות.

| משחק | ערך יחיד בעת יצירת ניסיון | סוף ניסיון ומרווח לניצחון קל |
| --- | --- | --- |
| חזירים · `boarDefense` | `minigames/boar-island/game.js`, בתחילת `beginWave`, בקשו מהמארח `enemyHpScale` עם בסיס 1. ב־`spawn` הכפילו רק את `s.hp` לפני העתקה ל־`hp` ול־`maxHp`. | הוסיפו ל־`__boarIsland` קריאות סינכרוניות להתחלה ולסיום והציבו אותן ב־`boar-session.mjs` לצד חיבור `onPause` ו־`onExit`. `completeWave` הוא ניצחון גם בשלב חוזר, `defeat` הוא הפסד, ומרווח קל הוא `hp / stats(save).hp >= .6` בסיום. בעלות האחסון נשארת במארח. |
| חלליות · `alienDefense` | `minigames/alien-session.mjs`, לפני `createModel` ב־`runAlienSession`, העתיקו את `ctx.balance.v9` ואת `boltSecondsMult`. המודל קורא אותו ב־`alien-flight-model.mjs` בחישוב מחזור הירי. | ליד `ctx.finish(model.result)` קראו `model.snapshot().playerHits`. מרווח `-playerHits`, ניצחון קל עד שתי פגיעות. |
| טניס · `tennis` | `minigames/tennis-session.mjs`, בשורת `createTennis` ב־`startTennis`. העבירו עותק של `balance.difficulties[ctx.difficulty].reach` לפי הקושי שנבחר בפועל. | קחו `gamesFor - gamesAgainst` מ־`model.result` לפני `ctx.finish`. מרווח קל מ־2 משחקונים. |
| מרוצים · `islandRacing` | `minigames/racing-session.mjs`, לפני `createRacing`. בליגה קחו `ctx.league.stageOverride.aiCorner` או ערך המסלול כברירת מחדל והחליפו רק אותו בעותק `config.stage`. במסלול הרגיל אפשר להעביר את אותו שדה מתוך `getRacingStage(ctx.level)`. | ב־`tick` לאחר `s.result` ולפני המסך המסכם שמרו את התוצאה. אחרי אישור `ctx.finish` קראו `racing.won` המקורי. מקום 1 עם לפחות 15% מזמן המסלול שנותרו בזמן חציית קו הסיום הוא ניצחון קל. המרווח הוא `1 - model.state.player.finishTime / model.stage.timeLimit` במקום 1, ו־0 בכל מקום אחר. |
| ספינות · `navalDuel` | `minigames/naval.mjs`, בתוך פונקציית בניית המודל של `startNaval`, צרו עותק של `balance.levels[level - 1].enemyLives`. שורת בניית `enemies` ב־`createNavalModel` מכילה את נקודת הצריכה. | עטפו `finish` בהקשר של `runCanvasGame` לאחר שהמודל קיים. מרווח `model.lives / model.maxLives`, קל מ־.7. |
| כיבוי · `fireRescue` | `minigames/fire.mjs`, ב־`startFire`, אחרי ההסתעפות ל־`startFireBonus`. החליפו רק את `extinguishPerSecond` במאזן המועבר ל־`fireScenario`. | תפסו את `model.remaining` בסיום הרחוב וקראו `finish` אחרי הסיום הסופי של הרחוב והבניין ב־`fire-v24-flow.mjs`. מרווח `remaining / (settings.seconds + startGrace)`, קל מ־.25. |
| כדורסל · `streetSlam` | `minigames/hoops-session.mjs`, לפני `matchTeams`, העבירו עותק עם `league.baseLevel`. `matchTeams` ב־`hoops-franchise.mjs` משתמש בערך לסגל היריבה. | לפני `ctx.finish` קחו `scoreFor - scoreAgainst` ממשחק מלא, מרווח קל מ־6 נקודות. |
| כדורגל · `soccer` | `minigames/soccer-session.mjs`, אחרי בניית `balance` ולפני `createSoccer` למשחק שדה. החליפו רק את `difficulties[context.difficulty].keeper` בעותק. במודל המקדם נצרך בבדיקת הצלת כדור על ידי שוער היריבה. | ב־`tick` קחו `goalsFor - goalsAgainst` מהמשחק המלא שעבר ל־`ctx.finish`. מרווח קל מ־2 שערים. |
| פושע · `catchCriminal` | `minigames/catch-session6.mjs`, אחרי יצירת `balance6` ולפני `makeThrow`, שנו רק את `levels[stage - 1].radiusScale` מהערך האפקטיבי או 1. המרדף מקבל את המאזן הרגיל. | ב־`catch-session6.mjs` ליד `ctx.finish`, קחו `sum.catches / sum.throws` כשהמכנה חיובי. מרווח קל מ־.8. |
| סקי · `alpineRush` | `minigames/alpine-runner-session.mjs`, בתוך `session.start()` אחרי בדיקת המעבר מ־`menu` ל־`racing`, בנו את `engine` של הניסיון עם הנושא שכבר נבחר. הוסיפו ל־`createAlpineRunner` פרמטר `collisionHalfWidthScale = 1` שמכפיל את `collisionWidth` ב־`advance` רק בהתנגשות עם מכשולים. | ב־`complete(snap)` קחו `stars` מ־`alpineRunnerProgress(result.distance, difficulty)`, מרווח קל משני כוכבים. נדרש פרמטר חדש במנוע הסקי כדי למדוד את ההשפעה. |

השתמשו במאזן המקורי בחישובי תגמול, בדיקת תוצאה, שיא והתקדמות. המשחקים משנים רק את נתוני המודל לניסיון יחיד. אם משלבים את `KIDS_RED` לפני החיבור, קוראים את הערך אחרי הכוונון הסטטי של אותו ענף. בחזירים זה כולל את החלת מקדם הבריאות אחרי שהכיול הסטטי כבר חל ב־`levelEnemyStats`.

דגל הכתובת נקרא בזמן אתחול המארח. אם המארח מאפשר שינוי חי של הדגל, ערך המודל נשמר עד סוף הניסיון ואת הניסיון הבא פותחים במופע עם הדגל המעודכן. השמירה מתוכננת למופע מארח אחד במקור ועוקבת אחר משחקים באותו דפדפן.
