// gioco.js — gameplay e integrazione (regole, turni, comandi, punteggio, menu, HUD).
// Interfacce attese dagli altri moduli: docs/gioco.md. Ogni modulo mancante è sostituito
// dal segnaposto in gioco-segnaposti.js, così il gioco resta giocabile.
import * as THREE from 'three';
import * as S from './gioco-segnaposti.js';
import * as suoni from './gioco-suoni.js';
import * as spett from './gioco-spettacolo.js';
import * as tele from './gioco-telecronaca.js';
import { avviaIntro } from './gioco-intro.js';
import * as inni from './gioco-inni.js';
import * as V from './gioco-vibra.js';
import * as SF from './gioco-sfida.js';
import * as TU from './gioco-tutorial.js';
import { creaMoviola, creaReel } from './gioco-moviola.js';
import * as CR from './gioco-carriera.js';
const { creaCarriera } = CR;
import * as ST from './gioco-stile.js';
// transizione fra schermate con il suo suono
const passa = (tipo, fn) => ST.transizione(tipo, fn, { suono: (t) => suoni.transizione?.(t) });

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const limita = (v, a, b) => Math.max(a, Math.min(b, v));
// Misure a tre decimali (richiesta della persona): 6,103 cm; da 1 m in su 1,254 m.
// I confronti usano la stessa precisione: distanze arrotondate al millesimo di centimetro.
const fmt = (d) => d == null ? 'fuori' : d < 1 ? `${(d * 100).toFixed(3).replace('.', ',')} cm` : `${d.toFixed(3).replace('.', ',')} m`;
const millesimi = (d) => d == null ? null : Math.round(Math.max(0, d) * 1e5) / 1e5;
const attendi = (ms) => new Promise((r) => setTimeout(r, ms));

const LANCI = 5;             // lanci per giocatore (= manche regolari)
const ANGOLO_MAX = 0.35;     // rad
const CHIAVE_MENU = 'tappi-menu';

// ---------------------------------------------------------------- moduli
async function carica(nome, export_) {
  try {
    const m = await import(`./${nome}.js`);
    if (m[export_]) return m;
    console.warn(`${nome}.js non ha ${export_}: uso il segnaposto`);
  } catch (e) { console.warn(`${nome}.js non caricato: uso il segnaposto`, e); }
  return null;
}
const [mA, mF, mT, mB, mC] = await Promise.all([
  carica('ambiente', 'creaAmbiente'), carica('fisica', 'creaFisica'), carica('tappi', 'creaTappo'),
  carica('bot', 'creaBot'), carica('classifiche', 'Classifiche'),
]);
const A = mA || S, F = mF || S, T = mT || S, B = mB || S;
{ // riga di stato dei moduli: compare solo se qualcosa non si è caricato
  const mancanti = [['ambiente', mA], ['fisica', mF], ['tappi', mT], ['bot', mB], ['classifiche', mC]].filter(([, m]) => !m).map(([n]) => n);
  $('moduli').textContent = mancanti.length ? `Non caricati: ${mancanti.join(', ')} (uso una versione semplice)` : '';
  $('moduli').hidden = !mancanti.length;
}

const DUREZZE = (mF?.DUREZZE_ELASTICO || S.DUREZZE_ELASTICO).map((d) => ({ id: d.id, nome: d.nome }));
const DUREZZA_STD = 3;
const VARIANTI = (T.TIPI_TAPPO || S.TIPI_TAPPO).map((t) => ({ id: t.id, nome: t.nome, colore: t.colore }));
const LIVELLI = (mB?.LIVELLI_BOT || S.LIVELLI_BOT).map((l) => ({ ...l, id: String(l.id) }));
const STILI = (mB?.STILI_BOT || []).map((x) => ({ id: x.id, nome: x.nome, daLivello: x.daLivello ?? 1 }));
// Nel menu il bot ha 5 gradini (scelta della persona), il medio di partenza; ognuno usa un livello di bot.js.
const GRADINI = [['1', 'Molto facile'], ['3', 'Facile'], ['5', 'Medio'], ['7', 'Difficile'], ['10', 'Campione']]
  .filter(([id]) => LIVELLI.some((l) => l.id === id)).map(([id, nome]) => ({ id, nome }));
if (GRADINI.length < 2) GRADINI.splice(0, GRADINI.length, ...LIVELLI.map((l) => ({ id: l.id, nome: `Livello ${l.id}` })));
const LIVELLO_STD = GRADINI[Math.floor(GRADINI.length / 2)].id;
const ALIAS_LIVELLI = { facile: '3', medio: '5', difficile: '7', campione: '10' };
// un livello salvato da prima (1..10) va al gradino più vicino
const gradinoVicino = (t) => { const n = Number(ALIAS_LIVELLI[t] ?? t); if (!Number.isFinite(n)) return LIVELLO_STD;
  return GRADINI.reduce((m, g) => (Math.abs(+g.id - n) < Math.abs(+m.id - n) ? g : m)).id; };
const nomeGradino = (t) => GRADINI.find((g) => g.id === t)?.nome || `livello ${t}`;

// Set di tappi: oggi gli stati, in futuro altri (marchi, stati non riconosciuti...).
// tappi.js può esportare SET_TAPPI = [{ id, nome, elementi: [{ id, nome }] }]; altrimenti uso STATI.
function setTappi() {
  if (mT?.elencoSet && mT?.elementiSet) {
    const l = mT.elencoSet().map((x) => ({ id: x.id, nome: x.nome, elementi: mT.elementiSet(x.id).map((e) => ({ id: e.id, nome: e.nome })) })).filter((x) => x.elementi.length);
    if (l.length) return l;
  }
  if (Array.isArray(mT?.SET_TAPPI) && mT.SET_TAPPI.length) {
    return mT.SET_TAPPI.map((s) => ({ id: s.id, nome: s.nome, elementi: (s.elementi || s.voci || []).map((e) => ({ id: e.id ?? e.codice, nome: e.nome })) }));
  }
  const stati = (mT?.STATI || S.STATI).map((s) => ({ id: s.codice ?? s.id, nome: s.nome }));
  return [{ id: 'stati', nome: 'Stati del mondo', elementi: stati }];
}
const SET = setTappi();
const elementoSet = (setId, id) => SET.find((s) => s.id === setId)?.elementi.find((e) => e.id === id);

function bandieraURL(setId, id) {
  try {
    // icona "tappo in 3D" di tappi.js (gonna zigrinata e luce); se manca, la faccia piatta
    let r = null;
    try { r = mT?.iconaTappoSet?.({ set: setId, elemento: id }, 48) ?? null; } catch { r = null; }
    if (!r) r = mT?.facciaCanvas ? mT.facciaCanvas({ set: setId, elemento: id }, 96)
      : setId === 'stati' && !mT?.STATI ? S.disegnaBandiera(id) : null;
    if (!r) return null;
    return typeof r === 'string' ? r : r.toDataURL?.() ?? null;
  } catch { return null; }
}

// ---------------------------------------------------------------- scena
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
(mA?.configuraRenderer)?.(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 60);

let amb;
// arena (sfondo del campo): scelta nel menu, 'caso' = una a caso a ogni partita
const CHIAVE_ARENA = 'tappi-arena';
let sceltaArena = (() => { try { return localStorage.getItem(CHIAVE_ARENA) || 'caso'; } catch { return 'caso'; } })();
// qualità grafica (menu Impostazioni): 'auto' | 'bassa' | 'media' | 'alta', la applica l'ambiente
const CHIAVE_GRAFICA = 'tappi-grafica';
let sceltaGrafica = (() => { try { return localStorage.getItem(CHIAVE_GRAFICA) || 'auto'; } catch { return 'auto'; } })();
try { amb = A.creaAmbiente(scene, { lunghezza: 3, larghezza: 0.6, camera, renderer, arena: sceltaArena, qualita: sceltaGrafica }); }
catch (e) { console.error('creaAmbiente ha dato errore, uso il segnaposto', e); amb = S.creaAmbiente(scene, {}); }

// Spettacolo stile flipper (gioco-spettacolo.js): eventi del tiro al tabellone, alla scena, ai suoni e al display
const schermo = spett.creaSchermo(document.getElementById('gioco') || document.body);
const regia = spett.creaRegia({
  // false = niente tabellone da flipper: allora la scritta va sullo schermo
  tabellone: (e) => { P.ultimoEvento = e; if (e?.grande) V.festa(e.tipo); if (!amb.tabellone?.evento) return false; amb.tabellone.evento(e); },
  festeggia: (e) => amb.festeggia?.(e),
  suono: (tipo, k) => suoni.spettacolo?.(tipo, k),
  cue: (nome, info, tipo) => suoni.cue?.(nome, info, tipo),
  voce: (e) => parla(e),
  schermo: (e) => schermo.mostra(e),
  inizioGrande: () => { if (amb.tabellone?.evento) vistaTabellone(); },
  fineGrandi: () => { if (P.fase === 'attesa' || P.fase === 'fineManche' || P.fase === 'fine') vista('alto'); },
  pulisci: () => schermo.nascondi(),
});
// telecronaca a voce: tace se il suono è spento
function parla(e) { if (suoni.suonoAttivo()) tele.commenta(e); }
// camera sul tabellone per gli eventi grandi ('tabellone' se l'ambiente la offre, se no 'arena')
function vistaTabellone() {
  try { if (tc?.impostaVista) { try { tc.impostaVista('tabellone'); return; } catch {} tc.impostaVista('arena'); return; } } catch {}
}
const zMuro = amb.zMuro ?? 4, larghezza = amb.larghezza ?? 0.6;

let fis;
try { fis = F.creaFisica({ zMuro, larghezza, sponde: 'rimbalzo' }); } catch (e) { console.error(e); fis = S.creaFisica({ zMuro, larghezza }); }

// legno della tavola: aspetto da ambiente.js, attrito e nodi da fisica.js
const LEGNI = (mA?.LEGNI || mF?.LEGNI || []).map((l) => ({ id: l.id, nome: l.nome }));
const CHIAVE_LEGNO = 'tappi-legno';
let sceltaLegno = (() => { try { return localStorage.getItem(CHIAVE_LEGNO) || 'caso'; } catch { return 'caso'; } })();
const tavola = { legno: null, nodi: [] };
function preparaTavola() {
  if (!LEGNI.length) return;
  // in rete la tavola (legno e seme) la decide chi ha creato la stanza: uguale sui due telefoni
  const fissa = P.rete?.config?.tavola;
  const liberi = LEGNI.filter((l) => libero('legno', l.id));
  const ct = P.torneo?.config;
  const semeT = ct?.arena === 'caso' && Number.isFinite(Number(ct.semeArena)) ? Math.abs(Math.floor(Number(ct.semeArena))) : null;
  const id = fissa?.legno && LEGNI.some((l) => l.id === fissa.legno) ? fissa.legno
    : semeT != null && liberi.length ? liberi[Math.floor(semeT / 7) % liberi.length].id // nei tornei anche la tavola cambia a ogni partita
    : liberi.some((l) => l.id === sceltaLegno) ? sceltaLegno : (liberi.length ? liberi : LEGNI)[Math.floor(Math.random() * (liberi.length || LEGNI.length))].id;
  try { amb.impostaLegno?.(id, fissa?.seme ?? (semeT != null ? 1 + (semeT % 9999) : 1 + Math.floor(Math.random() * 9999))); } catch (e) { console.error(e); }
  tavola.legno = id; tavola.nodi = amb.nodi || [];
  const irr = amb.irregolarita;
  tavola.oggetto = irr ? { legno: id, ...irr } : { legno: id, nodi: tavola.nodi };
  if (irr?.nodi) tavola.nodi = irr.nodi;
  try { fis.impostaTavola?.(tavola.oggetto); } catch (e) { console.error(e); }
  scegliArena();
}
const arenaValida = (id) => !!amb.arene?.some((a) => a.id === id);
const arenaACaso = () => { const tutte = amb.arene || [], l = tutte.filter((a) => libero('arena', a.id)); const x = l.length ? l : tutte; return x.length ? x[Math.floor(Math.random() * x.length)].id : 'spiaggia'; };
// carriera: campi, tavole e tappi si sbloccano con le stelle (gioco-carriera.js); prima che esista è tutto libero
let carriera = null;
const libero = (tipo, id) => !carriera || carriera.sbloccato(tipo, id);
// Arena della partita: in rete la decide chi ha creato la stanza; nei tornei un campo a caso a ogni partita
// (config.arena 'caso') o quello del menu (config.arena null); altrimenti quella scelta nel menu (o una a caso).
function scegliArena() {
  if (typeof amb.impostaArena !== 'function') return;
  const c = P.torneo?.config;
  let id = P.rete?.config?.tavola?.arena;
  if (!arenaValida(id) && c && c.arena === 'caso') {
    // richiesta della persona: nei tornei un campo a caso a ogni partita, fra quelli sbloccati;
    // col seme della partita, così riaprendola il campo resta lo stesso
    // tutti i campi, anche quelli non ancora sbloccati in carriera: nei tornei si gioca "in trasferta"
    // (con solo i campi sbloccati, all'inizio della carriera usciva sempre lo stesso: segnalato dalla persona)
    const x = (amb.arene || []).filter((a) => arenaValida(a.id));
    if (x.length) id = x[Math.abs(Math.floor(Number(c.semeArena) || 0)) % x.length].id;
    if (!(Number.isFinite(Number(c.semeArena)))) id = arenaACaso();
  }
  if (!arenaValida(id) && c && c.arena !== 'caso' && c.arena !== null) {
    const testo = `${c.fase || ''} ${c.titolo || ''}`;
    const finale = /finale/i.test(testo) && !/semifinal|quarti|ottavi|sedicesimi|3°|terzo|fase finale/i.test(testo);
    if (finale && arenaValida('stadio')) id = 'stadio';
    else if ((c.giocatori || []).every((g) => (g.set === 'regioniItaliane' || g.set === 'capoluoghi')) && arenaValida('piazza')) id = 'piazza';
  }
  if (!arenaValida(id)) id = arenaValida(sceltaArena) && libero('arena', sceltaArena) ? sceltaArena : arenaACaso();
  if (id !== amb.arena) Promise.resolve(amb.impostaArena(id)).catch((e) => console.error(e));
}

// telecamera: quella dell'ambiente se c'è, altrimenti la mia
const VISTE = {
  lancio: [[0, 0.32, -1.0], [0, 0, zMuro * 0.35]],
  muro: [[0.25, 0.55, zMuro - 0.9], [0, 0, zMuro - 0.2]],
  alto: [[0, 1.1, zMuro - 0.42], [0, 0, zMuro - 0.4]],
};
const cam = { pos: new THREE.Vector3(...VISTE.lancio[0]), guarda: new THREE.Vector3(...VISTE.lancio[1]), pObj: new THREE.Vector3(...VISTE.lancio[0]), gObj: new THREE.Vector3(...VISTE.lancio[1]), segui: null };
const tc = amb.telecamera;
function vista(nome) {
  if (tc?.impostaVista) { try { tc.impostaVista(nome); return; } catch {} }
  cam.segui = null; cam.pObj.set(...VISTE[nome][0]); cam.gObj.set(...VISTE[nome][1]);
}
function segui(mesh) {
  if (tc?.segui) { tc.segui(mesh); return; }
  cam.segui = mesh;
}
function aggiornaCamera(dt) {
  if (tc?.impostaVista) return; // la muove l'ambiente in aggiorna(dt)
  if (cam.segui) {
    const p = cam.segui.position;
    cam.pObj.set(p.x * 0.5, 0.28, Math.min(p.z - 0.55, zMuro - 0.35));
    cam.gObj.set(p.x * 0.5, 0, Math.min(p.z + 0.5, zMuro));
  }
  const a = 1 - Math.exp(-4 * dt);
  cam.pos.lerp(cam.pObj, a); cam.guarda.lerp(cam.gObj, a);
  camera.position.copy(cam.pos); camera.lookAt(cam.guarda);
}
vista('lancio');

// linea di mira
const mira = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.04, gapSize: 0.03, transparent: true, opacity: 0.8 }));
mira.visible = false; scene.add(mira);

function ridimensiona() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', ridimensiona);

// ---------------------------------------------------------------- classifiche
let cl = null;
try { cl = mC ? (mC.classifiche || mC.default || new mC.Classifiche()) : null; } catch (e) { console.error(e); }
const reg = {
  inizia(giocatori) {
    try { return cl?.iniziaPartita({ giocatori: giocatori.map((g) => ({ id: g.id, nome: g.nome, tipo: g.remoto ? 'online' : g.tipo, livello: g.livello })), modalita: 'classica', lanciPerGiocatore: LANCI, lunghezzaPista: zMuro }); }
    catch (e) { console.error(e); }
  },
  lancio(e) { try { return cl?.registraLancio(e); } catch (x) { console.error(x); } },
  fine(vincitore, giocatori) {
    try { if (cl) return cl.terminaPartita({ vincitori: [vincitore.id], punteggi: Object.fromEntries(giocatori.map((g) => [g.id, { punti: g.punti }])) }); } catch (e) { console.error(e); }
    S.registraPartita({ data: new Date().toISOString(), vincitore: vincitore.nome, giocatori: giocatori.map((g) => ({ nome: g.nome, punti: g.punti })) });
  },
  mostra() {
    if (cl && mC.mostraClassifiche) { mC.mostraClassifiche(cl, {}); return; }
    S.mostraClassifica($('classificaCorpo')); $('classifica').hidden = false;
  },
};

// ---------------------------------------------------------------- menu
const NOMI_DEFAULT = ['Tu', 'Amico 2', 'Amico 3', 'Amico 4'];
const STATI_DEFAULT = ['IT', 'FR', 'BR', 'JP', 'DE', 'ES', 'AR', 'US'];
let righe = (() => {
  try { const r = JSON.parse(localStorage.getItem(CHIAVE_MENU)); if (Array.isArray(r) && r.length >= 2) return r; } catch {}
  return [
    { nome: '', tipo: 'umano', set: SET[0].id, elemento: 'IT', variante: VARIANTI[0].id },
    { nome: '', tipo: LIVELLO_STD, set: SET[0].id, elemento: 'FR', variante: VARIANTI[0].id },
  ];
})();

function elementoLibero(setId, i) {
  const el = SET.find((s) => s.id === setId)?.elementi || [];
  const usati = new Set(righe.map((r) => r.elemento));
  return (STATI_DEFAULT.map((c) => el.find((e) => e.id === c)).find((e) => e && !usati.has(e.id)) || el[i % el.length])?.id;
}

