// tappi.js — Struttura dei tappi corona (modello 3D, varianti, dati fisici).
// Modulo ES per browser, richiede Three.js importato come 'three' (import map).
// Unità SI: metri, kg, secondi. Asse Y verso l'alto.
// Interfaccia pubblica descritta in docs/tappi.md.

import * as THREE from 'three';
import { STATI, NAZIONI_NON_RICONOSCIUTE, REGIONI_ITALIANE, REGIONI_EUROPEE, STATI_USA, CAPOLUOGHI, haBandiera, nomeStato, disegnaBandiera, coloreBandiera, bandieraCanvas, iconaTappo, iconaTappoURL, disegnaIconaTappo, haBandieraVera, proporzioniBandiera, impostaBandiereVere, bandiereVereAttive, bandieraVeraPronta, caricaBandiera, caricaBandiere, suBandieraPronta } from './tappi-bandiere.js';

export { STATI, NAZIONI_NON_RICONOSCIUTE, REGIONI_ITALIANE, REGIONI_EUROPEE, STATI_USA, CAPOLUOGHI, haBandiera, nomeStato, disegnaBandiera, bandieraCanvas, iconaTappo, iconaTappoURL, disegnaIconaTappo, haBandieraVera, proporzioniBandiera, impostaBandiereVere, bandiereVereAttive, bandieraVeraPronta, caricaBandiera, caricaBandiere, suBandieraPronta };

// ---------------------------------------------------------------------------
// Dimensioni reali di un tappo corona standard (26 mm, 21 denti)
// ---------------------------------------------------------------------------
export const DIMENSIONI = Object.freeze({
  raggio: 0.0160,          // raggio esterno ai denti (diametro ~32 mm)
  raggioFaccia: 0.0134,    // raggio della faccia superiore piatta
  altezza: 0.0060,         // altezza totale
  spessore: 0.00024,       // spessore della lamiera
  denti: 21,               // numero di pieghe del bordo
});

// ---------------------------------------------------------------------------
// Materiale: tappo corona vero, uguale per tutti i giocatori.
// Banda stagnata (acciaio rivestito di stagno) da 0,24 mm, verniciata e stampata
// sopra, con guarnizione interna in PVC. Massa tipica 2,2-2,4 g.
// attrito = coefficiente di attrito dinamico con la tavola di legno (Coulomb).
// restituzione = coefficiente di rimbalzo negli urti (metallo su metallo).
// ---------------------------------------------------------------------------
export const MATERIALE = Object.freeze({
  nome: 'banda stagnata con guarnizione in PVC',
  densitaAcciaio: 7850,      // kg/m³
  massa: 0.0023,             // kg
  attrito: 0.35,             // acciaio verniciato su legno verniciato
  restituzione: 0.45,        // tappo contro tappo
  restituzioneLegno: 0.35,   // tappo contro muro o sponde di legno
  smorzamentoLineare: 0.05,
  smorzamentoAngolare: 0.30,
  finitura: { metallo: 0.95, ruvidezza: 0.16 },
  // Indicazioni per il suono (li riproduce gioco.js): lamiera sottile che urta legno.
  suono: Object.freeze({
    strisciata: 'fruscio metallico secco dei 21 denti sul legno, più acuto e forte con la velocità',
    urtoTappi: 'tintinnio metallico breve e acuto (risonanza della lamiera, circa 3-7 kHz)',
    urtoLegno: 'colpo sordo di legno con un breve tintinnio di lamiera sopra',
  }),
});

