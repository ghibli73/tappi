// bot.js — avversari controllati dal computer per "Videogioco tappi".
//
// Modulo ES senza grafica (niente Three.js, niente DOM): gira anche in Node.
// Convenzioni del progetto: unità SI, Y in alto, pista lungo +Z, linea di lancio a z = 0,
// muro finale a z = zMuro, pista centrata su x = 0.
//
// Il bot "pensa" provando i lanci in testa con la vera fisica (fisica.js, senza grafica,
// su una copia della situazione), poi tira con l'imprecisione tipica del suo livello.
// Interfaccia: docs/bot.md

import * as F from './fisica.js';

// ---------------------------------------------------------------- livelli

const ANGOLO_MAX = 0.35; // rad, stesso limite dei comandi umani (docs/gioco.md)

// Dieci livelli. Ogni riga: errori della mano, quanto "pensa", che tiri conosce, come sceglie l'elastico.
//   eT  errore relativo di tensione (distanza ∝ tensione²)    eA  errore assoluto di tensione (pesa di più con elastici duri)
//   ang errore di mira (rad: a 3 m, 0,01 rad ≈ 3 cm di lato)  viz vizio personale costante (tira sempre lungo o corto)
//   sti errore della stima "a occhio" della tensione giusta   prove tiri provati in testa per ogni idea (0 = a occhio)
//   marg quanto si tiene corto dal muro (m) o 'calcolato'      bocc/spon conosce bocciata e tiro di sponda
//   el  scelta dell'elastico: 'capriccio' | 'abitudine' | 'calcolo' | 'tutte' (le prova tutte)
//   app quanto corregge il vizio guardando i propri tiri       nervi tremore in più negli extra / ultima manche se indietro
const TABELLA = [
  //    nome            eT     eA      ang    viz    sti   prove marg         bocc   spon   el           app   nervi
  ['Esordiente',     0.140, 0.060,  0.060, 0.120, 0.20,  0, 0.15,        false, false, 'capriccio', 0.15, 0.45],
  ['Principiante',   0.095, 0.042,  0.042, 0.085, 0.13,  0, 0.18,        false, false, 'capriccio', 0.22, 0.40],
  ['Dilettante',     0.060, 0.026,  0.028, 0.055, 0.08,  0, 0.20,        false, false, 'capriccio', 0.30, 0.35],
  ['Amatore',        0.045, 0.018,  0.021, 0.040, 0.05,  3, 0.22,        false, false, 'abitudine', 0.40, 0.25],
  ['Appassionato',   0.035, 0.012,  0.016, 0.030, 0.04,  4, 0.25,        false, false, 'abitudine', 0.50, 0.20],
  ['Esperto',        0.034, 0.011,  0.014, 0.025, 0.02,  6, 'calcolato', true,  false, 'calcolo',   0.60, 0.15],
  ['Veterano',       0.018, 0.006,  0.008, 0.015, 0,     8, 'calcolato', true,  true,  'calcolo',   0.70, 0.10],
  ['Fuoriclasse',    0.013, 0.0045, 0.006, 0.012, 0,    10, 'calcolato', true,  true,  'calcolo',   0.75, 0.06],
  ['Maestro',        0.0055, 0.0024, 0.0035, 0.006, 0,    12, 'calcolato', true,  true,  'tutte',     0.80, 0.03],
  ['Campione',       0.0035, 0.0018, 0.0025, 0.003, 0,  18, 'calcolato', true,  true,  'tutte',     0.85, 0.00],
].map(([nome, erroreTensione, erroreAssoluto, erroreAngolo, vizio, erroreStima, prove, margine, bocciate, sponde,
  elastico, apprendimento, nervi], i) => ({
  nome, erroreTensione, erroreAssoluto, erroreAngolo, vizio, erroreStima, prove, margine, bocciate, sponde,
  elastico, apprendimento, nervi, pensieroMs: [800 + 30 * i, 1400 + 110 * i],
}));

export const LIVELLO_MIN = 1;
export const LIVELLO_MAX = TABELLA.length; // 10

const DESCRIZIONI = [
  'Prime partite: mano incerta, tira a occhio.',
  'Tira a occhio, spesso corto o lungo.',
  'Comincia a sentire la forza, ma sbaglia ancora molto.',
  'Calibra la forza, tiene sempre lo stesso elastico.',
  'Costante e attento, ma non boccia mai.',
  'Sceglie fra accostare e bocciare, cambia elastico se serve.',
  'Preciso, usa anche i tiri di sponda.',
  'Raramente sbaglia di più di qualche centimetro.',
  'Prova ogni elastico prima di decidere.',
  'Quasi infallibile, calcola il rischio di ogni tiro.',
];

/** Per il menu: [{ id: 1..10, nome, descrizione }] dal più facile al più forte. */
export const LIVELLI_BOT = Object.freeze(TABELLA.map((r, i) =>
  Object.freeze({ id: i + 1, nome: r.nome, descrizione: DESCRIZIONI[i] })));

// Nomi dei vecchi quattro livelli, ancora accettati.
const ALIAS = { esordiente: 1, facile: 2, principiante: 2, dilettante: 3, medio: 4, amatore: 4,
  appassionato: 5, difficile: 6, esperto: 6, veterano: 7, fuoriclasse: 8, maestro: 9, campione: 10 };

/** Livello (1..10, anche con decimali, es. 6.4) da un id, un numero o un vecchio nome. */
export function normalizzaLivello(l) {
  if (typeof l === 'string' && ALIAS[l.toLowerCase()] != null) return ALIAS[l.toLowerCase()];
  const n = Number(l);
  return Number.isFinite(n) ? limita(n, LIVELLO_MIN, LIVELLO_MAX) : 4;
}

/**
 * Parametri di un livello. Con un livello con decimali (es. 6.4, utile ai campionati per
 * livellare sulla storia dei risultati) gli errori sono interpolati fra i due livelli vicini;
 * le abilità (bocciata, sponda, elastico, prove) sono quelle del livello arrotondato.
 */
