// gioco-inni.js — inno nazionale del vincitore, suonato da una banda sintetizzata (Web Audio).
// Le note vengono da inni/*.json (pacchetto anthem-scores: aperture degli inni convertite da
// partiture libere di Wikipedia/Wikimedia Commons; licenza di ogni file nel file stesso e in
// inni/CREDITI.md). Se un paese non ha l'inno (o il tappo non è una nazione) suona una fanfara
// solenne originale.
//
//   import * as inni from './gioco-inni.js';
//   const h = await inni.suona('IT');   // { titolo, compositore, durata (s), cue, fine: Promise, ferma() }
//   inni.haInno('IT')                   // true se c'è l'inno vero (dopo caricaIndice)

import { contestoAudio } from './gioco-suoni.js';

const BASE = new URL('./inni/', import.meta.url);
let indice = null, inCarica = null;
const cache = new Map();

export function caricaIndice() {
  if (indice) return Promise.resolve(indice);
  // l'indice sta dentro partiture.json (__indice), per risparmiare un file; index.json resta come ripiego
  if (!inCarica) inCarica = fetch(new URL('partiture.json', BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((tutte) => { if (tutte?.__indice) { cache.set('*', Promise.resolve(tutte)); return tutte.__indice; }
      return fetch(new URL('index.json', BASE)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})); })
    .then((j) => (indice = j));
  return inCarica;
}
export const haInno = (codice) => !!(indice && codice && indice[codice]);

