const VERSION = 'mura-v4';
const SHELL = VERSION + '-shell';
const DATA = VERSION + '-data';
const TILES = VERSION + '-tiles';
const VENDOR = VERSION + '-vendor';

const TILE_LIMIT = 400;

const CORE_FILES = [
  'index.html',
  'map.html',
  'scan.html',
  'offline.html',
  'css/style.css',
  'css/map.css',
  'css/scan.css',
  'css/vendor/maplibre-gl.css',
  'js/config.js',
  'js/main.js',
  'js/map.js',
  'js/map-style.js',
  'js/scan.js',
  'js/mura-qr.js',
  'js/pwa.js',
  'js/vendor/html5-qrcode.min.js',
  'js/vendor/maplibre-gl.js',
  'assets/glyphs/MuraSans/0-255.pbf',
  'assets/glyphs/MuraSans/1024-1279.pbf',
  'assets/glyphs/MuraSans/8192-8447.pbf'
];

const EXTRA_FILES = [
  './',
  'guide.html',
  'routes.html',
  'manifest.webmanifest',
  'css/guide.css',
  'css/routes.css',
  'js/guide.js',
  'js/routes.js',
  'assets/favicon.svg',
  'assets/hero.jpg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png'
];

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;700&family=Noto+Serif:wght@500;700&display=swap&subset=cyrillic,cyrillic-ext,latin';

const NETWORK_TIMEOUT = 4000;

const DATA_FILES = [
  'data/objects.json',
  'data/objects.geojson',
  'data/routes.json',
  'data/basemap.geojson'
];

function fresh(url) {
  return new Request(url, { cache: 'reload' });
}

async function addPhotos(shell, data) {
  const response = await data.match('data/objects.json');
  const list = (await response.json()).objects || [];
  await Promise.all(list.map(function (item) {
    return item.photo ? shell.add(fresh(item.photo)).catch(function () {}) : null;
  }));
}

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    const shell = await caches.open(SHELL);
    const data = await caches.open(DATA);
    const vendor = await caches.open(VENDOR);

    await shell.addAll(CORE_FILES.map(fresh));
    await data.addAll(DATA_FILES.map(fresh));

    await Promise.all(EXTRA_FILES.map(function (url) {
      return shell.add(fresh(url)).catch(function () {});
    }));
    await addPhotos(shell, data).catch(function () {});
    await vendor.add(FONT_CSS).catch(function () {});

    self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.map(function (key) {
      return key.indexOf(VERSION) === 0 ? null : caches.delete(key);
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (event) {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map(function (key) {
    return cache.delete(key);
  }));
}

function emptyResponse() {
  return new Response('', { status: 504, statusText: 'Offline' });
}

function fetchWithTimeout(request) {
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () { reject(new Error('timeout')); }, NETWORK_TIMEOUT);
    fetch(request).then(function (response) {
      clearTimeout(timer);
      resolve(response);
    }, function (err) {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetchWithTimeout(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    return emptyResponse();
  }
}

async function cacheFirst(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(request, response.clone());
      if (limit) trim(cacheName, limit);
    }
    return response;
  } catch (err) {
    return emptyResponse();
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request) || await cache.match(request.url);

  const network = fetch(request).then(function (response) {
    if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
    return response;
  }).catch(function () { return null; });

  if (cached) return cached;
  const response = await network;
  return response || emptyResponse();
}

async function handleNavigation(request) {
  try {
    const response = await fetchWithTimeout(request);
    const cache = await caches.open(SHELL);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;

    const shell = await caches.open(SHELL);
    const name = new URL(request.url).pathname.split('/').pop() || 'index.html';
    const page = await shell.match(name, { ignoreSearch: true });
    if (page) return page;

    const offline = await shell.match('offline.html');
    return offline || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (sameOrigin && /\/data\/.+\.(json|geojson)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request, DATA));
    return;
  }

  if (sameOrigin) {
    event.respondWith(staleWhileRevalidate(request, SHELL));
    return;
  }

  if (url.hostname.indexOf('tile.openstreetmap.org') !== -1) {
    event.respondWith(cacheFirst(request, TILES, TILE_LIMIT));
    return;
  }

  if (url.hostname.indexOf('fonts.googleapis.com') !== -1 ||
      url.hostname.indexOf('fonts.gstatic.com') !== -1) {
    event.respondWith(cacheFirst(request, VENDOR));
  }
});
