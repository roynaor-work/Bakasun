"""Offline browser verification using an already-installed Playwright package.
Run: python3 workout/island/design/learning-math-bank-v1/tools/preview-check.py
No downloads, server, audio, or persistent browser data.
"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
bank = {q['id']: q for q in json.loads((root / 'data/math.json').read_text())}
errors, requests = [], []
checked_cards = checked_choices = 0
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                              args=['--disable-background-networking'])
    for width, height in [(360, 800), (1440, 1000)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, offline=True)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('request', lambda request: requests.append(request.url))
        page.add_init_script("""
          window.Audio = function(){throw new Error('Audio forbidden in review');};
          if(window.speechSynthesis)window.speechSynthesis.speak=()=>{throw new Error('Speech forbidden in review');};
        """)
        # The managed browser blocks file: navigation. Loading the exact local
        # HTML into memory exercises its standalone script while fully offline.
        page.set_content((root / 'sample.html').read_text(), wait_until='load')
        assert page.locator('html').get_attribute('dir') == 'rtl'
        assert page.locator('#ages button').count() == 7
        for age in range(6, 13):
            page.locator(f'#ages button[data-age="{age}"]').click()
            cards = page.locator('.card')
            assert cards.count() == 10
            seen_topics = set()
            for card in cards.all():
                q = bank[card.get_attribute('data-id')]
                assert q['age'] == age
                assert card.locator('.prompt').inner_text() == q['prompt']
                seen_topics.add(q['topic'])
                if q['topic'] == 'operations':
                    assert card.locator('.prompt bdi[dir="ltr"]').count() >= 1
                for index, option in enumerate(card.locator('.option').all()):
                    assert option.inner_text() == q['options'][index]
                    option.click()
                    expected = 'correct' if index == q['answer'] else 'incorrect'
                    assert option.get_attribute('data-state') == expected
                    feedback = card.locator('.feedback').inner_text()
                    assert (q['explanation'] if expected == 'correct' else q['hint']) in feedback
                    checked_choices += 1
                card.locator('summary').click()
                assert card.locator('details').get_attribute('open') is not None
                checked_cards += 1
            assert len(seen_topics) == 10
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#ages button[data-age="6"]').focus()
        page.keyboard.press('Enter')
        assert page.locator('#ages button[data-age="6"]').get_attribute('aria-pressed') == 'true'
        page.screenshot(path=f'/tmp/learning-math-bank-{width}.png', full_page=True)
        context.close()
    browser.close()
assert not errors, errors
assert all(url.startswith('file:') for url in requests), requests
print(json.dumps({'ok': True, 'viewports': [360, 1440], 'cardsChecked': checked_cards,
                  'choicesChecked': checked_choices, 'externalRequests': 0,
                  'pageErrors': errors, 'audio': 'not tested; playback forbidden'}, indent=2))
