import os
HERE = os.path.dirname(os.path.abspath(__file__))
"""End-to-end test of Cristis Runs in real Chrome (mobile viewport).

Covers: adding runs / intervals / races through the UI, duplicate race detection,
persistence after closing and reopening the browser, offline start, JSON backup
export + import (merge / replace / undo), CSV export, backup-reminder behaviour,
editing and deleting workouts with correct statistics.
"""
import json, re, shutil, sys, time
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE_URL', 'http://localhost:4173/')
PROF_A, PROF_B = '/tmp/cr-prof-A', '/tmp/cr-prof-B'
for d in (PROF_A, PROF_B):
    shutil.rmtree(d, ignore_errors=True)

results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

def launch(p, prof):
    return p.chromium.launch_persistent_context(
        prof, executable_path=os.environ.get('CHROME') or None, headless=True,
        viewport={'width': 412, 'height': 892}, device_scale_factor=1, is_mobile=True, has_touch=True,
        locale='ro-RO', timezone_id='Europe/Bucharest', accept_downloads=True, color_scheme='dark')

def lifetime(page):
    """Read the 'În total' board on Home: (km text, runs text)."""
    page.goto(BASE + '#/')
    page.get_by_role('heading', name='În total').wait_for()
    board = page.locator('section, div').filter(has_text='Kilometri').last
    km = page.locator('text=Kilometri').last.locator('xpath=..').inner_text()
    runs = page.locator('text=de la prima alergare').locator('xpath=../following-sibling::div[1]').inner_text()
    return km, runs

def home_totals(page):
    page.goto(BASE + '#/')
    page.get_by_role('heading', name='În total').wait_for()
    txt = page.locator('text=de la prima alergare').locator('xpath=../following-sibling::div[1]').inner_text()
    m_km = re.search(r'Kilometri\s*\n?\s*([\d.,]+)', txt)
    m_runs = re.search(r'Alergări\s*\n?\s*([\d.]+)', txt)
    return (m_km.group(1) if m_km else None, m_runs.group(1) if m_runs else None, txt)

def fill_seg_time(page, label, m, s):
    page.get_by_label(f'Minute — {label}', exact=True).fill(m)
    page.get_by_label(f'Secunde — {label}', exact=True).fill(s)

