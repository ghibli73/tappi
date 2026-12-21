// gioco-vibra.js — vibrazione del telefono (thread gameplay).
// L'elastico che si tende (piccoli scatti a ogni tacca), lo schiocco del lancio, gli urti fra tappi e sul muro,
// e un "tremolio" negli eventi grandi. Si spegne dal menu Impostazioni; dove il telefono non vibra non fa niente.

const CHIAVE = 'tappi-vibrazione';
let attiva = (() => { try { return localStorage.getItem(CHIAVE) !== 'no'; } catch { return true; } })();
const puo = () => attiva && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let ultimo = 0, tacca = 0;

function vibra(schema, pausaMinima = 0) {
  if (!puo()) return;
  const ora = performance.now();
  if (ora - ultimo < pausaMinima) return;
  ultimo = ora;
  try { navigator.vibrate(schema); } catch {}
}

export const disponibile = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export const vibrazioneAttiva = () => attiva;
export function attivaVibrazione(si) {
  attiva = !!si;
  try { localStorage.setItem(CHIAVE, attiva ? 'si' : 'no'); } catch {}
  if (attiva) vibra(30);
}

/** Durante la mira: un colpetto a ogni decimo di tensione in più (più forte verso il massimo). */
export function tensione(t) {
  const n = Math.floor(Math.max(0, Math.min(1, t)) * 10);
  if (n > tacca) vibra(n >= 9 ? 14 : 6 + n);
  tacca = n;
}
export function azzera() { tacca = 0; }

/** Schiocco dell'elastico al lancio. */
export function scatto(intensita = 0.6) { tacca = 0; vibra(Math.round(18 + 40 * Math.min(1, intensita))); }

/** Eventi della fisica di un passo: urti fra tappi, sul muro di gomma, sulle sponde. */
export function eventi(lista) {
  if (!Array.isArray(lista) || !puo()) return;
  let forte = 0, muro = false;
  for (const x of lista) {
    const i = x.intensita ?? 0.6;
    if (x.tipo === 'urtoTappi' && i > 0.08) forte = Math.max(forte, i);
    else if (x.tipo === 'urtoMuro' && i > 0.1) { muro = true; forte = Math.max(forte, i); }
    else if (x.tipo === 'urtoSponda' && i > 0.35) forte = Math.max(forte, i * 0.5);
  }
  if (!forte) return;
  if (muro) vibra([Math.round(25 + 35 * forte), 30, 12], 70);
  else vibra(Math.round(10 + 40 * forte), 50);
}

/** Evento grande sul tabellone (perfetto, carambola, bocciata, jackpot, vittoria...). */
export function festa(tipo) {
  const schemi = {
    vittoria: [80, 60, 80, 60, 200], jackpot: [60, 40, 60, 40, 60, 40, 160], cappotto: [120, 60, 120],
    perfetto: [40, 30, 90], carambola: [30, 20, 30, 20, 60], bocciata: [70, 30, 30],
  };
  vibra(schemi[tipo] || [40, 30, 40], 200);
}
