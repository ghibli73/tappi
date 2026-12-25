// gioco-suoni.js — suoni sintetizzati con Web Audio (nessun file audio).
// Tappo corona di acciaio su tavola di legno: fruscio con il "ticchettio" dei 21 denti,
// tonfo sulla parete di gomma in fondo, colpo sul legno delle sponde, clic metallico fra tappi, schiocco dell'elastico.
// Usa gli eventi di fisica.js (docs/fisica.md): scivolamento, urtoTappi, urtoMuro, urtoSponda, fuori.

const CHIAVE = 'tappi-suono';
let ctx = null, master = null, rumore = null;
let attivo = (() => { try { return localStorage.getItem(CHIAVE) !== 'no'; } catch { return true; } })();
const scivoli = new Map(); // id -> { src, gain, bp, lfo, lfoGain, ultimo }

function prepara() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = attivo ? 0.9 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  rumore = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = rumore.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Con l'app in secondo piano si ferma l'audio (risparmio di batteria); al ritorno riparte. */
let sospeso = false;
export function sospendi(si) {
  sospeso = !!si;
  try { if (!ctx) return; if (si) ctx.suspend(); else ctx.resume(); } catch {}
}

/** Da chiamare in un gestore di tocco/clic: i browser avviano l'audio solo dopo un gesto. */
export function sblocca() {
  try { prepara(); if (ctx?.state === 'suspended' && !sospeso) ctx.resume(); } catch {}
}

export function attiva(si) {
  attivo = !!si;
  try { localStorage.setItem(CHIAVE, attivo ? 'si' : 'no'); } catch {}
  if (master) master.gain.setTargetAtTime(attivo ? 0.9 : 0, ctx.currentTime, 0.02);
}
export const suonoAttivo = () => attivo;

const pronto = () => ctx && ctx.state === 'running' && attivo;

function burst({ t, dur, tipo = 'bandpass', freq, q = 1, vol }) {
  const s = ctx.createBufferSource(); s.buffer = rumore;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
}

