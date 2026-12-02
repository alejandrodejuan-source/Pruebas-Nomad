/* Nomad Raid Challenge — estilo del mapa vectorial (MapLibre).
   Colores de mapa topográfico: relieve sombreado, curvas de nivel, pistas en marrón según su estado. */
(function (root) {
  'use strict';
  const C = {
    mar: '#a9cbe0', tierra: '#f3eee2', agua: '#9ec5de', rio: '#5b9bd0',
    bosque: '#cde0b4', matorral: '#e1e6c3', pasto: '#e6edc8', cultivo: '#ede4c4', urbano: '#e4d9cf', arena: '#f1e3b4', roca: '#ddd6cc',
    curva: '#b58c5e', curvaTexto: '#8f6a43',
    pista: '#7a4413', sendero: '#3f3a36',
  };
  const ancho = (pares) => ['interpolate', ['exponential', 1.6], ['zoom']].concat(pares.flat());
  const pista = (id, filtro, dash, w) => ({
    id, type: 'line', source: 'mapa', 'source-layer': 'vias', minzoom: 11,
    filter: ['all', ['==', ['get', 'clase'], 'pista']].concat(filtro ? [filtro] : []),
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': C.pista, 'line-width': ancho([[11, w * 0.6], [14, w * 1.4], [18, w * 4]]), ...(dash ? { 'line-dasharray': dash } : {}) },
  });
  const carretera = (clase, casing, color, w, zmin) => [
    { id: 'via-' + clase + '-borde', type: 'line', source: 'mapa', 'source-layer': 'vias', minzoom: zmin, filter: ['==', ['get', 'clase'], clase],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': casing, 'line-width': ancho([[zmin, w * 0.5 + 0.6], [14, w * 1.6 + 1.5], [18, w * 5 + 3]]) } },
    { id: 'via-' + clase, type: 'line', source: 'mapa', 'source-layer': 'vias', minzoom: zmin, filter: ['==', ['get', 'clase'], clase],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': ancho([[zmin, w * 0.5], [14, w * 1.6], [18, w * 5]]) } },
  ];

  function estilo({ vector, relieve, glifos }) {
    const sources = {};
    const layers = [{ id: 'fondo', type: 'background', paint: { 'background-color': vector ? C.mar : '#e9e4da' } }];
    if (vector) sources.mapa = { type: 'vector', url: vector, attribution: '© OpenStreetMap (ODbL) · Copernicus DEM' };
    if (relieve) sources.relieve = { type: 'raster-dem', url: relieve, encoding: 'terrarium', tileSize: 256 };
    if (vector) {
      layers.push(
        { id: 'tierra', type: 'fill', source: 'mapa', 'source-layer': 'tierra', paint: { 'fill-color': C.tierra } },
        { id: 'usos', type: 'fill', source: 'mapa', 'source-layer': 'usos',
          paint: { 'fill-color': ['match', ['get', 'clase'], 'bosque', C.bosque, 'matorral', C.matorral, 'pasto', C.pasto, 'cultivo', C.cultivo, 'urbano', C.urbano, 'arena', C.arena, 'roca', C.roca, C.tierra], 'fill-opacity': 0.9 } },
      );
    }
    if (relieve) layers.push({ id: 'sombreado', type: 'hillshade', source: 'relieve', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#4a3b2c', 'hillshade-highlight-color': '#fffaf0', 'hillshade-accent-color': '#6b5640' } });
    if (vector) {
      layers.push(
        { id: 'agua', type: 'fill', source: 'mapa', 'source-layer': 'agua', paint: { 'fill-color': C.agua } },
        { id: 'rios', type: 'line', source: 'mapa', 'source-layer': 'rios', filter: ['!=', ['get', 'temporal'], 1], paint: { 'line-color': C.rio, 'line-width': ancho([[9, 0.6], [14, 1.5], [18, 4]]) } },
        { id: 'barrancos', type: 'line', source: 'mapa', 'source-layer': 'rios', filter: ['==', ['get', 'temporal'], 1], paint: { 'line-color': C.rio, 'line-opacity': 0.75, 'line-width': ancho([[12, 0.6], [14, 1.2], [18, 3]]), 'line-dasharray': [4, 2] } },
        { id: 'curvas', type: 'line', source: 'mapa', 'source-layer': 'curvas', filter: ['!=', ['get', 'maestra'], 1], paint: { 'line-color': C.curva, 'line-opacity': 0.55, 'line-width': ancho([[11, 0.4], [14, 0.6], [18, 1.2]]) } },
        { id: 'curvas-maestras', type: 'line', source: 'mapa', 'source-layer': 'curvas', filter: ['==', ['get', 'maestra'], 1], paint: { 'line-color': C.curva, 'line-opacity': 0.8, 'line-width': ancho([[9, 0.5], [14, 1.1], [18, 2]]) } },
        { id: 'senderos', type: 'line', source: 'mapa', 'source-layer': 'vias', minzoom: 13, filter: ['==', ['get', 'clase'], 'sendero'],
          paint: { 'line-color': C.sendero, 'line-width': ancho([[13, 0.8], [18, 2.2]]), 'line-dasharray': [1.2, 1.6] } },
        // Pistas: continua si es firme (grado 1-2), discontinua si no se sabe o es grado 3, punteada si es mala (4-5)
        pista('pistas-firmes', ['in', ['get', 'grado'], ['literal', ['1', '2']]], null, 1.3),
        pista('pistas', ['!', ['in', ['get', 'grado'], ['literal', ['1', '2', '4', '5']]]], [3, 1.5], 1.2),
        pista('pistas-malas', ['in', ['get', 'grado'], ['literal', ['4', '5']]], [1.2, 1.4], 1.1),
        ...carretera('servicio', '#b9b2a8', '#ffffff', 0.8, 13),
        ...carretera('local', '#a8a097', '#ffffff', 1.1, 12),
        ...carretera('secundaria', '#9c8f7e', '#fff7cf', 1.5, 10),
        ...carretera('principal', '#a3542a', '#f8c66d', 2.0, 7),
        ...carretera('autopista', '#8f3d12', '#ef8f4b', 2.4, 6),
      );
      if (glifos) {
        const halo = { 'text-halo-color': 'rgba(255,255,255,0.9)', 'text-halo-width': 1.4 };
        layers.push(
          { id: 'curvas-cotas', type: 'symbol', source: 'mapa', 'source-layer': 'curvas', minzoom: 13, filter: ['==', ['get', 'maestra'], 1],
            layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'ele']], 'text-font': ['regular'], 'text-size': 10, 'symbol-spacing': 350 },
            paint: { 'text-color': C.curvaTexto, ...halo } },
          { id: 'vias-nombres', type: 'symbol', source: 'mapa', 'source-layer': 'vias', minzoom: 13, filter: ['in', ['get', 'clase'], ['literal', ['principal', 'secundaria', 'local', 'autopista']]],
            layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'ref'], ['get', 'nombre']], 'text-font': ['regular'], 'text-size': 11 },
            paint: { 'text-color': '#3a332d', ...halo } },
          { id: 'cumbres', type: 'circle', source: 'mapa', 'source-layer': 'lugares', minzoom: 11, filter: ['==', ['get', 'clase'], 'cumbre'],
            paint: { 'circle-radius': 3, 'circle-color': '#6b4a2b', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
          { id: 'cumbres-nombres', type: 'symbol', source: 'mapa', 'source-layer': 'lugares', minzoom: 12, filter: ['==', ['get', 'clase'], 'cumbre'],
            layout: { 'text-field': ['case', ['has', 'ele'], ['concat', ['get', 'nombre'], '\n', ['to-string', ['get', 'ele']], ' m'], ['get', 'nombre']], 'text-font': ['regular'], 'text-size': 11, 'text-offset': [0, 0.9], 'text-anchor': 'top' },
            paint: { 'text-color': '#5a3e24', ...halo } },
          { id: 'lugares', type: 'symbol', source: 'mapa', 'source-layer': 'lugares', filter: ['!=', ['get', 'clase'], 'cumbre'],
            layout: { 'text-field': ['get', 'nombre'], 'text-font': ['medium'],
              'text-size': ['match', ['get', 'clase'], 'city', 17, 'town', 15, 'village', 13, 11], 'symbol-sort-key': ['match', ['get', 'clase'], 'city', 1, 'town', 2, 'village', 3, 4] },
            paint: { 'text-color': '#2b2520', ...halo } },
        );
      }
    }
    const st = { version: 8, sources, layers };
    if (glifos) st.glyphs = glifos;
    return st;
  }

  root.EstiloMapa = { estilo, colores: C };
})(typeof window !== 'undefined' ? window : globalThis);
