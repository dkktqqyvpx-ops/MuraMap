(function () {
  'use strict';

  const base = new URL('.', location.href).href;

  function kind(name) { return ['==', ['get', 'kind'], name]; }

  window.muraMapStyle = function (lang) {
    return {
      version: 8,
      glyphs: base + 'assets/glyphs/{fontstack}/{range}.pbf',
      sources: {
        base: {
          type: 'geojson',
          data: base + 'data/basemap.geojson',
          attribution: 'Natural Earth'
        },
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 19,
          attribution: '© OpenStreetMap'
        }
      },
      layers: [
        { id: 'base-water', type: 'background', paint: { 'background-color': '#AAD3DF' } },
        { id: 'base-land', type: 'fill', source: 'base', filter: kind('land'), paint: { 'fill-color': '#E3E0D8' } },
        { id: 'base-kz', type: 'fill', source: 'base', filter: kind('kz'), paint: { 'fill-color': '#F6F0E2' } },
        { id: 'base-lake', type: 'fill', source: 'base', filter: kind('lake'), paint: { 'fill-color': '#AAD3DF' } },
        { id: 'base-road', type: 'line', source: 'base', filter: kind('road'), paint: { 'line-color': '#D8B98A', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 10, 3] } },
        { id: 'base-border', type: 'line', source: 'base', filter: kind('kz'), paint: { 'line-color': '#8A6A7F', 'line-width': 1.4 } },
        { id: 'base-city', type: 'circle', source: 'base', filter: ['all', kind('city'), ['any', ['==', ['get', 'rank'], 1], ['>=', ['zoom'], 5.5]]], paint: { 'circle-radius': 2.5, 'circle-color': '#4A5A5E' } },
        {
          id: 'base-city-name',
          type: 'symbol',
          source: 'base',
          filter: ['all', kind('city'), ['any', ['==', ['get', 'rank'], 1], ['>=', ['zoom'], 5.5]]],
          layout: {
            'text-field': ['get', 'name_' + lang],
            'text-font': ['MuraSans'],
            'text-size': 11,
            'text-offset': [0, 0.5],
            'text-anchor': 'top'
          },
          paint: { 'text-color': '#33444A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 }
        },
        { id: 'osm', type: 'raster', source: 'osm' }
      ]
    };
  };
})();
