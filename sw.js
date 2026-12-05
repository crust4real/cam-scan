/* Cam Scan service worker — Cam Plants' rule: network first, cache as
   fallback, so a fresh deploy always wins and the app still opens with no
   signal. The two models (from Hugging Face) are cached by transformers.js
   in its own browser cache, not here. */
const CACHE = 'cam-scan-v3';
const SHELL = [
  './',
  'index.html',
  'assets/app.css',
  'assets/app.js',
  'assets/art.js',
  'assets/openai.js',
  'assets/plant-model.js',
  'assets/food-model.js',
  'assets/plant-head.json',
  'assets/age-words.json',
  'assets/foods.json',
  'assets/model1-words.json',
  'assets/model1-words.bin',
  'assets/notfood-words.json',
  'assets/notfood-words.bin',
  'assets/img/buckwheat-60-days.jpg',
  'assets/img/sample-iceplant.jpg',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'manifest.webmanifest'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const own = req.url.startsWith(self.location.origin);
  /* the font is the only other thing the shell needs offline */
  const font = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(req.url);
  if(!own && !font) return;
  const fallback = () => caches.match(req)
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
    .then(hit => hit || new Response('', { status: 504, statusText: 'Offline' }));
  e.respondWith(
    fetch(req)
      .then(res => {
        if(res && (res.ok || res.type === 'opaque')){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? 'index.html' : req, copy));
        }
        return res;
      })
      .catch(fallback)
  );
});