export function parametriLivello(l) {
  const n = normalizzaLivello(l);
  const a = TABELLA[Math.floor(n) - 1], b = TABELLA[Math.min(Math.ceil(n), LIVELLO_MAX) - 1];
  const f = n - Math.floor(n);
  const r = { ...TABELLA[Math.round(n) - 1] };
  // interpolazione geometrica per gli errori (scala "moltiplicativa"), lineare per il resto
  const geo = (x, y) => (x > 0 && y > 0 ? x * (y / x) ** f : x + (y - x) * f);
  for (const k of ['erroreTensione', 'erroreAssoluto', 'erroreAngolo', 'vizio']) r[k] = geo(a[k], b[k]);
  for (const k of ['erroreStima', 'apprendimento', 'nervi']) r[k] = a[k] + (b[k] - a[k]) * f;
  if (typeof a.margine === 'number' && typeof b.margine === 'number') r.margine = a.margine + (b.margine - a.margine) * f;
  r.pensieroMs = a.pensieroMs.map((v, i) => Math.round(v + (b.pensieroMs[i] - v) * f));
  return r;
}

const NOMI_BOT = [
  ['Gigi Tappetto', 'Nonna Pina', 'Ugo Svirgola', 'Zio Gino', 'Pinuccia', 'Tito Sbadato'],
  ['Mario Birretta', 'Lalla Chinotto', 'Beppe Gazzosa', 'Nando Cedrata', 'Ornella Spritz', 'Ciccio Spuma'],
  ['Franco Corona', 'Rita Spuma', 'Tonino Aranciata', 'Sandra Tonica', 'Bruno Ginger', 'Elena Cola'],
  ['Il Professore', 'La Zarina del Tappo', 'Mister Elastico', 'Capitan Sponda', 'La Freccia', 'Il Notaio'],
];
const fasciaNomi = (n) => (n <= 3 ? 0 : n <= 5 ? 1 : n <= 8 ? 2 : 3);

// ---------------------------------------------------------------- casualità

// Generatore riproducibile (mulberry32): stesso seme, stessi tiri.
export function creaRng(seme = Date.now()) {
  let a = seme >>> 0;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.gauss = () => {
    let u = 0;
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };
  return rng;
}

const limita = (v, min, max) => Math.min(max, Math.max(min, v));

// Stati (codici ISO 3166-1 alfa-2, come 'IT') fra cui un bot sceglie se il gameplay non gliene
// passa un elenco. Le bandiere le disegna tappi.js: qui servono solo i codici.
export const STATI_BOT = Object.freeze(['IT', 'FR', 'DE', 'ES', 'PT', 'GB', 'IE', 'NL', 'BE', 'CH', 'AT',
  'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HR', 'GR', 'TR', 'US', 'CA', 'MX', 'BR', 'AR', 'UY', 'CL', 'JP',
  'KR', 'CN', 'IN', 'AU', 'NZ', 'ZA', 'MA', 'EG', 'NG', 'SN']);

const DUREZZE = F.DUREZZE_ELASTICO.map((d) => d.id); // 1..5
const DUREZZA_STD = 3;
// Tirare un elastico duro con la stessa precisione è più difficile: la mano trema un po' di più.
const tremore = (durezza) => 1 + 0.12 * ((durezza ?? DUREZZA_STD) - DUREZZA_STD);
const ID_MIO = '__bot__';
const CAMPI_FISICI = ['raggio', 'massa', 'attrito', 'restituzione', 'altezza'];
const CAMPI_TAVOLA = ['ostacoli', 'bottiglie', 'superficie', 'materiale', 'campo', 'avvallamenti', 'buche'];

// Ostacoli fissi della tavola (le bottiglie), come cerchi { x, z, raggio } nel piano.
function ostacoliFissi(pista) {
  return [...(pista.ostacoli || []), ...(pista.bottiglie || [])]
    .filter((o) => o && o.attivo !== false && Number.isFinite(o.x) && Number.isFinite(o.z)
      && o.categoria !== 'avvallamento'); // l'avvallamento non blocca la via: lo vede la simulazione
}

// La via di un tiro dalla linea di lancio fino a zFino è libera da tappi fermi e ostacoli?
function viaLibera(mondo, angolo, zFino = mondo.pista.lunghezza) {
  const ux = Math.sin(angolo), uz = Math.cos(angolo);
  const r = F.PARAMETRI_DEFAULT.tappo.raggio;
  const cerchi = [
    ...mondo.tappi.filter((t) => t.id !== ID_MIO && t.stato === 'fermo' && t.z > 0).map((t) => ({ x: t.x, z: t.z, raggio: t.raggio })),
    // raggio della bottiglia: il suo, se no quello del tipo nel catalogo di fisica.js, se no 3 cm
    ...ostacoliFissi(mondo.pista).map((o) => ({ x: o.x, z: o.z,
      raggio: o.raggio ?? (o.categoria === 'sughero' ? 0.015 : F.tipoBottiglia?.(o.tipo)?.raggio ?? 0.03) })),
  ];
  return cerchi.every((c) => {
    const proj = c.x * ux + c.z * uz;
    if (proj <= 0 || proj * uz > zFino) return true;
    const perp = Math.abs(c.x * uz - c.z * ux);
    return perp > c.raggio + r + 0.004;
  });
}

// ---------------------------------------------------------------- simulazione

