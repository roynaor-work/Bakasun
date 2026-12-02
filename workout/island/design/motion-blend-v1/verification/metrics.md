# מדידות ובחירת מעברים

בסיס: `54a94b1c17751b88581f8c91a0cc8697e1498e49`. 40 זוגות, חמש שיטות לכל זוג, דגימת 120 הרץ. אלה מדידות של השלד הקנוני ושל נוסחאות המיזוג על זוגות קליפים, ולא A/B במשחק מחובר.

קפיצת פוזה ומהירות נמדדות בשתי נקודות החיבור. החלקה מודדת בנפרד עקב וקצה סוליה בחלונות התמיכה המקוריים. חדירה נמדדת על הסוליות בכל המעבר; הנתונים הגולמיים כוללים גם חלון של פריים לפני ואחרי, כיסוי התמיכות ושינויי מהירות בתוך המעבר.

למחזור חיי המגע כלל אחיד בכל השיטות: העברת תמיכה מהמקור נמשכת עד ההרמה המוקדמת מבין המקור והיעד. כף שאינה תומכת בתחילת היעד משתחררת, ותנועתה ב־0.06 השניות הראשונות נמדדת בנפרד. תמיכת יעד שנרכשת במהלך המעבר נמדדת מעוגן הרכישה. הנתונים שומרים גם מדד מחמיר של המשך תמיכות המקור ההיפותטיות, כדי לא להסתיר תנועה ששויכה לשחרור.

מדדי קצה בלבד אינם מעידים על תנועה חלקה לאורך כל המעבר. מפתחות המקור משתמשים ב־LINEAR וב־slerp ולכן קיימות קפיצות מהירות פנימיות גם לפני המיזוג.

ספי בחירה הנדסיים: 3 מעלות, 120 מעלות לשנייה, 2 ס״מ החלקה ו־0.5 ס״מ חדירה. תחילה נבחר מספר ההפרות המזערי, ואחר כך סכום המדדים המחולקים בסף שלהם ותוספת לשינוי פאזה. דילוג אירוע פעולה פוסל מועמד. אלה ספי דירוג ולא תוצאה תפיסתית. נוסף שער רציפות מספרי: צעד גדול מ־15 מעלות ב־120 הרץ פוסל שיטה לבחירה. אם כל שלוש השיטות נפסלות, הבחירה מסומנת none והצעה פחות טובה נשמרת רק כ־preferredCandidate.

בחירה: crossfade 15, inertial 15, support 10. 13/40 בחירות עומדות בכל ארבעת הספים.

