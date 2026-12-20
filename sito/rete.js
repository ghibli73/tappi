// rete.js — partita in due fra telefoni: online (stanza con codice) e "vicini" (QR, stesso Wi-Fi/hotspot, senza internet).
// Interfaccia per il gameplay: docs/rete.md. Nessuna dipendenza da Three.js: gira anche in Node (test).
//
// Perché non Bluetooth: da una pagina web (e da un'app Play Store fatta come TWA) Chrome usa il Bluetooth
// solo per collegarsi a un accessorio, non fra due telefoni. "Vicini" usa WebRTC sulla rete locale,
// con lo scambio del collegamento tramite due codici QR: nessun server e nessun internet.
//
// Il gioco è a turni e la fisica è deterministica: si mandano solo i tiri { tensione, angolo, durezza, x }
// e ogni telefono simula. Dopo ogni tiro chi ha tirato manda le posizioni finali ("esito"): se l'altro
// telefono ha ottenuto posizioni diverse (oltre 0,01 mm) le corregge su quelle di chi ha tirato.

export const VERSIONE_PROTOCOLLO = 1;
const PREFISSO_QR = 'TAPPI1.';
const PREFISSO_PEER = 'tappi-stanza-';
const LETTERE = 'ACDEFHJKLMNPRTUVWXY3479'; // niente lettere che si confondono (O/0, I/1, B/8, S/5, G/6...)
const LUNGHEZZA_CODICE = 5;
const BATTITO_MS = 4000, PERSO_MS = 12000;
const TOLLERANZA = 1e-5; // m

// Servizio della partita online (centralino PeerJS). Si può cambiare con impostaServizioOnline({...}).
let servizioOnline = { host: '0.peerjs.com', port: 443, secure: true, path: '/', key: 'peerjs' };
let urlPeerjs = new URL('./vendor/peerjs.min.js', import.meta.url).href;
// per le prove con un centralino locale: localStorage 'tappi-rete-server' = 'host:porta' (http, senza TLS)
try {
  const s = globalThis.localStorage?.getItem('tappi-rete-server');
  if (s) { const [host, port] = s.split(':'); servizioOnline = { ...servizioOnline, host, port: +port || 9000, secure: false }; }
} catch {}
export function impostaServizioOnline(opz = {}) {
  const { urlLibreria, ...resto } = opz;
  if (urlLibreria) urlPeerjs = urlLibreria;
  servizioOnline = { ...servizioOnline, ...resto };
}

// ---------------------------------------------------------------- cosa si può fare su questo dispositivo
export function disponibilita() {
  const g = globalThis;
  const webrtc = typeof g.RTCPeerConnection === 'function';
  const fotocamera = !!g.navigator?.mediaDevices?.getUserMedia && typeof g.BarcodeDetector === 'function';
  return {
    online: webrtc && g.navigator?.onLine !== false,
    vicini: webrtc,
    leggiQR: fotocamera,          // senza: si incolla il codice a mano
    bluetooth: false,              // vedi nota in cima
  };
}

export function nuovoCodice(rnd = Math.random) {
  let c = '';
  for (let i = 0; i < LUNGHEZZA_CODICE; i++) c += LETTERE[Math.floor(rnd() * LETTERE.length)];
  return c;
}
export const normalizzaCodice = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------------------------------------------------------------- piccolo emettitore di eventi
function emettitore() {
  const m = new Map();
  return {
    on(nome, fn) { if (!m.has(nome)) m.set(nome, new Set()); m.get(nome).add(fn); return () => m.get(nome)?.delete(fn); },
    emetti(nome, dati) { for (const fn of [...(m.get(nome) || [])]) { try { fn(dati); } catch (e) { console.error(e); } } },
  };
}