// Ricostruisce un mondo di fisica.js dalla `situazione` del gameplay, con i tappi già
// in pista fermi e il tappo del bot pronto dietro la linea di lancio.
function costruisciMondo(sit) {
  const raggioStd = F.PARAMETRI_DEFAULT.tappo.raggio;
  const mondo = F.creaMondo({
    ...(sit.fisica || {}),
    pista: { ...(sit.fisica?.pista || {}), lunghezza: sit.zMuro ?? F.PARAMETRI_DEFAULT.pista.lunghezza,
      larghezza: sit.larghezza ?? F.PARAMETRI_DEFAULT.pista.larghezza,
      sponde: sit.sponde ?? 'rimbalzo', // regola della persona: le sponde reggono il rimbalzo
      ...(sit.legno ? { legno: sit.legno } : {}),
      ...(sit.nodi ? { nodi: sit.nodi.map((n) => ({ ...n })) } : {}),
      ...(sit.zone ? { zone: structuredClone(sit.zone) } : {}),
      ...(sit.scanalature ? { scanalature: structuredClone(sit.scanalature) } : {}),
      // campi nuovi (bottiglie-ostacolo, superfici di rame, oro, legni rovinati…): copiati così come sono
      ...Object.fromEntries(CAMPI_TAVOLA.filter((k) => sit[k] != null).map((k) => [k, structuredClone(sit[k])])),
      // qualunque altra caratteristica della tavola (scanalature, usura, …) nel formato di fisica.js
      ...(sit.tavola ? structuredClone(sit.tavola) : {}) },
  });
  for (const t of sit.tappi || []) {
    if (t.fuori) continue;
    const dati = { id: String(t.id), x: t.x, z: t.z, stato: 'fermo', mio: !!t.mio, giocatore: t.giocatore };
    for (const c of CAMPI_FISICI) if (t[c] != null) dati[c] = t[c];
    if (dati.raggio == null) dati.raggio = raggioStd;
    F.aggiungiTappo(mondo, dati);
  }
  // oggetti mobili neutri (tappi di spumante in sughero…): si muovono se colpiti ma non fanno punti
  for (const o of [...(sit.mobili || []), ...(sit.sugheri || [])]) {
    if (o.fuori) continue;
    const { id, x, z, ...resto } = o;
    F.aggiungiTappo(mondo, { ...resto, id: `mobile:${id ?? mondo.tappi.length}`, x, z, stato: 'fermo', neutro: true });
  }
  const mio = { id: ID_MIO, x: 0, z: -1, mio: true };
  for (const c of CAMPI_FISICI) if (sit.mioTappo?.[c] != null) mio[c] = sit.mioTappo[c];
  F.aggiungiTappo(mondo, mio);
  return mondo;
}

// Prova un tiro su una copia del mondo. Restituisce la mia e la loro migliore distanza.
function prova(mondo, tiro, id = ID_MIO) {
  const r = F.simulaTiro(mondo, id, { forza: tiro.tensione, angolo: tiro.angolo, durezza: tiro.durezza });
  let mio = Infinity, loro = Infinity, distanzaTiro = Infinity, toccatoMuro = false, urti = false;
  let pos = null, migliore = null;
  const dMiei = [], dLoro = [], perAvversario = {};
  for (const e of r.eventi) {
    if (e.tipo === 'urtoMuro' && e.id === id) toccatoMuro = true;
    if (e.tipo === 'urtoTappi') urti = true;
  }
  for (const t of r.mondo.tappi) {
    if (t.neutro) continue;
    const d = t.z < 0 ? Infinity : F.distanzaDalMuro(r.mondo, t);
    if (t.id === id) { distanzaTiro = d; pos = t; }
    if (t.mio) { dMiei.push(d); if (d < mio) { mio = d; migliore = t; } }
    else {
      dLoro.push(d); loro = Math.min(loro, d);
      const k = String(t.giocatore ?? 'avv');
      (perAvversario[k] ||= []).push(d);
    }
  }
  return { mio, loro, dMiei, dLoro, perAvversario, distanzaTiro, toccatoMuro, urti, pos, migliore, mondo: r.mondo };
}

// Risposta dell'avversario (per i livelli che "leggono" la partita): dato il mondo dopo il mio tiro,
// l'avversario prova qualche tiro tipico e sceglie quello peggiore per me. Restituisce il mio valore dopo.
function dopoRisposta(mondoDopo, L, mano, pesoGuardia) {
  const m = F.clonaMondo(mondoDopo);
  for (const t of m.tappi) if (t.id === ID_MIO) t.id = `${ID_MIO}prec${m.tappi.length}`;
  const avv = F.aggiungiTappo(m, { id: '__avv__', x: 0, z: -1, mio: false });
  const miei = m.tappi.filter((t) => t.mio && t.stato === 'fermo' && t.z > 0)
    .sort((a, b) => F.distanzaDalMuro(m, a) - F.distanzaDalMuro(m, b));
  const idee = [];
  for (const angolo of [0, 0.03, -0.03]) {
    const percorso = (L - avv.raggio - 0.02) / Math.cos(angolo);
    idee.push({ angolo, tensione: F.forzaPerDistanza(m, avv, L - avv.raggio - percorso, DUREZZA_STD), durezza: DUREZZA_STD });
  }
  if (miei[0]) {
    const b = miei[0];
    const angolo = Math.atan2(b.x, b.z);
    const percorso = (b.z + 0.4) / Math.cos(angolo);
    idee.push({ angolo, tensione: Math.min(1, F.forzaPerDistanza(m, avv, L - avv.raggio - percorso, 5) * 1.08), durezza: 5 });
  }
  let peggiore = Infinity;
  for (const idea of idee) peggiore = Math.min(peggiore, valore(prova(m, mano(idea), '__avv__'), L, 0));
  return peggiore;
}

