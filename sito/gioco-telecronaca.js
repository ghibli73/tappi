// gioco-telecronaca.js — telecronaca a voce in italiano (thread gameplay).
// Usa la sintesi vocale del telefono (Web Speech API, voce italiana di Android/Google): nessun file audio,
// i nomi dei giocatori e delle nazioni si pronunciano al volo. Se il dispositivo non ha voci, resta muta.
// Frasi brevi, tante varianti, una sola alla volta: gli eventi grandi hanno sempre la loro, i piccoli solo a volte.

const CHIAVE = 'tappi-telecronaca';
const sintesi = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
let attiva = (() => { try { return localStorage.getItem(CHIAVE) !== 'no'; } catch { return true; } })();
let voce = null, ultimaFrase = 0, ultimoTesto = '';

function scegliVoce() {
  if (!sintesi) return null;
  const v = sintesi.getVoices().filter((x) => /^it(-|_|$)/i.test(x.lang));
  // preferenze: voce Google o "naturale"/"enhanced", poi una qualsiasi italiana
  voce = v.find((x) => /google/i.test(x.name)) || v.find((x) => /natural|enhanced|premium|neural/i.test(x.name)) || v[0] || null;
  return voce;
}
if (sintesi) { scegliVoce(); sintesi.addEventListener?.('voiceschanged', scegliVoce); }

export const disponibile = () => !!sintesi || !!clip || typeof Audio !== 'undefined';
export const telecronacaAttiva = () => attiva;
export function attivaTelecronaca(si) {
  attiva = !!si;
  try { localStorage.setItem(CHIAVE, attiva ? 'si' : 'no'); } catch {}
  if (!attiva) zitto();
}
export function zitto() { try { sintesi?.cancel(); } catch {} try { inCorso?.ferma(); } catch {} inCorso = null; }

/** Da chiamare in un gesto (tocco): alcuni browser sbloccano la voce solo così. */
export function sblocca() {
  if (!sintesi || !attiva) return;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'it-IT'; sintesi.speak(u); } catch {}
}

const a = (lista) => lista[Math.floor(Math.random() * lista.length)];
const cm = (d) => {
  if (d == null) return '';
  const c = d * 100;
  if (c < 0.1) return 'meno di un millimetro';
  if (c < 1) { const mm = Math.round(c * 10); return mm === 1 ? 'un millimetro' : `${mm} millimetri`; }
  return `${String(Math.round(c * 10) / 10).replace('.', ',')} centimetri`;
};