// ---------------------------------------------------------------- collegamento affidabile
// "filo" = { invia(testo), chiudi(), suMessaggio, suChiuso } — un canale grezzo (DataChannel, PeerJS, prova).
// Il collegamento numera i messaggi, li tiene finché l'altro non li conferma e li rimanda dopo una
// riconnessione: così nessun tiro va perso o arriva due volte.
export function creaCollegamento() {
  const ev = emettitore();
  let filo = null, fuori = 0, dentro = 0, confermati = 0, ultimoSentito = 0, timer = null, stato = 'attesa';
  const coda = []; // { s, m }

  const grezzo = (o) => { try { filo?.invia(JSON.stringify(o)); } catch (e) { console.warn('rete: invio fallito', e); } };
  function cambia(s) { if (stato === s) return; stato = s; ev.emetti('stato', s); }
  function ricevi(testo) {
    let o; try { o = JSON.parse(testo); } catch { return; }
    ultimoSentito = Date.now();
    if (stato === 'perso') cambia('aperto');
    if (typeof o.a === 'number' && o.a > confermati) { confermati = o.a; while (coda.length && coda[0].s <= confermati) coda.shift(); }
    // 'riprendi' dopo una riconnessione; 'ciao' (battito) se l'altro non ha ancora confermato tutto: rimando
    if (o.k === 'riprendi' || (o.k === 'ciao' && coda.length)) { for (const x of coda) if (x.s > o.a) grezzo({ k: 'm', s: x.s, a: dentro, m: x.m }); return; }
    if (o.k === 'ciao') return;
    if (o.k !== 'm') return;
    if (o.s !== dentro + 1) { if (o.s > dentro + 1) grezzo({ k: 'riprendi', a: dentro }); return; } // buco: chiedi di nuovo
    dentro = o.s;
    ev.emetti('messaggio', o.m);
  }
  function battito() {
    grezzo({ k: 'ciao', a: dentro });
    if (stato === 'aperto' && Date.now() - ultimoSentito > PERSO_MS) cambia('perso');
  }
  return {
    on: ev.on,
    get stato() { return stato; },
    // collega (o ricollega dopo una caduta) un filo nuovo
    usaFilo(f) {
      if (filo && filo !== f) { try { filo.chiudi(); } catch {} }
      filo = f;
      f.suMessaggio = (t) => { if (filo === f) ricevi(t); };
      f.suChiuso = () => { if (filo !== f) return; filo = null; if (stato !== 'chiuso') cambia('perso'); ev.emetti('filoChiuso'); };
      ultimoSentito = Date.now();
      grezzo({ k: 'riprendi', a: dentro });
      clearInterval(timer); timer = setInterval(battito, BATTITO_MS);
      cambia('aperto');
    },
    invia(m) {
      const x = { s: ++fuori, m };
      coda.push(x);
      grezzo({ k: 'm', s: x.s, a: dentro, m });
    },
    chiudi() {
      clearInterval(timer); cambia('chiuso');
      try { filo?.chiudi(); } catch {}
      filo = null;
    },
  };
}

