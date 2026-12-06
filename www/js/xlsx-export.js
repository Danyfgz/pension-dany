/* Exportador a Excel con dashboard (ExcelJS + gráficas inyectadas con JSZip) */
(function () {
  'use strict';
  var COL = { dark: 'FF115E59', teal: 'FF0F766E', light: 'FFCCFBF1', amber: 'FFD97706', amberL: 'FFFEF3C7', grey: 'FFF1F5F9', white: 'FFFFFFFF', txt: 'FF0F172A', mut: 'FF64748B', ok: 'FFDCFCE7', bad: 'FFFEE2E2', line: 'FFE2E8F0' };
  var MXN = '"$"#,##0.00', MXN0 = '"$"#,##0', PCT2 = '0.00%', PCT3 = '0.000%', DATE = 'dd/mm/yyyy';
  var MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function sty(c, o) {
    if (o.font) c.font = Object.assign({ name: 'Calibri', size: 11, color: { argb: COL.txt } }, o.font);
    if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } };
    if (o.al) c.alignment = Object.assign({ vertical: 'middle' }, o.al);
    if (o.nf) c.numFmt = o.nf;
    if (o.bd) c.border = { top: { style: 'thin', color: { argb: COL.line } }, bottom: { style: 'thin', color: { argb: COL.line } }, left: { style: 'thin', color: { argb: COL.line } }, right: { style: 'thin', color: { argb: COL.line } } };
    return c;
  }
  function put(ws, addr, v, o, col) { var c = col ? ws.getCell(addr, col) : ws.getCell(addr); c.value = v; if (o) sty(c, o); return c; }
  function dt(ms) { return new Date(ms); }
  function title(ws, text, sub, lastCol) {
    ws.mergeCells('B2:' + lastCol + '2');
    put(ws, 'B2', text, { font: { size: 18, bold: true, color: { argb: COL.white } }, fill: COL.dark, al: { horizontal: 'left', indent: 1 } });
    ws.getRow(2).height = 34;
    if (sub) { ws.mergeCells('B3:' + lastCol + '3'); put(ws, 'B3', sub, { font: { size: 10, italic: true, color: { argb: COL.mut } }, al: { horizontal: 'left', indent: 1 } }); }
  }
  function head(ws, row, labels, startCol) {
    labels.forEach(function (l, i) {
      var c = ws.getCell(row, (startCol || 2) + i); c.value = l;
      sty(c, { font: { bold: true, color: { argb: COL.white } }, fill: COL.teal, al: { horizontal: 'center', wrapText: true }, bd: true });
    });
    ws.getRow(row).height = 30;
  }
  function cell(ws, row, col, v, nf, o) {
    var c = ws.getCell(row, col); c.value = v;
    sty(c, Object.assign({ bd: true, al: { horizontal: typeof v === 'string' ? 'left' : 'right' } }, o || {}, nf ? { nf: nf } : {}));
    return c;
  }
  function colw(ws, arr) { arr.forEach(function (w, i) { ws.getColumn(i + 1).width = w; }); }
  function setup(ws, landscape) {
    ws.views = [{ showGridLines: false }];
    ws.pageSetup = { orientation: landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  }
  function sect(ws, row, text, c1, c2) {
    ws.mergeCells(row, c1, row, c2);
    var c = ws.getCell(row, c1); c.value = text;
    sty(c, { font: { bold: true, size: 12, color: { argb: COL.dark } }, fill: COL.light, al: { horizontal: 'left', indent: 1 } });
  }
  function tile(ws, r, c1, c2, label, value, sub, nf, fill) {
    ws.mergeCells(r, c1, r, c2); ws.mergeCells(r + 1, c1, r + 1, c2); ws.mergeCells(r + 2, c1, r + 2, c2);
    var a = ws.getCell(r, c1), b = ws.getCell(r + 1, c1), s = ws.getCell(r + 2, c1);
    a.value = label; sty(a, { font: { size: 10, bold: true, color: { argb: COL.mut } }, fill: fill || COL.grey, al: { horizontal: 'center' } });
    b.value = value; sty(b, { font: { size: 20, bold: true, color: { argb: COL.dark } }, fill: fill || COL.grey, al: { horizontal: 'center' }, nf: nf });
    s.value = sub || ''; sty(s, { font: { size: 9, color: { argb: COL.mut } }, fill: fill || COL.grey, al: { horizontal: 'center' } });
    for (var cc = c1; cc <= c2; cc++) for (var rr = r; rr <= r + 2; rr++) {
      var x = ws.getCell(rr, cc); x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill || COL.grey } };
      x.border = { left: cc === c1 ? { style: 'medium', color: { argb: COL.white } } : undefined, right: cc === c2 ? { style: 'medium', color: { argb: COL.white } } : undefined };
    }
    ws.getRow(r + 1).height = 34;
  }

  /* ---------- XML de gráficas ---------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function chartXml(o) {
    var ser = o.series.map(function (s, i) {
      var cats = o.cats.map(function (c, k) { return '<c:pt idx="' + k + '"><c:v>' + esc(c) + '</c:v></c:pt>'; }).join('');
      var vals = s.vals.map(function (v, k) { return '<c:pt idx="' + k + '"><c:v>' + (+v) + '</c:v></c:pt>'; }).join('');
      return '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/>' +
        '<c:tx><c:strRef><c:f>' + esc(s.nameRef) + '</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' + esc(s.name) + '</c:v></c:pt></c:strCache></c:strRef></c:tx>' +
        '<c:spPr><a:solidFill><a:srgbClr val="' + s.color + '"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>' +
        '<c:dLbls><c:numFmt formatCode="&quot;$&quot;#,##0" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="1"/></a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr><c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>' +
        '<c:cat><c:strRef><c:f>' + esc(o.catRef) + '</c:f><c:strCache><c:ptCount val="' + o.cats.length + '"/>' + cats + '</c:strCache></c:strRef></c:cat>' +
        '<c:val><c:numRef><c:f>' + esc(s.valRef) + '</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + s.vals.length + '"/>' + vals + '</c:numCache></c:numRef></c:val></c:ser>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="es-MX" sz="1200" b="1"/><a:t>' + esc(o.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>' +
      '<c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' + ser + '<c:gapWidth val="70"/><c:axId val="50010"/><c:axId val="50020"/></c:barChart>' +
      '<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
      '<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="&quot;$&quot;#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50010"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
      '</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
  }
  function drawingXml(items) { // items: [{c1,r1,c2,r2}] índices base 0
    var a = items.map(function (it, i) {
      return '<xdr:twoCellAnchor><xdr:from><xdr:col>' + it.c1 + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + it.r1 + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>' + it.c2 + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + it.r2 + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>' +
        '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (i + 2) + '" name="Grafica ' + (i + 1) + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + (i + 1) + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + a + '</xdr:wsDr>';
  }

  async function injectCharts(buf, plan) { // plan: [{sheetFile:'sheet1.xml', items:[{pos, xml}]}]
    var zip = await JSZip.loadAsync(buf);
    var ct = await zip.file('[Content_Types].xml').async('string');
    var chartN = 0, drawN = 0, add = '';
    for (var p = 0; p < plan.length; p++) {
      var pl = plan[p]; drawN++;
      var sheetPath = 'xl/worksheets/' + pl.sheetFile;
      var relsPath = 'xl/worksheets/_rels/' + pl.sheetFile + '.rels';
      var sx = await zip.file(sheetPath).async('string');
      // relación hoja -> dibujo
      var rels = zip.file(relsPath) ? await zip.file(relsPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
      rels = rels.replace('</Relationships>', '<Relationship Id="rIdDrw' + drawN + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + drawN + '.xml"/></Relationships>');
      zip.file(relsPath, rels);
      var tag = '<drawing r:id="rIdDrw' + drawN + '"/>';
      var m = sx.match(/<(legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)[ >\/]/);
      if (m) sx = sx.replace(m[0], tag + m[0]); else sx = sx.replace('</worksheet>', tag + '</worksheet>');
      if (sx.indexOf('xmlns:r=') < 0) sx = sx.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
      zip.file(sheetPath, sx);
      // dibujo y gráficas
      var drels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
      pl.items.forEach(function (it, i) {
        chartN++;
        zip.file('xl/charts/chart' + chartN + '.xml', it.xml);
        drels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + chartN + '.xml"/>';
        add += '<Override PartName="/xl/charts/chart' + chartN + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';
      });
      drels += '</Relationships>';
      zip.file('xl/drawings/drawing' + drawN + '.xml', drawingXml(pl.items.map(function (i) { return i.pos; })));
      zip.file('xl/drawings/_rels/drawing' + drawN + '.xml.rels', drels);
      add += '<Override PartName="/xl/drawings/drawing' + drawN + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
    }
    ct = ct.replace('</Types>', add + '</Types>');
    zip.file('[Content_Types].xml', ct);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /* ---------- construcción del libro ---------- */
  async function build(ctx) {
    var S = ctx.S, R = ctx.R, RA = ctx.RA, RB = ctx.RB, RC = ctx.RC, AGES = ctx.AGES, REINT = ctx.REINT, E = ctx.E;
    var c = S.cfg, p = R.params, l = R.ley73, l97 = R.ley97;
    var hoyTxt = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
    var modoTxt = { trabajar: 'Sigo trabajando hasta pensionarme', baja: 'Baja del trabajo sin cotizar', m40: 'Baja y continuación voluntaria (Modalidad 40)' }[c.modo];
    var wb = new ExcelJS.Workbook();
    wb.creator = 'Pensión Dany'; wb.created = new Date();
    var plan = []; // gráficas por hoja

    /* ===== Hoja 1: Dashboard ===== */
    var d = wb.addWorksheet('Dashboard', { properties: { tabColor: { argb: COL.teal } } });
    setup(d, true); colw(d, [2, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 2]);
    title(d, 'ESTUDIO DE PENSIÓN IMSS · ' + (c.nombre || ''), 'NSS ' + c.nss + '  ·  CURP ' + c.curp + '  ·  Generado el ' + hoyTxt + '  ·  Escenario: ' + modoTxt, 'M');
    tile(d, 5, 2, 4, 'PENSIÓN MENSUAL LEY 73', l.pensionMensual, 'a los ' + R.edadRetiro + ' años · desde ' + dt(R.fechaPension).toLocaleDateString('es-MX', { timeZone: 'UTC' }), MXN, COL.light);
    tile(d, 5, 5, 7, 'TASA DE REEMPLAZO', l.tasaReemplazo, 'pensión / salario promedio', PCT2);
    tile(d, 5, 8, 10, 'SEMANAS AL PENSIONARTE', R.semanasFinal, 'hoy: ' + R.semanasReconocidas + ' reconocidas', '#,##0');
    tile(d, 5, 11, 13, 'AGUINALDO ANUAL', l.aguinaldo, '1 mensualidad base (noviembre)', MXN);
    tile(d, 9, 2, 4, 'SALARIO PROMEDIO 250 SEM.', R.promedioDiario, 'diario, base de la pensión', MXN);
    tile(d, 9, 5, 7, '% CUANTÍA TOTAL', l.pctTotal / 100, 'cuantía + incrementos', PCT2);
    tile(d, 9, 8, 10, 'AFORE PROYECTADA', l97.saldoProyectado, 'se entrega en 1 exhibición (Ley 73)', MXN0);
    tile(d, 9, 11, 13, 'PENSIÓN LEY 97 (SOLO AFORE)', l97.pensionMensual, 'retiro programado ' + l97.anosPago + ' años', MXN, COL.amberL);
    sect(d, 13, 'Gráficas', 2, 13);
    // filas 14-31 reservadas para gráficas
    var r0 = 33;
    sect(d, r0, 'Requisitos y avisos', 2, 13);
    var reqs = [
      [R.semanasFinal >= 500, 'Semanas: ' + R.semanasFinal + ' al pensionarte (mínimo 500 para Ley 73).'],
      [c.edadRetiro >= 60, 'Edad: ' + c.edadRetiro + ' años (cesantía en edad avanzada desde 60; vejez a los 65).'],
      [c.modo !== 'trabajar', c.modo === 'trabajar' ? 'Debes estar dado de baja del régimen obligatorio al solicitar la pensión.' : 'Baja del régimen obligatorio registrada para el ' + c.fechaBaja + '.']
    ];
    if (R.conservacion) reqs.push([R.conservacion.cubreFechaPension, 'Conservación de derechos: ' + R.conservacion.semanas + ' semanas (¼ de las cotizadas), ~' + R.conservacion.mesesCons + ' meses.']);
    if (l.topeAplicado) reqs.push([true, 'La pensión topó en el 100 % del salario promedio' + (p.aplicarFoxAlTope ? ' × 1.11' : '') + '.']);
    if (REINT && REINT.rec) reqs.push([false, 'Si recuperas ' + REINT.rec + ' semanas descontadas tu pensión sube de $' + l.pensionMensual.toFixed(2) + ' a $' + REINT.ley73.pensionMensual.toFixed(2) + ' al mes (hoja "Recuperar semanas").']);
    if (c.modo === 'm40' && R.m40) R.m40.avisos.forEach(function (a) { reqs.push([false, a]); });
    reqs.forEach(function (q, i) {
      var r = r0 + 1 + i; d.mergeCells(r, 2, r, 13);
      var x = d.getCell(r, 2); x.value = (q[0] ? '✔  ' : '⚠  ') + q[1];
      sty(x, { fill: q[0] ? COL.ok : COL.amberL, al: { horizontal: 'left', indent: 1, wrapText: true }, font: { size: 10.5 } });
    });
    var rn = r0 + reqs.length + 2;
    d.mergeCells(rn, 2, rn + 1, 13);
    var nt = d.getCell(rn, 2); nt.value = 'Estimación informativa elaborada con tus datos y los valores oficiales vigentes (UMA 2026 $' + p.uma2026 + ', salario mínimo $' + p.smg2026 + '). El monto real lo determina el IMSS al resolver tu solicitud. Valores futuros (UMA, salario mínimo, tu salario) son supuestos editables en la app.';
    sty(nt, { font: { size: 9, italic: true, color: { argb: COL.mut } }, al: { wrapText: true, vertical: 'top', horizontal: 'left' } });

    /* ===== Hoja: Datos ===== */
    var ds = wb.addWorksheet('Datos y supuestos'); setup(ds, false); colw(ds, [2, 46, 26, 46]);
    title(ds, 'Datos y supuestos', 'Todo lo que capturaste en la app. Cámbialo en la app y vuelve a descargar.', 'D');
    var rows = [
      ['TRABAJADOR'], ['Nombre', c.nombre], ['NSS', c.nss], ['CURP', c.curp], ['Fecha de nacimiento', dt(R.nacimiento), DATE], ['Edad actual', R.edadActual + ' años'],
      ['SEMANAS (constancia IMSS del ' + c.fechaConstancia + ')'], ['Semanas cotizadas', c.semanasBrutas, '#,##0'], ['Semanas descontadas (retiro Afore)', c.semanasDescontadas, '#,##0'], ['Semanas reintegradas', c.semanasReintegradas, '#,##0'], ['Semanas reconocidas hoy', R.semanasReconocidas, '#,##0'], ['Semanas al pensionarte', R.semanasFinal, '#,##0'],
      ['RETIRO'], ['Edad de retiro', c.edadRetiro + ' años'], ['Fecha de pensión', dt(R.fechaPension), DATE], ['Escenario', modoTxt],
      ['SALARIO'], ['SBC diario futuro', c.sbcFuturo, MXN], ['Aumento anual de salario', (c.aumentoSalarioAnual || 0) / 100, PCT2], ['Salario promedio 250 semanas usado', R.promedioDiario, MXN],
      ['FAMILIA'], ['Esposa o concubina', c.familia.esposa ? 'Sí (+15 %)' : 'No'], ['Hijos que dependen', c.familia.hijos], ['Padres dependientes', c.familia.padres],
      ['VALORES OFICIALES Y SUPUESTOS'], ['UMA 2026 (desde 1-feb-2026)', p.uma2026, MXN], ['Aumento anual supuesto de la UMA', p.umaCrecimiento / 100, PCT2], ['UMA proyectada al pensionarte', l.uma, MXN], ['Salario mínimo 2026', p.smg2026, MXN], ['Salario mínimo 2027 (estimado)', p.smg2027, MXN], ['Factor 11 % (Fox)', p.factorFox, '0.00'], ['Tope de SBC (veces UMA)', p.topeUMA, '0']
    ];
    var rr = 5;
    rows.forEach(function (r) {
      if (r.length === 1) { sect(ds, rr, r[0], 2, 4); } else { cell(ds, rr, 2, r[0], null, { font: { color: { argb: COL.mut } } }); cell(ds, rr, 3, r[1], r[2] || null, { al: { horizontal: 'right' } }); cell(ds, rr, 4, '', null); }
      rr++;
    });

    /* ===== Hoja: Cálculo Ley 73 (con fórmulas) ===== */
    var cs = wb.addWorksheet('Cálculo Ley 73'); setup(cs, false); colw(cs, [2, 52, 20, 58]);
    title(cs, 'Cálculo paso a paso · Ley 73', 'Fórmulas vivas: puedes cambiar las celdas en azul y el resultado se recalcula.', 'D');
    var steps = [
      // [etiqueta, valor|fórmula, formato, nota, input?]
      ['Salario promedio de las últimas 250 semanas (diario)', R.promedioDiario, MXN, 'De tu historial de cotización', true],
      ['UMA al pensionarte', l.uma, MXN, 'UMA 2026 proyectada con el aumento anual supuesto', true],
      ['Veces UMA (grupo salarial)', { f: 'C5/C6', r: l.vsm }, '0.0000', 'Salario promedio ÷ UMA'],
      ['Grupo del Art. 167', l.grupo.etiqueta, null, 'Tabla en la hoja "Tabla Art 167"'],
      ['Cuantía básica', l.pctCuantia / 100, PCT2, 'Según el grupo salarial', true],
      ['Incremento anual por cada 52 semanas', l.grupo.incremento / 100, PCT3, 'Según el grupo salarial', true],
      ['Semanas reconocidas al pensionarte', l.semanas, '#,##0', 'Constancia + las que cotices hasta pensionarte', true],
      ['Años de incremento', l.inc.anios, '0.0', 'Semanas sobre 500 ÷ 52; fracción 13-26 sem = ½ año, más de 26 = 1 año', true],
      ['% de incremento', { f: 'C10*C12', r: l.pctIncremento / 100 }, PCT3, 'Incremento anual × años'],
      ['% TOTAL de cuantía', { f: 'C9+C13', r: l.pctTotal / 100 }, PCT3, 'Cuantía básica + incrementos'],
      ['Salario diario con cuantía', { f: 'C5*C14', r: l.salConCuantia }, MXN, ''],
      ['Cuantía anual (× 365 días)', { f: 'C15*365', r: l.anual }, MXN, ''],
      ['Cuantía mensual (÷ 12)', { f: 'C16/12', r: l.mensual }, MXN, ''],
      ['Factor de actualización 11 % (Fox)', p.factorFox, '0.00', 'Decreto 2001', true],
      ['Pensión mensual actualizada (100 %)', { f: 'C17*C18', r: l.actualizada }, MXN, ''],
      ['Factor de edad (' + c.edadRetiro + ' años)', l.factorEdad, '0%', '60=75 %, 61=80 %, 62=85 %, 63=90 %, 64=95 %, 65=100 %', true],
      ['Pensión base', { f: 'C19*C20', r: l.pensionBase }, MXN, 'Es la base del aguinaldo'],
      ['% de asignaciones familiares', l.asig.pct / 100, '0%', l.asig.detalle.map(function (x) { return x[0] + ' ' + x[1] + '%'; }).join(' · ') || '—', true],
      ['Asignaciones familiares', { f: 'C21*C22', r: l.asig.monto }, MXN, ''],
      ['Pensión con asignaciones', { f: 'C21+C23', r: l.bruta }, MXN, ''],
      ['Tope: 100 % del salario promedio mensual' + (p.aplicarFoxAlTope ? ' × 1.11' : ''), { f: p.aplicarFoxAlTope ? 'C5*365/12*C18' : 'C5*365/12', r: l.tope }, MXN, 'Art. 168-169'],
      ['Salario mínimo general del año de pensión', l.smg, MXN, 'Para la pensión mínima garantizada', true],
      ['Pensión mínima garantizada', { f: 'C26*365/12*C18', r: l.minima }, MXN, '1 salario mínimo × 1.11'],
      ['PENSIÓN MENSUAL ESTIMADA', { f: 'MAX(MIN(C24,C25),C27)', r: l.pensionMensual }, MXN, 'Resultado final', 'tot'],
      ['Aguinaldo anual (1 mensualidad base)', { f: 'C21', r: l.aguinaldo }, MXN, 'Se paga en noviembre'],
      ['Tasa de reemplazo', { f: 'C28/(C5*365/12)', r: l.tasaReemplazo }, PCT2, 'Pensión ÷ salario promedio mensual']
    ];
    head(cs, 4, ['Concepto', 'Valor', 'Nota'], 2);
    steps.forEach(function (s, i) {
      var r = 5 + i;
      cell(cs, r, 2, s[0], null, { font: { bold: s[4] === 'tot' } });
      var v = s[1], cc = cs.getCell(r, 3);
      cc.value = (v && typeof v === 'object' && v.f) ? { formula: v.f, result: v.r } : v;
      sty(cc, { bd: true, nf: s[2] || undefined, al: { horizontal: 'right' }, font: { bold: s[4] === 'tot', color: { argb: s[4] === true ? 'FF1D4ED8' : COL.txt } } });
      if (s[4] === 'tot') { [2, 3, 4].forEach(function (k) { cs.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COL.light } }; }); }
      cell(cs, r, 4, s[3] || '', null, { font: { size: 9.5, color: { argb: COL.mut } }, al: { wrapText: true, horizontal: 'left' } });
    });

    /* ===== Hoja: Proyección por edad ===== */
    var ps = wb.addWorksheet('Proyección'); setup(ps, true); colw(ps, [2, 11, 13, 11, 14, 12, 15, 15, 17, 11, 17]);
    title(ps, 'Pensión según la edad en que te retires', 'Escenario: ' + modoTxt + '. Mismos datos de la app; cambia solo la edad.', 'K');
    head(ps, 4, ['Edad', 'Fecha', 'Semanas', 'Prom. 250 sem.', '% cuantía', 'Pensión base', 'Asignaciones', 'Pensión Ley 73', '% del sueldo', 'Pensión Ley 97'], 2);
    AGES.forEach(function (a, i) {
      var r = 5 + i, hl = a.edad === c.edadRetiro ? COL.light : null, o = hl ? { fill: hl } : {};
      cell(ps, r, 2, a.edad + ' años', null, Object.assign({ al: { horizontal: 'center' } }, o)); cell(ps, r, 3, dt(a.fecha), DATE, o); cell(ps, r, 4, a.semanas, '#,##0', o); cell(ps, r, 5, a.promedio, MXN, o); cell(ps, r, 6, a.pctTotal / 100, PCT2, o);
      cell(ps, r, 7, a.base, MXN, o); cell(ps, r, 8, a.asig, MXN, o); cell(ps, r, 9, a.pension, MXN, Object.assign({ font: { bold: true } }, o)); cell(ps, r, 10, a.tasa, '0%', o); cell(ps, r, 11, a.ley97, MXN, o);
    });
    var pcat = AGES.map(function (a) { return a.edad + ' años'; });
    plan.push({ ws: d, items: [{
      pos: { c1: 1, r1: 13, c2: 7, r2: 31 }, xml: chartXml({ title: 'Pensión mensual según la edad de retiro', catRef: "'Proyección'!$B$5:$B$10", cats: pcat, series: [
        { name: 'Pensión Ley 73', nameRef: "'Proyección'!$I$4", valRef: "'Proyección'!$I$5:$I$10", vals: AGES.map(function (a) { return a.pension; }), color: '0F766E' },
        { name: 'Pensión Ley 97', nameRef: "'Proyección'!$K$4", valRef: "'Proyección'!$K$5:$K$10", vals: AGES.map(function (a) { return a.ley97; }), color: 'D97706' }] })
    }] });

    /* ===== Hoja: Comparativo ===== */
    var cp = wb.addWorksheet('Comparativo'); setup(cp, true); colw(cp, [2, 34, 11, 16, 12, 18, 18, 18]);
    title(cp, 'Comparativo de escenarios · retiro a los ' + R.edadRetiro + ' años', 'Qué pasa si sigues trabajando, te dan de baja o continúas en Modalidad 40.', 'H');
    head(cp, 4, ['Escenario', 'Semanas', 'Prom. 250 sem.', '% cuantía', 'Pensión Ley 73', 'Pensión Ley 97', 'Afore proyectada'], 2);
    var scs = [['Sigo trabajando', RA], ['Baja sin cotizar', RB], ['Baja + Modalidad 40', RC]];
    scs.forEach(function (x, i) {
      var r = 5 + i, o = x[1].modo === c.modo ? { fill: COL.light } : {};
      cell(cp, r, 2, x[0], null, o); cell(cp, r, 3, x[1].semanasFinal, '#,##0', o); cell(cp, r, 4, x[1].promedioDiario, MXN, o); cell(cp, r, 5, x[1].ley73.pctTotal / 100, PCT2, o); cell(cp, r, 6, x[1].ley73.pensionMensual, MXN, Object.assign({ font: { bold: true } }, o)); cell(cp, r, 7, x[1].ley97.pensionMensual, MXN, o); cell(cp, r, 8, x[1].ley97.saldoProyectado, MXN0, o);
    });
    cell(cp, 9, 2, 'Diferencia Mod. 40 vs baja sin cotizar', null, { font: { bold: true } }); cp.getCell(9, 6).value = { formula: 'F7-F6', result: RC.ley73.pensionMensual - RB.ley73.pensionMensual }; sty(cp.getCell(9, 6), { nf: MXN, bd: true, font: { bold: true } });
    cell(cp, 10, 2, 'Diferencia Mod. 40 vs seguir trabajando', null, { font: { bold: true } }); cp.getCell(10, 6).value = { formula: 'F7-F5', result: RC.ley73.pensionMensual - RA.ley73.pensionMensual }; sty(cp.getCell(10, 6), { nf: MXN, bd: true, font: { bold: true } });
    cp.mergeCells('B12:H13'); put(cp, 'B12', 'La comparación con "seguir trabajando" no incluye el sueldo que dejarías de ganar al darte de baja. Ley 73: la Afore se entrega en una sola exhibición además de la pensión. Ley 97: la pensión sale solo de la Afore.', { font: { size: 9.5, italic: true, color: { argb: COL.mut } }, al: { wrapText: true, vertical: 'top' } });
    plan.push({ ws: d, items: [{
      pos: { c1: 7, r1: 13, c2: 13, r2: 31 }, xml: chartXml({ title: 'Comparativo de escenarios (mensual)', catRef: "'Comparativo'!$B$5:$B$7", cats: scs.map(function (x) { return x[0]; }), series: [
        { name: 'Pensión Ley 73', nameRef: "'Comparativo'!$F$4", valRef: "'Comparativo'!$F$5:$F$7", vals: scs.map(function (x) { return x[1].ley73.pensionMensual; }), color: '0F766E' },
        { name: 'Pensión Ley 97', nameRef: "'Comparativo'!$G$4", valRef: "'Comparativo'!$G$5:$G$7", vals: scs.map(function (x) { return x[1].ley97.pensionMensual; }), color: 'D97706' }] })
    }] });

    /* ===== Hoja: Modalidad 40 ===== */
    var ms = wb.addWorksheet('Modalidad 40'); setup(ms, false); colw(ms, [2, 30, 14, 12, 14, 18, 18]);
    var m = RC.m40;
    title(ms, 'Modalidad 40 · continuación voluntaria', 'Simulación con tus datos de la pestaña Modalidad (regla: ' + (c.m40.regla === 'nueva' ? 'nueva, último salario + 1 UMA' : 'anterior, hasta 25 UMA') + ').', 'G');
    var mi = [['Inicia', dt(m.inicio), DATE], ['Meses pagando', m.meses, '0'], ['Salario diario M40', m.sbc, MXN], ['Equivale a (UMAs)', m.umas, '0.00'], ['Último salario registrado', m.ultimoSBC, MXN], ['Salario mínimo permitido', m.minSBC, MXN], ['Salario máximo permitido', m.maxSBC, MXN], ['Semanas que suma', m.semanas, '0']];
    mi.forEach(function (x, i) { cell(ms, 4 + i, 2, x[0], null, { font: { color: { argb: COL.mut } } }); cell(ms, 4 + i, 3, x[1], x[2], { al: { horizontal: 'right' } }); });
    head(ms, 13, ['Mes', 'Días', 'Tasa', 'Cuota mensual', 'Acumulado'], 2);
    m.calendario.forEach(function (f, i) {
      var r = 14 + i;
      cell(ms, r, 2, MES[f.mes] + ' ' + f.anio); cell(ms, r, 3, f.dias, '0'); cell(ms, r, 4, f.tasa / 100, PCT3);
      var cc = ms.getCell(r, 5); cc.value = { formula: 'C4*0+$C$6*C' + r + '*D' + r, result: f.cuota }; sty(cc, { nf: MXN, bd: true, al: { horizontal: 'right' } });
      var ca = ms.getCell(r, 6); ca.value = { formula: i === 0 ? 'E' + r : 'F' + (r - 1) + '+E' + r, result: f.acumulado }; sty(ca, { nf: MXN, bd: true, al: { horizontal: 'right' } });
    });
    var rl = 14 + m.calendario.length;
    cell(ms, rl, 2, 'COSTO TOTAL', null, { font: { bold: true }, fill: COL.light }); cell(ms, rl, 3, '', null, { fill: COL.light }); cell(ms, rl, 4, '', null, { fill: COL.light });
    var ct = ms.getCell(rl, 5); ct.value = m.calendario.length ? { formula: 'SUM(E14:E' + (rl - 1) + ')', result: m.costoTotal } : 0; sty(ct, { nf: MXN, bd: true, font: { bold: true }, fill: COL.light });
    cell(ms, rl, 6, '', null, { fill: COL.light });
    var dB = RC.ley73.pensionMensual - RB.ley73.pensionMensual;
    var ef = rl + 2; sect(ms, ef, 'Efecto en tu pensión y recuperación de la inversión', 2, 7);
    cell(ms, ef + 1, 2, 'Pensión baja sin cotizar'); cell(ms, ef + 1, 3, RB.ley73.pensionMensual, MXN);
    cell(ms, ef + 2, 2, 'Pensión con Modalidad 40'); cell(ms, ef + 2, 3, RC.ley73.pensionMensual, MXN);
    cell(ms, ef + 3, 2, 'Aumento mensual', null, { font: { bold: true } }); var ca1 = ms.getCell(ef + 3, 3); ca1.value = { formula: 'C' + (ef + 2) + '-C' + (ef + 1), result: dB }; sty(ca1, { nf: MXN, bd: true, font: { bold: true } });
    cell(ms, ef + 4, 2, 'Meses de pensión para recuperar el costo', null, { font: { bold: true } }); var ca2 = ms.getCell(ef + 4, 3); ca2.value = { formula: 'IF(C' + (ef + 3) + '>0,E' + rl + '/C' + (ef + 3) + ',0)', result: dB > 0 ? m.costoTotal / dB : 0 }; sty(ca2, { nf: '0.0', bd: true, font: { bold: true } });
    cell(ms, ef + 5, 2, 'Años equivalentes'); var ca3 = ms.getCell(ef + 5, 3); ca3.value = { formula: 'C' + (ef + 4) + '/12', result: dB > 0 ? m.costoTotal / dB / 12 : 0 }; sty(ca3, { nf: '0.0', bd: true });
    ms.mergeCells(ef + 7, 2, ef + 9, 7);
    put(ms, 'B' + (ef + 7), 'La Modalidad 40 requiere estar dado de baja del régimen obligatorio y se contrata solo en línea, sin pagos retroactivos. Las cuotas suben cada año hasta 18.8 % en 2030. Acuerdo ACDO.AS2.HCT.101026/302.P.DG (DOF 21-oct-2026): medida temporal que el IMSS revisará; confirma la regla vigente antes de contratar.', { font: { size: 9.5, italic: true, color: { argb: COL.mut } }, al: { wrapText: true, vertical: 'top' } });
    // gráfica de cuotas por mes (hoja M40)
    if (m.calendario.length > 0) {
      var last = 13 + m.calendario.length;
      plan.push({ ws: ms, items: [{ pos: { c1: 7, r1: 3, c2: 15, r2: 20 }, xml: chartXml({ title: 'Cuota mensual de Modalidad 40', catRef: "'Modalidad 40'!$B$14:$B$" + last, cats: m.calendario.map(function (f) { return MES[f.mes] + ' ' + f.anio; }), series: [{ name: 'Cuota mensual', nameRef: "'Modalidad 40'!$E$13", valRef: "'Modalidad 40'!$E$14:$E$" + last, vals: m.calendario.map(function (f) { return f.cuota; }), color: 'D97706' }] }) }] });
    }

    /* ===== Hoja: Recuperar semanas ===== */
    var rs = wb.addWorksheet('Recuperar semanas'); setup(rs, false); colw(rs, [2, 54, 20, 52]);
    title(rs, 'Recuperar semanas descontadas · Art. 198 LSS', 'La restitución es proporcional al dinero que reintegras a tu Afore. Cambia las celdas azules.', 'D');
    var pend = c.semanasDescontadas - c.semanasReintegradas, rec = REINT ? REINT.rec : 0, cr = E.costoReintegro(c.reint.monto, c.semanasDescontadas, rec);
    var gain = REINT ? REINT.ley73.pensionMensual - l.pensionMensual : 0;
    var rsr = [
      ['Semanas descontadas por retiro de Afore', c.semanasDescontadas, '0', 'De tu constancia IMSS', true],
      ['Monto que retiraste por desempleo', c.reint.monto, MXN, 'Pídelo a tu Afore (capturado en la app)', true],
      ['Valor de cada semana', { f: 'IF(C5>0,C6/C5,0)', r: cr.valorSemana }, MXN, 'Monto retirado ÷ semanas descontadas (Art. 198)'],
      ['Semanas que quieres recuperar', rec, '0', 'Hasta las descontadas pendientes', true],
      ['COSTO DE RECUPERARLAS', { f: 'C7*C8', r: cr.costo }, MXN, 'Dinero que reintegras a tu cuenta de Afore', 'tot'],
      ['Pensión actual', l.pensionMensual, MXN, 'Sin recuperar semanas'],
      ['Pensión recuperando esas semanas', REINT ? REINT.ley73.pensionMensual : l.pensionMensual, MXN, 'Cálculo completo de la app'],
      ['Aumento mensual de pensión', { f: 'C11-C10', r: gain }, MXN, ''],
      ['Meses de pensión para recuperar el costo', { f: 'IF(C12>0,C9/C12,0)', r: gain > 0 ? cr.costo / gain : 0 }, '0.0', 'Si consideras el dinero como gasto'],
      ['Aumento anual de pensión (12 meses + aguinaldo)', { f: 'C12*13', r: gain * 13 }, MXN, 'Aproximado']
    ];
    head(rs, 4, ['Concepto', 'Valor', 'Nota'], 2);
    rsr.forEach(function (s, i) {
      var r = 5 + i; cell(rs, r, 2, s[0], null, { font: { bold: s[4] === 'tot' } });
      var v = s[1], cc = rs.getCell(r, 3); cc.value = (v && typeof v === 'object' && v.f) ? { formula: v.f, result: v.r } : v;
      sty(cc, { bd: true, nf: s[2], al: { horizontal: 'right' }, font: { bold: s[4] === 'tot', color: { argb: s[4] === true ? 'FF1D4ED8' : COL.txt } } });
      if (s[4] === 'tot') [2, 3, 4].forEach(function (k) { rs.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COL.light } }; });
      cell(rs, r, 4, s[3], null, { font: { size: 9.5, color: { argb: COL.mut } }, al: { wrapText: true, horizontal: 'left' } });
    });
    rs.mergeCells('B17:D20');
    put(rs, 'B17', 'Art. 198 LSS: el retiro por desempleo disminuye las semanas en proporción al monto retirado (monto retirado ÷ [saldo de la cuenta ÷ semanas cotizadas]). Si reintegras total o parcialmente el dinero, recuperas las semanas en la misma proporción, conforme a las disposiciones de la CONSAR. Ese dinero regresa a tu cuenta individual; con Ley 73 te la entregan en una sola exhibición al pensionarte, así que el costo real es la liquidez y lo que ganaría en otra inversión. Tu Afore te indica el monto exacto a reintegrar.', { font: { size: 9.5, italic: true, color: { argb: COL.mut } }, al: { wrapText: true, vertical: 'top' } });

    /* ===== Hoja: Ley 97 ===== */
    var ls = wb.addWorksheet('Ley 97'); setup(ls, false); colw(ls, [2, 52, 20, 48]);
    title(ls, 'Ley 97 · pensión desde tu Afore', 'Estimación con retiro programado; la pensión garantizada se compara si la capturas.', 'D');
    var a97 = [
      ['Saldo actual de la Afore', c.afore.saldo, MXN, 'Estado de cuenta'], ['Rendimiento anual supuesto', c.afore.rendimiento / 100, PCT2, ''], ['Aportación mensual mientras cotizas', l97.aportMensual, MXN, c.afore.aportacionPct + ' % del salario promedio'],
      ['Meses hasta pensionarte', l97.mesesTotal, '0', ''], ['Meses cotizando', l97.mesesTrabajo, '0', ''], ['SALDO AL PENSIONARTE', l97.saldoProyectado, MXN, 'Proyección'],
      ['Años que durará la pensión', l97.anosPago, '0', 'Supuesto editable'], ['Rendimiento durante el retiro', c.afore.rendimientoRetiro / 100, PCT2, ''], ['Retiro programado mensual', l97.retiroProgramado, MXN, 'Anualidad del saldo'],
      ['Semanas requeridas en ' + new Date(R.fechaPension).getUTCFullYear(), l97.semanasRequeridas, '0', 'Reforma DOF 16-dic-2020: +25 por año hasta 1,000 en 2031'], ['Semanas al pensionarte', R.semanasFinal, '#,##0', l97.cumpleSemanas ? 'Cumples' : 'No cumples'],
      ['Pensión garantizada capturada', l97.pmg, MXN, 'Tabla Art. 170 (0 = no capturada)'], ['PENSIÓN MENSUAL LEY 97', l97.pensionMensual, MXN, l97.usaPMG ? 'Se aplica la pensión garantizada' : 'Retiro programado'],
      ['Pensión mensual Ley 73 (para comparar)', l.pensionMensual, MXN, 'Más tu Afore en una exhibición']
    ];
    head(ls, 4, ['Concepto', 'Valor', 'Nota'], 2);
    a97.forEach(function (s, i) {
      var r = 5 + i, tot = /^(SALDO|PENSIÓN MENSUAL LEY)/.test(s[0]); cell(ls, r, 2, s[0], null, { font: { bold: tot } }); cell(ls, r, 3, s[1], s[2], { font: { bold: tot } }); cell(ls, r, 4, s[3], null, { font: { size: 9.5, color: { argb: COL.mut } } });
      if (tot) [2, 3, 4].forEach(function (k) { ls.getCell(r, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COL.light } }; });
    });

    /* ===== Hoja: Historial ===== */
    var hs = wb.addWorksheet('Historial salarios'); setup(hs, false); colw(hs, [2, 16, 16, 4, 16, 16, 12, 16]);
    title(hs, 'Historial de salarios (SBC diario)', 'Izquierda: tus movimientos. Derecha: periodos que entran en el promedio de las últimas 250 semanas.', 'I');
    head(hs, 4, ['Desde', 'SBC diario'], 2); head(hs, 4, ['Periodo desde', 'hasta', 'Días', 'SBC diario'], 5);
    var hist = c.historial.slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    hist.forEach(function (h, i) { cell(hs, 5 + i, 2, dt(E.parse(h.fecha)), DATE); cell(hs, 5 + i, 3, +h.sbc, MXN); });
    R.promedio.usados.forEach(function (u, i) { cell(hs, 5 + i, 5, dt(E.parse(u.ini)), DATE); cell(hs, 5 + i, 6, dt(E.parse(u.fin)), DATE); cell(hs, 5 + i, 7, u.dias, '0'); cell(hs, 5 + i, 8, u.sbc, MXN); });
    var ru = 6 + R.promedio.usados.length;
    cell(hs, ru, 5, 'Promedio ponderado', null, { font: { bold: true }, fill: COL.light }); cell(hs, ru, 6, '', null, { fill: COL.light });
    var gsum = hs.getCell(ru, 7); gsum.value = { formula: 'SUM(G5:G' + (ru - 1) + ')', result: R.promedio.dias }; sty(gsum, { bd: true, nf: '0', font: { bold: true }, fill: COL.light });
    var gav = hs.getCell(ru, 8); gav.value = { formula: 'SUMPRODUCT(G5:G' + (ru - 1) + ',H5:H' + (ru - 1) + ')/G' + ru, result: R.promedio.promedio }; sty(gav, { bd: true, nf: MXN, font: { bold: true }, fill: COL.light });

    /* ===== Hoja: Tabla Art 167 ===== */
    var ts = wb.addWorksheet('Tabla Art 167'); setup(ts, false); colw(ts, [2, 22, 18, 20]);
    title(ts, 'Tabla del Artículo 167 · Ley del Seguro Social 1973', 'Se resalta el grupo que te corresponde.', 'D');
    head(ts, 4, ['Veces UMA', 'Cuantía básica', 'Incremento anual'], 2);
    E.ART167.forEach(function (r, i) { var o = i === l.grupo.idx ? { fill: COL.light, font: { bold: true } } : {}; cell(ts, 5 + i, 2, E.ART167_LABELS[i], null, o); cell(ts, 5 + i, 3, r[1] / 100, PCT2, o); cell(ts, 5 + i, 4, r[2] / 100, PCT3, o); });

    /* ===== Hoja: Fundamento ===== */
    var fs = wb.addWorksheet('Fundamento'); setup(fs, false); colw(fs, [2, 120]);
    title(fs, 'Fundamento legal y avisos', '', 'B');
    var notes = [
      'Ley 73 (Ley del Seguro Social de 1973): cuantía básica e incrementos por salario promedio de 250 semanas (Art. 167); factor de edad 75-100 % (Art. 171); asignaciones familiares y ayuda asistencial (Art. 164); tope y pensión mínima (Art. 168-169). Requisitos: 500 semanas y 60 años (cesantía en edad avanzada) o 65 (vejez), con baja del régimen obligatorio.',
      'Factor 11 %: incremento del Decreto de 2001 que el IMSS aplica a las pensiones. Pensión mínima Ley 73 2026: $10,636.53 (1 salario mínimo × 1.11).',
      'Ley 97: semanas requeridas 875 (2026), 900 (2027), 925 (2028), 950 (2029), 975 (2030) y 1,000 (2031) conforme a la reforma publicada en el DOF el 16-dic-2020. Pensión garantizada 2026: de $3,540.56 a $11,128.01 según edad, semanas y salario (Art. 170).',
      'Modalidad 40: cuota 14.438 % (2026), 15.528 % (2027), 16.619 % (2028), 17.709 % (2029) y 18.8 % (2030) del salario elegido por los días del mes. Acuerdo ACDO.AS2.HCT.101026/302.P.DG (DOF 21-oct-2026, vigente desde el 22-oct-2026): para altas nuevas el salario es el último registrado al causar baja o hasta ese salario + 1 UMA, nunca menor al mínimo, sin pagos retroactivos. Es una medida temporal.',
      'Retiro por desempleo y semanas (Art. 198 LSS): las semanas se descuentan en proporción al monto retirado y se restituyen en la misma proporción al reintegrar los recursos.',
      'UMA 2026: $117.31 diaria (INEGI, vigente desde el 1-feb-2026). Salario mínimo general 2026: $315.04. El salario mínimo 2027 y la UMA futura son supuestos.',
      'Este documento es una estimación informativa. No sustituye la resolución del IMSS ni asesoría profesional; los resultados reales dependen de tu historial oficial y de las reglas vigentes al momento de tu solicitud.'
    ];
    notes.forEach(function (n, i) { var r = 5 + i; fs.getRow(r).height = 62; var x = fs.getCell(r, 2); x.value = n; sty(x, { al: { wrapText: true, vertical: 'top', horizontal: 'left' }, bd: true }); });

    // tarjetas de impresión y orden
    var buf = await wb.xlsx.writeBuffer();
    // determinar archivos de hoja
    var items = plan.map(function (pl) { return { sheetFile: 'sheet' + pl.ws.id + '.xml', items: pl.items }; });
    // agrupar por hoja (el dashboard recibe dos gráficas)
    var grouped = {};
    items.forEach(function (it) { if (!grouped[it.sheetFile]) grouped[it.sheetFile] = { sheetFile: it.sheetFile, items: [] }; grouped[it.sheetFile].items = grouped[it.sheetFile].items.concat(it.items); });
    return injectCharts(buf, Object.keys(grouped).map(function (k) { return grouped[k]; }));
  }

  window.PensionXlsx = { build: build };
})();
