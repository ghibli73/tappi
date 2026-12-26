// campionati-ui.js — schermate dei campionati e tornei (menu, sorteggio, gironi, tabellone, albo d'oro).
// Usa campionati.js per le regole. Le partite delle persone le gioca gioco.js tramite opz.giocaPartita.
// Interfaccia: docs/campionati.md.
import {
  DIFFICOLTA_TORNEO, OSTACOLI_TORNEO, CAMPI_TORNEO, creaTorneo, nomeStato, pianoTorneo, ArchivioTornei,
  StoricoStati, impostaLivelliBot, idLivelloBot, LANCI_PER_PARTITA, nomeTurno,
  registraSetTornei, elencoSetTornei, setTornei, elementiDi, setDi,
} from './campionati.js';

// i livelli dei bot (nomi e id) li prendo da bot.js, se c'è
let NOMI_LIVELLI = {};
const livelliPronti = import('./bot.js').then((m) => {
  if (!m.LIVELLI_BOT?.length) return;
  impostaLivelliBot(m.LIVELLI_BOT);
  NOMI_LIVELLI = Object.fromEntries(m.LIVELLI_BOT.map((l) => [l.id, l.nome]));
}).catch(() => {});
const nomeLivello = (n) => { const id = idLivelloBot(n), nome = NOMI_LIVELLI[id]; return `livello ${n}${nome ? ` · ${nome}` : ''}`; };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtD = (d) => (d == null ? '—' : d < 1 ? `${(d * 100).toFixed(3).replace('.', ',')} cm` : `${d.toFixed(3).replace('.', ',')} m`);
const CHIAVE_PREF = 'tappi.campionati.preferenze';

// ------------------------------------------------------------------ bandiere
const cacheBandiere = new Map();
let disegna = null;
// icona del tappo con effetto 3D (tappi-bandiere.js); se manca, la bandiera piatta
let icona = null;
// i set di squadre oltre agli stati: nomi presi da tappi-bandiere.js
const ICONA_SET = { stati: 'IT', nonRiconosciuti: 'XK', regioniItaliane: 'IT-SIC', regioniEuropee: 'GB-SCT', statiUsa: 'US-TX', capoluoghi: 'IT-MI' };
// bandiere vere caricate a richiesta: quando una è pronta, butto la mia icona in cache e ridisegno
const ridisegni = new Set();
let caricaBandiere = null, attesaRidisegno = null;
function bandieraPronta(c) {
  cacheBandiere.delete(String(c).toUpperCase()); cacheBandiere.delete(c);
  clearTimeout(attesaRidisegno);
  attesaRidisegno = setTimeout(() => { for (const f of ridisegni) f(); }, 250);
}
const pronte = import('./tappi-bandiere.js').then((m) => {
  disegna = m.bandieraCanvas; icona = m.iconaTappoURL ?? null;
  caricaBandiere = m.caricaBandiere ?? null;
  m.suBandieraPronta?.(bandieraPronta);
  for (const [id, lista] of [['nonRiconosciuti', m.NAZIONI_NON_RICONOSCIUTE], ['regioniItaliane', m.REGIONI_ITALIANE], ['regioniEuropee', m.REGIONI_EUROPEE], ['statiUsa', m.STATI_USA], ['capoluoghi', m.CAPOLUOGHI]])
    if (lista?.length) registraSetTornei(id, lista);
}).catch(() => {});
const emoji = (c) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0))) : '🏳');
function bandieraPredefinita(c) {
  if (cacheBandiere.has(c)) return cacheBandiere.get(c);
  let u = null;
  try { if (icona) u = { url: icona(c, 64), tappo: true }; } catch {}
  try { if (!u && disegna) u = { url: disegna(c, 48)?.toDataURL?.() ?? null }; } catch {}
  if (disegna) cacheBandiere.set(c, u);
  return u;
}