// riepilogo della sfida nella schermata principale: bandiere, nomi, livello dei bot
function disegnaSfida() {
  const pezzi = righe.map((r) => {
    const url = bandieraURL(r.set, r.elemento);
    const nome = (r.nome || '').trim() || elementoSet(r.set, r.elemento)?.nome || '';
    const chi = r.tipo === 'umano' ? 'Persona' : `Bot ${nomeGradino(r.tipo).toLowerCase()}`;
    return `<span class="g">${url ? `<img src="${url}" alt="">` : ''}<span><span class="nome">${esc(nome)}</span><span class="liv">${esc(chi)}</span></span></span>`;
  });
  $('sfidaVs').innerHTML = pezzi.join('<span class="contro">VS</span>');
}
const mostraSetup = (si) => { $('home').hidden = !!si; $('setup').hidden = !si; $('menu').scrollTop = 0; };
$('sfida').onclick = () => mostraSetup(true);
$('setupIndietro').onclick = () => mostraSetup(false);
const CHIAVE_SERIE = 'tappi-serie';
let sceltaSerie = (() => { try { return localStorage.getItem(CHIAVE_SERIE) || '1'; } catch { return '1'; } })();
$('serieSel').value = sceltaSerie;
$('serieSel').onchange = (e) => { sceltaSerie = e.target.value; try { localStorage.setItem(CHIAVE_SERIE, sceltaSerie); } catch {} };
$('setupGioca').onclick = () => passa('rotola', () => { mostraSetup(false); iniziaPartita(); });

function disegnaMenu() {
  for (const r of righe) {
    if (!SET.some((s) => s.id === r.set)) r.set = SET[0].id;
    if (!elementoSet(r.set, r.elemento)) r.elemento = SET.find((s) => s.id === r.set).elementi[0]?.id;
    if (!VARIANTI.some((v) => v.id === r.variante) || !libero('tappo', r.variante)) r.variante = VARIANTI[0].id;
    if (r.stile && !STILI.some((x) => x.id === r.stile && x.daLivello <= +r.tipo)) r.stile = '';
    if (r.tipo !== 'umano' && r.tipo !== 'remoto' && !GRADINI.some((g) => g.id === r.tipo)) r.tipo = gradinoVicino(r.tipo);
  }
  const opt = (lista, sel) => lista.map((o) => `<option value="${esc(o.id)}"${o.id === sel ? ' selected' : ''}${o.disabled ? ' disabled' : ''}>${esc(o.nome)}</option>`).join('');
  // liste lunghe con codici "PAESE-..." (regioni europee): raggruppate per paese, in ordine alfabetico
  const optElementi = (lista, sel) => {
    const conPaese = (o) => /^[A-Z]{2}-/.test(o.id);
    if (lista.length <= 30 || lista.filter(conPaese).length < lista.length / 2) return opt(lista, sel);
    const gruppi = new Map(), ALTRI = '~';
    for (const o of lista) { const p = conPaese(o) ? o.id.slice(0, 2) : ALTRI; if (!gruppi.has(p)) gruppi.set(p, []); gruppi.get(p).push(o); }
    if (gruppi.size < 3) return opt(lista, sel);
    const nomePaese = (p) => { if (p === ALTRI) return 'Isole e territori'; try { return mT?.nomeStato?.(p) || p; } catch { return p; } };
    return [...gruppi].map(([p, l]) => [nomePaese(p), l, p === ALTRI]).sort((a, b) => a[2] - b[2] || a[0].localeCompare(b[0], 'it'))
      .map(([n, l]) => `<optgroup label="${esc(n)}">${opt([...l].sort((a, b) => a.nome.localeCompare(b.nome, 'it')), sel)}</optgroup>`).join('');
  };
  $('giocatori').innerHTML = righe.map((r, i) => {
    const url = bandieraURL(r.set, r.elemento);
    const set = SET.find((s) => s.id === r.set);
    const nomeEl = elementoSet(r.set, r.elemento)?.nome || '';
    const campi = [
      SET.length > 1 ? `<select data-k="set" aria-label="Set di tappi">${opt(SET, r.set)}</select>` : '',
      `<select data-k="elemento" aria-label="${esc(set.nome)}"${SET.length > 1 ? '' : ' class="tutta"'}>${optElementi(set.elementi, r.elemento)}</select>`,
      r.tipo !== 'umano' && STILI.length ? `<select data-k="stile" class="tutta" aria-label="Stile del bot">${opt([{ id: '', nome: 'Stile a caso' }, ...STILI.filter((x) => x.daLivello <= +r.tipo).map((x) => ({ id: x.id, nome: 'Stile: ' + x.nome }))], r.stile || '')}</select>` : '',
      VARIANTI.length > 1 ? `<select data-k="variante" class="tutta" aria-label="Tipo di tappo">${opt(VARIANTI.map((v) => (libero('tappo', v.id) ? v : { ...v, nome: `🔒 ${v.nome} · ${carriera.costo('tappo', v.id)} ⭐`, disabled: true })), r.variante)}</select>` : '',
    ].join('');
    return `<div class="giocatore" data-i="${i}">
      <div class="num">Giocatore ${i + 1}</div>
      <div class="g-testa">
        <span class="tappo" style="background:${url ? `center/contain no-repeat url(${url})` : '#ddd'};border-radius:50%"></span>
        <input data-k="nome" maxlength="16" aria-label="Nome giocatore ${i + 1}" placeholder="${esc(nomeEl || (r.tipo === 'umano' ? NOMI_DEFAULT[i] : 'Nome del bot'))}" value="${esc(r.nome)}">
        <select data-k="tipo" aria-label="Chi gioca">${opt([{ id: 'umano', nome: 'Persona' }, ...GRADINI.map((g) => ({ id: g.id, nome: `🤖 ${g.nome}` }))], r.tipo)}</select>
      </div>
      <div class="g-campi">${campi}</div>
    </div>`;
  }).join('');
  disegnaSfida();
  $('piuGiocatore').disabled = righe.length >= 4;
  $('menoGiocatore').disabled = righe.length <= 2;
  try { localStorage.setItem(CHIAVE_MENU, JSON.stringify(righe)); } catch {}
}
$('giocatori').addEventListener('change', (e) => {
  const k = e.target.dataset.k, i = +e.target.closest('.giocatore').dataset.i;
  righe[i][k] = e.target.value;
  if (k === 'set') righe[i].elemento = elementoLibero(righe[i].set, i);
  disegnaMenu();
});
$('giocatori').addEventListener('input', (e) => {
  if (e.target.dataset.k !== 'nome') return;
  righe[+e.target.closest('.giocatore').dataset.i].nome = e.target.value;
  try { localStorage.setItem(CHIAVE_MENU, JSON.stringify(righe)); } catch {}
});
carriera = creaCarriera({ arene: amb.arene || [], legni: LEGNI, varianti: VARIANTI });
// opzioni di tavola e campo: quelle non ancora sbloccate in carriera si vedono col lucchetto e il costo in stelle
const opzioneSblocco = (tipo, x, sel) => {
  const ok = libero(tipo, x.id);
  return `<option value="${esc(x.id)}"${x.id === sel && ok ? ' selected' : ''}${ok ? '' : ' disabled'}>${ok ? esc(x.nome) : `🔒 ${esc(x.nome)} · ${carriera.costo(tipo, x.id)} ⭐`}</option>`;
};
function disegnaScelteCampo() {
  if (!LEGNI.length) return;
  $('campoLegno').hidden = false;
  if (sceltaLegno !== 'caso' && !libero('legno', sceltaLegno)) sceltaLegno = 'caso';
  $('legno').innerHTML = `<option value="caso"${sceltaLegno === 'caso' ? ' selected' : ''}>A caso a ogni partita</option>` + LEGNI.map((l) => opzioneSblocco('legno', l, sceltaLegno)).join('');
  if (amb.arene?.length > 1) {
    $('campoArena').hidden = false;
    if (sceltaArena !== 'caso' && !libero('arena', sceltaArena)) sceltaArena = 'caso';
    $('arena').innerHTML = `<option value="caso"${sceltaArena === 'caso' ? ' selected' : ''}>A caso a ogni partita</option>` + amb.arene.map((a) => opzioneSblocco('arena', a, sceltaArena)).join('');
  }
}
if (LEGNI.length) {
  disegnaScelteCampo();
  $('legno').onchange = (e) => { sceltaLegno = e.target.value; try { localStorage.setItem(CHIAVE_LEGNO, sceltaLegno); } catch {} };
  if (amb.arene?.length > 1) {
    $('arena').onchange = (e) => {
      sceltaArena = e.target.value; try { localStorage.setItem(CHIAVE_ARENA, sceltaArena); } catch {}
      if (arenaValida(sceltaArena) && sceltaArena !== amb.arena) Promise.resolve(amb.impostaArena(sceltaArena)).catch(() => {}); // anteprima dietro al menu
    };
  }
}
$('piuGiocatore').onclick = () => {
  righe.push({ nome: '', tipo: LIVELLO_STD, set: SET[0].id, elemento: null, variante: VARIANTI[0].id });
  righe.at(-1).elemento = elementoLibero(SET[0].id, righe.length - 1);
  disegnaMenu();
};
$('menoGiocatore').onclick = () => { righe.pop(); disegnaMenu(); };
$('apriRegole').onclick = () => { $('regole').hidden = false; };
$('apriClassifica').onclick = () => reg.mostra();
document.querySelectorAll('[data-chiudi]').forEach((b) => { b.onclick = () => { b.closest('.strato').hidden = true; }; });
disegnaMenu();

// ---------------------------------------------------------------- partita
// stato visibile in console per il debug
const P = { giocatori: [], partecipanti: [], manche: 0, extra: false, corrente: null, fase: 'menu', tappi: [], attivo: null, tiro: null, id: null };
globalThis.__tappi = P;

function creaGiocatori(lista = righe) {
  let bot = 0;
  return lista.map((r, i) => {
    const umano = r.tipo === 'umano';
    if (r.tipo === 'remoto') {
      const g = { id: `g${i + 1}`, indice: i, tipo: 'bot', remoto: true, livello: null, set: r.set, elemento: r.elemento, variante: r.variante,
        durezza: DUREZZA_STD, punti: 0, distanze: [], ultima: null, usati: new Set(), bot: P.rete.partita.giocatoreRemoto() };
      g.nomeElemento = elementoSet(r.set, r.elemento)?.nome ?? '';
      g.nome = (r.nome || '').trim() || g.nomeElemento || 'Amico';
      g.descrizione = 'online';
      g.bandiera = bandieraURL(r.set, r.elemento);
      return g;
    }
    const g = {
      id: `g${i + 1}`, indice: i, tipo: umano ? 'umano' : 'bot', livello: umano ? null : r.tipo,
      set: r.set, elemento: r.elemento, variante: r.variante, durezza: DUREZZA_STD,
      punti: 0, distanze: [], ultima: null, usati: new Set(),
    };
    if (!umano) {
      try { g.bot = B.creaBot(r.tipo, { nome: (r.nome || '').trim() || undefined, stato: r.elemento, ...(r.stile ? { stile: r.stile } : {}) }); }
      catch (e) { console.error(e); g.bot = S.creaBot(r.tipo); }
      if (!g.bot.scegliLancio) g.bot = S.creaBot(r.tipo);
      bot++;
    }
    g.nomeElemento = elementoSet(r.set, r.elemento)?.nome ?? '';
    // regola della persona: se il giocatore non scrive un nome, resta il nome della nazione
    g.nome = (r.nome || '').trim() || g.nomeElemento || (umano ? NOMI_DEFAULT[i] : g.bot.nome || `Bot ${bot}`);
    if (!umano) g.descrizione = [g.bot.nomeLivello, g.bot.nomeStile].filter(Boolean).join(', ');
    g.bandiera = bandieraURL(r.set, r.elemento);
    return g;
  }).map((g, _, tutti) => {
    // stessa nazione per due giocatori senza nome: si aggiunge un numero
    const uguali = tutti.filter((x) => x.nome === g.nome);
    if (uguali.length > 1) g.nome = `${g.nome} ${uguali.indexOf(g) + 1}`;
    return g;
  });
}

// ---------------------------------------------------------------- regole (scelte dalla persona)
// Una partita è una "mano" da 5 tappi a testa (uno per elastico). I tappi restano in pista fino alla fine,
// come a bocce, e lancia sempre chi è dietro (chi ha il miglior tappo più lontano dal muro).
// A fine mano chi è "in punto" prende un punto per ogni suo tappo più vicino al muro del miglior tappo avversario.
// Pari al millesimo, o tutti fuori: spareggio con un tappo a testa, finché qualcuno prende il punto.
const TAPPI_MANO = LANCI;

function iniziaPartita(lista, { rivincita = false } = {}) {
  if (!Array.isArray(lista)) { P.torneo = null; P.rete = null; lista = righe; }
  if (P.torneo || P.rete) P.serie = null;
  else if (!rivincita || !P.serie || P.serie.finita) {
    const n = Number(sceltaSerie) || 1;
    P.serie = n > 1 ? { meglioDi: n, vinte: {}, partita: 1, finita: false } : null;
  } else P.serie.partita++;
  P.allenamento = null;
  P.giocatori = creaGiocatori(lista);
  preparaTavola();
  regia.svuota();
  P.fase = 'inizio'; ultimoTiro = null; P.manche = 0; P.extra = false; P.corrente = null; P.esito = null;
  for (const g of P.giocatori) g.puntiMano = 0;
  P.primo = P.giocatori[rivincita && P.primoRivincita != null ? P.primoRivincita : 0] || P.giocatori[0];
  P.id = reg.inizia(P.giocatori) ?? `p${Date.now()}`;
  if (P.serie) setTimeout(() => avviso(`Partita ${P.serie.partita} · al meglio di ${P.serie.meglioDi}${P.serie.partita > 1 ? `\n${punteggioSerie()}` : ''}`, 2200), 300);
  for (const s of ['menu', 'finePartita', 'fineManche']) $(s).hidden = true;
  try { amb.pubblico?.bandiere?.([...new Set(P.giocatori.filter((g) => g.set === 'stati').map((g) => g.elemento))]); } catch {}
  // ingresso dei giocatori come in TV (ambiente), poi la prima mano; un tocco lo salta
  const id = P.id;
  presentaGiocatori().then(() => { if (P.id === id && P.fase === 'inizio') { $('hud').hidden = false; nuovaMano(P.giocatori, TAPPI_MANO); setTimeout(() => { if (P.id === id) commentoStorico(); }, 4200); } });
}
async function presentaGiocatori() {
  if (typeof amb.presentazione !== 'function') return;
  $('hud').hidden = true;
  const salta = () => { try { amb.presentazione.salta?.(); } catch {} };
  addEventListener('pointerdown', salta, { once: true });
  try {
    await amb.presentazione({
      titolo: P.torneo?.config?.titolo ?? null,
      giocatori: P.giocatori.map((g) => ({ nome: g.nome, stato: g.elemento, set: g.set, bandiera: g.bandiera })),
      cue: (nome) => {
        if (nome === 'entra') suoni.transizione?.('fruscio');
        else if (nome === 'vs') { suoni.schiocco?.(1); suoni.cue?.('tabellone', {}, 'vs'); }
      },
    });
  } catch (e) { console.error(e); }
  removeEventListener('pointerdown', salta);
}

function pulisciPista() {
  for (const t of P.tappi) { t.mesh.removeFromParent(); try { t.ombra?.rimuovi?.(); t.obj.dispose?.(); } catch {} }
  P.tappi = []; P.attivo = null; fis.svuota();
  amb.pulisciSegni?.();
  try { amb.premiazione?.togli?.(); } catch {}
  if (!$("cerimonia").hidden) $("cerimonia").hidden = true;
  document.querySelectorAll('.etichetta').forEach((e) => e.remove());
}

