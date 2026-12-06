/* Motor de cálculo de pensión IMSS – Ley 73, Ley 97 y Modalidad 40
 * Funciona en navegador (window.PensionEngine) y en Node (module.exports).
 * Todas las cifras de ley están en las constantes de abajo y se pueden cambiar desde la app. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PensionEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- Fechas (UTC, sin horas) ---------- */
  var DAY = 86400000;
  function parse(s) { // 'YYYY-MM-DD' -> ms UTC
    var p = String(s).split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  }
  function fmt(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  function addDays(ms, n) { return ms + n * DAY; }
  function addMonths(ms, n) {
    var d = new Date(ms);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Date.UTC(y, m, Math.min(day, last));
  }
  function addYears(ms, n) { return addMonths(ms, 12 * n); }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); } // b - a
  function yearOf(ms) { return new Date(ms).getUTCFullYear(); }
  function daysInMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  function ageYears(birth, at) {
    var b = new Date(birth), a = new Date(at);
    var age = a.getUTCFullYear() - b.getUTCFullYear();
    var m = a.getUTCMonth() - b.getUTCMonth();
    if (m < 0 || (m === 0 && a.getUTCDate() < b.getUTCDate())) age--;
    return age;
  }

  /* ---------- Constantes de ley ---------- */
  // Art. 167 LSS 1973: [límite superior en veces salario mínimo/UMA, cuantía básica %, incremento anual %]
  var ART167 = [
    [1.00, 80.00, 0.563], [1.25, 77.11, 0.814], [1.50, 58.18, 1.178], [1.75, 49.23, 1.430],
    [2.00, 42.67, 1.615], [2.25, 37.65, 1.756], [2.50, 33.68, 1.868], [2.75, 30.48, 1.958],
    [3.00, 27.83, 2.033], [3.25, 25.60, 2.096], [3.50, 23.70, 2.149], [3.75, 22.07, 2.195],
    [4.00, 20.65, 2.235], [4.25, 19.39, 2.271], [4.50, 18.29, 2.302], [4.75, 17.30, 2.330],
    [5.00, 16.41, 2.355], [5.25, 15.61, 2.377], [5.50, 14.88, 2.398], [5.75, 14.22, 2.416],
    [6.00, 13.62, 2.433], [Infinity, 13.00, 2.450]
  ];
  var ART167_LABELS = ['hasta 1.00', '1.01 a 1.25', '1.26 a 1.50', '1.51 a 1.75', '1.76 a 2.00', '2.01 a 2.25',
    '2.26 a 2.50', '2.51 a 2.75', '2.76 a 3.00', '3.01 a 3.25', '3.26 a 3.50', '3.51 a 3.75', '3.76 a 4.00',
    '4.01 a 4.25', '4.26 a 4.50', '4.51 a 4.75', '4.76 a 5.00', '5.01 a 5.25', '5.26 a 5.50', '5.51 a 5.75',
    '5.76 a 6.00', '6.01 o más'];
  var FACTOR_EDAD = { 60: 0.75, 61: 0.80, 62: 0.85, 63: 0.90, 64: 0.95, 65: 1.00 }; // Art. 171
  var SEMANAS_LEY97 = { 2021: 750, 2022: 775, 2023: 800, 2024: 825, 2025: 850, 2026: 875, 2027: 900, 2028: 925, 2029: 950, 2030: 975, 2031: 1000 };
  var CUOTA_M40 = { 2023: 11.166, 2024: 12.256, 2025: 13.347, 2026: 14.438, 2027: 15.528, 2028: 16.619, 2029: 17.709, 2030: 18.800 };

  var DEFAULT_PARAMS = {
    uma2026: 117.31,         // INEGI, vigente desde 1-feb-2026
    umaCrecimiento: 4.0,     // % anual supuesto para UMA futura
    umaPorAnio: {},          // {2027: 122.0} sobrescribe la proyección
    smg2026: 315.04,         // salario mínimo general 2026
    smg2027: 346.54,         // ESTIMADO (+10 %); CONASAMI lo define en diciembre 2026
    smgCrecimiento: 8.0,     // % anual supuesto a partir de 2028
    factorFox: 1.11,         // incremento 11 % (Decreto 2001), se aplica a la cuantía mensual
    aplicarFoxAlTope: true,  // tope = 100 % del salario promedio × 1.11 (criterio del estudio de referencia)
    topeUMA: 25              // tope de SBC en veces UMA
  };

  /* ---------- UMA / SMG proyectados ---------- */
  function umaDe(fechaMs, p) {
    var y = yearOf(fechaMs), m = new Date(fechaMs).getUTCMonth();
    var anioUMA = m >= 1 ? y : y - 1; // la UMA cambia el 1 de febrero
    if (anioUMA < 2026) anioUMA = 2026;
    if (p.umaPorAnio && p.umaPorAnio[anioUMA]) return +p.umaPorAnio[anioUMA];
    return p.uma2026 * Math.pow(1 + p.umaCrecimiento / 100, anioUMA - 2026);
  }
  function smgDe(fechaMs, p) {
    var y = yearOf(fechaMs);
    if (y <= 2026) return p.smg2026;
    if (y === 2027) return p.smg2027;
    return p.smg2027 * Math.pow(1 + p.smgCrecimiento / 100, y - 2027);
  }

  /* ---------- Línea de tiempo de salarios ---------- */
  // segmentos: [{ini: ms, fin: ms (inclusive), sbc, tipo: 'hist'|'trabajo'|'m40'}]
  function historialASegmentos(movs, finMs) {
    // movs: [{fecha:'YYYY-MM-DD', sbc}] ordenados; el último llega hasta finMs
    var arr = movs.map(function (m) { return { f: parse(m.fecha), s: +m.sbc }; }).sort(function (a, b) { return a.f - b.f; });
    var segs = [];
    for (var i = 0; i < arr.length; i++) {
      var ini = arr[i].f;
      var fin = i + 1 < arr.length ? arr[i + 1].f - DAY : finMs;
      if (fin >= ini) segs.push({ ini: ini, fin: fin, sbc: arr[i].s, tipo: 'hist' });
    }
    return segs;
  }

  // Promedio ponderado de las últimas N semanas cotizadas (solo días cubiertos por algún segmento)
  function promedioUltimasSemanas(segs, hastaMs, semanas) {
    var need = semanas * 7, got = 0, suma = 0, usados = [];
    var lista = segs.filter(function (s) { return s.ini <= hastaMs; }).sort(function (a, b) { return b.fin - a.fin; });
    for (var i = 0; i < lista.length && got < need; i++) {
      var s = lista[i];
      var fin = Math.min(s.fin, hastaMs);
      var dias = daysBetween(s.ini, fin) + 1;
      if (dias <= 0) continue;
      var tomar = Math.min(dias, need - got);
      suma += tomar * s.sbc; got += tomar;
      usados.push({ ini: fmt(fin - (tomar - 1) * DAY), fin: fmt(fin), dias: tomar, sbc: s.sbc, tipo: s.tipo });
    }
    return { promedio: got ? suma / got : 0, dias: got, semanas: got / 7, usados: usados.reverse() };
  }

  function diasCubiertos(segs, desdeMs, hastaMs) {
    var t = 0;
    segs.forEach(function (s) {
      var a = Math.max(s.ini, desdeMs), b = Math.min(s.fin, hastaMs);
      if (b >= a) t += daysBetween(a, b) + 1;
    });
    return t;
  }

  /* ---------- Ley 73 ---------- */
  function grupoART167(vsm) {
    for (var i = 0; i < ART167.length; i++) if (vsm <= ART167[i][0]) return { idx: i, cuantia: ART167[i][1], incremento: ART167[i][2], etiqueta: ART167_LABELS[i] };
    return null;
  }
  // años de incremento: por cada 52 semanas sobre 500; fracción 13-26 sem = 0.5; >26 = 1
  function aniosIncremento(semanas) {
    var exc = Math.max(0, Math.floor(semanas) - 500);
    var a = Math.floor(exc / 52), r = exc - a * 52;
    var extra = r > 26 ? 1 : (r >= 13 ? 0.5 : 0);
    return { exceso: exc, enteros: a, resto: r, anios: a + extra };
  }

  function asignaciones(fam, pensionBase) {
    // Art. 164 LSS 1973: esposa 15 %, hijos 10 % c/u; si no hay esposa ni hijos, padres dependientes 10 % c/u;
    // si no hay nadie, ayuda asistencial 15 %.
    var pct = 0, detalle = [];
    var esposa = !!fam.esposa, hijos = Math.max(0, +fam.hijos || 0), padres = Math.max(0, Math.min(2, +fam.padres || 0));
    if (esposa) { pct += 15; detalle.push(['Esposa o concubina', 15]); }
    if (hijos) { pct += 10 * hijos; detalle.push(['Hijos (' + hijos + ')', 10 * hijos]); }
    if (!esposa && !hijos && padres) { pct += 10 * padres; detalle.push(['Padres dependientes (' + padres + ')', 10 * padres]); }
    var ayuda = 0;
    if (!esposa && !hijos && !padres) { ayuda = 15; detalle.push(['Ayuda asistencial (sin dependientes)', 15]); }
    return { pct: pct + ayuda, monto: pensionBase * (pct + ayuda) / 100, detalle: detalle };
  }

  function calcLey73(i, p) {
    // i: { promedioDiario, semanas, edad, fechaPension(ms), familia, topeFox }
    var uma = i.umaPension || umaDe(i.fechaPension, p);
    var smg = i.smgPension || smgDe(i.fechaPension, p);
    var topeSBC = p.topeUMA * uma;
    var prom = Math.min(i.promedioDiario, topeSBC);
    var vsm = prom / uma;
    var g = grupoART167(vsm);
    var inc = aniosIncremento(i.semanas);
    var pctIncremento = g.incremento * inc.anios;
    var pctTotal = g.cuantia + pctIncremento;
    var salConCuantia = prom * pctTotal / 100;
    var anual = salConCuantia * 365;
    var mensual = anual / 12;
    var actualizada = mensual * p.factorFox;
    var fe = FACTOR_EDAD[Math.max(60, Math.min(65, i.edad))];
    var pensionBase = actualizada * fe;
    var asig = asignaciones(i.familia || {}, pensionBase);
    var bruta = pensionBase + asig.monto;
    var promMensual = prom * 365 / 12;
    var tope = promMensual * (p.aplicarFoxAlTope ? p.factorFox : 1);
    var topeAplicado = false;
    var total = bruta;
    if (total > tope) { total = tope; topeAplicado = true; }
    var minima = smg * 365 / 12 * p.factorFox;
    var minimaAplicada = false;
    if (total < minima) { total = minima; minimaAplicada = true; }
    return {
      uma: uma, smg: smg, promedio: prom, vsm: vsm, grupo: g, semanas: Math.floor(i.semanas), inc: inc,
      pctCuantia: g.cuantia, pctIncremento: pctIncremento, pctTotal: pctTotal,
      salConCuantia: salConCuantia, anual: anual, mensual: mensual, actualizada: actualizada,
      factorEdad: fe, pensionBase: pensionBase, asig: asig, bruta: bruta, tope: tope, topeAplicado: topeAplicado,
      minima: minima, minimaAplicada: minimaAplicada, pensionMensual: total, aguinaldo: pensionBase,
      tasaReemplazo: total / promMensual
    };
  }

  /* ---------- Modalidad 40 ---------- */
  function cuotaM40(anio, p) {
    var t = (p && p.cuotaM40) || CUOTA_M40;
    if (t[anio]) return t[anio];
    return anio > 2030 ? t[2030] || 18.8 : t[2026];
  }
  function calendarioM40(iniMs, meses, sbc, p) {
    var filas = [], total = 0;
    var d = new Date(iniMs), y = d.getUTCFullYear(), m = d.getUTCMonth();
    for (var k = 0; k < meses; k++) {
      var yy = y + Math.floor((m + k) / 12), mm = (m + k) % 12;
      var dias = daysInMonth(yy, mm);
      var tasa = cuotaM40(yy, p);
      var cuota = sbc * dias * tasa / 100;
      total += cuota;
      filas.push({ anio: yy, mes: mm, dias: dias, tasa: tasa, cuota: cuota, acumulado: total });
    }
    return { filas: filas, total: total };
  }

  /* ---------- Ley 97 (Afore) ---------- */
  function pagoAnualidad(saldo, tasaAnual, meses) {
    var r = Math.pow(1 + tasaAnual / 100, 1 / 12) - 1;
    if (meses <= 0) return 0;
    if (r === 0) return saldo / meses;
    return saldo * r / (1 - Math.pow(1 + r, -meses));
  }
  function saldoAfore(saldo0, tasaAnual, aportMensual, mesesTrabajo, mesesTotal) {
    var r = Math.pow(1 + tasaAnual / 100, 1 / 12) - 1;
    var s = saldo0;
    for (var k = 0; k < mesesTotal; k++) {
      s = s * (1 + r);
      if (k < mesesTrabajo) s += aportMensual;
    }
    return s;
  }

  /* ---------- Reintegro de semanas (Art. 198 LSS) ---------- */
  // La restitución es proporcional al dinero devuelto: valor por semana = monto retirado / semanas descontadas.
  function costoReintegro(montoRetirado, semanasDescontadas, semanasRecuperar) {
    var desc = Math.max(0, +semanasDescontadas || 0), rec = Math.max(0, Math.min(+semanasRecuperar || 0, desc));
    var valor = desc > 0 && montoRetirado > 0 ? montoRetirado / desc : 0;
    return { valorSemana: valor, semanas: rec, costo: valor * rec, costoTotal: valor * desc, conocido: valor > 0 };
  }

  /* ---------- Escenario completo ---------- */
  // cfg: ver DEFAULT_CFG abajo
  function calcular(cfg, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var hoy = parse(cfg.fechaConstancia);
    var nac = parse(cfg.nacimiento);
    var fechaPension = addYears(nac, cfg.edadRetiro);
    var edadActual = ageYears(nac, hoy);
    var semanasRec = cfg.semanasBrutas - cfg.semanasDescontadas + cfg.semanasReintegradas;

    // 1) historial hasta la constancia
    var segs = historialASegmentos(cfg.historial, hoy);
    segs.forEach(function (s) { s.tipo = 'hist'; });

    // 2) futuro según escenario
    var modo = cfg.modo || 'trabajar'; // 'trabajar' | 'baja' | 'm40'
    var sbcActual = cfg.historial.length ? +cfg.historial[cfg.historial.length - 1].sbc : 0;
    var sbcFuturo = +cfg.sbcFuturo || sbcActual;
    var fechaBaja = cfg.fechaBaja ? parse(cfg.fechaBaja) : fechaPension;
    if (modo === 'trabajar') fechaBaja = fechaPension;
    var finTrabajo = Math.min(fechaBaja, fechaPension);

    // trabajo futuro con aumento anual del salario (cada 1 de enero)
    var cursor = addDays(hoy, 1);
    var crec = (+cfg.aumentoSalarioAnual || 0) / 100;
    var sbcYear = sbcFuturo;
    while (cursor <= finTrabajo) {
      var y = yearOf(cursor);
      var finAnio = Math.min(Date.UTC(y, 11, 31), finTrabajo);
      var factor = Math.pow(1 + crec, y - yearOf(hoy));
      segs.push({ ini: cursor, fin: finAnio, sbc: Math.min(sbcYear * factor, p.topeUMA * umaDe(cursor, p)), tipo: 'trabajo' });
      cursor = addDays(finAnio, 1);
    }

    // M40
    var m40 = null;
    if (modo === 'm40') {
      var ini40 = parse(cfg.m40.inicio);
      var ultimoSBC = +cfg.m40.ultimoSBC || (function () {
        var u = promedioUltimasSemanas(segs, finTrabajo, 1); return u.usados.length ? u.usados[u.usados.length - 1].sbc : sbcActual;
      })();
      var umaReg = umaDe(ini40, p);
      var sbc40 = cfg.m40.sbcPesos > 0 ? +cfg.m40.sbcPesos : (+cfg.m40.umas * umaReg);
      var meses = cfg.m40.meses > 0 ? Math.floor(cfg.m40.meses) : Math.max(0, Math.floor(daysBetween(ini40, fechaPension) / 30.4375));
      var regla = cfg.m40.regla || 'nueva';
      var minSBC, maxSBC;
      if (regla === 'nueva') { minSBC = Math.max(ultimoSBC, smgDe(ini40, p)); maxSBC = Math.max(ultimoSBC + umaReg, minSBC); }
      else { minSBC = Math.max(ultimoSBC, smgDe(ini40, p)); maxSBC = p.topeUMA * umaReg; }
      var avisos = [];
      if (sbc40 > maxSBC + 0.005) avisos.push('El salario M40 ($' + sbc40.toFixed(2) + ') excede el tope de la regla elegida ($' + maxSBC.toFixed(2) + ').');
      if (sbc40 < minSBC - 0.005) avisos.push('El salario M40 ($' + sbc40.toFixed(2) + ') es menor al mínimo permitido ($' + minSBC.toFixed(2) + ').');
      if (ini40 <= finTrabajo) avisos.push('La Modalidad 40 solo procede después de causar baja del régimen obligatorio; ajusta la fecha de baja o de inicio.');
      var finM40 = addDays(addMonths(ini40, meses), -1);
      if (finM40 > fechaPension) finM40 = fechaPension;
      if (meses > 0) segs.push({ ini: ini40, fin: finM40, sbc: sbc40, tipo: 'm40' });
      var cal = calendarioM40(ini40, meses, sbc40, p);
      m40 = { inicio: ini40, meses: meses, sbc: sbc40, umas: sbc40 / umaReg, umaReg: umaReg, ultimoSBC: ultimoSBC, minSBC: minSBC, maxSBC: maxSBC, avisos: avisos, calendario: cal.filas, costoTotal: cal.total, semanas: Math.floor(diasCubiertos([{ ini: ini40, fin: finM40, sbc: sbc40 }], ini40, finM40) / 7) };
    }

    // 3) semanas y promedio a la fecha de pensión
    var diasFuturos = diasCubiertos(segs.filter(function (s) { return s.tipo !== 'hist'; }), addDays(hoy, 1), fechaPension);
    var semanasFinal = semanasRec + Math.floor(diasFuturos / 7);
    var prom = promedioUltimasSemanas(segs, fechaPension, 250);
    var promedioDiario = cfg.promedioManual > 0 ? +cfg.promedioManual : prom.promedio;

    var l73 = calcLey73({ promedioDiario: promedioDiario, semanas: semanasFinal, edad: cfg.edadRetiro, fechaPension: fechaPension, familia: cfg.familia, umaPension: cfg.umaPension > 0 ? +cfg.umaPension : 0 }, p);

    // conservación de derechos (¼ de semanas) desde la baja
    var cons = null;
    if (modo !== 'trabajar') {
      var semCons = Math.floor(semanasRec / 4);
      var baseSem = semanasRec + Math.floor(diasCubiertos(segs.filter(function (s) { return s.tipo === 'trabajo'; }), addDays(hoy, 1), finTrabajo) / 7);
      var mesesCons = Math.floor(baseSem / 4 / 4.345);
      cons = { semanas: Math.floor(baseSem / 4), hasta: addDays(addMonths(finTrabajo, Math.round(baseSem / 4 / 4.345)), 0), cubreFechaPension: addMonths(finTrabajo, Math.round(baseSem / 4 / 4.345)) >= fechaPension };
      cons.mesesCons = mesesCons;
    }

    // Ley 97
    var l97 = calcLey97(cfg, p, { fechaPension: fechaPension, hoy: hoy, finTrabajo: finTrabajo, semanasFinal: semanasFinal, sbcPromedio: promedioDiario });

    return {
      params: p, hoy: hoy, nacimiento: nac, fechaPension: fechaPension, edadActual: edadActual, edadRetiro: cfg.edadRetiro,
      semanasReconocidas: semanasRec, semanasFinal: semanasFinal, diasFuturos: diasFuturos,
      promedio: prom, promedioDiario: promedioDiario, segmentos: segs, ley73: l73, m40: m40, conservacion: cons, ley97: l97, modo: modo
    };
  }

  function calcLey97(cfg, p, ctx) {
    var a = cfg.afore || {};
    var mesesTotal = Math.max(0, Math.round(daysBetween(ctx.hoy, ctx.fechaPension) / 30.4375));
    var mesesTrabajo = Math.max(0, Math.min(mesesTotal, Math.round(daysBetween(ctx.hoy, ctx.finTrabajo) / 30.4375)));
    var aportMensual = ctx.sbcPromedio * 30.4375 * (+a.aportacionPct || 0) / 100;
    var saldo = saldoAfore(+a.saldo || 0, +a.rendimiento || 0, aportMensual, mesesTrabajo, mesesTotal);
    var anosPago = +a.anosPago || 22;
    var programado = pagoAnualidad(saldo, +a.rendimientoRetiro || 0, anosPago * 12);
    var anioSol = yearOf(ctx.fechaPension);
    var reqSem = SEMANAS_LEY97[anioSol] || (anioSol > 2031 ? 1000 : 750);
    var cumpleSem = ctx.semanasFinal >= reqSem;
    var pmg = +a.pensionGarantizada || 0;
    var mensual = Math.max(programado, cumpleSem ? pmg : 0);
    return {
      saldoProyectado: saldo, aportMensual: aportMensual, mesesTrabajo: mesesTrabajo, mesesTotal: mesesTotal,
      anosPago: anosPago, retiroProgramado: programado, semanasRequeridas: reqSem, cumpleSemanas: cumpleSem,
      cumpleEdad: cfg.edadRetiro >= 60, pmg: pmg, pensionMensual: mensual, usaPMG: cumpleSem && pmg > programado
    };
  }

  /* ---------- Proyección por edad (60-65) ---------- */
  function proyeccionEdades(cfg, params) {
    var out = [];
    for (var e = 60; e <= 65; e++) {
      var c = JSON.parse(JSON.stringify(cfg));
      c.edadRetiro = e;
      var r = calcular(c, params);
      out.push({ edad: e, fecha: r.fechaPension, semanas: r.semanasFinal, promedio: r.promedioDiario, pension: r.ley73.pensionMensual, base: r.ley73.pensionBase, asig: r.ley73.asig.monto, pctTotal: r.ley73.pctTotal, tasa: r.ley73.tasaReemplazo, ley97: r.ley97.pensionMensual, saldo97: r.ley97.saldoProyectado });
    }
    return out;
  }

  /* ---------- Datos de ejemplo: constancia IMSS del 06/12/2026 ---------- */
  var HISTORIAL_PISA = [
    ['2021-07-05', 854.43], ['2021-09-01', 538.79], ['2021-11-01', 538.62], ['2022-01-01', 538.79], ['2022-02-01', 561.91],
    ['2022-03-01', 561.24], ['2022-05-01', 560.62], ['2022-07-01', 958.14], ['2022-09-01', 1117.52], ['2022-11-01', 1014.15],
    ['2023-01-01', 996.43], ['2023-02-01', 1030.73], ['2023-03-01', 883.56], ['2023-05-01', 864.97], ['2023-07-01', 903.00],
    ['2023-09-01', 904.54], ['2023-11-01', 872.62], ['2024-01-09', 856.05], ['2024-02-01', 893.07], ['2024-03-01', 720.52],
    ['2024-05-01', 699.38], ['2024-07-01', 807.60], ['2024-09-01', 911.41], ['2024-11-01', 838.12], ['2025-01-01', 770.91],
    ['2025-03-01', 721.75], ['2025-05-01', 722.56], ['2025-07-01', 722.54], ['2025-09-01', 770.36], ['2025-11-01', 705.89],
    ['2026-01-01', 706.43], ['2026-02-01', 744.59], ['2026-03-01', 758.42], ['2026-05-01', 757.09], ['2026-07-01', 1011.16],
    ['2026-09-01', 757.09]
  ].map(function (r) { return { fecha: r[0], sbc: r[1] }; });

  var DEFAULT_CFG = {
    nombre: 'JOSE DANIEL FIGUEROA ZARAGOZA',
    nss: '54866928119',
    curp: 'FIZD680417HJCGRN06',
    nacimiento: '1968-04-17',
    fechaConstancia: '2026-12-06',
    semanasBrutas: 2003, semanasDescontadas: 68, semanasReintegradas: 0,
    edadRetiro: 60,
    modo: 'trabajar',
    historial: HISTORIAL_PISA,
    sbcFuturo: 757.09,
    aumentoSalarioAnual: 0,
    fechaBaja: '2026-12-31',
    promedioManual: 0,
    umaPension: 0,
    reint: { monto: 0, semanas: 68 },
    familia: { esposa: true, hijos: 0, padres: 0 },
    m40: { inicio: '2027-01-01', meses: 0, umas: 7.4535, sbcPesos: 0, ultimoSBC: 0, regla: 'nueva' },
    afore: { saldo: 733384.15, rendimiento: 7, aportacionPct: 8, anosPago: 22, rendimientoRetiro: 3, pensionGarantizada: 0 }
  };

  return {
    parse: parse, fmt: fmt, addDays: addDays, addMonths: addMonths, addYears: addYears, daysBetween: daysBetween, ageYears: ageYears,
    umaDe: umaDe, smgDe: smgDe, calcLey73: calcLey73, aniosIncremento: aniosIncremento, grupoART167: grupoART167,
    costoReintegro: costoReintegro, calcular: calcular, proyeccionEdades: proyeccionEdades, calendarioM40: calendarioM40, cuotaM40: cuotaM40,
    promedioUltimasSemanas: promedioUltimasSemanas, historialASegmentos: historialASegmentos, pagoAnualidad: pagoAnualidad,
    ART167: ART167, ART167_LABELS: ART167_LABELS, FACTOR_EDAD: FACTOR_EDAD, SEMANAS_LEY97: SEMANAS_LEY97, CUOTA_M40: CUOTA_M40,
    DEFAULT_PARAMS: DEFAULT_PARAMS, DEFAULT_CFG: DEFAULT_CFG
  };
});