// ------------------------------------------------------------------ stile
const CSS = `
.cmp{--c-carta:var(--carta,#fffaf0);--c-ink:var(--ink,#13202b);--c-rosso:var(--rosso,#d62828);--c-mare:var(--mare,#0e5a8a);
  --c-riga:#eadbb4;color:var(--c-ink);font:17px/1.48 Nunito,system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.cmp *{box-sizing:border-box;min-width:0}
.cmp h2,.cmp h3{font-family:"Lilita One",Nunito,sans-serif;font-weight:400;line-height:1.1;margin:0;letter-spacing:.3px}
.cmp h2{font-size:29px}.cmp h3{font-size:22px;margin:20px 0 8px}
.cmp button{font:inherit;font-weight:800;min-height:52px;border:0;border-radius:18px;padding:10px 20px;cursor:pointer;background:var(--c-rosso);color:#fff;box-shadow:0 5px 0 #8e1515;margin-bottom:5px}
.cmp button:active{transform:translateY(3px);box-shadow:0 2px 0 #8e1515}
.cmp button.sec{background:#fff;color:var(--c-ink);box-shadow:0 4px 0 #b9a77e;border:2px solid #eadbb4}
.cmp button.sec:active{box-shadow:0 1px 0 #b9a77e}
.cmp button.grande{width:100%;min-height:60px;font:28px/1 "Lilita One",Nunito,sans-serif;letter-spacing:.3px;border-radius:20px}
.cmp button.indietro{width:48px;min-height:48px;height:48px;padding:0;border-radius:50%;font-size:26px;line-height:1;flex:0 0 48px}
.cmp button.link{background:none;box-shadow:none;color:var(--c-mare);padding:6px 8px;min-height:44px;margin:0}
.cmp button:disabled{opacity:.5;cursor:default}
.cmp :is(button,select,input):focus-visible{outline:3px solid #ffd84a;outline-offset:2px}
.cmp select,.cmp input[type=text]{font:inherit;font-weight:700;min-height:48px;border:2px solid #d8c48f;border-radius:12px;padding:6px 10px;background:#fff;color:var(--c-ink);width:100%}
.cmp .testa{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.cmp .testa h2{flex:1}
.cmp .piccolo{font-size:14px;color:#4d5964}
.cmp .riga-btn{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.cmp .riga-btn>button{flex:1 1 130px}.cmp .riga-btn>button.grande{flex:1 1 100%}
.cmp .carta{background:#fff;border:2px solid var(--c-riga);border-radius:16px;padding:14px;margin:12px 0}
.cmp .formati{display:grid;gap:8px}
.cmp .sets{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.cmp .set{display:grid;grid-template-columns:36px 1fr;grid-template-rows:auto auto;column-gap:8px;align-items:center;text-align:left;background:#fff;color:var(--c-ink);box-shadow:none;border:2px solid var(--c-riga);border-radius:16px;padding:10px;margin:0;font-weight:400}
.cmp .set img.ban.tp,.cmp .set .ban{grid-row:1/3;width:36px;height:36px}
.cmp .set b{font-weight:800;line-height:1.15}
.cmp .set[aria-pressed=true],.cmp .formato[aria-pressed=true]{border-color:var(--c-rosso);background:#fff3ee;box-shadow:0 0 0 2px var(--c-rosso) inset}
.cmp .formato{display:block;text-align:left;background:#fff;color:var(--c-ink);box-shadow:none;border:2px solid var(--c-riga);border-radius:16px;padding:12px 14px;font-weight:400;margin:0}
.cmp .formato b{display:block;font-weight:800;font-size:18px}
.cmp .campo{display:grid;gap:4px;margin:10px 0}.cmp .campo>span{font-weight:800;font-size:15px}
.cmp .persona{display:grid;grid-template-columns:30px 1fr 1fr 44px;gap:6px;align-items:center;margin:6px 0}
.cmp .persona button{min-height:44px;height:44px;padding:0;width:44px;border-radius:50%;margin:0}
.cmp .ban{width:28px;height:19px;border-radius:3px;object-fit:cover;vertical-align:-4px;box-shadow:0 0 0 1px #0002;display:inline-block;text-align:center;font-size:16px;line-height:19px}
.cmp .vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;text-align:center;margin:8px 0}
.cmp .vs .ban{width:54px;height:36px;border-radius:5px;display:block;margin:0 auto 4px;font-size:32px;line-height:36px}
.cmp .vs b{display:block;font-size:19px}.cmp .vs .x{font-family:"Lilita One",sans-serif;font-size:28px;color:var(--c-rosso)}
.cmp .barra{height:8px;border-radius:99px;background:#eadfc4;overflow:hidden;margin:6px 0}.cmp .barra div{height:100%;background:var(--c-rosso)}
.cmp .schede{display:flex;gap:6px;overflow-x:auto;margin:14px 0 6px;padding-bottom:2px}
.cmp .schede button{min-height:48px;padding:6px 16px;background:#fff;color:var(--c-ink);box-shadow:0 4px 0 #b9a77e;border:2px solid #eadbb4;white-space:nowrap;border-radius:16px}
.cmp .schede button[aria-selected=true]{background:var(--c-ink);color:#fff;border-color:var(--c-ink);box-shadow:0 4px 0 #000}
.cmp table{width:100%;border-collapse:separate;border-spacing:0;margin:4px 0 10px;font-size:15px;background:#fff;border:2px solid #eadbb4;border-radius:16px;overflow:hidden}
.cmp td,.cmp th{padding:7px 5px;text-align:left;border-bottom:1px solid var(--c-riga);white-space:nowrap}
.cmp th{font-size:13px;color:#4d5964;font-weight:800}
.cmp td.n,.cmp th.n{text-align:right}.cmp td.sq{white-space:normal;width:100%}
.cmp tr.passa td:first-child{box-shadow:inset 4px 0 #2a9d5c}.cmp tr.ripescata td:first-child{box-shadow:inset 4px 0 #e9a400}
.cmp tr.io{background:#fff6cf;font-weight:800}
.cmp .leg{display:flex;gap:12px;flex-wrap:wrap;font-size:14px;color:#4d5964}
.cmp .leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.cmp .ris{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--c-riga);font-size:15px}
.cmp .ris .a{text-align:right}.cmp .ris .p{font-weight:800;min-width:48px;text-align:center}
.cmp .ris .vinta{font-weight:800}.cmp .ris.io{background:#fff6cf}
.cmp .turno{margin:12px 0 6px;font-weight:800;font-size:17px}
.cmp .podio{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:end;text-align:center;margin:10px 0}
.cmp .podio>div{background:#fff;border:2px solid var(--c-riga);border-radius:12px;padding:8px 4px}
.cmp .podio>.p1{border-color:#e9b800;background:#fff8d6;padding-top:16px}
.cmp .podio .ban{width:40px;height:27px;display:block;margin:0 auto 4px;font-size:24px;line-height:27px}
.cmp .avviso{background:var(--c-ink);color:#fff;border-radius:14px;padding:10px 14px;margin:8px 0;font-weight:800}
.cmp details summary{cursor:pointer;font-weight:800;color:var(--c-mare);padding:6px 0}
.cmp .tabellone{display:flex;overflow-x:auto;gap:0;padding:4px 2px 10px;-webkit-overflow-scrolling:touch}
.cmp .tabellone .col{display:flex;flex-direction:column;flex:0 0 160px}
.cmp .tabellone .tit{font-weight:800;font-size:14px;color:#4d5964;text-align:center;padding:0 0 6px;white-space:nowrap}
.cmp .tabellone .corpo{display:flex;flex-direction:column;flex:1}
.cmp .tabellone .coppia{display:flex;flex-direction:column;flex:1;position:relative;padding-right:14px}
.cmp .tabellone .coppia:not(.sola)::after{content:"";position:absolute;right:4px;top:25%;bottom:25%;border:2px solid #c9b787;border-left:0;border-radius:0 6px 6px 0}
.cmp .tabellone .coppia:not(.sola)::before{content:"";position:absolute;right:-6px;top:50%;width:10px;border-top:2px solid #c9b787}
.cmp .tabellone .slot{flex:1;display:flex;align-items:center;padding:3px 0}
.cmp .tabellone .segue .slot{padding-left:6px}
.cmp .tabellone .match{width:100%;background:#fff;border:2px solid var(--c-riga);border-radius:12px;overflow:hidden;font-size:14px}
.cmp .tabellone .match.mio{border-color:#e9b800}
.cmp .tabellone .match.oro{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;background:#fff8d6;border-color:#e9b800;font-size:15px}
.cmp .tabellone .match.oro .ban{width:44px;height:30px;font-size:26px;line-height:30px}
.cmp .tabellone .lato{display:grid;grid-template-columns:24px 1fr auto;gap:5px;align-items:center;padding:4px 6px;min-height:28px}
.cmp .tabellone .lato+.lato{border-top:1px solid var(--c-riga)}
.cmp .tabellone .lato .ban{width:22px;height:15px;font-size:13px;line-height:15px}
.cmp .tabellone .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmp .tabellone .vinto{font-weight:800}.cmp .tabellone .perso{color:#8a8f94}
.cmp .tabellone .lato.io{background:#fff6cf}.cmp .tabellone .vuoto .nm{color:#4d5964;font-size:13px}
.cmp img.ban.tp{width:24px;height:24px;border-radius:50%;box-shadow:none;object-fit:contain;vertical-align:-6px}
.cmp .vs img.ban.tp{width:58px;height:58px}.cmp .podio img.ban.tp{width:42px;height:42px}
.cmp .tabellone .lato img.ban.tp{width:22px;height:22px}.cmp .tabellone .match.oro img.ban.tp{width:48px;height:48px}
.cmp-strato{position:fixed;inset:0;z-index:20;display:flex;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px 12px;overflow:auto;background:radial-gradient(120% 70% at 50% 0%,#2a86c2,#0e5a8a 45%,#083a5c)}
.cmp-strato>.cmp{background:#fffaf0;border-radius:22px;padding:20px 16px;width:min(560px,100%);box-shadow:0 10px 40px #0005;margin:auto 0}
/* ---- stile "latta smaltata da bar anni '60" (variabili di index.html, con riserve) ---- */
.cmp,.cmp-strato{--l-crema:var(--latta-crema,#f6edd6);--l-crema2:var(--latta-crema2,#efe0bd);--l-rosso:var(--latta-rosso,#c8221d);
  --l-rosso-scuro:var(--latta-rosso-scuro,#7e1411);--l-blu:var(--latta-blu,#0d4f7a);--l-nero:var(--latta-nero,#1d1a17);--l-oro:var(--latta-oro,#e9b44c);
  --c-rosso:var(--l-rosso);--c-ink:var(--l-nero);--c-mare:var(--l-blu);--c-riga:#c9b88d}
.cmp-strato{background:var(--grana,none),var(--venature,none),
  repeating-linear-gradient(90deg,#0000 0 calc(25% - 3px),#3a220f99 calc(25% - 3px) 25%),
  linear-gradient(90deg,#b98450,#c99561 18%,#ad7744 33%,#c48d58 52%,#b17b47 70%,#c99662 86%,#b07a46);
  background-size:300px 300px,400px 800px,100% 100%,100% 100%;box-shadow:inset 0 0 120px #2a160acc}
.cmp-strato>.cmp{background:
  radial-gradient(circle at 14px 14px,#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),
  radial-gradient(circle at calc(100% - 14px) 14px,#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),
  radial-gradient(circle at 14px calc(100% - 14px),#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),
  radial-gradient(circle at calc(100% - 14px) calc(100% - 14px),#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),
  var(--grana,none),linear-gradient(160deg,#fbf5e4 0,var(--l-crema) 45%,var(--l-crema2) 100%);
  background-attachment:local;border:5px solid var(--l-rosso);border-radius:20px;
  box-shadow:inset 0 0 0 3px var(--l-crema),inset 0 0 0 5px #b8955a,0 3px 0 var(--l-rosso-scuro),0 14px 34px #0007;padding:24px 20px}
.cmp h2{color:var(--l-rosso);text-shadow:0 2px 0 #fff,0 3px 0 #0002;letter-spacing:.5px}
.cmp h3{color:var(--l-blu);font-size:20px;letter-spacing:.3px}
.cmp button{background:linear-gradient(180deg,#e4433d 0,var(--l-rosso) 55%,#a91a16 100%);box-shadow:inset 0 0 0 2px #ffffff55,inset 0 2px 0 #ffffff66,0 4px 0 var(--l-rosso-scuro),0 6px 10px #0003;text-shadow:0 1px 0 #0005;letter-spacing:.2px;border:0}
.cmp button:active{box-shadow:inset 0 0 0 2px #ffffff55,0 1px 0 var(--l-rosso-scuro)}
.cmp button.sec{background:linear-gradient(180deg,#fffaf0,#efe3c6);color:var(--l-nero);text-shadow:none;border:0;box-shadow:inset 0 0 0 2px var(--l-nero),0 4px 0 #8a7a55,0 6px 10px #0002}
.cmp button.sec:active{box-shadow:inset 0 0 0 2px var(--l-nero),0 1px 0 #8a7a55}
.cmp button.grande{background:linear-gradient(180deg,#e94a42,var(--l-rosso) 60%,#9f1813);box-shadow:inset 0 0 0 3px #fff6de,inset 0 0 0 6px var(--l-rosso),0 6px 0 var(--l-rosso-scuro),0 12px 20px #0006;letter-spacing:2px}
.cmp button.link{background:none;box-shadow:none;text-shadow:none;color:var(--l-blu)}
.cmp button:disabled{filter:saturate(.4);opacity:.7}
.cmp select,.cmp input[type=text]{border:2px solid var(--l-nero);background:#fffdf6;box-shadow:inset 0 2px 0 #0000000d}
.cmp .carta,.cmp .formato,.cmp .set{background:var(--grana,none),linear-gradient(160deg,#fffdf6,#f8efd9);border:0;
  box-shadow:inset 0 0 0 2px var(--l-blu),0 3px 0 #8a7a55}
.cmp .set[aria-pressed=true],.cmp .formato[aria-pressed=true]{background:var(--grana,none),linear-gradient(160deg,#fff6ea,#fbe3d2);box-shadow:inset 0 0 0 3px var(--l-rosso),0 3px 0 var(--l-rosso-scuro)}
.cmp .schede button{background:linear-gradient(180deg,#fffaf0,#efe3c6);color:var(--l-nero);text-shadow:none;border:0;box-shadow:inset 0 0 0 2px var(--l-nero),0 4px 0 #8a7a55}
.cmp .schede button[aria-selected=true]{background:linear-gradient(180deg,#2a2622,var(--l-nero));color:var(--l-oro);box-shadow:inset 0 0 0 2px var(--l-oro),0 4px 0 #000}
.cmp table{background:#fffdf6;border:2px solid var(--l-nero);border-radius:14px}
.cmp th{font:400 15px "Lilita One",sans-serif;color:var(--l-blu);letter-spacing:.4px;border-bottom:2px solid var(--l-nero)}
.cmp td{border-bottom:1px dashed #c9b88d}
.cmp tr.io{background:#fbecc0}
.cmp .avviso{background:var(--l-nero);color:var(--l-oro);box-shadow:inset 0 0 0 2px var(--l-oro);font-family:"Lilita One",sans-serif;font-weight:400;letter-spacing:.5px}
.cmp .vs .x{color:var(--l-rosso);text-shadow:0 2px 0 #fff}
.cmp .barra{background:#e3d3ad;box-shadow:inset 0 0 0 1px #0002}.cmp .barra div{background:linear-gradient(90deg,var(--l-rosso),#e4433d)}
.cmp .podio>div{background:#fffdf6;border:0;box-shadow:inset 0 0 0 2px var(--l-blu),0 3px 0 #8a7a55}
.cmp .podio>.p1{background:linear-gradient(160deg,#fff4cf,#f3d98d);box-shadow:inset 0 0 0 3px var(--l-oro),0 3px 0 #8a6a25}
.cmp .tabellone .match{background:#fffdf6;border:2px solid var(--l-nero)}
.cmp .tabellone .match.mio{border-color:var(--l-rosso)}
.cmp .tabellone .match.oro{background:linear-gradient(160deg,#fff4cf,#f3d98d);border-color:var(--l-oro)}
.cmp .tabellone .coppia:not(.sola)::after,.cmp .tabellone .coppia:not(.sola)::before{border-color:#8a7a55}
.cmp .ris.io,.cmp .tabellone .lato.io{background:#fbecc0}

`;
function stile() {
  if (typeof document === 'undefined' || document.getElementById('cmp-stile')) return;
  const s = document.createElement('style'); s.id = 'cmp-stile'; s.textContent = CSS; document.head.append(s);
}

