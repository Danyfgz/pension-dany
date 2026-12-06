from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(accept_downloads=True)
    errs=[]; pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e))); pg.on('console',lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/pension-dany/www/index.html'); pg.wait_for_timeout(800)
    with pg.expect_download(timeout=30000) as d:
        pg.click('#hdr-xlsx')
    d.value.save_as('/tmp/est.xlsx'); print('saved', d.value.suggested_filename)
    pg.wait_for_timeout(500)
    print('\n'.join(errs)); b.close()
