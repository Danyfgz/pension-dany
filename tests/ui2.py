from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':390,'height':800},accept_downloads=True).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/pension-dany/www/index.html'); pg.wait_for_timeout(500)
    pg.click('#nav button[data-tab="modalidad"]')
    pg.click('text=Baja + Mod. 40'); pg.wait_for_timeout(300)
    # meses M40
    print('inputs m40:',pg.eval_on_selector_all('[data-p^="cfg.m40"]','els=>els.map(e=>e.dataset.p)'))
    pg.fill('[data-p="cfg.m40.meses"]','24'); pg.dispatch_event('[data-p="cfg.m40.meses"]','change'); pg.wait_for_timeout(300)
    print('m40 costo',pg.evaluate("window.__app.R.m40.costoTotal"),'pension',pg.evaluate("window.__app.R.ley73.pensionMensual"),pg.evaluate("window.__app.R.m40.avisos"))
    pg.screenshot(path='/tmp/ui_m40.png',full_page=True)
    # reintegro
    pg.click('#nav button[data-tab="datos"]'); pg.fill('[data-p="cfg.reint.monto"]','60000'); pg.dispatch_event('[data-p="cfg.reint.monto"]','change'); pg.wait_for_timeout(300)
    pg.click('#nav button[data-tab="resumen"]'); pg.wait_for_timeout(300)
    print('REINT',pg.evaluate("JSON.stringify(window.__app.compute&&0)"))
    pg.screenshot(path='/tmp/ui_reint.png',full_page=True)
    with pg.expect_download() as d: pg.click('#hdr-xlsx')
    d.value.save_as('/tmp/est2.xlsx')
    print(errs or 'no errors'); b.close()