// ---------------------------------------------------------------- partita in rete (protocollo di gioco)
// ruolo 'ospite' (crea la stanza, decide tavola e ordine, è g1) o 'invitato' (g2).
export function creaPartitaRete({ ruolo, profilo, collegamento }) {
  const ev = emettitore();
  const io = ruolo === 'ospite' ? 'g1' : 'g2', lui = ruolo === 'ospite' ? 'g2' : 'g1';
  let avversario = null, numero = 0, config = null, tiri = 0;
  const tiriArrivati = new Map();      // indice -> tiro dell'avversario
  const esitiArrivati = new Map();     // indice -> esito dell'avversario
  const attesaTiro = new Map(), attesaEsito = new Map();
  const mieiEsiti = new Map();         // indice -> mie posizioni, per confrontare
  let ultimoTiratore = null;           // 'io' | 'lui', per l'indice corrente

  const invia = (m) => collegamento.invia(m);
  collegamento.on('stato', (s) => {
    if (s === 'perso') ev.emetti('perso');
    else if (s === 'aperto') ev.emetti('ritrovato');
  });
  collegamento.on('messaggio', (m) => {
    switch (m.t) {
      case 'presentazione':
        if (m.v !== VERSIONE_PROTOCOLLO) { ev.emetti('errore', { motivo: 'versione', testo: "L'altro telefono ha una versione diversa del gioco: aggiornate entrambi." }); return; }
        avversario = pulisciProfilo(m.profilo);
        ev.emetti('avversario', avversario);
        break;
      case 'inizio': if (ruolo === 'invitato') avviaPartita(m.config); break;
      case 'tiro': {
        const k = m.indice;
        tiriArrivati.set(k, m.tiro);
        const w = attesaTiro.get(k); if (w) { attesaTiro.delete(k); w(m.tiro); }
        ev.emetti('tiroAvversario', { indice: k, tiro: m.tiro });
        break;
      }
      case 'esito': {
        esitiArrivati.set(m.indice, m.tappi);
        const w = attesaEsito.get(m.indice); if (w) { attesaEsito.delete(m.indice); w(m.tappi); }
        confronta(m.indice);
        break;
      }
      case 'reazione': ev.emetti('reazione', { da: lui, emoji: String(m.emoji).slice(0, 8) }); break;
      case 'rivincita': ev.emetti('rivincitaChiesta'); break;
      case 'esco': ev.emetti('uscito'); break;
    }
  });

  function pulisciProfilo(p = {}) {
    return { nome: String(p.nome ?? '').slice(0, 24), set: String(p.set ?? 'stati'), elemento: String(p.elemento ?? ''), variante: p.variante ?? null };
  }
  function avviaPartita(c) {
    config = c; numero = c.numero; tiri = 0; ultimoTiratore = null;
    tiriArrivati.clear(); esitiArrivati.clear(); mieiEsiti.clear();
    for (const m of [attesaTiro, attesaEsito]) m.clear();
    ev.emetti('inizio', configPerQuestoTelefono());
  }
  // stessa partita vista da questo telefono: io umano, l'altro "remoto"
  function configPerQuestoTelefono() {
    return {
      numero: config.numero,
      tavola: { ...config.tavola },
      giocatori: config.giocatori.map((g) => ({ ...g, tipo: g.id === io ? 'umano' : 'remoto' })),
      io, avversario: lui, ruolo,
    };
  }
  function confronta(k) {
    const mio = mieiEsiti.get(k), suo = esitiArrivati.get(k);
    if (!mio || !suo || ultimoTiratore !== 'lui') return;
    const diversi = differenze(mio, suo);
    if (diversi.length) ev.emetti('correzione', { indice: k, tappi: suo, diversi });
  }

  const partita = {
    on: ev.on,
    ruolo, io, avversarioId: lui,
    get avversario() { return avversario; },
    get config() { return config && configPerQuestoTelefono(); },
    get stato() { return collegamento.stato; },

    // solo l'ospite: fa partire una partita (anche la rivincita). tavola = { legno, seme }.
    nuovaPartita({ tavola = {}, mio = profilo } = {}) {
      if (ruolo !== 'ospite') throw new Error('solo chi ha creato la stanza avvia la partita');
      if (!avversario) throw new Error("manca l'avversario");
      const c = {
        numero: numero + 1, tavola: { legno: tavola.legno ?? null, arena: tavola.arena ?? null, seme: tavola.seme ?? (1 + Math.floor(Math.random() * 9999)) },
        giocatori: [{ id: 'g1', ...pulisciProfilo(mio) }, { id: 'g2', ...avversario }],
      };
      invia({ t: 'inizio', config: c });
      avviaPartita(c);
      return configPerQuestoTelefono();
    },

    // giocatore "remoto" con la stessa interfaccia di un bot (bot.js): il gioco lo tratta come un bot
    // che "pensa" finché non arriva il tiro dell'altro telefono.
    giocatoreRemoto() {
      return {
        remoto: true, nome: avversario?.nome || '',
        nomeLivello: 'online', tempoDiPensiero: () => 900,
        scegliLancio: () => partita.attendiTiro(),
        osserva() {},
      };
    },
    // il mio tiro (chiamare al rilascio dell'elastico, prima di simulare)
    inviaTiro(tiro) {
      const k = ++tiri; ultimoTiratore = 'io';
      const t = { tensione: +tiro.tensione, angolo: +tiro.angolo, durezza: tiro.durezza ?? tiro.elastico, ...(tiro.x != null ? { x: +tiro.x } : {}) };
      invia({ t: 'tiro', indice: k, tiro: t });
      return k;
    },
    // il prossimo tiro dell'avversario (Promise)
    attendiTiro() {
      const k = ++tiri; ultimoTiratore = 'lui';
      if (tiriArrivati.has(k)) return Promise.resolve(tiriArrivati.get(k));
      return new Promise((r) => attesaTiro.set(k, r));
    },
    // a fine di OGNI tiro (mio o suo), con le posizioni di tutti i tappi in pista:
    // tappi = [{ id, x, z, fuori }]. Se ho tirato io le mando; se ha tirato lui confronto e,
    // se serve, arriva l'evento 'correzione' (e la Promise risolve con le posizioni giuste).
    fineTiro(tappi) {
      const k = tiri, pos = tappi.map((t) => ({ id: String(t.id), x: +t.x, z: +t.z, fuori: !!t.fuori }));
      mieiEsiti.set(k, pos);
      if (ultimoTiratore === 'io') { invia({ t: 'esito', indice: k, tappi: pos }); return Promise.resolve(null); }
      confronta(k);
      if (esitiArrivati.has(k)) { const s = esitiArrivati.get(k); return Promise.resolve(differenze(pos, s).length ? s : null); }
      return new Promise((r) => attesaEsito.set(k, (s) => r(differenze(pos, s).length ? s : null)));
    },
    reazione(emoji) { invia({ t: 'reazione', emoji: String(emoji).slice(0, 8) }); },
    chiediRivincita() { invia({ t: 'rivincita' }); },
    esci() { try { invia({ t: 'esco' }); } catch {} setTimeout(() => { collegamento.chiudi(); partita._chiudi?.(); }, 300); },
  };
  // presentazione appena il collegamento è su (e di nuovo dopo una riconnessione non serve: è in coda affidabile)
  invia({ t: 'presentazione', v: VERSIONE_PROTOCOLLO, profilo: pulisciProfilo(profilo) });
  return partita;
}

