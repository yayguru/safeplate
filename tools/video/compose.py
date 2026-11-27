import json, os, html
from playwright.sync_api import sync_playwright
ROOT = '/workspace/pi-next'
SC = json.load(open('scenes.json')); M = json.load(open('states/manifest.json'))
TPL = open('frame.html').read(); LOGO = f'file://{ROOT}/public/logo.svg'
os.makedirs('frames', exist_ok=True)
brand = f'<div class="brand"><img src="{LOGO}">SafePlate</div>'
def left(s, cls=''):
    pts = ''.join(f'<li>{html.escape(p)}</li>' for p in s['points'])
    return f'<div class="left {cls}"><span class="kicker">{html.escape(s["kicker"])}</span><h1>{html.escape(s["title"])}</h1><ul>{pts}</ul></div>'
frames = []  # (scene, path)
def render(pg, scene, i, body):
    path = f'{os.getcwd()}/frames/{scene}-{i}.png'
    open('frames/_f.html','w').write(TPL.replace('__BODY__', body)); pg.goto(f'file://{os.getcwd()}/frames/_f.html'); pg.wait_for_load_state('load'); pg.wait_for_timeout(80); pg.screenshot(path=path); frames.append([scene, path])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    lines = ['Peanut allergy.', 'Menu you can’t read.', 'Waiter slammed.']
    for i in range(3):
        body = '<div class="center">' + ''.join(f'<div class="hookline {"on" if j <= i else ""}">{l}</div>' for j, l in enumerate(lines)) + '</div>'
        render(pg, 'hook', i + 1, body)
    render(pg, 'hook', 4, f'<div class="center"><img src="{LOGO}" width="180"><div class="big">SafePlate</div><div class="tag">Allergy-safe table menus · pay together in Pi</div></div>')
    for scene, s in SC.items():
        if s.get('layout') in ('hook', 'why', 'end'): continue
        for i, shot in enumerate(M[scene]):
            img = f'file://{ROOT}/{shot}'
            if s.get('layout') == 'desktop':
                body = left(s, 'dleft') + f'<div class="browser"><div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">safeplate.merjkerm.workers.dev/k/lumen-kitchen</span></div><img src="{img}"></div>' + brand
            else:
                body = left(s) + f'<div class="phone"><img src="{img}"></div>' + brand
            render(pg, scene, i + 1, body)
    render(pg, 'why', 1, '<div class="center"><div class="big" style="font-size:80px">Why it fits Pi</div><div class="stats">'
           '<div class="stat"><b>Real spending</b><span>Everyday meals paid in Pi, at a real counter</span></div>'
           '<div class="stat"><b>Daily return</b><span>The passport and the venue tools bring people back</span></div>'
           '<div class="stat"><b>Verified humans</b><span>Pi sign-in: real people, no fake orders</span></div></div></div>')
    render(pg, 'end', 1, f'<div class="center"><img src="{LOGO}" width="170"><div class="big">SafePlate</div><div class="tag">Eat safely. Pay together, in Pi.</div><div class="url2">safeplate.merjkerm.workers.dev · github.com/yayguru/safeplate</div></div>')
    b.close()
json.dump(frames, open('frames.json', 'w'), indent=1)
print(len(frames), 'frames')