function tono({ t, f0, f1 = f0, dur, vol, tipo = 'sine' }) {
  const o = ctx.createOscillator(); o.type = tipo;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

// risonanza del lamierino del tappo: parziali inarmonici
function metallo(t, vol, dur = 0.07, base = 3100) {
  for (const [k, a] of [[1, 1], [1.47, 0.7], [2.09, 0.5], [2.73, 0.35]]) {
    tono({ t, f0: base * k * (0.97 + Math.random() * 0.06), dur: dur * (1.1 - k * 0.15), vol: vol * a * 0.18 });
  }
}

// colpo sul legno: corpo grave della tavola + transitorio
function legno(t, vol) {
  tono({ t, f0: 210, f1: 150, dur: 0.12, vol: vol * 0.5 });
  tono({ t, f0: 520, f1: 430, dur: 0.05, vol: vol * 0.2, tipo: 'triangle' });
  burst({ t, dur: 0.05, tipo: 'lowpass', freq: 1100, vol: vol * 0.8 });
}

/** Clic metallico fra due tappi. */
export function urtoTappi(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.15 + 0.85 * intensita;
  burst({ t, dur: 0.012, tipo: 'highpass', freq: 3500, vol: v * 0.6 });
  metallo(t, v, 0.06 + 0.05 * intensita, 3400);
}

/** Tappo contro il muro di legno (o una sponda). */
// tappo di latta contro bottiglia di vetro spesso: "tink" secco e acuto, volume secondo la forza dell'urto;
// con un colpo forte la bottiglia oscilla e tintinna un attimo (due piccoli rintocchi più bassi)
export function urtoVetro(intensita = 0.5, tonoB = 1) {
  if (!pronto()) return;
  const t = ctx.currentTime + 0.003, k = Math.max(0.05, Math.min(1, intensita));
  const v = Math.pow(k, 1.3); // un urto leggero si sente appena
  const tb = Math.max(0.5, Math.min(1.5, tonoB)); // 1 = birra 33 cl, più grande = più grave
  const base = (3100 + Math.random() * 400) * tb;
  burst({ t, dur: 0.012, freq: 6500, q: 1.2, vol: 0.3 * v });
  for (const [m, a, d] of [[1, 0.14, 0.07], [1.63, 0.08, 0.05], [2.37, 0.05, 0.035]]) tono({ t, f0: base * m, dur: d, vol: a * v });
  if (k > 0.55) {
    const r = (1150 + Math.random() * 120) * tb;
    for (const [dt, a] of [[0.0, 1], [0.11, 0.55], [0.2, 0.3]]) {
      tono({ t: t + 0.02 + dt, f0: r, dur: 0.3, vol: 0.05 * v * a });
      tono({ t: t + 0.02 + dt, f0: r * 2.31, dur: 0.18, vol: 0.025 * v * a });
    }
  }
}
/** Tappo di latta contro tappo di spumante in sughero: "toc" sordo e leggero, poco metallo, niente risonanza. */
export function urtoSughero(intensita = 0.5, tonoS = 1) {
  if (!pronto()) return;
  const t = ctx.currentTime + 0.003, k = Math.max(0.05, Math.min(1, intensita)), v = Math.pow(k, 1.2);
  const ts = Math.max(0.6, Math.min(1.6, tonoS));
  tono({ t, f0: (520 + 120 * k) * ts, f1: 300 * ts, dur: 0.035, vol: 0.22 * v });
  burst({ t, dur: 0.025, tipo: 'bandpass', freq: 1400 * ts, q: 0.9, vol: 0.35 * v });
  metallo(t, 0.08 * v, 0.015, 3000); // il bordo del tappo, appena
}
export function urtoLegno(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.15 + 0.85 * intensita;
  legno(t, v);
  metallo(t, v * 0.35, 0.03, 2600); // il bordo del tappo che "tintinna"
}

/** Tappo contro la parete di gomma in fondo: tonfo morbido e smorzato, poco metallo. */
export function urtoGomma(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.15 + 0.85 * intensita;
  tono({ t, f0: 140 + 40 * intensita, f1: 85, dur: 0.09, vol: v * 0.55 });
  burst({ t, dur: 0.04, tipo: 'lowpass', freq: 420, q: 0.5, vol: v * 0.7 });
  metallo(t, v * 0.12, 0.02, 2800); // appena il bordo del tappo
}

/** Il bordo dentellato del tappo che cade in una fuga fra le doghe: "tac" secco. */
export function scanalatura(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.1 + 0.6 * intensita;
  burst({ t, dur: 0.018, tipo: 'bandpass', freq: 2400, q: 1.2, vol: v * 0.6 });
  tono({ t, f0: 700, f1: 520, dur: 0.03, vol: v * 0.18, tipo: 'triangle' });
  metallo(t, v * 0.25, 0.025, 3200);
}

/** Il tappo che riatterra dopo un piccolo salto. */
export function sobbalzo(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.1 + 0.7 * intensita;
  legno(t, v * 0.5);
  metallo(t + 0.003, v * 0.3, 0.04, 2900);
}

/** Schiocco dell'elastico al rilascio. */
export function schiocco(intensita = 0.5) {
  if (!pronto()) return;
  const t = ctx.currentTime, v = 0.2 + 0.8 * intensita;
  burst({ t, dur: 0.035, tipo: 'bandpass', freq: 1400, q: 0.7, vol: v * 0.7 });
  tono({ t, f0: 160 + 120 * intensita, f1: 70, dur: 0.16, vol: v * 0.45, tipo: 'triangle' });
}

/** Tappo appoggiato sulla tavola (inizio turno). */
export function posa() {
  if (!pronto()) return;
  const t = ctx.currentTime;
  legno(t, 0.18); metallo(t + 0.004, 0.12, 0.03, 2900);
}

// "psst" della bottiglia che si apre e il tappo che salta via
function suonaStappo(t) {
  burst({ t, dur: 0.38, tipo: 'highpass', freq: 2600, q: 0.5, vol: 0.32 });
  burst({ t: t + 0.02, dur: 0.12, tipo: 'bandpass', freq: 900, q: 1.2, vol: 0.35 });
  tono({ t, f0: 520, f1: 180, dur: 0.09, vol: 0.4, tipo: 'sine' });
  metallo(t + 0.05, 0.3, 0.12, 3300);
}
// tappo che rotola sul legno: tic sempre più fitti e piano
function suonaRotola(t, dur = 1.2) {
  let x = 0, passo = 0.09;
  while (x < dur) { const k = 1 - x / dur; legno(t + x, 0.08 + 0.12 * k); metallo(t + x + 0.003, 0.05 * k, 0.02, 2700 + Math.random() * 400); x += passo; passo *= 0.93; if (passo < 0.025) passo = 0.025; }
}
/** Suoni delle transizioni fra schermate: 'rotola' (tappo che attraversa), 'elastico' (scatto), 'fruscio'. */
export function transizione(tipo = 'rotola') {
  if (!pronto()) return;
  const t = ctx.currentTime + 0.01;
  if (tipo === 'rotola') suonaRotola(t, 0.55);
  else if (tipo === 'elastico') { burst({ t, dur: 0.05, tipo: 'bandpass', freq: 1800, q: 0.8, vol: 0.4 }); tono({ t, f0: 190, f1: 70, dur: 0.22, vol: 0.35, tipo: 'triangle' }); tono({ t: t + 0.01, f0: 95, f1: 60, dur: 0.3, vol: 0.18, tipo: 'sawtooth' }); }
  else burst({ t, dur: 0.3, tipo: 'bandpass', freq: 700, q: 0.6, vol: 0.25 });
}

/** Tappo che cade fuori dalla tavola. */
export function caduta() {
  if (!pronto()) return;
  const t = ctx.currentTime + 0.25;
  burst({ t, dur: 0.09, tipo: 'lowpass', freq: 500, vol: 0.4 });
  metallo(t + 0.01, 0.25, 0.09, 2400);
}

// fruscio continuo: rumore filtrato, modulato dai denti del tappo che "grattano" le venature
function scivolamento(id, intensita, velocita) {
  let s = scivoli.get(id);
  const t = ctx.currentTime;
  if (!s) {
    const src = ctx.createBufferSource(); src.buffer = rumore; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    const corpo = ctx.createBiquadFilter(); corpo.type = 'peaking'; corpo.frequency.value = 260; corpo.gain.value = 6; // risonanza della tavola
    const gain = ctx.createGain(); gain.gain.value = 0;
    const mod = ctx.createGain(); mod.gain.value = 0.75;
    const lfo = ctx.createOscillator(); lfo.type = 'square';
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.25;
    lfo.connect(lfoGain).connect(mod.gain);
    src.connect(hp).connect(bp).connect(corpo).connect(mod).connect(gain).connect(master);
    src.start(t, Math.random()); lfo.start(t);
    s = { src, lfo, gain, bp };
    scivoli.set(id, s);
  }
  const v = velocita ?? intensita * 6;
  s.bp.frequency.setTargetAtTime(1300 + 450 * Math.min(v, 7), t, 0.05);
  s.lfo.frequency.setTargetAtTime(25 + 35 * v, t, 0.05);
  s.gain.gain.setTargetAtTime(0.03 + 0.32 * intensita, t, 0.04);
  s.ultimo = performance.now();
}

function spegniScivoli(tutti = false) {
  const ora = performance.now();
  for (const [id, s] of scivoli) {
    if (!tutti && ora - s.ultimo < 120) continue;
    const t = ctx.currentTime;
    s.gain.gain.setTargetAtTime(0, t, 0.05);
    s.src.stop(t + 0.3); s.lfo.stop(t + 0.3);
    scivoli.delete(id);
  }
}

/** Passa qui gli eventi ritornati da fis.passo(dt), a ogni frame. */
export function eventi(lista) {
  if (!ctx) return;
  if (!attivo || ctx.state !== 'running') { if (scivoli.size) spegniScivoli(true); return; }
  if (Array.isArray(lista)) {
    let urti = 0;
    for (const e of lista) {
      const i = Math.max(0, Math.min(1, e.intensita ?? 0.5));
      if (e.tipo === 'scivolamento') scivolamento(e.id, i, e.velocita);
      else if (urti < 4 && e.tipo === 'urtoTappi') { urtoTappi(i); urti++; }
      else if (urti < 4 && e.tipo === 'urtoOstacolo') { if (e.categoria === 'sughero') urtoSughero(i, e.tono ?? 1); else if (e.categoria !== 'avvallamento') urtoVetro(i, e.tono ?? 1); urti++; }
      else if (urti < 4 && e.tipo === 'urtoMuro' && !/legno/.test(e.materiale ?? '')) { urtoGomma(i); urti++; }
      else if (urti < 4 && (e.tipo === 'urtoMuro' || e.tipo === 'urtoSponda')) { urtoLegno(i); urti++; }
      else if (e.tipo === 'fuori') caduta();
      else if (urti < 4 && e.tipo === 'scanalatura') { scanalatura(i); urti++; }
      else if (urti < 4 && e.tipo === 'sobbalzo') { sobbalzo(i); urti++; }
    }
  }
  spegniScivoli();
}

export function silenzio() { if (ctx) spegniScivoli(true); }

// ---------------------------------------------------------------- spettacolo (stile flipper)
// Suoni del tabellone da flipper. Due modi:
//  - spettacolo(tipo, k): sequenza fissa per l'evento (se l'animazione non manda cue);
//  - cue(nome, info): suono di un singolo momento dell'animazione, chiamato dall'ambiente a tempo.
// Tutto passa da un bus con riverbero (sala/arena) e da un "altoparlante" del flipper (passa-banda).

let busFx = null, busRiv = null;
function preparaFx() {
  if (busFx) return busFx;
  // riverbero: risposta all'impulso sintetica (rumore che decade, stereo)
  const sec = 1.9, n = Math.floor(ctx.sampleRate * sec);
  const ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
  const conv = ctx.createConvolver(); conv.buffer = ir;
  busRiv = ctx.createGain(); busRiv.gain.value = 0.32;
  busRiv.connect(conv).connect(master);
  // altoparlante del flipper: un po' di "scatola" (taglio dei bassi profondi e degli acuti estremi)
  busFx = ctx.createGain(); busFx.gain.value = 0.85;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
  busFx.connect(hp).connect(lp);
  lp.connect(master); lp.connect(busRiv);
  return busFx;
}
function osc(t, { f0, f1 = f0, dur, vol, tipo = 'sine', att = 0.003, uscita }) {
  const o = ctx.createOscillator(); o.type = tipo;
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(uscita || preparaFx()); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function rum(t, { dur, freq, q = 1, vol, tipo = 'bandpass', att = 0.002 }) {
  const s = ctx.createBufferSource(); s.buffer = rumore; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(preparaFx()); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
// campana del flipper: modulazione di frequenza (timbro metallico vero, non un tono puro)
function campana(t, f, vol = 0.14, dur = 0.9) {
  const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  c.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
  m.connect(mg).connect(c.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  c.connect(g).connect(preparaFx()); c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
}
// solenoide/bobina: il "clac" meccanico del flipper
function clac(t, vol = 0.3) {
  osc(t, { f0: 140, f1: 55, dur: 0.09, vol: vol * 0.8, tipo: 'triangle' });
  rum(t, { dur: 0.04, freq: 2400, q: 1.5, vol: vol * 0.6 });
}
// knocker: il colpo secco della partita gratis
function knocker(t, vol = 0.5) {
  osc(t, { f0: 95, f1: 40, dur: 0.22, vol, tipo: 'sine' });
  rum(t, { dur: 0.08, freq: 700, q: 0.8, vol: vol * 0.7, tipo: 'lowpass' });
}
// tic del display a punti
function tic(t, vol = 0.05, f = 2400) { osc(t, { f0: f, dur: 0.025, vol, tipo: 'square', att: 0.001 }); }
// rullo di campanelli (punteggio che sale)
function rullo(t, durata = 0.8, vol = 0.07) {
  const n = Math.max(4, Math.round(durata / 0.045));
  for (let i = 0; i < n; i++) tic(t + i * (durata / n), vol, 1800 + (i % 3) * 400 + i * 12);
  campana(t + durata, 1568, 0.1, 0.6);
}
// fanfara a tre voci (onde a dente di sega filtrate, tipo ottoni sintetici)
function fanfara(t, accordi, passo = 0.16, vol = 0.07) {
  accordi.forEach((acc, i) => acc.forEach((f) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(800, t + i * passo); lp.frequency.exponentialRampToValueAtTime(3200, t + i * passo + 0.06);
    const g = ctx.createGain(); const t0 = t + i * passo, d = i === accordi.length - 1 ? passo * 4 : passo * 0.95;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(lp).connect(g).connect(preparaFx()); o.start(t0); o.stop(t0 + d + 0.05);
  }));
}
// sirena salente (vittoria, match point)
function sirena(t, dur = 1.2, vol = 0.06) {
  const o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = 700; l.frequency.value = 5; lg.gain.value = 180;
  l.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
  o.connect(lp).connect(g).connect(preparaFx()); o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
}
// pubblico: applauso (tanti battiti) + boato vocale ("ooh"/"aah" con formanti)
function folla(t, dur = 2, vol = 0.2, { boato = 0.6, vocale = 'a' } = {}) {
  const fx = master; // la folla è nell'arena, non nell'altoparlante del flipper
  const s = ctx.createBufferSource(); s.buffer = rumore; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.6, t + 0.3); g.gain.setValueAtTime(vol * 0.6, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g); g.connect(fx); g.connect(busRiv || fx); s.start(t); s.stop(t + dur + 0.05);
  for (let i = 0; i < dur * 40; i++) burst({ t: t + Math.random() * dur * 0.85, dur: 0.02 + Math.random() * 0.02, freq: 1200 + Math.random() * 2600, q: 1.5, vol: vol * 0.45 * Math.random() });
  if (boato > 0) {
    const form = vocale === 'o' ? [450, 800] : [750, 1200];
    const voci = [110, 131, 147, 165, 196, 220].map((f0) => f0 * (0.97 + Math.random() * 0.06));
    const sum = ctx.createGain(); sum.gain.value = 1 / voci.length;
    for (const f0 of voci) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (vocale === 'o' ? 0.85 : 1.12), t + dur * 0.6); o.connect(sum); o.start(t); o.stop(t + dur + 0.05); }
    const gb = ctx.createGain();
    gb.gain.setValueAtTime(0.0001, t); gb.gain.exponentialRampToValueAtTime(vol * boato, t + 0.35); gb.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
    for (const fq of form) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 4; sum.connect(bp).connect(gb); }
    gb.connect(fx); gb.connect(busRiv || fx);
  }
}

