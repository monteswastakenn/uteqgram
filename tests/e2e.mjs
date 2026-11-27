// Pruebas E2E de UTEQGram con Chrome real (puppeteer-core).
import puppeteer from 'puppeteer-core';
import fs from 'fs';

const BASE = process.argv[2] || 'http://localhost:8080';
const OUT = process.argv[3] || './shots';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${name} ${detail}`);
};
const wait = ms => new Promise(r => setTimeout(r, ms));
// Emula sin red en la página Y en el Service Worker (son targets distintos).
async function setOffline(browser, page, offline) {
  await page.setOfflineMode(offline);
  for (const t of browser.targets().filter(t => t.type() === 'service_worker')) {
    const s = await t.createCDPSession();
    await s.send('Network.enable');
    await s.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  }
}
const tap = (page, sel) => page.$eval(sel, e => e.click());

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-first-run']
});
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 860, isMobile: true, deviceScaleFactor: 2 });

// Las escrituras a Supabase se simulan para no ensuciar la base de producción.
const posted = [];
await page.setRequestInterception(true);
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
page.on('request', req => {
  if (req.method() === 'OPTIONS' && req.url().includes('/rest/v1/posts')) {
    return req.respond({ status: 204, headers: CORS, body: '' });
  }
  if (req.method() === 'POST' && req.url().includes('/rest/v1/posts')) {
    posted.push(JSON.parse(req.postData()));
    return req.respond({ status: 201, headers: CORS, body: '' });
  }
  req.continue();
});

// P01 Home carga y SW toma control
let t0 = Date.now();
await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
const loadMs = Date.now() - t0;
await page.waitForFunction(() => navigator.serviceWorker.controller || false, { timeout: 15000 }).catch(() => {});
await page.reload({ waitUntil: 'networkidle0' });
const sw = await page.evaluate(() => !!navigator.serviceWorker.controller);
check('P01', 'Home carga y Service Worker controla la página', sw, `carga ${loadMs} ms`);

// P02 Manifest válido
const man = await page.evaluate(async () => {
  const href = document.querySelector('link[rel=manifest]').href;
  const m = await (await fetch(href)).json();
  return { name: m.name, display: m.display, icons: m.icons.map(i => i.sizes + (i.purpose ? ' ' + i.purpose : '')) };
});
const okMan = man.display === 'standalone' && man.icons.some(i => i.startsWith('192x192')) && man.icons.some(i => i.startsWith('512x512'));
check('P02', 'Manifest con display standalone e íconos 192/512', okMan, man.icons.join(', '));

// P03 Feed con datos remotos
await page.waitForSelector('.shared-moment-card');
const feed = await page.evaluate(() => ({
  cards: document.querySelectorAll('.shared-moment-card').length,
  source: document.querySelector('#data-source').textContent,
  net: document.querySelector('#net-status').textContent
}));
check('P03', 'Feed renderizado en cliente con datos remotos (Supabase)', feed.cards > 0 && feed.source.includes('Supabase'), `${feed.cards} tarjetas · "${feed.source}" · ${feed.net}`);
await page.screenshot({ path: `${OUT}/01-home-online.png` });

// P04 Cache del app shell
const caches = await page.evaluate(async () => {
  const keys = await caches.keys();
  const st = await caches.open(keys.find(k => k.startsWith('static')));
  return { keys, n: (await st.keys()).length };
});
check('P04', 'App shell precacheado (Cache Storage)', caches.n >= 20, `${caches.keys.join(', ')} · ${caches.n} recursos`);

// P05 Datos locales en IndexedDB
const idbPosts = await page.evaluate(() => readAllData('posts').then(d => d.length));
check('P05', 'Posts guardados en IndexedDB (store posts)', idbPosts === feed.cards, `${idbPosts} registros`);

// P06 Vista de detalle (ruta cliente)
await page.click('.shared-moment-card');
await page.waitForSelector('#detail-view:not([hidden]) .detail-card');
const det = await page.evaluate(() => ({ hash: location.hash, h: document.querySelector('.detail-card h4')?.textContent, feedHidden: document.querySelector('#feed-view').hidden }));
check('P06', 'Vista de detalle generada en cliente (#/post/:id)', det.hash.startsWith('#/post/') && det.h && det.feedHidden, `${det.hash} · "${det.h}"`);
await page.screenshot({ path: `${OUT}/02-detalle.png` });
await page.click('#detail-view a[href="#/"]');
await page.waitForSelector('#feed-view:not([hidden])');
check('P07', 'Regreso del detalle al Home', true);

// P08 Pantalla de ayuda
await page.goto(BASE + '/help/', { waitUntil: 'networkidle0' });
const helpH = await page.$eval('.help-content h4', e => e.textContent);
check('P08', 'Pantalla de Ayuda', helpH === 'Ayuda');
await page.screenshot({ path: `${OUT}/03-ayuda.png` });

// P09 Validación de formulario
await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
await tap(page, '#share-image-button');
await wait(400);
await tap(page, '#post-btn');
await wait(400);
const toast = await page.$eval('.mdl-snackbar__text', e => e.textContent);
check('P09', 'Validación: no publica con campos vacíos', toast.includes('título') && posted.length === 0, `"${toast}"`);
await tap(page, '#close-create-post-modal-btn');
await wait(400);

// P10 Modo offline: feed desde IndexedDB
await setOffline(browser, page, true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.shared-moment-card', { timeout: 10000 }).catch(() => {});
await wait(1200);
const off = await page.evaluate(() => ({
  cards: document.querySelectorAll('.shared-moment-card').length,
  source: document.querySelector('#data-source').textContent,
  net: document.querySelector('#net-status').textContent
}));
check('P10', 'Sin conexión: la app abre y muestra datos locales', off.cards === feed.cards && /IndexedDB/.test(off.source), `${off.cards} tarjetas · "${off.source}" · ${off.net}`);
check('P11', 'Indicador de conexión muestra "Sin conexión"', off.net === 'Sin conexión');
await page.screenshot({ path: `${OUT}/04-offline.png` });

// P12 Publicar sin conexión → cola sync-posts
await tap(page, '#share-image-button');
await wait(400);
await page.evaluate(() => {
  document.querySelector('#title').value = 'Prueba offline E2E';
  document.querySelector('#location').value = 'Edificio de Docencia';
});
await tap(page, '#post-btn');
await wait(1200);
const pend = await page.evaluate(() => readAllData('sync-posts').then(d => ({ n: d.length, badge: document.querySelectorAll('.pending-badge').length })));
check('P12', 'Post creado offline queda en IndexedDB (sync-posts) con badge', pend.n === 1 && pend.badge === 1, `${pend.n} en cola`);
await page.screenshot({ path: `${OUT}/05-post-pendiente.png` });

// P13 Página no cacheada sin red → offline.html
await page.goto(BASE + '/no-existe-' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
const offTitle = await page.title();
check('P13', 'Ruta no cacheada sin red muestra página offline', offTitle.includes('Sin conexión'), `"${offTitle}"`);
await page.screenshot({ path: `${OUT}/06-offline-fallback.png` });

// P14 Volver a línea → sincronización de la cola
await setOffline(browser, page, false);
await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
const synced = await page.evaluate(() => syncPendingPosts().then(n => readAllData('sync-posts').then(d => ({ sent: n, left: d.length }))));
check('P14', 'Al reconectar se envía la cola y se vacía', synced.sent === 1 && synced.left === 0 && posted.some(p => p.title === 'Prueba offline E2E'), `enviados ${synced.sent} · restantes ${synced.left} · POST simulado`);

await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} pruebas aprobadas`);
process.exit(failed ? 1 : 0);
