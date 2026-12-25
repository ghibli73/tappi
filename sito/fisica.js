// fisica.js — Fisica del lancio dei tappi corona.
// Unità SI (m, kg, s). Asse Y verso l'alto, pista lungo +Z.
// Linea di lancio a z = 0, muro finale a z = pista.lunghezza, sponde a x = ±larghezza/2.
// Nessuna dipendenza (niente Three.js): gira anche senza grafica, a passi fissi,
// in modo deterministico (nessun Math.random, nessun tempo reale).

export const G = 9.81;

export const PARAMETRI_DEFAULT = Object.freeze({
  pista: Object.freeze({
    lunghezza: 3.0,      // m, tavola di legno: dalla linea di lancio (z=0) alla faccia del muro
    larghezza: 0.6,      // m, distanza fra le sponde
    sponde: 'rimbalzo',  // 'rimbalzo' (le sponde respingono) | 'uscita' (il tappo che le passa è fuori)
    // restituzioneSponde: se manca la decide il materiale (legni 0,45); indicarla la forza
    // Parete di fondo in gomma (richiesta della persona): restituzione che cresce con la velocità
    // d'impatto, e(v) = max · v² / (v² + v0²). Un tocco leggero quasi non rimbalza,
    // un tiro troppo forte torna indietro.
    restituzioneMuro: 0.75,    // massimo, per urti molto forti
    velocitaRimbalzoMuro: 0.8, // m/s (v0): a questa velocità e = metà del massimo
    materialeMuro: 'gomma',
    zFondo: -0.6,              // sponda di legno che chiude dietro la zona di lancio (ambiente.md)
    legno: 'faggio',           // superficie: id di LEGNI o di MATERIALI_SPECIALI
    ostacoli: [],              // bottiglie: [{ id, x, z, raggio? }], max 3
    // Irregolarità della tavola, nel formato di amb.irregolarita (ambiente.js), coordinate mondo:
    nodi: [],          // [{ x, z, raggio | raggioX+raggioZ, fattore?, rilievo? }]   nodi: più duri, sporgono e frenano
    zone: [],          // [{ tipo:'usura'|'macchia', x, z, raggio | raggioX+raggioZ, fattore?, rilievo? }]
    scanalature: [],   // [{ tipo:'longitudinale', x, zDa, zA, larghezza, profondita }]
                       // [{ tipo:'trasversale',   z, xDa, xA, larghezza, profondita }]
  }),
  tappo: Object.freeze({
    // tappo corona standard (26 mm, banda stagnata) come in tappi.js
    massa: 0.0023,       // kg
    raggio: 0.016,       // m (diametro esterno ai denti ~32 mm)
    altezza: 0.006,      // m
    attrito: 0.35,       // attrito dinamico acciaio su legno verniciato
    restituzione: 0.45,  // urti tappo-tappo (lamiera sottile, si deforma un po')
  }),
  elastico: Object.freeze({
    rigidezza: 7.2,          // N/m (= durezza 3, Medio)
    allungamentoMax: 0.20,   // m, a forza = 1
    massaEffettiva: 0.004,   // kg, parte dell'elastico che accelera col tappo
    rendimento: 0.8,         // frazione dell'energia elastica che va al moto
  }),
  simulazione: Object.freeze({
    dt: 1 / 480,             // s, passo fisso
    velocitaArresto: 0.005,  // m/s, sotto questa il tappo si ferma
    tempoMax: 20,            // s, limite di sicurezza per simulaFinoAFermo
  }),
});

// Cinque durezze di elastico. Più duro = più potenza ma tensione più sensibile
// (lo stesso errore di dito sposta di più il punto d'arrivo). Il medio (3) è il default.
export const DUREZZE_ELASTICO = Object.freeze([
  // Tarate sulla tavola da 3 m: anche il tappo più pesante di tappi.js arriva al muro col Morbido,
  // su tutti i legni (sul pino quasi a fondo corsa).
  Object.freeze({ id: 1, nome: 'Morbido',    rigidezza: 6.2 }),
  Object.freeze({ id: 2, nome: 'Leggero',    rigidezza: 6.7 }),
  Object.freeze({ id: 3, nome: 'Medio',      rigidezza: 7.2 }),
  Object.freeze({ id: 4, nome: 'Duro',       rigidezza: 8.4 }),
  Object.freeze({ id: 5, nome: 'Durissimo',  rigidezza: 10.0 }),
]);

export function durezzaElastico(id) {
  const d = DUREZZE_ELASTICO.find(e => e.id === Number(id));
  if (!d) throw new Error(`Durezza elastico sconosciuta: ${id}`);
  return d;
}

// Essenze della tavola: l'attrito del tappo viene moltiplicato per `fattore`.
// Un legno duro e liscio fa scivolare di più, uno tenero e poroso frena.
export const LEGNI = Object.freeze([
  Object.freeze({ id: 'acero',    nome: 'Acero',    fattore: 0.88 }),
  Object.freeze({ id: 'ciliegio', nome: 'Ciliegio', fattore: 0.94 }),
  Object.freeze({ id: 'faggio',   nome: 'Faggio',   fattore: 1.00 }),
  Object.freeze({ id: 'noce',     nome: 'Noce',     fattore: 1.04 }),
  Object.freeze({ id: 'rovere',   nome: 'Rovere',   fattore: 1.10 }),
  Object.freeze({ id: 'pino',     nome: 'Pino',     fattore: 1.18 }),
]);

