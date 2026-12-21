// gioco-sfida.js — sfida del giorno (thread gameplay).
// Ogni giorno una posizione uguale per tutti (generata dalla data): alcuni tappi già in pista e un obiettivo
// da raggiungere con 1 o 2 tiri. Si può riprovare quante volte si vuole; la serie conta i giorni di fila risolti.
// Salvataggio in localStorage 'tappi-sfida'.

const CHIAVE = 'tappi-sfida';
const AVVERSARI = ['BR', 'DE', 'AR', 'FR', 'ES', 'JP', 'US', 'GB', 'NL', 'PT', 'MX', 'SE', 'HR', 'BE', 'KR', 'MA'];

export const oggi = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ieriDi = (g) => { const d = new Date(`${g}T12:00:00`); d.setDate(d.getDate() - 1); return oggi(d); };
function seme(testo) { let h = 2166136261; for (const c of testo) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function casuale(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Ogni modello: titolo, testo, tiri, tappi già in pista (d = distanza dal muro in metri, x laterale) e obiettivo.
// L'obiettivo riceve { miei: [distanze o null], avversari: [...], inPunto: 'io'|'loro'|null, mieiPunti }.
const MODELLI = [
  (r) => ({ tipo: 'tre', titolo: 'Tre punti secchi', testo: 'Fai 3 punti con un tiro solo: ferma il tappo a meno di 5 cm dal muro.', tiri: 1,
    avversari: r() < 0.5 ? [{ d: 0.9 + r() * 0.6, x: (r() - 0.5) * 0.16 }] : [],
    riuscita: (s) => s.lanciati.some((d) => d != null && d < 0.05) }),
  (r) => ({ tipo: 'bocciata', titolo: 'Il tappo da battere', testo: 'L\'avversario è vicinissimo al muro. Passa in punto: avvicinati di più o bocciallo.', tiri: 1,
    avversari: [{ d: 0.025 + r() * 0.05, x: (r() - 0.5) * 0.2 }],
    riuscita: (s) => s.inPunto === 'io' }),
  (r) => { const x0 = (r() - 0.5) * 0.12; return { tipo: 'muro', titolo: 'Il muro', testo: 'Tre tappi sbarrano la strada a metà pista. Passa e fermati a meno di 20 cm dal muro.', tiri: 1,
    avversari: [{ d: 1.1, x: x0 - 0.09 }, { d: 1.12, x: x0 }, { d: 1.08, x: x0 + 0.09 }],
    riuscita: (s) => s.lanciati.some((d) => d != null && d < 0.2) }; },
  (r) => ({ tipo: 'doppietta', titolo: 'Doppietta', testo: 'Due tiri: tutti e due i tappi devono fermarsi a meno di 20 cm dal muro.', tiri: 2,
    avversari: r() < 0.6 ? [{ d: 0.35 + r() * 0.2, x: (r() - 0.5) * 0.3 }] : [],
    riuscita: (s) => s.lanciati.length === 2 && s.lanciati.every((d) => d != null && d < 0.2) }),
  (r) => { const x = (r() - 0.5) * 0.16; return { tipo: 'difesa', titolo: 'Non rovinare tutto', testo: 'Il tuo tappo è già a 4 cm dal muro. Aggiungi punti senza farti male: arriva ad almeno 4 punti tuoi in pista.', tiri: 1,
    miei: [{ d: 0.04, x }], avversari: [{ d: 0.12, x: x + (r() < 0.5 ? -0.05 : 0.05) }],
    riuscita: (s) => s.mieiPunti >= 4 }; },
  (r) => ({ tipo: 'pulizia', titolo: 'Pulizia', testo: 'Tre tappi avversari vicini al muro. Hai due tiri per passare in punto.', tiri: 2,
    avversari: [{ d: 0.06 + r() * 0.05, x: -0.12 + r() * 0.06 }, { d: 0.09 + r() * 0.05, x: 0.06 + r() * 0.06 }, { d: 0.14 + r() * 0.06, x: (r() - 0.5) * 0.08 }],
    riuscita: (s) => s.inPunto === 'io' }),
  (r) => ({ tipo: 'sponda', titolo: 'Di sponda', testo: 'Un tappo avversario copre il centro a 30 cm dal muro. Fermati a meno di 20 cm.', tiri: 1,
    avversari: [{ d: 0.3, x: (r() - 0.5) * 0.04 }, { d: 0.6, x: (r() - 0.5) * 0.04 }],
    riuscita: (s) => s.lanciati.some((d) => d != null && d < 0.2) }),
];

/** La sfida di una data (stessa per tutti). io = codice dello stato del giocatore, per scegliere un avversario diverso. */
export function sfidaDi(giorno = oggi(), io = '') {
  const r = casuale(seme('tappi-' + giorno));
  const numero = Math.round((new Date(`${giorno}T12:00:00`) - new Date('2026-12-21T12:00:00')) / 864e5) + 1;
  // ogni modello torna una volta per giro (7 giorni), in un ordine diverso a ogni giro
  const giro = Math.floor((numero - 1) / MODELLI.length), rg = casuale(seme('giro-' + giro));
  const ordine = MODELLI.map((_, i) => i).map((i) => [rg(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const m = MODELLI[ordine[(((numero - 1) % MODELLI.length) + MODELLI.length) % MODELLI.length]](r);
  const scelta = AVVERSARI.filter((c) => c !== io);
  return { giorno, numero, miei: [], ...m, avversario: scelta[Math.floor(r() * scelta.length)] };
}

function leggi() { try { const d = JSON.parse(localStorage.getItem(CHIAVE)); if (d?.giorni) return d; } catch {} return { giorni: {}, migliore: 0 }; }
function serieDa(d, giorno) { let n = 0, g = giorno; while (d.giorni[g]?.risolta) { n++; g = ieriDi(g); } return n; }

/** Serie in corso: giorni risolti di fila fino a oggi (o fino a ieri, se oggi non è ancora risolta). */
export function stato() {
  const d = leggi(), g = oggi();
  const risoltaOggi = !!d.giorni[g]?.risolta;
  return { serie: serieDa(d, risoltaOggi ? g : ieriDi(g)), migliore: d.migliore || 0, risoltaOggi, tentativi: d.giorni[g]?.tentativi || 0 };
}

/** Registra un tentativo; ritorna { prima: true se è la prima volta che si risolve oggi, serie }. */
export function registra(giorno, riuscita) {
  const d = leggi();
  const x = d.giorni[giorno] || (d.giorni[giorno] = { tentativi: 0, risolta: false });
  x.tentativi++;
  const prima = riuscita && !x.risolta;
  if (riuscita) x.risolta = true;
  const serie = serieDa(d, giorno);
  d.migliore = Math.max(d.migliore || 0, serie);
  // tengo solo gli ultimi 120 giorni
  const chiavi = Object.keys(d.giorni).sort(); for (const k of chiavi.slice(0, -120)) delete d.giorni[k];
  try { localStorage.setItem(CHIAVE, JSON.stringify(d)); } catch {}
  return { prima, serie, migliore: d.migliore };
}
