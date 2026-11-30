"""Validate the design package and print raw byte counts as Markdown."""
from pathlib import Path
import re
from xml.etree import ElementTree

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GAMES = {'aliens': 'חלליות', 'naval-battle': 'ספינות', 'boar-island': 'הגנת החווה'}
LIMIT_GAME = 1_500_000
LIMIT_PACKAGE = 10_000_000
LIMIT_FILES = 80
SVG_TAG = '{http://www.w3.org/2000/svg}svg'
ARABIC = re.compile(r'[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff\ufb50-\ufdff\ufe70-\ufeff]')
HEBREW = re.compile(r'[\u0590-\u05ff]')


def check_file(path):
    if path.suffix == '.svg':
        source = path.read_text(encoding='utf-8')
        root = ElementTree.fromstring(source)
        assert root.tag == SVG_TAG, path
        expected = '0 0 160 96' if path.stem == 'texture' else '0 0 844 390'
        assert root.attrib.get('viewBox') == expected, path
        assert re.findall(r'url\(([^)]+)\)', source) == re.findall(r'url\((#[\w-]+)\)', source), path
        tags = {element.tag.rsplit('}',1)[-1] for element in root.iter()}
        assert tags.isdisjoint({'image','script','foreignObject','use','text'}), path
        assert all(not key.endswith('href') for element in root.iter() for key in element.attrib), path
    if path.suffix == '.png':
        with Image.open(path) as image:
            assert image.size == (844,390), path
            image.verify()
    if path.suffix in ('.html','.md','.js','.css','.svg','.py','.json'):
        text = path.read_text(encoding='utf-8')
        assert not ARABIC.search(text), path
        assert not any('!' in line and HEBREW.search(line) for line in text.splitlines()), path


def main():
    files = sorted(path for path in ROOT.rglob('*') if path.is_file() and '__pycache__' not in path.parts)
    assert all(path.suffix in {'.html','.md','.js','.css','.svg','.py','.json','.png'} for path in files)
    sizes = {path.relative_to(ROOT).as_posix(): path.stat().st_size for path in files}
    assert len(files) <= LIMIT_FILES and sum(sizes.values()) <= LIMIT_PACKAGE
    for path in files:
        check_file(path)

    print('| קבצים בחבילה | משקל החבילה בבתים |')
    print('|---:|---:|')
    print(f'| {len(files)} | {sum(sizes.values()):,} |')
    print()
    print('| משחק | 9 קובצי SVG | צילום מקור וחיתוך | שלוש הדמיות | סה״כ בבתים |')
    print('|---|---:|---:|---:|---:|')
    for game, title in GAMES.items():
        art = [size for name,size in sizes.items() if name.startswith(f'assets/{game}/')]
        evidence = {Path(name).name: size for name,size in sizes.items() if name.startswith(f'verification/{game}/')}
        captures = evidence.pop('baseline.png') + evidence.pop('foreground.png')
        assert len(art) == 9 and len(evidence) == 3
        total = sum(art) + captures + sum(evidence.values())
        assert total <= LIMIT_GAME, (game,total)
        print(f'| {title} | {sum(art):,} | {captures:,} | {sum(evidence.values()):,} | {total:,} |')

    print()
    print('| נכס או צילום | בתים |')
    print('|---|---:|')
    for name,size in sizes.items():
        if name.endswith(('.png','.svg')):
            print(f'| `{name}` | {size:,} |')


if __name__ == '__main__':
    main()