// Tipi di tappo (per il menu e gli sblocchi della carriera): misura, materiale e fisica sono
// identici per tutti; cambia solo la finitura della lamiera (estetica).
// guscio: colore della gonna (null = colore principale della faccia), metallo/ruvidezza del materiale.
// faccia: { tinta, ruvidezza, vernice } per la stampa (vernice = clearcoat).
export const TIPI_TAPPO = Object.freeze([
  Object.freeze({ id: 'standard', nome: 'Tappo corona standard', colore: '#c9a227',
    guscio: { colore: null, metallo: 0.95, ruvidezza: 0.16 }, faccia: { tinta: 0xffffff, ruvidezza: 0.35, vernice: 0.8 } }),
  Object.freeze({ id: 'oro', nome: 'Finitura oro', colore: '#d4af37',
    guscio: { colore: '#d4af37', metallo: 1, ruvidezza: 0.18 }, faccia: { tinta: 0xffffff, ruvidezza: 0.3, vernice: 0.9 } }),
  Object.freeze({ id: 'argento', nome: 'Argento opaco', colore: '#b8bcc2',
    guscio: { colore: '#b8bcc2', metallo: 1, ruvidezza: 0.45 }, faccia: { tinta: 0xf2f2f2, ruvidezza: 0.55, vernice: 0.2 } }),
  Object.freeze({ id: 'cromato', nome: 'Cromato a specchio', colore: '#e9edf1',
    guscio: { colore: '#e9edf1', metallo: 1, ruvidezza: 0.04 }, faccia: { tinta: 0xffffff, ruvidezza: 0.2, vernice: 1 } }),
  Object.freeze({ id: 'vintage', nome: 'Ruggine vintage', colore: '#8a4b2a',
    guscio: { colore: '#8a4b2a', metallo: 0.55, ruvidezza: 0.8 }, faccia: { tinta: 0xd9c9ad, ruvidezza: 0.8, vernice: 0 } }),
]);

// Grafiche originali per la faccia superiore (nessun marchio reale).
export const GRAFICHE = Object.freeze([
  'stella', 'cerchi', 'raggi', 'scacchi', 'fulmine', 'onda', 'numero', 'iniziale', 'liscia',
]);

// Tavolozza consigliata per distinguere i giocatori in pista.
export const COLORI = Object.freeze([
  '#c8102e', '#2e86de', '#2f9e44', '#f5a700', '#7b2cbf', '#ff6b00', '#00a6a6', '#e64980',
  '#3a3f47', '#d9dde3', '#8d6e63', '#ffffff',
]);

// ---------------------------------------------------------------------------
// Dati fisici
// ---------------------------------------------------------------------------

/**
 * Dati fisici del tappo. Non richiede Three.js: la fisica può usarlo da sola.
 * @param {number} scala fattore di scala geometrica (default 1, misura reale). La massa NON scala.
 */
export function datiFisici(scala = 1) {
  if (typeof scala !== 'number') scala = 1; // compatibilità: datiFisici('standard')
  const v = MATERIALE;
  const r = DIMENSIONI.raggio * scala;
  const h = DIMENSIONI.altezza * scala;
  const m = v.massa;

  // Modello a guscio: disco superiore + gonna cilindrica (aperta sotto).
  const fracFaccia = r / (r + 2 * h);
  const mF = m * fracFaccia;           // massa della faccia (a y = +h/2)
  const mG = m - mF;                   // massa della gonna (centrata a y = 0)
  // Centro di massa rispetto al centro del cilindro (poi riportato alla base)
  const cmY = (mF * (h / 2)) / m;
  const dF = h / 2 - cmY;              // distanza faccia - CM
  const dG = cmY;                      // distanza gonna - CM
  const Iy = mF * r * r / 2 + mG * r * r;
  const Ix = mF * (r * r / 4 + dF * dF) + mG * (r * r / 2 + h * h / 12 + dG * dG);

  return {
    massa: m,
    raggio: r,
    altezza: h,
    // Coordinate relative all'origine del tappo (centro della base, y = 0).
    collisore: { tipo: 'cilindro', raggio: r, altezza: h, centroY: h / 2 },
    centroMassa: { x: 0, y: h / 2 + cmY, z: 0 },
    inerzia: { x: Ix, y: Iy, z: Ix },
    attrito: v.attrito,
    restituzione: v.restituzione,
    restituzioneLegno: v.restituzioneLegno,
    smorzamentoLineare: v.smorzamentoLineare,
    smorzamentoAngolare: v.smorzamentoAngolare,
  };
}