// ---------------------------------------------------------------- ostacoli (fino a 3 oggetti a mano, scelta nel menu)
// Richiesta della persona: bottiglie, leggeri avvallamenti nel legno e tappi di spumante in sughero (mobili),
// tutto in scala, al massimo 3 oggetti. Posizioni nuove a ogni mano, fra la linea di lancio e il muro, mai sovrapposti.
// Fisica: fis.impostaOstacoli(lista); disegno: amb.ostacoli.imposta(lista); il sughero si muove: posa a ogni passo.
// Anche nei tornei se il torneo li prevede (config.ostacoli 0–3); mai in rete, nel tutorial e nella sfida.
const CHIAVE_OSTACOLI = 'tappi-ostacoli', CHIAVE_TIPI_OST = 'tappi-ostacoli-tipi';
let sceltaOstacoli = (() => { try { return Number(localStorage.getItem(CHIAVE_OSTACOLI)) || 0; } catch { return 0; } })();
let sceltaTipiOst = (() => { try { return localStorage.getItem(CHIAVE_TIPI_OST) || 'misti'; } catch { return 'misti'; } })();
$('ostacoliSel').value = String(sceltaOstacoli);
$('ostacoliSel').onchange = (e) => { sceltaOstacoli = Number(e.target.value) || 0; try { localStorage.setItem(CHIAVE_OSTACOLI, String(sceltaOstacoli)); } catch {} aggiornaTipiOst(); };
function categorieOstacoli() {
  // le categorie che ambiente (disegno) e fisica (urti) sanno gestire; la bottiglia c'è sempre
  const c = amb.ostacoli?.categorie;
  const ids = Array.isArray(c) ? c.map((x) => x.id ?? x) : ['bottiglia'];
  return ids.filter((id) => id === 'bottiglia' || (id === 'sughero' ? typeof fis.statoOstacolo === 'function' : id === 'avvallamento'));
}
function aggiornaTipiOst() {
  const sel = $('ostacoliTipi'); if (!sel) return;
  const cat = categorieOstacoli();
  for (const o of sel.options) o.hidden = o.value !== 'misti' && !cat.includes(o.value);
  if (sel.selectedOptions[0]?.hidden) sel.value = 'misti';
  $('campoOstacoliTipi').hidden = cat.length < 2 || !sceltaOstacoli;
}
if ($('ostacoliTipi')) {
  $('ostacoliTipi').value = sceltaTipiOst;
  $('ostacoliTipi').onchange = (e) => { sceltaTipiOst = e.target.value; try { localStorage.setItem(CHIAVE_TIPI_OST, sceltaTipiOst); } catch {} };
  aggiornaTipiOst();
}
const caso = (a, b) => a + Math.random() * (b - a);
function preparaOstacoli() {
  const nT = P.torneo ? (P.torneo.config?.ostacoli === 'caso' ? Math.floor(Math.random() * 4) : Number(P.torneo.config?.ostacoli) || 0) : sceltaOstacoli;
  const n = P.rete || P.tutorial || P.sfida ? 0 : Math.max(0, Math.min(3, nT));
  const cat = categorieOstacoli();
  const scelte = P.torneo || sceltaTipiOst === 'misti' || !cat.includes(sceltaTipiOst) ? cat : [sceltaTipiOst];
  const tipi = amb.ostacoli?.tipi; // tipi di bottiglia (birra, cola…): misure dall'ambiente, così urto e disegno coincidono
  const conta = {}, lista = [];
  const xMax = Math.min(0.2, larghezza / 2 - 0.08);
  // gli avvallamenti sono segni del legno: restano gli stessi per tutta la partita (e la tavola si ridisegna una volta sola)
  if (P.avvallamenti?.partita === P.id) for (const o of P.avvallamenti.lista) if (lista.length < n && scelte.includes('avvallamento')) { lista.push(o); conta.avvallamento = (conta.avvallamento || 0) + 1; }
  const avvFissi = P.avvallamenti?.partita === P.id;
  for (let k = 0; lista.length < n && k < 300; k++) {
    const categoria = scelte[Math.floor(Math.random() * scelte.length)];
    if (categoria === 'avvallamento' && avvFissi) continue;
    let o;
    if (categoria === 'avvallamento') {
      const raggio = caso(0.06, 0.13);
      o = { categoria, tipo: 'avvallamento', raggio, profondita: caso(0.001, 0.0025), x: caso(-1, 1) * Math.max(0, larghezza / 2 - raggio - 0.04), z: caso(0.6, zMuro - 0.35) };
    } else if (categoria === 'sughero') {
      o = { categoria, tipo: 'sughero', x: caso(-1, 1) * xMax, z: caso(0.8, zMuro - 0.5) };
    } else {
      const tipo = Array.isArray(tipi) && tipi.length ? (tipi[Math.floor(Math.random() * tipi.length)].id ?? tipi[0]) : 'bottiglia';
      const mis = (Array.isArray(tipi) && tipi.find?.((x) => x.id === tipo)) || {};
      o = { categoria: 'bottiglia', tipo, raggio: mis.raggio ?? amb.ostacoli?.raggio ?? 0.030, ...(mis.altezza ? { altezza: mis.altezza } : {}), ...(mis.massa ? { massa: mis.massa } : {}), x: caso(-1, 1) * xMax, z: caso(0.8, zMuro - 0.7) };
    }
    const r = (q) => (q.categoria === 'avvallamento' ? q.raggio : 0.04);
    if (lista.every((q) => Math.hypot(q.x - o.x, q.z - o.z) > r(q) + r(o) + 0.15)) {
      conta[o.categoria] = (conta[o.categoria] || 0) + 1;
      o.id = `${o.categoria === 'bottiglia' ? 'bottiglia' : o.categoria}${conta[o.categoria]}`;
      lista.push(o);
    }
  }
  if (!avvFissi) P.avvallamenti = { partita: P.id, lista: lista.filter((o) => o.categoria === 'avvallamento') };
  P.ostacoli = lista;
  P.mobili = lista.filter((o) => o.categoria === 'sughero');
  try { fis.impostaOstacoli ? fis.impostaOstacoli(lista) : null; } catch (e) { console.error(e); }
  try { lista.length ? amb.ostacoli?.imposta?.(lista) : amb.ostacoli?.togli?.(); } catch (e) { console.error(e); }
}
// a ogni passo: i sugheri mobili seguono la fisica
function posaMobili() {
  if (!P.mobili?.length || !amb.ostacoli?.posa) return;
  for (const o of P.mobili) { const st = fis.statoOstacolo?.(o.id); if (st) { try { amb.ostacoli.posa(o.id, st); } catch {} } }
}
function togliOstacoli() {
  P.ostacoli = []; P.mobili = [];
  try { fis.togliOstacoli?.(); } catch {}
  try { amb.ostacoli?.togli?.(); } catch {}
}

function nuovaMano(partecipanti, tappiAtesta) {
  pulisciPista();
  preparaOstacoli();
  P.manche++;
  P.partecipanti = partecipanti;
  for (const g of P.giocatori) { g.rimasti = partecipanti.includes(g) ? tappiAtesta : 0; g.ultimoTiro = 0; }
  P.tiriFatti = 0; P.tiriTotali = partecipanti.length * tappiAtesta;
  P.corrente = null;
  moviola.azzera();
  aggiornaHud();
  if (P.tutorial || P.sfida || P.allenamento) { P.ultimoDiTurno = null; setTimeout(prossimoTurno, 900); return; }
  avviso(P.manche === 1 ? `Si gioca a ${OBIETTIVO} punti. ${tappiAtesta} tappi a testa, lancia chi è dietro` : `Mano ${P.manche}`, 2000);
  if (P.manche === 1) parla({ tipo: 'inizio', sottotitolo: partecipanti.map((g) => g.nome).join(' contro '), punti: OBIETTIVO });
  else parla({ tipo: 'mano', punti: P.manche });
  P.ultimoDiTurno = null;
  setTimeout(prossimoTurno, 1100);
}

function creaTappoPer(g) {
  const opz = { variante: g.variante, set: g.set, elemento: g.elemento, ...(g.set === 'stati' ? { bandiera: g.elemento } : {}), nome: g.nome };
  let o;
  try { o = T.creaTappo(opz); } catch (e) { console.error(e); o = S.creaTappo(opz); }
  // la faccia del tappo è disegnata con l'alto della bandiera verso -Z: in pista la si gira di mezzo giro,
  // così dalla linea di lancio la bandiera si legge dritta (Italia col verde a sinistra). La fisica muove il gruppo.
  if (o?.mesh) { const gr = new THREE.Group(); gr.add(o.mesh); o.mesh.rotation.y += Math.PI; gr.userData = o.mesh.userData; o.mesh = gr; }
  return o;
}

const inGioco = (t) => t.lanciato && !t.fuori;
function miglioreDi(g) {
  let m = Infinity;
  for (const t of P.tappi) if (t.g === g && inGioco(t)) { const d = distanzaDi(t); if (d != null && d < m) m = d; }
  return m;
}

// Punteggio (regola della persona): fasce disegnate sulla tavola. Ogni tappo vale per la fascia
// in cui si ferma: entro 5 cm dal muro 3 punti, entro 20 cm 2, entro 50 cm 1, oltre 0.
// Si giocano più mani: vince chi arriva per primo a 11 punti (a pari punti oltre 11 si gioca un'altra mano).
const FASCE = [{ entro: 0.05, punti: 3 }, { entro: 0.20, punti: 2 }, { entro: 0.50, punti: 1 }];
const OBIETTIVO = 11;
const puntiTappo = (d) => (d == null ? 0 : FASCE.find((f) => d < f.entro)?.punti ?? 0);
function calcolaPunti() {
  const cl = (P.partecipanti || []).map((g) => ({ g, d: miglioreDi(g) })).sort((a, b) => a.d - b.d);
  const valori = new Map(), per = Object.fromEntries((P.partecipanti || []).map((g) => [g.id, 0]));
  for (const t of P.tappi) {
    if (!inGioco(t)) continue;
    const v = puntiTappo(distanzaDi(t));
    if (v) { valori.set(t, v); per[t.g.id] += v; }
  }
  const pari = cl.length > 1 && cl[0].d !== Infinity && cl[1].d === cl[0].d;
  const vincitore = cl.length && cl[0].d !== Infinity && !pari ? cl[0].g : null; // chi è in punto (più vicino)
  return { vincitore, punti: vincitore ? per[vincitore.id] : 0, per, valori, pari, cl };
}

// Lancia chi è dietro: fra chi ha ancora tappi, quello col miglior tappo più lontano dal muro.
function chiTira() {
  const possono = P.partecipanti.filter((g) => g.rimasti > 0);
  if (!possono.length) return null;
  if (P.tiriFatti === 0) return possono.includes(P.primo) ? P.primo : possono[0];
  return possono.slice().sort((a, b) => {
    const da = miglioreDi(a), db = miglioreDi(b);
    if (da !== db) return da > db ? -1 : 1;
    return a.ultimoTiro - b.ultimoTiro; // a parità tira chi ha tirato meno di recente
  })[0];
}

function prossimoTurno() {
  if (P.fase === 'menu' || P.fase === 'fine') return;
  const g = chiTira();
  if (!g) { fineMano(); return; }
  P.corrente = g;
  // "TOCCA A" sul tabellone quando cambia chi tira
  if (P.ultimoDiTurno !== g) { P.ultimoDiTurno = g; regia.accoda([{ tipo: 'turno', titolo: 'TOCCA A', sottotitolo: g.nome, giocatore: { id: g.id, nome: g.nome, stato: g.elemento, set: g.set }, intensita: 0.4, durata: 1400 }]); }
  g.durezza = durezzaLibera(g, g.durezza);
  const obj = creaTappoPer(g);
  const id = `m${P.manche}-${g.id}-${g.rimasti}`;
  const t = { id, g, obj, mesh: obj.mesh, raggio: obj.raggio, lanciato: false, fuori: false };
  scene.add(t.mesh);
  try { t.ombra = amb.ombraSotto?.(t.mesh, { raggio: t.raggio }); } catch (e) { console.error(e); }
  fis.aggiungi(id, { raggio: obj.raggio, altezza: obj.altezza, massa: obj.massa, attrito: obj.attrito, restituzione: obj.restituzione, giocatore: g.id, x: 0, z: -1 });
  fis.impostaElastico?.(id, g.durezza);
  P.tappi.push(t); P.attivo = t;
  P.tiro = { tensione: 0, angolo: 0, durezza: g.durezza };
  posizionaInMira();
  suoni.posa();
  P.fase = 'mira';
  try { amb.pubblico?.silenzio?.(true); } catch {} // silenzio prima del tiro
  vista('lancio');
  aggiornaHud();
  if (P.tutorial && g.tipo === 'umano') tutorialPrimaDelTiro(P.tiriFatti);
  if (g.tipo === 'bot') turnoBot(g, t);
}

// Regola: ogni tiro con un elastico diverso, in tutta la partita (dopo averli usati tutti e 5 si ricomincia).
function vietati(g) {
  if (P.allenamento) return new Set(); // in allenamento ogni elastico quante volte vuoi
  if (g.usati.size >= DUREZZE.length) g.usati.clear();
  return g.usati;
}
function durezzaLibera(g, voluta) {
  const no = vietati(g);
  if (!no.has(voluta)) return voluta;
  return DUREZZE.map((d) => d.id).filter((id) => !no.has(id)).sort((a, b) => Math.abs(a - voluta) - Math.abs(b - voluta))[0] ?? voluta;
}

function puntiAttuali() {
  const r = calcolaPunti();
  return Object.fromEntries(P.giocatori.map((x) => [x.id, x.punti + (r.per[x.id] ?? 0)]));
}

function situazione(g) {
  const altri = P.partecipanti.filter((x) => x !== g).reduce((s, x) => s + x.rimasti, 0);
  return {
    zMuro, larghezza, manche: P.tiriFatti + 1, totaleManche: P.tiriTotali, extra: P.extra,
    regole: { tappiInPista: true, lanciaChiEDietro: true, tappiAtesta: TAPPI_MANO, punteggio: { fasce: FASCE, obiettivo: OBIETTIVO }, mano: P.manche },
    tappi: P.tappi.filter((t) => t !== P.attivo && inGioco(t)).map((t) => { const s = fis.stato(t.id); return { id: t.id, giocatore: t.g.id, x: s.x, z: s.z, raggio: t.raggio, massa: t.obj.massa, attrito: t.obj.attrito, mio: t.g === g, fuori: s.fuori }; }),
    punteggi: puntiAttuali(),
    tiriRimasti: Object.fromEntries(P.partecipanti.map((x) => [x.id, x.rimasti])), mieiRimasti: g.rimasti, rimastiDopo: altri,
    inPunto: calcolaPunti().vincitore?.id ?? null,
    mioTappo: { raggio: P.attivo.raggio, massa: P.attivo.obj.massa, attrito: P.attivo.obj.attrito },
    durezze: DUREZZE, elastici: DUREZZE, durezza: g.durezza, elastico: g.durezza, io: g.id,
    elasticiVietati: [...vietati(g)], ostacoli: P.ostacoli || [], legno: tavola.legno, nodi: tavola.nodi, tavola: tavola.oggetto,
  };
}

async function turnoBot(g, t) {
  const pausa = g.bot.tempoDiPensiero?.() ?? 1000;
  let tiro;
  try { tiro = await g.bot.scegliLancio(situazione(g)); } catch (e) {
    console.error(e);
    if (g.remoto) { avviso("Collegamento con l'amico perso", 3000); return; }
    tiro = S.creaBot(g.livello).scegliLancio(situazione(g));
  }
  if (P.attivo !== t || P.fase !== 'mira') return;
  tiro = { tensione: limita(tiro.tensione ?? tiro.forza ?? 0.8, 0, 1), angolo: limita(tiro.angolo ?? tiro.direzione ?? 0, -ANGOLO_MAX, ANGOLO_MAX), durezza: tiro.elastico ?? tiro.durezza ?? g.durezza, x: tiro.x ?? tiro.x0 };
  tiro.durezza = durezzaLibera(g, tiro.durezza);
  if (tiro.durezza !== g.durezza) { g.durezza = tiro.durezza; fis.impostaElastico?.(t.id, g.durezza); aggiornaHud(); }
  // animazione: il bot tende l'elastico piano piano
  const passi = 24, inizio = performance.now(), durata = Math.max(800, pausa);
  for (let i = 1; i <= passi; i++) {
    if (P.attivo !== t || P.fase !== 'mira') return;
    const k = i / passi;
    P.tiro = { ...tiro, tensione: tiro.tensione * (1 - (1 - k) ** 2), angolo: tiro.angolo * k };
    posizionaInMira();
    await attendi(Math.max(0, inizio + durata * k - performance.now()));
  }
  P.tiro = tiro;
  lancia();
}

function posizionaInMira() {
  const t = P.attivo, tiro = P.tiro;
  let p;
  try { p = fis.elastico?.(t.id, tiro)?.tappo; } catch {}
  if (!p) { const d = 0.02 + tiro.tensione * 0.25; p = { x: (tiro.x ?? 0) - Math.sin(tiro.angolo) * d, z: -Math.cos(tiro.angolo) * d }; }
  t.mesh.position.set(p.x, 0, p.z);
  amb.elastico?.tendi?.({ x: p.x, z: p.z - t.raggio });
  const pos = mira.geometry.attributes.position;
  const lung = 0.6 + tiro.tensione * 2.6;
  pos.setXYZ(0, p.x, 0.002, p.z);
  pos.setXYZ(1, p.x + Math.sin(tiro.angolo) * lung, 0.002, p.z + Math.cos(tiro.angolo) * lung);
  pos.needsUpdate = true; mira.computeLineDistances();
  mira.visible = tiro.tensione > 0.02;
  $('potenza').firstElementChild.style.height = `${Math.round(tiro.tensione * 100)}%`;
}

function lancia() {
  const t = P.attivo, g = t.g;
  mira.visible = false;
  amb.elastico?.rilascia?.();
  try { amb.pubblico?.silenzio?.(false); } catch {}
  if (P.rete && !g.remoto) { try { P.rete.partita.inviaTiro({ tensione: P.tiro.tensione, angolo: P.tiro.angolo, durezza: g.durezza, x: P.tiro.x }); } catch (e) { console.error(e); } }
  const r = fis.lancia(t.id, { tensione: P.tiro.tensione, angolo: P.tiro.angolo, durezza: g.durezza, x: P.tiro.x });
  suoni.schiocco(r?.intensita ?? P.tiro.tensione);
  if (g.tipo === 'umano' && !g.remoto) V.scatto(r?.intensita ?? P.tiro.tensione);
  moviola.inizia(t.id, { nome: g.nome });
  if (P.tutorial || P.sfida) tutorial.chiudi();
  t.tiro = { ...P.tiro, durezza: g.durezza };
  t.lanciato = true;
  g.usati.add(g.durezza);
  g.rimasti--; P.tiriFatti++; g.ultimoTiro = P.tiriFatti;
  P.cronaca = { prima: fotografia(), puntoPrima: calcolaPunti().vincitore?.id ?? null, urti: [], muro: false, sponde: 0,
    forza: r?.intensita ?? P.tiro.tensione, maxZ: -Infinity, precedenteDa3: !!g.ultimoDa3, serieDa3: g.serieDa3 || 0,
    giocatori: Object.fromEntries(P.giocatori.map((x) => [x.id, { nome: x.nome, stato: x.elemento, set: x.set }])) };
  P.fase = 'volo'; P.fermoDa = 0;
  segui(t.mesh);
  aggiornaHud();
}

// posizione di ogni tappo in pista: distanza e punti della fascia (per riconoscere bocciate e simili)
function fotografia() {
  const m = new Map();
  for (const x of P.tappi) if (inGioco(x) && x !== P.attivo) { const d = distanzaDi(x); m.set(x.id, { g: x.g.id, d, punti: puntiTappo(d) }); }
  return m;
}

function distanzaDi(t) {
  if (t.fuori) return null;
  const s = fis.stato(t.id);
  if (!s || s.fuori) return null;
  if (s.z < 0) return null;
  return millesimi(s.distanza != null ? s.distanza : zMuro - (s.z + t.raggio));
}