| מעבר | שיטה | פוזה ° | מהירות °/ש | החלקה ס״מ | חדירה ס״מ | הפרות |
|---|---|---:|---:|---:|---:|---|
| hoops-run-stop | cut | 26.206 | 2023.737 | 0.270 | 1.808 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-run-stop | current | 0.000 | 603.462 | 16.704 | 4.736 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop | crossfade ← נבחר | 0.000 | 0.081 | 58.870 | 4.968 | lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop | inertial | 0.000 | 0.005 | 53.816 | 16.742 | lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop | support | 0.000 | 178.618 | 45.196 | 1.639 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop-long | cut | 29.467 | 1746.250 | 0.438 | 1.835 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-run-stop-long | current | 0.000 | 777.102 | 19.579 | 6.561 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop-long | crossfade ← נבחר | 0.000 | 0.035 | 62.120 | 2.739 | lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop-long | inertial | 0.000 | 0.006 | 31.177 | 14.544 | lockedFootSlideCm, floorPenetrationCm |
| hoops-run-stop-long | support | 0.000 | 0.010 | 83.121 | 17.640 | lockedFootSlideCm, floorPenetrationCm |
| hoops-jog-stop | cut | 34.457 | 513.553 | 0.067 | 0.515 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-jog-stop | current | 0.000 | 536.911 | 28.325 | 0.790 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-jog-stop | crossfade | 0.000 | 0.054 | 29.264 | 0.113 | lockedFootSlideCm |
| hoops-jog-stop | inertial | 0.000 | 0.004 | 29.323 | 2.388 | lockedFootSlideCm, floorPenetrationCm |
| hoops-jog-stop | support ← נבחר | 0.000 | 2.729 | 1.793 | 0.784 | floorPenetrationCm |
| hoops-stop-ready | cut | 40.083 | 423.133 | 0.000 | 0.000 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-stop-ready | current | 0.000 | 629.361 | 33.459 | 0.000 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| hoops-stop-ready | crossfade | 0.000 | 0.063 | 34.726 | 0.014 | lockedFootSlideCm |
| hoops-stop-ready | inertial ← נבחר | 0.000 | 0.000 | 34.726 | 0.000 | lockedFootSlideCm |
| hoops-stop-ready | support | 0.000 | 0.347 | 34.726 | 0.000 | lockedFootSlideCm |
| hoops-stop-shot | cut | 99.799 | 186.616 | 0.000 | 0.006 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-stop-shot | current | 0.000 | 1496.022 | 16.919 | 0.593 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-stop-shot | crossfade | 0.000 | 0.122 | 17.274 | 0.264 | lockedFootSlideCm |
| hoops-stop-shot | inertial | 0.000 | 0.001 | 17.274 | 0.694 | lockedFootSlideCm, floorPenetrationCm |
| hoops-stop-shot | support ← נבחר | 0.000 | 0.350 | 11.958 | 0.020 | lockedFootSlideCm |
| hoops-stop-fadeaway | cut | 94.032 | 240.493 | 0.001 | 0.003 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-stop-fadeaway | current | 0.000 | 1343.023 | 16.964 | 0.702 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-stop-fadeaway | crossfade | 0.000 | 0.108 | 17.274 | 0.025 | lockedFootSlideCm |
| hoops-stop-fadeaway | inertial | 0.000 | 0.000 | 17.274 | 0.666 | lockedFootSlideCm, floorPenetrationCm |
| hoops-stop-fadeaway | support ← נבחר | 0.000 | 0.350 | 11.958 | 0.018 | lockedFootSlideCm |
| hoops-ready-launch | cut | 41.417 | 228.426 | 0.092 | 0.526 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-ready-launch | current | 0.000 | 591.451 | 32.804 | 1.763 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-ready-launch | crossfade | 0.000 | 0.072 | 32.231 | 0.789 | lockedFootSlideCm, floorPenetrationCm |
| hoops-ready-launch | inertial | 0.000 | 0.000 | 33.555 | 0.000 | lockedFootSlideCm |
| hoops-ready-launch | support ← נבחר | 0.000 | 0.000 | 0.087 | 0.000 | אין |
| hoops-slide-left-stop | cut | 44.050 | 311.054 | 0.023 | 0.139 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-slide-left-stop | current | 0.000 | 629.180 | 36.214 | 2.252 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-left-stop | crossfade | 0.000 | 0.075 | 54.191 | 2.767 | lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-left-stop | inertial ← נבחר | 0.000 | 0.006 | 25.037 | 0.251 | lockedFootSlideCm |
| hoops-slide-left-stop | support | 0.000 | 0.006 | 25.037 | 0.251 | lockedFootSlideCm |
| hoops-slide-right-stop | cut | 60.864 | 436.241 | 0.009 | 0.129 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-slide-right-stop | current | 0.000 | 869.281 | 59.331 | 6.390 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-right-stop | crossfade | 0.000 | 0.095 | 69.176 | 2.721 | lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-right-stop | inertial ← נבחר | 0.000 | 0.017 | 52.111 | 1.731 | lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-right-stop | support | 0.000 | 0.017 | 52.111 | 1.731 | lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-switch | cut | 7.916 | 533.609 | 0.112 | 0.394 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-slide-switch | current | 0.000 | 66.085 | 37.541 | 0.197 | lockedFootSlideCm |
| hoops-slide-switch | crossfade ← נבחר | 0.000 | 0.038 | 50.507 | 0.233 | lockedFootSlideCm |
| hoops-slide-switch | inertial | 0.000 | 0.012 | 6.116 | 7.396 | lockedFootSlideCm, floorPenetrationCm |
| hoops-slide-switch | support | 0.000 | 23.349 | 22.090 | 0.293 | lockedFootSlideCm |
| hoops-run-cut-left | cut | 67.241 | 1073.308 | 0.520 | 0.641 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-run-cut-left | current | 0.000 | 1213.268 | 11.931 | 4.862 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-left | crossfade | 0.000 | 453.896 | 46.129 | 7.830 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-left | inertial ← נבחר | 0.000 | 0.055 | 57.664 | 11.607 | lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-left | support | 0.000 | 164.450 | 5.676 | 0.540 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-right | cut | 46.348 | 1184.943 | 0.504 | 0.751 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-run-cut-right | current | 0.000 | 1205.020 | 12.202 | 5.252 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-right | crossfade | 0.000 | 453.905 | 36.373 | 9.341 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-run-cut-right | inertial ← נבחר | 0.000 | 0.050 | 62.210 | 0.276 | lockedFootSlideCm |
| hoops-run-cut-right | support | 0.000 | 164.450 | 13.041 | 0.594 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-cut-stop | cut | 42.167 | 1297.111 | 0.069 | 0.515 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-cut-stop | current | 0.000 | 512.340 | 74.051 | 0.770 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-cut-stop | crossfade ← נבחר | 0.000 | 0.048 | 52.994 | 3.988 | lockedFootSlideCm, floorPenetrationCm |
| hoops-cut-stop | inertial | 0.000 | 0.051 | 56.682 | 6.826 | lockedFootSlideCm, floorPenetrationCm |
| hoops-cut-stop | support | 0.000 | 0.051 | 56.682 | 6.826 | lockedFootSlideCm, floorPenetrationCm |
| hoops-pivot-launch | cut | 103.263 | 439.705 | 0.094 | 0.504 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-pivot-launch | current | 0.000 | 1474.868 | 43.148 | 1.596 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-pivot-launch | crossfade | 0.000 | 54.130 | 21.702 | 2.823 | lockedFootSlideCm, floorPenetrationCm |
| hoops-pivot-launch | inertial ← נבחר | 0.000 | 0.014 | 23.182 | 1.964 | lockedFootSlideCm, floorPenetrationCm |
| hoops-pivot-launch | support | 0.000 | 0.014 | 23.182 | 1.964 | lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-pass | cut | 126.306 | 538.046 | 0.000 | 0.000 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-dribble-pass | current | 0.000 | 1804.070 | 9.510 | 0.736 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-pass | crossfade ← נבחר | 0.000 | 0.164 | 9.700 | 0.689 | lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-pass | inertial | 0.000 | 0.046 | 9.700 | 0.731 | lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-pass | support | 0.000 | 13.777 | 19.400 | 0.776 | lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-layup | cut | 155.845 | 370.359 | 0.170 | 0.035 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-dribble-layup | current | 0.000 | 2351.811 | 17.043 | 2.427 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-layup | crossfade | 0.000 | 134.515 | 3.647 | 1.267 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-dribble-layup | inertial | 0.000 | 0.008 | 3.672 | 0.145 | lockedFootSlideCm |
| hoops-dribble-layup | support ← נבחר | 0.000 | 15.013 | 0.972 | 0.148 | אין |
| hoops-layup-run | cut | 110.978 | 290.385 | 0.148 | 0.764 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-layup-run | current | 0.000 | 1546.978 | 23.182 | 0.852 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-layup-run | crossfade | 0.000 | 0.111 | 13.129 | 2.024 | lockedFootSlideCm, floorPenetrationCm |
| hoops-layup-run | inertial | 0.000 | 0.002 | 11.513 | 0.857 | lockedFootSlideCm, floorPenetrationCm |
| hoops-layup-run | support ← נבחר | 0.000 | 0.002 | 1.645 | 0.465 | אין |
| hoops-block-ready | cut | 101.511 | 130.916 | 0.000 | 0.000 | poseJumpDeg, angularVelocityJumpDegPerSec |
| hoops-block-ready | current | 0.000 | 1427.372 | 3.144 | 0.056 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| hoops-block-ready | crossfade | 0.000 | 0.117 | 3.200 | 0.033 | lockedFootSlideCm |
| hoops-block-ready | inertial ← נבחר | 0.000 | 0.000 | 3.200 | 0.012 | lockedFootSlideCm |
| hoops-block-ready | support | 0.000 | 0.327 | 6.399 | 0.087 | lockedFootSlideCm |
| hoops-pass-run | cut | 91.864 | 309.699 | 0.094 | 0.504 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-pass-run | current | 0.000 | 1127.775 | 27.363 | 1.274 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-pass-run | crossfade | 0.000 | 0.122 | 21.245 | 1.272 | lockedFootSlideCm, floorPenetrationCm |
| hoops-pass-run | inertial | 0.000 | 0.007 | 22.094 | 0.000 | lockedFootSlideCm |
| hoops-pass-run | support ← נבחר | 0.000 | 0.007 | 0.797 | 0.000 | אין |
| hoops-steal-run | cut | 97.204 | 1048.039 | 0.148 | 0.764 | poseJumpDeg, angularVelocityJumpDegPerSec, floorPenetrationCm |
| hoops-steal-run | current | 0.000 | 1864.970 | 22.871 | 6.060 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-steal-run | crossfade ← נבחר | 0.000 | 453.921 | 18.714 | 6.652 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-steal-run | inertial | 0.000 | 453.852 | 18.588 | 15.966 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| hoops-steal-run | support | 0.000 | 453.852 | 18.588 | 15.966 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-run-stop | cut | 67.228 | 408.053 | 0.000 | 0.000 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-run-stop | current | 0.000 | 560.172 | 21.015 | 0.084 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-run-stop | crossfade ← נבחר | 0.000 | 0.077 | 21.038 | 0.063 | lockedFootSlideCm |
| soccer-run-stop | inertial | 0.000 | 0.010 | 21.015 | 0.197 | lockedFootSlideCm |
| soccer-run-stop | support | 0.000 | 0.010 | 21.015 | 0.197 | lockedFootSlideCm |
| soccer-run-jog | cut | 67.439 | 415.530 | 0.000 | 0.000 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-run-jog | current | 0.000 | 561.934 | 21.025 | 0.037 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-run-jog | crossfade | 0.000 | 0.084 | 21.105 | 0.124 | lockedFootSlideCm |
| soccer-run-jog | inertial ← נבחר | 0.000 | 0.002 | 21.015 | 0.017 | lockedFootSlideCm |
| soccer-run-jog | support | 0.000 | 0.002 | 21.015 | 0.017 | lockedFootSlideCm |
| soccer-slow-fast | cut | 65.358 | 682.283 | 0.005 | 0.014 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-slow-fast | current | 0.000 | 544.695 | 18.206 | 0.014 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-slow-fast | crossfade ← נבחר | 0.000 | 0.087 | 12.817 | 0.006 | lockedFootSlideCm |
| soccer-slow-fast | inertial | 0.000 | 0.002 | 9.342 | 1.964 | lockedFootSlideCm, floorPenetrationCm |
| soccer-slow-fast | support | 0.000 | 0.002 | 9.342 | 1.964 | lockedFootSlideCm, floorPenetrationCm |
| soccer-fast-medium | cut | 4.264 | 159.056 | 0.003 | 0.010 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-fast-medium | current | 0.000 | 35.557 | 0.003 | 0.010 | אין |
| soccer-fast-medium | crossfade ← נבחר | 0.000 | 0.029 | 0.009 | 0.031 | אין |
| soccer-fast-medium | inertial | 0.000 | 0.001 | 7.329 | 0.123 | lockedFootSlideCm |
| soccer-fast-medium | support | 0.000 | 2.990 | 7.330 | 0.039 | lockedFootSlideCm |
| soccer-stop-pass | cut | 57.802 | 228.306 | 0.003 | 0.002 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-stop-pass | current | 0.000 | 481.721 | 9.079 | 0.002 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-stop-pass | crossfade ← נבחר | 0.000 | 113.779 | 9.079 | 0.003 | lockedFootSlideCm |
| soccer-stop-pass | inertial | 0.000 | 113.785 | 9.079 | 0.294 | lockedFootSlideCm |
| soccer-stop-pass | support | 0.000 | 113.785 | 9.079 | 0.294 | lockedFootSlideCm |
| soccer-run-pass | cut | 69.352 | 285.437 | 0.002 | 0.001 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-run-pass | current | 0.000 | 577.945 | 0.051 | 0.229 | angularVelocityJumpDegPerSec |
| soccer-run-pass | crossfade | 0.000 | 0.083 | 1.286 | 0.231 | אין |
| soccer-run-pass | inertial | 0.000 | 0.006 | 0.169 | 0.146 | אין |
| soccer-run-pass | support ← נבחר | 0.000 | 1.943 | 0.005 | 0.016 | אין |
| soccer-kick-run | cut | 167.269 | 784.865 | 51.126 | 0.608 | poseJumpDeg, angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-kick-run | current | 0.000 | 1393.822 | 51.126 | 1.766 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-kick-run | crossfade ← נבחר | 0.000 | 0.193 | 44.793 | 0.738 | lockedFootSlideCm, floorPenetrationCm |
| soccer-kick-run | inertial | 0.000 | 0.119 | 69.982 | 0.502 | lockedFootSlideCm, floorPenetrationCm |
| soccer-kick-run | support | 0.000 | 0.391 | 52.555 | 5.930 | lockedFootSlideCm, floorPenetrationCm |
| soccer-lob-run | cut | 88.605 | 603.944 | 63.104 | 0.606 | poseJumpDeg, angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-lob-run | current | 0.000 | 738.420 | 59.531 | 0.856 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-lob-run | crossfade | 0.000 | 0.102 | 52.736 | 0.653 | lockedFootSlideCm, floorPenetrationCm |
| soccer-lob-run | inertial ← נבחר | 0.000 | 0.047 | 62.787 | 0.353 | lockedFootSlideCm |
| soccer-lob-run | support | 0.000 | 478.920 | 35.137 | 4.768 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-volley-run | cut | 98.550 | 629.609 | 60.178 | 0.608 | poseJumpDeg, angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-volley-run | current | 0.000 | 821.243 | 60.178 | 1.715 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-volley-run | crossfade ← נבחר | 0.000 | 0.099 | 45.089 | 1.130 | lockedFootSlideCm, floorPenetrationCm |
| soccer-volley-run | inertial | 0.000 | 0.019 | 59.162 | 0.545 | lockedFootSlideCm, floorPenetrationCm |
| soccer-volley-run | support | 0.000 | 18.176 | 35.147 | 6.888 | lockedFootSlideCm, floorPenetrationCm |
| soccer-feint-left-run | cut | 69.022 | 454.437 | 0.002 | 0.010 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-feint-left-run | current | 0.000 | 575.151 | 0.073 | 0.172 | angularVelocityJumpDegPerSec |
| soccer-feint-left-run | crossfade ← נבחר | 0.000 | 0.092 | 0.066 | 0.174 | אין |
| soccer-feint-left-run | inertial | 0.000 | 0.005 | 0.077 | 0.198 | אין |
| soccer-feint-left-run | support | 0.000 | 0.230 | 0.014 | 0.025 | אין |
| soccer-feint-right-run | cut | 75.629 | 699.921 | 0.005 | 0.014 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-feint-right-run | current | 0.000 | 630.139 | 0.054 | 0.113 | angularVelocityJumpDegPerSec |
| soccer-feint-right-run | crossfade | 0.000 | 0.101 | 0.668 | 0.085 | אין |
| soccer-feint-right-run | inertial | 0.000 | 0.006 | 1.956 | 2.074 | floorPenetrationCm |
| soccer-feint-right-run | support ← נבחר | 0.000 | 0.290 | 0.021 | 0.051 | אין |
| soccer-run-turn | cut | 46.338 | 409.167 | 0.016 | 0.003 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-run-turn | current | 0.000 | 386.076 | 10.564 | 0.011 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-run-turn | crossfade | 0.000 | 0.046 | 18.686 | 0.005 | lockedFootSlideCm |
| soccer-run-turn | inertial ← נבחר | 0.000 | 0.001 | 0.708 | 0.005 | אין |
| soccer-run-turn | support | 0.000 | 2.990 | 0.708 | 0.006 | אין |
| soccer-turn-run | cut | 140.670 | 405.517 | 0.002 | 0.010 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-turn-run | current | 0.000 | 1172.283 | 45.236 | 0.045 | angularVelocityJumpDegPerSec, lockedFootSlideCm |
| soccer-turn-run | crossfade ← נבחר | 0.000 | 0.178 | 35.247 | 0.099 | lockedFootSlideCm |
| soccer-turn-run | inertial | 0.000 | 0.002 | 35.811 | 0.218 | lockedFootSlideCm |
| soccer-turn-run | support | 0.000 | 1.352 | 29.059 | 0.384 | lockedFootSlideCm |
| soccer-receive-pass | cut | 62.882 | 204.826 | 0.003 | 0.002 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-receive-pass | current | 0.000 | 524.055 | 0.069 | 0.044 | angularVelocityJumpDegPerSec |
| soccer-receive-pass | crossfade | 0.000 | 0.084 | 0.065 | 0.038 | אין |
| soccer-receive-pass | inertial | 0.000 | 0.004 | 0.074 | 0.056 | אין |
| soccer-receive-pass | support ← נבחר | 0.000 | 0.250 | 0.003 | 0.003 | אין |
| soccer-chest-volley | cut | 35.687 | 224.006 | 0.008 | 0.254 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-chest-volley | current | 0.000 | 297.390 | 0.062 | 0.099 | angularVelocityJumpDegPerSec |
| soccer-chest-volley | crossfade ← נבחר | 0.000 | 0.086 | 0.039 | 0.037 | אין |
| soccer-chest-volley | inertial | 0.000 | 0.002 | 0.205 | 0.086 | אין |
| soccer-chest-volley | support | 0.000 | 0.372 | 0.256 | 1.390 | floorPenetrationCm |
| soccer-thigh-run | cut | 38.071 | 598.051 | 63.104 | 0.606 | poseJumpDeg, angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-thigh-run | current | 0.000 | 317.640 | 58.596 | 1.289 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-thigh-run | crossfade | 0.000 | 37.603 | 50.038 | 0.666 | lockedFootSlideCm, floorPenetrationCm |
| soccer-thigh-run | inertial ← נבחר | 0.000 | 0.003 | 52.175 | 0.391 | lockedFootSlideCm |
| soccer-thigh-run | support | 0.000 | 478.920 | 36.612 | 4.823 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-slide-run | cut | 89.897 | 951.831 | 60.178 | 0.608 | poseJumpDeg, angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-slide-run | current | 0.000 | 749.083 | 60.178 | 1.692 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-slide-run | crossfade | 0.000 | 0.090 | 39.495 | 2.008 | lockedFootSlideCm, floorPenetrationCm |
| soccer-slide-run | inertial ← נבחר | 0.000 | 0.049 | 26.186 | 4.117 | lockedFootSlideCm, floorPenetrationCm |
| soccer-slide-run | support | 0.000 | 0.049 | 37.603 | 4.059 | lockedFootSlideCm, floorPenetrationCm |
| soccer-recover-run | cut | 51.592 | 344.052 | 0.002 | 0.007 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-recover-run | current | 0.000 | 429.945 | 10.663 | 0.689 | angularVelocityJumpDegPerSec, lockedFootSlideCm, floorPenetrationCm |
| soccer-recover-run | crossfade | 0.000 | 0.071 | 10.576 | 0.403 | lockedFootSlideCm |
| soccer-recover-run | inertial ← נבחר | 0.000 | 0.003 | 10.583 | 0.150 | lockedFootSlideCm |
| soccer-recover-run | support | 0.000 | 0.003 | 10.583 | 0.150 | lockedFootSlideCm |
| soccer-throw-idle | cut | 138.699 | 422.019 | 0.001 | 0.001 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-throw-idle | current | 0.000 | 1155.778 | 0.001 | 0.001 | angularVelocityJumpDegPerSec |
| soccer-throw-idle | crossfade | 0.000 | 0.159 | 0.001 | 0.001 | אין |
| soccer-throw-idle | inertial ← נבחר | 0.000 | 0.019 | 0.001 | 0.001 | אין |
| soccer-throw-idle | support | 0.000 | 0.082 | 0.001 | 0.001 | אין |
| soccer-keeper-throw-ready | cut | 56.353 | 269.283 | 0.001 | 0.001 | poseJumpDeg, angularVelocityJumpDegPerSec |
| soccer-keeper-throw-ready | current | 0.000 | 469.572 | 0.019 | 0.022 | angularVelocityJumpDegPerSec |
| soccer-keeper-throw-ready | crossfade | 0.000 | 0.065 | 0.007 | 0.009 | אין |
| soccer-keeper-throw-ready | inertial ← נבחר | 0.000 | 0.003 | 0.006 | 0.002 | אין |
| soccer-keeper-throw-ready | support | 0.000 | 24.819 | 0.008 | 0.016 | אין |