/**
 * Combina due materiali in un urto tappo-tappo o tappo-muro.
 * Attrito: media geometrica; restituzione: valore minore.
 */
export function combinaContatto(a, b) {
  return {
    attrito: Math.sqrt(a.attrito * b.attrito),
    restituzione: Math.min(a.restituzione, b.restituzione),
  };
}

// ---------------------------------------------------------------------------
// Geometria (condivisa e messa in cache per scala)
// ---------------------------------------------------------------------------
const cacheGeometrie = new Map();

function profiloGuscio(s) {
  // Profilo chiuso (x = raggio, y = altezza dal fondo), lamiera con spessore.
  const R = DIMENSIONI.raggio * s, Rf = DIMENSIONI.raggioFaccia * s;
  const H = DIMENSIONI.altezza * s, t = DIMENSIONI.spessore * s;
  const pts = [];
  // superficie esterna: dalla faccia al bordo inferiore
  pts.push(new THREE.Vector2(Rf * 0.999, H));
  const spalla = 10;
  const Rs = R * 0.97;           // raggio della gonna sotto la spalla
  for (let i = 1; i <= spalla; i++) {
    const a = (i / spalla) * Math.PI / 2;
    pts.push(new THREE.Vector2(Rf + (Rs - Rf) * Math.sin(a), H - (H * 0.28) * (1 - Math.cos(a))));
  }
  const yS = H * 0.78;
  const gonna = 8;
  for (let i = 1; i <= gonna; i++) {
    const k = i / gonna;
    // la gonna si allarga leggermente verso il basso
    pts.push(new THREE.Vector2(Rs + (R - Rs) * Math.pow(k, 1.6), yS * (1 - k)));
  }
  // bordo inferiore arrotondato e superficie interna
  pts.push(new THREE.Vector2(R - t, 0));
  for (let i = gonna - 1; i >= 1; i--) {
    const k = i / gonna;
    pts.push(new THREE.Vector2(Rs + (R - Rs) * Math.pow(k, 1.6) - t, yS * (1 - k)));
  }
  for (let i = spalla - 1; i >= 0; i--) {
    const a = (i / spalla) * Math.PI / 2;
    pts.push(new THREE.Vector2(Rf + (Rs - Rf) * Math.sin(a) - t, H - (H * 0.28) * (1 - Math.cos(a)) - t));
  }
  pts.push(new THREE.Vector2(0.0001 * s, H - t));
  return { pts, yS, H };
}

function geometriaGuscio(s) {
  const { pts, yS } = profiloGuscio(s);
  const segmenti = DIMENSIONI.denti * 8;
  const geo = new THREE.LatheGeometry(pts, segmenti);
  // Pieghe del bordo: modulazione radiale che cresce verso il fondo.
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const A = 0.13; // ampiezza relativa delle pieghe al bordo (denti ben visibili)
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y >= yS) continue;
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-9) continue;
    const th = Math.atan2(v.z, v.x);
    const k = Math.pow(1 - v.y / yS, 0.8);
    // onda arrotondata: creste larghe, valli strette (come le pieghe reali)
    const c = Math.cos(DIMENSIONI.denti * th);
    const onda = Math.sign(c) * Math.pow(Math.abs(c), 0.6);
    const f = 1 + A * k * (onda - 1) * 0.5;
    v.x *= f; v.z *= f;
    pos.setXYZ(i, v.x, v.y, v.z); // origine al centro della base (y = 0)
  }
  geo.computeVertexNormals();
  return geo;
}