function fineLancio() {
  if (!P.rete) { fineLancioDopo(); return; }
  // in rete: confronto le posizioni con l'altro telefono; vale quella di chi ha tirato (al massimo 5 s di attesa)
  P.fase = 'sincro';
  const tappi = P.tappi.filter((x) => x.lanciato).map((x) => { const s = fis.stato(x.id); return { id: x.id, x: s?.x ?? 0, z: s?.z ?? 0, fuori: !!(x.fuori || !s || s.fuori) }; });
  let p;
  try { p = P.rete.partita.fineTiro(tappi); } catch (e) { console.error(e); }
  Promise.race([Promise.resolve(p), attendi(5000).then(() => null)])
    .then((giuste) => { if (giuste) correggiPosizioni(giuste); })
    .catch((e) => console.error(e))
    .finally(() => { if (P.fase === 'sincro') fineLancioDopo(); });
}
function correggiPosizioni(lista) {
  for (const q of lista || []) {
    const t = P.tappi.find((x) => x.id === q.id); if (!t) continue;
    try { fis.rimuovi(t.id); } catch {}
    if (q.fuori) { t.fuori = true; t.mesh.visible = false; try { t.ombra?.rimuovi?.(); } catch {} continue; }
    t.fuori = false; t.mesh.visible = true;
    try { fis.posa(t.id, { raggio: t.raggio, altezza: t.obj.altezza, massa: t.obj.massa, attrito: t.obj.attrito, restituzione: t.obj.restituzione, giocatore: t.g.id, x: q.x, z: q.z }); } catch (e) { console.error(e); }
    t.mesh.position.set(q.x, 0, q.z);
  }
}

function fineLancioDopo() {
  const t = P.attivo, d = distanzaDi(t);
  t.g.bot?.osserva?.({ distanza: d, fuori: d == null });
  // i tappi finiti fuori (anche quelli colpiti da altri) escono dal gioco
  for (const x of P.tappi) {
    if (!x.lanciato || x.fuori || distanzaDi(x) != null) continue;
    x.fuori = true; x.mesh.visible = false;
    try { x.ombra?.rimuovi?.(); } catch {}
    try { fis.rimuovi(x.id); } catch {}
  }
  const r = calcolaPunti();
  let eventiTiro = [];
  if (P.cronaca) {
    const dopo = fotografia(); dopo.set(t.id, { g: t.g.id, d, punti: puntiTappo(d) });
    const s = fis.stato(t.id);
    const g = t.g;
    try {
      eventiTiro = (spett.analizzaTiro({ ...P.cronaca, dopo, attivo: t.id, zMuro, puntoDopo: r.vincitore?.id ?? null,
        giocatore: { id: g.id, nome: g.nome, stato: g.elemento, set: g.set }, posizione: s ? { x: s.x, z: s.z } : null }));
    } catch (e) { console.error(e); }
    P.cronaca = null;
  }
  const punto = r.vincitore ? `In punto: ${r.vincitore.nome}` : r.pari ? 'Pari al millesimo' : '';
  // con un evento grande parla il tabellone: niente riquadro in mezzo allo schermo
  if (!(amb.tabellone?.evento && eventiTiro.some((e) => e.grande))) avviso(`${t.g.nome}: ${d == null ? 'fuori!' : fmt(d)}${punto ? `\n${punto}` : ''}`, 1700);
  ultimoTiro = { nome: t.g.nome, stato: t.g.elemento, distanza: d, testo: fmt(d) };
  t.g.ultimoDa3 = puntiTappo(d) >= 3;
  t.g.serieDa3 = t.g.ultimoDa3 ? (t.g.serieDa3 || 0) + 1 : 0; // quanti +3 di fila (2 = due su due, 3 = tre su tre…)
  if (d != null && !P.tutorial && !P.sfida && !P.allenamento) { try { const ev = recordStorico(t.g, d); if (ev) eventiTiro.push(ev); } catch (e) { console.error(e); } }
  moviola.fine(eventiTiro, { nome: t.g.nome, attivo: t.id, testoDistanza: d == null ? 'FUORI' : fmt(d) });
  P.fase = 'attesa';
  vista('alto');
  regia.accoda(eventiTiro); // gli eventi grandi portano la camera sul tabellone
  trofeiDaEventi(eventiTiro, t.g);
  if (t.g.tipo === 'umano' && !t.g.remoto && puntiTappo(d) >= 3 && P.ostacoli?.length) vinciTrofeo('bottiglia');
  aggiornaHud();
  if (P.tutorial) { setTimeout(() => regia.dopoGrandi(() => tutorialDopoTiro(P.tiriFatti, d)), 1500); return; }
  if (P.allenamento) { registraAllenamento(t, d); setTimeout(() => regia.dopoGrandi(prossimoTurno), 1400); return; }
  setTimeout(() => regia.dopoGrandi(() => dopoTelecronaca(prossimoTurno)), 2000);
}
// Il turno dopo aspetta che i telecronisti abbiano finito la frase (la persona: "vengono troncati dal turno
// successivo"); al massimo 7 s, poi si va avanti comunque.
function dopoTelecronaca(fn, max = 7000) {
  const id = P.id, t0 = performance.now();
  const prova = () => {
    if (P.id !== id) return;
    if (!tele.staCommentando?.() || performance.now() - t0 > max) fn(); else setTimeout(prova, 150);
  };
  prova();
}

function fineMano() {
  if (P.tutorial) { fineTutorial(); return; }
  if (P.sfida) { fineSfida(); return; }
  if (P.allenamento) { avviso('Altri 5 tappi', 1200); nuovaMano(P.giocatori, TAPPI_MANO); return; }
  P.fase = 'fineManche'; P.corrente = null;
  const r = calcolaPunti();
  for (const g of P.partecipanti) { g.puntiMano = r.per[g.id] ?? 0; g.punti += g.puntiMano; }
  const max = Math.max(...P.giocatori.map((g) => g.punti));
  const primi = P.giocatori.filter((g) => g.punti === max);
  P.esito = { vincitore: max >= OBIETTIVO && primi.length === 1 ? primi[0] : null };
  try {
    const tappiInFascia = {};
    // JACKPOT (regola della persona): solo se tutti i tappi del giocatore sono nella fascia da 3
    for (const [v, pt] of r.valori) if (pt === 3) tappiInFascia[v.g.id] = (tappiInFascia[v.g.id] ?? 0) + 1;
    regia.accoda([{ tipo: 'fineMano', titolo: `MANO ${P.manche}`, sottotitolo: P.partecipanti.map((g) => `${g.nome} +${g.puntiMano}`).join(' · '),
      punti: Math.max(...P.partecipanti.map((g) => g.puntiMano)), intensita: 0.6, durata: 2200,
      giocatori: P.partecipanti.map((g) => ({ id: g.id, nome: g.nome, stato: g.elemento, set: g.set, punti: g.punti, puntiMano: g.puntiMano })) }]);
    const evMano = spett.analizzaMano({ per: r.per, tappiInFascia, tappiAtesta: TAPPI_MANO, obiettivo: OBIETTIVO, vincitore: P.esito.vincitore,
      giocatori: P.partecipanti.map((g) => ({ id: g.id, nome: g.nome, stato: g.elemento, set: g.set, punti: g.punti })) });
    regia.accoda(evMano);
    for (const e of evMano) { const g = P.giocatori.find((x) => x.id === e.giocatore?.id); if (g) trofeiDaEventi([e], g); }
  } catch (e) { console.error(e); }
  const segnano = new Set(r.valori.keys());
  let n = 0;
  for (const t of P.tappi) {
    if (!t.lanciato) continue;
    const d = distanzaDi(t);
    if (d != null) t.g.distanze.push(d);
    n++;
    reg.lancio({ partitaId: P.id, idGiocatore: t.g.id, giocatore: t.g.nome, nome: t.g.nome, tipo: t.g.remoto ? 'online' : t.g.tipo, livello: t.g.livello,
      manche: P.manche, extra: P.extra, stato: t.g.elemento, tappo: t.g.variante, durezza: t.tiro?.durezza, elastico: t.tiro?.durezza,
      tensione: t.tiro?.tensione, angolo: t.tiro?.angolo, distanza: d, fuori: d == null, toccatoMuro: d === 0 });
    if (d != null) {
      try { amb.mostraMisura?.(t.mesh.position, { raggio: t.raggio, colore: segnano.has(t) ? '#ffd84a' : '#ffffff' }); } catch {}
      if (amb.mostraMisura) continue; // il tappo porta già la bandiera, la misura la scrive l'ambiente
      const e = document.createElement('div');
      e.className = 'etichetta' + (segnano.has(t) ? ' primo' : '');
      e.textContent = amb.mostraMisura ? t.g.nome : `${t.g.nome} ${fmt(d)}`;
      e._mesh = t.mesh; document.body.append(e);
    }
  }
  vista('alto');
  if (regia.grande && amb.tabellone?.evento) vistaTabellone();
  const mano = P.partecipanti.map((g) => `${g.nome} ${r.per[g.id] ?? 0}`).join(', ');
  $('fmTitolo').textContent = `Mano ${P.manche}: ${mano}`;
  $('fmCorpo').innerHTML = [...P.giocatori].sort((a, b) => b.punti - a.punti).map((g) => `<tr><td>${riga(g)}</td><td class="n">+${g.puntiMano}</td><td class="n">${g.punti} / ${OBIETTIVO}</td></tr>`).join('');
  $('continua').textContent = P.esito.vincitore ? 'Vedi il risultato' : 'Prossima mano';
  $('fmMoviola').hidden = !moviola.migliore;
  aggiornaHud();
  // la tabella della mano arriva dopo le animazioni grandi del tabellone (vittoria, jackpot, cappotto)
  setTimeout(() => regia.dopoGrandi(() => { if (P.fase === 'fineManche') $('fineManche').hidden = false; }), 1200);
}

function riga(g) {
  return `${g.bandiera ? `<img src="${g.bandiera}" alt="" style="width:22px;height:22px;vertical-align:-5px;margin-right:6px">` : ''}${esc(g.nome)}`;
}

$('continua').onclick = () => {
  $('fineManche').hidden = true;
  if (P.esito?.vincitore) { finePartita(P.esito.vincitore); return; }
  // la mano dopo la comincia chi ha fatto meno punti in questa
  P.primo = [...P.giocatori].sort((a, b) => a.puntiMano - b.puntiMano || a.punti - b.punti)[0];
  nuovaMano(P.giocatori, TAPPI_MANO);
};

function finePartita(v) {
  P.fase = 'fine';
  aggiornaTabellone();
  $('hud').hidden = true; $('potenza').hidden = $('aiuto').hidden = $('elastici').hidden = true;
  reg.fine(v, P.giocatori);
  try { aggiornaStorico(v); } catch (e) { console.error(e); }
  try {
    if (v.tipo === 'umano' && !v.remoto && !P.rete) {
      const x = JSON.parse(localStorage.getItem('tappi-premi-conti') || '{}');
      x.vinte = (x.vinte || 0) + 1; x.campi = [...new Set([...(x.campi || []), amb.arena || sceltaArena || ''])].filter(Boolean);
      localStorage.setItem('tappi-premi-conti', JSON.stringify(x));
      if (x.vinte >= 10) vinciTrofeo('vittorie10');
      if ((amb.arene || []).length && (amb.arene || []).every((a) => x.campi.includes(a.id))) vinciTrofeo('campi');
    }
  } catch (e) { console.error(e); }
  // rivincita con un tocco: la prossima la comincia chi ha fatto meno punti
  P.primoRivincita = [...P.giocatori].sort((a, b) => a.punti - b.punti)[0]?.indice ?? 0;
  if (P.serie && !P.torneo && !P.rete) {
    P.serie.vinte[v.indice] = (P.serie.vinte[v.indice] || 0) + 1;
    if (P.serie.vinte[v.indice] >= Math.ceil(P.serie.meglioDi / 2)) { P.serie.finita = true; P.serie.campione = v.indice; if (v.tipo === 'umano') vinciTrofeo('serie'); }
    else { mostraFinePartita(v); return; } // la premiazione solo a serie finita
  }
  // nei tornei la premiazione si fa solo alla fine del torneo (la chiama campionati-ui.js con premiazione())
  if (P.torneo) { mostraFinePartita(v); return; }
  cerimonia(v).then(() => { if (P.fase === 'fine') mostraFinePartita(v); });
}

// Premiazione: podio 3D dell'ambiente + inno nazionale del vincitore. Un tocco la salta.
function cerimonia() {
  const ord = [...P.giocatori].sort((a, b) => b.punti - a.punti || migliore(a) - migliore(b));
  return cerimoniaPodio(ord.slice(0, 3).map((g, i) => ({ posto: i + 1, nome: g.nome, stato: g.elemento, set: g.set, punti: g.punti })));
}
// podio: [{ posto, nome, stato, set, punti? }], il primo è il campione. Risolve a cerimonia finita o saltata.
async function cerimoniaPodio(podio) {
  if (!amb?.premiazione || !podio?.length) return;
  const v = podio.find((x) => x.posto === 1) || podio[0];
  // inno del paese: per regioni, stati USA, città (codici tipo 'US-TX', 'IT-ABR') quello della nazione a cui appartengono
  const set = v.set || 'stati';
  const codice = set === 'stati' ? v.stato : set !== 'nonRiconosciuti' && set !== 'grafiche' && /^[A-Z]{2}-/.test(v.stato || '') ? v.stato.slice(0, 2) : null;
  let info = { titolo: '', durata: 12 };
  try { info = await inni.prepara(codice); } catch {}
  // l'inno parte con la cerimonia (rullo di timpani mentre i tappi salgono sul podio) e finisce poco prima di lei
  const durata = Math.round(Math.min(30, Math.max(14, info.durata + 3)) * 1000);
  const strato = $('cerimonia');
  $('cCampione').textContent = `🏆 ${v.nome || elementoSet(v.set || 'stati', v.stato)?.nome || ''}`;
  $('cInno').textContent = info.titolo ? `🎺 ${info.titolo}` : '';
  strato.hidden = false;
  let inno = null, chiusa = false;
  const p = amb.premiazione({
    podio, durata,
    cue: (nome) => {
      if (chiusa) return;
      if (nome === 'podio') suoni.cue?.('folla', { forza: 1 });
    },
  });
  if (suoni.suonoAttivo()) inni.suona(codice).then((h) => { if (chiusa) h.ferma(0.2); else inno = h; });
  const salta = () => { amb.premiazione.salta?.(); };
  strato.addEventListener('pointerdown', salta);
  try { await p; } finally {
    chiusa = true;
    strato.removeEventListener('pointerdown', salta);
    strato.hidden = true;
    inno?.ferma(0.8);
  }
}

function punteggioSerie() {
  if (!P.serie) return '';
  return P.giocatori.map((g) => `${g.nome} ${P.serie.vinte[g.indice] || 0}`).join(' – ');
}
function mostraFinePartita(v) {
  const sr = P.serie && !P.torneo && !P.rete ? P.serie : null;
  $('fpVincitore').innerHTML = sr ? (sr.finita ? `🏆 ${riga(v)} vince la serie!` : `${riga(v)} vince la partita ${sr.partita}`) : `${riga(v)} vince!`;
  $('fpSerie').hidden = !sr;
  if (sr) $('fpSerie').textContent = `Serie al meglio di ${sr.meglioDi}: ${punteggioSerie()}`;
  const ord = [...P.giocatori].sort((a, b) => b.punti - a.punti || migliore(a) - migliore(b));
  $('fpCorpo').innerHTML = ord.map((g) => `<tr><td>${riga(g)}</td><td class="n">${g.punti}</td><td class="n">${esc(fmt(g.distanze.length ? migliore(g) : null))}</td></tr>`).join('');
  const torneo = !!P.torneo;
  $('rivincita').hidden = $('tornaMenu').hidden = torneo;
  if (P.rete) $('rivincita').textContent = P.rete.azioni?.rivincita ? 'Rivincita' : 'Chiedi la rivincita';
  else $('rivincita').textContent = sr ? (sr.finita ? 'Nuova serie' : `Partita ${sr.partita + 1} ▶`) : 'Rivincita ▶';
  if (P.amici) { $('rivincita').hidden = true; $('tornaTorneo').textContent = 'Torna al tabellone'; } else $('tornaTorneo').textContent = 'Torna al torneo';
  $('tornaTorneo').hidden = !torneo;
  $('finePartita').hidden = false;
}
const migliore = (g) => (g.distanze.length ? Math.min(...g.distanze) : Infinity);

// ---------------------------------------------------------------- campionati (campionati-ui.js)
// giocaPartita(config): partita da 2 per un torneo; risolve con il risultato, o null se la persona esce.
function giocaPartita(config) {
  P.torneo?.risolvi(null);
  P.rete = null;
  return new Promise((risolvi) => {
    P.torneo = { config, risolvi };
    $('menu').hidden = true;
    iniziaPartita(config.giocatori.map((g) => ({
      nome: g.nome || g.nomeStato || '', tipo: g.tipo === 'umano' ? 'umano' : String(g.livelloBot ?? g.livello ?? LIVELLO_STD),
      set: g.set || 'stati', elemento: g.stato, variante: VARIANTI[0].id,
    })));
    if (config.titolo) avviso(config.titolo, 2200);
  });
}
function risultatoTorneo() {
  const v = P.giocatori.reduce((a, b) => (b.punti > a.punti ? b : a));
  return {
    vincitore: v.elemento, extra: P.extra,
    punti: Object.fromEntries(P.giocatori.map((g) => [g.elemento, g.punti])),
    migliori: Object.fromEntries(P.giocatori.map((g) => [g.elemento, g.distanze.length ? Math.min(...g.distanze) : null])),
  };
}
function chiudiTorneo(risultato) {
  const t = P.torneo; P.torneo = null;
  tornaAlMenu();
  t?.risolvi(risultato);
}
$('tornaTorneo').onclick = () => chiudiTorneo(risultatoTorneo());
const modCampionati = import('./campionati-ui.js').catch((e) => { console.warn('campionati-ui.js non caricato', e); return null; });
modCampionati.then((m) => { if (m?.mostraCampionati) $('apriCampionati').hidden = false; });
$('apriCampionati').onclick = async () => {
  const m = await modCampionati;
  // il torneo parte dal set scelto nel menu dalla prima persona (se è un set di squadre)
  const umani = righe.filter((r) => r.tipo === 'umano' && r.set !== 'grafiche');
  const set = umani[0]?.set || 'stati';
  m?.mostraCampionati({
    set,
    persone: umani.filter((r) => r.set === set).map((r, i) => ({ nome: r.nome.trim() || elementoSet(r.set, r.elemento)?.nome || NOMI_DEFAULT[i], stato: r.elemento })),
    giocaPartita,
    // punti carriera per i traguardi nei tornei (qualificazioni, gironi, tabellone, turni)
    traguardo: (e) => { try { premiaTraguardo(e); } catch (err) { console.error(err); } },
    // cerimonia sul podio con l'inno del campione, da chiamare solo a fine torneo
    premiazione: async (podio) => {
      const menu = !$('menu').hidden;
      $('menu').hidden = true;
      try { premiaTorneo(podio); } catch (e) { console.error(e); }
      try { await cerimoniaPodio(podio); } finally {
        try { amb.premiazione?.togli?.(); } catch {}
        vista('lancio');
        if (menu && P.fase === 'menu') $('menu').hidden = false;
      }
    },
  });
};