// Materiali speciali dei campi (premi e sblocchi). Stessa forma dei LEGNI più:
// restituzioneSponde (le sponde sono dello stesso materiale), suono (per gli eventi) e famiglia.
// Il legno marcio ha fattore basso (1,08) perché frenano soprattutto i suoi molti nodi e scanalature.
// I fattori restano fra 0,5 e 1,12 così ogni tappo, con ogni elastico, arriva al muro
// e nessun campo è ingiocabile ("attenzione alla fisica").
export const MATERIALI_SPECIALI = Object.freeze([
  Object.freeze({ id: 'rame',     nome: 'Rame',              famiglia: 'metallo',  fattore: 0.80, restituzioneSponde: 0.55, suono: 'rame' }),
  Object.freeze({ id: 'oro',      nome: 'Oro',               famiglia: 'metallo',  fattore: 0.70, restituzioneSponde: 0.50, suono: 'oro' }),
  Object.freeze({ id: 'latta',    nome: 'Latta',             famiglia: 'metallo',  fattore: 0.90, restituzioneSponde: 0.50, suono: 'latta' }),
  Object.freeze({ id: 'rovinato', nome: 'Legno marcio',      famiglia: 'legno',    fattore: 1.08, restituzioneSponde: 0.30, suono: 'legno' }),
  Object.freeze({ id: 'marmo',    nome: 'Marmo',             famiglia: 'pietra',   fattore: 0.65, restituzioneSponde: 0.60, suono: 'pietra' }),
  Object.freeze({ id: 'vetro',    nome: 'Vetro',             famiglia: 'vetro',    fattore: 0.55, restituzioneSponde: 0.60, suono: 'vetro' }),
  Object.freeze({ id: 'ghiaccio', nome: 'Ghiaccio',          famiglia: 'ghiaccio', fattore: 0.50, restituzioneSponde: 0.40, suono: 'ghiaccio' }),
  Object.freeze({ id: 'feltro',   nome: 'Panno da biliardo', famiglia: 'tessuto',  fattore: 1.12, restituzioneSponde: 0.70, suono: 'panno' }),
]);
// Tutte le superfici: i legni normali (sponde 0,45, suono legno) e i materiali speciali.
export const MATERIALI = Object.freeze([
  ...LEGNI.map(l => Object.freeze({ ...l, famiglia: 'legno', restituzioneSponde: 0.45, suono: 'legno' })),
  ...MATERIALI_SPECIALI,
]);

// Superficie della tavola per id (legno o materiale speciale); faggio se l'id è sconosciuto.
export function legno(id) {
  return MATERIALI.find(l => l.id === id) ?? MATERIALI.find(l => l.id === 'faggio');
}
export const materiale = legno;

const idSuperficie = P => P.materiale ?? P.legno;
// Materiale degli eventi sonori su tavola e sponde: 'metallo-legno', 'metallo-rame', ...
const suonoTavola = (P, t) => `${t?.ostacolo ? 'sughero' : 'metallo'}-${legno(idSuperficie(P)).suono}`;
const restSponde = P => P.restituzioneSponde ?? legno(idSuperficie(P)).restituzioneSponde;

// Bottiglie-ostacolo: al massimo 3. Bottiglia di birra da 33 cl: Ø 60 mm, alta 23 cm (come ambiente.js, amb.ostacoli.raggio), ~200 g vuota.
// Contro un tappo di 2,3 g (87 volte più leggero) la bottiglia riceve al massimo ~0,1 m/s e l'attrito
// col piano la ferma in ~1 mm, quindi per la fisica è un cilindro fermo; `spinta` nell'evento dice
// quanto la farebbe tremare. Urto acciaio-vetro: restituzione 0,55 e attrito 0,2 sul colpo di striscio.
export const MAX_OSTACOLI = 3;
export const BOTTIGLIA_DEFAULT = Object.freeze({ tipo: 'birra33', raggio: 0.030, altezza: 0.230, massa: 0.2, restituzione: 0.55, attrito: 0.2 });
// Tipi di bottiglia (vetro, vuote), misure reali: raggio della base, altezza, massa.
// Tutte molto più pesanti del tappo: restano ferme. Cambiano il bersaglio (diametro),
// il suono (più grande e pesante = "clink" più grave) e quanto tremano (spinta ∝ 1/massa).
export const TIPI_BOTTIGLIA = Object.freeze([
  Object.freeze({ tipo: 'birra33',  nome: 'Birra 33 cl',          bevanda: 'birra', raggio: 0.030,  altezza: 0.230, massa: 0.200 }),
  Object.freeze({ tipo: 'birra25',  nome: 'Birra 25 cl',          bevanda: 'birra', raggio: 0.0285, altezza: 0.195, massa: 0.160 }),
  Object.freeze({ tipo: 'steinie',  nome: 'Birra 33 cl bassa',    bevanda: 'birra', raggio: 0.032,  altezza: 0.165, massa: 0.230 }),
  Object.freeze({ tipo: 'birra66',  nome: 'Birra 66 cl',          bevanda: 'birra', raggio: 0.0365, altezza: 0.290, massa: 0.380 }),
  Object.freeze({ tipo: 'cola20',   nome: 'Cola 20 cl', bevanda: 'cola', raggio: 0.026,  altezza: 0.185, massa: 0.250 }),
  Object.freeze({ tipo: 'cola33',   nome: 'Cola 33 cl', bevanda: 'cola', raggio: 0.0305, altezza: 0.215, massa: 0.320 }),
]);
export function tipoBottiglia(tipo) { return TIPI_BOTTIGLIA.find(b => b.tipo === tipo) ?? null; }

// Tappo di spumante in sughero, già stappato (a fungo), appoggiato in piedi sulla testa:
// testa Ø 30 mm, alto 40 mm, 8 g (3,5 volte il tappo corona). È MOBILE: colpito scivola e gira.
// Sughero su legno: attrito alto (0,45); acciaio su sughero: urto molto smorzato (0,3).
export const SUGHERO_DEFAULT = Object.freeze({ categoria: 'sughero', tipo: 'spumante', raggio: 0.015, altezza: 0.040,
  massa: 0.008, attrito: 0.45, restituzione: 0.3 });
// Avvallamento: catino dolce nel piano (profilo liscio), fermo. Raggio 6–15 cm, profondo 1–3 mm.
export const AVVALLAMENTO_DEFAULT = Object.freeze({ categoria: 'avvallamento', raggio: 0.10, profondita: 0.002 });
export const CATEGORIE_OSTACOLO = Object.freeze(['bottiglia', 'sughero', 'avvallamento']);

function categoriaDi(o) {
  if (o.categoria) return o.categoria;
  if (o.tipo === 'sughero' || o.tipo === 'spumante') return 'sughero';
  if (o.tipo === 'avvallamento' || o.tipo === 'buca') return 'avvallamento';
  return 'bottiglia';
}