function geometrie(s) {
  if (cacheGeometrie.has(s)) return cacheGeometrie.get(s);
  const H = DIMENSIONI.altezza * s, t = DIMENSIONI.spessore * s;
  const g = {
    guscio: geometriaGuscio(s),
    // faccia stampata appena sopra la lamiera
    faccia: new THREE.CircleGeometry(DIMENSIONI.raggioFaccia * s * 0.995, 64)
      .rotateX(-Math.PI / 2).translate(0, H + 0.00002 * s, 0),
    // guarnizione interna (visibile se il tappo si ribalta)
    guarnizione: new THREE.CircleGeometry(DIMENSIONI.raggioFaccia * s * 0.92, 48)
      .rotateX(Math.PI / 2).translate(0, H - t - 0.0004 * s, 0),
  };
  cacheGeometrie.set(s, g);
  return g;
}

// ---------------------------------------------------------------------------
// Grafiche della faccia (texture disegnate su canvas)
// ---------------------------------------------------------------------------
function creaCanvas(n) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(n, n);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = c.height = n; return c;
  }
  return null;
}

function schiarisci(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + k)));
  return '#' + c.getHexString();
}

function contrasto(hex) {
  const c = new THREE.Color(hex);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return l > 0.55 ? '#1b1b1b' : '#ffffff';
}

