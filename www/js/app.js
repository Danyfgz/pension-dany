(function () {
  'use strict';
  var E = window.PensionEngine;
  var KEY = 'pension_dany_v1';
  var view = document.getElementById('view');
  var nav = document.getElementById('nav');

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var UI_PARAMS = { uma2026: 117.31, umaCrecimiento: 4.0, smg2026: 315.04, smg2027: 346.54, smgCrecimiento: 8.0, factorFox: 1.11, aplicarFoxAlTope: true, topeUMA: 25, umaPorAnio: {} };

  function defaults() { return { cfg: clone(E.DEFAULT_CFG), params: clone(UI_PARAMS), regimen: 73, tab: 'resumen' }; }
  function load() {
    var d = defaults();
    try {
      var j = JSON.parse(localStorage.getItem(KEY));
      if (j && j.cfg) {
        d.cfg = Object.assign(d.cfg, j.cfg);
        d.cfg.familia = Object.assign({}, E.DEFAULT_CFG.familia, j.cfg.familia);
        d.cfg.m40 = Object.assign({}, E.DEFAULT_CFG.m40, j.cfg.m40);
        d.cfg.afore = Object.assign({}, E.DEFAULT_CFG.afore, j.cfg.afore);
        d.cfg.reint = Object.assign({}, E.DEFAULT_CFG.reint, j.cfg.reint);
        d.params = Object.assign(d.params, j.params || {});
        d.regimen = j.regimen || 73; d.tab = j.tab || 'resumen';
      }
    } catch (e) { }
    return d;
  }
  var S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }

  /* ---------- formato ---------- */
  function money(n, d) { if (n == null || isNaN(n)) return '—'; return '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function num(n, d) { return Number(n).toLocaleString('es-MX', { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 0 : d }); }
  function pct(n, d) { return Number(n).toLocaleString('es-MX', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }) + '%'; }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fdate(ms) { var d = new Date(ms); return d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()] + ' de ' + d.getUTCFullYear(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- cálculo ---------- */
  var R, RA, RB, RC, AGES, REINT;
  function scen(modo, mut) {
    var c = clone(S.cfg); c.modo = modo; if (mut) mut(c);
    return E.calcular(c, S.params);
  }
  function compute() {
    R = E.calcular(S.cfg, S.params);
    RA = scen('trabajar'); RB = scen('baja'); RC = scen('m40');
    AGES = E.proyeccionEdades(S.cfg, S.params);
    REINT = null;
    var pend = S.cfg.semanasDescontadas - S.cfg.semanasReintegradas;
    if (pend > 0) {
      var rec = Math.max(0, Math.min(S.cfg.reint.semanas, pend));
      REINT = scen(S.cfg.modo, function (c) { c.semanasReintegradas += rec; });
      REINT.rec = rec;
      REINT.costo = E.costoReintegro(S.cfg.reint.monto, S.cfg.semanasDescontadas, rec);
    }
  }

  /* ---------- helpers de formulario ---------- */
  function getP(path) { var o = S, k = path.split('.'); for (var i = 0; i < k.length; i++) { if (o == null) return undefined; o = o[k[i]]; } return o; }
  function setP(path, v) { var o = S, k = path.split('.'); for (var i = 0; i < k.length - 1; i++) o = o[k[i]]; o[k[k.length - 1]] = v; }
  function F(label, path, type, o) {
    o = o || {};
    var v = getP(path), h = '';
    if (type === 'bool') return '<label class="chk"><input type="checkbox" data-p="' + path + '" data-t="bool"' + (v ? ' checked' : '') + '>' + esc(label) + '</label>';
    h += '<label class="f"><span>' + esc(label) + '</span>';
    if (type === 'select') {
      h += '<select data-p="' + path + '" data-t="' + (o.num ? 'int' : 'text') + '">' + o.opts.map(function (x) { return '<option value="' + x[0] + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>';
    } else if (type === 'date') {
      h += '<input type="date" data-p="' + path + '" data-t="text" value="' + esc(v) + '">';
    } else if (type === 'text') {
      h += '<input type="text" data-p="' + path + '" data-t="text" value="' + esc(v) + '">';
    } else {
      h += '<input type="text" inputmode="' + (type === 'int' ? 'numeric' : 'decimal') + '" data-p="' + path + '" data-t="' + type + '" value="' + (v == null ? '' : v) + '">';
    }
    return h + (o.hint ? '<div class="note">' + o.hint + '</div>' : '') + '</label>';
  }

  /* ---------- gráfica de barras (SVG) ---------- */
  function bars(labels, series, o) {
    o = o || {}; var W = 640, H = 240, pl = 8, pr = 8, pt = 22, pb = 28;
    var max = 0; series.forEach(function (s) { s.v.forEach(function (x) { if (x > max) max = x; }); });
    if (max <= 0) max = 1; max *= 1.12;
    var n = labels.length, gw = (W - pl - pr) / n, bw = Math.min(46, gw / (series.length + 0.6));
    var svg = '<svg class="bars" viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    for (var g = 0; g <= 3; g++) { var y = pt + (H - pt - pb) * (1 - g / 3); svg += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#e2e8f0"/>'; }
    labels.forEach(function (lb, i) {
      var cx = pl + gw * i + gw / 2, x0 = cx - (series.length * bw) / 2;
      series.forEach(function (s, k) {
        var hgt = (H - pt - pb) * (s.v[i] / max), x = x0 + k * bw, y = H - pb - hgt;
        svg += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw - 3).toFixed(1) + '" height="' + hgt.toFixed(1) + '" rx="4" fill="' + s.c + '"/>';
        svg += '<text x="' + (x + (bw - 3) / 2).toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" font-size="11" text-anchor="middle" fill="#334155" font-weight="600">' + (o.k ? num(s.v[i] / 1000, 1) + 'k' : num(s.v[i], 0)) + '</text>';
      });
      svg += '<text x="' + cx + '" y="' + (H - 9) + '" font-size="12.5" text-anchor="middle" fill="#475569">' + esc(lb) + '</text>';
    });
    svg += '</svg><div class="leg">' + series.map(function (s) { return '<span><i style="background:' + s.c + '"></i>' + esc(s.n) + '</span>'; }).join('') + '</div>';
    return svg;
  }

  /* ---------- pestañas ---------- */
  var TABS = [['resumen', '📊', 'Resumen'], ['datos', '📝', 'Datos'], ['modalidad', '🔀', 'Modalidad'], ['ley97', '🏦', 'Ley 97'], ['comparar', '⚖️', 'Comparar'], ['mas', '⚙️', 'Más']];
  function renderNav() {
    nav.innerHTML = TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '"><span class="i">' + t[1] + '</span>' + t[2] + '</button>'; }).join('');
  }

  function modoLabel(m) { return { trabajar: 'Sigo trabajando hasta pensionarme', baja: 'Me dan de baja y ya no cotizo', m40: 'Me dan de baja y continúo en Modalidad 40' }[m]; }

  function tabResumen() {
    var l = R.ley73, l97 = R.ley97, c = S.cfg, h = '';
    var is73 = S.regimen === 73;
    h += '<div class="chips">' +
      '<button class="chip' + (is73 ? ' on' : '') + '" data-act="reg" data-v="73">Ley 73</button>' +
      '<button class="chip' + (!is73 ? ' on' : '') + '" data-act="reg" data-v="97">Ley 97 (Afore)</button></div>';
    h += '<div class="seg">' + ['trabajar', 'baja', 'm40'].map(function (m) { return '<button class="' + (c.modo === m ? 'on' : '') + '" data-act="modo" data-v="' + m + '">' + { trabajar: 'Sigo trabajando', baja: 'Baja sin cotizar', m40: 'Baja + Mod. 40' }[m] + '</button>'; }).join('') + '</div>';
    var main = is73 ? l.pensionMensual : l97.pensionMensual;
    h += '<div class="card hero"><div class="lbl">Pensión mensual estimada · ' + (is73 ? 'Ley 73' : 'Ley 97') + ' · a los ' + R.edadRetiro + ' años</div>' +
      '<div class="big">' + money(main) + '</div><div class="lbl">' + (is73 ? 'al mes, desde el ' + fdate(R.fechaPension) : 'al mes con retiro programado de ' + l97.anosPago + ' años') + '</div><div class="row">';
    if (is73) {
      h += '<div><span class="lbl">Tasa de reemplazo</span><b>' + pct(l.tasaReemplazo * 100, 1) + '</b></div>' +
        '<div><span class="lbl">Aguinaldo anual</span><b>' + money(l.aguinaldo, 0) + '</b></div>' +
        '<div><span class="lbl">Semanas al pensionarte</span><b>' + num(R.semanasFinal) + '</b></div>' +
        '<div><span class="lbl">Afore (1 sola exhibición)</span><b>' + money(l97.saldoProyectado, 0) + '</b></div>';
    } else {
      h += '<div><span class="lbl">Saldo Afore proyectado</span><b>' + money(l97.saldoProyectado, 0) + '</b></div>' +
        '<div><span class="lbl">Semanas requeridas</span><b>' + l97.semanasRequeridas + ' (' + (l97.cumpleSemanas ? 'cumples' : 'no cumples') + ')</b></div>' +
        '<div><span class="lbl">Ley 73 equivale a</span><b>' + money(l.pensionMensual, 0) + '</b></div>';
    }
    h += '</div></div>';

    // requisitos
    var reqs = [];
    reqs.push([R.semanasFinal >= 500, 'Semanas: ' + num(R.semanasFinal) + ' (mínimo 500 en Ley 73)']);
    reqs.push([c.edadRetiro >= 60, 'Edad: ' + c.edadRetiro + ' años (cesantía desde 60, vejez 65)']);
    reqs.push([c.modo !== 'trabajar', c.modo === 'trabajar' ? 'Al pensionarte debes estar dado de baja del régimen obligatorio (incluye la fecha de baja)' : 'Baja del régimen obligatorio: ' + c.fechaBaja]);
    if (R.conservacion) reqs.push([R.conservacion.cubreFechaPension, 'Conservación de derechos: ~' + R.conservacion.mesesCons + ' meses (¼ de tus semanas) ' + (R.conservacion.cubreFechaPension ? 'cubren hasta tu fecha de pensión' : 'NO alcanzan hasta tu fecha de pensión: vigencia hasta ' + fdate(R.conservacion.hasta))]);
    h += '<div class="card"><h2>Requisitos</h2>' + reqs.map(function (r) { return '<div class="alert ' + (r[0] ? 'ok' : 'warn') + '">' + (r[0] ? '✔ ' : '⚠ ') + esc(r[1]) + '</div>'; }).join('');
    if (c.modo === 'm40' && R.m40) R.m40.avisos.forEach(function (a) { h += '<div class="alert bad">⚠ ' + esc(a) + '</div>'; });
    if (is73 && l.topeAplicado) h += '<div class="alert info">La pensión topó en el 100 % de tu salario promedio' + (S.params.aplicarFoxAlTope ? ' (× 1.11)' : '') + '.</div>';
    if (is73 && l.minimaAplicada) h += '<div class="alert info">Aplica la pensión mínima garantizada (1 salario mínimo × 1.11).</div>';
    h += '</div>';

    if (REINT && is73) {
      var d = REINT.ley73.pensionMensual - l.pensionMensual, k = REINT.costo, pend = c.semanasDescontadas - c.semanasReintegradas;
      h += '<div class="card"><h2>💡 Recuperar semanas descontadas</h2><div class="alert info">Tu constancia descuenta <b>' + pend + ' semanas</b> por un retiro de Afore. Según el Art. 198 de la ley, las recuperas devolviendo el dinero a tu cuenta, en la misma proporción. Recuperando <b>' + REINT.rec + '</b>, tu pensión pasaría de <b>' + money(l.pensionMensual) + '</b> a <b>' + money(REINT.ley73.pensionMensual) + '</b> (' + (d >= 0 ? '+' : '') + money(d) + ' al mes).</div>';
      if (k.conocido) {
        h += '<div class="grid2"><div class="kpi"><div class="l">Cada semana cuesta</div><div class="v">' + money(k.valorSemana) + '</div></div><div class="kpi warn"><div class="l">Costo de recuperar ' + REINT.rec + ' sem.</div><div class="v">' + money(k.costo) + '</div></div>' +
          '<div class="kpi ok"><div class="l">Pensión extra al mes</div><div class="v">' + money(d) + '</div></div><div class="kpi"><div class="l">Se recupera en</div><div class="v">' + (d > 0 ? num(k.costo / d, 1) + ' meses' : '—') + '</div></div></div>' +
          '<div class="note">Además ese dinero no se pierde: regresa a tu cuenta de Afore, y con Ley 73 te la entregan en una sola exhibición al pensionarte. El costo real es lo que dejes de ganar usándolo en otra cosa.</div>';
      } else {
        h += '<div class="alert warn">Captura en <b>Datos</b> el monto que retiraste por desempleo (tu Afore te lo da) para calcular cuánto cuesta cada semana y el total a reintegrar.</div>';
      }
      h += '<button class="btn sec sm" data-act="reint">Aplicar a mis datos (+' + REINT.rec + ' semanas reintegradas)</button></div>';
    }

    h += '<div class="card"><h2>Pensión según la edad en que te retires</h2>' +
      bars(AGES.map(function (a) { return a.edad + ' años'; }), [{ n: 'Ley 73', c: '#0f766e', v: AGES.map(function (a) { return a.pension; }) }, { n: 'Ley 97 (solo Afore)', c: '#d97706', v: AGES.map(function (a) { return a.ley97; }) }], { k: true }) +
      '<div class="note">Escenario: ' + esc(modoLabel(c.modo)) + '. Cada año extra sube el % de edad y las semanas.</div></div>';

    h += '<div class="card"><h2>Descargar</h2><div class="grid2"><button class="btn" data-act="xlsx">⬇ Excel con dashboard</button><button class="btn sec" data-act="tab" data-v="comparar">Ver comparativo</button></div><div class="note">El Excel incluye resumen con gráficas, cálculo paso a paso, proyección por edad, Modalidad 40, Ley 97 y tu historial de salarios.</div></div>';
    h += '<div class="note" style="padding:0 6px 12px">Estimación informativa. El monto real lo determina el IMSS al resolver tu solicitud.</div>';
    return h;
  }

  function tabDatos() {
    var c = S.cfg, h = '';
    h += '<div class="card"><h2>Trabajador</h2>' + F('Nombre', 'cfg.nombre', 'text') + '<div class="grid2">' + F('NSS', 'cfg.nss', 'text') + F('CURP', 'cfg.curp', 'text') + '</div>' + F('Fecha de nacimiento', 'cfg.nacimiento', 'date') + '</div>';
    h += '<div class="card"><h2>Semanas cotizadas (constancia IMSS)</h2>' + F('Fecha de la constancia', 'cfg.fechaConstancia', 'date') +
      '<div class="grid3">' + F('Cotizadas', 'cfg.semanasBrutas', 'int') + F('Descontadas', 'cfg.semanasDescontadas', 'int') + F('Reintegradas', 'cfg.semanasReintegradas', 'int') + '</div>' +
      '<div class="kpi ok"><div class="l">Semanas reconocidas hoy</div><div class="v">' + num(R.semanasReconocidas) + '</div></div>' +
      '<h3>Recuperar semanas (Art. 198 LSS)</h3><div class="grid2">' + F('Monto que retiraste por desempleo ($)', 'cfg.reint.monto', 'num', { hint: 'Pídelo en tu Afore' }) + F('Semanas que quieres recuperar', 'cfg.reint.semanas', 'int') + '</div>' +
      '<div class="note">Las descontadas son las que el IMSS quitó por retiro de Afore por desempleo. Se recuperan reintegrando el dinero; cada semana vale monto retirado ÷ semanas descontadas.</div></div>';
    h += '<div class="card"><h2>Retiro</h2>' + F('Edad a la que te pensionas', 'cfg.edadRetiro', 'select', { num: true, opts: [[60, '60 años (75 %)'], [61, '61 años (80 %)'], [62, '62 años (85 %)'], [63, '63 años (90 %)'], [64, '64 años (95 %)'], [65, '65 años (100 %, vejez)']] }) +
      '<div class="kpi"><div class="l">Fecha en que cumples esa edad</div><div class="v">' + fdate(R.fechaPension) + '</div></div></div>';
    h += '<div class="card"><h2>Salario</h2>' + F('Salario diario de cotización (SBC) futuro', 'cfg.sbcFuturo', 'num', { hint: 'Con este salario sigues cotizando desde hoy. Tu último registrado: ' + money(c.historial.length ? c.historial[c.historial.length - 1].sbc : 0) }) +
      F('Aumento anual de salario (%)', 'cfg.aumentoSalarioAnual', 'num', { hint: 'Se aplica cada 1 de enero. 0 = salario fijo.' }) +
      F('Salario promedio de 250 semanas (déjalo en 0 para calcularlo)', 'cfg.promedioManual', 'num', { hint: 'Calculado desde tu historial: ' + money(R.promedio.promedio) + ' diarios.' }) + '</div>';
    h += '<div class="card"><h2>Familia (asignaciones)</h2>' + F('Esposa o concubina (+15 %)', 'cfg.familia.esposa', 'bool') + '<div class="grid2">' + F('Hijos que dependen (+10 % c/u)', 'cfg.familia.hijos', 'int') + F('Padres dependientes (0-2)', 'cfg.familia.padres', 'int') + '</div>' +
      '<div class="note">Hijos hasta 16 años, o 25 si estudian, o sin límite si tienen incapacidad. Los padres solo cuentan si no hay esposa ni hijos. Sin dependientes aplica ayuda asistencial del 15 %.</div></div>';
    return h;
  }

  function tabModalidad() {
    var c = S.cfg, h = '';
    h += '<div class="card"><h2>¿Qué pasará con tu trabajo?</h2><div class="seg">' + ['trabajar', 'baja', 'm40'].map(function (m) { return '<button class="' + (c.modo === m ? 'on' : '') + '" data-act="modo" data-v="' + m + '">' + { trabajar: 'Sigo trabajando', baja: 'Baja sin cotizar', m40: 'Baja + Mod. 40' }[m] + '</button>'; }).join('') + '</div><div class="note">' + esc(modoLabel(c.modo)) + '</div>';
    if (c.modo !== 'trabajar') h += F('Fecha de baja del trabajo (último día cotizado)', 'cfg.fechaBaja', 'date');
    h += '</div>';
    if (c.modo === 'm40' && R.m40) {
      var m = R.m40;
      h += '<div class="card"><h2>Modalidad 40 (continuación voluntaria)</h2>' +
        F('Regla de salario', 'cfg.m40.regla', 'select', { opts: [['nueva', 'Nueva (desde 22-oct-2026): último salario + 1 UMA'], ['anterior', 'Anterior: hasta 25 UMA']] }) +
        '<div class="grid2">' + F('Inicia el', 'cfg.m40.inicio', 'date') + F('Meses (0 = hasta pensionarte)', 'cfg.m40.meses', 'int') + '</div>' +
        '<div class="grid2">' + F('Salario en UMAs', 'cfg.m40.umas', 'num', { hint: '1 UMA = ' + money(m.umaReg) }) + F('o salario diario en pesos', 'cfg.m40.sbcPesos', 'num', { hint: '0 = usar UMAs' }) + '</div>' +
        F('Último salario registrado al causar baja (0 = automático)', 'cfg.m40.ultimoSBC', 'num', { hint: 'Automático: ' + money(m.ultimoSBC) }) +
        '<button class="btn sec sm" data-act="topem40">Usar el salario máximo permitido</button>' +
        '<h3>Resultado</h3><div class="grid2"><div class="kpi"><div class="l">Salario M40 diario</div><div class="v">' + money(m.sbc) + '</div></div><div class="kpi"><div class="l">Equivale a</div><div class="v">' + num(m.umas, 2) + ' UMA</div></div>' +
        '<div class="kpi"><div class="l">Permitido (mín – máx)</div><div class="v" style="font-size:14px">' + money(m.minSBC) + ' – ' + money(m.maxSBC) + '</div></div><div class="kpi"><div class="l">Semanas que sumas</div><div class="v">' + m.semanas + '</div></div>' +
        '<div class="kpi warn"><div class="l">Costo total en cuotas</div><div class="v">' + money(m.costoTotal, 0) + '</div></div><div class="kpi"><div class="l">Meses pagando</div><div class="v">' + m.meses + '</div></div></div>';
      m.avisos.forEach(function (a) { h += '<div class="alert bad" style="margin-top:8px">⚠ ' + esc(a) + '</div>'; });
      var dB = RC.ley73.pensionMensual - RB.ley73.pensionMensual, dA = RC.ley73.pensionMensual - RA.ley73.pensionMensual;
      h += '<h3>Efecto en tu pensión</h3><div class="tw"><table><tr><th></th><th>Pensión</th><th>Semanas</th><th>Promedio</th></tr>' +
        '<tr><td>Sigo trabajando</td><td>' + money(RA.ley73.pensionMensual) + '</td><td>' + num(RA.semanasFinal) + '</td><td>' + money(RA.promedioDiario) + '</td></tr>' +
        '<tr><td>Baja sin cotizar</td><td>' + money(RB.ley73.pensionMensual) + '</td><td>' + num(RB.semanasFinal) + '</td><td>' + money(RB.promedioDiario) + '</td></tr>' +
        '<tr class="hl"><td>Baja + Mod. 40</td><td>' + money(RC.ley73.pensionMensual) + '</td><td>' + num(RC.semanasFinal) + '</td><td>' + money(RC.promedioDiario) + '</td></tr></table></div>' +
        '<div class="alert info" style="margin-top:8px">Frente a darte de baja sin cotizar, la M40 sube tu pensión <b>' + (dB >= 0 ? '+' : '') + money(dB) + ' al mes</b>' + (dB > 0 ? ' y recuperas lo que pagas en <b>' + num(m.costoTotal / dB, 0) + ' meses</b> (~' + num(m.costoTotal / dB / 12, 1) + ' años) de pensión.' : '.') + ' Frente a seguir trabajando: ' + (dA >= 0 ? '+' : '') + money(dA) + ' al mes (sin contar el sueldo que dejas de ganar).</div>' +
        '<details><summary>Calendario de pagos de la Modalidad 40</summary><div class="tw"><table><tr><th>Mes</th><th>Días</th><th>Tasa</th><th>Cuota</th><th>Acumulado</th></tr>' +
        m.calendario.map(function (f) { return '<tr><td>' + MESES[f.mes].slice(0, 3) + ' ' + f.anio + '</td><td>' + f.dias + '</td><td>' + pct(f.tasa, 3) + '</td><td>' + money(f.cuota) + '</td><td>' + money(f.acumulado, 0) + '</td></tr>'; }).join('') + '</table></div></details>' +
        '<div class="note">La Modalidad 40 requiere estar dado de baja del régimen obligatorio y se contrata solo en línea, sin pagos hacia atrás. Las cuotas suben cada año hasta 18.8 % en 2030. El acuerdo del 22-oct-2026 es una medida temporal que el IMSS revisará: confirma la regla vigente antes de decidir.</div></div>';
    } else if (c.modo === 'baja' && R.conservacion) {
      h += '<div class="card"><h2>Si te dan de baja y no cotizas</h2><div class="alert ' + (R.conservacion.cubreFechaPension ? 'ok' : 'warn') + '">Conservas tus derechos ~' + R.conservacion.mesesCons + ' meses (¼ de tus semanas, ' + R.conservacion.semanas + ' semanas). ' + (R.conservacion.cubreFechaPension ? 'Alcanzan hasta tu fecha de pensión.' : 'No alcanzan hasta tu fecha de pensión (' + fdate(R.fechaPension) + ').') + '</div>' +
        '<div class="kpi"><div class="l">Pensión estimada con baja en ' + esc(c.fechaBaja) + '</div><div class="v">' + money(R.ley73.pensionMensual) + '</div></div></div>';
    } else {
      h += '<div class="card"><div class="note">Elige “Baja sin cotizar” o “Baja + Mod. 40” para simular qué pasa si dejas el trabajo antes de pensionarte (por ejemplo si te liquidan).</div></div>';
    }
    return h;
  }

  function tabLey97() {
    var l = R.ley97, h = '';
    h += '<div class="card"><h2>Ley 97 · pensión desde tu Afore</h2><div class="note">Como empezaste a cotizar en 1985 puedes elegir entre Ley 73 y Ley 97 al pensionarte. Aquí se estima la de Ley 97.</div>' +
      F('Saldo actual de tu Afore ($)', 'cfg.afore.saldo', 'num', { hint: 'Tu estado de cuenta del 15/10/2026: $733,384.15' }) +
      '<div class="grid2">' + F('Rendimiento anual de la Afore (%)', 'cfg.afore.rendimiento', 'num') + F('Aportación total mientras cotizas (% del salario)', 'cfg.afore.aportacionPct', 'num', { hint: 'Supuesto: retiro + cesantía y vejez' }) + '</div>' +
      '<div class="grid2">' + F('Años que durará la pensión', 'cfg.afore.anosPago', 'num', { hint: 'Retiro programado' }) + F('Rendimiento durante el retiro (%)', 'cfg.afore.rendimientoRetiro', 'num') + '</div>' +
      F('Pensión garantizada de la tabla del Art. 170 ($/mes, 0 = no aplicar)', 'cfg.afore.pensionGarantizada', 'num', { hint: 'En 2026 va de $3,540.56 (60 años, 875 sem.) a $11,128.01 (65 años, +1,125 sem.). Busca tu renglón según edad, semanas y salario.' }) + '</div>';
    h += '<div class="card"><h2>Resultado Ley 97</h2><div class="grid2">' +
      '<div class="kpi"><div class="l">Saldo al pensionarte</div><div class="v">' + money(l.saldoProyectado, 0) + '</div></div>' +
      '<div class="kpi ' + (l.cumpleSemanas ? 'ok' : 'bad') + '"><div class="l">Semanas ' + yearOfPension() + ': ' + num(R.semanasFinal) + ' / ' + l.semanasRequeridas + '</div><div class="v">' + (l.cumpleSemanas ? 'Cumples' : 'No cumples') + '</div></div>' +
      '<div class="kpi"><div class="l">Retiro programado</div><div class="v">' + money(l.retiroProgramado) + '</div></div>' +
      '<div class="kpi ok"><div class="l">Pensión mensual Ley 97</div><div class="v">' + money(l.pensionMensual) + '</div></div></div>' +
      (l.usaPMG ? '<div class="alert info" style="margin-top:8px">Se aplica la pensión garantizada porque es mayor que tu retiro programado.</div>' : '') + '</div>';
    var eq = E.pagoAnualidad(l.saldoProyectado, S.cfg.afore.rendimientoRetiro, l.anosPago * 12);
    h += '<div class="card"><h2>Ley 73 vs Ley 97</h2><div class="tw"><table><tr><th></th><th>Ley 73</th><th>Ley 97</th></tr>' +
      '<tr><td>Pensión mensual</td><td><b>' + money(R.ley73.pensionMensual) + '</b></td><td><b>' + money(l.pensionMensual) + '</b></td></tr>' +
      '<tr><td>Afore</td><td>Te la entregan en una exhibición: ' + money(l.saldoProyectado, 0) + '</td><td>Se usa para la pensión</td></tr>' +
      '<tr><td>Aguinaldo</td><td>' + money(R.ley73.aguinaldo, 0) + ' al año</td><td>No aplica</td></tr>' +
      '<tr><td>Asignaciones familiares</td><td>' + money(R.ley73.asig.monto) + '</td><td>No aplica</td></tr>' +
      '<tr class="hl"><td>Ley 73 + Afore convertida en renta (' + l.anosPago + ' años)</td><td>' + money(R.ley73.pensionMensual + eq) + '</td><td>—</td></tr></table></div>' +
      '<div class="note">La última fila supone que inviertes el dinero de tu Afore y lo gastas en ' + l.anosPago + ' años; es solo para comparar peras con peras.</div></div>';
    return h;
  }
  function yearOfPension() { return new Date(R.fechaPension).getUTCFullYear(); }

  function tabComparar() {
    var h = '', rows = [['Sigo trabajando', RA], ['Baja sin cotizar', RB], ['Baja + Modalidad 40', RC]];
    h += '<div class="card"><h2>Escenarios · retiro a los ' + R.edadRetiro + ' años</h2><div class="tw"><table><tr><th>Escenario</th><th>Semanas</th><th>Prom. 250 sem.</th><th>% cuantía</th><th>Pensión Ley 73</th><th>Ley 97</th></tr>' +
      rows.map(function (x) { var r = x[1]; return '<tr class="' + (x[1].modo === S.cfg.modo ? 'hl' : '') + '"><td>' + x[0] + '</td><td>' + num(r.semanasFinal) + '</td><td>' + money(r.promedioDiario) + '</td><td>' + pct(r.ley73.pctTotal, 2) + '</td><td>' + money(r.ley73.pensionMensual) + '</td><td>' + money(r.ley97.pensionMensual) + '</td></tr>'; }).join('') + '</table></div>' +
      bars(rows.map(function (x) { return x[0].replace('Modalidad 40', 'M40'); }), [{ n: 'Ley 73', c: '#0f766e', v: rows.map(function (x) { return x[1].ley73.pensionMensual; }) }, { n: 'Ley 97', c: '#d97706', v: rows.map(function (x) { return x[1].ley97.pensionMensual; }) }], { k: true }) + '</div>';
    h += '<div class="card"><h2>Por edad de retiro (' + esc(modoLabel(S.cfg.modo)) + ')</h2><div class="tw"><table><tr><th>Edad</th><th>Fecha</th><th>Semanas</th><th>% cuantía</th><th>Ley 73</th><th>% sueldo</th></tr>' +
      AGES.map(function (a) { return '<tr class="' + (a.edad === S.cfg.edadRetiro ? 'hl' : '') + '"><td>' + a.edad + '</td><td>' + E.fmt(a.fecha) + '</td><td>' + num(a.semanas) + '</td><td>' + pct(a.pctTotal, 1) + '</td><td>' + money(a.pension, 0) + '</td><td>' + pct(a.tasa * 100, 0) + '</td></tr>'; }).join('') + '</table></div></div>';
    h += '<div class="card"><button class="btn" data-act="xlsx">⬇ Descargar Excel con dashboard</button></div>';
    return h;
  }

  function tabMas() {
    var c = S.cfg, l = R.ley73, h = '';
    h += '<div class="card"><h2>Cálculo paso a paso (Ley 73)</h2>' +
      st('Salario promedio de las últimas 250 semanas', money(l.promedio) + ' / día') +
      st('UMA al pensionarte (' + yearOfPension() + ')', money(l.uma)) +
      st('Grupo salarial (veces UMA)', num(l.vsm, 4) + ' → ' + l.grupo.etiqueta) +
      st('Cuantía básica (Art. 167)', pct(l.pctCuantia)) +
      st('Semanas reconocidas al pensionarte', num(l.semanas)) +
      st('Años de incremento (' + l.inc.exceso + ' sem. sobre 500 = ' + l.inc.enteros + ' años + ' + l.inc.resto + ' sem.)', num(l.inc.anios, 1) + ' años') +
      st('Incremento anual × años', pct(l.grupo.incremento, 3) + ' × ' + num(l.inc.anios, 1) + ' = ' + pct(l.pctIncremento, 3)) +
      st('% total de cuantía', pct(l.pctTotal, 3)) +
      st('Salario diario con cuantía', money(l.salConCuantia)) +
      st('Cuantía anual (× 365)', money(l.anual)) +
      st('Cuantía mensual (÷ 12)', money(l.mensual)) +
      st('Factor 11 % (× ' + S.params.factorFox + ')', money(l.actualizada)) +
      st('Factor de edad (' + c.edadRetiro + ' años = ' + pct(l.factorEdad * 100, 0) + ')', money(l.pensionBase)) +
      st('Asignaciones familiares (' + pct(l.asig.pct, 0) + ')', money(l.asig.monto)) +
      st('Tope: 100 % del salario promedio' + (S.params.aplicarFoxAlTope ? ' × 1.11' : ''), money(l.tope) + (l.topeAplicado ? ' (aplicó)' : '')) +
      st('Pensión mínima garantizada', money(l.minima) + (l.minimaAplicada ? ' (aplicó)' : '')) +
      '<div class="step tot"><span><b>Pensión mensual</b></span><b>' + money(l.pensionMensual) + '</b></div></div>';

    h += '<details class="card"><summary>Tabla del Artículo 167 (Ley 73)</summary><div class="tw"><table><tr><th>Veces UMA</th><th>Cuantía básica</th><th>Incremento anual</th></tr>' +
      E.ART167.map(function (r, i) { return '<tr class="' + (i === l.grupo.idx ? 'hl' : '') + '"><td>' + E.ART167_LABELS[i] + '</td><td>' + pct(r[1]) + '</td><td>' + pct(r[2], 3) + '</td></tr>'; }).join('') + '</table></div></details>';

    h += '<details class="card"><summary>Historial de salarios (SBC diario)</summary><div class="note">Cambia, agrega o quita movimientos. Cada fila rige desde su fecha hasta la siguiente. De aquí sale el promedio de 250 semanas (' + num(R.promedio.semanas, 0) + ' semanas, ' + money(R.promedio.promedio) + ').</div>' +
      '<div class="tw"><table><tr><th>Desde</th><th>SBC diario</th><th></th></tr>' +
      c.historial.map(function (r, i) { return '<tr><td><input type="date" data-p="cfg.historial.' + i + '.fecha" data-t="text" value="' + esc(r.fecha) + '"></td><td><input type="text" inputmode="decimal" data-p="cfg.historial.' + i + '.sbc" data-t="num" value="' + r.sbc + '"></td><td><button class="rm" data-act="delrow" data-i="' + i + '">✕</button></td></tr>'; }).join('') + '</table></div>' +
      '<div style="margin-top:8px"><button class="btn sec sm" data-act="addrow">+ Agregar movimiento</button></div></details>';

    h += '<details class="card"><summary>Supuestos y valores oficiales</summary>' +
      '<div class="grid2">' + F('UMA 2026 diaria', 'params.uma2026', 'num') + F('Aumento anual UMA (%)', 'params.umaCrecimiento', 'num') + F('Salario mínimo 2026', 'params.smg2026', 'num') + F('Salario mínimo 2027 (estimado)', 'params.smg2027', 'num') + F('Aumento anual salario mínimo desde 2028 (%)', 'params.smgCrecimiento', 'num') + F('Factor 11 % (Fox)', 'params.factorFox', 'num') + F('Tope de SBC (veces UMA)', 'params.topeUMA', 'num') + F('UMA al pensionarme (0 = proyectada)', 'cfg.umaPension', 'num') + '</div>' +
      F('Aplicar el factor 1.11 también al tope del 100 % del salario promedio', 'params.aplicarFoxAlTope', 'bool') +
      '<div class="note">UMA 2026 = $117.31 (INEGI, desde 1-feb-2026). Salario mínimo 2026 = $315.04. El de 2027 se define en diciembre de 2026: se usa un estimado de +10 %.</div></details>';

    h += '<details class="card"><summary>Fundamento y avisos</summary><div class="note">' +
      '• Ley 73: Art. 167 (cuantía e incrementos), 171 (factor de edad), 164 (asignaciones), 168-169 (tope y mínima). Se requieren 500 semanas y 60 años (cesantía) o 65 (vejez).<br>' +
      '• Factor 11 %: incremento del Decreto de 2001 que el IMSS sigue aplicando.<br>' +
      '• Ley 97: semanas requeridas 875 (2026), 900 (2027), 925 (2028)… hasta 1,000 en 2031 (reforma DOF 16-dic-2020).<br>' +
      '• Modalidad 40: cuota 14.438 % (2026), 15.528 % (2027), 16.619 % (2028), 17.709 % (2029), 18.8 % (2030). Nuevo acuerdo ACDO.AS2.HCT.101026/302.P.DG (DOF 21-oct-2026): para altas nuevas el salario es el último registrado hasta ese salario + 1 UMA, sin pagos retroactivos. Medida temporal.<br>' +
      '• Los valores futuros (UMA, salario mínimo, tu salario) son supuestos que puedes cambiar. Es una estimación informativa; no sustituye la resolución del IMSS ni asesoría profesional.</div></details>';

    h += '<details class="card"><summary>Respaldo de tus datos</summary><div class="note">Se guardan solos en este teléfono. Para llevarlos a otro, copia el respaldo y pégalo allá.</div>' +
      '<button class="btn sec sm" data-act="copiar">Copiar respaldo</button> <button class="btn sec sm" data-act="restaurar">Restaurar desde texto</button>' +
      '<label class="f" style="margin-top:8px"><span>Pega aquí el respaldo para restaurar</span><input type="text" id="bk"></label>' +
      '<button class="btn danger sm" data-act="reset">Restablecer a mis datos de la constancia</button></details>';
    return h;
  }
  function st(a, b) { return '<div class="step"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>'; }

  /* ---------- render ---------- */
  function render(keepScroll) {
    var top = keepScroll ? view.scrollTop : 0;
    compute(); save(); renderNav();
    var f = { resumen: tabResumen, datos: tabDatos, modalidad: tabModalidad, ley97: tabLey97, comparar: tabComparar, mas: tabMas }[S.tab];
    view.innerHTML = f();
    view.scrollTop = top;
  }

  var toastT;
  function toast(msg) {
    var t = document.querySelector('.toast'); if (t) t.remove();
    t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    clearTimeout(toastT); toastT = setTimeout(function () { t.remove(); }, 3500);
  }
  window.__toast = toast;

  /* ---------- eventos ---------- */
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.p) return;
    var t = el.dataset.t, v;
    if (t === 'bool') v = el.checked;
    else if (t === 'num') { v = parseFloat(String(el.value).replace(/,/g, '').replace(/\$/g, '')); if (isNaN(v)) v = 0; }
    else if (t === 'int') { v = parseInt(String(el.value).replace(/,/g, ''), 10); if (isNaN(v)) v = 0; }
    else v = el.value;
    setP(el.dataset.p, v);
    render(true);
  });
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-tab]'); if (!el) return;
    if (el.dataset.tab) { S.tab = el.dataset.tab; render(false); return; }
    var a = el.dataset.act, v = el.dataset.v;
    if (a === 'tab') { S.tab = v; render(false); }
    else if (a === 'reg') { S.regimen = +v; render(true); }
    else if (a === 'modo') { S.cfg.modo = v; render(true); }
    else if (a === 'reint') { S.cfg.semanasReintegradas += REINT.rec; render(true); toast('Listo: semanas reintegradas aplicadas'); }
    else if (a === 'topem40') {
      compute(); var m = R.m40; if (m) { S.cfg.m40.sbcPesos = 0; S.cfg.m40.umas = Math.floor(m.maxSBC / m.umaReg * 10000) / 10000; render(true); }
    }
    else if (a === 'addrow') { var h = S.cfg.historial; h.push({ fecha: E.fmt(Date.now()), sbc: h.length ? h[h.length - 1].sbc : 0 }); render(true); }
    else if (a === 'delrow') { S.cfg.historial.splice(+el.dataset.i, 1); render(true); }
    else if (a === 'copiar') {
      var txt = JSON.stringify(S);
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('Respaldo copiado'); }, function () { prompt('Copia el respaldo:', txt); });
      else prompt('Copia el respaldo:', txt);
    }
    else if (a === 'restaurar') {
      try { var j = JSON.parse(document.getElementById('bk').value); if (!j.cfg) throw 0; localStorage.setItem(KEY, JSON.stringify(j)); S = load(); render(false); toast('Datos restaurados'); } catch (err) { toast('El texto no es un respaldo válido'); }
    }
    else if (a === 'reset') { if (confirm('¿Restablecer todos los datos?')) { localStorage.removeItem(KEY); S = load(); render(false); toast('Datos restablecidos'); } }
    else if (a === 'xlsx') exportar();
  });

  /* ---------- exportar Excel ---------- */
  function bytesToB64(u8) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  }
  function exportar() {
    toast('Generando Excel…');
    setTimeout(function () {
      window.PensionXlsx.build({ S: S, R: R, RA: RA, RB: RB, RC: RC, AGES: AGES, REINT: REINT, E: E }).then(function (u8) {
        var name = 'Estudio_Pension_' + (S.cfg.nombre || 'Trabajador').replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '_').slice(0, 40) + '_' + E.fmt(Date.now()) + '.xlsx';
        var mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        if (window.AndroidBridge && window.AndroidBridge.saveFile) {
          window.AndroidBridge.saveFile(name, mime, bytesToB64(u8));
        } else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
          toast('Excel descargado: ' + name);
        }
      }).catch(function (err) { toast('No se pudo crear el Excel: ' + err.message); console.error(err); });
    }, 60);
  }
  document.getElementById('hdr-xlsx').addEventListener('click', exportar);

  window.__app = { get S() { return S; }, render: render, compute: compute, get R() { return R; } };
  render(false);
})();