// frasi per tipo di evento; n = nome del giocatore (di solito la nazione)
const FRASI = {
  perfetto: (n, e) => a([`Incredibile! ${n} a ${cm(e.distanza)} dal muro! Perfetto!`, `Ma che tiro! ${n} bacia la gomma, perfetto!`,
    `Signori, questo è un capolavoro! ${n}, tiro perfetto!`, `Da non credere! ${n} si ferma a un soffio dal muro!`]),
  fascia3: (n) => a([`${n} nella zona rossa, tre punti!`, `Bellissimo! ${n} prende il tre!`, `Wow, ${n}! Tre punti pesanti.`, `Che precisione, ${n}! Fascia da tre.`]),
  carambola: (n) => a([`Carambolaaa! ${n} manda in tilt la pista!`, `Che carambola! Tappi dappertutto!`, `${n} fa il biliardo! Carambola!`]),
  bocciata: (n, e) => a([`Bocciata! ${n} spazza via l'avversario!`, `Boom! ${n} colpisce e porta via${e.punti < 0 ? ` ${-e.punti} punti` : ''}!`,
    `Che bocciata di ${n}! Il pubblico è in piedi!`, `Colpito e affondato! Bocciata di ${n}!`]),
  scontro: (n) => a([`Scontro tra tappi!`, `Crash! ${n} va dritto addosso!`, `Che botta!`]),
  rimbalzo: (n) => a([`Rimbalza sulla gomma e resta dentro! Bravo ${n}!`, `Troppo forte, ma la gomma lo salva!`, `${n} sfrutta il rimbalzo!`]),
  sponda: (n) => a([`Di sponda! Che geometria, ${n}!`, `${n} gioca di sponda, e va a segno!`]),
  sorpasso: (n) => a([`Sorpasso! Adesso è ${n} in punto!`, `${n} passa davanti!`, `Cambia tutto: ${n} in punto!`]),
  autogol: (n) => a([`Oh no, ${n} colpisce il suo tappo!`, `Autogol per ${n}! Che sfortuna.`]),
  fuori: (n) => a([`Fuori! Peccato per ${n}.`, `${n} esagera, tappo fuori.`, `Niente da fare, è fuori.`]),
  corto: (n) => a([`Corto! Serviva più elastico, ${n}.`, `Troppo timido, ${n}!`]),
  jackpot: (n) => a([`JACKPOT! ${n} mette tutti i tappi nella zona rossa! Leggendario!`, `Jackpot! Cinque tappi da tre per ${n}! Non si era mai visto!`]),
  cappotto: (n) => a([`Cappotto! ${n} lascia l'avversario a zero!`, `${n} non lascia nemmeno le briciole! Cappotto!`]),
  matchPoint: (n, e) => a([`Match point! ${e.sottotitolo || ''}`, `Attenzione, siamo al match point!`, `Si decide tutto qui: match point!`]),
  vittoria: (n, e) => a([`È finita! Vince ${n}! ${e.punti ?? ''} punti!`, `${n} campione! Che partita, signori!`, `Vittoria per ${n}! Il pubblico esplode!`]),
  turno: (n) => a([`Tocca a ${n}.`, `Ora ${n}.`, `Pronto ${n}.`, `Vediamo ${n}.`]),
  fineMano: (n, e) => e.sottotitolo ? `Fine della mano. ${e.sottotitolo.replace(/·/g, ',')}` : 'Fine della mano.',
  inizio: (n, e) => a([`Benvenuti all'arena dei tappi! Oggi ${e.sottotitolo}. Si gioca a ${e.punti} punti!`, `Buonasera e benvenuti! ${e.sottotitolo}: chi arriva a ${e.punti} vince!`]),
  mano: (n, e) => a([`Mano numero ${e.punti}. Si riparte!`, `Comincia la mano ${e.punti}.`]),
  // spiritosi ed esaltanti
  ciabattata: (n) => a([`Ma cos'era quella, ${n}? Una ciabattata!`, `Il tappo si è addormentato sulla linea!`, `${n}, l'elastico era scarico?`]),
  boomerang: (n) => a([`Boomerang! La gomma lo rimanda a casa!`, `Troppa forza, ${n}: torna indietro come un boomerang!`]),
  quasi: (n, e) => a([`Per un pelo! ${n} manca il tre di pochissimo!`, `Noooo, a un soffio dalla fascia da tre!`]),
  siluro: (n) => a([`Un siluro! ${n} spara a tutta velocità!`, `Che missile, ${n}!`]),
  dueSuDue: (n) => a([`Due su due! ${n} non sbaglia più!`, `Ancora tre punti per ${n}! È in stato di grazia!`]),
  treSuTre: (n, e) => a([`${e.serie ?? 3} su ${e.serie ?? 3}! ${n} è inarrestabile!`, `Ancora tre punti per ${n}, ${e.serie ?? 3} di fila!`]),
  pariMillimetro: () => a([`Fotofinish! Meno di un millimetro tra i due tappi!`, `Al millimetro! Servirà il righello!`]),
  record: (n, e) => a([`Nuovo record per ${n}!`, `${n} batte il suo record! ${cm(e.distanza)} dal muro!`]),
  // storico delle squadre (a inizio partita): il testo è già pronto nel sottotitolo
  storicoSerie: (n, e) => e.sottotitolo, storicoCrisi: (n, e) => e.sottotitolo, storicoFavorita: (n, e) => e.sottotitolo,
  storicoRecord: (n, e) => e.sottotitolo, storicoRivale: (n, e) => e.sottotitolo, storicoDebutto: (n, e) => e.sottotitolo,
};
// tipi senza clip proprie: si usa una clip registrata che dice la cosa giusta senza numeri sbagliati
// (tre +3 di fila: la clip "Due su due!" sarebbe falsa, quella della fascia da tre no)
const ALIAS_CLIP = { treSuTre: 'fascia3' };
const ALIAS_SPALLA = { treSuTre: 'dueSuDue' };
// i piccoli parlano solo a volte, per non riempire tutto di voce
const PROBABILITA = { scontro: 0.45, rimbalzo: 0.6, sponda: 0.7, sorpasso: 0.7, autogol: 0.8, fuori: 0.5, corto: 0.4, turno: 0.3, fascia3: 0.8 };
const GRANDI = new Set(['perfetto', 'carambola', 'bocciata', 'jackpot', 'cappotto', 'vittoria', 'matchPoint', 'inizio',
  'ciabattata', 'boomerang', 'quasi', 'siluro', 'dueSuDue', 'treSuTre', 'pariMillimetro', 'record',
  'storicoSerie', 'storicoCrisi', 'storicoFavorita', 'storicoRecord', 'storicoRivale', 'storicoDebutto']);

