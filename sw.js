const CACHE_NAME = 'solar-extinction-singleplayer-v06-2';
const CORE_ASSETS = ['./','./index.html','./src/main.js','./src/styles.css','./manifest.webmanifest','./icons/app-icon.svg','./icons/apple-touch-icon.png'];
const TEXTURE_ASSETS = ['./assets/materials/pbr_atlas_basecolor_mobile.webp','./assets/materials/pbr_atlas_normal_mobile.webp','./assets/materials/pbr_atlas_orm_mobile.webp'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{const cache=await caches.open(CACHE_NAME);await cache.addAll(CORE_ASSETS);await Promise.all(TEXTURE_ASSETS.map(async url=>{try{await cache.add(url);}catch(_){}}));await self.skipWaiting();})());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('solar-extinction-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request=event.request;if(request.method!=='GET')return;
  const url=new URL(request.url);if(url.origin!==self.location.origin)return;
  const isDocument=request.mode==='navigate'||url.pathname.endsWith('.html')||url.pathname.endsWith('.js')||url.pathname.endsWith('.css')||url.pathname.endsWith('.webmanifest');
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    if(isDocument){try{const response=await fetch(request);if(response.ok)cache.put(request,response.clone());return response;}catch(_){return (await cache.match(request))||(await cache.match('./index.html'));}}
    const cached=await cache.match(request);if(cached)return cached;
    try{const response=await fetch(request);if(response.ok)cache.put(request,response.clone());return response;}catch(_){return (await cache.match('./index.html'));}
  })());
});