## ברירת מחדל לפי סוג מעבר

הבחירה הקבוצתית ממזערת תחילה מועמדים שנפסלו, אחר כך את סכום הפרות הספים ואת הציון הממוצע. חריגים לפי זוג נשמרים בטבלת הבחירה המפורטת.

| משחק | סוג | זוגות | שיטה | פוזה מרבית ° | מהירות מרבית °/ש | החלקה מרבית ס״מ | חדירה מרבית ס״מ | זוגות בכל הספים |
|---|---|---:|---|---:|---:|---:|---:|---:|
| hoops | run-stop | 3 | crossfade | 0.000 | 0.081 | 62.120 | 4.968 | 0/3 |
| hoops | stop-ready | 1 | inertial | 0.000 | 0.000 | 34.726 | 0.000 | 0/1 |
| hoops | stop-shot | 2 | support | 0.000 | 0.350 | 11.958 | 0.020 | 0/2 |
| hoops | ready-run | 2 | support | 0.000 | 0.014 | 23.182 | 1.964 | 1/2 |
| hoops | defense-stop | 2 | inertial | 0.000 | 0.017 | 52.111 | 1.731 | 0/2 |
| hoops | direction-change | 4 | inertial | 0.000 | 0.055 | 62.210 | 11.607 | 0/4 |
| hoops | dribble-pass | 1 | crossfade | 0.000 | 0.164 | 9.700 | 0.689 | 0/1 |
| hoops | dribble-shot | 1 | support | 0.000 | 15.013 | 0.972 | 0.148 | 1/1 |
| hoops | action-run | 3 | inertial | 0.000 | 453.852 | 22.094 | 15.966 | 0/3 |
| hoops | action-ready | 1 | inertial | 0.000 | 0.000 | 3.200 | 0.012 | 0/1 |
| soccer | run-stop | 1 | crossfade | 0.000 | 0.077 | 21.038 | 0.063 | 0/1 |
| soccer | speed-change | 3 | crossfade | 0.000 | 0.087 | 21.105 | 0.124 | 1/3 |
| soccer | stop-kick | 1 | crossfade | 0.000 | 113.779 | 9.079 | 0.003 | 0/1 |
| soccer | run-kick | 1 | support | 0.000 | 1.943 | 0.005 | 0.016 | 1/1 |
| soccer | kick-run | 3 | inertial | 0.000 | 0.119 | 69.982 | 0.545 | 0/3 |
| soccer | direction-change | 4 | inertial | 0.000 | 0.006 | 35.811 | 2.074 | 2/4 |
| soccer | receive-kick | 2 | crossfade | 0.000 | 0.086 | 0.065 | 0.038 | 2/2 |
| soccer | receive-run | 1 | inertial | 0.000 | 0.003 | 52.175 | 0.391 | 0/1 |
| soccer | recover-run | 2 | inertial | 0.000 | 0.049 | 26.186 | 4.117 | 0/2 |
| soccer | action-ready | 2 | inertial | 0.000 | 0.019 | 0.006 | 0.002 | 2/2 |