export function differenze(a, b) {
  const mb = new Map(b.map((t) => [t.id, t]));
  const out = [];
  for (const t of a) {
    const u = mb.get(t.id);
    if (!u) { out.push(t.id); continue; }
    if (!!t.fuori !== !!u.fuori || Math.abs(t.x - u.x) > TOLLERANZA || Math.abs(t.z - u.z) > TOLLERANZA) out.push(t.id);
    mb.delete(t.id);
  }
  for (const id of mb.keys()) out.push(id);
  return out;
}

// ---------------------------------------------------------------- filo WebRTC (DataChannel)
function filoDaCanale(dc, pc) {
  const f = { invia: (t) => { if (dc.readyState === 'open') dc.send(t); }, chiudi: () => { try { dc.close(); pc?.close(); } catch {} }, suMessaggio: null, suChiuso: null };
  dc.onmessage = (e) => f.suMessaggio?.(e.data);
  dc.onclose = () => f.suChiuso?.();
  pc?.addEventListener?.('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') f.suChiuso?.(); });
  return f;
}
const apertoDC = (dc) => new Promise((ok, ko) => {
  if (dc.readyState === 'open') return ok();
  dc.addEventListener('open', () => ok(), { once: true });
  dc.addEventListener('close', () => ko(new Error('canale chiuso')), { once: true });
});