const NOTE = { DO: 523.25, RE: 587.33, MI: 659.25, FA: 698.46, SOL: 783.99, LA: 880, SI: 987.77 };
const { DO, MI, SOL, LA } = NOTE, DO2 = 1046.5, MI2 = 1318.5, SOL2 = 1568, DO3 = 2093;
const arpeggio = (t, note, passo = 0.07, vol = 0.12) => note.forEach((f, i) => campana(t + i * passo, f, vol, 0.7));

/** Sequenza fissa di un evento (usata se l'animazione non manda cue). */
export function spettacolo(tipo, intensita = 0.7) {
  if (!pronto()) return;
  preparaFx();
  const t = ctx.currentTime + 0.02, k = Math.max(0.3, Math.min(1, intensita));
  switch (tipo) {
    case 'perfetto':
      knocker(t, 0.55); arpeggio(t + 0.08, [DO, MI, SOL, DO2, MI2, SOL2, DO3], 0.055, 0.13);
      fanfara(t + 0.5, [[DO, MI, SOL], [DO, MI, SOL], [MI, SOL, DO2]], 0.14); folla(t + 0.25, 3, 0.24, { boato: 0.8 }); break;
    case 'fascia3': clac(t, 0.25); arpeggio(t + 0.05, [SOL, DO2, MI2], 0.08); folla(t + 0.2, 1.6, 0.13, { boato: 0.4 }); break;
    case 'carambola':
      for (let i = 0; i < 10; i++) { campana(t + i * 0.06, i % 2 ? 1480 : 1975, 0.09, 0.25); if (i % 3 === 0) clac(t + i * 0.06, 0.2); }
      fanfara(t + 0.65, [[SOL, DO2], [LA, DO2], [SOL, DO2, MI2]], 0.12); folla(t + 0.4, 2.2, 0.2, { boato: 0.7 }); break;
    case 'bocciata':
      osc(t, { f0: 160, f1: 45, dur: 0.35, vol: 0.35 * k, tipo: 'square' }); rum(t, { dur: 0.3, freq: 600, vol: 0.4 * k, tipo: 'lowpass' });
      clac(t + 0.15, 0.3); arpeggio(t + 0.25, [MI, SOL, DO2, MI2], 0.07); folla(t + 0.3, 1.9, 0.19, { boato: 0.6, vocale: 'o' }); break;
    case 'scontro': rum(t, { dur: 0.25, freq: 900, vol: 0.4 * k, tipo: 'lowpass' }); clac(t, 0.3 * k); campana(t + 0.05, 1975, 0.08, 0.3); break;
    case 'rimbalzo': osc(t, { f0: 200, f1: 900, dur: 0.22, vol: 0.12, tipo: 'triangle' }); campana(t + 0.2, MI2, 0.1, 0.5); break;
    case 'sponda': clac(t, 0.22); campana(t, 1175, 0.1, 0.4); campana(t + 0.1, 1568, 0.1, 0.5); break;
    case 'sorpasso': arpeggio(t, [MI, SOL, DO2], 0.09, 0.11); folla(t + 0.1, 1.2, 0.1, { boato: 0.3 }); break;
    case 'autogol': osc(t, { f0: 440, f1: 200, dur: 0.6, vol: 0.1, tipo: 'sawtooth' }); folla(t + 0.1, 1.3, 0.1, { boato: 0.6, vocale: 'o' }); break;
    case 'fuori': osc(t, { f0: 330, f1: 98, dur: 0.7, vol: 0.12, tipo: 'triangle' }); folla(t + 0.15, 1.2, 0.08, { boato: 0.5, vocale: 'o' }); break;
    case 'corto': osc(t, { f0: 300, f1: 200, dur: 0.3, vol: 0.07, tipo: 'triangle' }); break;
    case 'jackpot':
      knocker(t, 0.6); knocker(t + 0.25, 0.6); rullo(t + 0.3, 1.2, 0.07);
      fanfara(t + 1.5, [[DO, MI, SOL], [MI, SOL, DO2], [SOL, DO2, MI2], [DO2, MI2, SOL2]], 0.15); folla(t + 0.4, 3.6, 0.26, { boato: 0.9 }); break;
    case 'cappotto': knocker(t, 0.5); rullo(t + 0.1, 0.8); fanfara(t + 0.9, [[SOL, DO2], [SOL, DO2, MI2]], 0.18); folla(t + 0.3, 2.4, 0.2, { boato: 0.7 }); break;
    case 'matchPoint': for (let i = 0; i < 4; i++) { osc(t + i * 0.22, { f0: 880, dur: 0.15, vol: 0.1, tipo: 'square' }); clac(t + i * 0.22, 0.12); } break;
    case 'vittoria':
      knocker(t, 0.6); sirena(t + 0.1, 1.3, 0.05); rullo(t + 0.2, 1.1, 0.06);
      fanfara(t + 1.3, [[DO, MI, SOL], [DO, MI, SOL], [DO, MI, SOL], [MI, SOL, DO2], [SOL, DO2, MI2], [DO2, MI2, SOL2]], 0.17, 0.08);
      folla(t + 0.3, 4.6, 0.28, { boato: 1 }); break;
    default: campana(t, DO2, 0.1);
  }
}

