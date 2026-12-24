// gioco-stile.js — contorno grafico (thread gameplay): tappi veri come icone del menu, tappi sparsi sulla
// tavola di legno del menu e transizioni fra schermate (tappo che rotola, elastico che scatta).
// Lo stile "latta smaltata / insegna da bar anni '60" dei pannelli è in index.html (variabili --latta-*).

const cacheIcone = new Map();

/**
 * Tappo corona disegnato (21 denti, lamierino lucido, faccia smaltata) con un simbolo al centro.
 * Ritorna un data URL PNG. colore = smalto della faccia; simbolo = emoji o testo breve.
 */
export function iconaTappo(simbolo = '', colore = '#c8102e', lato = 128, { bordo = '#d9d4c7', testo = '#fff' } = {}) {
  const k = `${simbolo}|${colore}|${lato}|${bordo}|${testo}`;
  if (cacheIcone.has(k)) return cacheIcone.get(k);
  const c = document.createElement('canvas'); c.width = c.height = lato;
  const g = c.getContext('2d'), m = lato / 2, R = lato * 0.47, r = lato * 0.405;
  // ombra
  g.save(); g.translate(m, m + lato * 0.025); g.fillStyle = '#0005'; g.filter = `blur(${lato * 0.03}px)`;
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill(); g.restore();
  // corona dentellata
  g.save(); g.translate(m, m);
  g.beginPath();
  const denti = 21;
  for (let i = 0; i <= denti * 2; i++) {
    const a = (i / (denti * 2)) * Math.PI * 2, rr = i % 2 ? R * 0.9 : R;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.quadraticCurveTo(Math.cos(a - Math.PI / (denti * 2)) * R * 0.98, Math.sin(a - Math.PI / (denti * 2)) * R * 0.98, x, y);
  }
  g.closePath();
  const met = g.createLinearGradient(-R, -R, R, R);
  met.addColorStop(0, '#ffffff'); met.addColorStop(0.35, bordo); met.addColorStop(0.6, '#8f8a80'); met.addColorStop(1, '#f2efe8');
  g.fillStyle = met; g.fill();
  g.lineWidth = lato * 0.012; g.strokeStyle = '#5c574e'; g.stroke();
  // pieghe della corona
  g.strokeStyle = '#0002'; g.lineWidth = lato * 0.01;
  for (let i = 0; i < denti; i++) { const a = ((i + 0.5) / denti) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88); g.stroke(); }
  // faccia smaltata
  const fac = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  fac.addColorStop(0, schiarisci(colore, 0.35)); fac.addColorStop(0.7, colore); fac.addColorStop(1, scurisci(colore, 0.3));
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = fac; g.fill();
  g.lineWidth = lato * 0.018; g.strokeStyle = '#fff8'; g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2); g.stroke();
  // simbolo
  if (simbolo) {
    const emoji = /\p{Extended_Pictographic}/u.test(simbolo);
    g.font = emoji ? `${lato * 0.36}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif` : `${lato * (simbolo.length > 2 ? 0.22 : 0.34)}px "Lilita One",Impact,sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!emoji) { g.fillStyle = '#0006'; g.fillText(simbolo, lato * 0.01, lato * 0.025); g.fillStyle = testo; }
    g.fillText(simbolo, 0, lato * 0.01);
  }
  // riflesso
  const luce = g.createLinearGradient(0, -r, 0, r * 0.2);
  luce.addColorStop(0, '#ffffff70'); luce.addColorStop(1, '#ffffff00');
  g.beginPath(); g.ellipse(-r * 0.12, -r * 0.42, r * 0.62, r * 0.32, -0.35, 0, Math.PI * 2); g.fillStyle = luce; g.fill();
  g.restore();
  const url = c.toDataURL('image/png');
  cacheIcone.set(k, url);
  return url;
}
function rgb(h) { const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const schiarisci = (h, k) => hex(rgb(h).map((v) => v + (255 - v) * k));
const scurisci = (h, k) => hex(rgb(h).map((v) => v * (1 - k)));

// Icone del menu: id del pulsante -> [simbolo, smalto]
export const ICONE_MENU = {
  inDue: ['📱', '#2e86de'], apriCampionati: ['🏆', '#e9a400'], apriClassifica: ['📊', '#2f9e44'],
  apriRegole: ['📖', '#7b2cbf'], apriSfida: ['📅', '#c8102e'], apriCarriera: ['⭐', '#0d4f7a'],
  apriAllenamento: ['🎯', '#e8590c'], apriAmici: ['👥', '#1098ad'],
};

/** Mette i tappi-icona nei riquadri del menu e sparge qualche tappo sulla tavola. */
export function vestiMenu(radice = document.getElementById('menu')) {
  if (!radice) return;
  for (const [id, [simbolo, colore]] of Object.entries(ICONE_MENU)) {
    const ico = document.getElementById(id)?.querySelector('.ico');
    if (!ico || ico.dataset.tappo) continue;
    ico.dataset.tappo = '1';
    ico.innerHTML = `<img src="${iconaTappo(simbolo, colore, 112)}" alt="" width="46" height="46">`;
  }
  if (!radice.querySelector('.tappi-sparsi')) {
    const sparsi = document.createElement('div');
    sparsi.className = 'tappi-sparsi'; sparsi.setAttribute('aria-hidden', 'true');
    const posti = [[4, 8, 26, '#c8102e', ''], [88, 14, 34, '#2e86de', ''], [10, 62, 30, '#e9a400', ''], [90, 70, 24, '#2f9e44', ''], [70, 92, 30, '#f2efe8', ''], [18, 94, 22, '#1d1a17', '']];
    sparsi.innerHTML = posti.map(([x, y, s, c], i) =>
      `<img src="${iconaTappo('', c, 96, c === '#1d1a17' ? { bordo: '#b9b2a2' } : {})}" alt="" style="left:${x}%;top:${y}%;width:${s * 1.6}px;rotate:${(i * 67) % 360}deg">`).join('');
    radice.prepend(sparsi);
  }
}

let inCorso = null;
/**
 * Transizione fra schermate. aMeta() viene chiamata quando lo schermo è coperto (lì si cambia schermata).
 * tipo: 'rotola' (tappo che attraversa lo schermo trascinando una tendina di latta) o 'elastico' (scatto).
 */
export function transizione(tipo = 'rotola', aMeta = () => {}, { suono } = {}) {
  if (inCorso) { try { aMeta(); } catch (e) { console.error(e); } return inCorso; }
  if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) { try { aMeta(); } catch (e) { console.error(e); } return Promise.resolve(); }
  const el = document.createElement('div');
  el.className = `transizione t-${tipo}`;
  el.setAttribute('aria-hidden', 'true');
  if (tipo === 'elastico') {
    el.innerHTML = `<div class="t-velo"></div><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="t-banda" d="M0 50 Q50 50 100 50"/></svg>
      <img class="t-tappo" src="${iconaTappo('T', '#c8102e', 160)}" alt="">`;
  } else {
    el.innerHTML = `<div class="t-tenda"></div><img class="t-tappo" src="${iconaTappo('T', '#c8102e', 200)}" alt="">`;
  }
  document.body.append(el);
  try { suono?.(tipo); } catch {}
  const META = tipo === 'elastico' ? 330 : 360, FINE = tipo === 'elastico' ? 760 : 820;
  inCorso = new Promise((risolvi) => {
    setTimeout(() => { try { aMeta(); } catch (e) { console.error(e); } el.classList.add('esce'); }, META);
    setTimeout(() => { el.remove(); inCorso = null; risolvi(); }, FINE);
  });
  return inCorso;
}

export const CSS_TRANSIZIONI = `
.transizione{position:fixed;inset:0;z-index:70;pointer-events:all;overflow:hidden}
.t-rotola .t-tenda{position:absolute;inset:0;background:
  repeating-linear-gradient(90deg,#0000 0 46px,#0000000f 46px 50px),
  radial-gradient(120% 90% at 50% 40%,#d23a33 0,#a3201c 60%,#6e1310 100%);
  clip-path:inset(0 100% 0 0);animation:tTendaIn .36s cubic-bezier(.6,0,.4,1) forwards}
.t-rotola.esce .t-tenda{animation:tTendaOut .44s cubic-bezier(.6,0,.4,1) forwards}
.t-rotola .t-tappo{position:absolute;top:50%;left:0;width:min(34vw,150px);margin-top:calc(min(34vw,150px) / -2);
  filter:drop-shadow(0 10px 12px #0008);animation:tTappo .82s cubic-bezier(.45,.05,.55,.95) forwards}
@keyframes tTendaIn{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes tTendaOut{from{clip-path:inset(0 0 0 0)}to{clip-path:inset(0 0 0 100%)}}
@keyframes tTappo{from{transform:translateX(-40vw) rotate(-200deg)}to{transform:translateX(130vw) rotate(560deg)}}
.t-elastico .t-velo{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,#2a1a12f0,#120a06fa);opacity:0;animation:tVelo .33s ease-out forwards}
.t-elastico.esce .t-velo{animation:tVeloOut .43s ease-in forwards}
.t-elastico svg{position:absolute;left:0;top:0;width:100%;height:100%}
.t-elastico .t-banda{fill:none;stroke:#e8c27a;stroke-width:1.6;vector-effect:non-scaling-stroke;stroke-width:6px;filter:drop-shadow(0 3px 3px #0008);animation:tBanda .33s ease-in forwards}
.t-elastico.esce .t-banda{animation:tScatto .25s cubic-bezier(.2,2.2,.4,1) forwards}
.t-elastico .t-tappo{position:absolute;left:50%;top:50%;width:min(28vw,120px);margin:calc(min(28vw,120px) / -2);animation:tTira .33s ease-in forwards}
.t-elastico.esce .t-tappo{animation:tVia .4s cubic-bezier(.5,0,.9,.4) forwards}
@keyframes tVelo{to{opacity:1}}
@keyframes tVeloOut{from{opacity:1}to{opacity:0}}
@keyframes tBanda{from{d:path("M0 50 Q50 50 100 50")}to{d:path("M0 50 Q50 95 100 50")}}
@keyframes tScatto{0%{d:path("M0 50 Q50 95 100 50")}60%{d:path("M0 50 Q50 20 100 50")}100%{d:path("M0 50 Q50 50 100 50");opacity:0}}
@keyframes tTira{from{transform:translateY(0) scale(.6)}to{transform:translateY(22vh) scale(1)}}
@keyframes tVia{from{transform:translateY(22vh) scale(1)}to{transform:translateY(-120vh) scale(.5) rotate(540deg)}}
`;
if (typeof document !== 'undefined' && !document.getElementById('stile-transizioni')) {
  const st = document.createElement('style'); st.id = 'stile-transizioni'; st.textContent = CSS_TRANSIZIONI; document.head.append(st);
}


// ---------------------------------------------------------------- cabina di commento (telecronisti disegnati)
// Due personaggi originali in cuffia: il telecronista (baffi, giacca rossa) e la spalla tecnica (occhiali, gilet blu).
// Compaiono solo mentre parlano, piccoli dentro il pulsante 🎙️ in alto; la bocca si apre e chiude a ritmo.
function faccia({ pelle, capelli, giacca, baffi, occhiali }) {
  return `<svg viewBox="0 0 100 110" width="58" height="64" aria-hidden="true">
    <rect x="18" y="82" width="64" height="30" rx="14" fill="${giacca}"/>
    <path d="M38 82 L50 96 L62 82" fill="#fff"/>
    <ellipse cx="50" cy="50" rx="30" ry="34" fill="${pelle}"/>
    <path d="M20 44 Q22 14 50 14 Q78 14 80 44 Q72 26 50 26 Q28 26 20 44Z" fill="${capelli}"/>
    <path d="M14 50 Q14 16 50 12 Q86 16 86 50" fill="none" stroke="#222" stroke-width="5"/>
    <rect x="8" y="42" width="12" height="20" rx="5" fill="#333"/><rect x="80" y="42" width="12" height="20" rx="5" fill="#333"/>
    <path d="M86 60 Q86 78 66 80" fill="none" stroke="#333" stroke-width="3"/><circle cx="64" cy="80" r="4" fill="#333"/>
    ${occhiali ? '<circle cx="39" cy="47" r="8" fill="none" stroke="#222" stroke-width="2.5"/><circle cx="61" cy="47" r="8" fill="none" stroke="#222" stroke-width="2.5"/><line x1="47" y1="47" x2="53" y2="47" stroke="#222" stroke-width="2.5"/>' : ''}
    <circle cx="39" cy="47" r="3.2" fill="#222"/><circle cx="61" cy="47" r="3.2" fill="#222"/>
    <path d="M32 38 l12 -2 M56 36 l12 2" stroke="${capelli}" stroke-width="3" stroke-linecap="round"/>
    ${baffi ? `<path d="M36 64 Q43 58 50 63 Q57 58 64 64 Q57 66 50 65 Q43 66 36 64Z" fill="${capelli}"/>` : ''}
    <ellipse class="bocca" cx="50" cy="71" rx="8" ry="2" fill="#5a1414"/>
  </svg>`;
}
export function creaCabina(contenitore, chiParla, ancora = () => document.getElementById('voce')) {
  // La cabina non copre più tabellone e pista (richiesta della persona): chi parla compare, piccolo, dentro il
  // pulsante 🎙️ della barra in alto, con un anello del suo colore; se il pulsante non c'è, in alto a sinistra sotto la barra.
  const el = document.createElement('div');
  el.id = 'cabina'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="tc t1">${faccia({ pelle: '#f1c27d', capelli: '#3b2414', giacca: '#c8221d', baffi: true })}</div>
    <div class="tc t2">${faccia({ pelle: '#e0ac69', capelli: '#7a7a7a', giacca: '#0d4f7a', occhiali: true })}</div>`;
  const st = document.createElement('style');
  st.textContent = `#cabina{position:fixed;z-index:8;pointer-events:none;width:44px;height:40px;border-radius:12px;overflow:hidden;
    background:linear-gradient(#1d1a17,#2b2520);opacity:0;transform:scale(.6);transition:opacity .2s,transform .25s cubic-bezier(.2,1.3,.4,1)}
  #cabina.su{opacity:1;transform:none}
  #cabina .tc{position:absolute;inset:0;display:none;align-items:center;justify-content:center;border-radius:12px}
  #cabina .tc svg{width:40px;height:44px;margin-top:2px}
  #cabina .t1{box-shadow:inset 0 0 0 3px #e2402f}#cabina .t2{box-shadow:inset 0 0 0 3px #3d8fd0}
  #cabina .tc.parla{display:flex}`;
  document.head.append(st);
  (document.body || contenitore).append(el);
  const t = [el.querySelector('.t1'), el.querySelector('.t2')];
  const bocche = t.map((x) => x.querySelector('.bocca'));
  let ultimo = 1;
  setInterval(() => {
    if (document.hidden) return;
    const chi = chiParla();
    if (!chi && !el.classList.contains('su')) return; // niente lavoro quando non si vede
    const a = ancora?.();
    const r = a && !a.hidden && a.offsetParent !== null ? a.getBoundingClientRect() : null;
    if (r && r.width) { el.style.left = `${r.left}px`; el.style.top = `${r.top}px`; el.style.width = `${r.width}px`; el.style.height = `${r.height}px`; }
    else { el.style.left = '8px'; el.style.top = 'calc(max(10px, env(safe-area-inset-top)) + 50px)'; }
    if (chi) { ultimo = chi; el.classList.add('su'); } else el.classList.remove('su');
    t.forEach((x, i) => x.classList.toggle('parla', (chi || ultimo) === i + 1));
    bocche.forEach((b, i) => b.setAttribute('ry', chi === i + 1 ? String(2 + Math.random() * 7) : '2'));
  }, 90);
  return el;
}