// ------------------------------------------------------------------ interfaccia principale
/**
 * Disegna i campionati dentro un elemento.
 * opz.giocaPartita(config) → Promise<risultato | null>   gioca una partita nel gioco 3D (vedi docs/campionati.md)
 * opz.bandiera(codice) → url | null                       facoltativo, altrimenti uso tappi-bandiere.js
 * opz.persone [{ nome, stato }]                           facoltativo: proposta per il modulo "nuovo torneo"
 * opz.archivio                                            facoltativo: un ArchivioTornei (per i test)
 * opz.alChiudere()                                        se c'è, compare il pulsante "Chiudi"
 * Ritorna { distruggi(), aggiorna(), apri(idTorneo), archivio }
 */
export function apriCampionati(contenitore, opz = {}) {
  stile();
  const storico = opz.storico ?? opz.archivio?.storico ?? new StoricoStati();
  const arch = opz.archivio ?? new ArchivioTornei({ storico });
  if (!arch.storico) arch.storico = storico;
  const ban = (c) => {
    const mia = opz.bandiera?.(c), u = mia ? { url: mia } : bandieraPredefinita(c);
    return u?.url ? `<img class="ban${u.tappo ? ' tp' : ''}" src="${esc(u.url)}" alt="">` : `<span class="ban">${emoji(c)}</span>`;
  };
  const ui = { vista: 'home', torneo: null, scheda: 'gironi', fase: null, girone: null, avviso: '', occupato: false };
  let pref = {}; try { pref = JSON.parse(localStorage.getItem(CHIAVE_PREF)) || {}; } catch {}
  const nuovo = {
    set: opz.set ?? pref.set ?? 'stati', formato: pref.formato ?? 'campionato', area: pref.area ?? 'tutto', andataRitorno: !!pref.andataRitorno,
    difficolta: pref.difficolta ?? 'normale', ostacoli: pref.ostacoli ?? 'no', campo: pref.campo ?? 'caso', squadre: pref.squadre ?? 16, squadreCamp: pref.squadreCamp ?? 10,
    persone: (opz.persone?.length ? opz.persone : pref.persone?.length ? pref.persone : [{ nome: 'Tu', stato: 'IT' }]).slice(0, 4).map((p) => ({ nome: p.nome ?? '', stato: p.stato ?? 'IT' })),
  };
  const radice = document.createElement('div'); radice.className = 'cmp'; contenitore.append(radice);

  const salvaPref = () => { try { localStorage.setItem(CHIAVE_PREF, JSON.stringify(nuovo)); } catch {} };
  const chiudiBtn = opz.alChiudere ? '<button class="sec" data-a="chiudi">Chiudi</button>' : '';
  const nomeSq = (t, c) => { const s = t.squadra(c); return s?.umano ? `${esc(s.nome)} <span class="piccolo">(${esc(s.giocatore)})</span>` : esc(nomeStato(c)); };

  // traguardi delle persone (punti carriera): li passo al gioco e li mostro nell'avviso
  let staccaTraguardi = null, collegato = null;
  function collega(t) {
    if (collegato === t) return; staccaTraguardi?.(); collegato = t;
    staccaTraguardi = t ? t.on('traguardo', (e) => {
      if (!e.podio) try { opz.traguardo?.(e); } catch (err) { console.error(err); }
      ui.traguardi = [...(ui.traguardi || []), e];
    }) : null;
  }
  const chiesti = new Set();
  function precarica(codici) {
    const nuovi = codici.filter((c) => c && !chiesti.has(c)); if (!nuovi.length || !caricaBandiere) return;
    nuovi.forEach((c) => chiesti.add(c));
    caricaBandiere(nuovi).catch(() => {});
  }
  function disegna() {
    collega(ui.vista === 'torneo' ? ui.torneo : null);
    if (ui.vista === 'torneo' && ui.torneo) precarica(ui.torneo.squadre.map((x) => x.codice));
    else if (ui.vista === 'nuovo') precarica([...elencoSetTornei().map((x) => ICONA_SET[x.id]), ...elementiDi(nuovo.set)]);
    else precarica(arch.elenco().flatMap((t) => t.umani.map((u) => u.stato)));
    radice.innerHTML = ui.vista === 'nuovo' ? vistaNuovo() : ui.vista === 'torneo' && ui.torneo ? vistaTorneo(ui.torneo) : vistaHome();
  }

  // ---------------------------------------------------------- home
  function vistaHome() {
    const tornei = arch.elenco();
    const inCorso = tornei.map((t) => {
      const av = t.avanzamento(), u = t.statoUmani();
      return `<div class="carta"><div class="testa" style="margin:0"><h3 style="margin:0;flex:1">${esc(t.nome)}</h3>
        <button class="link" data-a="elimina" data-id="${esc(t.id)}" aria-label="Elimina ${esc(t.nome)}">Elimina</button></div>
        <div class="piccolo">${t.finito ? 'Finito' : esc(av.fase)} · ${av.giocate} di ${av.totale} partite</div>
        ${u.map((x) => `<div>${ban(x.stato)} ${esc(x.nome)}: ${esc(x.esito ?? x.dove)}</div>`).join('')}
        <div class="riga-btn"><button data-a="apri" data-id="${esc(t.id)}">${t.finito ? 'Vedi' : 'Riprendi'}</button></div></div>`;
    }).join('');
    const albo = arch.albo().slice(0, 10).map((a) => `<tr><td class="sq">${esc(a.nome)}<div class="piccolo">${esc(new Date(a.data).toLocaleDateString('it-IT'))}</div></td>
      <td>${a.campione ? ban(a.campione) + ' ' + esc(nomeStato(a.campione)) : ''}</td></tr>`).join('');
    const med = arch.medagliere().slice(0, 10).map((m) => `<tr><td class="sq">${ban(m.codice)} ${esc(m.nome)}</td><td class="n">${m.titoli}</td><td class="n">${m.finali}</td><td class="n">${m.terzi}</td></tr>`).join('');
    const setLiv = setTornei(nuovo.set) ?? setTornei('stati');
    const liv = storico.classifica().filter((x) => (setDi(x.codice) ?? 'stati') === setLiv.id);
    const rigaLiv = (x, k) => `<tr><td>${k + 1}</td><td class="sq">${ban(x.codice)} ${esc(x.nome)}</td><td class="n"><b>${x.livello}</b></td><td class="n">${x.partite}</td><td class="n">${x.partite ? Math.round(100 * x.vinte / x.partite) + '%' : '—'}</td><td class="n">${x.titoli || ''}</td></tr>`;
    const tabLiv = (righe, da = 0) => `<table><thead><tr><th>#</th><th>Squadra</th><th class="n">Liv.</th><th class="n">Partite</th><th class="n">Vinte</th><th class="n">Titoli</th></tr></thead><tbody>${righe.map((x, k) => rigaLiv(x, k + da)).join('')}</tbody></table>`;
    const livelli = liv.length ? `<h3>Livello delle squadre · ${esc(setLiv.nome)}</h3><p class="piccolo" style="margin:0">Ogni squadra parte da un livello a caso (1–10) e sale o scende con i risultati di tutte le partite, anche quelle contro di te.</p>
      ${tabLiv(liv.slice(0, 10))}${liv.length > 10 ? `<details><summary>Tutte (${liv.length})</summary>${tabLiv(liv.slice(10), 10)}</details>` : ''}` : '';
    return `<div class="testa"><h2>Campionati e tornei</h2>${chiudiBtn}</div>
      <p class="piccolo" style="margin:0">Scegli il set di tappi e la tua squadra: stati del mondo, regioni italiane, regioni europee, stati USA o nazioni non riconosciute. Le partite fra le altre squadre si giocano da sole.</p>
      <div class="riga-btn"><button class="grande" data-a="nuovo">Nuovo torneo</button></div>
      ${inCorso ? `<h3>I tuoi tornei</h3>${inCorso}` : ''}
      ${albo ? `<h3>Albo d'oro</h3><table><tbody>${albo}</tbody></table>
        <h3>Medagliere dei tornei</h3><table><thead><tr><th>Stato</th><th class="n">1°</th><th class="n">2°</th><th class="n">3°</th></tr></thead><tbody>${med}</tbody></table>` : ''}
      ${livelli}`;
  }

  // ---------------------------------------------------------- nuovo torneo
  function vistaNuovo() {
    const sets = elencoSetTornei();
    if (!sets.some((x) => x.id === nuovo.set)) nuovo.set = 'stati';
    const S = setTornei(nuovo.set);
    if (!S.formati.some((x) => x.id === nuovo.formato)) nuovo.formato = S.formati[0].id;
    const f = nuovo.formato, F = S.formati.find((x) => x.id === f);
    const conArea = f === 'continentale' || ((f === 'campionato' || f === 'coppa') && S.aree.length);
    if (f === 'continentale' && !S.aree.some((a) => a.id === nuovo.area)) nuovo.area = S.aree[0]?.id;
    if (f !== 'continentale' && nuovo.area !== 'tutto' && !S.aree.some((a) => a.id === nuovo.area)) nuovo.area = 'tutto';
    const area = conArea ? nuovo.area : 'tutto';
    const pool = elementiDi(S.id, area);
    for (const p of nuovo.persone) if (!pool.includes(p.stato)) p.stato = pool.find((c) => !nuovo.persone.some((q) => q.stato === c)) ?? pool[0];
    const opzCamp = [4, 6, 8, 10, 12, 16, 20].filter((x) => x <= pool.length);
    if (!opzCamp.includes(+nuovo.squadreCamp)) nuovo.squadreCamp = opzCamp.includes(F.squadre ?? 10) ? (F.squadre ?? 10) : opzCamp.at(-1);
    const opzCoppa = [4, 8, 16, 32, 64].filter((x) => x <= pool.length);
    if (!opzCoppa.includes(+nuovo.squadre)) nuovo.squadre = opzCoppa.includes(F.squadre ?? 16) ? (F.squadre ?? 16) : opzCoppa.at(-1);
    const n = { campionato: +nuovo.squadreCamp, coppa: +nuovo.squadre, fasefinale: 40 }[f] ?? Math.min(F.squadre ?? pool.length, pool.length);
    const desc = descriviPiano(pianoTorneo(f, n, { stile: F.piano }), f, nuovo.andataRitorno, n);
    const opt = (lista, sel) => lista.map((o) => `<option value="${esc(o.id)}"${String(o.id) === String(sel) ? ' selected' : ''}>${esc(o.nome)}</option>`).join('');
    const areaOpt = [...(f === 'continentale' ? [] : [{ id: 'tutto', nome: S.tuttoNome }]), ...S.aree.map((a) => ({ id: a.id, nome: `${a.nome} (${a.squadre})` }))];
    const sq = S.squadra;
    return `<div class="testa"><button class="sec indietro" data-a="home" aria-label="Indietro">&lt;</button><h2>Nuovo torneo</h2></div>
      <div class="campo"><span>1. Scegli il set di tappi</span><div class="sets">${sets.map((x) => `<button class="set" data-a="set" data-id="${esc(x.id)}" aria-pressed="${x.id === S.id}">${ban(ICONA_SET[x.id] ?? elementiDi(x.id)[0])}<b>${esc(x.nome)}</b><span class="piccolo">${x.squadre} squadre</span></button>`).join('')}</div></div>
      <div class="campo"><span>2. Scegli il campionato</span><div class="formati">${S.formati.map((x) => `<button class="formato" data-a="formato" data-id="${x.id}" aria-pressed="${x.id === f}"><b>${esc(x.nome)}</b><span class="piccolo">${esc(x.descrizione)}</span></button>`).join('')}</div></div>
      ${conArea ? `<label class="campo"><span>${f === 'continentale' ? esc(S.areaNome) : 'Squadre da'}</span><select data-k="area">${opt(areaOpt, area)}</select></label>` : ''}
      ${f === 'campionato' && opzCamp.length > 1 ? `<label class="campo"><span>Squadre nel girone</span><select data-k="squadreCamp">${opt(opzCamp.map((x) => ({ id: x, nome: `${x} squadre` })), nuovo.squadreCamp)}</select></label>` : ''}
      ${f === 'coppa' && opzCoppa.length > 1 ? `<label class="campo"><span>Squadre nel tabellone</span><select data-k="squadre">${opt(opzCoppa.map((x) => ({ id: x, nome: `${x} squadre` })), nuovo.squadre)}</select></label>` : ''}
      ${f === 'campionato' ? `<label class="campo" style="display:flex;align-items:center;gap:10px"><input type="checkbox" data-k="andataRitorno" ${nuovo.andataRitorno ? 'checked' : ''} style="width:24px;height:24px"> <span>Andata e ritorno (${2 * (n - 1 + (n % 2))} giornate)</span></label>` : ''}
      <label class="campo"><span>Avversari</span><select data-k="difficolta">${opt(DIFFICOLTA_TORNEO, nuovo.difficolta)}</select></label>
      <label class="campo"><span>Ostacoli in pista (bottiglie, sugheri, avvallamenti)</span><select data-k="ostacoli">${opt(OSTACOLI_TORNEO, nuovo.ostacoli)}</select></label>
      <label class="campo"><span>Campo di gioco</span><select data-k="campo">${opt(CAMPI_TORNEO, nuovo.campo)}</select></label>
      <div class="campo"><span>3. Chi gioca (ognuno con la sua ${sq === 'stato' ? 'squadra' : esc(sq)})</span>
        ${nuovo.persone.map((p, i) => `<div class="persona" data-i="${i}">${ban(p.stato)}
          <input type="text" data-p="nome" maxlength="16" placeholder="Nome" value="${esc(p.nome)}" aria-label="Nome della persona ${i + 1}">
          <select data-p="stato" aria-label="Squadra della persona ${i + 1}">${opt(pool.map((c) => ({ id: c, nome: nomeStato(c) })), p.stato)}</select>
          ${nuovo.persone.length > 1 ? `<button class="sec" data-a="togli" data-i="${i}" aria-label="Togli persona ${i + 1}">−</button>` : '<span></span>'}</div>`).join('')}
        ${nuovo.persone.length < Math.min(4, pool.length) ? '<button class="link" data-a="aggiungi" style="justify-self:start">+ Aggiungi una persona</button>' : ''}
      </div>
      <div class="carta"><b>Come si gioca</b>${desc}</div>
      ${ui.avviso ? `<div class="avviso">${esc(ui.avviso)}</div>` : ''}
      <div class="riga-btn"><button class="grande" data-a="crea">Sorteggia e inizia</button></div>`;
  }


  // ---------------------------------------------------------- torneo
  function vistaTorneo(t) {
    let prossima = null;
    if (!t.finito) { prossima = t.avanza(); arch.salva(t); }
    const av = t.avanzamento();
    const umani = t.statoUmani();
    const tr = ui.traguardi?.some((e) => !e.podio) ? `<div class="avviso traguardo">${ui.traguardi.filter((e) => !e.podio).map((e) => `★ ${esc(e.descrizione)}`).join('<br>')}</div>` : '';
    ui.traguardi = [];
    const cima = `<div class="testa"><button class="sec indietro" data-a="home" aria-label="Indietro">&lt;</button><h2>${esc(t.nome)}</h2>${chiudiBtn}</div>${tr}
      <div class="piccolo">${esc(t.finito ? 'Torneo finito' : av.fase)} · ${av.giocate} di ${av.totale} partite</div>
      <div class="barra"><div style="width:${(100 * av.giocate / Math.max(1, av.totale)).toFixed(1)}%"></div></div>`;
    const stato = umani.map((x) => `<div>${ban(x.stato)} <b>${esc(x.nome)}</b> · ${esc(x.esito ?? x.dove)}</div>`).join('');
    let centro = '';
    if (t.finito) {
      const [a, b, c] = t.toJSON().podio;
      const casella = (x, k) => (x ? `<div class="p${k}">${ban(x)}<b>${esc(nomeStato(x))}</b><div class="piccolo">${k}° posto</div></div>` : '<div></div>');
      centro = `<div class="podio">${casella(b, 2)}${casella(a, 1)}${casella(c, 3)}</div>`;
    } else if (prossima) {
      const cfg = t.configPartita(prossima.id);
      const lato = (g) => `<div>${ban(g.stato)}<b>${esc(g.nomeStato)}</b><span class="piccolo">${g.tipo === 'umano' ? esc(g.nome) : 'Bot ' + esc(nomeLivello(g.livello))}</span></div>`;
      centro = `<div class="carta"><div class="piccolo">${esc(cfg.titolo)}</div>
        <div class="vs">${lato(cfg.giocatori[0])}<span class="x">VS</span>${lato(cfg.giocatori[1])}</div>
        ${cfg.eliminazioneDiretta ? '<div class="piccolo" style="text-align:center">Eliminazione diretta: chi perde è fuori.</div>' : ''}
        <div class="riga-btn">${opz.giocaPartita ? `<button class="grande" data-a="gioca" data-id="${esc(prossima.id)}" ${ui.occupato ? 'disabled' : ''}>Gioca la partita</button>` : ''}
        <button class="sec" data-a="simula" data-id="${esc(prossima.id)}" ${ui.occupato ? 'disabled' : ''}>Simula</button></div></div>`;
    } else {
      centro = `<div class="carta">Nessuna delle tue squadre è ancora in gara. Il torneo può andare avanti da solo.
        <div class="riga-btn"><button class="grande" data-a="fino">Simula fino alla fine</button></div></div>`;
    }
    const f = t.fasi;
    const schede = [['gironi', 'Gironi', f.some((x) => x.tipo === 'gironi')], ['tabellone', 'Tabellone', t.toJSON().piano.some((x) => x.tipo === 'eliminazione')], ['mie', 'Le mie partite', t.umani.length > 0]]
      .filter((x) => x[2]);
    if (!schede.some((s) => s[0] === ui.scheda)) ui.scheda = (f.at(-1).tipo === 'eliminazione' ? 'tabellone' : schede[0]?.[0]);
    const corpo = ui.scheda === 'tabellone' ? vistaTabellone(t) : ui.scheda === 'mie' ? vistaMie(t) : vistaGironi(t);
    return `${cima}${ui.avviso ? `<div class="avviso">${esc(ui.avviso)}</div>` : ''}${stato}${centro}
      <div class="schede" role="tablist">${schede.map(([id, nome]) => `<button role="tab" data-a="scheda" data-id="${id}" aria-selected="${ui.scheda === id}">${nome}</button>`).join('')}</div>
      ${corpo}`;
  }

  function vistaGironi(t) {
    const fasi = t.fasi.filter((x) => x.tipo === 'gironi');
    let fi = ui.fase != null && t.fasi[ui.fase]?.tipo === 'gironi' ? ui.fase : fasi.at(-1).indice;
    const f = t.fasi[fi];
    const mio = t.umani.map((u) => f.gironi.findIndex((g) => g.squadre.includes(u.stato))).find((k) => k >= 0) ?? 0;
    const gi = ui.girone != null && ui.girone < f.gironi.length ? ui.girone : mio;
    const scegliFase = fasi.length > 1 ? `<select data-k="fase" aria-label="Fase">${fasi.map((x) => `<option value="${x.indice}"${x.indice === fi ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>` : '';
    const scegliGirone = f.gironi.length > 1 ? `<select data-k="girone" aria-label="Girone">${f.gironi.map((g, k) => `<option value="${k}"${k === gi ? ' selected' : ''}>Girone ${esc(g.nome)}${t.umani.some((u) => g.squadre.includes(u.stato)) ? ' ★' : ''}</option>`).join('')}</select>` : '';
    const righe = t.classifica(fi, gi);
    const regola = f.passano ? `Passano le prime ${f.passano}${f.ripescate ? ` e le ${f.ripescate} migliori ${ordinale(f.passano + 1)} di tutti i gironi` : ''}.` : 'Vince chi fa più punti: 3 a vittoria.';
    const tab = `<table><thead><tr><th>#</th><th>Squadra</th><th class="n">G</th><th class="n">V</th><th class="n">P</th><th class="n" title="Differenza punti (fatti meno subiti)">DP</th><th class="n">Pt</th></tr></thead><tbody>
      ${righe.map((r) => `<tr class="${[r.esito, r.umano ? 'io' : ''].join(' ')}"><td>${r.posizione}</td><td class="sq">${ban(r.codice)} ${nomeSq(t, r.codice)}</td><td class="n">${r.giocate}</td><td class="n">${r.vinte}</td><td class="n">${r.perse}</td><td class="n">${r.differenza > 0 ? '+' : ''}${r.differenza}</td><td class="n"><b>${r.punti}</b></td></tr>`).join('')}
      </tbody></table>`;
    const leg = f.passano ? `<div class="leg"><span><i style="background:#2a9d5c"></i>passa</span>${f.ripescate ? '<span><i style="background:#e9a400"></i>ripescata' + (f.finita ? '' : ' (per ora)') + '</span>' : ''}</div>` : '';
    let rip = '';
    if (f.ripescate) {
      const rr = t.classificaRipescaggio(fi);
      rip = `<details><summary>Classifica delle ${ordinale(f.passano + 1)} (ripescaggio)</summary><table><tbody>
        ${rr.map((r) => `<tr class="${[r.esito, r.umano ? 'io' : ''].join(' ')}"><td>${r.posizione}</td><td class="sq">${ban(r.codice)} ${esc(r.nome)} <span class="piccolo">gir. ${esc(r.girone)}</span></td><td class="n">${r.giocate} G</td><td class="n">${r.differenza > 0 ? '+' : ''}${r.differenza}</td><td class="n"><b>${r.punti}</b></td></tr>`).join('')}
        </tbody></table><div class="piccolo">Se i gironi non sono tutti uguali conta la media per partita.</div></details>`;
    }
    const partite = f.partite.filter((p) => p.girone === gi);
    const perG = new Map(); for (const p of partite) { if (!perG.has(p.giornata)) perG.set(p.giornata, []); perG.get(p.giornata).push(p); }
    const cal = `<details><summary>Calendario e risultati</summary>${[...perG].map(([g, ps]) => `<div class="turno">Giornata ${g}</div>${ps.map((p) => rigaRis(t, p)).join('')}`).join('')}</details>`;
    return `<div style="display:grid;gap:6px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">${scegliFase}${scegliGirone}</div>
      <p class="piccolo">${esc(regola)}</p>${tab}${leg}${rip}${cal}`;
  }

  // tabellone a albero: una colonna per turno, ogni partita a metà fra le due da cui arriva
  function vistaTabellone(t) {
    const f = t.fasi.find((x) => x.tipo === 'eliminazione');
    const k = f ? f.squadre : t.toJSON().piano.find((x) => x.tipo === 'eliminazione')?.squadre;
    if (!k) return '';
    const nTurni = Math.round(Math.log2(k));
    const nomi = Array.from({ length: nTurni }, (_, i) => nomeTurno(k / 2 ** i));
    const inizio = Math.min(ui.daTurno ?? (k > 16 ? nTurni - 4 : 0), nTurni - 1);
    const partiteTurno = (i) => (f ? f.partite.filter((p) => p.turno === i && !p.terzoPosto) : []);
    const finale = f?.partite.find((p) => p.finale), terzo = f?.partite.find((p) => p.terzoPosto);
    const lato = (p, c, idx) => {
      if (!c) return `<div class="lato vuoto"><span class="ban"></span><span class="nm">${f ? '' : 'dai gironi'}</span><b></b></div>`;
      const r = p?.risultato, vinto = r && r.vincitore === idx, perso = r && r.vincitore !== idx;
      const io = t.squadra(c)?.umano;
      return `<div class="lato${vinto ? ' vinto' : ''}${perso ? ' perso' : ''}${io ? ' io' : ''}">${ban(c)}<span class="nm">${esc(nomeStato(c))}</span><b>${r ? r.punti[idx] : ''}</b></div>`;
    };
    const box = (p) => `<div class="match${p && t.conUmano(p) ? ' mio' : ''}">${lato(p, p?.casa, 0)}${lato(p, p?.ospite, 1)}</div>`;
    const colonne = [];
    for (let i = inizio; i < nTurni; i++) {
      const n = k / 2 ** (i + 1);
      const ps = i === nTurni - 1 && finale ? [finale] : partiteTurno(i);
      const slot = Array.from({ length: n }, (_, j) => ps[j] ?? null);
      const coppie = [];
      if (n === 1) coppie.push(`<div class="coppia sola"><div class="slot">${box(slot[0])}</div></div>`);
      else for (let j = 0; j < n; j += 2) coppie.push(`<div class="coppia"><div class="slot">${box(slot[j])}</div><div class="slot">${box(slot[j + 1])}</div></div>`);
      colonne.push(`<div class="col${i > inizio ? ' segue' : ''}"><div class="tit">${esc(nomi[i])}</div><div class="corpo">${coppie.join('')}</div></div>`);
    }
    const scegli = nTurni > 3 ? `<label class="campo" style="margin:6px 0"><span>Mostra da</span><select data-k="daTurno">${nomi.slice(0, nTurni - 1).map((nm, i) => `<option value="${i}"${i === inizio ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></label>` : '';
    const campione = finale?.risultato ? (finale.risultato.vincitore === 0 ? finale.casa : finale.ospite) : null;
    return `${scegli}<div class="tabellone" tabindex="0" aria-label="Tabellone">${colonne.join('')}
        ${campione ? `<div class="col segue campione"><div class="tit">Campione</div><div class="corpo"><div class="coppia sola"><div class="slot"><div class="match oro">${ban(campione)}<b>${esc(nomeStato(campione))}</b></div></div></div></div></div>` : ''}</div>
      ${terzo ? `<div class="turno">Finale per il 3° posto</div><div class="tabellone"><div class="col"><div class="corpo"><div class="coppia sola"><div class="slot">${box(terzo)}</div></div></div></div></div>` : ''}
      ${f ? '' : '<p class="piccolo">Gli accoppiamenti si riempiono alla fine dei gironi.</p>'}`;
  }

  function vistaMie(t) {
    return t.umani.map((u) => `<div class="turno">${ban(u.stato)} ${esc(u.nome)}</div>${t.partiteDi(u.stato).filter((p) => p.risultato || p === t.prossima()).map((p) => {
      const fz = t.fasi[p.fase];
      const dove = fz.tipo === 'eliminazione' ? fz.turni[p.turno].nome : `${fz.nome}${fz.gironi[p.girone].nome ? ' ' + fz.gironi[p.girone].nome : ''}, g. ${p.giornata}`;
      return `<div class="piccolo" style="margin-top:4px">${esc(dove)}</div>${rigaRis(t, p)}`;
    }).join('') || '<p class="piccolo">Ancora nessuna partita.</p>'}`).join('');
  }

  function rigaRis(t, p) {
    const r = p.risultato, io = t.conUmano(p);
    const v = r ? r.vincitore : -1;
    const migl = r && (r.migliori?.[0] != null || r.migliori?.[1] != null) ? `<div class="piccolo" style="grid-column:1/4;text-align:center">miglior lancio ${fmtD(r.migliori[0])} · ${fmtD(r.migliori[1])}${r.simulata ? ' · simulata' : ''}</div>` : '';
    return `<div class="ris${io ? ' io' : ''}"><span class="a${v === 0 ? ' vinta' : ''}">${nomeStato(p.casa) ? esc(nomeStato(p.casa)) : ''} ${ban(p.casa)}</span>
      <span class="p">${r ? `${r.punti[0]}–${r.punti[1]}${r.extra ? '*' : ''}` : '–'}</span>
      <span class="${v === 1 ? 'vinta' : ''}">${ban(p.ospite)} ${esc(nomeStato(p.ospite))}</span>${io ? migl : ''}</div>`;
  }

  // ---------------------------------------------------------- azioni
  // premiazione 3D del gioco: una volta sola, quando il torneo ha il suo campione
  async function forsePremia() {
    const t = ui.torneo;
    if (!t?.finito || t.toJSON().premiato || !opz.premiazione) return;
    t.toJSON().premiato = true; arch.salva(t);
    const podio = (t.toJSON().podio || []).slice(0, 3).map((c, k) => {
      const s = t.squadra(c);
      return { posto: k + 1, nome: s?.nome ?? nomeStato(c), stato: c, set: setDi(c) ?? t.toJSON().set ?? 'stati', giocatore: s?.umano ? s.giocatore : null };
    });
    try { await opz.premiazione(podio); } catch (e) { console.error(e); }
    disegna();
  }
  async function gioca(id) {
    const t = ui.torneo, p = t.partita(id); if (!p || p.risultato || ui.occupato) return;
    ui.occupato = true; ui.avviso = ''; disegna();
    let ris = null;
    try { ris = await opz.giocaPartita(t.configPartita(id)); }
    catch (e) { console.error(e); ui.avviso = 'La partita non è andata a buon fine: riprova.'; }
    ui.occupato = false;
    if (ris) {
      try { t.registraRisultato(id, ris); ui.avviso = commento(t, p); }
      catch (e) { console.error(e); ui.avviso = `Risultato non valido: ${e.message}`; }
      arch.salva(t);
    } else if (!ui.avviso) ui.avviso = 'Partita interrotta: la puoi rigiocare quando vuoi.';
    disegna();
    forsePremia();
  }
  function commento(t, p) {
    const r = p.risultato, w = r.vincitore === 0 ? p.casa : p.ospite, l = r.vincitore === 0 ? p.ospite : p.casa;
    const sw = t.squadra(w), sl = t.squadra(l);
    const pt = `${Math.max(...r.punti)}–${Math.min(...r.punti)}${r.extra ? ' allo spareggio' : ''}`;
    let s = sw.umano ? (sw.giocatore === 'Tu' ? `Hai vinto con ${sw.nome} ${pt}!` : `${sw.giocatore} vince con ${sw.nome} ${pt}!`) : `${sl.nome} perde ${pt} contro ${sw.nome}.`;
    if (t.finito) s += t.toJSON().podio[0] === w && sw.umano ? ` ${sw.nome} è campione!` : '';
    return s;
  }

  radice.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a, id = b.dataset.id;
    if (a !== 'gioca') ui.avviso = '';
    if (a === 'chiudi') { opz.alChiudere?.(); return; }
    if (a === 'home') { ui.vista = 'home'; ui.torneo = null; }
    else if (a === 'nuovo') ui.vista = 'nuovo';
    else if (a === 'formato') { nuovo.formato = id; salvaPref(); }
    else if (a === 'set') { nuovo.set = id; nuovo.area = 'tutto'; salvaPref(); }
    else if (a === 'aggiungi') {
      const cont = nuovo.formato === 'mondiale' || nuovo.formato === 'fasefinale' ? null : nuovo.area;
      const libero = elementiDi(nuovo.set, cont).find((c) => !nuovo.persone.some((p) => p.stato === c));
      nuovo.persone.push({ nome: '', stato: libero }); salvaPref();
    } else if (a === 'togli') { nuovo.persone.splice(+b.dataset.i, 1); salvaPref(); }
    else if (a === 'crea') {
      try {
        const pers = nuovo.persone.map((p, i) => ({ stato: p.stato, nome: p.nome.trim() || (nuovo.persone.length > 1 ? `Giocatore ${i + 1}` : 'Tu') }));
        const cont = nuovo.formato === 'mondiale' || nuovo.formato === 'fasefinale' || nuovo.area === 'tutto' ? null : nuovo.area;
        const t = creaTorneo({ set: nuovo.set, formato: nuovo.formato, area: cont, umani: pers, andataRitorno: nuovo.andataRitorno, difficolta: nuovo.difficolta, ostacoli: nuovo.ostacoli, campo: nuovo.campo,
          squadre: nuovo.formato === 'campionato' ? +nuovo.squadreCamp : +nuovo.squadre, storico });
        arch.salva(t); ui.torneo = t; ui.vista = 'torneo'; ui.scheda = 'gironi'; ui.fase = ui.girone = null;
        ui.avviso = 'Sorteggio fatto! Ecco il tuo girone.';
        if (t.fasi[0].tipo === 'eliminazione') { ui.scheda = 'tabellone'; ui.avviso = 'Sorteggio fatto! Ecco il tabellone.'; }
      } catch (err) { ui.avviso = err.message; }
    } else if (a === 'apri') { ui.torneo = arch.carica(id); ui.vista = 'torneo'; ui.fase = ui.girone = null; ui.scheda = 'gironi'; }
    else if (a === 'elimina') { arch.elimina(id); }
    else if (a === 'scheda') ui.scheda = id;
    else if (a === 'simula') { ui.torneo.simula(id); const p = ui.torneo.partita(id); ui.avviso = 'Simulata: ' + commento(ui.torneo, p); arch.salva(ui.torneo); }
    else if (a === 'fino') { ui.torneo.simulaTutto(); arch.salva(ui.torneo); ui.scheda = 'tabellone'; }
    else if (a === 'gioca') { gioca(id); return; }
    disegna();
    if (a === 'simula' || a === 'fino') forsePremia();
    if (['apri', 'crea', 'nuovo', 'home'].includes(a)) radice.scrollIntoView?.({ block: 'start' });
  });
  radice.addEventListener('change', (e) => {
    const k = e.target.dataset.k, pk = e.target.dataset.p;
    if (pk) {
      const i = +e.target.closest('.persona').dataset.i;
      if (pk === 'stato' && nuovo.persone.some((p, j) => j !== i && p.stato === e.target.value)) { ui.avviso = `${nomeStato(e.target.value)} è già di un'altra persona.`; disegna(); return; }
      nuovo.persone[i][pk] = e.target.value; ui.avviso = ''; salvaPref(); if (pk === 'stato') disegna(); return;
    }
    if (k === 'fase') { ui.fase = +e.target.value; ui.girone = null; }
    else if (k === 'girone') ui.girone = +e.target.value;
    else if (k === 'daTurno') ui.daTurno = +e.target.value;
    else if (k === 'andataRitorno') nuovo.andataRitorno = e.target.checked;
    else if (k) nuovo[k] = e.target.value;
    salvaPref(); disegna();
  });
  radice.addEventListener('input', (e) => {
    if (e.target.dataset.p !== 'nome') return;
    nuovo.persone[+e.target.closest('.persona').dataset.i].nome = e.target.value; salvaPref();
  });

  // ridisegno per le bandiere arrivate, senza disturbare chi sta scrivendo o scegliendo
  const ridisegna = () => {
    if (!radice.isConnected) { ridisegni.delete(ridisegna); return; }
    const a = document.activeElement;
    if (a && radice.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName)) { setTimeout(ridisegna, 1500); return; }
    const y = radice.closest('.cmp-strato')?.scrollTop, tb = radice.querySelector('.tabellone')?.scrollLeft;
    disegna();
    if (y != null) radice.closest('.cmp-strato').scrollTop = y;
    const nt = radice.querySelector('.tabellone'); if (nt && tb) nt.scrollLeft = tb;
  };
  ridisegni.add(ridisegna);
  disegna();
  Promise.all([pronte, livelliPronti]).then(() => { if (radice.isConnected) disegna(); });
  return {
    archivio: arch, storico,
    aggiorna: disegna,
    apri(id) { const t = arch.carica(id); if (t) { ui.torneo = t; ui.vista = 'torneo'; disegna(); } },
    distruggi() { radice.remove(); },
  };
}