let ultimaFolla = -9, ultimaFanfara = -9;
/** Suono di un momento dell'animazione del tabellone (chiamato a tempo dall'ambiente con e.cue). */
export function cue(nome, info = {}, tipo = '') {
  if (!pronto()) return;
  preparaFx();
  const t = ctx.currentTime + 0.005, k = Math.max(0.2, Math.min(1, info.intensita ?? 0.7));
  const grande = ['perfetto', 'carambola', 'bocciata', 'jackpot', 'cappotto', 'vittoria', 'siluro', 'dueSuDue', 'treSuTre'].includes(tipo);
  const triste = ['fuori', 'autogol', 'corto', 'ciabattata', 'boomerang', 'quasi'].includes(tipo);
  switch (nome) {
    case 'entra':
      if (triste) { osc(t, { f0: 330, f1: 110, dur: 0.6, vol: 0.1, tipo: 'triangle' }); break; }
      clac(t, 0.25); if (grande) { knocker(t, 0.5); sirena(t + 0.05, 0.6, 0.035); }
      campana(t + 0.02, grande ? DO2 : SOL, 0.11, 0.6); break;
    case 'lettera': tic(t, 0.045, 2000 + ((info.i ?? 0) % 8) * 150); break;
    case 'colpo': knocker(t, 0.3 + 0.35 * k); clac(t + 0.01, 0.25 * k); campana(t + 0.03, triste ? MI : MI2, 0.1 * k, 0.5); break;
    case 'esplodi':
      for (let i = 0; i < 6; i++) campana(t + i * 0.04, [DO2, MI2, SOL2, DO3][i % 4], 0.08, 0.5);
      rum(t, { dur: 0.5, freq: 5000, q: 0.7, vol: 0.12, tipo: 'highpass' });
      // una sola folla ogni 1,5 s anche se l'animazione esplode più volte (vittoria)
      if (t - ultimaFolla > 1.5) { ultimaFolla = t; folla(t + 0.05, grande ? 2.6 : 1.4, grande ? 0.24 : 0.14, { boato: grande ? 0.9 : 0.4 }); }
      if (grande && t - ultimaFanfara > 3 && ['perfetto', 'jackpot', 'vittoria', 'cappotto'].includes(tipo)) { ultimaFanfara = t; fanfara(t + 0.2, [[DO, MI, SOL], [MI, SOL, DO2], [SOL, DO2, MI2]], 0.15); }
      break;
    case 'scorri': rullo(t, Math.min(2.5, (info.durata ?? 800) / 1000), 0.06); break;
    case 'lampeggia': tic(t, 0.03, (info.n ?? 0) % 2 ? 1600 : 2000); break;
    case 'tappo': { const v = 0.3 * k; burst({ t, dur: 0.03, freq: 3000, q: 2, vol: v }); tono({ t, f0: 3100, dur: 0.05, vol: v * 0.3 }); break; }
    case 'esci': if (!triste) campana(t, grande ? SOL2 : DO2, 0.06, 0.4); break;
    case 'fanfara': fanfara(t, [[DO, MI, SOL], [MI, SOL, DO2], [SOL, DO2, MI2]], 0.15); break;
    case 'folla': folla(t, info.durata ? info.durata / 1000 : 2, 0.22, { boato: 0.8 }); break;
    case 'pernacchia': {
      // pernacchia: sega bassa con vibrato veloce e rumore, che scende
      const dur = Math.min(1.6, (info.durata ?? 900) / 1000);
      const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(70, t + dur);
      lfo.frequency.value = 28; lg.gain.value = 40; lfo.connect(lg).connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 4;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.04); g.gain.setValueAtTime(0.2, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(f).connect(g).connect(preparaFx()); o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
      rum(t, { dur: dur * 0.8, freq: 400, q: 1.5, vol: 0.05 });
      break;
    }
    case 'flash': rum(t, { dur: 0.05, freq: 6000, q: 0.8, vol: 0.2, tipo: 'highpass' }); tono({ t: t + 0.02, f0: 4200, dur: 0.25, vol: 0.04 }); break;
    default: campana(t, DO2, 0.08, 0.4);
  }
}