// Valore di un esito dal punto di vista del bot: conta soprattutto avere il tappo più vicino,
// poi di quanto (così fra due tiri vincenti preferisce quello con più vantaggio).
// Punteggio di fine mano. Regola della persona (2026-12-20, "fasce"): ogni tappo vale 1 punto entro
// 0,5 m dal muro, 2 entro 0,2 m, 3 entro 5 cm; la partita va avanti a mani finché uno arriva a 11.
// situazione.regole.punteggio può dare altre fasce ({ fasce: [[0.05, 3], [0.2, 2], [0.5, 1]] }),
// la regola precedente ({ tipo: 'soglie', soglia, punti, vincitore, sogliaVicino, vincitoreVicino })
// o 'bocce' (un punto per ogni tappo più vicino del migliore avversario).
export const PUNTEGGIO_STD = Object.freeze({ tipo: 'fasce', fasce: Object.freeze([[0.05, 3], [0.2, 2], [0.5, 1]]) });
const SOGLIE_STD = { tipo: 'soglie', soglia: 0.5, punti: 1, vincitore: 2, sogliaVicino: 0.1, vincitoreVicino: 3 };
let regolaPunti = PUNTEGGIO_STD;

function puntiMano(dMiei, perAvversario) {
  const tutti = [['io', dMiei], ...Object.entries(perAvversario)];
  let best = Infinity, chi = null;
  for (const [k, ds] of tutti) for (const d of ds) if (d < best) { best = d; chi = k; }
  const punti = {};
  for (const [k, ds] of tutti) {
    if (regolaPunti === 'bocce') {
      const altri = tutti.filter(([j]) => j !== k).flatMap(([, x]) => x);
      const loro = Math.min(Infinity, ...altri);
      punti[k] = k === chi ? ds.filter((d) => d < loro).length : 0;
      continue;
    }
    const R = regolaPunti;
    let n = 0;
    if (R.tipo === 'fasce') {
      for (const d of ds) { const f = R.fasce.find(([lim]) => d < lim); if (f) n += f[1]; }
      punti[k] = n;
      continue;
    }
    for (const d of ds) {
      if (k === chi && d === best) n += best <= R.sogliaVicino ? R.vincitoreVicino : R.vincitore;
      else if (d <= R.soglia) n += R.punti;
    }
    punti[k] = n;
  }
  const mieiP = punti.io;
  const loroP = Math.max(0, ...Object.entries(punti).filter(([k]) => k !== 'io').map(([, v]) => v));
  return { mieiP, loroP };
}

function valore(esito, L, pesoGuardia = 0) {
  const mio = Math.min(esito.mio, L), loro = Math.min(esito.loro, L);
  // l'ultimo termine premia la vicinanza al muro anche quando non c'è nessuno da battere
  // (chi tira dopo dovrà fare meglio di così)
  // punti come a bocce (regola della persona: i tappi restano in pista per tutta la partita):
  // chi è più vicino prende un punto per ogni suo tappo più vicino del migliore avversario.
  // Con un tappo a testa vale 1 o 0, come la vecchia regola.
  // conta chi farebbe più punti se la mano finisse ora, e di quanto; poi la vicinanza al muro
  const { mieiP, loroP } = puntiMano(esito.dMiei, esito.perAvversario);
  let v;
  if (regolaPunti.tipo === 'fasce') {
    // a fasce ogni punto conta per arrivare a 11: conta la differenza di punti della mano
    v = 0.3 * (mieiP - loroP) + 0.2 * Math.exp(-mio / 0.05);
  } else {
    v = (mieiP > loroP ? 1 : mieiP === loroP ? 0.5 : 0) + 0.35 * Math.tanh((mieiP - loroP) / 2)
      + 0.15 * Math.tanh((loro - mio) / 0.25) + 0.3 * Math.exp(-mio / 0.1);
  }
  // guardia: se sono in testa, un mio tappo fermo davanti al migliore lo protegge dalle bocciate
  if (pesoGuardia && mio < loro && esito.pos && esito.migliore && esito.pos !== esito.migliore) {
    const dz = esito.migliore.z - esito.pos.z;
    if (Math.abs(esito.pos.x - esito.migliore.x) < 0.035 && dz > 0.12 && dz < 1.3) {
      // a fasce la guardia vale quanto i punti del tappo che protegge
      if (regolaPunti.tipo === 'fasce') {
        const f = regolaPunti.fasce.find(([lim]) => mio < lim);
        v += pesoGuardia * 0.6 * (f ? f[1] : 0);
      } else v += pesoGuardia;
    }
  }
  return v;
}

// ---------------------------------------------------------------- stili di gioco

// Lo stile cambia COSA il bot preferisce fare, il livello QUANTO bene lo fa.
//   tipi:     bonus/malus per tipo di tiro      rischio: >0 evita i tiri incerti, <0 li cerca
//   margine:  quanto si tiene corto in più (m)  duro: preferenza per elastici duri (>0) o morbidi (<0)
//   guardia:  peso del tappo messo a protezione del proprio migliore
export const STILI_BOT = Object.freeze([
  { id: 'equilibrato', nome: 'Equilibrato', descrizione: 'Nessuna mania: sceglie il tiro che rende di più.',
    tipi: {}, rischio: 0, margine: 0, duro: 0, guardia: 0.15, daLivello: 1 },
  { id: 'prudente', nome: 'Prudente', descrizione: 'Si tiene corto, odia rischiare, protegge il punto.',
    tipi: { bocciata: -0.15, sponda: -0.15, guardia: 0.05 }, rischio: 0.6, margine: 0.04, duro: -0.03, guardia: 0.25, daLivello: 1 },
  { id: 'spericolato', nome: 'Spericolato', descrizione: 'Punta dritto al muro, anche a costo di rimbalzare.',
    tipi: { guardia: -0.2 }, rischio: -0.5, margine: -0.08, duro: 0.03, guardia: 0, daLivello: 1 },
  { id: 'bocciatore', nome: 'Bocciatore', descrizione: 'Appena può spazza via il tappo avversario, con elastici duri.',
    tipi: { bocciata: 0.25, guardia: -0.1 }, rischio: -0.2, margine: 0, duro: 0.05, guardia: 0.05, daLivello: 1 },
  { id: 'stratega', nome: 'Stratega', descrizione: 'Mette tappi di guardia e gioca per la manche, non per il tiro.',
    tipi: { guardia: 0.15 }, rischio: 0.25, margine: 0.015, duro: 0, guardia: 0.4, daLivello: 6 },
  { id: 'artista', nome: 'Artista della sponda', descrizione: 'Ama i tiri di sponda, anche quando non servono.',
    tipi: { sponda: 0.25 }, rischio: -0.1, margine: 0, duro: 0, guardia: 0.1, daLivello: 7 },
]);