errors = []
with sync_playwright() as p:
    # ------------------------------------------------------------------ A: first phone
    ctx = launch(p, PROF_A)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE)
    page.get_by_text('Bun venit în Cristis Runs').wait_for()
    check('welcome screen on first start', True)
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    check('service worker registered', page.evaluate('!!navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(r => !!r.active)'))

    # 1. Normal run (brief example)
    page.get_by_role('button', name='Adaugă prima alergare').click()
    page.locator('#f-dist').fill('8,5')
    page.get_by_label('min', exact=True).fill('45')
    page.get_by_label('sec', exact=True).fill('00')
    check('pace auto-calculated 8,5 km / 45:00 = 5:18', '5:18' in page.locator('main').inner_text())
    page.get_by_role('button', name='Salvează', exact=True).click()
    check('save blocked without HR (required field)', page.get_by_text('Scrie pulsul mediu').is_visible())
    page.locator('#f-hr').fill('145')
    page.locator('#f-loc').fill('Sibiu')
    page.get_by_role('button', name='Salvează', exact=True).click()
    page.wait_for_url(re.compile(r'#/alergari/.+\?nou=1'))
    body = page.locator('main').inner_text()
    check('run saved and detail shown', '8,5' in body and '45:00' in body and '5:18' in body and '145' in body, body[:200])

    # 2. Interval workout through the UI (brief example)
    page.goto(BASE + '#/adauga?tip=interval')
    page.locator('#f-loc').fill('Stadionul Municipal')
    fill_seg_time(page, 'Încălzire', '12', '00')
    page.get_by_role('button', name='Repetări').click()
    page.get_by_role('button', name=re.compile(r'Adaugă 3 × 500 m')).click()
    fill_seg_time(page, 'Interval 1', '1', '55')
    fill_seg_time(page, 'Recuperare 1', '3', '00')
    fill_seg_time(page, 'Interval 2', '1', '50')
    fill_seg_time(page, 'Recuperare 2', '3', '05')
    fill_seg_time(page, 'Interval 3', '1', '48')
    page.get_by_role('button', name='Revenire').click()
    fill_seg_time(page, 'Revenire', '6', '30')
    form = page.locator('main').inner_text()
    check('interval form totals 5,5 km / 30:08', '5,5' in form and '30:08' in form, form[-600:])
    check('fastest interval highlighted in form', 'cel mai rapid' in form)
    page.get_by_role('button', name='Salvează', exact=True).click()
    page.wait_for_url(re.compile(r'#/alergari/.+\?nou=1'))
    body = page.locator('main').inner_text()
    check('interval saved: 5,5 km, 30:08, 7 segments', '5,5' in body and '30:08' in body and '7 segmente' in body, body[:400])
    check('interval detail: fast avg pace 3:42, fastest 3:36', '3:42' in body and '3:36' in body)

    # 3. Duplicate protection: a 10 km run yesterday, then the official 10 km race the same day
    page.goto(BASE + '#/adauga')
    page.locator('#f-dist').fill('10,1')
    page.get_by_label('min', exact=True).fill('50')
    page.get_by_label('sec', exact=True).fill('30')
    page.locator('#f-hr').fill('160')
    page.get_by_role('radio', name='Ieri').click()
    page.get_by_role('button', name='Salvează', exact=True).click()
    page.wait_for_url(re.compile(r'#/alergari/'))
    page.goto(BASE + '#/adauga?tip=race')
    page.locator('#f-event').fill('Crosul Sibiului')
    page.get_by_role('radio', name='10 km').click()
    check('race type pre-fills distance 10', page.locator('#f-dist').input_value() == '10')
    page.get_by_label('min', exact=True).fill('49')
    page.get_by_label('sec', exact=True).fill('52')
    page.get_by_role('radio', name='Ieri').click()
    page.locator('#f-pos').fill('6')
    page.locator('#f-part').fill('120')
    page.get_by_role('button', name='Salvează', exact=True).click()
    page.get_by_text('Posibilă dublură').wait_for()
    check('duplicate run/race detected', True)
    page.get_by_role('button', name='Înlocuiește alergarea cu concursul').click()
    page.wait_for_url(re.compile(r'#/alergari/'))
    body = page.locator('main').inner_text()
    check('race saved with ranking', 'Crosul Sibiului' in body and '49:52' in body and 'din 120' in body, body[:300])

    km, runs, txt = home_totals(page)
    check('home totals after 3 workouts: 24 km, 3 runs (race not double counted)', km == '24' and runs == '3', f'{km} {runs} | {txt[:200]}')
    page.goto(BASE + '#/setari/cos')
    check('replaced run sits in the trash', '10,1 km' in page.locator('main').inner_text())

    # Month stats contain the interval workout once
    page.goto(BASE + '#/statistici/luna')
    page.get_by_text('Kilometri pe lună').wait_for()
    t = page.locator('main').inner_text()
    check('monthly stats: 24 km, 3 runs, 1 interval / 1 race', re.search(r'Kilometri\s*\n?\s*24\b', t) is not None and '1 / 1' in t, t[:500])
    # Records
    page.goto(BASE + '#/statistici/recorduri')
    t = page.locator('main').inner_text()
    check('10 km race record 49:52', '49:52' in t)
    check('fastest 500 m interval 1:48', '1:48' in t)
    check('no 5 km record invented from the 8,5 km run', 'Încă niciun timp pe 5 km' in t, t[:800])
    ctx.close()

    # ------------------------------------------------------------------ persistence
    ctx = launch(p, PROF_A)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    km, runs, _ = home_totals(page)
    check('data persists after closing and reopening the browser', km == '24' and runs == '3', f'{km} {runs}')

    # ------------------------------------------------------------------ offline
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    time.sleep(1)
    ctx.set_offline(True)
    page.reload()
    page.get_by_role('heading', name='În total').wait_for(timeout=10000)
    km, runs, _ = home_totals(page)
    check('app starts offline with data', km == '24' and runs == '3', f'{km} {runs}')
    p2 = ctx.new_page()
    p2.goto(BASE + '#/statistici/recorduri')
    p2.get_by_text('Recorduri personale').first.wait_for(timeout=10000)
    check('fresh page loads offline (service worker cache)', True)
    p2.close()
    ctx.set_offline(False)

    # ------------------------------------------------------------------ backup export
    page.goto(BASE + '#/setari')
    with page.expect_download() as dl:
        page.get_by_role('button', name='Salvează pe telefon').click()
    path = '/tmp/cr-backup.json'
    dl.value.save_as(path)
    data = json.load(open(path))
    active = [w for w in data['workouts'] if not w['deletedAt']]
    inter = [w for w in active if w['kind'] == 'interval']
    check('backup file: 3 active + 1 deleted workout, interval with 7 segments',
          len(active) == 3 and len(data['workouts']) == 4 and len(inter) == 1 and len(inter[0]['segments']) == 7,
          f"{len(active)} {len(data['workouts'])}")
    check('backup filename dated', dl.value.suggested_filename.startswith('cristis-runs-backup-'), dl.value.suggested_filename)
    page.wait_for_timeout(300)
    check('settings shows last backup date', 'Ultimul backup:' in page.locator('main').inner_text())
    with page.expect_download() as dl2:
        page.get_by_role('main').get_by_role('button', name='Alergări', exact=True).click()
    dl2.value.save_as('/tmp/cr-runs.csv')
    csv = open('/tmp/cr-runs.csv', encoding='utf-8-sig').read().strip().split('\n')
    check('CSV export: header + 3 rows', len(csv) == 4, str(len(csv)))

    # ------------------------------------------------------------------ edit & delete
    page.goto(BASE + '#/statistici/intervale')
    page.get_by_text('Stadionul Municipal').last.click()
    page.get_by_role('button', name='Modifică').click()
    page.get_by_role('button', name='Șterge segmentul').last.click()  # remove 1 km cool-down
    page.get_by_role('button', name='Salvează modificările').click()
    page.wait_for_url(re.compile(r'#/alergari/[^?]+$'))
    body = page.locator('main').inner_text()
    check('edited interval: 4,5 km and 6 segments', '4,5' in body and '6 segmente' in body, body[:300])
    km, runs, _ = home_totals(page)
    check('home totals after edit: 23 km, still 3 runs', km == '23' and runs == '3', f'{km} {runs}')

    page.goto(BASE + '#/statistici/intervale')
    page.get_by_text('Stadionul Municipal').last.click()
    page.get_by_role('button', name='Șterge').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Șterge').click()
    page.wait_for_url(re.compile(r'#/alergari$'))
    km, runs, _ = home_totals(page)
    check('after deleting interval: 18,5 km, 2 runs', km == '18,5' and runs == '2', f'{km} {runs}')
    page.goto(BASE + '#/statistici/recorduri')
    t = page.locator('main').inner_text()
    check('interval records removed after delete', 'Niciun interval potrivit încă' in t)
    page.goto(BASE + '#/statistici/luna')
    t = page.locator('main').inner_text()
    check('monthly stats after delete: 0 intervals / 1 race', '0 / 1' in t)
    page.goto(BASE + '#/setari/cos')
    page.get_by_role('button', name='Recuperează').first.click()
    km, runs, _ = home_totals(page)
    check('restore from trash brings it back: 23 km, 3 runs', km == '23' and runs == '3', f'{km} {runs}')

    # ------------------------------------------------------------------ backup reminder
    def set_backup_state(last_days_ago, snooze_days=None):
        last = (datetime.now(timezone.utc) - timedelta(days=last_days_ago)).isoformat()
        snooze = None if snooze_days is None else (datetime.now(timezone.utc) + timedelta(days=snooze_days)).isoformat()
        page.evaluate("""([last, snooze]) => new Promise((res, rej) => {
            const r = indexedDB.open('cristis-runs');
            r.onsuccess = () => {
              const tx = r.result.transaction('meta', 'readwrite');
              const st = tx.objectStore('meta');
              const g = st.get('settings');
              g.onsuccess = () => {
                const v = g.result.value; v.backupReminder.lastBackupAt = last; v.backupReminder.snoozedUntil = snooze; v.backupReminder.enabled = true;
                st.put({ key: 'settings', value: v });
              };
              tx.oncomplete = () => { r.result.close(); res(true); };
              tx.onerror = () => rej(tx.error);
            };
        })""", [last, snooze])

    set_backup_state(40)
    page.goto(BASE + '#/'); page.reload()
    page.get_by_role('heading', name='În total').wait_for()
    check('reminder shown after ~40 days without backup', page.get_by_text('E timpul pentru un backup').is_visible())
    page.goto(BASE + '#/adauga')
    page.locator('#f-dist').wait_for()
    check('reminder never shown while entering a run', page.get_by_text('E timpul pentru un backup').count() == 0)
    page.goto(BASE + '#/')
    page.get_by_role('button', name='Amintește-mi mai târziu').click()
    check('postpone hides the reminder', page.get_by_text('E timpul pentru un backup').count() == 0)
    page.wait_for_timeout(400)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    check('postponed reminder stays hidden after reopening', page.get_by_text('E timpul pentru un backup').count() == 0)
    set_backup_state(40, snooze_days=-1)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    check('reminder returns after the postponement ends', page.get_by_text('E timpul pentru un backup').is_visible())
    page.get_by_role('button', name='Am făcut deja backup').click()
    page.wait_for_timeout(400)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    check('"already backed up" clears the reminder for a month', page.get_by_text('E timpul pentru un backup').count() == 0)
    set_backup_state(10)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    check('no reminder 10 days after a backup', page.get_by_text('E timpul pentru un backup').count() == 0)
    set_backup_state(40)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    page.get_by_role('button', name='Nu-mi mai aminti').click()
    page.wait_for_timeout(400)
    page.reload(); page.get_by_role('heading', name='În total').wait_for()
    check('disable stops the reminder', page.get_by_text('E timpul pentru un backup').count() == 0)
    page.goto(BASE + '#/setari')
    toggle = page.get_by_label('Amintește-mi lunar să fac backup')
    check('settings toggle reflects disabled reminder', not toggle.is_checked())
    ctx.close()

    # ------------------------------------------------------------------ B: "new phone" restore
    ctx = launch(p, PROF_B)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE)
    page.get_by_text('Bun venit în Cristis Runs').wait_for()
    page.get_by_role('button', name='Am un backup — restaurează datele').click()
    page.set_input_files('input[type=file][accept*=json]', path)
    page.get_by_text('Conține 3 alergări').wait_for()
    page.get_by_role('button', name='Adaugă la datele existente').click()
    page.get_by_text('Restaurare reușită').wait_for()
    check('import on new phone: 4 records added (3 + 1 in trash)', '4 înregistrări noi adăugate' in page.get_by_role('dialog').inner_text(), page.get_by_role('dialog').inner_text())
    page.get_by_role('button', name='Gata').click()
    km, runs, _ = home_totals(page)
    check('restored totals match the exported phone: 24 km, 3 runs', km == '24' and runs == '3', f'{km} {runs}')

    page.goto(BASE + '#/setari')
    page.set_input_files('input[type=file][accept*=json]', path)
    page.get_by_role('button', name='Adaugă la datele existente').click()
    page.get_by_text('Restaurare reușită').wait_for()
    dtxt = page.get_by_role('dialog').inner_text()
    check('importing the same backup again adds nothing (no duplicates)', '0 înregistrări noi adăugate' in dtxt and '4 înregistrări erau' in dtxt, dtxt)
    page.get_by_role('button', name='Gata').click()
    km, runs, _ = home_totals(page)
    check('totals unchanged after re-import', km == '24' and runs == '3', f'{km} {runs}')

    page.goto(BASE + '#/setari')
    page.set_input_files('input[type=file][accept*=json]', os.path.join(HERE, 'seed-backup.json'))
    page.get_by_role('button', name='Înlocuiește toate datele').click()
    page.get_by_role('dialog').filter(has_text='Înlocuiești toate datele?').get_by_role('button', name='Înlocuiește').click()
    page.get_by_text('Restaurare reușită').wait_for()
    page.get_by_role('button', name='Gata').click()
    km, runs, _ = home_totals(page)
    check('replace with a 577-workout backup', runs == '577', f'{km} {runs}')
    page.goto(BASE + '#/setari')
    page.get_by_role('button', name='Revino').first.click()
    page.get_by_role('dialog').get_by_role('button', name='Revino').click()
    page.wait_for_timeout(800)
    km, runs, _ = home_totals(page)
    check('undo import via safety copy restores previous data', km == '24' and runs == '3', f'{km} {runs}')
    ctx.close()

print()
print('page errors:', errors)
failed = [r for r in results if not r[1]]
print(f'{len(results) - len(failed)}/{len(results)} checks passed')
sys.exit(1 if failed or errors else 0)