// Una sola lista di oggetti (max 3 in tutto): bottiglie, sugheri, avvallamenti.
function normalizzaOstacoli(lista) {
  const l = (lista || []).filter(o => o && o.attivo !== false);
  if (l.length > MAX_OSTACOLI) throw new Error(`Al massimo ${MAX_OSTACOLI} ostacoli (ricevuti ${l.length})`);
  // precedenza: misure passate (dall'ambiente/gameplay) > tipo del catalogo > default
  return l.map((o, i) => {
    const c = categoriaDi(o);
    const base = c === 'sughero' ? SUGHERO_DEFAULT : c === 'avvallamento' ? AVVALLAMENTO_DEFAULT
      : { ...BOTTIGLIA_DEFAULT, ...(tipoBottiglia(o.tipo) || {}) };
    return { ...base, ...o, categoria: c, id: o.id ?? `${c}${i + 1}` };
  });
}
const bottiglie = P => (P.ostacoli || []).filter(o => categoriaDi(o) === 'bottiglia');
// avvallamenti: quelli della lista oggetti più quelli della tavola (amb.irregolarita.avvallamenti), senza doppioni per id
const avvallamenti = P => {
  const l = (P.ostacoli || []).filter(o => categoriaDi(o) === 'avvallamento');
  const ids = new Set(l.map(o => o.id));
  for (const a of P.avvallamenti || []) if (a.id == null || !ids.has(a.id)) l.push(a);
  return l;
};
// un corpo "neutro" (sughero, o neutro: true dei bot) si muove come un tappo ma non conta nei punti
const neutro = t => !!(t.ostacolo || t.neutro);

// I sugheri sono corpi mobili in mondo.tappi (ostacolo: true, id = id dell'ostacolo).
// Crea quelli che mancano (anche in un mondo dei bot che ha solo copiato pista.ostacoli) e toglie quelli in più.
export function sincronizzaMobili(mondo) {
  const sug = (mondo.pista.ostacoli || []).filter(o => categoriaDi(o) === 'sughero');
  const ids = new Set(sug.map(o => o.id));
  mondo.tappi = mondo.tappi.filter(t => !t.ostacolo || ids.has(t.id));
  for (const o of sug) {
    if (mondo.tappi.some(t => t.id === o.id)) continue;
    const c = { ...SUGHERO_DEFAULT, ...o };
    const t = aggiungiTappo(mondo, { id: o.id, x: o.x, z: o.z, raggio: c.raggio, massa: c.massa, attrito: c.attrito,
      restituzione: c.restituzione, altezza: c.altezza, ostacolo: true, tipo: c.tipo, stato: 'fermo' });
    t.y = altezzaTavola(mondo.pista, t.x, t.z, t.raggio);
  }
}

// Valori di default delle irregolarità, se ambiente.js non li indica.
export const IRREGOLARITA_DEFAULT = Object.freeze({
  nodo:    Object.freeze({ fattore: 1.3,  rilievo: 0.00025 }),  // il nodo è più duro: si consuma meno e sporge
  usura:   Object.freeze({ fattore: 0.9,  rilievo: -0.0003 }),  // corsia lucidata e un po' incavata dai lanci
  macchia: Object.freeze({ fattore: 1.15, rilievo: 0.00005 }),  // birra secca, sporco: appiccica
});

// q = distanza normalizzata al quadrato dal centro di un'ellisse (< 1 = dentro)
// allarga = quanto il tappo "sente" oltre il bordo (il suo raggio: lo tocca col bordo, non col centro).
function qEllisse(e, x, z, allarga = 0) {
  const rx = (e.raggioX ?? e.raggio) + allarga, rz = (e.raggioZ ?? e.raggio) + allarga;
  const dx = (x - e.x) / rx, dz = (z - e.z) / rz;
  return dx * dx + dz * dz;
}
const difetto = e => IRREGOLARITA_DEFAULT[e.tipo === 'macchia' ? 'macchia' : e.tipo === 'usura' ? 'usura' : 'nodo'];

// Fattore di attrito della tavola nel punto (x, z): essenza × nodi × zone (usura, macchie).
export function fattoreAttrito(pista, x, z, raggio = 0) {
  let f = legno(idSuperficie(pista)).fattore;
  for (const n of pista.nodi || []) {
    const q = qEllisse(n, x, z, raggio * 0.7);
    if (q < 1) f *= 1 + ((n.fattore ?? IRREGOLARITA_DEFAULT.nodo.fattore) - 1) * Math.min(1, 2 * (1 - q));
  }
  for (const zn of pista.zone || []) {
    const q = qEllisse(zn, x, z);
    if (q < 1) f *= 1 + ((zn.fattore ?? difetto(zn).fattore) - 1) * (1 - q); // bordi sfumati
  }
  return f;
}

// Altezza (m) della superficie sentita dal tappo nel punto (x, z), attorno a y = 0.
// Il tappo (Ø 32 mm) fa da ponte sulle scanalature strette: ne sente un avvallamento
// largo quanto il proprio raggio e meno profondo, ma il bordo ci batte quando le attraversa.
export function altezzaTavola(pista, x, z, raggio = PARAMETRI_DEFAULT.tappo.raggio) {
  let h = 0;
  for (const n of pista.nodi || []) {
    const q = qEllisse(n, x, z, raggio * 0.7);
    if (q < 1) h += (n.rilievo ?? IRREGOLARITA_DEFAULT.nodo.rilievo) * (1 - q) * (1 - q);
  }
  for (const zn of pista.zone || []) {
    const q = qEllisse(zn, x, z);
    if (q < 1) h += (zn.rilievo ?? difetto(zn).rilievo) * (1 - q) * (1 - q);
  }
  for (const a of avvallamenti(pista)) {
    const q = qEllisse(a, x, z);
    if (q < 1) h -= (a.profondita ?? AVVALLAMENTO_DEFAULT.profondita) * (1 - q) * (1 - q);
  }
  for (const s of pista.scanalature || []) {
    const lon = s.tipo === 'longitudinale';
    const u = lon ? x - s.x : z - s.z;          // distanza trasversale dalla scanalatura
    const w = lon ? z : x;                      // posizione lungo la scanalatura
    const da = lon ? s.zDa : s.xDa, a = lon ? s.zA : s.xA;
    if (da != null && (w < Math.min(da, a) || w > Math.max(da, a))) continue;
    const semi = s.larghezza / 2 + raggio;
    if (Math.abs(u) >= semi) continue;
    const prof = s.profondita * Math.min(1, s.larghezza / (2 * raggio));
    h -= prof * 0.5 * (1 + Math.cos(Math.PI * u / semi));
  }
  return h;
}

// Pendenza della superficie (dh/dx, dh/dz), per differenze centrate.
export function pendenzaTavola(pista, x, z, raggio) {
  const e = 0.002;
  return {
    gx: (altezzaTavola(pista, x + e, z, raggio) - altezzaTavola(pista, x - e, z, raggio)) / (2 * e),
    gz: (altezzaTavola(pista, x, z + e, raggio) - altezzaTavola(pista, x, z - e, raggio)) / (2 * e),
  };
}

const haIrregolarita = P => (P.nodi?.length || P.zone?.length || P.scanalature?.length || avvallamenti(P).length) > 0;