// Disegna una grafica originale nel quadrato N×N (il cerchio inscritto è la faccia).
function disegnaGrafica(g, N, { grafica = 'stella', colore = '#c8102e', coloreSecondario, testo } = {}) {
  const cx = N / 2, R = N / 2;
  const sec = coloreSecondario || contrasto(colore);

  // sfondo e anello stampato
  g.fillStyle = colore; g.fillRect(0, 0, N, N);
  const grad = g.createRadialGradient(cx * 0.8, cx * 0.7, 10, cx, cx, R);
  grad.addColorStop(0, schiarisci(colore, 0.12)); grad.addColorStop(1, schiarisci(colore, -0.08));
  g.fillStyle = grad; g.beginPath(); g.arc(cx, cx, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = sec; g.lineWidth = 14;
  g.beginPath(); g.arc(cx, cx, R * 0.88, 0, Math.PI * 2); g.stroke();

  g.fillStyle = sec; g.strokeStyle = sec;
  g.save(); g.translate(cx, cx);
  switch (grafica) {
    case 'stella': {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R * 0.26 : R * 0.62, a = -Math.PI / 2 + i * Math.PI / 5;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill(); break;
    }
    case 'cerchi': {
      g.lineWidth = 22;
      for (const r of [0.66, 0.44, 0.22]) { g.beginPath(); g.arc(0, 0, R * r, 0, Math.PI * 2); g.stroke(); }
      g.beginPath(); g.arc(0, 0, R * 0.08, 0, Math.PI * 2); g.fill(); break;
    }
    case 'raggi': {
      for (let i = 0; i < 12; i += 2) {
        g.beginPath(); g.moveTo(0, 0);
        g.arc(0, 0, R * 0.8, i * Math.PI / 6, (i + 1) * Math.PI / 6); g.closePath(); g.fill();
      }
      break;
    }
    case 'scacchi': {
      g.beginPath(); g.arc(0, 0, R * 0.8, 0, Math.PI * 2); g.clip();
      const q = R * 0.2;
      for (let x = -5; x < 5; x++) for (let y = -5; y < 5; y++)
        if ((x + y) & 1) g.fillRect(x * q, y * q, q, q);
      break;
    }
    case 'fulmine': {
      g.beginPath();
      const p = [[0.12, -0.7], [-0.32, 0.06], [-0.02, 0.06], [-0.16, 0.7], [0.34, -0.12], [0.04, -0.12], [0.2, -0.7]];
      p.forEach(([x, y]) => g.lineTo(x * R, y * R)); g.closePath(); g.fill(); break;
    }
    case 'onda': {
      g.beginPath(); g.arc(0, 0, R * 0.8, 0, Math.PI * 2); g.clip();
      g.lineWidth = 26;
      for (const dy of [-0.4, 0, 0.4]) {
        g.beginPath();
        for (let x = -R; x <= R; x += 8) g.lineTo(x, dy * R + Math.sin(x / R * Math.PI * 2) * R * 0.1);
        g.stroke();
      }
      break;
    }
    case 'numero':
    case 'iniziale': {
      const txt = String(testo ?? (grafica === 'numero' ? '1' : 'T')).slice(0, grafica === 'numero' ? 2 : 1).toUpperCase();
      g.beginPath(); g.arc(0, 0, R * 0.62, 0, Math.PI * 2); g.fill();
      g.fillStyle = colore;
      g.font = `bold ${Math.round(R * (txt.length > 1 ? 0.62 : 0.8))}px sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, 0, R * 0.04); break;
    }
    default: break; // 'liscia'
  }
  g.restore();

}

// ---------------------------------------------------------------------------
// Set di tappi: collezioni di facce stampate (bandiere, grafiche, in futuro altri).
// Un set = { id, nome, elementi: [{ id, nome }], disegna(g, elementoId, N, opzioni), colore?(elementoId) }
// disegna() riempie il quadrato N×N del contesto 2D g; la faccia visibile è il cerchio inscritto.
// ---------------------------------------------------------------------------
const SET = new Map();

/** Aggiunge (o sostituisce) un set di tappi. Vedi docs/tappi.md. */
export function registraSet(set) {
  if (!set?.id || typeof set.disegna !== 'function' || !Array.isArray(set.elementi))
    throw new Error('tappi.js: un set richiede id, elementi[] e disegna()');
  SET.set(set.id, set);
  return set;
}

/** Elenco dei set per il menu: [{ id, nome, quanti }] */
export function elencoSet() {
  return [...SET.values()].map((s) => ({ id: s.id, nome: s.nome, quanti: s.elementi.length }));
}

/** Elementi di un set: [{ id, nome }] */
export function elementiSet(setId) { return SET.get(setId)?.elementi ?? []; }

// Set di bandiere: tutti disegnati da tappi-bandiere.js
const SET_BANDIERE = [
  ['stati', 'Stati del mondo', STATI],
  ['nonRiconosciuti', 'Nazioni non riconosciute', NAZIONI_NON_RICONOSCIUTE],
  ['regioniItaliane', 'Regioni italiane', REGIONI_ITALIANE],
  ['regioniEuropee', 'Regioni europee', REGIONI_EUROPEE],
  ['statiUsa', 'Stati USA', STATI_USA],
  ['capoluoghi', 'Capoluoghi di provincia', CAPOLUOGHI],
];
for (const [id, nome, lista] of SET_BANDIERE) {
  registraSet({
    id, nome, bandiere: true,
    elementi: lista.map((s) => ({ id: s.codice, nome: s.nome })),
    colore: (codice) => coloreBandiera(codice),
    disegna(g, codice, N) {
      // bandiera alta quanto la faccia; le più larghe di 1,3:1 sono un po' compresse per mostrarne di più
      const w = N * Math.min(1.3, proporzioniBandiera(codice));
      disegnaBandiera(g, codice, (N - w) / 2, 0, w, N);
    },
  });
}

registraSet({
  id: 'grafiche',
  nome: 'Grafiche',
  elementi: GRAFICHE.map((g) => ({ id: g, nome: g[0].toUpperCase() + g.slice(1) })),
  disegna(g, grafica, N, o) { disegnaGrafica(g, N, { ...o, grafica }); },
});

function disegnaFaccia(g, set, elemento, o, N) {
  g.clearRect(0, 0, N, N);
  g.save();
  g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, Math.PI * 2); g.clip();
  set.disegna(g, elemento, N, o);
  g.restore();
  // bordo della stampa e puntinatura leggera per l'effetto "stampato su lamiera"
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6;
  g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 3, 0, Math.PI * 2); g.stroke();
  g.globalAlpha = 0.05; g.fillStyle = '#000';
  for (let i = 0; i < 600; i++) g.fillRect(Math.random() * N, Math.random() * N, 2, 2);
  g.globalAlpha = 1;
}

function texturaFaccia(set, elemento, o) {
  const N = 512;
  const cv = creaCanvas(N);
  if (!cv) return null;
  const g = cv.getContext('2d');
  disegnaFaccia(g, set, elemento, o, N);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // bandiera vera non ancora caricata: si ridisegna la faccia appena arriva
  if (set.bandiere && haBandieraVera(elemento) && !bandieraVeraPronta(elemento)) {
    caricaBandiera(elemento).then((ok) => {
      if (!ok || tex.userData.eliminata) return;
      disegnaFaccia(g, set, elemento, o, N);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

/** Canvas tondo con la faccia del tappo (per menu e HUD), lato in pixel. */
export function facciaCanvas({ set = 'stati', elemento = 'IT', ...o } = {}, lato = 96) {
  const s = SET.get(set); if (!s || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = lato;
  const g = cv.getContext('2d');
  g.beginPath(); g.arc(lato / 2, lato / 2, lato / 2, 0, Math.PI * 2); g.clip();
  g.scale(lato / 512, lato / 512);
  s.disegna(g, elemento, 512, o);
  // se la bandiera vera arriva dopo, la faccia si ridisegna da sola nello stesso canvas
  if (s.bandiere && haBandieraVera(elemento) && !bandieraVeraPronta(elemento)) {
    caricaBandiera(elemento).then((ok) => { if (ok) { g.clearRect(0, 0, 512, 512); s.disegna(g, elemento, 512, o); } });
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Creazione del tappo
// ---------------------------------------------------------------------------
let contatore = 0;

/** Icona "tappo in 3D" per un elemento di qualunque set (canvas 2D, lato in px CSS). */
export function iconaTappoSet({ set = 'stati', elemento = 'IT', ...o } = {}, lato = 48) {
  const s = SET.get(set); if (!s || typeof document === 'undefined') return null;
  if (s.bandiere) return iconaTappo(elemento, lato, o);
  return iconaTappo((g, N) => s.disegna(g, elemento, N, o), lato, { colore: s.colore?.(elemento) ?? o.colore, ...o });
}

/**
 * Crea un tappo corona (misura e materiale reali, uguali per tutti).
 * @param {string|object} [o] codice di uno stato ('IT') oppure un oggetto di opzioni:
 * @param {string} [o.bandiera] codice ISO alfa-2 dello stato (scorciatoia per set 'stati')
 * @param {string} [o.set='stati'] id del set di facce; [o.elemento] id dell'elemento nel set
 * @param {string} [o.grafica] scorciatoia per set 'grafiche' (stella, cerchi, ...)
 * @param {string} [o.colore] colore della gonna; default il colore principale della faccia
 * @param {string} [o.coloreSecondario] e [o.testo]: solo per il set 'grafiche'
 * @param {string} [o.nome] nome visualizzato (giocatore o bot)
 * @param {number} [o.scala=1] scala geometrica (1 = misura reale; la massa non cambia)
 * @param {boolean} [o.ombre=true] castShadow/receiveShadow sulle mesh
 */
export function creaTappo(o = {}) {
  if (typeof o === 'string') o = haBandiera(o) ? { bandiera: o } : { grafica: o };
  let setId = o.set, elemento = o.elemento;
  if (o.bandiera) {
    elemento = String(o.bandiera).toUpperCase();
    setId = SET_BANDIERE.find(([, , l]) => l.some((n) => n.codice === elemento))?.[0] ?? 'stati';
  }
  else if (o.grafica && !setId) { setId = 'grafiche'; elemento = o.grafica; }
  setId ??= 'stati'; elemento ??= 'IT';
  const set = SET.get(setId);
  if (!set) throw new Error(`tappi.js: set sconosciuto "${setId}"`);
  const voce = set.elementi.find((e) => e.id === elemento);
  if (!voce) throw new Error(`tappi.js: "${elemento}" non è nel set "${setId}"`);

  const scala = o.scala ?? 1;
  const colore = o.colore ?? set.colore?.(elemento) ?? o.coloreBase ?? '#c8102e';
  const id = `tappo-${++contatore}`;
  const geo = geometrie(scala);
  const M = MATERIALE;

  // finitura (solo estetica): o.variante o o.tipo, id di TIPI_TAPPO
  const finitura = TIPI_TAPPO.find((t) => t.id === (o.variante ?? o.tipo)) ?? TIPI_TAPPO[0];
  const fg = finitura.guscio, ff = finitura.faccia;
  const matGuscio = new THREE.MeshStandardMaterial({
    color: fg.colore ?? colore, metalness: fg.metallo, roughness: fg.ruvidezza,
  });
  const tex = texturaFaccia(set, elemento, { colore, ...o });
  const matFaccia = new THREE.MeshPhysicalMaterial({
    color: tex ? ff.tinta : colore, map: tex, metalness: 0.35, roughness: ff.ruvidezza,
    clearcoat: ff.vernice, clearcoatRoughness: 0.12, // vernice lucida sopra la stampa
  });
  const matGuarn = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.9, metalness: 0 });

  const gruppo = new THREE.Group();
  gruppo.name = id;
  const mGuscio = new THREE.Mesh(geo.guscio, matGuscio);
  const mFaccia = new THREE.Mesh(geo.faccia, matFaccia);
  const mGuarn = new THREE.Mesh(geo.guarnizione, matGuarn);
  const ombre = o.ombre ?? true;
  for (const m of [mGuscio, mFaccia]) { m.castShadow = ombre; m.receiveShadow = ombre; }
  gruppo.add(mGuscio, mFaccia, mGuarn);
  // Origine al centro della base: appoggiato sulla tavola (y = 0) a faccia in su.

  const fisica = datiFisici(scala);
  const tappo = {
    id,
    tipo: finitura.id,
    set: setId,
    elemento,
    bandiera: set.bandiere ? elemento : null,
    nome: o.nome ?? voce.nome,
    nomeElemento: voce.nome,
    colore,
    mesh: gruppo,
    oggetto3d: gruppo,
    raggio: fisica.raggio,
    altezza: fisica.altezza,
    massa: fisica.massa,
    attrito: fisica.attrito,
    restituzione: fisica.restituzione,
    fisica,
    /** Copia posizione {x,y,z} e, se c'è, quaternione {x,y,z,w} o rotazioni {rotX,rotY,rotZ}. */
    sincronizza(p, q) {
      gruppo.position.set(p.x, p.y ?? 0, p.z);
      if (q && 'w' in q) gruppo.quaternion.set(q.x, q.y, q.z, q.w);
      else if (p.rotY !== undefined) gruppo.rotation.set(p.rotX ?? 0, p.rotY, p.rotZ ?? 0);
    },
    /** Evidenzia il tappo (es. quello di turno). intensita 0..1 */
    evidenzia(intensita = 1) {
      const c = new THREE.Color(colore).multiplyScalar(0.35 * intensita);
      matGuscio.emissive.copy(c); matFaccia.emissive.copy(c);
    },
    /** True se il tappo è capovolto (faccia verso il basso). */
    capovolto() {
      return new THREE.Vector3(0, 1, 0).applyQuaternion(gruppo.quaternion).y < 0;
    },
    /** Libera materiali e texture (le geometrie sono condivise e restano). */
    dispose() {
      gruppo.removeFromParent();
      if (tex) { tex.userData.eliminata = true; tex.dispose(); } matGuscio.dispose(); matFaccia.dispose(); matGuarn.dispose();
    },
  };
  gruppo.userData.tappo = tappo;
  return tappo;
}

/** Crea un tappo con la bandiera di uno stato a caso (utile per i bot). Le opzioni date restano. */
export function creaTappoCasuale(o = {}) {
  const s = STATI[Math.floor(Math.random() * STATI.length)];
  return creaTappo({ bandiera: s.codice, ...o });
}
