// costruisci.mjs — prepara la copia pubblicabile del gioco Tappi (GitHub Pages / app Play Store).
// Non modifica i file del gioco: legge tappi/ e scrive una cartella nuova pronta da pubblicare.
//   node costruisci.mjs <cartella gioco> <cartella uscita> <cartella cache>
// Cosa fa:
//  - copia i file del gioco (esclusi docs/, test/, anteprima/, schizzi/, pagine *-prova.html, .md)
//  - mette Three.js (solo i file usati) in esterni/three/ e riscrive l'importmap: niente CDN
//  - scarica i font Google in esterni/font/ e sostituisce il link: niente CDN
//  - genera un sw.js nuovo che tiene in memoria TUTTI i file al primo avvio (gioco senza rete)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const [SRC, OUT, CACHE] = process.argv.slice(2).map((p) => path.resolve(p));
if (!SRC || !OUT || !CACHE) { console.error('uso: node costruisci.mjs <gioco> <uscita> <cache>'); process.exit(2); }
const THREE_VER = '0.180.0';
const ESCLUDI_DIR = new Set(['docs', 'test', 'anteprima', 'schizzi', 'node_modules', '.git']);
const escludiFile = (n, dir) => n === 'sw.js' || /-prova\.html$/.test(n) || /\.(sh|map)$/.test(n) || (dir === '' && /\.md$/.test(n)) || n.startsWith('.');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });

// 1) copia del gioco
function copia(dirRel) {
  for (const e of fs.readdirSync(path.join(SRC, dirRel), { withFileTypes: true })) {
    const rel = path.join(dirRel, e.name);
    if (e.isDirectory()) { if (!ESCLUDI_DIR.has(e.name)) copia(rel); continue; }
    if (escludiFile(e.name, dirRel) || /^audio\/telecronaca\/testi-.*\.json$/.test(rel.split(path.sep).join('/'))) continue;
    fs.mkdirSync(path.join(OUT, dirRel), { recursive: true });
    fs.copyFileSync(path.join(SRC, rel), path.join(OUT, rel));
  }
}
copia('');

