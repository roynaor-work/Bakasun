"""Optional offline UI check with an already installed Playwright and Chromium.

No package installation, server, playback, microphone, or remote request is used.
The local HTML is loaded from memory, so managed file-URL policies do not interfere.
Screenshots are temporary inspection artifacts outside the deliverable.
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--chromium', default='/usr/bin/chromium')
parser.add_argument('--screenshots', default='/tmp/hebrew-bank-preview')
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
output = Path(args.screenshots)
output.mkdir(parents=True, exist_ok=True)
questions = json.loads((root / 'data/hebrew.json').read_text())
by_id = {q['id']: q for q in questions}
events = {'remote_requests': [], 'page_errors': [], 'console_errors': []}
checked = 0

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=args.chromium, headless=True,
                                args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'])
    context = browser.new_context(offline=True)
    context.add_init_script("""
      window.mediaAttempts = 0;
      const denied = () => { window.mediaAttempts++; throw new Error('Media disabled for this check'); };
      for (const name of ['Audio','AudioContext','webkitAudioContext','SpeechRecognition','webkitSpeechRecognition','SpeechSynthesisUtterance']) {
        try { Object.defineProperty(window,name,{value:denied,configurable:true}); } catch {}
      }
      try { window.speechSynthesis.speak = denied; } catch {}
      try { navigator.mediaDevices.getUserMedia = denied; } catch {}
    """)
    page = context.new_page()
    page.on('pageerror', lambda e: events['page_errors'].append(str(e)))
    page.on('console', lambda m: events['console_errors'].append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: events['remote_requests'].append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.set_content((root / 'sample.html').read_text(), wait_until='load')
    assert page.locator('html').get_attribute('dir') == 'rtl'
    assert page.locator('article.card').count() == 70
    for width, height in [(1280, 900), (390, 844), (320, 740)]:
        page.set_viewport_size({'width': width, 'height': height})
        for age in range(6, 13):
            page.select_option('#age', str(age))
            section = page.locator(f'section[data-age="{age}"]')
            assert section.is_visible()
            assert page.locator('section:visible').count() == 1
            cards = section.locator('article.card')
            assert cards.count() == 10
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (age, width)
            if width == 1280:
                for card in cards.all():
                    q = by_id[card.get_attribute('data-id')]
                    assert card.locator('legend').text_content() == q['prompt']
                    for index, label in enumerate(card.locator('.choice span').all()):
                        assert label.text_content() == q['options'][index]
                    assert card.locator('button').is_disabled()
                    card.locator('summary').click()
                    assert card.locator('details p').is_visible()
                    assert card.locator('details p').text_content() == q['hint']
                    card.locator('input').nth((q['answer'] + 1) % 4).check()
                    card.locator('button').click()
                    assert card.locator('.feedback').get_attribute('data-result') == 'incorrect'
                    card.locator('input').nth(q['answer']).check()
                    card.locator('button').click()
                    assert card.locator('.feedback').get_attribute('data-result') == 'correct'
                    assert q['explanation'] in card.locator('.feedback').text_content()
                    checked += 1
            if age in [6, 12] and width in [1280, 390]:
                page.evaluate('scrollTo(0,0)')
                page.screenshot(path=str(output / f'age-{age}-{width}.png'))
    # Native keyboard operation: selector, then the first radio input in that section.
    page.select_option('#age', '6')
    first = page.locator('section[data-age="6"] input').first
    first.focus()
    page.keyboard.press('Space')
    assert first.is_checked()
    assert page.evaluate('window.mediaAttempts') == 0
    browser.close()

assert all(not items for items in events.values()), events
print(json.dumps({'ok': True, 'load_method': 'local HTML from memory', 'cards_checked': checked, 'age_viewport_pairs': 21,
                  'widths': [1280, 390, 320], 'media_attempts': 0, **events}, indent=2))