## טבלת בחירה

| מעבר | מקור ← יעד | שניות מקור / יעד | משך | שיטה | פאזה בפועל | כל הספים |
|---|---|---|---:|---|---:|---|
| hoops-run-stop | hoops-locomotion-v2/launch → hoops-locomotion-v2/stop_sprint | 0.43 / 0 | 0.28 | crossfade | 0.000 | לא |
| hoops-run-stop-long | hoops-locomotion-v2/launch → hoops-locomotion-v2/stop_sprint_long | 0.45 / 0.02 | 0.3 | crossfade | 0.020 | לא |
| hoops-jog-stop | hoops-locomotion-v2/slow_jog → hoops-locomotion-v2/stop_run | 0.08 / 0 | 0.24 | support | 0.067 | לא |
| hoops-stop-ready | hoops-locomotion-v2/stop_sprint → hoops-locomotion-v2/ready | 0.39 / 0 | 0.24 | inertial | 0.000 | לא |
| hoops-stop-shot | hoops-locomotion-v2/stop_run → hoops-motion-v14/free_throw_release | 0.22 / 0.25 | 0.28 | support | 0.250 | לא |
| hoops-stop-fadeaway | hoops-locomotion-v2/stop_run → hoops-motion-v14/fadeaway | 0.22 / 0.65 | 0.28 | support | 0.650 | לא |
| hoops-ready-launch | hoops-locomotion-v2/ready → hoops-locomotion-v2/launch | 0.18 / 0 | 0.24 | support | 0.000 | כן |
| hoops-slide-left-stop | hoops-locomotion-v2/slide_left → hoops-locomotion-v2/defense_stop_left | 0.17 / 0 | 0.24 | inertial | 0.000 | לא |
| hoops-slide-right-stop | hoops-locomotion-v2/slide_right → hoops-locomotion-v2/defense_stop_right | 0.17 / 0 | 0.24 | inertial | 0.000 | לא |
| hoops-slide-switch | hoops-locomotion-v2/slide_left → hoops-locomotion-v2/slide_right | 0.19 / 0.02 | 0.24 | crossfade | 0.020 | לא |
| hoops-run-cut-left | hoops-locomotion-v2/launch → hoops-locomotion-v2/cut_left_90 | 0.4 / 0.1 | 0.28 | inertial | 0.100 | לא |
| hoops-run-cut-right | hoops-locomotion-v2/launch → hoops-locomotion-v2/cut_right_45 | 0.4 / 0.1 | 0.28 | inertial | 0.100 | לא |
| hoops-cut-stop | hoops-locomotion-v2/cut_left_90 → hoops-locomotion-v2/stop_run | 0.38 / 0 | 0.28 | crossfade | 0.000 | לא |
| hoops-pivot-launch | hoops-locomotion-v2/pivot_right → hoops-locomotion-v2/launch | 0.4 / 0.03 | 0.26 | inertial | 0.030 | לא |
| hoops-dribble-pass | hoops-motion-v14/dribble_between → hoops-motion-v14/pass_chest | 0.62 / 0.55 | 0.28 | crossfade | 0.550 | לא |
| hoops-dribble-layup | hoops-motion-v14/dribble_behind → hoops-motion-v14/layup_right | 0.7 / 0.65 | 0.3 | support | 0.650 | כן |
| hoops-layup-run | hoops-motion-v14/layup_left → hoops-locomotion-v2/launch | 2.65 / 0.05 | 0.3 | support | 0.050 | כן |
| hoops-block-ready | hoops-motion-v14/block_jump → hoops-locomotion-v2/ready | 2.55 / 0 | 0.28 | inertial | 0.000 | לא |
| hoops-pass-run | hoops-motion-v14/pass_chest → hoops-locomotion-v2/launch | 1.55 / 0.03 | 0.26 | support | 0.013 | כן |
| hoops-steal-run | hoops-motion-v14/steal_sprint → hoops-locomotion-v2/launch | 1.8 / 0.1 | 0.3 | crossfade | 0.100 | לא |
| soccer-run-stop | soccer-animation-v2/dribble_fast → soccer-animation-v2/stop_sprint | 1.13 / 0.35 | 0.28 | crossfade | 0.350 | לא |
| soccer-run-jog | soccer-animation-v2/dribble_fast → soccer-animation-v2/decelerate_jog | 1.13 / 0.35 | 0.28 | inertial | 0.350 | לא |
| soccer-slow-fast | soccer-animation-v2/dribble_slow → soccer-animation-v2/dribble_fast | 1.03 / 0.47 | 0.26 | crossfade | 0.470 | לא |
| soccer-fast-medium | soccer-animation-v2/dribble_fast → soccer-animation-v2/dribble_medium | 1.13 / 0.63 | 0.26 | crossfade | 0.630 | כן |
| soccer-stop-pass | soccer-animation-v2/stop_sprint → soccer-animation-v2/pass_inside | 1.77 / 0.42 | 0.28 | crossfade | 0.420 | לא |
| soccer-run-pass | soccer-animation-v2/dribble_medium → soccer-animation-v2/pass_deep | 1.13 / 0.47 | 0.28 | support | 0.470 | כן |
| soccer-kick-run | soccer-clips-v13/goal_kick → soccer-clips-v13/run | 1.13 / 0.13 | 0.28 | crossfade | 0.130 | לא |
| soccer-lob-run | soccer-clips-v13/lob_pass → soccer-clips-v13/run | 0.83 / 0.17 | 0.28 | inertial | 0.170 | לא |
| soccer-volley-run | soccer-clips-v13/volley → soccer-clips-v13/run | 0.83 / 0.13 | 0.3 | crossfade | 0.130 | לא |
| soccer-feint-left-run | soccer-animation-v2/feint_left → soccer-animation-v2/dribble_medium | 1.13 / 0.47 | 0.26 | crossfade | 0.470 | כן |
| soccer-feint-right-run | soccer-animation-v2/feint_right → soccer-animation-v2/dribble_fast | 1.13 / 0.47 | 0.26 | support | 0.403 | כן |
| soccer-run-turn | soccer-animation-v2/dribble_fast → soccer-animation-v2/turn_180 | 1.13 / 0.37 | 0.3 | inertial | 0.370 | כן |
| soccer-turn-run | soccer-animation-v2/turn_180 → soccer-animation-v2/dribble_medium | 1.83 / 0.47 | 0.3 | crossfade | 0.470 | לא |
| soccer-receive-pass | soccer-animation-v2/receive_foot → soccer-animation-v2/pass_inside | 1.13 / 0.43 | 0.26 | support | 0.430 | כן |
| soccer-chest-volley | soccer-clips-v13/chest_control → soccer-clips-v13/volley | 0.77 / 0.23 | 0.3 | crossfade | 0.230 | כן |
| soccer-thigh-run | soccer-animation-v2/receive_thigh → soccer-clips-v13/run | 1.2 / 0.17 | 0.28 | inertial | 0.170 | לא |
| soccer-slide-run | soccer-clips-v13/slide_tackle → soccer-clips-v13/run | 0.83 / 0.13 | 0.3 | inertial | 0.130 | לא |
| soccer-recover-run | soccer-animation-v2/slide_tackle_rise → soccer-animation-v2/dribble_slow | 2.27 / 0.43 | 0.3 | inertial | 0.430 | לא |
| soccer-throw-idle | soccer-clips-v13/throw_in → soccer-clips-v13/idle_relaxed | 1.13 / 0.1 | 0.28 | inertial | 0.100 | כן |
| soccer-keeper-throw-ready | soccer-clips-v13/keeper_throw → soccer-clips-v13/idle_relaxed | 0.93 / 0.1 | 0.28 | inertial | 0.100 | כן |

## מגבלות

לא נבדקו משחק חי, סקין ייצור, כל קודקודי הנעל, פיזיקה וכדור, שכבות גוף עליון, קטיעת מעבר על ידי הקלט, ביצועי טלפון, עייפות, תחושת שליטה או תפיסה עם ילדים. אין מדידת שמע. חלונות ללא תמיכה חיובית מסומנים כלא מדידים ואינם נספרים כאפס החלקה.