// Scanalature attraversate dal bordo anteriore del tappo fra due posizioni.
function scanalatureAttraversate(P, t, x0, z0, x1, z1) {
  const out = [];
  for (const s of P.scanalature || []) {
    const lon = s.tipo === 'longitudinale';
    const c0 = lon ? x0 - s.x : z0 - s.z, c1 = lon ? x1 - s.x : z1 - s.z;
    const vPerp = lon ? t.vx : t.vz;
    const bordo = Math.sign(vPerp) * t.raggio;     // il bordo che arriva per primo
    if (!vPerp || Math.sign(c0 + bordo) === Math.sign(c1 + bordo)) continue;
    const w = lon ? z1 : x1, da = lon ? s.zDa : s.xDa, a = lon ? s.zA : s.xA;
    if (da != null && (w < Math.min(da, a) - t.raggio || w > Math.max(da, a) + t.raggio)) continue;
    out.push({ s, lon, vPerp });
  }
  return out;
}

// ---------------------------------------------------------------- mondo

export function creaMondo(opzioni = {}) {
  const P = PARAMETRI_DEFAULT;
  return {
    pista: { ...P.pista, ...(opzioni.pista || {}) },
    elastico: { ...P.elastico, ...(opzioni.elastico || {}) },
    simulazione: { ...P.simulazione, ...(opzioni.simulazione || {}) },
    tappoBase: { ...P.tappo, ...(opzioni.tappo || {}) },
    tappi: [],
    tempo: 0,
  };
}

// Aggiunge un tappo fermo. dati: { id, x, z, massa, raggio, attrito, restituzione, ... }
// Campi extra (giocatore, colore, ecc.) vengono conservati.
export function aggiungiTappo(mondo, dati = {}) {
  const t = {
    ...mondo.tappoBase,
    ...dati,
    id: dati.id ?? `tappo${mondo.tappi.length + 1}`,
    x: dati.x ?? 0,
    y: 0,                    // m, base del tappo (0 = appoggiato; < 0 solo se cade fuori)
    vy: 0,
    z: dati.z ?? -1,         // di default fuori pista, prima della linea di lancio
    vx: 0, vz: 0,
    inAria: false,           // true durante un piccolo sobbalzo (niente attrito)
    wSup: 0,                 // velocità verticale della superficie sotto il tappo (interno)
    rotazione: 0,            // rad attorno a Y (solo per la grafica)
    omega: 0,                // rad/s attorno a Y
    stato: dati.stato ?? 'attesa', // 'attesa' | 'inMovimento' | 'fermo' | 'fuori'
  };
  if (mondo.tappi.some(o => o.id === t.id)) throw new Error(`Tappo duplicato: ${t.id}`);
  mondo.tappi.push(t);
  return t;
}

export function trovaTappo(mondo, id) {
  const t = mondo.tappi.find(o => o.id === id);
  if (!t) throw new Error(`Tappo non trovato: ${id}`);
  return t;
}

export function rimuoviTappo(mondo, id) {
  mondo.tappi = mondo.tappi.filter(o => o.id !== id);
}

// Copia profonda: i bot la usano per provare tiri senza toccare la partita.
export function clonaMondo(mondo) {
  return {
    ...mondo,
    pista: { ...mondo.pista, nodi: (mondo.pista.nodi || []).map(n => ({ ...n })),
      zone: (mondo.pista.zone || []).map(n => ({ ...n })), avvallamenti: (mondo.pista.avvallamenti || []).map(n => ({ ...n })), scanalature: (mondo.pista.scanalature || []).map(n => ({ ...n })),
      ostacoli: (mondo.pista.ostacoli || []).map(n => ({ ...n })) },
    elastico: { ...mondo.elastico },
    simulazione: { ...mondo.simulazione },
    tappoBase: { ...mondo.tappoBase },
    tappi: mondo.tappi.map(t => ({ ...t })),
  };
}

// ---------------------------------------------------------------- elastico e lancio

const limita = (v, a, b) => Math.min(b, Math.max(a, v));

// tiro: { forza: 0..1, angolo: rad (0 = dritto verso +Z, positivo verso +X),
//         x: posizione laterale di partenza (m), effetto: -1..1 (rotazione, solo estetica) }
export function normalizzaTiro(mondo, tappo, tiro = {}) {
  const meta = mondo.pista.larghezza / 2 - tappo.raggio;
  return {
    forza: limita(tiro.forza ?? tiro.tensione ?? 0.5, 0, 1),
    angolo: limita(tiro.angolo ?? 0, -Math.PI / 3, Math.PI / 3),
    x: limita(tiro.x ?? 0, -meta, meta),
    effetto: limita(tiro.effetto ?? 0, -1, 1),
    durezza: tiro.durezza ?? tappo.durezza ?? null, // 1..5, null = elastico del mondo
  };
}

// Velocità di uscita dall'elastico (m/s), da bilancio energetico:
// ½·k·d²·η = ½·(m + m_el)·v²
// durezza (1..5) facoltativa: se manca usa quella del tappo, poi l'elastico del mondo.
export function rigidezzaElastico(mondo, tappo, durezza) {
  const id = durezza ?? tappo?.durezza;
  return id == null ? mondo.elastico.rigidezza : durezzaElastico(id).rigidezza;
}

export function velocitaLancio(mondo, tappo, forza, durezza) {
  const e = mondo.elastico;
  const d = limita(forza, 0, 1) * e.allungamentoMax;
  const k = rigidezzaElastico(mondo, tappo, durezza);
  return d * Math.sqrt((e.rendimento * k) / (tappo.massa + e.massaEffettiva));
}

// Stato dell'elastico teso, per disegnarlo: punto in cui si trova il tappo trattenuto
// (dietro la linea di lancio) e i due ancoraggi ai lati.
export function statoElastico(mondo, idTappo, tiro) {
  const t = trovaTappo(mondo, idTappo);
  const n = normalizzaTiro(mondo, t, tiro);
  const d = n.forza * mondo.elastico.allungamentoMax;
  const apertura = 0.14; // m, metà distanza fra i pali dell'elastico (ambiente.md)
  const ca = Math.cos(n.angolo), sa = Math.sin(n.angolo);
  return {
    allungamento: d,
    energia: 0.5 * rigidezzaElastico(mondo, t, n.durezza) * d * d,
    tappo: { x: n.x - sa * d, z: -ca * d },
    ancoraggi: [
      { x: n.x - ca * apertura, z: sa * apertura },
      { x: n.x + ca * apertura, z: -sa * apertura },
    ],
    velocitaUscita: velocitaLancio(mondo, t, n.forza, n.durezza),
  };
}