// ---------------------------------------------------------------- bot

/**
 * Crea un bot.
 * @param {number|string} livelloId  1..10 (anche con decimali, es. 6.4) o un nome come 'campione'
 * @param {object} [opzioni]  { nome, stile (id di STILI_BOT), stato (es. 'IT'), statiDisponibili, statiOccupati, seme,
 *                             personalizza: {…parametri del livello} }
 */
export function creaBot(livelloId = 4, opzioni = {}) {
  if (typeof livelloId === 'object' && livelloId) { opzioni = livelloId; livelloId = opzioni.livello; }
  const livello = normalizzaLivello(livelloId);
  const p = { ...parametriLivello(livello), ...(opzioni.personalizza || {}) };
  const rng = creaRng(opzioni.seme ?? Math.floor(Math.random() * 2 ** 31));
  const nomi = NOMI_BOT[fasciaNomi(Math.round(livello))];
  const nome = opzioni.nome ?? nomi[Math.floor(rng() * nomi.length)];

  // stato (bandiera) che il bot rappresenta: quello chiesto, altrimenti uno libero a caso
  const occupati = new Set((opzioni.statiOccupati || []).map(String));
  const stati = (opzioni.statiDisponibili || STATI_BOT).filter((c) => !occupati.has(String(c)));
  const stato = opzioni.stato ?? stati[Math.floor(rng() * stati.length)] ?? STATI_BOT[0];

  // stile: quello chiesto, altrimenti uno a caso fra quelli adatti al livello
  const stiliOk = STILI_BOT.filter((st) => Math.round(livello) >= st.daLivello);
  const stile = STILI_BOT.find((st) => st.id === opzioni.stile) ?? stiliOk[Math.floor(rng() * stiliOk.length)];

  // elastico: il principiante ha un "elastico del cuore" (lo spericolato e il bocciatore il più duro,
  // il prudente il più morbido)
  const cuore = stile.duro > 0 ? [5, 5, 4] : stile.duro < 0 ? [1, 1, 2] : [5, 4, 3, 1, 2];
  const preferito = p.elastico === 'capriccio' ? cuore[Math.floor(rng() * cuore.length)] : DUREZZA_STD;
  let elastico = opzioni.elastico ?? preferito;
  // regola della persona: un elastico diverso a ogni tiro, finiti i 5 si ricomincia.
  // opzioni.regolaElastici: 'ogniTiro' (default) | 'soloExtra' (vecchia regola) | 'libera'
  const regola = opzioni.regolaElastici ?? 'ogniTiro';
  let usatiExtra = [];

  const vizio = rng.gauss() * p.vizio; // tira sempre un po' lungo (>0) o corto (<0)
  let correzione = 0;                  // quanto del vizio ha imparato a compensare
  let ultimo = null;                   // ultimo tiro, per osserva()

  // tensione che ferma il tappo (senza urti) con il bordo a `distanza` dal muro, con l'angolo dato
  function tensionePer(mondo, distanza, angolo, passi, durezza) {
    const soloMio = { ...mondo, tappi: mondo.tappi.filter((t) => t.id === ID_MIO) };
    const mio = soloMio.tappi[0];
    // stima analitica (tiro dritto), corretta per il percorso più lungo in diagonale
    const L = mondo.pista.lunghezza;
    const percorso = (L - mio.raggio - distanza) / Math.cos(angolo);
    let t = F.forzaPerDistanza(soloMio, mio, L - mio.raggio - percorso, durezza);
    if (!passi) return limita(t, 0, 1);
    // rifinitura con la simulazione vera (bisezione)
    let lo = limita(t * 0.85, 0, 1), hi = limita(t * 1.6, 0, 1);
    for (let i = 0; i < passi; i++) {
      const m = (lo + hi) / 2;
      const e = prova(soloMio, { tensione: m, angolo, durezza });
      if (e.toccatoMuro || e.distanzaTiro < distanza) hi = m; else lo = m;
    }
    return (lo + hi) / 2;
  }

  // imprecisione della mano
  // conVizio = false quando il bot immagina il tiro: il proprio vizio non lo conosce
  function mano(idea, scala, conVizio) {
    const k = scala * tremore(idea.durezza);
    const errVizio = conVizio ? (vizio - correzione) * scala : 0;
    const tensione = limita(idea.tensione * (1 + errVizio + rng.gauss() * p.erroreTensione * k)
      + rng.gauss() * p.erroreAssoluto * k, 0, 1);
    const angolo = limita(idea.angolo + rng.gauss() * p.erroreAngolo * k, -ANGOLO_MAX, ANGOLO_MAX);
    return { tensione, angolo, durezza: idea.durezza };
  }

  // valore atteso di un'idea, provandola n volte con la propria mano (senza vizio: il bot non lo conosce)
  // pesoGuardia vale solo se qualcuno tirerà ancora in questa manche (i livelli alti lo sanno)
  let pesoGuardia = 0;
  function valuta(mondo, idea, n) {
    const L = mondo.pista.lunghezza;
    let s = 0, s2 = 0;
    for (let i = 0; i < n; i++) {
      const v = valore(prova(mondo, mano(idea, 1, false)), L, pesoGuardia);
      s += v; s2 += v * v;
    }
    const media = s / n, dev = Math.sqrt(Math.max(0, s2 / n - media * media));
    // gusto personale: tipo di tiro, elastico, e quanto pesa l'incertezza
    const peso = (13 - livello) / 12; // lo stile pesa meno sui più forti
    return media - stile.rischio * 0.3 * peso * dev + (stile.tipi[idea.tipo] || 0)
      + stile.duro * ((idea.durezza ?? DUREZZA_STD) - DUREZZA_STD);
  }

  function idee(mondo, durezza) {
    const L = mondo.pista.lunghezza;
    const metaL = mondo.pista.larghezza / 2;
    const lista = [];

    // ACCOSTO: fermarsi vicino al muro. Più angoli, per poter aggirare un tappo davanti.
    const conOstacoli = ostacoliFissi(mondo.pista).length > 0;
    let angoli = p.prove > 3 ? [0, 0.03, -0.03] : [0];
    if (p.prove > 3 && conOstacoli) {
      // con le bottiglie in pista cerca le vie libere anche più di lato
      const tutte = [0, 0.03, -0.03, 0.06, -0.06, 0.09, -0.09, 0.12, -0.12];
      const libere = tutte.filter((a) => viaLibera(mondo, a));
      angoli = libere.length ? libere.slice(0, 5) : [0, 0.03, -0.03];
    }
    // fino all'Amatore niente calcolo degli angoli, ma se un tappo o una bottiglia è proprio sulla
    // via dritta anche il principiante tira un po' di lato, "a occhio"
    if (p.prove <= 3 && !viaLibera(mondo, 0)) {
      const lato = rng() < 0.5 ? -1 : 1;
      const prove = [0.03, 0.05, 0.07, 0.1, 0.13].map((a) => a * lato);
      const ok = prove.find((a) => viaLibera(mondo, a)) ?? prove[1];
      angoli = [ok + (rng() - 0.5) * 0.02];
    }
    const margini = (p.margine === 'calcolato' ? [0.01, 0.04, 0.1, 0.2] : [p.margine * (0.6 + 0.8 * rng())])
      .map((m) => Math.max(0.003, m + stile.margine * (11 - livello) / 10)); // i più forti si fanno condizionare meno
    // la stima analitica conosce solo il legno: chi sa calcolare misura con una prova (bisezione)
    // quanto nodi, usura e scanalature cambiano la forza, e applica la correzione a tutte le idee
    // (anche superfici speciali e bottiglie: la prova si fa su una via libera)
    const irregolare = ['nodi', 'zone', 'scanalature', 'avvallamenti', 'buche'].some((k) => mondo.pista[k]?.length)
      || mondo.tappi.some((t) => t.neutro)
      || conOstacoli || ['superficie', 'materiale', 'campo'].some((k) => mondo.pista[k] != null);
    let fattoreTavola = 1;
    if (p.prove > 0 && irregolare) {
      const m = margini[Math.floor(margini.length / 2)];
      const aProva = angoli.find((a) => viaLibera({ ...mondo, tappi: [] }, a)) ?? angoli[0];
      const stima = tensionePer(mondo, m, aProva, 0, durezza);
      if (stima > 0) fattoreTavola = tensionePer(mondo, m, aProva, 8, durezza) / stima;
    }
    for (const angolo of angoli) {
      // con sponde "uscita" l'angolo deve lasciare il tappo in pista
      if (mondo.pista.sponde !== 'rimbalzo' && Math.abs(Math.tan(angolo) * L) > metaL - 0.03) continue;
      for (const m of margini) {
        let tensione = tensionePer(mondo, m, angolo, 0, durezza) * fattoreTavola;
        if (p.erroreStima) tensione *= 1 + rng.gauss() * p.erroreStima;
        lista.push({ tipo: 'accosto', angolo, durezza, tensione: limita(tensione, 0, 1) });
      }
    }

    // SPONDA (dal Veterano in su): tiro di sponda per aggirare un tappo che blocca la via dritta.
    // Il rimbalzo sulla sponda toglie energia: la tensione si trova provando (bisezione).
    if (p.sponde && mondo.pista.sponde === 'rimbalzo' && mondo.tappi.length > 1) {
      for (const angolo of [0.12, -0.12, 0.2, -0.2]) {
        const tensione = tensionePer(mondo, 0.08, angolo, 9, durezza);
        lista.push({ tipo: 'sponda', angolo, durezza, tensione });
      }
    }

    // GUARDIA (dall'Esperto in su): fermare un tappo davanti al proprio migliore, se è in testa,
    // così chi tira dopo non riesce a bocciarlo.
    if (p.bocciate && pesoGuardia > 0) {
      const miei = mondo.tappi.filter((t) => t.id !== ID_MIO && t.mio && t.stato === 'fermo' && t.z > 0);
      const loro = mondo.tappi.filter((t) => t.id !== ID_MIO && !t.mio && !t.neutro && t.stato === 'fermo' && t.z > 0);
      const dist = (t) => F.distanzaDalMuro(mondo, t);
      const best = miei.sort((a, b) => dist(a) - dist(b))[0];
      if (best && dist(best) < Math.min(Infinity, ...loro.map(dist))) {
        for (const davanti of [0.15, 0.35, 0.7]) {
          const zG = best.z - davanti;
          if (zG < 0.4) continue;
          const angolo = Math.atan2(best.x, zG);
          const tensione = tensionePer(mondo, L - best.raggio - zG, angolo, 0, durezza) * fattoreTavola;
          lista.push({ tipo: 'guardia', angolo, durezza, tensione: limita(tensione, 0, 1) });
        }
      }
    }

    // BOCCIATA: colpire il miglior tappo avversario e, se va bene, prenderne il posto.
    if (p.bocciate) {
      const avversari = mondo.tappi
        .filter((t) => t.id !== ID_MIO && !t.mio && !t.neutro && t.stato === 'fermo' && t.z > 0)
        .map((t) => ({ t, d: F.distanzaDalMuro(mondo, t) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const { t } of avversari) {
        const angolo = Math.atan2(t.x, t.z);
        if (Math.abs(angolo) > ANGOLO_MAX) continue;
        // diverse "cariche": dal colpo morbido (sostituirlo) a quello forte (spazzarlo via)
        for (const oltre of [0.05, 0.4, 1.0]) {
          const dBersaglio = F.distanzaDalMuro(mondo, t);
          const voluta = tensionePer(mondo, Math.max(0, dBersaglio - oltre), angolo, 0, durezza) * 1.08;
          if (voluta > 1.02) continue; // con questo elastico non ce la fa
          lista.push({ tipo: 'bocciata', angolo, durezza, tensione: limita(voluta, 0, 1), bersaglio: t.id });
        }
      }
    }
    return lista;
  }

  return {
    nome,
    livello,
    nomeLivello: p.nome,
    stile: stile.id,
    nomeStile: stile.nome,
    stato,
    /** Durezza (1..5) dell'elastico che il bot ha montato adesso. */
    get elastico() { return elastico; },
    parametri: p,

    /** Millisecondi di "riflessione" consigliati prima di mostrare il tiro. */
    tempoDiPensiero() {
      const [a, b] = p.pensieroMs;
      return Math.round(a + rng() * (b - a));
    },

    /**
     * Sceglie il prossimo tiro.
     * @param {object} sit { zMuro, larghezza, tappi: [{ id, giocatore, x, z, raggio, mio, fuori? }],
     *                       manche, totaleManche, extra, punteggi, io?, elastico?, elastici?,
 *                       elasticiVietati?, legno?, nodi?, sponde?,
     *                       mioTappo?: { raggio, massa, attrito } }
     * @returns {{ tensione:number, angolo:number, elastico:number, durezza:number,
     *             intenzione:'accosto'|'bocciata'|'sponda'|'guardia', bersaglio:string|null }}
     */
    scegliLancio(sit = {}) {
      const mondo = costruisciMondo(sit);
      const rp = sit.regole?.punteggio;
      regolaPunti = rp === 'bocce' ? 'bocce'
        : rp?.tipo === 'soglie' || rp === 'soglie' ? { ...SOGLIE_STD, ...(typeof rp === 'object' ? rp : {}) }
          : { ...PUNTEGGIO_STD, ...(typeof rp === 'object' ? rp : {}) };
      if (regolaPunti.tipo === 'fasce' || regolaPunti.fasce) {
        // fasce come [[entro, punti]] o [{ entro, punti }] (formato di gioco.js), dalla più stretta
        regolaPunti = { ...regolaPunti, tipo: 'fasce', fasce: regolaPunti.fasce
          .map((f) => (Array.isArray(f) ? f : [Number(f.entro), Number(f.punti)]))
          .sort((a, b) => a[0] - b[0]) };
      }
      // lettura della manche: dal Fuoriclasse in su il bot sa se dopo di lui tira ancora qualcuno
      // (situazione.rimastiDopo); se è l'ultimo, la guardia non serve e gioca solo per il punto
      // tappi ancora da tirare degli avversari: situazione.rimasti = { giocatore: n } (con io),
      // oppure rimastiAvversari; in mancanza, rimastiDopo (tiri dopo il bot in questa manche)
      let loroRimasti = sit.rimastiAvversari ?? null;
      const tabRimasti = sit.rimasti ?? sit.tiriRimasti;
      if (loroRimasti == null && tabRimasti && sit.io != null)
        loroRimasti = Object.entries(tabRimasti).filter(([k]) => k !== String(sit.io)).reduce((a, [, n]) => a + (Number(n) || 0), 0);
      if (loroRimasti == null && sit.rimastiDopo != null) loroRimasti = sit.rimastiDopo;
      const legge = Math.round(livello) >= 8 && loroRimasti != null;
      pesoGuardia = !p.bocciate || (legge && loroRimasti === 0) ? 0 : stile.guardia;
      const L = mondo.pista.lunghezza;
      const inUso = Number(sit.elastico ?? elastico) || DUREZZA_STD;
      let ammesse = (sit.elastici?.map((e) => Number(e.id ?? e)) || DUREZZE).filter((d) => DUREZZE.includes(d));
      const vincolo = regola === 'ogniTiro' || (regola === 'soloExtra' && sit.extra);
      if (!vincolo) usatiExtra = [];
      else {
        // se il gioco dice quali sono vietati (elasticiVietati) vale la sua lista, altrimenti la mia
        const daGioco = sit.elasticiVietati ?? sit.elasticiUsati;
        const vietati = new Set(daGioco ? daGioco.map(Number) : usatiExtra);
        let libere = ammesse.filter((d) => !vietati.has(d));
        if (!libere.length) { usatiExtra = []; libere = ammesse.filter((d) => d !== elastico); } // finiti: si ricomincia
        ammesse = libere.length ? libere : ammesse;
      }

      // quali elastici considerare
      let durezze;
      if (vincolo) {
        // l'elastico montato non è più ammesso: chi calcola prova tutti quelli liberi,
        // l'amatore prende il più simile a quello di prima, il principiante il preferito se c'è, se no a caso
        if (p.elastico === 'calcolo' || p.elastico === 'tutte') durezze = ammesse;
        else if (p.elastico === 'abitudine') durezze = [ammesse.reduce((a, b) => (Math.abs(b - inUso) < Math.abs(a - inUso) ? b : a))];
        else durezze = [ammesse.includes(preferito) && rng() < 0.6 ? preferito : ammesse[Math.floor(rng() * ammesse.length)]];
      } else if (p.elastico === 'calcolo' || p.elastico === 'tutte') {
        // non li prova tutti a ogni tiro (sul telefono costa): quello montato, il più morbido
        // ammesso (preciso) e il più duro (potente, per bocciare)
        durezze = [...new Set([inUso, Math.min(...ammesse), Math.max(...ammesse)])];
        if (p.elastico === 'tutte') durezze = [...new Set([...durezze, 2, 4].filter((d) => ammesse.includes(d)))];
      }
      else if (p.elastico === 'abitudine') durezze = [inUso];
      else {
        // il principiante ogni tanto cambia elastico senza un vero motivo
        durezze = [rng() < 0.15 || !ammesse.includes(inUso) ? ammesse[Math.floor(rng() * ammesse.length)] : inUso];
      }

      let scelta;
      if (p.prove > 0) {
        // prima scrematura veloce di tutte le idee con tutti gli elastici, poi più prove sulle migliori
        const tutte = durezze.flatMap((d) => idee(mondo, d));
        const stime = tutte.map((idea) => ({ idea, v: valuta(mondo, idea, 2) }));
        stime.sort((a, b) => b.v - a.v);
        const primi = stime.slice(0, 3);
        // tra i finalisti c'è sempre la migliore idea con l'elastico già montato
        const conInUso = stime.find((x) => x.idea.durezza === inUso);
        if (conInUso && !primi.includes(conInUso)) primi.push(conInUso);
        const finalisti = primi.map(({ idea }) => {
          let v = valuta(mondo, idea, p.prove);
          // dal Fuoriclasse in su: "se faccio così, lui cosa mi risponde?" (regola: tira chi è dietro,
          // quindi risponde solo se con questo tiro vado in punto)
          if (Math.round(livello) >= 8 && loroRimasti !== 0) {
            let s = 0; const k = 4;
            for (let i = 0; i < k; i++) {
              const es = prova(mondo, mano(idea, 1, false));
              s += es.mio < es.loro
                ? dopoRisposta(es.mondo, L, (id) => mano(id, 1.3, false), pesoGuardia)
                : valore(es, L, 0);
            }
            v = 0.5 * v + 0.5 * (s / k);
          }
          // cambiare elastico costa un attimo di concentrazione: lo fa solo se conviene davvero
          if (!vincolo && idea.durezza !== inUso) v -= 0.08;
          // Maestro e Campione tengono da parte l'elastico più preciso (il più morbido libero)
          // per i tiri decisivi: se la tavola è vuota il tiro conta poco, meglio "spendere" un altro
          if (vincolo && p.elastico === 'tutte' && ammesse.length > 1 && !mondo.tappi.some((t) => t.id !== ID_MIO)
              && idea.durezza === Math.min(...ammesse)) v -= 0.06;
          return { idea, v };
        });
        finalisti.sort((a, b) => b.v - a.v);
        scelta = finalisti[0].idea;
      } else {
        scelta = idee(mondo, durezze[0])[0];
      }
      elastico = scelta.durezza;

      // nervi: nei lanci extra, o nell'ultima manche se è indietro, la mano trema di più
      let scala = 1;
      if (p.nervi) {
        const ultima = sit.manche != null && sit.totaleManche != null && sit.manche >= sit.totaleManche;
        let indietro = false;
        const io = sit.io ?? opzioni.id;
        if (ultima && io != null && sit.punteggi) {
          const mio = Number(sit.punteggi[io]) || 0;
          indietro = Object.entries(sit.punteggi).some(([k, v]) => k !== String(io) && (Number(v) || 0) > mio);
        }
        if (sit.extra || indietro) scala += p.nervi;
      }

      const tiro = mano(scelta, scala, true);
      if (vincolo) usatiExtra.push(scelta.durezza);
      ultimo = { idea: scelta, tiro, sit };
      return { tensione: tiro.tensione, angolo: tiro.angolo, elastico: scelta.durezza, durezza: scelta.durezza,
        intenzione: scelta.tipo, bersaglio: scelta.bersaglio ?? null };
    },

    /**
     * Facoltativo: dopo che il tiro si è fermato, il bot guarda dove è finito il suo tappo
     * e corregge un po' il proprio vizio (come farebbe una persona).
     * @param {{ distanza:number|null, fuori?:boolean }} esito  distanza dal muro del tappo appena tirato
     */
    osserva(esito) {
      if (!ultimo || ultimo.idea.tipo !== 'accosto' || !esito || esito.fuori || esito.distanza == null) return;
      if (!p.apprendimento) return;
      const mondo = costruisciMondo({ ...ultimo.sit, tappi: [] });
      const voluto = prova(mondo, { tensione: ultimo.idea.tensione, angolo: ultimo.idea.angolo, durezza: ultimo.idea.durezza });
      // se il tappo ha toccato il muro (lo si vede: il rimbalzo) non si capisce di quanto era lungo
      const vero = prova(mondo, ultimo.tiro);
      if (voluto.toccatoMuro || vero.toccatoMuro || esito.toccatoMuro || esito.distanza <= 0.001) return;
      const L = mondo.pista.lunghezza;
      const corsaVoluta = L - voluto.distanzaTiro, corsa = L - esito.distanza;
      if (corsaVoluta < 0.3 || corsa < 0.3) return;
      // distanza ∝ tensione²: errore relativo di tensione ≈ metà dell'errore relativo di corsa
      const errore = Math.sqrt(corsa / corsaVoluta) - 1;
      correzione = limita(correzione + errore * p.apprendimento, -0.3, 0.3);
    },

    /** Dimentica quanto imparato (nuova partita). */
    azzera() { correzione = 0; ultimo = null; usatiExtra = []; elastico = opzioni.elastico ?? preferito; },
  };
}

/** Crea più bot con nomi diversi, ad es. creaSquadraBot(['facile', 'campione']). */
export function creaSquadraBot(livelli, opzioni = {}) {
  const usati = new Set();
  const statiUsati = [];
  return livelli.map((livello, i) => {
    let bot;
    for (let t = 0; t < 12; t++) {
      bot = creaBot(livello, { ...opzioni, statiOccupati: [...(opzioni.statiOccupati || []), ...statiUsati],
        seme: opzioni.seme != null ? opzioni.seme + i * 7919 + t : undefined });
      if (!usati.has(bot.nome)) break;
    }
    usati.add(bot.nome);
    statiUsati.push(bot.stato);
    return bot;
  });
}