function tornaAlMenu() {
  if (P.fase === 'moviola') chiudiMoviola(true);
  P.tutorial = null; P.sfida = null; tutorial.chiudi();
  chiudiAllenamento(); togliOstacoli();
  try { amb.pubblico?.silenzio?.(false); amb.presentazione?.salta?.(); } catch {}
  P.fase = 'menu';
  regia.svuota();
  tele.zitto();
  suoni.silenzio();
  try { cl?.partitaInCorso && cl.annullaPartita?.(); } catch {}
  pulisciPista();
  for (const s of ['hud', 'potenza', 'aiuto', 'fineManche', 'finePartita', 'avviso']) $(s).hidden = true;
  $('menu').hidden = false; mostraSetup(false); etichetteMenu(); etichetteNovita(); disegnaScelteCampo();
  vista('lancio');
}
$('gioca').onclick = () => passa('rotola', () => iniziaPartita());
$('rivincita').onclick = () => {
  if (!P.rete) { passa('rotola', () => iniziaPartita(undefined, { rivincita: true })); return; }
  if (P.rete.azioni?.rivincita) P.rete.azioni.rivincita();
  else { try { P.rete.partita.chiediRivincita(); } catch (e) { console.error(e); } $('rivincita').textContent = 'Rivincita chiesta…'; }
};
$('tornaMenu').onclick = () => passa('elastico', () => { if (P.rete) { const a = P.rete.azioni; fermaPartitaRete(); a?.menu?.(); } else tornaAlMenu(); });
$('esci').onclick = () => { if (P.fase === 'fine') tornaAlMenu(); else $('confermaEsci').hidden = false; };
$('esciSi').onclick = () => passa('elastico', esciDavvero);
function esciDavvero() {
  $('confermaEsci').hidden = true; try { cl?.annullaPartita?.(); } catch {}
  if (P.torneo) chiudiTorneo(null);
  else if (P.rete) { const r = P.rete; fermaPartitaRete(); try { r.partita.esci(); } catch {} r.ui?.chiudi?.(true); tornaAlMenu(); }
  else tornaAlMenu();
};

// ---------------------------------------------------------------- partita in due (rete.js + rete-ui.js, docs/rete.md)
// Online con codice stanza o "vicini" con QR. Il giocatore dell'altro telefono è un bot remoto che aspetta i suoi tiri.
let reteUI = null;
const modRete = import('./rete-ui.js').catch((e) => { console.warn('rete-ui.js non caricato', e); return null; });
function fermaPartitaRete() {
  P.rete = null;
  P.fase = 'menu';
  regia.svuota(); tele.zitto(); suoni.silenzio();
  pulisciPista();
  for (const s of ['hud', 'potenza', 'aiuto', 'fineManche', 'finePartita', 'avviso', 'confermaEsci']) $(s).hidden = true;
  vista('lancio');
}
async function apriInDue(extra = {}) {
  const m = await modRete; if (!m?.apriGiocaInDue) return;
  $('menu').hidden = true;
  reteUI = m.apriGiocaInDue({
    set: SET, bandieraURL, ...extra,
    sceltaTavola: () => ({ legno: LEGNI.some((l) => l.id === sceltaLegno) ? sceltaLegno : LEGNI[Math.floor(Math.random() * LEGNI.length)]?.id, arena: arenaValida(sceltaArena) ? sceltaArena : arenaACaso() }),
    avvia(config, partita, azioni) {
      if (P.fase !== 'menu') fermaPartitaRete();
      P.torneo?.risolvi(null); P.torneo = null;
      P.rete = { config, partita, azioni, ui: reteUI };
      if (!partita._agganciata) {
        partita._agganciata = true;
        partita.on?.('perso', () => avviso("Aspetto l'amico…", 4000));
        partita.on?.('ritrovato', () => avviso("L'amico è di nuovo collegato", 1800));
        partita.on?.('uscito', () => { if (P.rete?.partita === partita) fermaPartitaRete(); });
        partita.on?.('reazione', (r) => avviso(r?.emoji || '👏', 1500));
        partita.on?.('rivincitaChiesta', () => { avviso("L'amico vuole la rivincita!", 2500); if (P.fase === 'fine') $('rivincita').textContent = 'Rivincita (te la chiede)'; });
        partita.on?.('correzione', (c) => { if (P.rete?.partita === partita && P.fase !== 'volo' && P.fase !== 'mira') correggiPosizioni(c?.tappi); });
      }
      $('menu').hidden = true; $('finePartita').hidden = true; $('fineManche').hidden = true;
      iniziaPartita(config.giocatori.map((g) => ({ nome: g.nome || '', tipo: g.tipo === 'remoto' ? 'remoto' : 'umano', set: g.set, elemento: g.elemento, variante: g.variante || VARIANTI[0].id })));
    },
    chiudi() { reteUI = null; if (P.rete) fermaPartitaRete(); tornaAlMenu(); },
  });
}
modRete.then((m) => {
  if (!m?.apriGiocaInDue) return;
  $('inDue').hidden = false;
  try { const codice = m.codiceDalLink?.(); if (codice) apriInDue({ codice }); } catch (e) { console.error(e); }
});
$('inDue').onclick = () => apriInDue();
$('classificaFine').onclick = () => reg.mostra();

// ---------------------------------------------------------------- moviola (gioco-moviola.js)
// 🎬 nell'HUD rivede l'ultimo tiro al rallentatore; a fine mano si rivede il più spettacolare. "Condividi video"
// registra la stessa moviola dal canvas e la passa alla condivisione del telefono (o la scarica).
const moviola = creaMoviola();
const tutorial = TU.creaTutorial($('gioco') || document.body);
let mvStato = null;
function meshPerId(id) { return P.tappi.find((t) => t.id === id)?.mesh; }
async function apriMoviola(clip) {
  if (!clip || P.fase === 'moviola') return;
  const nelClip = new Set(clip.fotogrammi[0].s.map((r) => r[0]));
  mvStato = { fase: P.fase, clip, nascosti: [], fineManche: !$('fineManche').hidden };
  P.fase = 'moviola';
  mira.visible = false;
  for (const t of P.tappi) if (!nelClip.has(t.id) && t.mesh.visible) { t.mesh.visible = false; mvStato.nascosti.push(t); }
  for (const s of ['fineManche', 'potenza', 'aiuto', 'elastici']) $(s).hidden = true;
  $('turno').style.visibility = 'hidden'; $('hud').hidden = true;
  $('moviolaUI').hidden = false; $('mvStato').textContent = clip.info?.nome ? `Tiro di ${clip.info.nome}` : ''; $('mvInq').textContent = ''; aggiornaPulsanteCam();
  tele.zitto();
  await riproduciMoviola();
}
// camere della moviola (amb.telecamera.moviola): 'auto' = regia che stacca da sola
const CAMERE_MV = [['auto', '🎥 Regia'], ['dietro', '🎥 Dietro'], ['laterale', '🎥 Di lato'], ['muro', '🎥 Dal muro'], ['alto', '🎥 Drone'], ['tv', '🎥 TV']];
const NOMI_CAM = { dietro: 'CAMERA DIETRO', laterale: 'CAMERA LATERALE', muro: 'CAMERA MURO', alto: 'DRONE', tv: 'CAMERA TV' };
let camMv = 0;
const multicamera = () => typeof tc?.moviola === 'function';
function camMoviola(tipo, m, suStacco) {
  if (!m) return;
  if (multicamera()) { try { vista('lancio'); tc.moviola(tipo, m, { taglio: true, suStacco }); return; } catch (e) { console.error(e); } }
  vista('lancio'); segui(m);
}
// regia mia sul tempo del clip: dietro → di lato → dal muro → drone a tappo fermo (ogni inquadratura almeno 0,7 s veri)
function creaRegia(m, suStacco) {
  let attuale = null, da = 0;
  const metti = (tipo) => { attuale = tipo; da = performance.now(); camMoviola(tipo, m, suStacco); };
  return (t, durata) => {
    if (!m) return;
    const z = m.position.z;
    let voluta = t > durata - 0.35 ? 'alto' : z > zMuro - 0.75 ? 'muro' : z > 0.75 ? 'laterale' : 'dietro';
    if (attuale === 'alto') voluta = 'alto';
    if (!attuale) return metti(voluta);
    if (voluta !== attuale && performance.now() - da > 700) metti(voluta);
  };
}
function aggiornaPulsanteCam() { $('mvCam').textContent = CAMERE_MV[camMv][1]; $('mvCam').hidden = !multicamera(); }
async function riproduciMoviola() {
  const m = meshPerId(mvStato?.clip.attivo);
  const etichetta = (tipo) => { if (mvStato && !mvStato.reel) $('mvInq').textContent = NOMI_CAM[tipo] || ''; };
  const tipo = CAMERE_MV[camMv][0];
  const regia = tipo === 'auto' && multicamera() ? creaRegia(m, etichetta) : null;
  if (!regia) camMoviola(tipo, m, etichetta);
  await moviola.riproduci(mvStato.clip, { mesh: meshPerId, attesaIniziale: 0.3, aOgniPasso: (t, d) => { if (CAMERE_MV[camMv][0] === 'auto') regia?.(t, d); } });
  if (P.fase === 'moviola' && !mvStato?.reel) vista('alto');
}
$('mvCam').onclick = () => {
  if (!mvStato || mvStato.reel) return;
  camMv = (camMv + 1) % CAMERE_MV.length; aggiornaPulsanteCam();
  if (moviola.inRiproduzione && CAMERE_MV[camMv][0] !== 'auto') camMoviola(CAMERE_MV[camMv][0], meshPerId(mvStato.clip.attivo));
  else riproduciMoviola();
};

// Video del tiro (richiesta della persona): niente impaginazione, solo il tiro da angoli diversi
// (in diretta dalla camera TV, poi la moviola con la regia) e alla fine la misura del tappo più vicino al muro.
let disegnoReel = null;
function piuVicino(clip) {
  const ult = clip.fotogrammi[clip.fotogrammi.length - 1]?.s || [];
  let best = null;
  for (const r of ult) {
    if (!r[8]) continue;
    const t = P.tappi.find((x) => x.id === r[0]); if (!t) continue;
    const d = millesimi(zMuro - (r[3] + t.raggio));
    if (r[3] < 0 || d < 0 && d < -0.001) continue;
    if (!best || d < best.d) best = { d: Math.max(0, d), nome: t.g.nome };
  }
  return best;
}
async function faiVideo() {
  if (!mvStato || mvStato.reel || $('mvVideo').disabled) return;
  const clip = mvStato.clip, m = meshPerId(clip.attivo);
  const sorg = renderer.domElement;
  const W = Math.min(1080, sorg.width) & ~1, H = Math.round(W * sorg.height / sorg.width) & ~1;
  let audio = null; try { audio = suoni.contestoAudio?.(); } catch {}
  const rec = creaReel({ sorgente: sorg, larghezza: W, altezza: H, audio, semplice: true });
  const st = { misura: '', kMisura: 0 };
  mvStato.reel = true;
  for (const b of ['mvVideo', 'mvRivedi', 'mvCam']) $(b).disabled = true;
  $('mvStato').textContent = '🔴 Registro il video…'; $('mvInq').textContent = '';
  moviola.ferma();
  try {
    const v = await rec.registra(async () => {
      disegnoReel = () => rec.disegna(st);
      // 1) il tiro a velocità vera dalla camera TV
      camMoviola('tv', m);
      await moviola.riproduci(clip, { mesh: meshPerId, velocita: 1, attesaIniziale: 0.5, attesaFinale: 0.3 });
      if (!mvStato) return;
      // 2) la moviola con la regia: dietro, di lato, dal muro, drone
      const regiaV = creaRegia(m);
      await moviola.riproduci(clip, { mesh: meshPerId, velocita: 0.35, attesaIniziale: 0.2, attesaFinale: 0.3, aOgniPasso: regiaV });
      if (!mvStato) return;
      // 3) tappi fermi, dall'alto: la misura del più vicino
      const pv = piuVicino(clip);
      if (pv) st.misura = `${pv.nome} · ${fmt(pv.d)}`;
      const t0 = performance.now();
      await new Promise((ok) => { const f = () => { st.kMisura = (performance.now() - t0) / 300; if (performance.now() - t0 > 2200 || !mvStato) ok(); else requestAnimationFrame(f); }; f(); });
    });
    if (!v) { $('mvStato').textContent = 'Su questo telefono non si può registrare il video'; return; }
    const SV = await import('./gioco-salvataggi.js');
    const r = await SV.salvaFile(v.blob, `tappi-video-${Date.now()}.${v.estensione}`);
    $('mvStato').textContent = r === 'scaricato' ? 'Video salvato nei download' : r === 'annullato' ? '' : r === 'no' ? 'Non sono riuscito a salvare il video' : 'Video pronto';
  } catch (e) { console.error(e); $('mvStato').textContent = 'Non sono riuscito a fare il video'; }
  finally {
    disegnoReel = null;
    if (mvStato) mvStato.reel = false;
    for (const b of ['mvVideo', 'mvRivedi', 'mvCam']) $(b).disabled = false;
    if (P.fase === 'moviola') vista('alto');
  }
}
function chiudiMoviola(subito = false) {
  if (!mvStato) return;
  const st = mvStato; mvStato = null;
  moviola.ferma(); disegnoReel = null;
  $('moviolaUI').hidden = true; $('turno').style.visibility = ''; if (P.fase === 'moviola' && st.fase !== 'menu') $('hud').hidden = false;
  for (const t of st.nascosti) t.mesh.visible = true;
  // i tappi tornano dove li ha lasciati la fisica
  for (const t of P.tappi) {
    if (t === P.attivo && st.fase === 'mira') continue;
    const x = fis.stato(t.id); if (!x) continue;
    t.mesh.visible = !t.fuori && t.lanciato !== false || t === P.attivo;
    t.mesh.position.set(x.x, x.y ?? 0, x.z); t.mesh.rotation.set(x.rotX ?? 0, x.rotY ?? 0, x.rotZ ?? 0);
  }
  P.fase = st.fase;
  if (subito) return;
  if (st.fase === 'mira') { posizionaInMira(); vista('lancio'); }
  else vista('alto');
  if (st.fineManche) $('fineManche').hidden = false;
  aggiornaHud();
}
$('moviola').onclick = () => apriMoviola(moviola.ultima);
$('fmMoviola').onclick = () => apriMoviola(moviola.migliore);
$('mvChiudi').onclick = () => chiudiMoviola();
$('mvRivedi').onclick = () => { if (mvStato && !moviola.inRiproduzione) riproduciMoviola(); };
$('mvVideo').onclick = () => faiVideo();


// ---------------------------------------------------------------- tutorial al primo avvio (gioco-tutorial.js)
// Tre lanci guidati da soli in pista: il gesto e la barra della forza, gli elastici, il muro di gomma.
// Fra un tiro e l'altro una scheda spiega le fasce dei punti e i tappi che restano in pista.
const ioPrimo = () => righe.find((r) => r.tipo === 'umano') || { set: 'stati', elemento: 'IT', variante: VARIANTI[0].id };
function partitaSpeciale(lista, tiri, opz = {}) {
  P.torneo = null; P.rete = null;
  P.giocatori = creaGiocatori(lista);
  preparaTavola();
  regia.svuota();
  P.fase = 'inizio'; ultimoTiro = null; P.manche = 0; P.extra = false; P.corrente = null; P.esito = null;
  for (const g of P.giocatori) g.puntiMano = 0;
  P.primo = P.giocatori[0]; P.id = opz.id || 'speciale';
  for (const s of ['menu', 'finePartita', 'fineManche']) $(s).hidden = true;
  $('hud').hidden = false;
  nuovaMano(P.giocatori, tiri);
}
function avviaTutorial() {
  const io = ioPrimo();
  P.tutorial = { passo: 0 }; P.sfida = null;
  partitaSpeciale([{ nome: '', tipo: 'umano', set: io.set, elemento: io.elemento, variante: io.variante }], 3, { id: 'tutorial' });
}
const salta = { id: 'salta', testo: 'Salta il tutorial', sec: true };
async function sceltaTutorial(p) {
  const r = await p;
  if (r === 'salta') { TU.segnaFatto(); tornaAlMenu(); }
  return r;
}
function tutorialPrimaDelTiro(n) {
  const schede = [
    { passo: 'Tutorial · 1 di 3', titolo: 'Tendi e lancia', gesto: true,
      testo: '<p>Appoggia il dito, <b>trascina verso il basso</b> per tendere l\'elastico e <b>di lato</b> per mirare. La barra a destra si riempie con la forza.</p><p><b>Lascia</b> per lanciare: prova a fermarti vicino al muro in fondo.</p>' },
    { passo: 'Tutorial · 2 di 3', titolo: 'Gli elastici', evidenzia: ['#elastici'],
      testo: '<p>Ci sono <b>5 elastici</b>: 1 è morbido, 5 durissimo. Più è duro, più spinge, ma è meno preciso.</p><p>Ogni tiro si fa con un elastico diverso. Sceglilo qui sotto, poi lancia.</p>' },
    { passo: 'Tutorial · 3 di 3', titolo: 'Il muro di gomma',
      testo: '<p>In fondo c\'è un <b>muro di gomma</b>: se tiri troppo forte il tappo rimbalza indietro e perdi punti.</p><p>Prova un tiro forte e guarda cosa succede!</p>' },
  ];
  const sc = schede[n]; if (!sc) return;
  sceltaTutorial(tutorial.mostra({ ...sc, pulsanti: [salta] }));
}
async function tutorialDopoTiro(n, d) {
  if (!P.tutorial) return;
  const punti = puntiTappo(d);
  const schede = [
    { titolo: 'Le fasce dei punti', testo: `<p>Il tuo tappo è ${d == null ? '<b>fuori</b>' : `a <b>${fmt(d)}</b> dal muro`}: ${punti ? `vale <b>${punti} ${punti === 1 ? 'punto' : 'punti'}</b>` : 'non vale punti'}.</p>
      <p>Le fasce dipinte sul legno valgono a fine mano: entro <b>50 cm</b> 1 punto, entro <b>20 cm</b> 2, entro <b>5 cm</b> 3.</p>` },
    { titolo: 'I tappi restano in pista', testo: '<p>I tappi non si tolgono fino a fine mano, come a bocce: puoi <b>colpire</b> quelli degli avversari per spostarli o bocciarli, oppure <b>coprire</b> i tuoi.</p>' },
  ];
  const sc = schede[n - 1];
  if (sc) { const r = await sceltaTutorial(tutorial.mostra({ ...sc, posizione: 'centro', pulsanti: [{ id: 'ok', testo: 'Avanti' }, salta] })); if (r !== 'ok') return; }
  if (P.tutorial) prossimoTurno();
}
async function fineTutorial() {
  P.fase = 'fineManche'; P.corrente = null; aggiornaHud();
  TU.segnaFatto();
  const r = await tutorial.mostra({ posizione: 'centro', titolo: 'Pronto per la partita!',
    testo: '<p>In partita <b>lancia sempre chi è dietro</b>, e la mano finisce quando tutti hanno tirato i loro 5 tappi. Vince chi arriva per primo a <b>11 punti</b>.</p><p>Dopo un tiro puoi rivederlo al rallentatore con 🎬, e salvare il video.</p>',
    pulsanti: [{ id: 'gioca', testo: 'Gioca una partita' }, { id: 'menu', testo: 'Menu', sec: true }] });
  tornaAlMenu();
  if (r === 'gioca') iniziaPartita();
}
$('rifaiTutorial').onclick = () => { $('regole').hidden = true; avviaTutorial(); };
$('tutorialImp').onclick = () => { $('impostazioni').hidden = true; avviaTutorial(); };

