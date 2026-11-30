# גוף אתלט v5

חמישה גופים בדיוניים על השלד הקנוני בן 18 העצמות. חבילת עיצוב עצמאית לכדורגל, שוער, רכז, כנף וסנטר. מקורה ב־v4 והיא מציעה כף יד רציפה, שתי רמות פירוט, שלושה מורפים ושמונה תסרוקות.

כל דגם נמצא תחת `runtime/`. בטעינה דרך `loadAthleteV5` ו־`createAthleteV5Instance` מוצגת רמת פירוט אחת בכל פעם. לצפייה ישירה בקובץ GLB יש לבחור בין `AthleteFull` ל־`AthleteLOD`. השלד ומטריצות הקשירה הקנוניות נשמרים.

בניית הגופים קוראת את מחולל v4 מקומיט מוצמד. היא דורשת Python ו־NumPy מותקנים מראש, ואת הקומיט המקומי המתועד ב־[LICENSES.md](LICENSES.md).

```sh
python3 workout/island/design/athlete-body-v5/tools/build.py
```

נתוני הבנייה וגיבובי הקבצים ב־[body-manifest.json](body-manifest.json). תוצאות המדידה ב־[REPORT.md](REPORT.md).
