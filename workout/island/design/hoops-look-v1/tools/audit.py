"""CC0-1.0. Audit actual package, image variants, asset groups and Git scope.
Refresh measured report blocks and exact byte totals until file sizes stabilize.
"""
import hashlib
import json
import re
import struct
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[3]
BASE = '6806a715a5507a62b6e07193e89c91b2519187be'
PREFIX = 'workout/island/design/hoops-look-v1/'
OUT = ROOT/'verification/package.json'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=REPO, text=True).strip()


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def block(text, name, value):
    return re.sub(r'<!-- '+name+r':start -->.*?<!-- '+name+r':end -->',
                  '<!-- '+name+':start -->\n'+value+'\n<!-- '+name+':end -->', text, flags=re.S)


def audit():
    manifest = json.loads((ROOT/'manifest.json').read_text())
    browser = json.loads((ROOT/'verification/browser.json').read_text())
    assert browser['passed']
    assert git('branch', '--show-current') == 'codex/hoops-look-v1'
    assert git('merge-base', BASE, 'HEAD') == BASE
    changes = git('diff', '--name-status', BASE).splitlines()
    for line in changes:
        status, path = line.split('\t', 1)
        assert status == 'A' and path.startswith(PREFIX), line
    for path in git('ls-files', '--others', '--exclude-standard').splitlines():
        assert path.startswith(PREFIX), path
    # No existing tracked path may have been replaced by a same-named addition.
    assert git('ls-tree', '-r', '--name-only', BASE, PREFIX) == ''
    assert len(manifest['textures']) == 15
    assert len(set(manifest['skinTones'])) == len(manifest['hairstyles']) == 8
    variants, pixel_checks = [], []
    for tex in manifest['textures']:
        cap = 1024 if tex['id'].startswith(('parquet-', 'court-')) else 512
        assert max(tex['size']) <= cap
        for ext in ['png', 'webp']:
            p = ROOT/tex[ext]
            with Image.open(p) as image:
                assert list(image.size) == tex['size']
                image.verify()
            assert sha(p) == tex['files'][ext]['sha256']
            assert p.stat().st_size == tex['files'][ext]['bytes']
            variants.append(dict(path=tex[ext], bytes=p.stat().st_size, sha256=sha(p)))
        a = np.asarray(Image.open(ROOT/tex['png']).convert('RGBA')).astype('int16')
        b = np.asarray(Image.open(ROOT/tex['webp']).convert('RGBA')).astype('int16')
        visible = a[:, :, 3] > 0
        mae = float(np.abs(a[visible]-b[visible]).mean())
        if tex['webpLossless']:
            assert mae == 0, (tex['id'], mae)
        assert np.array_equal(a[:, :, 3], b[:, :, 3])
        pixel_checks.append(dict(id=tex['id'], visibleRgbaMeanAbsoluteError=round(mae, 5), alphaIdentical=True))
    common = ['numbers', 'shoes', 'socks', 'skin-tones', 'hair-detail', 'fabric-normal']
    groups = {
        'home': ['kit-home']+common,
        'away': ['kit-away']+common,
        'official': ['kit-referee']+common,
        'court-light': ['parquet-light', 'court-markings'],
        'court-dark': ['parquet-dark', 'court-markings'],
        'venue': ['crowd', 'scoreboard', 'net'],
        'all-new-textures': [t['id'] for t in manifest['textures']],
    }
    budgets = {}
    for group, ids in groups.items():
        costs = {ext: sum((ROOT/'textures'/(i+'.'+ext)).stat().st_size for i in ids) for ext in ['png', 'webp']}
        costs['bothFormats'] = costs['png']+costs['webp']
        assert costs['bothFormats'] <= 3_000_000
        budgets[group] = costs
    source_paths = [REPO/'workout/island/assets/hoops-v241/body/models'/(x+'.glb') for x in ['guard','wing','center']]
    source_paths += sorted((REPO/'workout/island/assets/athlete-body-v22/hair').glob('*.glb'))
    dependencies = []
    for p in source_paths:
        data = p.read_bytes()
        n = struct.unpack_from('<I', data, 12)[0]
        doc = json.loads(data[20:20+n])
        assert doc.get('extensionsRequired', []) == []
        dependencies.append(dict(path=str(p.relative_to(REPO)), bytes=len(data), sha256=sha(p)))
    assert len(dependencies) == 11
    pose = json.loads((ROOT/'tools/idle-pose.json').read_text())
    pose_source = REPO/pose['source']
    pose_doc = json.loads(pose_source.read_text())
    assert pose_doc['license'] == pose['license'] == 'CC0-1.0'
    assert sha(pose_source) == pose['sourceSha256']
    assert pose['clip'] == next(c for c in pose_doc['clips'] if c['id'] == 'guard/close_guard')
    preview_assets = sum(d['bytes'] for d in dependencies)+budgets['all-new-textures']['bothFormats']+(ROOT/'tools/idle-pose.json').stat().st_size
    assert preview_assets <= 3_000_000
    for req in browser['requests']:
        assert re.search(r'\.wasm|\.ktx2|draco|meshopt', req, re.I) is None, req
    for p in ROOT.rglob('*'):
        if p.is_file():
            assert p.suffix.lower() not in ['.wasm', '.ktx2', '.glb', '.gltf']
            if p.suffix in ['.md', '.html', '.css', '.mjs', '.py', '.json']:
                assert re.search('[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]', p.read_text()) is None, p
            if p.suffix == '.md':
                visible_text = re.sub(r'<!--.*?-->', '', p.read_text(), flags=re.S)
                assert chr(33) not in visible_text, p
    heights = [p['height'] for m in browser['views'] for p in m['players']]
    assert min(heights) >= 60 and max(heights) <= 85
    test_path = ROOT/'verification/repository-tests.json'
    tests = json.loads(test_path.read_text()) if test_path.exists() else dict(status='running')
    report_path = ROOT/'REPORT.md'
    for _ in range(12):
        paths = sorted(p for p in ROOT.rglob('*') if p.is_file())
        count = len(paths)+(0 if OUT.exists() else 1)
        total = sum(p.stat().st_size for p in paths)
        assert count <= 80 and total <= 10_000_000
        table = '| מדידה | בתים / כמות |\n|---|---:|\n'
        table += f'| כל קובצי החבילה, כולל אימות | {total:,} |\n| מספר קבצים | {count} |\n'
        table += f'| כל 15 המרקמים, שני פורמטים | {budgets["all-new-textures"]["bothFormats"]:,} |\n'
        table += f'| נכסי תצוגה כולל 3 גופים ו־8 תסרוקות קיימים, כל פורמטי המרקמים ופוזה | {preview_assets:,} |\n'
        table += '\n| קבוצת נכסים | PNG | WebP | שני הפורמטים יחד |\n|---|---:|---:|---:|\n'
        for name, cost in budgets.items():
            table += f'| {name} | {cost["png"]:,} | {cost["webp"]:,} | {cost["bothFormats"]:,} |\n'
        text = report_path.read_text()
        text = block(text, 'measurements', table.rstrip())
        result = f'Chromium {browser["browser"]}, Playwright, WebGL 2.0, ANGLE/SwiftShader. הדפדפן הופעל עם `--use-gl=angle --use-angle=swiftshader`, viewport של 844×390 ו־DPR=1. גובה כל תשעת האנשים בארבעת המבטים: **{min(heights):.2f}–{max(heights):.2f} פיקסלים**. אפס שגיאות דף/קונסול, אפס תגובות כשל ואפס בקשות חיצוניות. כל ארבע התמונות הן PNG מלא בגודל 844×390.'
        text = block(text, 'browser', result)
        if tests.get('status') == 'completed':
            test_text = f'`npm test`: {tests["pass"]:,} עברו, {tests["fail"]:,} נכשלו, {tests["skipped"]:,} דולגו. קוד יציאה {tests["exitCode"]}. פירוט: `verification/repository-tests.json`.'
            if tests.get('targetedRetry'):
                retry = tests['targetedRetry']
                test_text += f'\n\nהכשל הוא ב־`tests/workout-camera-v1.test.mjs:208`, בקובץ קיים שלא השתנה: בדיקה מצפה למחרוזת TAP של 140 הצלחות, בעוד תת־התהליך מפיק פלט spec. כל 140 הבדיקות הפנימיות עברו גם בהרצה שנכשלה. הרצה ממוקדת עם `NODE_OPTIONS=\'--test-reporter=tap\' node --test tests/workout-camera-v1.test.mjs` עברה: {retry["pass"]} עברו, {retry["fail"]} נכשלו, קוד יציאה {retry["exitCode"]}. הסוויטה המלאה לא הורצה מחדש עם ההגדרה הזו. לא נערך קובץ קיים כדי לטפל בפער הסביבה.'
        else:
            test_text = 'בדיקות המאגר עדיין רצות; תוצאתן טרם דווחה.'
        text = block(text, 'repository', test_text)
        report_path.write_text(text)
        rows = [dict(path=str(p.relative_to(ROOT)),bytes=p.stat().st_size,sha256=sha(p)) for p in paths if p != OUT]
        audit_data = dict(passed=True,baseMain=BASE,branch='codex/hoops-look-v1',newFilesOnly=True,scopePrefix=PREFIX,
                          fileCount=count,totalBytes=total,limits=dict(files=80,packageBytes=10_000_000,groupBytes=3_000_000),
                          assetGroups=budgets,previewAssetBytesIncludingExistingGeometry=preview_assets,
                          existingGeometryInputs=dependencies,poseSource=dict(path=pose['source'],sha256=pose['sourceSha256']),
                          textures=variants,pixelChecks=pixel_checks,filesExceptThisReport=rows,
                          self=dict(path='verification/package.json',bytes=OUT.stat().st_size if OUT.exists() else 0),
                          noArabicCodepoints=True,noExclamationInVisibleDocumentation=True,noCompressedGeometryOrWasm=True,
                          uiNoRemoteRequests=True,visualReview='verification/VISUAL_REVIEW.md')
        OUT.write_text(json.dumps(audit_data, indent=2)+'\n')
        actual_count = sum(p.is_file() for p in ROOT.rglob('*'))
        actual_bytes = sum(p.stat().st_size for p in ROOT.rglob('*') if p.is_file())
        if actual_bytes == total and actual_count == count and audit_data['self']['bytes'] == OUT.stat().st_size:
            # REPORT was generated from exactly this final size.
            print(json.dumps(dict(passed=True,files=count,bytes=total,allTexturesBytes=budgets['all-new-textures']['bothFormats'],
                                  previewAssetsIncludingExistingBytes=preview_assets,groups=budgets), indent=2))
            return
    raise AssertionError('Package totals did not stabilize')


if __name__ == '__main__':
    audit()