// ---------------------------------------------------------------- sfida del giorno (gioco-sfida.js)
// Una posizione al giorno uguale per tutti: tappi avversari già in pista, 1 o 2 tiri e un obiettivo.
function posaTappo(g, d, x) {
  const obj = creaTappoPer(g);
  const id = `posato-${g.id}-${P.tappi.length}`;
  const t = { id, g, obj, mesh: obj.mesh, raggio: obj.raggio, lanciato: true, fuori: false, posato: true };
  scene.add(t.mesh);
  try { t.ombra = amb.ombraSotto?.(t.mesh, { raggio: t.raggio }); } catch {}
  const z = zMuro - d - obj.raggio;
  fis.posa(id, { raggio: obj.raggio, altezza: obj.altezza, massa: obj.massa, attrito: obj.attrito, restituzione: obj.restituzione, giocatore: g.id, x, z });
  t.mesh.position.set(x, 0, z);
  P.tappi.push(t);
}
async function avviaSfida() {
  const io = ioPrimo();
  const sf = SF.sfidaDi(SF.oggi(), io.set === 'stati' ? io.elemento : '');
  P.tutorial = null; P.sfida = sf;
  partitaSpeciale([
    { nome: '', tipo: 'umano', set: io.set, elemento: io.elemento, variante: io.variante },
    { nome: '', tipo: '1', set: 'stati', elemento: sf.avversario, variante: VARIANTI[0].id },
  ], sf.tiri, { id: 'sfida' });
  const [me, lui] = P.giocatori;
  lui.rimasti = 0; me.rimasti = sf.tiri; P.tiriTotali = sf.tiri; P.primo = me;
  for (const p of sf.avversari) posaTappo(lui, p.d, p.x);
  for (const p of sf.miei || []) posaTappo(me, p.d, p.x);
  aggiornaHud();
  const st = SF.stato();
  tutorial.mostra({ passo: `Sfida del giorno n. ${sf.numero}${st.serie ? ` · 🔥 ${st.serie} ${st.serie === 1 ? 'giorno' : 'giorni'}` : ''}`, titolo: esc(sf.titolo),
    testo: `<p>${esc(sf.testo)}</p><p class="piccolo">${sf.tiri === 1 ? 'Hai un tiro.' : `Hai ${sf.tiri} tiri.`} Puoi riprovare quante volte vuoi.</p>`, pulsanti: [{ id: 'ok', testo: 'Via!' }] });
}
async function fineSfida() {
  const sf = P.sfida; if (!sf) return;
  P.fase = 'fineManche'; P.corrente = null; aggiornaHud();
  const [me] = P.giocatori;
  const r = calcolaPunti();
  const lanciati = P.tappi.filter((t) => t.g === me && t.lanciato && !t.posato).map((t) => distanzaDi(t));
  const esito = { lanciati, inPunto: r.vincitore === me ? 'io' : r.vincitore ? 'loro' : null, mieiPunti: r.per[me.id] ?? 0 };
  let riuscita = false; try { riuscita = !!sf.riuscita(esito); } catch (e) { console.error(e); }
  const reg2 = SF.registra(sf.giorno, riuscita);
  let sblocchi = [];
  if (reg2.prima) sblocchi = carriera.premia('sfida', undefined, `Sfida n. ${sf.numero}`);
  if (riuscita) { regia.accoda([{ tipo: 'vittoria', titolo: 'SFIDA VINTA', sottotitolo: `${reg2.serie} ${reg2.serie === 1 ? 'GIORNO' : 'GIORNI'} DI FILA`, grande: true, intensita: 1, durata: 2600 }]); suoni.spettacolo?.('vittoria', 1); }
  await attendi(riuscita ? 1800 : 900);
  await new Promise((ok) => regia.dopoGrandi(ok));
  const testo = riuscita
    ? `<p>${reg2.prima ? 'Sfida di oggi risolta! <b>+1 ⭐</b>' : 'Risolta di nuovo, bravo!'} Serie: <b>🔥 ${reg2.serie} ${reg2.serie === 1 ? 'giorno' : 'giorni'}</b> (record ${reg2.migliore}).</p>${sblocchi.length ? `<p>Hai sbloccato: <b>${sblocchi.map((x) => esc(x.nome)).join(', ')}</b>!</p>` : ''}<p class="piccolo">Domani c'è una sfida nuova.</p>`
    : `<p>Non ce l'hai fatta${lanciati.some((d) => d != null) ? `: il tuo tappo migliore è a <b>${fmt(Math.min(...lanciati.filter((d) => d != null)))}</b>` : ''}. Riprova!</p>`;
  const b = await tutorial.mostra({ posizione: 'centro', passo: `Sfida del giorno n. ${sf.numero}`, titolo: riuscita ? 'Ce l\'hai fatta!' : 'Quasi…', testo,
    pulsanti: [{ id: 'riprova', testo: 'Riprova' }, ...(moviola.ultima ? [{ id: 'moviola', testo: '🎬', sec: true }] : []), { id: 'menu', testo: 'Menu', sec: true }] });
  if (b === 'moviola') { await apriMoviola(moviola.ultima); await new Promise((ok) => { const f = () => { if (P.fase !== 'moviola') ok(); else setTimeout(f, 200); }; f(); }); P.sfida = sf; return fineSfidaMenu(sf); }
  if (b === 'riprova') { avviaSfida(); return; }
  tornaAlMenu();
}
async function fineSfidaMenu(sf) {
  const b = await tutorial.mostra({ posizione: 'centro', passo: `Sfida del giorno n. ${sf.numero}`, titolo: esc(sf.titolo), testo: '', pulsanti: [{ id: 'riprova', testo: 'Riprova' }, { id: 'menu', testo: 'Menu', sec: true }] });
  if (b === 'riprova') avviaSfida(); else tornaAlMenu();
}
$('apriSfida').onclick = () => passa('rotola', () => avviaSfida());

// ---------------------------------------------------------------- storico delle squadre (per la telecronaca)
// Per ogni squadra (set:elemento): partite, vittorie, serie in corso (+ vittorie, − sconfitte), record di distanza,
// sfide dirette con ogni avversaria. Lo usa il telecronista a inizio partita e quando cade un record.
const CHIAVE_STORICO = 'tappi-storico';
const leggiStorico = () => { try { return JSON.parse(localStorage.getItem(CHIAVE_STORICO)) || {}; } catch { return {}; } };
const scriviStorico = (x) => { try { localStorage.setItem(CHIAVE_STORICO, JSON.stringify(x)); } catch {} };
const chiaveSq = (g) => `${g.set}:${g.elemento}`;
function aggiornaStorico(v) {
  if (P.tutorial || P.sfida || P.allenamento) return;
  const x = leggiStorico();
  for (const g of P.giocatori) {
    const k = chiaveSq(g), s = x[k] = x[k] || { partite: 0, vinte: 0, serie: 0, record: null, rivali: {} };
    const vinta = g === v;
    s.partite++; if (vinta) s.vinte++;
    s.serie = vinta ? Math.max(0, s.serie) + 1 : Math.min(0, s.serie) - 1;
    for (const o of P.giocatori) if (o !== g) { const r = s.rivali[chiaveSq(o)] = s.rivali[chiaveSq(o)] || [0, 0]; r[vinta ? 0 : 1]++; }
  }
  scriviStorico(x);
}
function recordStorico(g, d) {
  const x = leggiStorico(), k = chiaveSq(g), s = x[k] = x[k] || { partite: 0, vinte: 0, serie: 0, record: null, rivali: {} };
  const prima = s.record;
  if (prima != null && d >= prima) return null;
  s.record = d; scriviStorico(x);
  if (prima == null || s.partite < 3) return null; // niente festa per i primi tiri della storia
  return { tipo: 'record', titolo: 'NUOVO RECORD!', sottotitolo: `${g.nome}: ${fmt(d)} (prima ${fmt(prima)})`, giocatore: { id: g.id, nome: g.nome, stato: g.elemento, set: g.set }, distanza: d, intensita: 0.8, durata: 2000 };
}
// a inizio partita una sola frase, la più interessante
// Frasi d'apertura nelle partite di torneo (richiesta della persona): posizione in classifica, punti,
// vittorie di fila, partita decisiva. La voce usa le clip registrate generiche dello stesso senso
// (storicoSerie, storicoFavorita, storicoCrisi); il testo esatto va a schermo.
function commentiTorneo(config) {
  const ctx = config?.contesto; const out = [];
  if (!ctx || !Array.isArray(ctx.giocatori)) return out;
  const nomi = config.giocatori.map((g, i) => P.giocatori[i]?.nome || g.nome || g.nomeStato || g.stato);
  const info = (i) => ({ nome: nomi[i], stato: config.giocatori[i]?.stato, set: config.giocatori[i]?.set });
  const pt = (n) => `${n} ${n === 1 ? 'punto' : 'punti'}`;
  const ord = (n) => `${n}ª`;
  const gs = ctx.giocatori.slice(0, 2);
  if (ctx.decisiva) out.push({ peso: 9, tipo: 'storicoFavorita', testo: `Partita decisiva: ${ctx.decisiva}.`, giocatore: info(0) });
  if (ctx.tipo !== 'eliminazione' && gs.length === 2 && gs.every((x) => x?.posizione)) {
    const [a, b] = gs;
    if ((a.giocate || 0) + (b.giocate || 0) > 0) {
      const testo = `${nomi[0]} ${ord(a.posizione)} nel girone con ${pt(a.punti ?? 0)}, ${nomi[1]} ${ord(b.posizione)} con ${pt(b.punti ?? 0)}.`;
      const capo = a.posizione === 1 ? 0 : b.posizione === 1 ? 1 : -1;
      out.push({ peso: capo >= 0 ? 7 : 6, tipo: capo >= 0 ? 'storicoFavorita' : 'storicoRivale', testo: capo >= 0 && Math.abs(a.posizione - b.posizione) >= 2 ? `${testo} La capolista è ${nomi[capo]}!` : a.posizione + b.posizione === 3 ? `Scontro al vertice! ${testo}` : testo, giocatore: info(Math.max(0, capo)) });
    }
  }
  gs.forEach((x, i) => {
    if (!x) return;
    if ((x.serie ?? 0) >= 2) out.push({ peso: 5 + x.serie, tipo: 'storicoSerie', testo: (x.perse === 0 && x.vinte === x.serie ? `${nomi[i]} ha vinto tutte le ${x.serie} partite del torneo!` : `${nomi[i]} arriva da ${x.serie} vittorie di fila in questo torneo!`), giocatore: info(i) });
    if (x.giaQualificata && ctx.tipo !== 'eliminazione') out.push({ peso: 5.5, tipo: 'storicoFavorita', testo: `${nomi[i]} è già sicura di passare il turno: gioca libera di testa!`, giocatore: info(i) });
    if ((x.serie ?? 0) <= -2) out.push({ peso: 4 - x.serie, tipo: 'storicoCrisi', testo: `${nomi[i]} deve reagire: ${-x.serie} sconfitte di fila nel torneo.`, giocatore: info(i) });
  });
  if (ctx.tipo === 'eliminazione' && ctx.turno && gs.length === 2) {
    const r = (x) => (x?.vinte != null ? `${x.vinte} ${x.vinte === 1 ? 'vittoria' : 'vittorie'}${x.perse ? ` e ${x.perse} ${x.perse === 1 ? 'sconfitta' : 'sconfitte'}` : ''}` : '');
    if (r(gs[0]) && r(gs[1])) out.push({ peso: 6.5, tipo: 'storicoRivale', testo: `${ctx.turno}! ${nomi[0]} con ${r(gs[0])}, ${nomi[1]} con ${r(gs[1])} nel torneo.`, giocatore: info(0) });
  }
  return out;
}
function commentoStorico() {
  if (P.tutorial || P.sfida || P.allenamento || P.fase === 'menu') return;
  const x = leggiStorico();
  const candidati = [];
  const gg = P.giocatori;
  for (const g of gg) {
    const s = x[chiaveSq(g)];
    const info = { nome: g.nome, stato: g.elemento, set: g.set };
    if (!s || !s.partite) { candidati.push({ peso: 1, tipo: 'storicoDebutto', testo: `Prima volta in pista per ${g.nome}!`, giocatore: info }); continue; }
    if (s.serie >= 3) candidati.push({ peso: 3 + s.serie, tipo: 'storicoSerie', testo: `${g.nome} arriva da ${s.serie} vittorie di fila!`, giocatore: info });
    if (s.serie <= -3) candidati.push({ peso: 2 - s.serie, tipo: 'storicoCrisi', testo: `${g.nome} cerca il riscatto: ${-s.serie} sconfitte di fila.`, giocatore: info });
    if (s.partite >= 5 && s.vinte / s.partite >= 0.7) candidati.push({ peso: 3, tipo: 'storicoFavorita', testo: `${g.nome} favorita: ha vinto ${s.vinte} partite su ${s.partite}.`, giocatore: info });
    if (s.record != null && s.partite >= 3) candidati.push({ peso: 1.5, tipo: 'storicoRecord', testo: `Record di ${g.nome}: ${fmt(s.record)} dal muro.`, giocatore: info });
  }
  // nei tornei: classifica, punti, vittorie di fila dei due contendenti (config.contesto da campionati.js)
  for (const c of commentiTorneo(P.torneo?.config)) candidati.push(c);
  if (gg.length === 2) {
    const [a, b] = gg, r = x[chiaveSq(a)]?.rivali?.[chiaveSq(b)];
    if (r && r[0] + r[1] >= 3) candidati.push({ peso: 4, tipo: 'storicoRivale', testo: `Sfida classica! ${a.nome}–${b.nome}: ${r[0]} a ${r[1]} nei precedenti.`, giocatore: { nome: a.nome, stato: a.elemento, set: a.set } });
  }
  if (!candidati.length) return;
  candidati.sort((p, q) => q.peso - p.peso);
  const c = candidati[0];
  avviso(`🎙️ ${c.testo}`, 3000);
  parla({ tipo: c.tipo, giocatore: c.giocatore, sottotitolo: c.testo });
}