const SENZA_CLIP_OK = new Set(['ciabattata', 'boomerang', 'quasi', 'siluro', 'dueSuDue', 'pariMillimetro', 'record',
  'storicoSerie', 'storicoCrisi', 'storicoFavorita', 'storicoRecord', 'storicoRivale', 'storicoDebutto']);
// ---------------------------------------------------------------- voce registrata
// Frasi registrate da un telecronista: un file per tipo di evento (audio/telecronaca/<tipo>.mp3) con le frasi
// una dopo l'altra; elenco.json dice dove sta ognuna: { tipo: { file, clip: [[inizio s, durata s], ...] } }.
// Hanno la precedenza sulla sintesi vocale; se mancano (o il file non si carica) parla la voce del telefono.
// Si suonano con un <audio> per file (mp3 a bitrate costante, quindi il salto al punto giusto è preciso):
// niente decodifica in memoria di tutti i file, che sul telefono peserebbe decine di MB.
let clip = null, ultimoClip = 0, ultimoPezzo = '';
let inCorso = null; // { ferma(), fine (ms) }
const urlBase = new URL('./audio/telecronaca/', import.meta.url);
fetch(new URL('elenco.json', urlBase)).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') { clip = j; for (const f of new Set(Object.values(j).map((v) => v.file))) lettore(f); } }).catch(() => {});
const lettori = new Map(); // file -> HTMLAudioElement
// Il file intero si scarica in memoria e si suona da un blob: così il salto al punto giusto è preciso anche
// dove il server non permette di leggere un pezzo di file (l'app Android legge gli asset solo dall'inizio).
const blob = new Map(); // file -> Promise<url|null>
function preparaBlob(file) {
  if (!blob.has(file)) blob.set(file, fetch(new URL(file, urlBase)).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null));
  return blob.get(file);
}
function lettore(file) {
  if (!lettori.has(file)) {
    const au = new Audio(); au.preload = 'auto'; au.dataset.pronto = '';
    lettori.set(file, au);
    preparaBlob(file).then((u) => { au.src = u || new URL(file, urlBase).href; au.dataset.pronto = '1'; au.load(); });
  }
  return lettori.get(file);
}
// ultime frasi dette per ogni tipo: non si ripetono finché ce ne sono altre
const recenti = new Map();
function scegli(chiave, n) {
  const r = recenti.get(chiave) || [];
  const libere = [...Array(n).keys()].filter((i) => !r.includes(i));
  const i = (libere.length ? libere : [...Array(n).keys()])[Math.floor(Math.random() * (libere.length || n))];
  r.push(i); while (r.length > Math.max(0, Math.min(4, n - 1))) r.shift();
  recenti.set(chiave, r);
  return i;
}
function suonaClip(e, grande, chiave = e.tipo) {
  const voce = clip?.[chiave];
  const lista = voce?.clip;
  if (!Array.isArray(lista) || !lista.length || typeof Audio === 'undefined') return false;
  const ora = performance.now();
  const occupato = inCorso && ora < inCorso.fine;
  if (occupato && !grande && ora - ultimoClip < 3000) return true; // un piccolo non interrompe
  const i = scegli(chiave, lista.length);
  ultimoPezzo = `${chiave}${i}`; ultimoClip = ora;
  const [inizio, durata] = lista[i];
  try { inCorso?.ferma(); } catch {}
  try {
    const au = lettore(voce.file);
    if (!au.dataset.pronto || au.readyState < 1) return false; // file non ancora caricato: meglio tacere che dire la frase sbagliata
    let t = 0;
    const via = () => {
      clearTimeout(t);
      if (Math.abs(au.currentTime - inizio) > 0.25) { au.pause(); return; } // salto non riuscito: niente frase a caso
      t = setTimeout(() => au.pause(), (durata + 0.08) * 1000); au.play().catch(() => {});
    };
    au.pause();
    au.currentTime = inizio;
    if (au.seeking) au.addEventListener('seeked', via, { once: true }); else via();
    inCorso = { ferma() { clearTimeout(t); au.removeEventListener('seeked', via); au.pause(); }, fine: ora + durata * 1000 + 300, voce: chiave.startsWith('spalla:') ? 2 : 1, au };
  } catch (err) { console.error(err); return false; }
  return true;
}
export const voceRegistrata = () => !!clip;
/** Vero se un telecronista sta parlando o la spalla sta per rispondere: il gioco aspetta prima del turno dopo. */
export function staCommentando() {
  const ora = performance.now();
  if (spallaAttesa && ora < spallaAttesa) return true;
  if (inCorso?.au && !inCorso.au.paused && ora < inCorso.fine) return true;
  return !!sintesi?.speaking;
}
/** Chi sta parlando adesso: 1 (telecronista), 2 (spalla) o 0. Per animare i telecronisti disegnati. */
export function chiParla() {
  if (!inCorso?.au || inCorso.au.paused) return sintesi?.speaking ? 1 : 0;
  return performance.now() < inCorso.fine ? inCorso.voce : 0;
}

