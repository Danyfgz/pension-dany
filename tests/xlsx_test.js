const { chromium } = require('playwright');
(async()=>{
  const b = await chromium.launch(); const pg = await b.newPage();
  const errs=[]; pg.on('pageerror',e=>errs.push('PAGEERR '+e.message)); pg.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
  await pg.goto('file:///home/claude/pension-dany/www/index.html'); await pg.waitForTimeout(800);
  const out = await pg.evaluate(async()=>{
    try{ const a=window.__app; const keys=Object.keys(a); return {keys}; }catch(e){return {err:e.message}}
  });
  console.log(JSON.stringify(out));
  const r = await pg.evaluate(async()=>{
    try{
      const ctx = window.__app.ctx ? window.__app.ctx() : null;
      if(!ctx) return {err:'no ctx fn'};
      const u8 = await window.PensionXlsx.build(ctx);
      let s=''; for(let i=0;i<u8.length;i+=8192) s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
      return {len:u8.length,b64:btoa(s)};
    }catch(e){return {err:e.message+' '+e.stack}}
  });
  if(r.b64){require('fs').writeFileSync('/tmp/est.xlsx',Buffer.from(r.b64,'base64'));console.log('ok',r.len)} else console.log(r);
  console.log(errs.join('\n'));
  await b.close();
})();
