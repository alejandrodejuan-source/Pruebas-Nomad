/* Nomad Raid Challenge — núcleo de cálculo compartido por la app y el panel.
   Sin dependencias. Funciona en navegador (window.NRC) y en Node (module.exports). */
(function (root) {
  'use strict';

  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;

  function dist(a, b) {
    const dLat = rad(b.lat - a.lat);
    const dLon = rad(b.lon - a.lon);
    const s =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function bearing(a, b) {
    const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
    const x =
      Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
      Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  /* ---------- Horas ---------- */
  // fecha "AAAA-MM-DD", hhmm "HH:MM", offsetMin = minutos respecto a UTC (Marruecos: +60)
  function horaAMs(fecha, hhmm, offsetMin) {
    if (!fecha || !hhmm) return null;
    const [y, m, d] = fecha.split('-').map(Number);
    const [h, mi] = hhmm.split(':').map(Number);
    if ([y, m, d, h, mi].some((v) => Number.isNaN(v))) return null;
    return Date.UTC(y, m - 1, d, h, mi) - (offsetMin || 0) * 60000;
  }

  function msAHora(ms, offsetMin, conSegundos) {
    if (ms == null) return '—';
    const d = new Date(ms + (offsetMin || 0) * 60000);
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + (conSegundos ? ':' + p(d.getUTCSeconds()) : '');
  }

  /* ---------- Configuración de la edición (todo editable en el panel) ---------- */
  const CONFIG_POR_DEFECTO = {
    formato: 'nrc-config',
    version: 1,
    edicion: 'VI Nomad Raid Challenge 2027',
    categorias: ['4x2', '4x4', 'TT', 'SA'],
    dorsales: { '4x2': 100, '4x4': 200, TT: 300, SA: 400 }, // primer dorsal de cada categoría
    precisionMax: 50, // metros: posiciones peores no validan WP
    radios: { SALIDA: 200, META: 200, CP: 150 }, // metros
    tiposWP: [
      { id: 'WP', nombre: 'WP normal', color: '#1f6feb',
        puntos: { '4x2': 10, '4x4': 10, TT: 10, SA: 10 },
        radio: { '4x2': 100, '4x4': 100, TT: 100, SA: 100 } },
      { id: 'WPR', nombre: 'WP exigente', color: '#d97706',
        puntos: { '4x2': 25, '4x4': 20, TT: 20, SA: 20 },
        radio: { '4x2': 75, '4x4': 75, TT: 75, SA: 75 } },
      { id: 'WPRR', nombre: 'WP máxima dificultad', color: '#c81e1e',
        puntos: { '4x2': 50, '4x4': 40, TT: 40, SA: 40 },
        radio: { '4x2': 50, '4x4': 50, TT: 50, SA: 50 } },
    ],
    // tipo: por_minuto | fijo | porcentaje | nula | descalificacion | exclusion
    // auto: la calcula el sistema a partir del track; manual: la añade la organización
    penalizaciones: [
      { id: 'salida_adelanto', nombre: 'Salir antes de la ventana de salida', tipo: 'por_minuto', valor: 10, max: null, auto: true },
      { id: 'salida_retraso', nombre: 'Salir después de la ventana de salida', tipo: 'por_minuto', valor: 5, max: 150, auto: true },
      { id: 'cp_retraso', nombre: 'Llegar tarde a un CP con horario', tipo: 'por_minuto', valor: 5, max: null, auto: true },
      { id: 'cp_no_pasar', nombre: 'No pasar un CP o pasarlo fuera de horario', tipo: 'porcentaje', valor: 25, max: null, auto: true },
      { id: 'meta_retraso', nombre: 'Llegar tarde a meta', tipo: 'por_minuto', valor: 10, max: 300, limiteMin: 30, auto: true },
      { id: 'meta_fuera', nombre: 'Meta con más de 30 min de retraso o no llegar', tipo: 'nula', auto: true },
      { id: 'no_salida', nombre: 'No tomar la salida', tipo: 'nula', auto: true },
      { id: 'track_fuera_plazo', nombre: 'No enviar el track en plazo', tipo: 'nula', auto: false },
      { id: 'briefing_retraso', nombre: 'Llegar tarde al briefing (minutos)', tipo: 'por_minuto', valor: 10, max: null, auto: false },
      { id: 'briefing_ausencia', nombre: 'No asistir al briefing', tipo: 'fijo', valor: 100, auto: false },
      { id: 'material', nombre: 'Falta de material obligatorio (por elemento)', tipo: 'fijo', valor: 100, auto: false },
      { id: 'zona_sucia', nombre: 'Dejar sucia la zona de trabajo', tipo: 'fijo', valor: 500, auto: false },
      { id: 'alcohol', nombre: 'Consumir alcohol durante la etapa', tipo: 'fijo', valor: 500, auto: false },
      { id: 'antideportiva', nombre: 'Conducta antideportiva (1.ª vez)', tipo: 'descalificacion', valor: 100, auto: false },
      { id: 'exclusion', nombre: 'Conducta antideportiva (2.ª vez)', tipo: 'exclusion', auto: false },
    ],
    // Umbrales para señalar tracks en revisión
    anomalias: { velocidadMaxKmh: 180, huecoMin: 5, huecoKm: 1, precisionMalaPct: 30, minPuntos: 30 },
  };

  const TIPOS_ESPECIALES = ['SALIDA', 'META', 'CP'];

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  function tipoWP(cfg, id) { return cfg.tiposWP.find((t) => t.id === id) || null; }
  function esPuntuable(cfg, wp) { return !!tipoWP(cfg, wp.tipo); }
  function aplica(wp, cat) { return !wp.categorias || wp.categorias.length === 0 || wp.categorias.includes(cat); }

  function puntosWP(cfg, wp, cat) {
    if (wp.puntos && wp.puntos[cat] != null && wp.puntos[cat] !== '') return Number(wp.puntos[cat]);
    const t = tipoWP(cfg, wp.tipo);
    return t ? Number(t.puntos[cat] || 0) : 0;
  }

  function radioWP(cfg, wp, cat) {
    if (wp.radio) return Number(wp.radio);
    const t = tipoWP(cfg, wp.tipo);
    if (t) return Number((t.radio && t.radio[cat]) || 100);
    return Number((cfg.radios && cfg.radios[wp.tipo]) || 150);
  }

  function colorWP(cfg, wp) {
    const t = tipoWP(cfg, wp.tipo);
    if (t) return t.color || '#1f6feb';
    return { SALIDA: '#111827', META: '#111827', CP: '#7c3aed' }[wp.tipo] || '#334155';
  }

  function inferirTipo(nombre) {
    const n = String(nombre || '').trim().toUpperCase();
    if (/^WPRR/.test(n)) return 'WPRR';
    if (/^WPR/.test(n)) return 'WPR';
    if (/^(SALIDA|START|DSS|INICIO)/.test(n)) return 'SALIDA';
    if (/^(META|FIN|FINISH|ASS|LLEGADA)/.test(n)) return 'META';
    if (/^(CP|CONTROL)/.test(n)) return 'CP';
    return 'WP';
  }

  function penal(cfg, id) { return cfg.penalizaciones.find((p) => p.id === id); }

  function puntosPenal(p, cantidad, puntosEtapa) {
    if (!p || !cantidad) return 0;
    let v = 0;
    if (p.tipo === 'por_minuto' || p.tipo === 'fijo') v = Number(p.valor || 0) * cantidad;
    else if (p.tipo === 'porcentaje') v = Math.round((Number(p.valor || 0) / 100) * Math.max(0, puntosEtapa) * cantidad);
    else if (p.tipo === 'descalificacion') v = Number(p.valor || 0) * cantidad;
    if (p.max != null && p.max !== '' && v > Number(p.max)) v = Number(p.max);
    return v;
  }

  /* ---------- Cálculo del resultado de un equipo en una etapa ---------- */
  // etapa: {id, nombre, fecha, offsetMin, horaLimite, ventanas:{cat:{desde,hasta}}, puntos:[...]}
  // track: {meta:{dorsal,equipo,categoria}, puntos:[{lat,lon,t,acc}]}
  // manual: {idPenalizacion: cantidad}
  // ajustes (correcciones del director de carrera):
  //   {wps: {idWP: {accion: 'anadir'|'quitar', motivo, fecha}}, puntos: [{valor, motivo, fecha}]}
  function calcularResultado(etapa, cfg, track, manual, ajustes) {
    const cat = track.meta.categoria;
    const off = etapa.offsetMin || 0;
    const pts = (track.puntos || []).filter((p) => p && isFinite(p.lat) && isFinite(p.lon) && p.t).sort((a, b) => a.t - b.t);
    const buenos = pts.filter((p) => p.acc == null || p.acc <= cfg.precisionMax);
    const wps = etapa.puntos.filter((w) => aplica(w, cat));
    const salidaWP = wps.find((w) => w.tipo === 'SALIDA');
    const metaWP = wps.find((w) => w.tipo === 'META');

    const res = {
      dorsal: track.meta.dorsal, equipo: track.meta.equipo || '', categoria: cat,
      salida: null, llegada: null, alcanzados: [], cps: [], puntosWP: 0,
      penalizaciones: [], nula: false, exclusion: false, motivoNula: '', total: 0,
      wpTrack: [], anulados: [], ajustePuntos: 0, correcciones: [],
      anomalias: detectarAnomalias(cfg, pts), numPuntos: pts.length,
    };

    // Hora de salida: último punto dentro del radio de salida antes de abandonarlo por primera vez
    if (salidaWP) {
      const rS = radioWP(cfg, salidaWP, cat);
      let dentro = null;
      for (const p of buenos) {
        if (dist(p, salidaWP) <= rS) dentro = p;
        else if (dentro) break;
      }
      res.salida = dentro ? dentro.t : null;
    } else if (buenos.length) {
      res.salida = buenos[0].t;
    }

    const add = (id, cantidad, extra) => {
      const p = penal(cfg, id);
      if (!p) return;
      res.penalizaciones.push(Object.assign({ id, nombre: p.nombre, cantidad, puntos: 0 }, extra || {}));
    };

    if (res.salida == null) {
      res.nula = true; res.motivoNula = 'No toma la salida';
      add('no_salida', 1);
    }

    // Llegada a meta: primer punto dentro del radio de meta después de la salida
    const desde = res.salida == null ? Infinity : res.salida;
    if (metaWP && res.salida != null) {
      const rM = radioWP(cfg, metaWP, cat);
      const p = buenos.find((q) => q.t > desde && dist(q, metaWP) <= rM);
      res.llegada = p ? p.t : null;
    }
    const hasta = res.llegada || Infinity;

    // WP puntuables y CP dentro del tramo salida–llegada
    for (const w of wps) {
      if (w.tipo === 'SALIDA' || w.tipo === 'META') continue;
      const r = radioWP(cfg, w, cat);
      let hit = null; let dmin = Infinity;
      for (const p of buenos) {
        if (p.t < desde || p.t > hasta) continue;
        const d = dist(p, w);
        if (d < dmin) dmin = d;
        if (d <= r) { hit = p; break; }
      }
      if (w.tipo === 'CP') res.cps.push({ id: w.id, nombre: w.nombre, t: hit ? hit.t : null, dmin: Math.round(dmin) });
      else if (hit && esPuntuable(cfg, w)) {
        const valor = puntosWP(cfg, w, cat);
        res.alcanzados.push({ id: w.id, nombre: w.nombre, tipo: w.tipo, t: hit.t, puntos: valor });
        res.puntosWP += valor;
      }
    }
    res.wpTrack = res.alcanzados.map((a) => a.id);
    res.puntosWPTrack = res.puntosWP;

    // Correcciones del director: dar por alcanzado o anular un WP
    const aj = ajustes || {};
    for (const [id, a] of Object.entries(aj.wps || {})) {
      const w = wps.find((x) => x.id === id);
      if (!w || !esPuntuable(cfg, w) || !a) continue;
      const i = res.alcanzados.findIndex((x) => x.id === id);
      const valor = puntosWP(cfg, w, cat);
      if (a.accion === 'quitar' && i >= 0) {
        const [q] = res.alcanzados.splice(i, 1);
        res.anulados.push(Object.assign(q, { motivo: a.motivo || '' }));
        res.puntosWP -= q.puntos;
        res.correcciones.push({ tipo: 'wp', id, texto: 'Anulado ' + w.nombre + ' (−' + q.puntos + ')', motivo: a.motivo || '', fecha: a.fecha });
      } else if (a.accion === 'anadir' && i < 0) {
        res.alcanzados.push({ id: w.id, nombre: w.nombre, tipo: w.tipo, t: null, puntos: valor, corregido: true, motivo: a.motivo || '' });
        res.puntosWP += valor;
        res.correcciones.push({ tipo: 'wp', id, texto: 'Dado por alcanzado ' + w.nombre + ' (+' + valor + ')', motivo: a.motivo || '', fecha: a.fecha });
      }
    }
    for (const [i, x] of (aj.puntos || []).entries()) {
      const v = Number(x.valor) || 0;
      if (!v) continue;
      res.ajustePuntos += v;
      res.correcciones.push({ tipo: 'puntos', indice: i, texto: (v > 0 ? '+' : '−') + Math.abs(v) + ' puntos', motivo: x.motivo || '', fecha: x.fecha });
    }

    if (!res.nula) {
      // Ventana de salida
      const v = etapa.ventanas && etapa.ventanas[cat];
      if (v) {
        const vd = horaAMs(etapa.fecha, v.desde, off);
        const vh = horaAMs(etapa.fecha, v.hasta, off);
        if (vd != null && res.salida < vd) add('salida_adelanto', Math.ceil((vd - res.salida) / 60000));
        if (vh != null && res.salida > vh) add('salida_retraso', Math.ceil((res.salida - vh) / 60000));
      }
      // Controles de paso (llegar antes de la hora no se penaliza)
      for (const c of res.cps) {
        const w = wps.find((x) => x.id === c.id);
        if (c.t == null) { add('cp_no_pasar', 1, { detalle: c.nombre }); continue; }
        const ch = horaAMs(etapa.fecha, w.hasta, off);
        if (ch != null && c.t > ch) {
          const pr = penal(cfg, 'cp_retraso');
          const lim = pr && pr.limiteMin;
          const min = Math.ceil((c.t - ch) / 60000);
          if (lim && min > lim) add('cp_no_pasar', 1, { detalle: c.nombre + ' fuera de horario' });
          else add('cp_retraso', min, { detalle: c.nombre });
        }
      }
      // Meta y hora límite (llegar antes de la hora no se penaliza)
      const lim = horaAMs(etapa.fecha, (etapa.horaLimiteCat && etapa.horaLimiteCat[cat]) || etapa.horaLimite, off);
      if (metaWP && res.llegada == null) {
        res.nula = true; res.motivoNula = 'No llega a meta';
        add('meta_fuera', 1);
      } else if (lim != null && res.llegada > lim) {
        const min = Math.ceil((res.llegada - lim) / 60000);
        const pr = penal(cfg, 'meta_retraso');
        if (pr && pr.limiteMin != null && min > pr.limiteMin) {
          res.nula = true; res.motivoNula = 'Llega a meta con ' + min + ' min de retraso';
          add('meta_fuera', 1);
        } else add('meta_retraso', min);
      }
    }

    // Penalizaciones manuales
    for (const [id, cant] of Object.entries(manual || {})) {
      const c = Number(cant);
      if (!c) continue;
      const p = penal(cfg, id);
      if (!p) continue;
      add(id, c, { manual: true });
      if (p.tipo === 'nula' || p.tipo === 'descalificacion') { res.nula = true; res.motivoNula = p.nombre; }
      if (p.tipo === 'exclusion') { res.exclusion = true; res.nula = true; res.motivoNula = p.nombre; }
    }

    // Puntos de cada penalización y total
    let resta = 0; let extraNula = 0;
    for (const pe of res.penalizaciones) {
      const p = penal(cfg, pe.id);
      pe.puntos = puntosPenal(p, pe.cantidad, res.puntosWP);
      if (p.tipo === 'descalificacion') extraNula += pe.puntos;
      else resta += pe.puntos;
    }
    res.total = (res.nula ? (extraNula ? -extraNula : 0) : res.puntosWP - resta) + res.ajustePuntos;
    return res;
  }

  /* ---------- Comparación con lo que calculó la app durante la etapa ---------- */
  // resumen: {wps: {idWP: t}, meta: t|null, puntos: n}. La app solo informa: manda el cálculo del panel.
  // Las diferencias señalan un fallo o un track manipulado, salvo las ya corregidas por el director.
  function compararConApp(res, resumen, etapa, cfg, ajustes, offsetMin) {
    if (!resumen) return;
    res.app = { puntos: Number(resumen.puntos) || 0, wps: Object.keys(resumen.wps || {}), meta: resumen.meta || null };
    const corregidos = new Set(Object.keys((ajustes && ajustes.wps) || {}));
    const nombre = (id) => { const w = etapa.puntos.find((x) => x.id === id); return w ? w.nombre : id; };
    const puntuable = (id) => { const w = etapa.puntos.find((x) => x.id === id); return w && esPuntuable(cfg, w); };
    const enTrack = new Set(res.wpTrack);
    for (const [id, t] of Object.entries(resumen.wps || {})) {
      if (!puntuable(id) || enTrack.has(id) || corregidos.has(id)) continue;
      res.anomalias.push('La app dio ' + nombre(id) + ' a las ' + msAHora(t, offsetMin) + '; el panel no lo encuentra en el track');
    }
    for (const id of res.wpTrack) {
      if (corregidos.has(id) || (resumen.wps || {})[id]) continue;
      res.anomalias.push('El panel encuentra ' + nombre(id) + ' en el track, pero la app no lo dio');
    }
    // Cortes de grabación anotados por la app (pantalla bloqueada, otra app, sin GPS), con el umbral de huecos de la configuración
    const umbral = ((cfg.anomalias && cfg.anomalias.huecoMin) || 5) * 60000;
    const dur = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : ''); };
    res.cortesApp = (resumen.interrupciones || []).filter((c) => c && c.hasta > c.desde);
    for (const c of res.cortesApp) {
      if (c.hasta - c.desde < umbral) continue;
      res.anomalias.push('La app estuvo ' + dur(c.hasta - c.desde) + ' sin grabar (' + msAHora(c.desde, offsetMin) + '–' + msAHora(c.hasta, offsetMin) + ', ' + (c.tipo || 'corte') + ')');
    }
    if (resumen.meta && !res.llegada) res.anomalias.push('La app dio la meta a las ' + msAHora(resumen.meta, offsetMin) + '; el panel no la encuentra en el track');
    if (!resumen.meta && res.llegada && !res.nula) res.anomalias.push('El panel encuentra la llegada a meta, pero la app no la dio');
  }

  /* ---------- Anomalías de un track ---------- */
  function detectarAnomalias(cfg, pts) {
    const a = cfg.anomalias || {};
    const out = [];
    if (pts.length < (a.minPuntos || 30)) out.push('Track con muy pocos puntos (' + pts.length + ')');
    let saltos = 0; let huecos = 0; let malos = 0;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1]; const q = pts[i];
      const dt = (q.t - p.t) / 1000;
      const d = dist(p, q);
      if (dt > 0 && (d / dt) * 3.6 > (a.velocidadMaxKmh || 180) && d > 300) saltos++;
      if (dt > (a.huecoMin || 5) * 60 && d > (a.huecoKm || 1) * 1000) huecos++;
    }
    for (const p of pts) if (p.acc != null && p.acc > cfg.precisionMax) malos++;
    if (saltos) out.push(saltos + ' salto(s) de posición imposibles');
    if (huecos) out.push(huecos + ' hueco(s) sin señal con desplazamiento');
    if (pts.length && (malos / pts.length) * 100 > (a.precisionMalaPct || 30)) out.push(Math.round((malos / pts.length) * 100) + ' % de puntos con mala precisión GPS');
    return out;
  }

  // Comparación con el resto de equipos de la misma categoría
  function anomaliasDeGrupo(resultados, etapa, cfg) {
    const porCat = {};
    for (const r of resultados) (porCat[r.categoria] = porCat[r.categoria] || []).push(r);
    for (const [cat, lista] of Object.entries(porCat)) {
      const total = etapa.puntos.filter((w) => aplica(w, cat) && esPuntuable(cfg, w)).length;
      const ns = lista.map((r) => r.alcanzados.length).sort((x, y) => x - y);
      const med = ns.length ? ns[Math.floor(ns.length / 2)] : 0;
      for (const r of lista) {
        const n = r.alcanzados.length;
        if (total && n === total && lista.length > 2) r.anomalias.push('Alcanza todos los WP de la etapa');
        if (med >= 4 && n < med * 0.25) r.anomalias.push('Muy pocos WP frente al resto de su categoría');
      }
    }
  }

  /* ---------- Huella encadenada del track (detecta ediciones) ---------- */
  function lineaHuella(p) { return p.lat.toFixed(6) + ',' + p.lon.toFixed(6) + ',' + p.t; }

  async function sha256(texto) {
    const c = (root.crypto && root.crypto.subtle) ? root.crypto : (typeof require === 'function' ? require('crypto').webcrypto : null);
    if (!c || !c.subtle) return null;
    const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function encadenar(hashPrevio, p) { return sha256((hashPrevio || '') + '|' + lineaHuella(p)); }

  async function huellaTrack(pts) {
    let h = '';
    for (const p of pts) { h = await encadenar(h, p); if (h == null) return null; }
    return h;
  }

  /* ---------- GPX ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function crearGPX(meta, pts, huella) {
    const l = [];
    l.push('<?xml version="1.0" encoding="UTF-8"?>');
    l.push('<gpx version="1.1" creator="Nomad Raid Challenge app" xmlns="http://www.topografix.com/GPX/1/1" xmlns:nrc="https://nomadraid.app/gpx/1">');
    l.push('<metadata><name>' + esc(meta.etapaNombre || meta.etapaId) + ' · dorsal ' + esc(meta.dorsal) + '</name><time>' + new Date().toISOString() + '</time>');
    l.push('<extensions><nrc:etapa>' + esc(meta.etapaId) + '</nrc:etapa><nrc:dorsal>' + esc(meta.dorsal) + '</nrc:dorsal><nrc:equipo>' + esc(meta.equipo) +
      '</nrc:equipo><nrc:categoria>' + esc(meta.categoria) + '</nrc:categoria><nrc:huella>' + esc(huella || '') + '</nrc:huella><nrc:simulado>' + (meta.simulado ? '1' : '0') + '</nrc:simulado>' +
      (meta.resumen ? '<nrc:resumen>' + esc(meta.resumen) + '</nrc:resumen><nrc:firma>' + esc(meta.firma || '') + '</nrc:firma>' : '') + '</extensions></metadata>');
    l.push('<trk><name>Dorsal ' + esc(meta.dorsal) + '</name><trkseg>');
    for (const p of pts) {
      l.push('<trkpt lat="' + p.lat.toFixed(6) + '" lon="' + p.lon.toFixed(6) + '"><time>' + new Date(p.t).toISOString() + '</time>' +
        (p.acc != null ? '<extensions><nrc:acc>' + Math.round(p.acc) + '</nrc:acc></extensions>' : '') + '</trkpt>');
    }
    l.push('</trkseg></trk></gpx>');
    return l.join('\n');
  }

  function tag(xml, nombre) {
    const m = xml.match(new RegExp('<(?:\\w+:)?' + nombre + '>([\\s\\S]*?)</(?:\\w+:)?' + nombre + '>'));
    return m ? m[1].trim().replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') : '';
  }

  function attr(s, nombre) {
    const m = s.match(new RegExp('\\b' + nombre + '\\s*=\\s*["\']([^"\']+)["\']'));
    return m ? Number(m[1]) : NaN;
  }

  function leerTrackGPX(xml) {
    const metaXml = (xml.match(/<metadata>[\s\S]*?<\/metadata>/) || [''])[0];
    const meta = {
      etapaId: tag(metaXml, 'etapa'), dorsal: tag(metaXml, 'dorsal'), equipo: tag(metaXml, 'equipo'),
      categoria: tag(metaXml, 'categoria'), simulado: tag(metaXml, 'simulado') === '1',
      resumenTexto: tag(metaXml, 'resumen'), firma: tag(metaXml, 'firma'),
    };
    const huella = tag(metaXml, 'huella');
    const puntos = [];
    const re = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>|<trkpt\b([^>]*)\/>/g;
    let m;
    while ((m = re.exec(xml))) {
      const at = m[1] || m[3] || '';
      const cuerpo = m[2] || '';
      const lat = attr(at, 'lat'); const lon = attr(at, 'lon');
      const ti = tag(cuerpo, 'time');
      const acc = tag(cuerpo, 'acc');
      if (isFinite(lat) && isFinite(lon) && ti) puntos.push({ lat, lon, t: Date.parse(ti), acc: acc ? Number(acc) : null });
    }
    let resumen = null;
    try { resumen = meta.resumenTexto ? JSON.parse(meta.resumenTexto) : null; } catch (e) { resumen = null; }
    return { meta, huella, puntos, resumen };
  }

  // Firma del resumen de la app: une la huella del track con el resumen, para que ninguno de los dos se pueda tocar
  function firmaResumen(huella, textoResumen) { return sha256((huella || '') + '|' + (textoResumen || '')); }

  // Waypoints desde GPX (<wpt>) o KML (<Placemark><Point>)
  function leerWaypoints(texto) {
    const out = [];
    let m;
    const reW = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/g;
    while ((m = reW.exec(texto))) {
      const lat = attr(m[1], 'lat'); const lon = attr(m[1], 'lon');
      if (isFinite(lat) && isFinite(lon)) out.push({ nombre: tag(m[2], 'name') || 'WP' + (out.length + 1), lat, lon });
    }
    const reP = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g;
    while ((m = reP.exec(texto))) {
      const cuerpo = m[1];
      if (!/<Point\b/.test(cuerpo)) continue;
      const c = tag(cuerpo, 'coordinates').split(',').map(Number);
      if (c.length >= 2 && isFinite(c[0]) && isFinite(c[1])) out.push({ nombre: tag(cuerpo, 'name') || 'WP' + (out.length + 1), lat: c[1], lon: c[0] });
    }
    return out;
  }

  /* ---------- Nombres automáticos de WP ---------- */
  // Siguiente nombre libre para un tipo: WP04, WPR03, CP2… SALIDA y META no llevan número.
  function siguienteNombre(puntos, tipo) {
    if (tipo === 'SALIDA' || tipo === 'META') return tipo;
    const ancho = tipo === 'CP' ? 1 : 2;
    let max = 0;
    for (const p of puntos) {
      const m = String(p.nombre || '').toUpperCase().match(new RegExp('^' + tipo + '(\\d+)'));
      if (m && inferirTipo(p.nombre) === inferirTipo(tipo + '1')) max = Math.max(max, Number(m[1]));
    }
    return tipo + String(max + 1).padStart(ancho, '0');
  }

  /* ---------- Waypoints de una etapa en GPX (para Google Earth u otros dispositivos) ---------- */
  function crearGPXWaypoints(etapa, cfg) {
    const l = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<gpx version="1.1" creator="Nomad Raid Challenge panel" xmlns="http://www.topografix.com/GPX/1/1">',
      '<metadata><name>' + esc(etapa.nombre) + '</name></metadata>'];
    for (const w of etapa.puntos) {
      const desc = esPuntuable(cfg, w) ? (cfg.categorias || []).map((c) => c + ': ' + puntosWP(cfg, w, c)).join(' · ') : w.tipo;
      l.push('<wpt lat="' + w.lat.toFixed(6) + '" lon="' + w.lon.toFixed(6) + '"><name>' + esc(w.nombre) + '</name><desc>' + esc(desc) + '</desc><type>' + esc(w.tipo) + '</type></wpt>');
    }
    l.push('</gpx>');
    return l.join('\n');
  }

  /* ---------- Clasificación general por categoría ---------- */
  // etapas: etapas que cuentan, en orden. resPorEtapa: {etapaId: [resultado, ...]}.
  // equipos: inscritos [{dorsal, equipo, categoria}]. Desempate del reglamento:
  // mejores puestos de etapa ordenados, después más WP del tipo más valioso, y así sucesivamente.
  function clasificacionGeneral(etapas, equipos, resPorEtapa, cfg) {
    // Orden de desempate: del último tipo de la lista al primero (WPRR, WPR, WP)
    const tipos = cfg.tiposWP.map((t) => t.id).reverse();
    const salida = {};
    for (const cat of cfg.categorias) {
      const filas = equipos.filter((e) => e.categoria === cat).map((e) => ({
        dorsal: String(e.dorsal), equipo: e.equipo || '', categoria: cat,
        porEtapa: {}, total: 0, excluido: false, cuenta: Object.fromEntries(tipos.map((t) => [t, 0])), puestos: [],
      }));
      if (!filas.length) continue;
      for (const et of etapas) {
        const lista = (resPorEtapa[et.id] || []).filter((r) => r.categoria === cat);
        const orden = lista.slice().sort((a, b) => b.total - a.total);
        for (const f of filas) {
          const r = lista.find((x) => String(x.dorsal) === f.dorsal);
          if (!r) { f.porEtapa[et.id] = { total: 0, sinTrack: true, pos: orden.length + 1 }; f.puestos.push(orden.length + 1); continue; }
          const pos = 1 + orden.filter((x) => x.total > r.total).length;
          f.porEtapa[et.id] = { total: r.total, nula: r.nula, pos, estado: r.estado };
          f.puestos.push(pos);
          f.total += r.total;
          if (r.exclusion) f.excluido = true;
          for (const a of r.alcanzados) if (f.cuenta[a.tipo] != null) f.cuenta[a.tipo]++;
        }
      }
      for (const f of filas) f.puestos.sort((a, b) => a - b);
      const comparar = (a, b) => {
        if (a.excluido !== b.excluido) return a.excluido ? 1 : -1;
        if (b.total !== a.total) return b.total - a.total;
        for (let i = 0; i < Math.max(a.puestos.length, b.puestos.length); i++) {
          if ((a.puestos[i] || 999) !== (b.puestos[i] || 999)) return (a.puestos[i] || 999) - (b.puestos[i] || 999);
        }
        for (const t of tipos) if (b.cuenta[t] !== a.cuenta[t]) return b.cuenta[t] - a.cuenta[t];
        return 0;
      };
      filas.sort(comparar);
      filas.forEach((f, i) => {
        f.pos = i && comparar(filas[i - 1], f) === 0 ? filas[i - 1].pos : i + 1;
        f.desempate = i && filas[i - 1].total === f.total && !f.excluido && comparar(filas[i - 1], f) !== 0;
      });
      salida[cat] = filas;
    }
    return { categorias: salida, tipos };
  }

  const NRC = {
    siguienteNombre, crearGPXWaypoints, clasificacionGeneral, compararConApp, firmaResumen,
    dist, bearing, horaAMs, msAHora, CONFIG_POR_DEFECTO, TIPOS_ESPECIALES, clonar,
    tipoWP, esPuntuable, aplica, puntosWP, radioWP, colorWP, inferirTipo, penal, puntosPenal,
    calcularResultado, detectarAnomalias, anomaliasDeGrupo,
    sha256, encadenar, huellaTrack, crearGPX, leerTrackGPX, leerWaypoints,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = NRC;
  else root.NRC = NRC;
})(typeof window !== 'undefined' ? window : globalThis);