// ---------------------------------------------------------------- allenamento libero (richiesta della persona)
// Tiri senza avversario contro un bersaglio (una linea sulla tavola a una certa distanza dal muro), elastici liberi,
// statistiche per elastico salvate in 'tappi-allenamento'. Ogni 5 tappi la pista si svuota.
const CHIAVE_ALL = 'tappi-allenamento';
const BERSAGLI = [0.025, 0.12, 0.35, 0.75, 1.5];
const testoBersaglio = (b) => (b == null ? '' : b < 0.05 ? 'fascia da 3' : b < 1 ? `${Math.round(b * 100)} cm` : `${String(b).replace('.', ',')} m`);
const leggiAll = () => { try { return JSON.parse(localStorage.getItem(CHIAVE_ALL)) || {}; } catch { return {}; } };
let allenaBersaglio = null, allenaUI = null;
function disegnaBersaglio(b) {
  if (!allenaBersaglio) {
    const gr = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x18e0ff, transparent: true, opacity: 0.85, depthWrite: false });
    const linea = new THREE.Mesh(new THREE.PlaneGeometry(larghezza * 0.96, 0.006), mat); linea.rotation.x = -Math.PI / 2;
    const anello = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.036, 40), mat); anello.rotation.x = -Math.PI / 2;
    gr.add(linea, anello); gr.renderOrder = 3; scene.add(gr); allenaBersaglio = gr;
  }
  allenaBersaglio.visible = true;
  allenaBersaglio.position.set(0, 0.0015, zMuro - b);
}
function avviaAllenamento() {
  const io = ioPrimo();
  P.tutorial = null; P.sfida = null; P.serie = null; P.torneo = null; P.rete = null;
  const d = leggiAll();
  P.allenamento = { bersaglio: BERSAGLI.includes(d.bersaglio) ? d.bersaglio : 0.35, tiri: 0 };
  partitaSpeciale([{ nome: '', tipo: 'umano', set: io.set, elemento: io.elemento, variante: io.variante }], TAPPI_MANO, { id: 'allenamento' });
  disegnaBersaglio(P.allenamento.bersaglio);
  if (!allenaUI) {
    allenaUI = document.createElement('div'); allenaUI.id = 'allenaUI';
    allenaUI.innerHTML = `<button class="sec" id="alBersaglio"></button><button class="sec" id="alStat">📊 Statistiche</button>`;
    document.getElementById('gioco').append(allenaUI);
    allenaUI.querySelector('#alBersaglio').onclick = () => {
      const a = P.allenamento; if (!a) return;
      a.bersaglio = BERSAGLI[(BERSAGLI.indexOf(a.bersaglio) + 1) % BERSAGLI.length];
      const x = leggiAll(); x.bersaglio = a.bersaglio; try { localStorage.setItem(CHIAVE_ALL, JSON.stringify(x)); } catch {}
      disegnaBersaglio(a.bersaglio); aggiornaAllenaUI(); aggiornaHud();
    };
    allenaUI.querySelector('#alStat').onclick = () => apriStatAllenamento();
  }
  allenaUI.hidden = false; aggiornaAllenaUI();
  avviso(`Allenamento libero: prova a fermarti sulla linea azzurra.\nElastici liberi, tiri infiniti.`, 2600);
}
function aggiornaAllenaUI() { if (allenaUI && P.allenamento) allenaUI.querySelector('#alBersaglio').textContent = `🎯 ${testoBersaglio(P.allenamento.bersaglio)}`; }
function chiudiAllenamento() {
  P.allenamento = null;
  if (allenaBersaglio) allenaBersaglio.visible = false;
  if (allenaUI) allenaUI.hidden = true;
}
function registraAllenamento(t, d) {
  const a = P.allenamento; if (!a) return;
  a.tiri++;
  const el = t.tiro?.durezza ?? t.g.durezza;
  const x = leggiAll(); x.el = x.el || {};
  const s = x.el[el] = x.el[el] || { n: 0, fuori: 0, somma: 0, scarti: 0, migliore: null, in3: 0, in2: 0, in1: 0 };
  s.n++;
  const b = a.bersaglio;
  let testo;
  if (d == null) { s.fuori++; testo = 'Fuori!'; }
  else {
    const sc = b < 0.05 ? Math.max(0, d - 0.05) : Math.abs(d - b); // la fascia da 3 vale tutta
    s.somma += d; s.scarti += sc; s.migliore = s.migliore == null ? sc : Math.min(s.migliore, sc);
    const pt = puntiTappo(d); if (pt === 3) s.in3++; else if (pt === 2) s.in2++; else if (pt === 1) s.in1++;
    testo = sc < 0.01 ? `🎯 Centrato! ${fmt(d)}` : `${fmt(d)} dal muro · ${d - b > 0 ? 'corto' : 'lungo'} di ${fmt(sc)}`;
    if (sc < 0.01) { try { suoni.spettacolo?.('perfetto', 0.6); } catch {} V.festa?.('perfetto'); }
  }
  x.totale = (x.totale || 0) + 1;
  try { localStorage.setItem(CHIAVE_ALL, JSON.stringify(x)); } catch {}
  if (x.totale >= 100) vinciTrofeo('allenamento');
  setTimeout(() => avviso(testo, 1600), 250);
  aggiornaHud();
}
function apriStatAllenamento() {
  const x = leggiAll(), el = x.el || {};
  const pc = (a, n) => (n ? `${Math.round((a / n) * 100)}%` : '–');
  const righeT = DUREZZE.map((d) => {
    const s = el[d.id]; const dentro = s ? s.n - s.fuori : 0;
    return `<tr><td><b>${d.id}</b> ${esc(d.nome)}</td><td class="n">${s?.n || 0}</td><td class="n">${s ? pc(s.in3, s.n) : '–'}</td><td class="n">${dentro ? esc(fmt(s.somma / dentro)) : '–'}</td><td class="n">${dentro ? esc(fmt(s.scarti / dentro)) : '–'}</td><td class="n">${s?.migliore != null ? esc(fmt(s.migliore)) : '–'}</td></tr>`;
  }).join('');
  const w = document.createElement('div'); w.className = 'strato'; w.style.zIndex = 30;
  w.innerHTML = `<div class="scheda"><h2 style="font-size:26px">Statistiche di allenamento</h2>
    <p class="piccolo">Per ogni elastico: tiri, quanti in fascia da 3, distanza media dal muro, scarto medio dal bersaglio e scarto migliore.</p>
    <div style="overflow:auto"><table style="font-size:14px"><thead><tr><th>Elastico</th><th class="n">Tiri</th><th class="n">Fascia 3</th><th class="n">Media</th><th class="n">Scarto</th><th class="n">Migliore</th></tr></thead><tbody>${righeT}</tbody></table></div>
    <div class="riga-btn"><button id="alChiudi">Chiudi</button><button class="sec" id="alAzzera">Azzera</button></div></div>`;
  document.getElementById('gioco').append(w);
  w.querySelector('#alChiudi').onclick = () => w.remove();
  w.querySelector('#alAzzera').onclick = () => { const y = leggiAll(); delete y.el; try { localStorage.setItem(CHIAVE_ALL, JSON.stringify(y)); } catch {} w.remove(); apriStatAllenamento(); };
}
$('apriAllenamento').onclick = () => passa('rotola', () => avviaAllenamento());

// ---------------------------------------------------------------- torneo veloce fra amici (stesso telefono)
// Da 3 a 8 persone, eliminazione diretta con tabellone automatico (bye ai primi estratti), partite da 2 come i tornei.
// Stato in 'tappi-amici' così si riprende se si chiude l'app. Podio: vincitore, finalista e il miglior semifinalista.
const CHIAVE_AMICI = 'tappi-amici';
const statiOrdinati = () => (SET.find((x) => x.id === 'stati')?.elementi || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
const nomeTurno = (n) => ({ 2: 'Finale', 4: 'Semifinali', 8: 'Quarti di finale' })[n] || `Turno da ${n}`;
let amiciUI = null;
function salvaAmici() { try { if (P.amiciStato) localStorage.setItem(CHIAVE_AMICI, JSON.stringify(P.amiciStato)); else localStorage.removeItem(CHIAVE_AMICI); } catch {} }
function apriAmici() {
  if (!amiciUI) { amiciUI = document.createElement('div'); amiciUI.className = 'strato'; amiciUI.id = 'amici'; amiciUI.style.zIndex = 12; document.getElementById('gioco').append(amiciUI); }
  if (!P.amiciStato) { try { P.amiciStato = JSON.parse(localStorage.getItem(CHIAVE_AMICI)) || null; } catch {} }
  amiciUI.hidden = false;
  if (P.amiciStato) disegnaTabelloneAmici(); else disegnaSetupAmici(4);
}
function disegnaSetupAmici(n) {
  const stati = statiOrdinati();
  const pref = ['IT', 'FR', 'ES', 'DE', 'BR', 'AR', 'GB', 'PT', 'NL', 'JP'].filter((c) => stati.some((s) => s.id === c));
  const vecchi = [...amiciUI.querySelectorAll('.am-riga')].map((r) => ({ nome: r.querySelector('input').value, stato: r.querySelector('select').value }));
  const opzioni = stati.map((s) => `<option value="${esc(s.id)}">${esc(s.nome)}</option>`).join('');
  const righeA = Array.from({ length: n }, (_, i) => `<div class="am-riga" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <input type="text" maxlength="16" placeholder="Giocatore ${i + 1}" value="${esc(vecchi[i]?.nome || '')}" aria-label="Nome del giocatore ${i + 1}">
      <select aria-label="Nazione del giocatore ${i + 1}">${opzioni}</select></div>`).join('');
  amiciUI.innerHTML = `<div class="scheda"><div class="testa"><button class="ico-btn indietro" id="amIndietro" aria-label="Indietro">‹</button><h2>Torneo fra amici</h2></div>
    <p class="piccolo">Da 3 a 8 persone sullo stesso telefono, a eliminazione diretta. Ognuno sceglie un nome e una nazione diversa; il telefono passa di mano a ogni tiro.</p>
    <div id="amRighe">${righeA}</div>
    <div class="riga-btn"><button class="sec" id="amPiu" ${n >= 8 ? 'disabled' : ''}>+ Giocatore</button><button class="sec" id="amMeno" ${n <= 3 ? 'disabled' : ''}>− Giocatore</button></div>
    <p id="amErrore" class="piccolo" style="color:#c8221d;font-weight:800" role="status"></p>
    <button class="grande" id="amCrea">Crea il tabellone</button></div>`;
  amiciUI.querySelectorAll('.am-riga select').forEach((sel, i) => { sel.value = vecchi[i]?.stato || pref[i] || stati[(i * 17) % stati.length]?.id; });
  amiciUI.querySelector('#amIndietro').onclick = () => { amiciUI.hidden = true; };
  amiciUI.querySelector('#amPiu').onclick = () => disegnaSetupAmici(Math.min(8, n + 1));
  amiciUI.querySelector('#amMeno').onclick = () => disegnaSetupAmici(Math.max(3, n - 1));
  amiciUI.querySelector('#amCrea').onclick = () => {
    const gioc = [...amiciUI.querySelectorAll('.am-riga')].map((r, i) => {
      const stato = r.querySelector('select').value;
      return { nome: r.querySelector('input').value.trim() || elementoSet('stati', stato)?.nome || `Giocatore ${i + 1}`, stato };
    });
    if (new Set(gioc.map((g) => g.stato)).size < gioc.length) { amiciUI.querySelector('#amErrore').textContent = 'Ognuno deve avere una nazione diversa.'; return; }
    P.amiciStato = creaTabelloneAmici(gioc); salvaAmici(); disegnaTabelloneAmici();
  };
}
function creaTabelloneAmici(gioc) {
  const g = gioc.slice().sort(() => Math.random() - 0.5);
  let size = 2; while (size < g.length) size *= 2;
  const byes = size - g.length;
  // i primi "byes" passano direttamente al secondo turno
  const primo = [];
  let k = 0;
  for (let i = 0; i < size / 2; i++) {
    if (i < byes) primo.push({ a: k, b: null, v: k++ });
    else { primo.push({ a: k, b: k + 1, v: null }); k += 2; }
  }
  // bye sparsi nel tabellone: alterna in alto e in basso
  const ordinati = []; for (let i = 0; i < primo.length; i++) ordinati.push(primo[i % 2 ? primo.length - 1 - (i >> 1) : i >> 1]);
  const turni = [ordinati];
  for (let n = ordinati.length / 2; n >= 1; n /= 2) turni.push(Array.from({ length: n }, () => ({ a: null, b: null, v: null })));
  const st = { giocatori: g, turni, migliori: {}, campione: null, creato: Date.now() };
  avanzaAmici(st);
  return st;
}
function avanzaAmici(st) {
  for (let r = 0; r < st.turni.length - 1; r++) st.turni[r].forEach((m, i) => {
    if (m.v == null) return;
    const dopo = st.turni[r + 1][i >> 1];
    if (i % 2) dopo.b = m.v; else dopo.a = m.v;
  });
  const fin = st.turni[st.turni.length - 1][0];
  if (fin.v != null) st.campione = fin.v;
}
function prossimaAmici(st) {
  for (let r = 0; r < st.turni.length; r++) for (let i = 0; i < st.turni[r].length; i++) {
    const m = st.turni[r][i];
    if (m.v == null && m.a != null && m.b != null) return { r, i, m };
  }
  return null;
}
function disegnaTabelloneAmici() {
  const st = P.amiciStato; if (!st) return;
  const G = st.giocatori;
  const nome = (i) => (i == null ? '…' : `<img src="${bandieraURL('stati', G[i].stato)}" alt="" style="width:20px;height:20px;vertical-align:-5px;margin-right:4px">${esc(G[i].nome)}`);
  const pross = prossimaAmici(st);
  const colonne = st.turni.map((turno, r) => `<div style="min-width:150px"><p class="piccolo" style="font-weight:800;margin:0 0 6px">${nomeTurno(turno.length * 2)}</p>
    ${turno.map((m, i) => {
      const bye = r === 0 && m.b == null;
      const corr = pross && pross.r === r && pross.i === i;
      return `<div style="background:${corr ? '#fff3c4' : '#fffaf0'};border:2px solid ${corr ? '#c8221d' : '#d8c9a3'};border-radius:12px;padding:6px 8px;margin-bottom:8px;font-size:14px;line-height:1.5">
        <div style="font-weight:${m.v != null && m.v === m.a ? 900 : 600}">${nome(m.a)}${m.v != null && m.v === m.a ? ' ✓' : ''}</div>
        <div style="font-weight:${m.v != null && m.v === m.b ? 900 : 600}">${bye ? '<i>passa il turno</i>' : `${nome(m.b)}${m.v != null && m.v === m.b ? ' ✓' : ''}`}</div></div>`;
    }).join('')}</div>`).join('');
  const testa = st.campione != null ? `<h2 class="vincitore">🏆 ${nome(st.campione)} vince il torneo!</h2>`
    : pross ? `<p style="font-size:18px;margin:4px 0 10px"><b>${nomeTurno(st.turni[pross.r].length * 2)}</b>: ${nome(pross.m.a)} contro ${nome(pross.m.b)}</p>` : '';
  amiciUI.innerHTML = `<div class="scheda"><div class="testa"><button class="ico-btn indietro" id="amIndietro" aria-label="Indietro">‹</button><h2>Torneo fra amici</h2></div>
    ${testa}
    <div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:6px">${colonne}</div>
    <div class="riga-btn">${st.campione != null ? '<button id="amNuovo">Nuovo torneo</button>' : '<button id="amGioca">Gioca la partita ▶</button>'}<button class="sec" id="amMenu">Menu</button>${st.campione == null ? '<button class="sec" id="amAnnulla">Annulla torneo</button>' : ''}</div></div>`;
  amiciUI.querySelector('#amIndietro').onclick = amiciUI.querySelector('#amMenu').onclick = () => { amiciUI.hidden = true; };
  const nuovo = amiciUI.querySelector('#amNuovo'); if (nuovo) nuovo.onclick = () => { P.amiciStato = null; salvaAmici(); disegnaSetupAmici(G.length); };
  const ann = amiciUI.querySelector('#amAnnulla'); if (ann) ann.onclick = () => { if (confirm('Annullare il torneo fra amici?')) { P.amiciStato = null; salvaAmici(); disegnaSetupAmici(G.length); } };
  const gio = amiciUI.querySelector('#amGioca'); if (gio) gio.onclick = () => giocaAmici();
}
async function giocaAmici() {
  const st = P.amiciStato, pross = st && prossimaAmici(st); if (!pross) return;
  const A = st.giocatori[pross.m.a], Bg = st.giocatori[pross.m.b];
  amiciUI.hidden = true;
  P.amici = true;
  const titolo = `${nomeTurno(st.turni[pross.r].length * 2)} · ${A.nome} contro ${Bg.nome}`;
  let ris = null;
  await new Promise((ok) => passa('rotola', () => { ok(); }));
  try {
    ris = await giocaPartita({ titolo, giocatori: [{ nome: A.nome, tipo: 'umano', set: 'stati', stato: A.stato }, { nome: Bg.nome, tipo: 'umano', set: 'stati', stato: Bg.stato }] });
  } finally { P.amici = false; }
  if (!ris) { apriAmici(); return; } // uscito: il torneo resta lì
  pross.m.v = ris.vincitore === A.stato ? pross.m.a : pross.m.b;
  for (const [k, d] of Object.entries(ris.migliori || {})) if (d != null) st.migliori[k] = Math.min(st.migliori[k] ?? Infinity, d);
  avanzaAmici(st); salvaAmici();
  if (st.campione != null) {
    vinciTrofeo('amici');
    const fin = st.turni[st.turni.length - 1][0];
    const sec = fin.a === st.campione ? fin.b : fin.a;
    const semi = st.turni.length >= 2 ? st.turni[st.turni.length - 2].map((m) => (m.v === m.a ? m.b : m.a)).filter((x) => x != null) : [];
    semi.sort((x, y) => (st.migliori[st.giocatori[x].stato] ?? Infinity) - (st.migliori[st.giocatori[y].stato] ?? Infinity));
    const podio = [st.campione, sec, semi[0]].filter((x) => x != null).map((x, i) => ({ posto: i + 1, nome: st.giocatori[x].nome, stato: st.giocatori[x].stato, set: 'stati' }));
    $('menu').hidden = true;
    try { await cerimoniaPodio(podio); } finally { try { amb.premiazione?.togli?.(); } catch {} vista('lancio'); $('menu').hidden = false; }
  }
  apriAmici();
}
$('apriAmici').onclick = () => apriAmici();

// ---------------------------------------------------------------- carriera, impostazioni, salvataggi
function etichetteNovita() {
  const st = SF.stato();
  $('sfidaSerie').textContent = st.risoltaOggi ? `✓ fatta · 🔥 ${st.serie}` : st.serie ? `🔥 ${st.serie} di fila` : 'nuova!';
  $('carrieraStelle').textContent = `${carriera.stelle()} ⭐`;
}
etichetteNovita();
try { ST.vestiMenu($('menu')); } catch (e) { console.error(e); }
try { if (tele.chiParla) ST.creaCabina($('gioco') || document.body, () => (P.fase === 'menu' ? 0 : tele.chiParla())); } catch (e) { console.error(e); }
$('apriCarriera').onclick = () => carriera.apriPannello();
// premio dei tornei: chiamato dalla cerimonia di fine torneo con il podio
function premiaTorneo(podio) {
  const mio = (podio || []).find((p) => p.giocatore != null && p.posto <= 3);
  if (!mio) return [];
  const nuovi = carriera.premia(`torneo${mio.posto}`, undefined, mio.nome);
  if (nuovi.length) setTimeout(() => avviso(`Sbloccato: ${nuovi.map((x) => x.nome).join(', ')}!`, 3500), 400);
  else avviso(`+${{ 1: 3, 2: 2, 3: 1 }[mio.posto]} ⭐ in carriera`, 2500);
  disegnaScelteCampo(); etichetteNovita();
  return nuovi;
}
// premi (gioco-carriera.js TROFEI): solo per chi gioca sul telefono, fuori da tutorial e sfida
const TROFEI_EVENTO = new Set(['perfetto', 'jackpot', 'cappotto', 'carambola', 'bocciata', 'dueSuDue']);
function trofeiDaEventi(lista, g) {
  if (!g || g.tipo !== 'umano' || g.remoto || P.tutorial) return;
  for (const e of lista || []) if (TROFEI_EVENTO.has(e.tipo)) vinciTrofeo(e.tipo);
}
function vinciTrofeo(id) {
  if (!carriera?.premiaTrofeo) return;
  const r = carriera.premiaTrofeo(id); if (!r) return;
  setTimeout(() => avviso(`🏆 Premio: ${r.trofeo.icona} ${r.trofeo.nome} +${r.trofeo.stelle} ⭐${r.nuovi.length ? `\nSbloccato: ${r.nuovi.map((x) => x.nome).join(', ')}!` : ''}`, 3200), 2600);
  etichetteNovita();
}
function premiaTraguardo(e) {
  if (!e?.tipo) return [];
  const quante = CR.STELLE_TRAGUARDO[e.tipo] ?? 0;
  if (!quante) return [];
  const nuovi = carriera.premia(`traguardo:${e.tipo}`, quante, e.descrizione || e.titolo || e.tipo, e.id || `${e.torneo}:${e.tipo}:${e.fase ?? ''}`);
  if (nuovi == null) return []; // già premiato
  const nome = e.titolo || CR.NOMI_TRAGUARDO[e.tipo] || e.tipo;
  if (nuovi.length) avviso(`${nome}: +${quante} ⭐\nSbloccato: ${nuovi.map((x) => x.nome).join(', ')}!`, 3500);
  else avviso(`${nome}: +${quante} ⭐ in carriera`, 2500);
  disegnaScelteCampo(); etichetteNovita();
  return nuovi;
}
$('apriImpostazioni').onclick = () => {
  $('grafica').value = amb.qualita || sceltaGrafica;
  $('graficaInfo').textContent = amb.qualitaEffettiva && (amb.qualita || sceltaGrafica) === 'auto' ? `Ora in uso: ${{ bassa: 'leggera', media: 'normale', alta: 'alta' }[amb.qualitaEffettiva] || amb.qualitaEffettiva}` : '';
  $('campoGrafica').hidden = typeof amb.impostaQualita !== 'function';
  $('campoVibra').hidden = !V.disponibile();
  $('vibra').value = V.vibrazioneAttiva() ? 'si' : 'no';
  $('impostazioni').hidden = false;
};
$('grafica').onchange = async (e) => {
  sceltaGrafica = e.target.value; try { localStorage.setItem(CHIAVE_GRAFICA, sceltaGrafica); } catch {}
  $('graficaInfo').textContent = 'Preparo la grafica…';
  try { const q = await amb.impostaQualita?.(sceltaGrafica); $('graficaInfo').textContent = sceltaGrafica === 'auto' && q ? `Ora in uso: ${{ bassa: 'leggera', media: 'normale', alta: 'alta' }[q] || q}` : ''; }
  catch (err) { console.error(err); $('graficaInfo').textContent = ''; }
};
$('vibra').onchange = (e) => V.attivaVibrazione(e.target.value === 'si');
$('apriSalvataggi').onclick = async () => { const SV = await import('./gioco-salvataggi.js'); SV.apriPannello({ avviso }); };

// ---------------------------------------------------------------- HUD
// Tabellone luminoso in fondo (ambiente.js): amb.tabellone.aggiorna(dati), vedi docs/gioco.md.
let ultimoTiro = null;
function aggiornaTabellone() {
  const tb = amb.tabellone;
  if (!tb?.aggiorna || P.fase === 'menu') return;
  const g = P.corrente;
  const punti = P.fase === 'fine' || P.fase === 'fineManche' ? Object.fromEntries(P.giocatori.map((x) => [x.id, x.punti])) : puntiAttuali();
  try {
    tb.aggiorna({
      titolo: P.allenamento ? `ALLENAMENTO · BERSAGLIO ${testoBersaglio(P.allenamento.bersaglio).toUpperCase()}` : P.serie ? `PARTITA ${P.serie.partita} · AL MEGLIO DI ${P.serie.meglioDi}` : P.torneo?.config?.titolo ?? null,
      manche: Math.min(P.tiriFatti + 1, P.tiriTotali), totaleManche: P.tiriTotali, extra: P.extra, mano: P.manche, obiettivo: OBIETTIVO,
      giocatori: P.giocatori.map((x) => ({ nome: x.nome, stato: x.elemento, set: x.set, punti: punti[x.id], rimasti: x.rimasti, totale: TAPPI_MANO, attivo: x === g && P.fase !== 'fineManche' })),
      turno: g && P.fase !== 'fineManche' && P.fase !== 'fine' ? g.nome : null,
      ultimo: ultimoTiro,
      vincitore: P.fase === 'fine' ? P.giocatori.reduce((a, b) => (b.punti > a.punti ? b : a)).nome : null,
    });
  } catch (e) { console.error(e); }
}
function aggiornaHud() {
  aggiornaTabellone();
  const g = P.corrente;
  const r = calcolaPunti();
  if (P.allenamento) $('mancheInfo').textContent = `Allenamento · ${P.allenamento.tiri} ${P.allenamento.tiri === 1 ? 'tiro' : 'tiri'} · bersaglio ${testoBersaglio(P.allenamento.bersaglio)}`;
  else if (P.tutorial || P.sfida) $('mancheInfo').textContent = `${P.tutorial ? 'Tutorial' : 'Sfida del giorno'} · tiro ${Math.min(P.tiriFatti + 1, P.tiriTotali)} di ${P.tiriTotali}`;
  else $('mancheInfo').textContent = `Mano ${Math.max(1, P.manche)} · a ${OBIETTIVO} · ` + (r.vincitore ? `In punto: ${r.vincitore.nome}` : r.pari ? 'Pari al millesimo' : `Tiro ${Math.min(P.tiriFatti + 1, P.tiriTotali)} di ${P.tiriTotali}`);
  $('punteggi').hidden = !!amb.tabellone?.aggiorna; // il tabellone in fondo mostra già punti e tappi
  $('punteggi').innerHTML = P.giocatori.map((x) => `<span class="pillola${x === g && P.fase !== 'fineManche' ? ' attivo' : ''}">${x.bandiera ? `<img src="${x.bandiera}" alt="">` : ''}${esc(x.nome)} <b>${x.punti}</b> <small>${x.rimasti ?? 0} ${x.rimasti === 1 ? 'tappo' : 'tappi'}</small></span>`).join('');
  const mio = g && g.tipo === 'umano' && P.fase === 'mira';
  $('turno').innerHTML = g && P.fase !== 'fineManche' ? `Tocca a ${esc(g.nome)}${g.tipo === 'bot' ? `<small>${esc(g.descrizione || 'bot')}</small>` : ''}` : '';
  $('aiuto').hidden = !mio;
  $('aiuto').textContent = 'Trascina verso il basso per tendere, di lato per mirare, poi lascia';
  $('potenza').hidden = !(g && P.fase === 'mira');
  $('elastici').hidden = !(g && P.fase === 'mira');
  $('moviola').hidden = !(moviola.ultima && g && g.tipo === 'umano' && P.fase === 'mira');
  $('elastici').innerHTML = DUREZZE.map((d) => `<button class="${g && d.id === g.durezza ? '' : 'sec'}" data-d="${d.id}" ${mio && !vietati(g).has(d.id) ? '' : 'disabled'} aria-label="Elastico ${esc(d.nome)}">${d.id}<small>${esc(d.nome)}</small></button>`).join('');
}
$('elastici').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-d]'); const g = P.corrente;
  if (!b || b.disabled || !g || g.tipo !== 'umano' || P.fase !== 'mira') return;
  g.durezza = +b.dataset.d; P.tiro.durezza = g.durezza;
  fis.impostaElastico?.(P.attivo.id, g.durezza);
  aggiornaHud();
});

