"""Captures the app states used in the demo video (mobile 430x932 @2x, desktop 1440x900).
Usage: python3 tools/capture.py http://localhost:8917 media/work/states"""
import sys, json
from playwright.sync_api import sync_playwright
base, out = sys.argv[1], sys.argv[2]
manifest = {}
RING = """([x,y]) => { const d=document.createElement('div'); d.id='__tap'; Object.assign(d.style,{position:'fixed',left:(x-26)+'px',top:(y-26)+'px',width:'52px',height:'52px',borderRadius:'50%',background:'rgba(242,107,79,.28)',border:'3px solid #f26b4f',zIndex:9999,pointerEvents:'none'}); document.body.appendChild(d); }"""
def shot(pg, scene, name):
    pg.wait_for_timeout(450)
    path = f'{out}/{scene}-{name}.png'; pg.screenshot(path=path); manifest.setdefault(scene, []).append(path)
def tap(pg, scene, name, sel, click=True):
    el = pg.locator(sel).first; el.scroll_into_view_if_needed(); bb = el.bounding_box()
    pg.evaluate(RING, [bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2]); shot(pg, scene, name)
    pg.evaluate("() => document.getElementById('__tap')?.remove()")
    if click: el.click()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    mob = dict(viewport={'width': 430, 'height': 932}, device_scale_factor=2, locale='en-US')
    ctx = b.new_context(**mob); pg = ctx.new_page()
    pg.goto(base + '/'); pg.wait_for_selector('.hero'); shot(pg, 'what', '1')
    pg.goto(base + '/passport'); pg.wait_for_selector('#pp'); shot(pg, 'passport', '1')
    tap(pg, 'passport', '2', 'label:has-text("Peanuts")')
    tap(pg, 'passport', '3', 'label:has-text("Milk")')
    tap(pg, 'passport', '4', '#pp button[type=submit]')
    pg.goto(base + '/r/lumen-kitchen?t=7'); pg.wait_for_selector('.dish'); shot(pg, 'menu', '1')
    pg.evaluate("window.scrollTo(0, document.querySelector('[aria-label=\"Fresh summer rolls\"]').offsetTop - 140)"); shot(pg, 'menu', '2')
    pg.evaluate("window.scrollTo(0, document.querySelector('[aria-label=\"Margherita pizza\"]').offsetTop - 140)"); shot(pg, 'menu', '3')
    pg.evaluate('window.scrollTo(0,0)'); tap(pg, 'menu', '4', '#hide'); pg.evaluate('window.scrollTo(0,0)'); shot(pg, 'menu', '5')
    for i, l in enumerate(['vi', 'zh', 'ko']):
        pg.select_option('#lang', l); pg.evaluate('window.scrollTo(0,0)'); shot(pg, 'lang', str(i + 1))
    pg.select_option('#lang', 'en'); pg.evaluate('window.scrollTo(0,0)')
    tap(pg, 'signin', '1', '[data-add=d_curry]'); pg.wait_for_selector('#demo-auth'); pg.fill('#demo-user', 'ana'); shot(pg, 'signin', '2')
    pg.click('#demo-auth button'); pg.wait_for_selector('#signin:has-text("@ana")'); shot(pg, 'signin', '3')
    pg.click('[data-add=d_lemonade]'); pg.wait_for_timeout(300)
    ctx2 = b.new_context(**mob); g2 = ctx2.new_page(); g2.goto(base + '/r/lumen-kitchen?t=7'); g2.wait_for_selector('.dish')
    g2.evaluate("window.scrollTo(0, document.querySelector('[aria-label=\"Margherita pizza\"]').offsetTop - 140)")
    tap(g2, 'table', '1', '[data-add=d_pizza]'); g2.fill('#demo-user', 'ben'); g2.click('#demo-auth button'); g2.wait_for_selector('#signin:has-text("@ben")'); g2.wait_for_timeout(300)
    pg.reload(); pg.wait_for_selector('.dish'); pg.wait_for_timeout(900); tap(pg, 'table', '2', '#openbill'); pg.wait_for_selector('[data-send]'); shot(pg, 'table', '3')
    tap(pg, 'table', '4', '[data-send]'); pg.wait_for_selector('[data-pay]'); pg.wait_for_timeout(2700); shot(pg, 'table', '5')
    k = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5).new_page(); k.goto(base + '/k/lumen-kitchen'); k.wait_for_selector('.alert'); k.wait_for_timeout(400)
    k.screenshot(path=f'{out}/kitchen-1.png'); manifest['kitchen'] = [f'{out}/kitchen-1.png']
    tap(k, 'kitchen', '2', '[data-next]'); k.wait_for_timeout(600); k.screenshot(path=f'{out}/kitchen-3.png'); manifest['kitchen'].append(f'{out}/kitchen-3.png')
    pg.bring_to_front(); pg.locator('[data-pay]').scroll_into_view_if_needed(); shot(pg, 'pay', '1')
    tap(pg, 'pay', '2', '[data-mode=equal]'); shot(pg, 'pay', '3'); pg.click('[data-mode=mine]')
    tap(pg, 'pay', '4', '[data-tip="10"]'); pg.locator('[data-pay]').scroll_into_view_if_needed()
    tap(pg, 'wallet', '1', '[data-pay]'); pg.wait_for_selector('.wallet .amt'); pg.wait_for_timeout(300); shot(pg, 'wallet', '2')
    tap(pg, 'wallet', '3', '[data-yes]'); pg.wait_for_selector('.receipt'); pg.wait_for_timeout(300); pg.locator('.receipt').scroll_into_view_if_needed(); shot(pg, 'wallet', '4')
    g2.reload(); g2.wait_for_selector('#openbill'); g2.wait_for_timeout(900); g2.click('#openbill'); g2.wait_for_selector('[data-mode=full]'); g2.click('[data-mode=full]')
    g2.locator('[data-pay]').scroll_into_view_if_needed(); tap(g2, 'closed', '1', '[data-pay]'); g2.wait_for_selector('[data-yes]'); g2.wait_for_timeout(300); g2.click('[data-yes]')
    g2.wait_for_selector('.receipt'); g2.wait_for_timeout(200); shot(g2, 'closed', '2')
    pg.goto(base + '/owner'); pg.wait_for_selector('#nv'); pg.fill('#vn', 'Saigon Corner'); pg.fill('#vt', '8'); shot(pg, 'owner', '1'); pg.click('#nv button')
    pg.wait_for_selector('#nd'); pg.fill('#dn', 'Banh mi'); pg.fill('#ds', 'Street food'); pg.fill('#dp', '5'); pg.fill('#dd', 'Pork, pickles, pate, chilli')
    for a in ['gluten', 'eggs', 'soy']: pg.check(f'#nd input[name=al][value={a}]')
    pg.check('#nd input[name=tr][value=sesame]'); pg.check('#nd input[name=tg][value=pork]')
    pg.locator('#nd input[name=al][value=gluten]').scroll_into_view_if_needed(); shot(pg, 'owner', '2')
    pg.click('#nd button[type=submit]'); pg.wait_for_selector('text=Banh mi'); pg.evaluate('window.scrollTo(0,0)'); shot(pg, 'owner', '3')
    pg.goto(base + '/owner/qr/saigon-corner'); pg.wait_for_selector('.qrsheet img'); pg.wait_for_timeout(700); shot(pg, 'owner', '4')
    b.close()
json.dump(manifest, open(f'{out}/manifest.json', 'w'), indent=1)
print({k: len(v) for k, v in manifest.items()})
