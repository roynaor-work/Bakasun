"""Contact sheets for reviewing the original captures; no game pixels are changed in source files."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
H=Path(__file__).resolve().parent
O=H.parent/'verification'
M=json.loads((O/'measurements.json').read_text())
games=list(M['games'])
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
for index in range(0,len(games),5):
 subset=games[index:index+5]
 sheet=Image.new('RGB',(1266,len(subset)*219),(237,241,242))
 draw=ImageDraw.Draw(sheet)
 for row,g in enumerate(subset):
  for col,state in enumerate(['start','play','end']):
   item=M['games'][g]['states'].get(state)
   draw.text((col*422+8,row*219+3),g+' / '+state,fill=(15,39,55),font=font)
   if item:
    with Image.open(O/item['file']) as image:sheet.paste(image.resize((422,195),Image.Resampling.LANCZOS),(col*422,row*219+24))
 sheet.save(O/f'contact-{index//5+1}.webp',quality=90)
print('Contact sheets created')