async function carica(codice) {
  await caricaIndice();
  const voce = codice && indice[codice];
  if (!voce) return null;
  // tutte le partiture in un solo file (partiture.json), per stare nel limite di file dell'app
  if (!cache.has('*')) cache.set('*', fetch(new URL('partiture.json', BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const tutte = await cache.get('*');
  if (tutte?.[voce.file]) return tutte[voce.file];
  if (!cache.has(voce.file)) cache.set(voce.file, fetch(new URL(voce.file, BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(voce.file);
}

// Tempi per le partiture senza indicazione di tempo (tempoGuessed): come si suonano di solito.
const TEMPI = { IT: 112, GB: 76, DE: 84, ES: 96, NL: 84, CN: 108, BE: 96, GR: 84, IL: 72, IN: 84, MX: 104, SM: 96 };
const MAX_SECONDI = 24;

// Fanfara solenne originale (per chi non ha un inno nei dati): Si bemolle maggiore, 4 battute.
const FANFARA = {
  code: '', title: 'Fanfara', composer: '', bpm: 80, tempoGuessed: false, beatsPerBar: 4, pickupBeats: 0,
  key: { tonic: 10, mode: 'major' }, lengthBeats: 16,
  melody: [[0, 70, 1], [1, 74, 0.5], [1.5, 77, 0.5], [2, 82, 2], [4, 81, 1], [5, 79, 1], [6, 77, 2],
    [8, 75, 1], [9, 79, 1], [10, 82, 1.5], [11.5, 81, 0.5], [12, 82, 4]],
  bass: [], inner: [],
};

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// --------------------------------------------------------------- armonizzazione semplice
// Per le partiture con la sola melodia: per ogni mezza battuta sceglie l'accordo (I, IV, V, vi, ii
// o i, iv, V, VI, III) che contiene di più le note della melodia, pesate per durata.
function armonizza(a) {
  const t = a.key.tonic, minore = a.key.mode === 'minor';
  const GRADI = minore
    ? [[0, [0, 3, 7], 0.3], [5, [5, 8, 0], 0.1], [7, [7, 11, 2], 0.2], [8, [8, 0, 3], 0], [3, [3, 7, 10], 0]]
    : [[0, [0, 4, 7], 0.3], [5, [5, 9, 0], 0.1], [7, [7, 11, 2], 0.2], [9, [9, 0, 4], 0], [2, [2, 5, 9], 0]];
  const bpb = a.beatsPerBar || 4, passo = bpb === 4 ? 2 : bpb;
  const confini = [0];
  for (let x = a.pickupBeats || 0; x < a.lengthBeats - 1e-6; x += passo) if (x > 0) confini.push(x);
  confini.push(a.lengthBeats);
  const seg = [];
  for (let i = 0; i < confini.length - 1; i++) {
    const s = confini[i], e = confini[i + 1];
    const peso = new Array(12).fill(0);
    for (const [b, m, d] of a.melody) {
      const sov = Math.min(e, b + d) - Math.max(s, b);
      if (sov > 0) peso[(m - t + 1200) % 12] += sov * (b >= s && b < s + 0.01 ? 1.5 : 1);
    }
    let meglio = GRADI[0], punti = -1;
    const primo = i === 0, ultimo = i === confini.length - 2;
    for (const g of GRADI) {
      let p = g[1].reduce((acc, pc) => acc + peso[pc], 0) + g[2];
      if ((primo || ultimo) && g[0] === 0) p += 0.8;
      if (p > punti) { punti = p; meglio = g; }
    }
    seg.push({ s, e, radice: (t + meglio[0]) % 12, note: meglio[1].map((pc) => (t + pc) % 12) });
  }
  const bass = [], inner = [];
  const vicino = (pc, lo, hi) => { for (let m = lo; m <= hi; m++) if (m % 12 === pc) return m; return lo; };
  for (const g of seg) {
    const d = g.e - g.s;
    const r = vicino(g.radice, 40, 51);
    bass.push([g.s, r, Math.min(d, 1.2)]);
    if (d >= 2) bass.push([g.s + d / 2, vicino(g.note[2], 40, 52), Math.min(d / 2, 1)]);
    inner.push([g.s, [vicino(g.note[1], 55, 66), vicino(g.note[2], 58, 69)], d]);
  }
  return { bass, inner };
}

// --------------------------------------------------------------- strumenti
function strumenti(A) {
  const { ctx, rumore } = A;
  const bus = ctx.createGain(); bus.gain.value = 0.0001;
  bus.connect(A.uscita);
  const mandata = ctx.createGain(); mandata.gain.value = 0.55; bus.connect(mandata).connect(A.riverbero);
  const nodi = [];
  const tieni = (n) => { nodi.push(n); return n; };

  const inviluppo = (g, t, vol, dur, att, rel) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, Math.max(t + att, t + dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  };
  // ottoni: due dente-di-sega leggermente stonati, filtro che si apre all'attacco ("squillo"), vibrato
  function ottone(t, m, dur, vol = 0.09) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.exponentialRampToValueAtTime(Math.min(9000, f * 7), t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(Math.min(6000, f * 4), t + 0.3);
    const vib = ctx.createOscillator(), vg = ctx.createGain();
    vib.frequency.value = 5.3; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.005, t + Math.min(0.5, dur));
    vib.connect(vg);
    for (const det of [-5, 6]) {
      const o = tieni(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + dur + 0.3);
    }
    tieni(vib).start(t); vib.stop(t + dur + 0.3);
    inviluppo(g, t, vol, dur, 0.035, 0.12);
    lp.connect(g).connect(bus);
  }
  // archi/legni per le voci interne: attacco morbido
  function archi(t, m, dur, vol = 0.03) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(5000, f * 4);
    for (const det of [-8, 0, 9]) {
      const o = tieni(ctx.createOscillator()); o.type = det ? 'sawtooth' : 'triangle'; o.frequency.value = f; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.5);
    }
    inviluppo(g, t, vol, dur, 0.12, 0.3);
    lp.connect(g).connect(bus);
  }
  // tuba/basso
  function tuba(t, m, dur, vol = 0.11) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 1.2;
    const o = tieni(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f;
    const s = tieni(ctx.createOscillator()); s.type = 'sine'; s.frequency.value = f;
    o.connect(lp); s.connect(g); lp.connect(g);
    o.start(t); s.start(t); o.stop(t + dur + 0.3); s.stop(t + dur + 0.3);
    inviluppo(g, t, vol, dur * 0.9, 0.04, 0.1);
    g.connect(bus);
  }
  function timpano(t, m, vol = 0.35) {
    const f = hz(m), o = tieni(ctx.createOscillator()), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 1.2);
    const n = tieni(ctx.createBufferSource()); n.buffer = rumore;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(vol * 0.6, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    n.connect(lp).connect(gn).connect(bus); n.start(t, Math.random()); n.stop(t + 0.2);
  }
  function piatti(t, vol = 0.12, dur = 2.4) {
    const n = tieni(ctx.createBufferSource()); n.buffer = rumore; n.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp).connect(g).connect(bus); n.start(t, Math.random()); n.stop(t + dur + 0.1);
  }
  function rullo(t, dur, m) {
    const colpi = Math.floor(dur * 14);
    for (let i = 0; i < colpi; i++) timpano(t + i * dur / colpi, m, 0.05 + 0.25 * (i / colpi) ** 2);
  }
  return {
    bus, ottone, archi, tuba, timpano, piatti, rullo,
    alza(t) { bus.gain.setValueAtTime(0.0001, t); bus.gain.exponentialRampToValueAtTime(0.9, t + 0.05); },
    ferma(t, dissolvi = 0.4) {
      bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value || 0.0001, t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + dissolvi);
      setTimeout(() => { for (const n of nodi) { try { n.stop(); } catch {} } try { bus.disconnect(); mandata.disconnect(); } catch {} }, (dissolvi + 0.1) * 1000);
    },
  };
}

// --------------------------------------------------------------- esecuzione
// codice: sigla ISO del paese (set 'stati'); null o sconosciuto = fanfara.
const ROLL = 1.4, FIN = 2.2;
function piano(dati, codice) {
  const bpm = dati.tempoGuessed ? (TEMPI[codice] || 90) : dati.bpm;
  const b = 60 / bpm;
  // taglia a una stanghetta entro MAX_SECONDI
  let lun = dati.lengthBeats;
  const bpb = dati.beatsPerBar || 4, pk = dati.pickupBeats || 0;
  while (lun * b > MAX_SECONDI && lun - bpb > pk + bpb) lun -= bpb;
  return { b, lun, bpb, pk, durata: ROLL + 0.15 + lun * b + FIN + 0.6 };
}

// Carica l'inno senza suonarlo: { titolo, compositore, vero, durata (s) }.
export async function prepara(codice) {
  const dati = (await carica(codice)) || FANFARA;
  const vero = dati !== FANFARA;
  return { titolo: vero ? dati.title : '', compositore: vero ? dati.composer : '', vero, durata: piano(dati, codice).durata };
}

export async function suona(codice, { audio } = {}) {
  const dati = (await carica(codice)) || FANFARA;
  const vero = dati !== FANFARA;
  const A = audio || contestoAudio();
  const info = { titolo: vero ? dati.title : '', compositore: vero ? dati.composer : '', vero };
  if (!A) return { ...info, durata: 0, fine: Promise.resolve(), ferma() {} };

  const { b, lun, bpb, pk } = piano(dati, codice);
  const dentro = (n) => n[0] < lun - 1e-6;
  const mel = dati.melody.filter(dentro);
  let { bass, inner } = dati;
  if (!bass?.length || !inner?.length) {
    const arm = armonizza({ ...dati, melody: mel, lengthBeats: lun });
    if (!bass?.length) bass = arm.bass;
    if (!inner?.length) inner = arm.inner;
  }
  bass = bass.filter(dentro); inner = inner.filter(dentro);

  const S = strumenti(A), ctx = A.ctx;
  const tonica = dati.key.tonic, minore = dati.key.mode === 'minor';
  const timpTonica = 38 + ((tonica - 2 + 12) % 12); // re2..do#3
  const t0 = ctx.currentTime + 0.08;
  S.alza(t0);
  S.rullo(t0, ROLL, timpTonica);
  const tm = t0 + ROLL + 0.15;
  S.timpano(tm, timpTonica, 0.4); S.piatti(tm, 0.08, 1.6);
  const cl = (x) => Math.min(x, lun);
  for (const [x, m, d] of mel) S.ottone(tm + x * b, m, cl(x + d) * b - x * b);
  for (const [x, m, d] of mel) if (m < 72) S.ottone(tm + x * b, m + 12, (cl(x + d) - x) * b, 0.025); // tromba all'ottava sopra
  for (const [x, m, d] of bass) S.tuba(tm + x * b, m, (cl(x + d) - x) * b);
  for (const [x, acc, d] of inner) for (const m of acc) S.archi(tm + x * b, m, (cl(x + d) - x) * b);
  // battito di timpano sui tempi forti
  for (let x = pk; x < lun - 1e-6; x += bpb) S.timpano(tm + x * b, timpTonica, 0.16);
  // accordo finale sulla tonica, con piatti
  const tf = tm + lun * b, fin = FIN;
  const accordo = [0, minore ? 3 : 4, 7].map((i) => 60 + ((tonica + i) % 12));
  for (const m of accordo) { S.ottone(tf, m, fin, 0.05); S.archi(tf, m - 12, fin, 0.03); }
  S.ottone(tf, (tonica > 9 ? 60 : 72) + tonica, fin, 0.07);
  S.tuba(tf, 36 + tonica, fin, 0.13);
  S.rullo(tf - 0.6, 0.6, timpTonica); S.timpano(tf, timpTonica, 0.45); S.piatti(tf, 0.16, 3);
  const durata = tf + fin + 0.6 - t0;

  let chiuso = false, risolvi;
  const fine = new Promise((r) => (risolvi = r));
  const timer = audio ? 0 : setTimeout(() => { chiuso = true; S.ferma(ctx.currentTime, 0.3); risolvi(); }, durata * 1000);
  return {
    ...info, durata, fine,
    ferma(dissolvi = 0.6) { if (chiuso) return; chiuso = true; clearTimeout(timer); S.ferma(ctx.currentTime, dissolvi); risolvi(); },
  };
}

caricaIndice();