/** Come apriCampionati, in un pannello a tutto schermo. Ritorna { chiudi(), nascondi(), mostra(), ... } */
export function mostraCampionati(opz = {}) {
  stile();
  const strato = document.createElement('div'); strato.className = 'cmp-strato';
  document.body.append(strato);
  const chiudi = () => { c.distruggi(); strato.remove(); opz.alChiudere?.(); };
  const c = apriCampionati(strato, {
    ...opz, alChiudere: chiudi,
    // durante la partita il pannello si nasconde e torna quando il gioco ha finito
    giocaPartita: opz.giocaPartita && (async (cfg) => {
      strato.hidden = true; strato.style.display = 'none';
      try { return await opz.giocaPartita(cfg); } finally { strato.hidden = false; strato.style.display = ''; }
    }),
    // la cerimonia è in 3D sotto il pannello: lo nascondo finché non finisce
    premiazione: opz.premiazione && (async (podio) => {
      strato.style.display = 'none';
      try { return await opz.premiazione(podio); } finally { strato.style.display = ''; }
    }),
  });
  return { ...c, chiudi, nascondi() { strato.style.display = 'none'; }, mostra() { strato.style.display = ''; } };
}

// ------------------------------------------------------------------ testi
function ordinale(n) { return ['', 'prime', 'seconde', 'terze', 'quarte', 'quinte', 'seste'][n] ?? `${n}ª`; }
function descriviPiano(piano, formato, ar, n) {
  const li = piano.map((f) => {
    if (f.tipo === 'eliminazione') return `<li>${esc(f.nome)} a ${f.squadre} squadre, partita secca${f.squadre >= 4 ? ', con finale per il 3° posto' : ''}.</li>`;
    if (f.gironi === 1) return `<li>${f.squadre} squadre, tutti contro tutti${ar ? ' andata e ritorno' : ''}: ${f.passano ? `passano le prime ${f.passano}` : 'vince chi fa più punti'} (3 a vittoria).</li>`;
    const dim = Math.ceil(f.squadre / f.gironi), dmin = Math.floor(f.squadre / f.gironi);
    return `<li>${esc(f.nome)}: ${f.squadre} squadre in ${f.gironi} gironi da ${dmin === dim ? dim : `${dmin}–${dim}`}; passano le prime ${f.passano}${f.ripescate ? ` più le ${f.ripescate} migliori ${ordinale(f.passano + 1)} (ripescaggio)` : ''}.</li>`;
  }).join('');
  return `<ul style="margin:6px 0 0;padding-left:20px">${li}</ul><div class="piccolo">Ogni partita è uno contro uno: mani da ${LANCI_PER_PARTITA} tappi a testa; ogni tappo vale 1 punto entro 50 cm dal muro, 2 entro 20 cm, 3 entro 5 cm; vince chi arriva prima a 11.</div>`;
}