// Mette il tappo sulla linea di lancio e gli dà la velocità. Restituisce il tiro normalizzato.
export function lancia(mondo, idTappo, tiro) {
  sincronizzaMobili(mondo);
  const t = trovaTappo(mondo, idTappo);
  const n = normalizzaTiro(mondo, t, tiro);
  const v = velocitaLancio(mondo, t, n.forza, n.durezza);
  t.x = n.x;
  t.z = 0;
  t.vx = v * Math.sin(n.angolo);
  t.vz = v * Math.cos(n.angolo);
  t.omega = n.effetto * 40; // rad/s
  t.stato = v > mondo.simulazione.velocitaArresto ? 'inMovimento' : 'fermo';
  return { ...n, velocita: v, intensita: intensita(v, 7) }; // intensita: per lo schiocco dell'elastico
}

// ---------------------------------------------------------------- passo di simulazione

export function restituzioneMuro(pista, v) {
  const v0 = pista.velocitaRimbalzoMuro ?? 0;
  return pista.restituzioneMuro * (v0 > 0 ? (v * v) / (v * v + v0 * v0) : 1);
}

// Intensità sonora 0..1 da una velocità d'impatto (m/s).
const intensita = (v, vRif = 4) => Math.min(1, Math.abs(v) / vRif);

const inPista = t => t.stato === 'inMovimento' || t.stato === 'fermo';

