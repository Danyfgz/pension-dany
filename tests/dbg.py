from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(accept_downloads=True)
    pg.on('pageerror',lambda e:print('PAGEERR',e)); pg.on('console',lambda m:print('CONSOLE',m.type,m.text))
    pg.goto('file:///home/claude/pension-dany/www/index.html'); pg.wait_for_timeout(800)
    print(pg.evaluate("typeof ExcelJS+' '+typeof JSZip+' '+typeof PensionXlsx"))
    pg.click('#hdr-xlsx'); pg.wait_for_timeout(6000)
    print(pg.inner_text('body')[:300]); b.close()
