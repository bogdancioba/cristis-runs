import os
HERE = os.path.dirname(os.path.abspath(__file__))
import json, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE_URL', 'http://localhost:4173/')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True)
    # 1) store screenshots (1080x2340) for the richer Android install dialog
    ctx = b.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=3, is_mobile=True, has_touch=True, color_scheme='dark', locale='ro-RO')
    page = ctx.new_page()
    page.goto(BASE); page.get_by_text('Bun venit').wait_for()
    page.goto(BASE + '#/setari')
    page.set_input_files('input[type=file][accept*=json]', os.path.join(HERE, 'seed-backup.json'))
    page.get_by_role('button', name='Adaugă la datele existente').click()
    page.get_by_text('Restaurare reușită').wait_for(); page.get_by_role('button', name='Gata').click()
    # hide the backup reminder for the store shot
    page.get_by_role('button', name='Am făcut deja backup').click(); time.sleep(4.5)
    page.goto(BASE + '#/'); time.sleep(1.4)
    page.screenshot(path=os.path.join(HERE, '..', 'public', 'screenshots', 'acasa.png'))
    page.goto(BASE + '#/statistici/luna'); time.sleep(0.8)
    page.mouse.wheel(0, 900); time.sleep(0.6)
    page.screenshot(path=os.path.join(HERE, '..', 'public', 'screenshots', 'statistici.png'))
    ctx.close()
    # 2) installability as Chrome sees it
    ctx = b.new_context(viewport={'width': 412, 'height': 892}, is_mobile=True)
    page = ctx.new_page(); page.goto(BASE); page.wait_for_timeout(1500)
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    cdp = ctx.new_cdp_session(page)
    print('installability errors:', cdp.send('Page.getInstallabilityErrors'))
    man = cdp.send('Page.getAppManifest')
    print('manifest url:', man.get('url'), 'parse errors:', man.get('errors'))
    m = json.loads(man['data'])
    print('name:', m['name'], '| display:', m['display'], '| start_url:', m['start_url'], '| icons:', [i['sizes'] + '/' + i.get('purpose', '') for i in m['icons']])
    b.close()
