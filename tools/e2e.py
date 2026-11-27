"""End-to-end check of the demo flow in a real browser (mock Pi mode).
Usage: python3 tools/e2e.py http://localhost:8917 [shots_dir]"""
import sys, re
from playwright.sync_api import sync_playwright, expect
base = sys.argv[1]; shots = sys.argv[2] if len(sys.argv) > 2 else 'media/shots'
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='en-US')
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(base + '/'); pg.wait_for_selector('.hero'); pg.screenshot(path=f'{shots}/01-home.png')
    pg.click('text=My allergy passport'); pg.wait_for_selector('#pp')
    for a in ['Peanuts', 'Milk']: pg.check(f'label:has-text("{a}") input')
    pg.screenshot(path=f'{shots}/02-passport.png'); pg.click('#pp button[type=submit]')
    pg.goto(base + '/r/lumen-kitchen?t=4'); pg.wait_for_selector('.dish')
    pg.screenshot(path=f'{shots}/03-menu.png')
    assert pg.locator('.dish.contains').count() >= 3, 'expected flagged dishes'
    pg.check('#hide'); pg.wait_for_selector('.hidden-note'); pg.screenshot(path=f'{shots}/04-hidden.png')
    pg.click('[data-add=d_curry]'); pg.wait_for_selector('#demo-auth'); pg.fill('#demo-user', 'ana_demo')
    pg.screenshot(path=f'{shots}/05-signin.png'); pg.click('#demo-auth button')
    pg.wait_for_selector('#signin:has-text("@ana_demo")')
    pg.wait_for_timeout(300); pg.click('[data-add=d_lemonade]'); pg.wait_for_timeout(400)
    # second guest at the same table in another browser context
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}); g2 = ctx2.new_page()
    g2.goto(base + '/r/lumen-kitchen?t=4'); g2.wait_for_selector('.dish')
    g2.click('[data-add=d_pizza]'); g2.fill('#demo-user', 'ben_demo'); g2.click('#demo-auth button'); g2.wait_for_selector('#signin:has-text("@ben_demo")')
    g2.wait_for_timeout(300)
    pg.reload(); pg.wait_for_selector('#openbill'); pg.wait_for_timeout(600); pg.click('#openbill'); pg.wait_for_selector('[data-send]')
    pg.screenshot(path=f'{shots}/06-basket.png'); pg.click('[data-send]'); pg.wait_for_selector('[data-pay]')
    k = ctx.new_page(); k.set_viewport_size({'width': 1280, 'height': 800}); k.goto(base + '/k/lumen-kitchen'); k.wait_for_selector('.alert')
    k.screenshot(path=f'{shots}/07-kitchen.png')
    pg.bring_to_front(); pg.click('[data-tip="10"]'); pg.screenshot(path=f'{shots}/08-pay.png')
    pg.click('[data-pay]'); pg.wait_for_selector('.wallet .amt'); pg.screenshot(path=f'{shots}/09-wallet.png')
    pg.click('[data-yes]'); pg.wait_for_selector('.receipt'); pg.wait_for_timeout(500); pg.screenshot(path=f'{shots}/10-paid.png')
    txt = pg.inner_text('#bill-panel'); assert '16.5 Pi' in txt, txt
    g2.reload(); g2.wait_for_selector('#openbill'); g2.wait_for_timeout(600); g2.click('#openbill'); g2.click('[data-mode=full]'); g2.click('[data-pay]')
    g2.wait_for_selector('[data-yes]'); g2.click('[data-yes]'); g2.wait_for_selector('.receipt')
    g2.screenshot(path=f'{shots}/11-closed.png')
    k.bring_to_front(); k.wait_for_timeout(4500); k.click('[data-next]'); k.wait_for_timeout(500); k.screenshot(path=f'{shots}/12-kitchen-cooking.png')
    pg.goto(base + '/r/lumen-kitchen?t=4'); pg.select_option('#lang', 'vi'); pg.wait_for_timeout(300); pg.screenshot(path=f'{shots}/13-vietnamese.png')
    pg.select_option('#lang', 'en')
    pg.goto(base + '/owner'); pg.wait_for_selector('#nv'); pg.fill('#vn', 'Pita & Co'); pg.fill('#vt', '6'); pg.click('#nv button')
    pg.wait_for_selector('#nd'); pg.fill('#dn', 'Falafel wrap'); pg.fill('#dp', '4.5'); pg.check('#nd input[name=al][value=gluten]'); pg.check('#nd input[name=al][value=sesame]'); pg.check('#nd input[name=tg][value=vegan]')
    pg.click('#nd button[type=submit]'); pg.wait_for_selector('text=Falafel wrap'); pg.screenshot(path=f'{shots}/14-owner-menu.png', full_page=True)
    pg.goto(base + '/owner/qr/pita-co'); pg.wait_for_selector('.qrsheet img'); pg.wait_for_timeout(500); pg.screenshot(path=f'{shots}/15-qr.png')
    pg.goto(base + '/privacy'); pg.screenshot(path=f'{shots}/16-privacy.png')
    b.close()
real = [e for e in errors if 'minepi' not in e and 'pi-sdk' not in e]
print('console errors:', real or 'none'); print('E2E OK')
