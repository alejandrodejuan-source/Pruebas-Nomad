/* Nomad Raid Challenge — porción del mapa de una etapa.
   Lee del mapa base (un archivo PMTiles v3 alojado en el servidor) solo las teselas de la zona de la
   etapa, pidiéndolas en pocos bloques grandes (peticiones HTTP por rangos), y monta con ellas un
   PMTiles nuevo y pequeño que se guarda en el móvil. Funciona en navegador y en Node (pruebas). */
(function (root) {
  'use strict';

  /* ---------- Utilidades binarias ---------- */
  function leerVarint(buf, pos) {
    let v = 0, mult = 1, b;
    do { b = buf[pos.i++]; v += (b & 0x7f) * mult; mult *= 128; } while (b & 0x80);
    return v;
  }
  function escribirVarint(arr, v) {
    while (v >= 0x80) { arr.push((v % 128) | 0x80); v = Math.floor(v / 128); }
    arr.push(v);
  }
  const u64 = (dv, o) => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296;
  function setU64(dv, o, v) { dv.setUint32(o, v % 4294967296, true); dv.setUint32(o + 4, Math.floor(v / 4294967296), true); }

  async function transformar(bytes, tipo, modo) {
    const s = new Blob([bytes]).stream().pipeThrough(modo === 'des' ? new DecompressionStream(tipo) : new CompressionStream(tipo));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  const descomprimir = (b, c) => (c === 2 ? transformar(b, 'gzip', 'des') : Promise.resolve(b));
  const comprimir = (b, c) => (c === 2 ? transformar(b, 'gzip', 'com') : Promise.resolve(b));

  /* ---------- Identificadores de tesela (curva de Hilbert, especificación PMTiles v3) ---------- */
  function rotar(n, xy, rx, ry) {
    if (ry === 0) { if (rx === 1) { xy[0] = n - 1 - xy[0]; xy[1] = n - 1 - xy[1]; } const t = xy[0]; xy[0] = xy[1]; xy[1] = t; }
  }
  function zxyAId(z, x, y) {
    let acc = 0;
    for (let i = 0; i < z; i++) acc += Math.pow(4, i);
    const n = Math.pow(2, z); let d = 0; const xy = [x, y];
    for (let s = n / 2; s >= 1; s /= 2) {
      const rx = (xy[0] & s) > 0 ? 1 : 0, ry = (xy[1] & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      rotar(s, xy, rx, ry);
    }
    return acc + d;
  }

  /* ---------- Cabecera y directorios ---------- */
  function leerCabecera(b) {
    const dv = new DataView(b.buffer, b.byteOffset, 127);
    const magia = String.fromCharCode(...b.slice(0, 7));
    if (magia !== 'PMTiles') throw new Error('El mapa base no es un archivo PMTiles');
    if (b[7] !== 3) throw new Error('Versión de PMTiles no admitida: ' + b[7]);
    return {
      rootOffset: u64(dv, 8), rootLength: u64(dv, 16), metaOffset: u64(dv, 24), metaLength: u64(dv, 32),
      leafOffset: u64(dv, 40), leafLength: u64(dv, 48), dataOffset: u64(dv, 56), dataLength: u64(dv, 64),
      clustered: b[96], internalCompression: b[97], tileCompression: b[98], tileType: b[99], minZoom: b[100], maxZoom: b[101],
      minLon: dv.getInt32(102, true) / 1e7, minLat: dv.getInt32(106, true) / 1e7, maxLon: dv.getInt32(110, true) / 1e7, maxLat: dv.getInt32(114, true) / 1e7,
      centerZoom: b[118], centerLon: dv.getInt32(119, true) / 1e7, centerLat: dv.getInt32(123, true) / 1e7,
    };
  }
  function leerDirectorio(b) {
    const p = { i: 0 }; const n = leerVarint(b, p); const e = new Array(n);
    let id = 0;
    for (let i = 0; i < n; i++) { id += leerVarint(b, p); e[i] = { tileId: id, runLength: 0, length: 0, offset: 0 }; }
    for (let i = 0; i < n; i++) e[i].runLength = leerVarint(b, p);
    for (let i = 0; i < n; i++) e[i].length = leerVarint(b, p);
    for (let i = 0; i < n; i++) { const v = leerVarint(b, p); e[i].offset = v === 0 && i > 0 ? e[i - 1].offset + e[i - 1].length : v - 1; }
    return e;
  }
  function escribirDirectorio(e) {
    const a = []; escribirVarint(a, e.length);
    let last = 0;
    for (const x of e) { escribirVarint(a, x.tileId - last); last = x.tileId; }
    for (const x of e) escribirVarint(a, x.runLength);
    for (const x of e) escribirVarint(a, x.length);
    for (let i = 0; i < e.length; i++) {
      const x = e[i];
      if (i > 0 && x.offset === e[i - 1].offset + e[i - 1].length) escribirVarint(a, 0); else escribirVarint(a, x.offset + 1);
    }
    return new Uint8Array(a);
  }
  function buscar(dir, id) {
    let lo = 0, hi = dir.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (dir[m].tileId < id) lo = m + 1; else if (dir[m].tileId > id) hi = m - 1; else return dir[m]; }
    if (hi >= 0) { const e = dir[hi]; if (e.runLength === 0) return e; if (id - e.tileId < e.runLength) return e; }
    return null;
  }

  /* ---------- Lectura por rangos ---------- */
  function lectorHTTP(url) {
    return async function (desde, longitud) {
      let ultimo;
      for (let intento = 0; intento < 4; intento++) {
        try {
          const r = await fetch(url, { headers: { Range: 'bytes=' + desde + '-' + (desde + longitud - 1) }, cache: 'no-store' });
          if (r.status === 200) throw new Error('El servidor del mapa no admite descargas por partes (rangos HTTP)');
          if (r.status === 404) throw new Error('el archivo del mapa no está en el servidor');
          if (r.status !== 206) throw new Error('El servidor del mapa respondió ' + r.status);
          const b = new Uint8Array(await r.arrayBuffer());
          if (b.length !== longitud) throw new Error('Respuesta incompleta');
          return b;
        } catch (e) {
          ultimo = e;
          if (/no admite|no está en el servidor/.test(e.message)) throw e;
          await new Promise((res) => setTimeout(res, 800 * (intento + 1) * (intento + 1)));
        }
      }
      throw ultimo;
    };
  }

  function rangoTeselas(bbox, z) {
    const [w, s, e, n] = bbox;
    const tx = (lon) => Math.floor(((lon + 180) / 360) * 2 ** z);
    const ty = (lat) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
    const max = 2 ** z - 1, cl = (v) => Math.max(0, Math.min(max, v));
    return { x0: cl(tx(w)), x1: cl(tx(e)), y0: cl(ty(n)), y1: cl(ty(s)) };
  }

  /* ---------- Planificar: qué teselas hacen falta y cuánto ocupan ---------- */
  // Devuelve un plan con el tamaño a descargar; ejecutar(plan) hace la descarga y monta el archivo.
  async function planificar(url, bbox, opciones) {
    const leer = (opciones && opciones.lector) || lectorHTTP(url);
    const ini = await leer(0, 16384);
    const cab = leerCabecera(ini);
    let raiz;
    if (cab.rootOffset + cab.rootLength <= 16384) raiz = ini.slice(cab.rootOffset, cab.rootOffset + cab.rootLength);
    else raiz = await leer(cab.rootOffset, cab.rootLength);
    const dirRaiz = leerDirectorio(await descomprimir(raiz, cab.internalCompression));
    const hojas = new Map();
    async function entrada(id) {
      let dir = dirRaiz;
      for (let prof = 0; prof < 4; prof++) {
        const e = buscar(dir, id);
        if (!e) return null;
        if (e.runLength > 0) return e;
        const k = e.offset;
        if (!hojas.has(k)) hojas.set(k, leerDirectorio(await descomprimir(await leer(cab.leafOffset + e.offset, e.length), cab.internalCompression)));
        dir = hojas.get(k);
      }
      return null;
    }
    const zmax = Math.min(cab.maxZoom, (opciones && opciones.zmax) || cab.maxZoom);
    const pedidas = [];
    for (let z = cab.minZoom; z <= zmax; z++) {
      const r = rangoTeselas(bbox, z);
      for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) {
        const id = zxyAId(z, x, y);
        const e = await entrada(id);
        if (e) pedidas.push({ id, offset: e.offset, length: e.length });
      }
    }
    pedidas.sort((a, b) => a.id - b.id);
    const unicas = new Map(); for (const p of pedidas) unicas.set(p.offset, p.length);
    const bytes = [...unicas.values()].reduce((s, v) => s + v, 0);
    const meta = cab.metaLength ? await leer(cab.metaOffset, cab.metaLength) : new Uint8Array(0);
    return { url, bbox, cab, pedidas, unicas, bytes, teselas: pedidas.length, meta, leer };
  }

  // Agrupa las teselas en bloques contiguos del archivo para hacer pocas peticiones
  function bloques(unicas, huecoMax, bloqueMax) {
    const l = [...unicas.entries()].map(([o, n]) => ({ o, n })).sort((a, b) => a.o - b.o);
    const out = [];
    for (const t of l) {
      const ult = out[out.length - 1];
      if (ult && t.o - (ult.o + ult.n) <= huecoMax && t.o + t.n - ult.o <= bloqueMax) ult.n = Math.max(ult.n, t.o + t.n - ult.o);
      else out.push({ o: t.o, n: t.n });
    }
    return out;
  }

  async function ejecutar(plan, onProgreso, raizMax) {
    raizMax = raizMax || 16384 - 127;
    const { cab, leer } = plan;
    const lista = bloques(plan.unicas, 256 * 1024, 8 * 1024 * 1024);
    const total = lista.reduce((s, b) => s + b.n, 0);
    const datos = new Map(); let hecho = 0;
    const cola = lista.slice();
    async function trabajador() {
      while (cola.length) {
        const b = cola.shift();
        const buf = await leer(cab.dataOffset + b.o, b.n);
        for (const [o, n] of plan.unicas) if (o >= b.o && o + n <= b.o + b.n) datos.set(o, buf.subarray(o - b.o, o - b.o + n));
        hecho += b.n;
        if (onProgreso) onProgreso(hecho, total);
      }
    }
    await Promise.all([trabajador(), trabajador(), trabajador()]);

    // Montar el PMTiles nuevo: contenidos únicos en orden de tesela
    const partes = []; const nuevoOffset = new Map(); let off = 0;
    const entradas = [];
    for (const p of plan.pedidas) {
      if (!nuevoOffset.has(p.offset)) { nuevoOffset.set(p.offset, off); partes.push(datos.get(p.offset)); off += p.length; }
      const o = nuevoOffset.get(p.offset);
      const u = entradas[entradas.length - 1];
      if (u && u.offset === o && u.tileId + u.runLength === p.id) u.runLength++;
      else entradas.push({ tileId: p.id, offset: o, length: p.length, runLength: 1 });
    }
    const ic = cab.internalCompression;
    let raiz = await comprimir(escribirDirectorio(entradas), ic);
    let hojas = new Uint8Array(0);
    if (raiz.length > raizMax) {
      // Directorios hoja: bloques de 4096 entradas apuntados desde la raíz
      const raizE = []; const trozos = []; let lo = 0;
      for (let i = 0; i < entradas.length; i += 4096) {
        const h = await comprimir(escribirDirectorio(entradas.slice(i, i + 4096)), ic);
        raizE.push({ tileId: entradas[i].tileId, offset: lo, length: h.length, runLength: 0 });
        trozos.push(h); lo += h.length;
      }
      raiz = await comprimir(escribirDirectorio(raizE), ic);
      hojas = new Uint8Array(lo); let p = 0; for (const t of trozos) { hojas.set(t, p); p += t.length; }
    }
    const meta = plan.meta;
    const h = new Uint8Array(127); const dv = new DataView(h.buffer);
    h.set([80, 77, 84, 105, 108, 101, 115], 0); h[7] = 3;
    const oRaiz = 127, oMeta = oRaiz + raiz.length, oHojas = oMeta + meta.length, oDatos = oHojas + hojas.length;
    setU64(dv, 8, oRaiz); setU64(dv, 16, raiz.length); setU64(dv, 24, oMeta); setU64(dv, 32, meta.length);
    setU64(dv, 40, oHojas); setU64(dv, 48, hojas.length); setU64(dv, 56, oDatos); setU64(dv, 64, off);
    setU64(dv, 72, plan.pedidas.length); setU64(dv, 80, entradas.length); setU64(dv, 88, nuevoOffset.size);
    // zoom máximo real de lo descargado: el de la última tesela (los identificadores crecen con el zoom)
    const ultimoId = plan.pedidas.length ? plan.pedidas[plan.pedidas.length - 1].id : 0;
    let zm = cab.minZoom; while (zm < cab.maxZoom && zxyAId(zm + 1, 0, 0) <= ultimoId) zm++;
    h[96] = 1; h[97] = ic; h[98] = cab.tileCompression; h[99] = cab.tileType; h[100] = cab.minZoom; h[101] = zm;
    const [w, s, e, n] = plan.bbox;
    dv.setInt32(102, Math.round(Math.max(w, cab.minLon) * 1e7), true); dv.setInt32(106, Math.round(Math.max(s, cab.minLat) * 1e7), true);
    dv.setInt32(110, Math.round(Math.min(e, cab.maxLon) * 1e7), true); dv.setInt32(114, Math.round(Math.min(n, cab.maxLat) * 1e7), true);
    h[118] = Math.min(zm, 12); dv.setInt32(119, Math.round(((w + e) / 2) * 1e7), true); dv.setInt32(123, Math.round(((s + n) / 2) * 1e7), true);
    return new Blob([h, raiz, meta, hojas, ...partes], { type: 'application/octet-stream' });
  }

  const MapaEtapa = { planificar, ejecutar, zxyAId, leerCabecera, leerDirectorio, rangoTeselas };
  if (typeof module !== 'undefined' && module.exports) module.exports = MapaEtapa;
  else root.MapaEtapa = MapaEtapa;
})(typeof window !== 'undefined' ? window : globalThis);
