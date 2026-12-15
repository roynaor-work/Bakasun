"""Offline Chromium captures of the ten largest shipped raster payloads."""
import base64
import io
import json
import os
import mimetypes
from urllib.parse import urlsplit, unquote
import shutil
import zipfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from audit import HOME_DIR, ISLAND, collect, sha, write_json


def main():
    rows,originals,_,_=collect()
    plan={r['id']:r for r in json.loads((HOME_DIR/'verification/plan.json').read_text())}
    top=sorted((r for r in rows if r['shipped'] and r['format']!='SVG'),key=lambda r:(-r['original_bytes'],r['id']))[:10]
    images={};entries=[]
    def uri(data, source_path=None):
        key=sha(data)
        if key not in images:
            fmt=Image.open(io.BytesIO(data)).format
            mime={'PNG':'image/png','JPEG':'image/jpeg','WEBP':'image/webp'}[fmt]
            images[key]=os.path.relpath(source_path,HOME_DIR/'verification') if source_path else f'data:{mime};base64,'+base64.b64encode(data).decode()
        return key
    with zipfile.ZipFile(HOME_DIR/'candidates.zip') as z:
        for n,row in enumerate(top,1):
            original=originals[row['id']];p=plan.get(row['id'])
            candidate=z.read(p['artifact']) if p else original
            with Image.open(io.BytesIO(candidate)) as im:ow,oh=im.size
            entries.append(dict(number=n,id=row['id'],before=uri(original,None if row['owner'] else ISLAND/row['id']),after=uri(candidate),
                                width=row['width'],height=row['height'],output_width=ow,output_height=oh,
                                original_bytes=len(original),output_bytes=len(candidate),
                                recipe=p['recommendation'] if p else 'keep_original',ssim=p['ssim'] if p else 1))
    html='''<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: file: 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; font-src 'none'">
<title>עשר הטקסטורות הגדולות · לפני ואחרי</title><style>
*{box-sizing:border-box}body{margin:0;background:#101d2b;color:#edf4f8;font:17px sans-serif;padding:28px}
h1{margin:0 0 8px;font-size:28px}p{margin:8px 0 18px;color:#b8cede}article{border:1px solid #486178;background:#172a3c;border-radius:12px;margin:14px 0;padding:12px}h2{font:16px monospace;margin:0 0 10px;direction:ltr;overflow-wrap:anywhere}.metrics{margin:6px 0 10px;direction:ltr;text-align:left;color:#a9ddc9}.tiles{display:flex;direction:ltr;gap:18px;justify-content:space-between}.tile{width:270px;text-align:center}.label{height:25px;font-weight:bold}.image{height:238px;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#677787 0 25%,#aab5bf 0 50%) 50%/20px 20px;overflow:hidden}.full img{max-width:270px;max-height:238px;object-fit:contain}.crop{position:relative}.crop img{position:absolute;max-width:none;max-height:none;left:50%;top:50%;transform:translate(-50%,-50%)}
</style><h1>עשר הטקסטורות הגדולות · לפני ואחרי</h1><p>משמאל: המקור והתוצר בשלמותם. מימין: חיתוך מרכז ברזולוציית המקור. נשמרות גם דוגמאות שלא השתנו.</p><main></main><script>
const images=IMAGES;const entries=ENTRIES;const page=Number(new URL(location.href).searchParams.get('page')||0);const selected=entries.slice(page*5,page*5+5);
for(const row of selected){const article=document.createElement('article');article.innerHTML='<h2></h2><div class="metrics"></div><div class="tiles"></div>';article.querySelector('h2').textContent=row.number+'. '+row.id;article.querySelector('.metrics').textContent=row.original_bytes.toLocaleString('en')+' → '+row.output_bytes.toLocaleString('en')+' bytes | '+row.width+'×'+row.height+' → '+row.output_width+'×'+row.output_height+' | SSIM '+row.ssim.toFixed(6)+' | '+row.recipe;
for(const [label,key,crop] of [['מקור',row.before,false],['תוצר',row.after,false],['מקור · חיתוך',row.before,true],['תוצר · חיתוך',row.after,true]]){const tile=document.createElement('div');tile.className='tile';tile.innerHTML='<div class="label"></div><div class="image '+(crop?'crop':'full')+'"><img alt=""></div>';tile.querySelector('.label').textContent=label;const im=tile.querySelector('img');im.src=images[key];if(crop && key===row.after){im.style.width=row.width+'px';im.style.height=row.height+'px'}article.querySelector('.tiles').append(tile)}document.querySelector('main').append(article)}
Promise.all([...document.images].map(i=>i.decode())).then(()=>{document.body.dataset.ready='true'});
</script></html>'''.replace('IMAGES',json.dumps(images)).replace('ENTRIES',json.dumps(entries,ensure_ascii=False))
    path=HOME_DIR/'verification/gallery.html';path.write_text(html)
    blocked=[];errors=[];sheets=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu','--disable-features=PaintHolding'])
        context=browser.new_context(viewport={'width':1250,'height':1000},device_scale_factor=1)
        origin='http://127.0.0.1'
        prefix='/workout/island/'
        def route(req):
            parsed=urlsplit(req.request.url)
            if req.request.url.startswith('data:'):req.continue_();return
            if parsed.scheme=='http' and parsed.netloc=='127.0.0.1' and parsed.path.startswith(prefix):
                local=(ISLAND/unquote(parsed.path[len(prefix):])).resolve()
                if local.is_relative_to(ISLAND) and local.is_file():
                    # Interception serves bytes directly. No HTTP server, DNS,
                    # socket connection or external request is needed.
                    req.fulfill(body=local.read_bytes(),content_type=mimetypes.guess_type(local)[0] or 'application/octet-stream');return
            blocked.append(req.request.url);req.abort()
        context.route('**/*',route)
        for n in range(2):
            page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(origin+prefix+path.relative_to(ISLAND).as_posix()+f'?page={n}')
            page.wait_for_selector('body[data-ready="true"]')
            assert page.locator('article').count()==5
            assert page.evaluate('Array.from(document.images).every(i=>i.complete && i.naturalWidth>0)')
            height=page.evaluate('document.documentElement.scrollHeight')
            page.evaluate('window.scrollTo(0,0)')
            page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            page.wait_for_timeout(250)
            page.screenshot(path=str(HOME_DIR/f'verification/top10-{n+1}.png'),full_page=True,animations='disabled')
            sheets.append(dict(page=n,width=1250,height=height,scroll=page.evaluate('[scrollX,scrollY]')))
            page.close()

        version=browser.version;browser.close()
    assert not errors and not blocked,(errors,blocked)
    write_json(HOME_DIR/'verification/captures.json',dict(chromium=version,viewport=[1250,1000],
                device_scale_factor=1,pages=2,sheets=sheets,images_decoded=40,source_mode='local file bytes via Playwright route.fulfill, without server or socket connections',external_requests=blocked,page_errors=errors,entries=entries))
    print('Captured two offline comparison sheets, ten original/candidate pairs and full-size center crops')


if __name__=='__main__':main()