// ---------------------------------------------------------------- seconda voce (commento tecnico)
// Dopo la frase del telecronista, a volte risponde la "spalla" (clip 'spalla:<tipo>' in voce2.mp3);
// fra un tiro e l'altro ogni tanto dice la sua ('spalla:attesa'). Così il commento è a due e meno ripetitivo.
let timerSpalla = 0, ultimaSpalla = 0, spallaAttesa = 0;
function spalla(tipo, dopoMs, probabilita) {
  const k = `spalla:${tipo}`;
  if (!clip?.[k] || Math.random() > probabilita) return;
  clearTimeout(timerSpalla);
  spallaAttesa = performance.now() + dopoMs + 3500; // finché la spalla non ha detto la sua il commento è "in corso"
  timerSpalla = setTimeout(() => {
    spallaAttesa = 0;
    const ora = performance.now();
    if (inCorso && ora < inCorso.fine - 250) return; // il telecronista sta ancora parlando di altro
    if (ora - ultimaSpalla < 4000) return;
    ultimaSpalla = ora;
    suonaClip({ tipo }, true, k); // 'true': il telecronista ha finito, la spalla non deve aspettare la pausa dei piccoli
  }, dopoMs);
}

/** Commenta un evento (stesso formato degli eventi del tabellone). */
export function commenta(e) {
  if (!attiva || !e?.tipo) return;
  const grandeC = GRANDI.has(e.tipo);
  const ck = clip?.[e.tipo] ? e.tipo : clip?.[ALIAS_CLIP[e.tipo]] ? ALIAS_CLIP[e.tipo] : null;
  if (ck) {
    if (!grandeC && Math.random() > (PROBABILITA[e.tipo] ?? 0.6)) return;
    if (suonaClip(e, grandeC, ck) && inCorso) spalla(ALIAS_SPALLA[e.tipo] || ck, Math.max(300, inCorso.fine - performance.now() - 50), grandeC ? 0.6 : 0.35);
    return;
  }
  if (e.tipo === 'turno' && clip) return; // prima del tiro si sta zitti (la persona non vuole frasi prima dei tiri)
  // con la voce registrata non si mescola la voce del telefono per i tipi registrati; per i tipi nuovi senza clip
  // parla la voce del telefono, se c'è (non nella WebView dell'app)
  if (clip && !SENZA_CLIP_OK.has(e.tipo)) return;
  if (!sintesi) return;
  const f = FRASI[e.tipo]; if (!f) return;
  const grande = GRANDI.has(e.tipo);
  if (!grande && Math.random() > (PROBABILITA[e.tipo] ?? 0.6)) return;
  const ora = performance.now();
  // un piccolo non interrompe il cronista che sta parlando; un grande sì
  if (!grande && sintesi.speaking && ora - ultimaFrase < 2500) return;
  let testo = f(e.giocatore?.nome || '', e).replace(/\s+/g, ' ').trim();
  if (testo === ultimoTesto) testo = f(e.giocatore?.nome || '', e);
  ultimoTesto = testo; ultimaFrase = ora;
  try {
    if (grande) sintesi.cancel();
    const u = new SpeechSynthesisUtterance(testo);
    u.lang = 'it-IT'; if (voce || scegliVoce()) u.voice = voce;
    // tono da telecronista: più veloce e acuto quando c'è da urlare
    u.rate = grande ? 1.12 : 1.05; u.pitch = grande ? 1.15 : 1; u.volume = 1;
    sintesi.speak(u);
  } catch (err) { console.error(err); }
}