// ---------------------------------------------------------------- musica dell'intro
// Sigla arcade di ~7 s (132 bpm, 4 battute: Do - La min - Fa - Sol, poi accordo finale), tutta sintetizzata.
// Ritorna { cue(nome), ferma() }: i cue dell'intro 3D aggiungono colpi e pubblico a tempo.
export function musicaIntro() {
  if (!pronto()) return { cue() {}, ferma() {} };
  preparaFx();
  const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(busFx);
  const t0 = ctx.currentTime + 0.05, b = 60 / 132;
  const nodi = [];
  const o = (t, f, dur, vol, tipo = 'square', f1) => {
    const x = ctx.createOscillator(); x.type = tipo; x.frequency.setValueAtTime(f, t); if (f1) x.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    x.connect(g).connect(bus); x.start(t); x.stop(t + dur + 0.05); nodi.push(x);
  };
  const cassa = (t) => o(t, 150, 0.25, 0.5, 'sine', 40);
  const rullante = (t, v = 0.25) => { const s = ctx.createBufferSource(); s.buffer = rumore; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + 0.2); nodi.push(s); o(t, 220, 0.08, v * 0.4, 'triangle'); };
  const charleston = (t) => { const s = ctx.createBufferSource(); s.buffer = rumore; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + 0.06); nodi.push(s); };
  const ACC = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]];
  const BASSI = [65.41, 55, 43.65, 49];
  const MEL = [ // [battuta, ottavo, nota Hz, ottavi di durata]
    [0, 0, 523.25, 1], [0, 1, 659.25, 1], [0, 2, 783.99, 2], [0, 4, 1046.5, 3], [0, 7, 987.77, 1],
    [1, 0, 880, 2], [1, 2, 783.99, 1], [1, 3, 659.25, 1], [1, 4, 880, 4],
    [2, 0, 698.46, 1], [2, 1, 880, 1], [2, 2, 1046.5, 2], [2, 4, 1174.66, 2], [2, 6, 1046.5, 2],
    [3, 0, 987.77, 2], [3, 2, 1174.66, 2], [3, 4, 1318.51, 2], [3, 6, 1567.98, 2],
  ];
  for (let bat = 0; bat < 4; bat++) {
    const tb = t0 + bat * 4 * b;
    for (let q = 0; q < 4; q++) {
      const t = tb + q * b;
      cassa(t); if (q % 2) rullante(t);
      charleston(t + b / 2); if (bat === 3 && q === 3) { rullante(t + b / 4, 0.18); rullante(t + b / 2, 0.2); rullante(t + 3 * b / 4, 0.22); }
      o(t, BASSI[bat], b * 0.45, 0.22, 'sawtooth'); o(t + b / 2, BASSI[bat] * 2, b * 0.4, 0.14, 'sawtooth');
    }
    for (const f of ACC[bat]) o(tb, f, 4 * b * 0.95, 0.035, 'sawtooth');
  }
  for (const [bat, ott, f, d] of MEL) { const t = t0 + bat * 4 * b + ott * b / 2; o(t, f, d * b / 2 * 0.9, 0.06, 'square'); o(t, f * 2, d * b / 2 * 0.6, 0.015, 'triangle'); }
  // accordo finale con knocker e campane
  const tf = t0 + 16 * b;
  knocker(tf, 0.6); cassa(tf); rullante(tf, 0.3);
  for (const f of [130.81, 261.63, 329.63, 392, 523.25, 659.25]) o(tf, f, 1.6, 0.05, 'sawtooth');
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => campana(tf + i * 0.06, f, 0.09, 1.2));
  let fermata = false;
  return {
    cue(nome) {
      if (fermata || !pronto()) return;
      const t = ctx.currentTime + 0.01;
      if (nome === 'pubblico') folla(t, 2.4, 0.22, { boato: 0.9 });
      else if (nome === 'tabellone') { knocker(t, 0.45); arpeggio(t + 0.05, [1046.5, 1318.5, 1568, 2093], 0.05, 0.08); }
      else if (nome === 'luci') { for (let i = 0; i < 4; i++) clac(t + i * 0.12, 0.2); }
      else if (nome === 'pista') osc(t, { f0: 300, f1: 1400, dur: 0.6, vol: 0.06, tipo: 'triangle' });
      else if (nome === 'arrivo') folla(t, 1.8, 0.16, { boato: 0.5 });
      else if (nome === 'stappo') suonaStappo(t);
      else if (nome === 'rotola') suonaRotola(t, 1.3);
      else if (nome === 'logo') { knocker(t, 0.5); [1318.5, 1568, 2093].forEach((f, i) => campana(t + 0.05 + i * 0.07, f, 0.08, 1)); }
    },
    ferma() {
      if (fermata) return; fermata = true;
      const t = ctx.currentTime;
      bus.gain.setTargetAtTime(0.0001, t, 0.08);
      setTimeout(() => { for (const n of nodi) { try { n.stop(); } catch {} } bus.disconnect(); }, 500);
    },
    durata: (16 * b + 1.6) * 1000,
  };
}

// ---------------------------------------------------------------- accesso per altri moduli audio (inni)
// Dà il contesto audio già sbloccato, l'uscita principale e il riverbero dell'arena.
export function contestoAudio() {
  if (!pronto()) return null;
  preparaFx();
  return { ctx, uscita: master, riverbero: busRiv, rumore };
}