// Avanza di un passo (di default il dt fisso). Restituisce gli eventi del passo:
// { tipo: 'urtoTappi', a, b, impulso } | { tipo: 'urtoSponda', id, lato, velocita }
// { tipo: 'urtoMuro', id, velocita } | { tipo: 'fermo', id } | { tipo: 'fuori', id }
export function passo(mondo, dt = mondo.simulazione.dt) {
  const eventi = [];
  const S = mondo.simulazione, P = mondo.pista;
  const metaL = P.larghezza / 2;

  // 0. tappi usciti di lato: cadono (solo per la grafica, non contano più)
  for (const t of mondo.tappi) {
    if (t.stato !== 'fuori' || t.y < -1) continue;
    t.vy -= G * dt; t.x += t.vx * dt; t.z += t.vz * dt; t.y += t.vy * dt;
  }

  // 1. attrito, pendenze, sobbalzi e moto
  const irr = haIrregolarita(P);
  for (const t of mondo.tappi) {
    if (t.stato !== 'inMovimento') continue;
    const pend = irr ? pendenzaTavola(P, t.x, t.z, t.raggio) : { gx: 0, gz: 0 };
    if (!t.inAria) {
      // la pendenza spinge il tappo (deviazioni sui nodi, guida nelle fughe e nella corsia consumata)
      t.vx -= G * pend.gx * dt; t.vz -= G * pend.gz * dt;
      const v = Math.hypot(t.vx, t.vz);
      const dv = t.attrito * fattoreAttrito(P, t.x, t.z, t.raggio) * G * dt;
      if (v <= dv) { t.vx = 0; t.vz = 0; }
      else { const f = (v - dv) / v; t.vx *= f; t.vz *= f; }
      // decollo: se la superficie "scende" più in fretta di quanto la gravità tiri giù il tappo
      const w = t.vx * pend.gx + t.vz * pend.gz;
      if (irr && (t.wSup - w) > G * dt * 1.0001 && t.wSup > 0) {
        t.inAria = true; t.vy = t.wSup;
      }
      t.wSup = w;
    } else {
      t.vy -= G * dt;
    }
    const x0 = t.x, z0 = t.z;
    t.x += t.vx * dt;
    t.z += t.vz * dt;
    if (irr) {
      // il bordo che batte su una scanalatura presa di traverso: perde un po' di velocità e saltella
      if (!t.inAria) for (const { s, lon, vPerp } of scanalatureAttraversate(P, t, x0, z0, t.x, t.z)) {
        const k = Math.min(1, s.profondita / 0.0015) * Math.min(1, s.larghezza / 0.003);
        const perdita = 0.06 * k;                       // frazione della componente di traverso
        if (lon) t.vx *= 1 - perdita; else t.vz *= 1 - perdita;
        const salto = 0.05 * k * Math.abs(vPerp);       // m/s verso l'alto
        if (salto > 0.03) { t.inAria = true; t.vy = Math.max(t.vy || 0, salto); }
        eventi.push({ tipo: 'scanalatura', id: t.id, direzione: s.tipo, velocita: Math.abs(vPerp),
          intensita: intensita(vPerp * k, 5), materiale: suonoTavola(P), x: t.x, z: t.z });
      }
      const h = altezzaTavola(P, t.x, t.z, t.raggio);
      if (t.inAria) {
        t.y += t.vy * dt;
        if (t.y <= h) {
          const imp = -t.vy;
          t.y = h;
          if (imp > 0.06) {
            t.vy = imp * 0.3;                            // rimbalzino sul legno
            // l'atterraggio frena: attrito durante l'urto verticale
            const v = Math.hypot(t.vx, t.vz), dv = Math.min(v, t.attrito * imp * 1.3);
            if (v > 0) { t.vx *= (v - dv) / v; t.vz *= (v - dv) / v; }
            eventi.push({ tipo: 'sobbalzo', id: t.id, velocita: imp, intensita: intensita(imp, 0.6), materiale: suonoTavola(P), x: t.x, z: t.z });
          } else { t.inAria = false; t.vy = 0; t.wSup = 0; }
        }
      } else t.y = h;
      // inclinazione del tappo che segue la tavola (solo grafica)
      t.inclX = -Math.atan(pend.gz); t.inclZ = Math.atan(pend.gx);
    }
    // rotazione: decade anch'essa per attrito (estetica)
    const dw = 30 * t.attrito * G * dt;
    t.omega = Math.abs(t.omega) <= dw ? 0 : t.omega - Math.sign(t.omega) * dw;
    t.rotazione += t.omega * dt;
  }

  // 2. sponde e muro
  for (const t of mondo.tappi) {
    if (t.stato !== 'inMovimento') continue;
    if (P.sponde === 'rimbalzo') {
      if (t.x > metaL - t.raggio && t.vx > 0) {
        eventi.push({ tipo: 'urtoSponda', id: t.id, lato: 'destra', velocita: t.vx, intensita: intensita(t.vx), materiale: suonoTavola(P, t) });
        t.x = metaL - t.raggio; t.vx = -t.vx * restSponde(P);
      } else if (t.x < -metaL + t.raggio && t.vx < 0) {
        eventi.push({ tipo: 'urtoSponda', id: t.id, lato: 'sinistra', velocita: -t.vx, intensita: intensita(t.vx), materiale: suonoTavola(P, t) });
        t.x = -metaL + t.raggio; t.vx = -t.vx * restSponde(P);
      }
    } else if (Math.abs(t.x) > metaL) {
      t.stato = 'fuori';
      eventi.push({ tipo: 'fuori', id: t.id });
      continue;
    }
    const zMin = (P.zFondo ?? -Infinity) + t.raggio;
    if (t.z < zMin && t.vz < 0) {
      eventi.push({ tipo: 'urtoSponda', id: t.id, lato: 'fondo', velocita: -t.vz, intensita: intensita(t.vz), materiale: suonoTavola(P, t) });
      t.z = zMin; t.vz = -t.vz * restSponde(P);
    }
    const zMax = P.lunghezza - t.raggio;
    if (t.z > zMax && t.vz > 0) {
      eventi.push({ tipo: 'urtoMuro', id: t.id, velocita: t.vz, intensita: intensita(t.vz), materiale: `${t.ostacolo ? 'sughero' : 'metallo'}-${P.materialeMuro}` });
      t.z = zMax; t.vz = -t.vz * restituzioneMuro(P, t.vz);
    }
  }

  // 2b. bottiglie-ostacolo (cilindri fermi di vetro); le urtano tappi e sugheri
  for (const o of bottiglie(P)) {
    for (const t of mondo.tappi) {
      if (t.stato !== 'inMovimento') continue;
      const ro = o.raggio ?? BOTTIGLIA_DEFAULT.raggio;
      const dx = t.x - o.x, dz = t.z - o.z, rr = t.raggio + ro;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-9, nx = d2 ? dx / d : 0, nz = d2 ? dz / d : -1;
      t.x = o.x + nx * rr; t.z = o.z + nz * rr;
      const vn = t.vx * nx + t.vz * nz;
      if (vn >= 0) continue;
      const e = Math.min(o.restituzione ?? BOTTIGLIA_DEFAULT.restituzione, t.restituzione ?? 1);
      const mu = o.attrito ?? BOTTIGLIA_DEFAULT.attrito;
      // componente tangenziale (colpo di striscio): l'attrito sul vetro la riduce e fa girare il tappo
      const tx = -nz, tz = nx, vt = t.vx * tx + t.vz * tz;
      const dvt = Math.min(Math.abs(vt), mu * (1 + e) * -vn) * Math.sign(vt);
      t.vx += -(1 + e) * vn * nx - dvt * tx;
      t.vz += -(1 + e) * vn * nz - dvt * tz;
      t.omega += dvt / t.raggio;
      const mB = o.massa ?? BOTTIGLIA_DEFAULT.massa;
      eventi.push({ tipo: 'urtoOstacolo', categoria: 'bottiglia', a: t.id, id: t.id, ostacolo: o.id, daOstacolo: neutro(t),
        velocita: -vn, intensita: intensita(vn, 3.5),
        striscio: Math.abs(vt), spinta: (t.massa * (1 + e) * -vn) / mB, direzione: { x: -nx, z: -nz },
        tipoBottiglia: o.tipo, raggioBottiglia: ro, altezzaBottiglia: o.altezza ?? null, massaBottiglia: mB,
        // tono: 1 = bottiglia da 33 cl; < 1 più grave (più grande/pesante), > 1 più acuto
        tono: Math.sqrt(BOTTIGLIA_DEFAULT.massa / mB) * (BOTTIGLIA_DEFAULT.raggio / ro),
        materiale: `${t.ostacolo ? 'sughero' : 'metallo'}-vetro`, x: t.x, z: t.z });
    }
  }

  // 3. urti fra tappi (cerchi nel piano XZ), in ordine fisso → deterministico
  const att = mondo.tappi.filter(inPista);
  for (let i = 0; i < att.length; i++) {
    for (let j = i + 1; j < att.length; j++) {
      const a = att[i], b = att[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const rr = a.raggio + b.raggio;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-9;
      const nx = d2 ? dx / d : 0, nz = d2 ? dz / d : 1;
      const ia = 1 / a.massa, ib = 1 / b.massa;
      // separa le compenetrazioni in proporzione all'inverso delle masse
      const pen = rr - d;
      a.x -= nx * pen * ia / (ia + ib); a.z -= nz * pen * ia / (ia + ib);
      b.x += nx * pen * ib / (ia + ib); b.z += nz * pen * ib / (ia + ib);
      const vrel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (vrel >= 0) continue; // già in allontanamento
      const e = Math.min(a.restituzione, b.restituzione);
      const J = -(1 + e) * vrel / (ia + ib);
      a.vx -= J * nx * ia; a.vz -= J * nz * ia;
      b.vx += J * nx * ib; b.vz += J * nz * ib;
      // un po' di rotazione dall'urto (estetica)
      const tang = (b.vx - a.vx) * -nz + (b.vz - a.vz) * nx;
      a.omega += tang / a.raggio * 0.1; b.omega -= tang / b.raggio * 0.1;
      for (const t of [a, b]) if (Math.hypot(t.vx, t.vz) > S.velocitaArresto) t.stato = 'inMovimento';
      const xm = (a.x + b.x) / 2, zm = (a.z + b.z) / 2;
      if (a.ostacolo || b.ostacolo) {
        // tappo (o sughero) contro sughero: colpo sordo; spinta = velocità presa dal sughero
        const [tap, sug] = b.ostacolo && !a.ostacolo ? [a, b] : [b.ostacolo ? a : b, b.ostacolo ? b : a];
        const vs = Math.hypot(sug.vx, sug.vz);
        eventi.push({ tipo: 'urtoOstacolo', categoria: 'sughero', a: tap.id, id: tap.id, ostacolo: sug.id, daOstacolo: !!tap.ostacolo,
          velocita: -vrel, intensita: intensita(vrel, 3), impulso: J, spinta: vs,
          direzione: vs ? { x: sug.vx / vs, z: sug.vz / vs } : { x: 0, z: 0 },
          // tono: 1 = sughero da spumante standard (8 g); i sugheri più grandi suonano più gravi
          tono: Math.sqrt(SUGHERO_DEFAULT.massa / sug.massa),
          materiale: tap.ostacolo ? 'sughero-sughero' : 'metallo-sughero', x: xm, z: zm });
      } else {
        eventi.push({ tipo: 'urtoTappi', a: a.id, b: b.id, impulso: J, velocita: -vrel, intensita: intensita(vrel), materiale: 'metallo-metallo', x: xm, z: zm });
      }
    }
  }

  // 4. arresto
  for (const t of mondo.tappi) {
    if (t.stato === 'inMovimento' && !t.inAria && Math.hypot(t.vx, t.vz) < S.velocitaArresto) {
      t.vx = 0; t.vz = 0; t.stato = 'fermo'; t.wSup = 0;
      eventi.push({ tipo: 'fermo', id: t.id });
    }
  }

  mondo.tempo += dt;
  return eventi;
}

export function inMovimento(mondo) {
  return mondo.tappi.some(t => t.stato === 'inMovimento');
}

// Avanza finché tutto è fermo. Con registra: true restituisce anche la traiettoria
// (un campione ogni `ogniPassi` passi, di tutti i tappi).
export function simulaFinoAFermo(mondo, { registra = false, ogniPassi = 8, tempoMax } = {}) {
  const limite = mondo.tempo + (tempoMax ?? mondo.simulazione.tempoMax);
  const eventi = [], traiettoria = [];
  let n = 0;
  while (inMovimento(mondo) && mondo.tempo < limite) {
    const ev = passo(mondo);
    for (const e of ev) eventi.push({ ...e, tempo: mondo.tempo });
    if (registra && n++ % ogniPassi === 0) traiettoria.push(istantanea(mondo));
  }
  if (registra) traiettoria.push(istantanea(mondo));
  return { tempo: mondo.tempo, eventi, traiettoria };
}

export function istantanea(mondo) {
  return {
    tempo: mondo.tempo,
    tappi: mondo.tappi.map(t => ({ id: t.id, x: t.x, y: t.y, z: t.z, rotazione: t.rotazione, stato: t.stato })),
  };
}

// ---------------------------------------------------------------- misure

// Distanza fra il bordo del tappo e la faccia del muro (m). 0 = appoggiato al muro.
// Infinity per un tappo non in pista (in attesa o fuori).
export function distanzaDalMuro(mondo, tappoOId) {
  const t = typeof tappoOId === 'string' ? trovaTappo(mondo, tappoOId) : tappoOId;
  if (!inPista(t) || t.z < 0 || neutro(t)) return Infinity;
  return Math.max(0, mondo.pista.lunghezza - (t.z + t.raggio));
}

// Tappi in pista ordinati dal più vicino al muro: [{ id, distanza, ...campi extra del tappo }]
export function classificaDistanze(mondo) {
  return mondo.tappi
    .filter(t => !neutro(t))
    .map(t => ({ ...t, distanza: distanzaDalMuro(mondo, t) }))
    .sort((a, b) => a.distanza - b.distanza || (a.id < b.id ? -1 : 1));
}

// ---------------------------------------------------------------- aiuti per i bot

// Prova un tiro su una copia del mondo; il mondo originale non cambia.
export function simulaTiro(mondo, idTappo, tiro, opzioni = {}) {
  const copia = clonaMondo(mondo);
  const tiroUsato = lancia(copia, idTappo, tiro);
  const esito = simulaFinoAFermo(copia, opzioni);
  return {
    tiro: tiroUsato,
    mondo: copia,
    distanza: distanzaDalMuro(copia, idTappo),
    classifica: classificaDistanze(copia).map(t => ({ id: t.id, distanza: t.distanza })),
    ...esito,
  };
}

// Forza (0..1) che, senza urti né nodi e tiro dritto, ferma il tappo con il bordo a `distanza` dal muro.
// Formula: v² = 2·μ·g·s. Può restituire > 1 se il bersaglio è irraggiungibile.
export function forzaPerDistanza(mondo, tappo, distanza = 0, durezza) {
  const s = Math.max(0, mondo.pista.lunghezza - tappo.raggio - distanza);
  const v = Math.sqrt(2 * tappo.attrito * legno(idSuperficie(mondo.pista)).fattore * G * s); // nodi esclusi
  const vMax = velocitaLancio(mondo, tappo, 1, durezza);
  return v / vMax;
}

// ---------------------------------------------------------------- interfaccia per gioco.js

// Adattatore con l'interfaccia chiesta in docs/gioco.md. Sponde di default: 'rimbalzo'
// (la persona: le pareti devono reggere il rimbalzo). Un tappo che si ferma con il centro
// prima della linea di lancio (z < 0) è fuori.
const copiaLista = l => (l || []).map(e => ({ ...e }));

export function creaFisica({ zMuro = 3, larghezza = 0.6, sponde = 'rimbalzo', legno: essenza, materiale: mat, nodi, zone, scanalature, ostacoli, avvallamenti: avv, ...altro } = {}) {
  const pista = { ...(altro.pista || {}), lunghezza: zMuro, larghezza, sponde };
  if (essenza ?? mat) pista.legno = essenza ?? mat;
  if (ostacoli) pista.ostacoli = normalizzaOstacoli(ostacoli);
  const conSugheri = !!ostacoli;
  if (nodi) pista.nodi = copiaLista(nodi);
  if (zone) pista.zone = copiaLista(zone);
  if (scanalature) pista.scanalature = copiaLista(scanalature);
  if (avv) pista.avvallamenti = copiaLista(avv);
  const mondo = creaMondo({ ...altro, pista });
  if (conSugheri) sincronizzaMobili(mondo);
  let accumulo = 0;
  const marcaFuoriSeCorti = eventi => {
    for (const e of eventi) if (e.tipo === 'fermo') {
      const t = trovaTappo(mondo, e.id);
      if (t.z < 0 && !neutro(t)) { t.stato = 'fuori'; e.fuori = true; }
    }
    return eventi;
  };
  return {
    mondo, // il mondo "nudo", per bot e strumenti
    aggiungi(id, { raggio, altezza, massa, x = 0, z = -1, attrito, restituzione, ...extra } = {}) {
      const dati = { id, x, z, ...extra };
      if (raggio != null) dati.raggio = raggio;
      if (massa != null) dati.massa = massa;
      if (altezza != null) dati.altezza = altezza;
      if (attrito != null) dati.attrito = attrito;
      if (restituzione != null) dati.restituzione = restituzione;
      return aggiungiTappo(mondo, dati);
    },
    rimuovi(id) { rimuoviTappo(mondo, id); },
    // Elastico di un tappo/giocatore (1..5), cambiabile in qualunque momento della partita.
    // Vale per i lanci successivi; un tiro può anche indicare { durezza } per sé.
    impostaElastico(id, durezza) { durezzaElastico(durezza); trovaTappo(mondo, id).durezza = Number(durezza); },
    durezze: DUREZZE_ELASTICO,
    legni: LEGNI,
    materiali: MATERIALI,
    // Bottiglie-ostacolo (max 3). Tutti i metodi ritornano la lista attuale.
    // Oggetti in pista (max 3 in tutto): { id, categoria: 'bottiglia'|'sughero'|'avvallamento', tipo?, x, z, ... }
    aggiungiOstacolo(id, dati = {}) {
      const altri = mondo.pista.ostacoli.filter(o => o.id !== id);
      mondo.pista.ostacoli = normalizzaOstacoli([...altri, { ...dati, id }]);
      mondo.tappi = mondo.tappi.filter(t => !(t.ostacolo && t.id === id));
      sincronizzaMobili(mondo);
      return this.ostacoli();
    },
    rimuoviOstacolo(id) { mondo.pista.ostacoli = mondo.pista.ostacoli.filter(o => o.id !== id); sincronizzaMobili(mondo); return this.ostacoli(); },
    togliOstacoli() { mondo.pista.ostacoli = []; sincronizzaMobili(mondo); return []; },
    impostaOstacoli(lista) {
      mondo.pista.ostacoli = normalizzaOstacoli(lista);
      mondo.tappi = mondo.tappi.filter(t => !t.ostacolo);
      sincronizzaMobili(mondo);
      return this.ostacoli();
    },
    // Lista attuale; per i sugheri x e z sono la posizione di adesso (dove sono stati spinti).
    ostacoli() {
      return mondo.pista.ostacoli.map(o => {
        const c = mondo.tappi.find(t => t.ostacolo && t.id === o.id);
        return c ? { ...o, x: c.x, z: c.z, xIniziale: o.x, zIniziale: o.z } : { ...o };
      });
    },
    // Posa di un oggetto per la grafica (il sughero si muove; bottiglie e avvallamenti sono fermi).
    statoOstacolo(id) {
      const o = mondo.pista.ostacoli.find(q => q.id === id);
      if (!o) return null;
      const c = mondo.tappi.find(t => t.ostacolo && t.id === id);
      if (!c) return { x: o.x, y: 0, z: o.z, rotX: 0, rotY: 0, rotZ: 0, fermo: true, categoria: o.categoria };
      return { x: c.x, y: c.y, z: c.z, rotX: c.inclX || 0, rotY: c.rotazione, rotZ: c.inclZ || 0, fermo: c.stato !== 'inMovimento',
        inAria: !!c.inAria, categoria: 'sughero' };
    },
    // Rimette i sugheri dove erano stati messi (ad es. a inizio partita o manche, se il gameplay lo vuole).
    ripristinaOstacoli() { mondo.tappi = mondo.tappi.filter(t => !t.ostacolo); sincronizzaMobili(mondo); return this.ostacoli(); },
    // Cambia la tavola (essenza e irregolarità di amb.irregolarita), ad es. dopo amb.impostaLegno.
    impostaTavola({ legno: essenza, materiale: mat, nodi, zone, scanalature, ostacoli, avvallamenti: avv } = {}) {
      if (avv) mondo.pista.avvallamenti = copiaLista(avv);
      if (essenza ?? mat) mondo.pista.legno = essenza ?? mat;
      if (ostacoli) { mondo.pista.ostacoli = normalizzaOstacoli(ostacoli); mondo.tappi = mondo.tappi.filter(t => !t.ostacolo); sincronizzaMobili(mondo); }
      if (nodi) mondo.pista.nodi = copiaLista(nodi);
      if (zone) mondo.pista.zone = copiaLista(zone);
      if (scanalature) mondo.pista.scanalature = copiaLista(scanalature);
    },
    // Aggiunge un tappo già fermo in pista (per ricostruire una situazione, ad es. nei bot).
    posa(id, dati = {}) { const t = this.aggiungi(id, dati); t.stato = t.z < 0 ? 'fuori' : 'fermo'; return t; },
    lancia(id, tiro) { return lancia(mondo, id, tiro); },
    // dt del frame: viene consumato a passi fissi, quindi il risultato non dipende dal frame rate.
    // Ritorna gli eventi avvenuti (urti, arresti, uscite), utili per suoni ed effetti.
    passo(dt) {
      accumulo += Math.min(Math.max(dt, 0), 0.1);
      const eventi = [];
      const h = mondo.simulazione.dt;
      while (accumulo >= h) { accumulo -= h; eventi.push(...marcaFuoriSeCorti(passo(mondo, h))); }
      // un evento continuo per frame per ogni tappo che scivola sulla tavola (fruscio metallo su legno)
      for (const t of mondo.tappi) if (t.stato === 'inMovimento') {
        const v = Math.hypot(t.vx, t.vz);
        eventi.push({ tipo: 'scivolamento', id: t.id, velocita: v, intensita: intensita(v, 6), materiale: suonoTavola(mondo.pista, t), ostacolo: !!t.ostacolo, x: t.x, z: t.z });
      }
      return eventi;
    },
    // Simula subito fino all'arresto (senza grafica).
    completa() { return marcaFuoriSeCorti(simulaFinoAFermo(mondo).eventi); },
    stato(id) {
      const t = trovaTappo(mondo, id);
      return { x: t.x, y: t.y, z: t.z, rotX: t.inclX || 0, rotY: t.rotazione, rotZ: t.inclZ || 0, inAria: !!t.inAria,
        fermo: t.stato !== 'inMovimento', fuori: t.stato === 'fuori',
        distanza: t.stato === 'fuori' ? null : (distanzaDalMuro(mondo, t) === Infinity ? null : distanzaDalMuro(mondo, t)) };
    },
    tuttiFermi() { return !inMovimento(mondo); },
    svuota() { mondo.tappi = mondo.tappi.filter(t => t.ostacolo); mondo.tempo = 0; accumulo = 0; }, // i sugheri restano dove sono
    distanza(id) { const d = distanzaDalMuro(mondo, id); return d === Infinity ? null : d; },
    classifica() { return classificaDistanze(mondo).map(t => ({ id: t.id, distanza: t.distanza === Infinity ? null : t.distanza })); },
    // Prova un tiro senza toccare la partita (per i bot). Applica le stesse regole di "fuori".
    prova(id, tiro) {
      const r = simulaTiro(mondo, id, tiro);
      const t = trovaTappo(r.mondo, id);
      if (t.stato === 'fermo' && t.z < 0) t.stato = 'fuori';
      const d = distanzaDalMuro(r.mondo, t);
      return { ...r, fuori: t.stato === 'fuori', distanza: d === Infinity ? null : d };
    },
    elastico(id, tiro) { return statoElastico(mondo, id, tiro); },
  };
}