// ---------------------------------------------------------------- VICINI: WebRTC + QR, senza server
// Nessun server STUN: si usano solo gli indirizzi della rete locale (Wi-Fi comune o hotspot di uno dei due).
async function raccogliCandidati(pc, ms = 2500) {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise((r) => {
    const t = setTimeout(r, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
  });
}
// SDP compresso (deflate) in base64url, per stare in un QR leggibile da uno schermo
async function comprimi(testo) {
  const dati = new TextEncoder().encode(testo);
  let byte = dati, z = 'n';
  if (typeof CompressionStream === 'function') {
    byte = new Uint8Array(await new Response(new Blob([dati]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    z = 'z';
  }
  let s = ''; for (const b of byte) s += String.fromCharCode(b);
  return z + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function decomprimi(t) {
  const z = t[0], b64 = t.slice(1).replace(/-/g, '+').replace(/_/g, '/');
  const s = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const byte = Uint8Array.from(s, (c) => c.charCodeAt(0));
  if (z !== 'z') return new TextDecoder().decode(byte);
  return await new Response(new Blob([byte]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
// righe non necessarie a un DataChannel: rendono il QR più leggero
function sfoltisci(sdp) {
  return sdp.split(/\r?\n/).filter((r) => r && !/^a=(extmap-allow-mixed|msid-semantic)/.test(r)).join('\r\n') + '\r\n';
}
async function codificaQR(tipo, desc) {
  return PREFISSO_QR + tipo + '.' + await comprimi(sfoltisci(desc.sdp));
}
async function decodificaQR(testo, tipoAtteso) {
  const t = String(testo || '').trim();
  const i = t.indexOf(PREFISSO_QR);
  if (i < 0) throw new Error('Questo non è un codice di Tappi');
  const [tipo, corpo] = t.slice(i + PREFISSO_QR.length).split('.');
  if (tipo !== tipoAtteso) throw new Error(tipoAtteso === 'O' ? 'Questo è il codice di risposta: va inquadrato dal telefono che ha creato la partita' : 'Questo è il codice di invito: va inquadrato dall\'altro telefono');
  return { type: tipo === 'O' ? 'offer' : 'answer', sdp: await decomprimi(corpo) };
}

// Telefono A: crea l'invito. Ritorna { testo (da mostrare come QR), accetta(testoRisposta) -> Promise<filo> }
export async function invitoVicini({ iceServers = [] } = {}) {
  const pc = new RTCPeerConnection({ iceServers });
  const dc = pc.createDataChannel('tappi', { ordered: true });
  await pc.setLocalDescription(await pc.createOffer());
  await raccogliCandidati(pc);
  const testo = await codificaQR('O', pc.localDescription);
  return {
    testo,
    async accetta(risposta) {
      await pc.setRemoteDescription(await decodificaQR(risposta, 'R'));
      await Promise.race([apertoDC(dc), scadenza(20000, 'I telefoni non si vedono: siete sullo stesso Wi-Fi o hotspot?')]);
      return filoDaCanale(dc, pc);
    },
    annulla() { try { pc.close(); } catch {} },
  };
}
// Telefono B: legge l'invito e prepara la risposta. Ritorna { testo (QR da mostrare ad A), collegato: Promise<filo> }
export async function rispostaVicini(invito, { iceServers = [] } = {}) {
  const offerta = await decodificaQR(invito, 'O');
  const pc = new RTCPeerConnection({ iceServers });
  const canale = new Promise((r) => { pc.ondatachannel = (e) => r(e.channel); });
  await pc.setRemoteDescription(offerta);
  await pc.setLocalDescription(await pc.createAnswer());
  await raccogliCandidati(pc);
  const testo = await codificaQR('R', pc.localDescription);
  const collegato = (async () => {
    const dc = await Promise.race([canale, scadenza(120000, "Il telefono che ha creato la partita non ha inquadrato la risposta")]);
    await apertoDC(dc);
    return filoDaCanale(dc, pc);
  })();
  return { testo, collegato, annulla() { try { pc.close(); } catch {} } };
}
const scadenza = (ms, testo) => new Promise((_, ko) => setTimeout(() => ko(new Error(testo)), ms));

// ---------------------------------------------------------------- ONLINE: PeerJS (stanza con codice)
let caricamentoPeer = null;
function caricaPeerjs() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  if (!caricamentoPeer) caricamentoPeer = new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = urlPeerjs; s.async = true;
    s.onload = () => (globalThis.Peer ? ok(globalThis.Peer) : ko(new Error('PeerJS non caricato')));
    s.onerror = () => { caricamentoPeer = null; ko(new Error('PeerJS non caricato')); };
    document.head.append(s);
  });
  return caricamentoPeer;
}
const filoDaPeer = (conn) => {
  const f = { invia: (t) => { if (conn.open) conn.send(t); }, chiudi: () => { try { conn.close(); } catch {} }, suMessaggio: null, suChiuso: null };
  conn.on('data', (d) => f.suMessaggio?.(typeof d === 'string' ? d : JSON.stringify(d)));
  conn.on('close', () => f.suChiuso?.());
  conn.on('error', () => f.suChiuso?.());
  return f;
};
const testoErrorePeer = (e) => ({
  'peer-unavailable': 'Stanza non trovata: controlla il codice (o l\'amico ha chiuso la stanza).',
  'unavailable-id': 'Codice già in uso, riprova.',
  network: 'Non riesco a raggiungere il servizio online: controlla la connessione.',
  'server-error': 'Il servizio online non risponde, riprova fra poco.',
  'browser-incompatible': 'Questo browser non supporta il gioco online.',
}[e?.type] || 'Collegamento non riuscito, riprova.');

// Crea la stanza. eventi: suFilo(filo) a ogni (ri)collegamento dell'amico.
export async function creaStanzaOnline({ suFilo, suErrore, codice } = {}) {
  const Peer = await caricaPeerjs();
  for (let prova = 0; prova < 4; prova++) {
    const c = codice || nuovoCodice();
    const peer = new Peer(PREFISSO_PEER + c, { ...servizioOnline, debug: 0 });
    try {
      await new Promise((ok, ko) => { peer.once('open', ok); peer.once('error', ko); });
    } catch (e) {
      try { peer.destroy(); } catch {}
      if (e?.type === 'unavailable-id' && !codice) continue;
      throw new Error(testoErrorePeer(e));
    }
    peer.on('connection', (conn) => {
      conn.on('open', () => suFilo?.(filoDaPeer(conn)));
    });
    peer.on('disconnected', () => { setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch {} }, 1500); });
    peer.on('error', (e) => { if (e?.type !== 'peer-unavailable') suErrore?.(new Error(testoErrorePeer(e))); });
    return { codice: c, chiudi: () => { try { peer.destroy(); } catch {} } };
  }
  throw new Error('Non riesco a creare la stanza, riprova.');
}

// Entra nella stanza dell'amico. Ritorna { filo, ricollega() -> Promise<filo>, chiudi() }
export async function entraStanzaOnline(codice) {
  const Peer = await caricaPeerjs();
  const c = normalizzaCodice(codice);
  if (c.length !== LUNGHEZZA_CODICE) throw new Error(`Il codice ha ${LUNGHEZZA_CODICE} caratteri`);
  const peer = new Peer({ ...servizioOnline, debug: 0 });
  await new Promise((ok, ko) => { peer.once('open', ok); peer.once('error', (e) => ko(new Error(testoErrorePeer(e)))); });
  peer.on('disconnected', () => { setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch {} }, 1500); });
  const collega = () => new Promise((ok, ko) => {
    const conn = peer.connect(PREFISSO_PEER + c, { reliable: true, serialization: 'raw' });
    const t = setTimeout(() => ko(new Error('La stanza non risponde: controlla il codice.')), 15000);
    const err = (e) => { clearTimeout(t); ko(new Error(testoErrorePeer(e))); };
    peer.once('error', err);
    conn.on('open', () => { clearTimeout(t); peer.off('error', err); ok(filoDaPeer(conn)); });
  });
  const filo = await collega();
  return { codice: c, filo, ricollega: collega, chiudi: () => { try { peer.destroy(); } catch {} } };
}

// ---------------------------------------------------------------- comodità: dal filo alla partita
// ospite: chiamata una volta; i fili successivi (riconnessioni) vanno a collegamento.usaFilo
export function partitaSuFilo({ ruolo, profilo, filo, alChiudere }) {
  const collegamento = creaCollegamento();
  collegamento.usaFilo(filo);
  const p = creaPartitaRete({ ruolo, profilo, collegamento });
  p.collegamento = collegamento;
  p._chiudi = alChiudere;
  return p;
}

// ---------------------------------------------------------------- PROVA: due schede dello stesso browser
// (BroadcastChannel). Utile per provare la partita su un solo computer: ?rete=prova-ABCDE
export function filoProva(codice, ruolo) {
  const bc = new BroadcastChannel('tappi-prova-' + codice);
  const io = ruolo, lui = ruolo === 'ospite' ? 'invitato' : 'ospite';
  const f = { invia: (t) => bc.postMessage({ da: io, t }), chiudi: () => bc.close(), suMessaggio: null, suChiuso: null };
  bc.onmessage = (e) => { if (e.data?.da === lui) f.suMessaggio?.(e.data.t); };
  return f;
}
