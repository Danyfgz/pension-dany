from playwright.sync_api import sync_playwright
import re
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},device_scale_factor=1); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e))); pg.on('console',lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/pension-dany/www/index.html'); pg.wait_for_timeout(600)
    tabs=pg.eval_on_selector_all('#nav button','els=>els.map(e=>e.dataset.tab)'); print(tabs)
    for t in tabs:
        pg.click(f'#nav button[data-tab="{t}"]'); pg.wait_for_timeout(250)
        pg.screenshot(path=f'/tmp/ui_{t}.png',full_page=True)
    def pens(): return pg.evaluate("window.__app.R.ley73.pensionMensual")
    base=pens(); print('base',base)
    # cambiar edad de retiro a 63 y salario futuro
    pg.click('#nav button[data-tab="%s"]'%tabs[1]); pg.wait_for_timeout(200)
    for path in ['cfg.edadRetiro','cfg.sbcFuturo','cfg.modo']:
        print(path, pg.locator(f'[data-p="{path}"]').count())
    pg.fill('[data-p="cfg.edadRetiro"]','63') if pg.locator('input[data-p="cfg.edadRetiro"]').count() else pg.select_option('select[data-p="cfg.edadRetiro"]','63')
    pg.dispatch_event('[data-p="cfg.edadRetiro"]','change'); pg.wait_for_timeout(200); print('63y',pens())
    pg.select_option('select[data-p="cfg.modo"]','m40') if pg.locator('select[data-p="cfg.modo"]').count() else None
    pg.wait_for_timeout(200); print('m40',pens(), pg.evaluate("window.__app.R.m40 && window.__app.R.m40.costoTotal"))
    # persistencia
    pg.reload(); pg.wait_for_timeout(500); print('persist edad',pg.evaluate("window.__app.S.cfg.edadRetiro"), pg.evaluate("window.__app.S.cfg.modo"))
    print('\n'.join(errs) or 'no errors'); b.close()