// 2) Three.js locale
const threeDir = path.join(CACHE, `three-${THREE_VER}`);
if (!fs.existsSync(path.join(threeDir, 'build/three.module.js'))) {
  fs.mkdirSync(threeDir, { recursive: true });
  execSync(`npm pack three@${THREE_VER} --silent`, { cwd: CACHE });
  execSync(`tar xzf three-${THREE_VER}.tgz -C ${threeDir} --strip-components=1`, { cwd: CACHE });
}
const T_OUT = path.join(OUT, 'esterni/three');
for (const f of ['build/three.module.js', 'build/three.core.js']) {
  fs.mkdirSync(path.dirname(path.join(T_OUT, f)), { recursive: true });
  fs.copyFileSync(path.join(threeDir, f), path.join(T_OUT, f));
}
const tuttiJs = [];
(function scan(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) scan(p); else if (/\.(js|html)$/.test(e.name)) tuttiJs.push(p); } })(OUT);
const reImp = /(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g;
const daFare = [];
for (const f of tuttiJs) for (const m of fs.readFileSync(f, 'utf8').matchAll(reImp)) if (m[1].startsWith('three/addons/')) daFare.push(m[1].slice('three/addons/'.length));
const fatti = new Set();
while (daFare.length) {
  const rel = path.normalize(daFare.pop());
  if (fatti.has(rel)) continue; fatti.add(rel);
  const srcF = path.join(threeDir, 'examples/jsm', rel);
  if (!fs.existsSync(srcF)) throw new Error('addon mancante: ' + rel);
  const dst = path.join(T_OUT, 'examples/jsm', rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(srcF, dst);
  for (const m of fs.readFileSync(srcF, 'utf8').matchAll(reImp)) if (m[1].startsWith('.')) daFare.push(path.join(path.dirname(rel), m[1]));
}
console.log('addon three copiati:', [...fatti].join(', '));

// 3) index.html: importmap e font locali
let html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
html = html.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/build\/three\.module\.js/g, './esterni/three/build/three.module.js')
           .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/examples\/jsm\//g, './esterni/three/examples/jsm/');
const fontLink = html.match(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"[^>]*>/);
if (fontLink) {
  const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
  const cssUrl = fontLink[1].replace(/&amp;/g, '&');
  let css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA } })).text();
  // solo latino e latino esteso (testi in italiano e nomi delle nazioni)
  css = css.split(/(?=\/\* )/).filter((b) => /^\/\* latin(-ext)? \*\//.test(b)).join('');
  fs.mkdirSync(path.join(OUT, 'esterni/font'), { recursive: true });
  for (const m of [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)]) {
    const nome = crypto.createHash('sha1').update(m[1]).digest('hex').slice(0, 12) + '.woff2';
    const cf = path.join(CACHE, 'font-' + nome);
    if (!fs.existsSync(cf)) fs.writeFileSync(cf, Buffer.from(await (await fetch(m[1])).arrayBuffer()));
    fs.copyFileSync(cf, path.join(OUT, 'esterni/font', nome));
    css = css.replace(m[1], nome);
  }
  fs.writeFileSync(path.join(OUT, 'esterni/font/font.css'), css);
  html = html.replace(fontLink[0], '<link rel="stylesheet" href="./esterni/font/font.css">')
             .replace(/<link rel="preconnect"[^>]*fonts\.g[^>]*>\s*/g, '');
}
// aggiornamenti: chi ha già il gioco riceve la versione nuova appena è pubblicata
const AGGIORNA = `<script>
(function(){ if(!('serviceWorker' in navigator)) return;
  var c=function(){ navigator.serviceWorker.getRegistration().then(function(r){ if(r) r.update(); }).catch(function(){}); };
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) c(); });
  setInterval(c, 15*60*1000);
  var prima=!!navigator.serviceWorker.controller, fatto=false;
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if(!prima||fatto) return; fatto=true;
    var m=document.getElementById('menu');
    if(m && !m.hidden){ location.reload(); return; }
    var b=document.createElement('button');
    b.textContent='Nuova versione del gioco: tocca per aggiornare';
    b.style.cssText='position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 8px);transform:translateX(-50%);z-index:99999;border:0;border-radius:999px;padding:10px 18px;font:800 15px Nunito,sans-serif;background:#ffd84a;color:#13202b;box-shadow:0 4px 14px #0006';
    b.onclick=function(){ location.reload(); };
    document.body.appendChild(b);
  });
})();
</script>`;
html = html.replace('</body>', AGGIORNA + '\n</body>');
if (/cdn\.jsdelivr|fonts\.googleapis/.test(html)) console.warn('ATTENZIONE: index.html usa ancora un CDN');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// 4) manifest: id stabile per l'app installata
const manPath = path.join(OUT, 'manifest.webmanifest');
if (fs.existsSync(manPath)) {
  const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
  man.id = man.id || './';
  man.categories = man.categories || ['games', 'sports'];
  fs.writeFileSync(manPath, JSON.stringify(man, null, 2));
}

// 5) service worker con elenco completo dei file
const elenco = [];
(function scan(d) { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, e.name); if (e.isDirectory()) scan(p); else elenco.push(path.relative(OUT, p).split(path.sep).join('/')); } })(OUT);
const h = crypto.createHash('sha256');
for (const f of elenco) { h.update(f); h.update(fs.readFileSync(path.join(OUT, f))); }
const versione = h.digest('hex').slice(0, 10);
const sw = `// sw.js generato da costruisci.mjs (pubblicazione): non modificare a mano.
// Al primo avvio salva tutti i file del gioco; poi il gioco parte anche senza rete.
// Le richieste verso altri siti (es. partite online) passano sempre dalla rete.
const VERSIONE = '${versione}';
const CACHE = 'tappi-' + VERSIONE;
const FILE = ${JSON.stringify(['./', ...elenco.map((f) => './' + f)], null, 0)};
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('tappi-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin || /\\.apk$/.test(new URL(r.url).pathname)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await c.match('./index.html') : null);
    if (hit) return hit;
    const res = await fetch(r);
    if (res.ok) c.put(r, res.clone());
    return res;
  }).catch(() => fetch(r)));
});
`;
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);
fs.writeFileSync(path.join(OUT, 'versione.json'), JSON.stringify({ versione, data: new Date().toISOString() }) + '\n');
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
let tot = 0; for (const f of elenco) tot += fs.statSync(path.join(OUT, f)).size;
console.log(`pronto: ${elenco.length} file, ${(tot / 1048576).toFixed(1)} MB, versione ${versione}`);
