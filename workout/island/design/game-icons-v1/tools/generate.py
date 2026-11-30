#!/usr/bin/env python3
"""Original geometric artwork. Python standard library only; no network."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INK = 'var(--gi-ink,#14243b)'
ACCENT = 'var(--gi-accent,#006bba)'
FILL = 'var(--gi-fill,#d8efff)'

def p(d, accent=False, fill=False):
    return f'<path d="{d}"' + (f' stroke="{ACCENT}"' if accent else '') + (f' fill="{FILL}"' if fill else '') + '/>'

def c(x,y,r,fill=False):
    return f'<circle cx="{x}" cy="{y}" r="{r}"' + (f' fill="{FILL}"' if fill else '') + '/>'

def rect(x,y,w,h,r=1,fill=False):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"' + (f' fill="{FILL}"' if fill else '') + '/>'

def arrow(d): return p(d,True)
def ball(x=18,y=17,r=3): return c(x,y,r,True)
def head(x=11,y=5): return c(x,y,2,True)
def person(x=7): return c(x,6,2,True)+p(f'M{x-3} 16v-3q3-4 6 0v3')
def star(): return p('m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',fill=True)

ICONS=[]
def add(group,id,label,use,art):
    ICONS.append(dict(id=id,group=group,aria_label=label,recommended_use=use,art=art))

# Sports: posture and a ball communicate the action, arrows communicate direction.
G='sports'
add(G,'pass','מסירה','העברת כדור לחבר לקבוצה',ball(5,16,3)+arrow('M11 12h9m-4-4 4 4-4 4')+p('M4 8h3'))
add(G,'kick','בעיטה','בעיטה לשער',p('M8 3v8l-4 8h5l3-6 4 2')+ball(19,18,2.5)+arrow('m16 6 4-2m-2 0h2v2'))
add(G,'sprint','ריצה מהירה','הפעלת ריצה מהירה',head(14,4)+p('m9 9 4-2 3 4h4M12 8l-2 6 5 3-1 4M10 14l-4 6H3')+arrow('M3 8h3M2 12h3'))
add(G,'tackle','תיקול','ניסיון חטיפת כדור ברגל',head(7,5)+p('m5 10 5 2 4 6h-4l-4-3-3 4M6 10l-3 3')+ball(19,18,2.5)+arrow('m15 9 5 3m-1-4 1 4-4 1'))
add(G,'switch-player','החלפת שחקן','בחירת חבר אחר בקבוצה',person(6)+person(18)+arrow('M4 20h15m-3-3 3 3-3 2M18 3H5m3-1L5 3l3 2'))
add(G,'throw','זריקה','שחרור כדור מהיד',p('M3 18h6l4-5 3 1 3-3q1-2-1-2l-5 1-4 3H3')+ball(17,4,2)+arrow('m5 7 5-3m-3-1 3 1-1 3'))
add(G,'jump','קפיצה','ניתור מעל מכשול',head(8,7)+p('m4 10 4 2 3-2 2 3M8 12l-1 5 4 3M7 17l-4 2')+arrow('M18 14V4m-3 3 3-3 3 3')+p('M3 22h18'))
add(G,'block','חסימה','חסימת כדור בידיים',head(10,10)+p('M4 3v8l6 3 6-3V3M10 14v7M6 21l4-4 4 4')+ball(20,6,2))
add(G,'dribble','כדרור','כדרור בכדורסל',head(8,4)+p('m4 10 5-2 4 4h4M9 8l-2 7-3 6M7 15l6 2v4')+ball(18,17,3)+arrow('M21 10v2M18 22h3'))
add(G,'shoot-hoop','קליעה לסל','זריקה לכיוון הסל',ball(6,17,3)+arrow('M5 10Q7 1 16 7m-1-4 1 4-4 1')+p('M19 3v7h-7m1 0 2 5h3l1-5'))
add(G,'header','נגיחה','נגיחה בכדורגל',head(9,12)+p('M4 21v-3q4-5 8 0v3')+ball(16,5,3)+arrow('m15 12 5 3m-1-4 1 4-4 1'))
add(G,'goal','שער','סימון שער שהובקע',p('M3 20V5h18v15M7 5v10h14M3 20l4-5')+ball(15,11,3))
add(G,'goalkeeper','שוער','בחירת תפקיד השוער',head(12,10)+p('M3 7l3 6 6 2 6-2 3-6M12 15v3m-5 4 5-4 5 4')+rect(2,3,3,4)+rect(19,3,3,4))
add(G,'slide','החלקה','החלקה מתחת למכשול',head(9,9)+p('m5 12 6 1 5 4h5M11 13l-5 6H3')+arrow('M3 5h14m-3-3 3 3-3 3'))
add(G,'aim','כוונון','בחירת כיוון לפני פעולה',c(12,12,6)+c(12,12,2,True)+arrow('M12 2v3M12 19v3M2 12h3M19 12h3'))
add(G,'whistle','שריקה','סימון התחלה או עבירה',p('M10 9h10v5h-4a6 6 0 1 1-6-5Z',fill=True)+c(8,15,2)+arrow('M16 4V2M20 6l2-2'))

# Racing: pedals, tyre tracks and machinery rather than letters or numerals.
G='racing'
add(G,'accelerate','האצה','הגברת מהירות הרכב',p('m6 20 3-15h8l-3 15Z',fill=True)+arrow('M18 19V9m-3 3 3-3 3 3'))
add(G,'brake','בלימה','האטת הרכב',rect(7,7,10,11,2,True)+p('M10 11h4m-4 3h4M4 7q-3 6 0 11M20 7q3 6 0 11'))
add(G,'drift','דריפט','החלקת הרכב בסיבוב',p('m10 4 8 3-2 8-8-3Z',fill=True)+p('m10 7 6 2M5 13q-5 3 2 6M11 17q-5 3 1 5'))
add(G,'boost','בוסט','תוספת מהירות קצרה',p('M13 2 4 13h7l-1 9 10-12h-7Z',True,True))
add(G,'gear-shift','החלפת הילוך','שינוי הילוך ברכב',p('M5 20h14M12 20v-8l5-4')+c(18,6,3,True)+arrow('M5 13V4m-3 3 3-3 3 3'))
add(G,'tires','צמיגים','שדרוג אחיזת הכביש',p('M8 3h8q4 0 4 9t-4 9H8q-4 0-4-9t4-9Z',fill=True)+p('M11 3q-4 9 0 18M16 5l-2 3 3 3-3 3 2 4'))
add(G,'cargo','מטען','איסוף או נשיאת ארגז',p('m3 7 9-4 9 4v12l-9 3-9-3Zm0 0 9 4 9-4M12 11v11M8 5l9 4v5',fill=True))
add(G,'fuel','דלק','מילוי דלק לרכב',rect(4,3,11,18,2,True)+rect(7,6,5,5)+p('M15 10h3v7q0 3 3 1V8l-3-3M3 21h13'))
add(G,'steer','היגוי','שליטה בכיוון הנסיעה',c(12,12,9)+c(12,12,3,True)+p('M4 9l5 2m6 0 5-2M12 15v6'))
add(G,'reverse','נסיעה לאחור','הפעלת נסיעה לאחור',p('M5 20v-9a7 7 0 0 1 14 0v5',fill=False)+arrow('m15 12 4 4 3-4M3 20h4'))
add(G,'repair','תיקון','תיקון נזק לרכב',p('M14 3a6 6 0 0 0-7 7L3 17q-1 3 2 4l8-8a6 6 0 0 0 8-7l-4 4-3-3Z',fill=True))
add(G,'race-flag','סיום מרוץ','קו הסיום של מרוץ',p('M4 22V3h15v12H4',fill=True)+p('M4 7h15M4 11h15M9 3v12m5-12v12'))
add(G,'battery-charge','טעינה','טעינת סוללת הרכב',rect(3,6,17,13,2)+p('M20 10h2v5')+p('m12 8-5 6h5l-1 3 6-7h-5Z',True,True))

# Space and ships: toy-like projectile silhouettes, no realistic weapon details.
G='space-ships'
add(G,'fire-shot','ירי','שיגור קליע בודד',p('M3 16h6v5H3Zm6 1 6-3',fill=True)+p('m16 9 4-4 1 5-4 3Z',True,True))
add(G,'laser','לייזר','ירי קרן רציפה',p('m3 18 3 3 5-5-3-3Z',fill=True)+arrow('M10 14 20 4M15 3l1 3M20 9l2 1'))
add(G,'shield','מגן','הפעלת הגנה זמנית',p('m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z',fill=True)+p('m8 12 3 3 5-6',True))
add(G,'missile','טיל','שיגור טיל מונחה',p('M9 15Q7 5 20 3q2 13-10 13l-4 4v-5H3l5-5',fill=True)+c(16,7,1.5)+arrow('M3 21l3-3'))
add(G,'switch-weapon','החלפת נשק','מעבר לסוג ירי אחר',p('M4 9V6h6M20 15v3h-6')+arrow('m7 3 3 3-3 3m10 6-3 3 3 3')+p('m4 14 4 4m-5 0 4-4M17 4l3 3'))
add(G,'lives','חיים','מספר ניסיונות שנותרו',p('M8 17 3 12Q0 8 4 6q3-1 4 2 2-3 5-2 4 2 1 6Z',fill=True)+p('M11 18l3 3 7-8q3-5-2-6'))
add(G,'bomb','פצצה','הפעלת פיצוץ באזור',c(10,14,7,True)+p('m13 8 3-4h3')+arrow('M20 2v3M19 7h3'))
add(G,'rocket','שיגור חללית','המראה או שיגור חללית',p('M8 16Q4 9 12 2q8 7 4 14ZM7 11l-4 6h5m9-6 4 6h-5',fill=True)+c(12,9,2)+arrow('M10 19v3m4-3v3'))
add(G,'spaceship','חללית','בחירת חללית',p('M12 2 9 11l-6 5v4l9-3 9 3v-4l-6-5Z',fill=True)+p('M10 20v2m4-2v2'))
add(G,'ship','ספינה','בחירת ספינה',p('M3 14h18l-4 6H7ZM8 14V8h8v6M12 8V3h5',fill=True)+arrow('M3 22q3-2 6 0 3-2 6 0 3-2 6 0'))
add(G,'anchor','עוגן','עצירת הספינה במים',c(12,5,2)+p('M12 7v14M7 10h10M3 14q0 7 9 7t9-7m-18 0 3 2m15-2-3 2'))
add(G,'radar','רדאר','איתור עצמים מסביב',c(12,12,9)+p('M12 12V3M12 12l7-6',True)+c(7,14,1.5,True)+p('M16 15h.1'))
add(G,'torpedo','טורפדו','שיגור מתחת למים',p('M3 8h12q5 0 6 4-1 4-6 4H3l3-4Zm4 0v8',fill=True)+arrow('M3 20q3-2 6 0 3-2 6 0 3-2 6 0'))
add(G,'reload','טעינה מחדש','מילוי התחמושת',p('M8 9V6a4 4 0 0 1 8 0v3ZM8 9h8v11H8Z',fill=True)+arrow('M4 9v8m-2-3 2 3 2-3M20 17V9m-2 3 2-3 2 3'))

# Rescue and pursuit.
G='rescue-pursuit'
add(G,'hydrant','ברז כיבוי','חיבור צינור למקור מים',p('M8 8V6a4 4 0 0 1 8 0v2M7 8h10v13H7ZM7 12H3v5h4m10-5h4v5h-4M5 22h14',fill=True)+c(12,13,1.5))
add(G,'fire','אש','סימון שריפה לכיבוי',p('M12 2q1 6 5 8l2-3q5 10-3 14Q3 25 3 14q0-4 4-7 0 5 2 5 4-4 3-10Z',fill=True)+p('M11 15q-5 7 2 7 6-1 1-7',True))
add(G,'radio','מכשיר קשר','קבלת קריאה או קשר עם הצוות',rect(5,7,14,15,3,True)+p('M8 7V2M9 11h6M9 15h6M10 19h4'))
add(G,'track','מעקב','עקבות למעקב אחרי פושע',p('m7 3 2 4-1 4-4 1-1-4 1-4Zm9 7 3 1 2 4-1 4-4 1-2-4Z',fill=True)+p('m6 15 2 4-3 1-1-4m13 5 3-1'))
add(G,'turn-left','פנייה שמאלה','פנייה פיזית שמאלה בדרך',arrow('M18 21v-9q0-5-5-5H3m5-5L3 7l5 5'))
add(G,'turn-right','פנייה ימינה','פנייה פיזית ימינה בדרך',arrow('M6 21v-9q0-5 5-5h10m-5-5 5 5-5 5'))
add(G,'hose','צינור מים','הפעלת צינור לכיבוי אש',p('M4 21v-3q0-5 5-5h2m-1-3 3 6 6-3-3-6Z',fill=True)+arrow('M18 5l3-2M20 8h2M19 11l2 1'))
add(G,'extinguisher','מטף','כיבוי אש קטנה',rect(6,8,10,14,3,True)+p('M10 8V4h7M8 4h5M16 8q5 0 5 6v5h-3v-5M9 13h4'))
add(G,'water-drop','מים','כמות מים זמינה',p('M12 2q-8 9-8 13a8 8 0 0 0 16 0q0-4-8-13Z',fill=True)+p('M8 15q0 4 4 4',True))
add(G,'rescue','חילוץ','הגעה לאדם שצריך עזרה',person(12)+p('M3 16h4l5 5 5-5h4M3 12v4m18-4v4',True))
add(G,'pursuit','מרדף','מעקב מהיר אחרי היעד',p('M4 15v-5l3-4h10l3 4v5ZM7 10h10M5 15v3m14-3v3',fill=True)+arrow('M3 21h8m4 0h6')+p('M10 3h4'))
add(G,'handcuffs','אזיקים','לכידת הפושע',c(6,13,4,True)+c(18,13,4,True)+p('M10 12h4M3 9V6h5m13 3V6h-5'))
add(G,'siren','צופר אזהרה','קריאת חירום או התראה',p('M6 17V11a6 6 0 0 1 12 0v6ZM4 17h16v4H4Z',fill=True)+arrow('M12 2V1M3 5l2 2m16-2-2 2'))

# General controls. Help is a life ring; warning uses geometric marks, no glyphs.
G='general'
add(G,'pause','השהיה','עצירת המשחק לזמן קצר',rect(5,4,5,16,1.5,True)+rect(14,4,5,16,1.5,True))
add(G,'resume','המשך','המשך המשחק לאחר השהיה',p('m7 3 14 9-14 9Z',fill=True))
add(G,'sound','צליל','הפעלת צלילי המשחק',p('M3 9h4l5-5v16l-5-5H3Z',fill=True)+arrow('M16 8q4 4 0 8m3-11q6 7 0 14'))
add(G,'mute','השתקה','כיבוי צלילי המשחק',p('M3 9h4l5-5v16l-5-5H3Z',fill=True)+arrow('m16 9 6 6m0-6-6 6'))
add(G,'help','עזרה','פתיחת הדגמה חזותית',c(12,12,9,True)+c(12,12,4)+p('m6 5 3 4m6 6 3 4M5 18l4-3m6-6 4-3'))
add(G,'home','בית','חזרה למסך הבית',p('m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7',fill=True))
add(G,'star','כוכב','הישג או דירוג שלב',star())
add(G,'coin','מטבע','תגמול כספי במשחק',c(12,12,9,True)+c(12,12,5)+p('M12 9v6',True))
add(G,'heart','לב','בריאות שנותרה',p('M12 21 4 13Q-1 7 5 4q4-2 7 3 3-5 7-3 6 3 1 9Z',fill=True))
add(G,'clock','שעון','הצגת זמן שנותר',c(12,12,9)+p('M12 6v6l4 3',True))
add(G,'lock','נעול','תוכן שאינו זמין עדיין',rect(4,10,16,12,3,True)+p('M8 10V6a4 4 0 0 1 8 0v4M12 15v3'))
add(G,'download','הורדה','שמירת תוכן לשימוש ללא חיבור',arrow('M12 3v12m-5-5 5 5 5-5')+p('M4 16v5h16v-5'))
add(G,'update','עדכון','רענון לגרסה חדשה',p('M4 10a8 8 0 0 1 14-4l2 2M20 14a8 8 0 0 1-14 4l-2-2')+arrow('M20 3v5h-5M4 21v-5h5'))
add(G,'warning','אזהרה','מצב שדורש תשומת לב',p('m12 3 10 18H2Z',fill=True)+p('M12 9v5M12 18h.01',True))
add(G,'check','אישור','אישור בחירה או הצלחה',p('m4 12 5 6L21 5',True))
add(G,'close','סגירה','סגירת חלון או ביטול בחירה',p('m5 5 14 14M19 5 5 19',True))
add(G,'restart','התחלה מחדש','התחלת הניסיון מחדש',p('M4 10a8 8 0 1 1 0 6')+arrow('M4 3v7h7'))
add(G,'settings','הגדרות','פתיחת הגדרות המשחק',p('M9 3h6v3l3 2 3 1v6l-3 1-3 2v3H9v-3l-3-2-3-1V9l3-1 3-2Z',fill=True)+c(12,12,3))
add(G,'trophy','גביע','הצגת ניצחון או שיא',p('M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3v4q0 4 5 4m9-8h4v4q0 4-5 4M12 15v6M7 21h10',fill=True))
add(G,'map','מפה','בחירת מסלול או שלב במפה',p('m3 5 6-2 6 3 6-2v16l-6 2-6-3-6 2ZM9 3v16m6-13v16',fill=True))
add(G,'back','חזרה','חזרה למסך הקודם',arrow('M21 12H3m8-8-8 8 8 8'))
add(G,'next','הבא','מעבר לשלב הבא',arrow('M3 12h18m-8-8 8 8-8 8'))
add(G,'tap','נגיעה','סימון המקום ללחיצה',p('M8 12V5a2 2 0 0 1 4 0v7l3-2 5 2-2 9H9l-5-6q-1-3 2-2l2 2',fill=True)+arrow('M3 5H1m5-3L5 1m11 4h3'))
add(G,'swipe','החלקת אצבע','מחוות החלקה על המסך',p('M9 14v-4a2 2 0 0 1 4 0v4l5 1-2 6H9l-4-5q0-2 2-1l2 1',fill=True)+arrow('M3 4h18M6 1 3 4l3 3m12-6 3 3-3 3'))

def svg(art):
    # The frame is present only in emphasized state. Shape and frame distinguish
    # state without depending on color perception. No text or font elements.
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none">\n'
        f'<rect x="1" y="1" width="22" height="22" rx="6" fill="var(--gi-tile,#e6f4ff)" stroke="{ACCENT}" stroke-width="2" opacity="var(--gi-emphasis,0)"/>\n'
        f'<g stroke="{INK}" stroke-width="var(--gi-stroke,2)" stroke-linecap="round" stroke-linejoin="round">{art}</g>\n</svg>\n')

def main():
    assert len(ICONS)==80, len(ICONS)
    for icon in ICONS:
        (ROOT/'icons'/f'{icon["id"]}.svg').write_text(svg(icon['art']),encoding='utf-8')
    (ROOT/'icons.json').write_text(json.dumps([{k:v for k,v in i.items() if k!='art'} for i in ICONS],ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Generated {len(ICONS)} original SVG icons and Hebrew screen-reader mapping')

if __name__=='__main__': main()