let timerAvviso;
function avviso(testo, ms = 1500) {
  const a = $('avviso'); a.textContent = testo; a.hidden = false;
  clearTimeout(timerAvviso); timerAvviso = setTimeout(() => { a.hidden = true; }, ms);
}

// ---------------------------------------------------------------- web app
// Schermo intero (solo da un tocco) e service worker per l'uso senza rete quando il gioco è installato.
$('schermoIntero').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('portrait').catch(() => {}); }
  } catch { avviso('Lo schermo intero non è disponibile qui', 1800); }
};
document.addEventListener('fullscreenchange', () => { $('schermoIntero').setAttribute('aria-label', document.fullscreenElement ? 'Esci da schermo intero' : 'Schermo intero'); });
if (!document.fullscreenEnabled || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) $('schermoIntero').hidden = true;
try { navigator.serviceWorker?.register('./sw.js').catch(() => {}); } catch {}

// ---------------------------------------------------------------- suono
addEventListener('pointerdown', suoni.sblocca, true);
addEventListener('keydown', suoni.sblocca, true);
addEventListener('pointerdown', () => tele.sblocca(), { capture: true, once: true });
const etichettaSuono = () => { $('suono').textContent = suoni.suonoAttivo() ? '🔊' : '🔇'; $('suono').setAttribute('aria-label', suoni.suonoAttivo() ? 'Suono acceso' : 'Suono spento'); $('suono').setAttribute('aria-pressed', suoni.suonoAttivo()); };
$('suono').onclick = () => { suoni.sblocca(); suoni.attiva(!suoni.suonoAttivo()); etichettaSuono(); };
const etichettaVoce = () => { $('voce').textContent = tele.telecronacaAttiva() ? '🎙️' : '🤐'; $('voce').setAttribute('aria-label', tele.telecronacaAttiva() ? 'Telecronaca accesa' : 'Telecronaca spenta'); $('voce').setAttribute('aria-pressed', tele.telecronacaAttiva()); };
if (tele.disponibile()) { $('voce').hidden = false; etichettaVoce(); } else $('voce').hidden = true;
$('voce').onclick = () => { tele.attivaTelecronaca(!tele.telecronacaAttiva()); tele.sblocca(); etichettaVoce(); };
// gli stessi interruttori nella schermata principale
const etichetteMenu = () => {
  $('menuSuono').textContent = suoni.suonoAttivo() ? '🔊' : '🔇'; $('menuSuono').setAttribute('aria-pressed', suoni.suonoAttivo());
  $('menuVoce').hidden = !tele.disponibile();
  $('menuVoce').textContent = tele.telecronacaAttiva() ? '🎙️' : '🤐'; $('menuVoce').setAttribute('aria-pressed', tele.telecronacaAttiva());
};
$('menuSuono').onclick = () => { $('suono').click(); etichetteMenu(); };
$('menuVoce').onclick = () => { $('voce').click(); etichetteMenu(); };
etichetteMenu();
$('logoTappo').src = 'logo-256.png';
etichettaSuono();

// ---------------------------------------------------------------- comandi (tocco e mouse)
const tocco = { id: null, x0: 0, y0: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => {
  const g = P.corrente;
  if (P.fase !== 'mira' || !g || g.tipo !== 'umano' || tocco.id !== null) return;
  tocco.id = e.pointerId; tocco.x0 = e.clientX; tocco.y0 = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerId !== tocco.id || P.fase !== 'mira') return;
  const dy = e.clientY - tocco.y0, dx = e.clientX - tocco.x0;
  P.tiro.tensione = limita(dy / (innerHeight * 0.4), 0, 1);
  P.tiro.angolo = limita((dx / (innerWidth * 0.45)) * ANGOLO_MAX, -ANGOLO_MAX, ANGOLO_MAX);
  V.tensione(P.tiro.tensione);
  posizionaInMira();
});
const fineTocco = (e) => {
  if (e.pointerId !== tocco.id) return;
  tocco.id = null;
  if (P.fase !== 'mira') return;
  if (e.type === 'pointerup' && P.tiro.tensione >= 0.04) lancia();
  else { P.tiro.tensione = 0; P.tiro.angolo = 0; V.azzera(); posizionaInMira(); amb.elastico?.rilascia?.(); }
};
renderer.domElement.addEventListener('pointerup', fineTocco);
renderer.domElement.addEventListener('pointercancel', fineTocco);

// ---------------------------------------------------------------- ciclo
const orologio = new THREE.Clock();
const v = new THREE.Vector3();
// Risparmio di batteria SENZA calo di qualità (la persona non vuole grafica peggiore mentre gioca): si ridisegna
// a 60 fotogrammi al secondo quando qualcosa si muove (tiro in volo, moviola, dito sullo schermo, intro, podio, pubblico
// o camera in movimento: amb.fpsConsigliati), meno solo quando la scena è davvero ferma, a 4 dietro il menu che copre
// tutto, e mai con l'app in secondo piano. Risoluzione ed effetti restano sempre quelli scelti in "Grafica".
try { if ('risparmio' in amb) amb.risparmio = false; } catch {}
let ultimoInput = performance.now();
addEventListener('pointerdown', () => { ultimoInput = performance.now(); }, true);
addEventListener('pointermove', () => { ultimoInput = performance.now(); }, { capture: true, passive: true });
function fpsVoluti() {
  if (!$('menu').hidden && P.fase === 'menu') return performance.now() - ultimoInput < 1500 ? 30 : 4; // il menu copre la scena
  if (P.fase === 'volo' || P.fase === 'moviola' || tocco.id !== null || disegnoReel || P.fase === 'menu') return 60; // menu nascosto = intro, podio, campionati
  return Math.min(60, Math.max(30, Number(amb.fpsConsigliati) || 0));
}
let ultimoFotogramma = 0, ciclandoInPausa = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { suoni.sospendi?.(true); try { tele.zitto(); } catch {} }
  else { suoni.sospendi?.(false); orologio.getDelta(); ultimoInput = performance.now(); if (ciclandoInPausa) { ciclandoInPausa = false; requestAnimationFrame(ciclo); } }
});
function ciclo(ora = performance.now()) {
  if (document.hidden) { ciclandoInPausa = true; return; } // riparte da visibilitychange
  const fps = fpsVoluti();
  // anche sugli schermi a 90/120 Hz non si va oltre 60
  if (ora - ultimoFotogramma < 1000 / fps - 4) { requestAnimationFrame(ciclo); return; }
  ultimoFotogramma = ora;
  const dt = Math.min(orologio.getDelta(), fps < 10 ? 0.25 : 0.1);
  if (P.fase === 'volo' || P.fase === 'attesa' || P.fase === 'mira') {
    let eventi;
    try { eventi = fis.passo(dt); } catch (e) { console.error(e); }
    suoni.eventi(eventi);
    if (Array.isArray(eventi)) for (const x of eventi) if (x.tipo === 'urtoOstacolo') { try { amb.ostacoli?.colpita?.(x.ostacolo, x.spinta != null ? { spinta: x.spinta, direzione: x.direzione } : x.intensita ?? 0.5, { x: x.x, z: x.z }); } catch {} }
    if (P.cronaca && Array.isArray(eventi)) {
      const id = P.attivo?.id;
      for (const x of eventi) {
        if (x.tipo === 'urtoTappi') P.cronaca.urti.push({ a: x.a, b: x.b, intensita: x.intensita ?? 0.5 });
        else if (x.tipo === 'urtoMuro' && x.id === id) P.cronaca.muro = true;
        else if (x.tipo === 'urtoSponda' && x.id === id && x.lato !== 'fondo') P.cronaca.sponde++;
        else if (x.tipo === 'urtoOstacolo') P.cronaca.bottiglie = (P.cronaca.bottiglie || 0) + 1;
      }
    }
    V.eventi(eventi);
    for (const t of P.tappi) {
      if (t === P.attivo && P.fase === 'mira') continue;
      const s = fis.stato(t.id); if (!s) continue;
      t.mesh.position.set(s.x, s.y ?? 0, s.z);
      t.mesh.rotation.set(s.rotX ?? 0, s.rotY ?? 0, s.rotZ ?? 0);
    }
    posaMobili();
    if (P.fase === 'volo') moviola.registra(dt, P.tappi);
    if (P.fase === 'volo' && P.cronaca && P.attivo?.mesh) P.cronaca.maxZ = Math.max(P.cronaca.maxZ, P.attivo.mesh.position.z);
    if (P.fase === 'volo') {
      if (fis.tuttiFermi()) { P.fermoDa += dt; if (P.fermoDa > 0.35) fineLancio(); } else P.fermoDa = 0;
    }
  }
  if (P.fase === 'moviola') moviola.passo(dt);
  try { amb.aggiorna?.(dt); } catch (e) { console.error(e); }
  aggiornaCamera(dt);
  if (amb.render) { try { amb.render(dt); } catch (e) { console.error(e); renderer.render(scene, camera); } } else renderer.render(scene, camera);
  if (disegnoReel) { try { disegnoReel(); } catch (e) { console.error(e); } } // subito dopo il render: il canvas WebGL è ancora pieno
  for (const e of document.querySelectorAll('.etichetta')) {
    v.copy(e._mesh.position); v.y += 0.02; v.project(camera);
    e.style.left = `${(v.x + 1) / 2 * innerWidth}px`; e.style.top = `${(1 - v.y) / 2 * innerHeight}px`;
    e.style.display = v.z < 1 ? '' : 'none';
  }
  requestAnimationFrame(ciclo);
}
requestAnimationFrame(ciclo);

// ---------------------------------------------------------------- intro dell'app (gioco-intro.js)
// Bandiere vere (tappi.js le carica a richiesta): quando arriva quella di un giocatore del menu, ridisegno le icone.
{
  let attesa = 0;
  const ridisegna = () => {
    attesa = 0;
    if ($('menu').hidden) return;
    if ($('giocatori')?.contains(document.activeElement)) { attesa = setTimeout(ridisegna, 800); return; }
    try { disegnaMenu(); } catch {}
    try { disegnaSfida(); } catch {}
  };
  try {
    mT?.suBandieraPronta?.((codice) => { if (righe.some((r) => r.elemento === codice) && !attesa) attesa = setTimeout(ridisegna, 60); });
    mT?.caricaBandiere?.(righe.map((r) => r.elemento));
  } catch {}
}

// All'avvio: "Tocca per iniziare", poi ~7 s di volo sull'arena con la musica; un tocco salta. Non con il link di una stanza.
if (!new URLSearchParams(location.search).has('stanza') && !new URLSearchParams(location.search).has('nointro')) {
  $('menu').hidden = true;
  avviaIntro({
    radice: $('gioco'), amb, suoni,
    icona: async (c, l) => { try { await mT?.caricaBandiere?.([c]); } catch {} return mT?.iconaTappoURL?.(c, l) || bandieraURL('stati', c); },
    vista: (v) => vista(v),
    sblocca: () => tele.sblocca(),
    breve: false, // la persona vuole sempre l'intro completa con la bottiglia (un tocco la salta)
  }).then(() => {
    try { localStorage.setItem('tappi-intro-vista', 'si'); } catch {}
    vista('lancio');
    if (P.fase !== 'menu') return;
    // al primo avvio parte il tutorial (tre lanci guidati); poi sempre il menu
    const reteAperta = (() => { const r = document.getElementById('rete'); return r && !r.hidden && r.offsetParent !== null; })();
    if (!TU.fatto() && !P.rete && !reteAperta) avviaTutorial(); else { $('menu').hidden = false; mostraSetup(false); }
  });
}

// via la schermata di caricamento statica di index.html: da qui in poi si vede l'intro (o il menu)
{ const av = document.getElementById('avvio'); if (av) { av.classList.add('via'); setTimeout(() => av.remove(), 400); } }
