// classifiche.js — Classifiche e statistiche del gioco dei tappi.
// Modulo ES senza dipendenze (non usa Three.js). Salvataggio in localStorage,
// con ripiego in memoria se non disponibile (Node, navigazione privata, storage pieno).
// Unità SI: distanze in metri. Risultato di un lancio = distanza dal muro finale (minore = meglio).
// Un lancio "fuori" (uscito di pista, fermo prima della linea) non ha distanza.
//
// Interfaccia completa: docs/classifiche.md

const CHIAVE_PREDEFINITA = 'tappi.classifiche.v1';
const VERSIONE_SCHEMA = 1;
const MAX_PARTITE_IN_CRONOLOGIA = 300;
const MAX_LANCI_RECORD = 100;
export const DUREZZE_ELASTICO = [1, 2, 3, 4, 5];
/** Lanci regolari a testa in una partita (regola della persona: 5, più eventuali extra). */
export const LANCI_REGOLARI = 5;

// ---------------------------------------------------------------- archivio

function creaArchivio(storage, chiave) {
  let memoria = null;
  const s = storage !== undefined ? storage : (() => {
    try {
      const ls = globalThis.localStorage;
      const k = '__tappi_prova__';
      ls.setItem(k, '1'); ls.removeItem(k);
      return ls;
    } catch { return null; }
  })();
  return {
    persistente: !!s,
    leggi() {
      if (!s) return memoria;
      try { const t = s.getItem(chiave); return t ? JSON.parse(t) : null; } catch { return null; }
    },
    scrivi(dati) {
      if (!s) { memoria = dati; return true; }
      try { s.setItem(chiave, JSON.stringify(dati)); return true; } catch { memoria = dati; return false; }
    },
  };
}

function datiVuoti() {
  return { versione: VERSIONE_SCHEMA, giocatori: {}, stati: {}, partite: [], recordLanci: [], partitaInCorso: null };
}

const contatoriLanci = () => ({ lanci: 0, validi: 0, nulli: 0, somma: 0, migliore: null });
function aggiungiLancio(c, l) {
  c.lanci++;
  if (l.nullo) { c.nulli++; return; }
  c.validi++; c.somma += l.distanza;
  c.migliore = c.migliore == null ? l.distanza : Math.min(c.migliore, l.distanza);
}

function statsVuote(g) {
  return {
    id: g.id, nome: g.nome, tipo: g.tipo, livello: g.livello, stato: g.stato,
    partite: 0, vittorie: 0, pareggi: 0, podi: 0, punti: 0,
    lanci: 0, lanciValidi: 0, lanciNulli: 0, lanciExtra: 0, muriToccati: 0,
    sommaDistanze: 0, migliorDistanza: null, sommaMiglioriPartita: 0,
    serieVittorie: 0, serieVittorieMax: 0,
    primaPartita: null, ultimaPartita: null,
    perElastico: {},   // durezza -> contatoriLanci
    perStato: {},      // codice stato -> partite giocate con quello stato
  };
}

function statoVuoto(codice, nome) {
  return { codice, nome: nome || nomeStato(codice), partite: 0, vittorie: 0, lanci: 0, lanciValidi: 0, sommaDistanze: 0, migliorDistanza: null, giocatori: [] };
}

const arrotonda = (x, n = 3) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);
const nuovoId = () => 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
const media = (somma, n) => (n ? arrotonda(somma / n, 5) : null);

/** Id stabile di un giocatore: g.id se c'è, altrimenti il nome (prefisso "bot:" per i bot). */
export function idGiocatore(g) {
  if (g.id != null) return String(g.id);
  const nome = g.nome ?? g.giocatore ?? '?';
  return (g.tipo === 'bot' ? 'bot:' : '') + nome;
}

// Stato rappresentato: accetta 'IT', { codice:'IT', nome:'Italia' } o { id:'IT', nome }.
function normalizzaStato(s, nome) {
  if (s == null || s === '') return null;
  if (typeof s === 'string') return { codice: s.toUpperCase(), nome: nome || null };
  const codice = String(s.codice ?? s.id ?? s.iso ?? s.nome).toUpperCase();
  return { codice, nome: s.nome || nome || null };
}

/** Nome italiano di uno stato dal codice ISO ('DE' -> 'Germania'), se il browser lo sa. */
export function nomeStato(codice) {
  try { return new Intl.DisplayNames(['it'], { type: 'region' }).of(codice) || codice; } catch { return codice; }
}

const normalizzaGiocatore = g => {
  const st = normalizzaStato(g.stato ?? g.nazione ?? g.bandiera, g.nomeStato);
  return {
    id: idGiocatore(g), nome: g.nome ?? g.giocatore ?? String(g.id),
    tipo: g.tipo || 'umano', livello: g.livello ?? g.livelloBot ?? null,
    stato: st?.codice ?? null, nomeStato: st?.nome ?? null,
    tappo: g.tappo ?? null,
  };
};

const durezzaValida = d => (Number.isInteger(+d) && +d >= 1 && +d <= 5 ? +d : null);

// Ordinamento righe di classifica di una partita.
// Con i punti (regola delle manche): più punti, poi somma distanze minore.
// Senza: miglior distanza (minore), poi la seconda migliore, ecc. Chi non ha lanci validi è ultimo.
function confrontaRisultati(a, b) {
  if (a.punti != null || b.punti != null) {
    const dp = (b.punti ?? 0) - (a.punti ?? 0);
    if (dp) return dp;
    const sa = a.sommaDistanze ?? Infinity, sb = b.sommaDistanze ?? Infinity;
    return Math.abs(sa - sb) > 1e-6 ? sa - sb : 0;
  }
  const n = Math.max(a.distanze.length, b.distanze.length);
  for (let i = 0; i < n; i++) {
    const x = a.distanze[i] ?? Infinity, y = b.distanze[i] ?? Infinity;
    if (Math.abs(x - y) > 1e-6) return x - y;
  }
  return 0;
}

function assegnaPosizioni(righe) {
  righe.sort(confrontaRisultati);
  righe.forEach((r, i) => {
    r.posizione = i > 0 && confrontaRisultati(r, righe[i - 1]) === 0 ? righe[i - 1].posizione : i + 1;
  });
  return righe;
}

/**
 * Regola dei punti (scelta della persona, 2026-12-20): a fine mano ogni tappo vale secondo la sua distanza dal muro:
 * sotto 5 cm 3 punti, sotto 20 cm 2, sotto 50 cm 1 (limiti esclusi, come in gioco.js), oltre o fuori 0. Nessun bonus per il più vicino.
 * La partita si gioca su più mani e vince chi arriva per primo a 11 punti (PUNTI_VITTORIA, deciso dal gameplay).
 */
export const REGOLA_PUNTI = Object.freeze({ fasce: Object.freeze([[0.05, 3], [0.20, 2], [0.50, 1]]) });
export const PUNTI_VITTORIA = 11;

/** Punti di un singolo tappo dalla sua distanza dal muro in metri (null = fuori). */
export function puntiTappo(distanza, regola = REGOLA_PUNTI) {
  if (distanza == null) return 0;
  for (const [entro, punti] of regola.fasce) if (distanza < entro) return punti;
  return 0;
}

/**
 * Punti di una partita: somma dei punti di tutti i tappi di tutte le mani (distanza finale a fine mano).
 * @param {Array<{idGiocatore,distanza,nullo,manche}>} lanci
 * @param {string[]} idGiocatori
 * @returns {Object<string,number>} punti per id giocatore
 */
export function calcolaPunti(lanci, idGiocatori, regola = REGOLA_PUNTI) {
  const punti = Object.fromEntries(idGiocatori.map(id => [id, 0]));
  for (const l of lanci) if (!l.nullo) punti[l.idGiocatore] = (punti[l.idGiocatore] ?? 0) + puntiTappo(l.distanza, regola);
  return punti;
}

function righePartita(p, extra = {}) {
  const calcolati = calcolaPunti(p.lanci, p.giocatori.map(g => g.id));
  return p.giocatori.map(g => {
    const ls = p.lanci.filter(x => x.idGiocatore === g.id);
    const validi = ls.filter(x => !x.nullo);
    const distanze = validi.map(x => x.distanza).sort((a, b) => a - b);
    const e = extra[g.id] || {};
    return {
      id: g.id, nome: g.nome, tipo: g.tipo, livello: g.livello,
      stato: g.stato, nomeStato: g.nomeStato, tappo: e.tappo ?? g.tappo,
      distanze,
      migliore: e.migliorDistanza ?? distanze[0] ?? null,
      media: media(distanze.reduce((s, x) => s + x, 0), distanze.length),
      sommaDistanze: e.sommaDistanze ?? (distanze.length ? arrotonda(distanze.reduce((s, x) => s + x, 0), 5) : null),
      punti: e.punti ?? calcolati[g.id],
      lanci: ls.length, nulli: ls.length - validi.length,
      extra: ls.filter(x => x.extra).length,
      muriToccati: ls.filter(x => x.toccatoMuro).length,
      elastici: [...new Set(ls.map(x => x.elastico).filter(x => x != null))].sort(),
    };
  });
}

// ---------------------------------------------------------------- classe principale

export class Classifiche {
  /**
   * @param {object} [opz]
   * @param {Storage|null} [opz.storage] storage da usare (null = solo memoria). Predefinito: localStorage.
   * @param {string} [opz.chiave] chiave di salvataggio.
   */
  constructor(opz = {}) {
    this._archivio = creaArchivio(opz.storage, opz.chiave || CHIAVE_PREDEFINITA);
    this._ascoltatori = {};
    const d = this._archivio.leggi();
    this._d = d && d.versione === VERSIONE_SCHEMA ? { ...datiVuoti(), ...d } : datiVuoti();
  }

  get persistente() { return this._archivio.persistente; }

  // ----------------------------------------------------------- eventi
  on(evento, cb) { (this._ascoltatori[evento] ||= []).push(cb); return () => this.off(evento, cb); }
  off(evento, cb) { this._ascoltatori[evento] = (this._ascoltatori[evento] || []).filter(f => f !== cb); }
  _emetti(evento, dati) { for (const cb of this._ascoltatori[evento] || []) { try { cb(dati); } catch (e) { console.error(e); } } }
  _salva() { this._archivio.scrivi(this._d); this._emetti('aggiornamento', null); }

  // ----------------------------------------------------------- registrazione

  /**
   * Inizia una partita. Facoltativo: registraLancio la avvia da solo al primo lancio con un nuovo partitaId.
   * @param {object} info
   * @param {Array<{id?,nome,tipo?:'umano'|'bot',livello?|livelloBot?,stato?,tappo?}>} info.giocatori
   * @param {string} [info.id] id della partita (altrimenti generato)
   * @param {number} [info.lanciPerGiocatore=5] lanci regolari per giocatore (esclusi gli extra)
   * @param {number} [info.manche]
   * @param {string} [info.modalita]
   * @param {number} [info.lunghezzaPista] metri
   * @returns {string} id della partita
   */
  iniziaPartita(info) {
    if (!info || !Array.isArray(info.giocatori) || info.giocatori.length === 0) {
      throw new Error('iniziaPartita: serve almeno un giocatore');
    }
    if (this._d.partitaInCorso) this.annullaPartita();
    const p = {
      id: info.id != null ? String(info.id) : nuovoId(),
      inizio: Date.now(), fine: null,
      modalita: info.modalita || 'classica',
      lanciPerGiocatore: info.lanciPerGiocatore ?? LANCI_REGOLARI,
      manche: info.manche ?? null,
      lunghezzaPista: info.lunghezzaPista ?? null,
      giocatori: info.giocatori.map(normalizzaGiocatore),
      lanci: [],
    };
    this._d.partitaInCorso = p;
    this._salva();
    this._emetti('partitaIniziata', p);
    return p.id;
  }

  /**
   * Registra un lancio.
   * @param {object} l
   * @param {string} [l.partitaId] se diverso dalla partita in corso, ne avvia una nuova
   * @param {string} [l.idGiocatore] oppure l.giocatore / l.nome (nome del giocatore)
   * @param {'umano'|'bot'} [l.tipo]  @param {string} [l.livelloBot]
   * @param {string|object} [l.stato] stato rappresentato, codice ISO 3166 alfa-2 ('IT') o {codice,nome}
   * @param {number|null} l.distanza metri dal muro (>= 0); null se fuori
   * @param {boolean} [l.fuori] (o l.nullo) lancio che non vale
   * @param {number} [l.elastico] durezza dell'elastico 1..5
   * @param {boolean} [l.extra] true per i lanci oltre i 5 regolari (spareggio)
   * @param {number} [l.tensione] 0..1   @param {number} [l.angolo] rad   @param {number} [l.manche]
   * @param {string} [l.tappo]  @param {boolean} [l.toccatoMuro]
   * @returns {object} il lancio registrato, con `record` (nuovo record assoluto) e `personale`
   */
  registraLancio(l) {
    let p = this._d.partitaInCorso;
    const idP = l.partitaId ?? l.idPartita;
    if (!p || (idP != null && p.id !== String(idP))) {
      this.iniziaPartita({ id: idP, giocatori: [{ ...l, nome: l.nome ?? l.giocatore }] });
      p = this._d.partitaInCorso;
    }
    const idG = l.idGiocatore != null ? String(l.idGiocatore) : idGiocatore({ ...l, id: undefined, nome: l.nome ?? l.giocatore });
    let g = p.giocatori.find(x => x.id === idG);
    if (!g) {
      if (l.giocatore == null && l.nome == null) throw new Error('registraLancio: giocatore sconosciuto ' + idG);
      g = normalizzaGiocatore({ ...l, id: idG, nome: l.nome ?? l.giocatore });
      p.giocatori.push(g);
    }
    // lo stato può arrivare solo coi lanci
    if (!g.stato && (l.stato ?? l.nazione)) Object.assign(g, (({ stato, nomeStato }) => ({ stato, nomeStato }))(normalizzaGiocatore(l)));
    if (!g.tappo && l.tappo) g.tappo = l.tappo;

    const nullo = !!(l.nullo || l.fuori);
    const valida = !nullo && typeof l.distanza === 'number' && isFinite(l.distanza) && l.distanza >= 0;
    const n = p.lanci.filter(x => x.idGiocatore === g.id).length + 1;
    // lanci regolari contati per mano: la partita può avere più mani
    const nMano = p.lanci.filter(x => x.idGiocatore === g.id && (x.manche ?? null) === (l.manche ?? null)).length + 1;
    const lancio = {
      idGiocatore: g.id, n,
      extra: l.extra != null ? !!l.extra : (p.lanciPerGiocatore != null && nMano > p.lanciPerGiocatore),
      manche: l.manche ?? null,
      distanza: valida ? arrotonda(l.distanza, 5) : null,
      nullo: !valida,
      toccatoMuro: !!l.toccatoMuro || (valida && l.distanza === 0),
      elastico: durezzaValida(l.elastico ?? l.durezza),
      forza: l.tensione ?? l.forza ?? null, angolo: l.angolo ?? null,
      tappo: l.tappo ?? g.tappo ?? null,
      t: Date.now(),
    };
    p.lanci.push(lancio);

    let record = false, personale = false;
    if (valida) {
      const migliore = this._d.recordLanci[0];
      const inPartita = p.lanci.filter(x => !x.nullo && x !== lancio).map(x => x.distanza);
      record = lancio.distanza < Math.min(migliore?.distanza ?? Infinity, ...inPartita);
      const st = this._d.giocatori[g.id];
      const mieiInPartita = p.lanci.filter(x => x.idGiocatore === g.id && !x.nullo && x !== lancio).map(x => x.distanza);
      personale = lancio.distanza < Math.min(st?.migliorDistanza ?? Infinity, ...mieiInPartita);
    }
    this._salva();
    const esito = { ...lancio, record, personale };
    this._emetti('lancioRegistrato', esito);
    return esito;
  }

  /**
   * Chiude la partita in corso, calcola la classifica e aggiorna le statistiche.
   * @param {object} [opz]
   * @param {string[]} [opz.vincitori] id dei vincitori, se il gameplay li decide con regole proprie
   * @param {Object<string,{punti?,sommaDistanze?,migliorDistanza?,tappo?}>} [opz.punteggi] per id giocatore
   * @returns {object|null} risultato (vedi docs/classifiche.md)
   */
  terminaPartita(opz = {}) {
    const p = this._d.partitaInCorso;
    if (!p) return null;
    p.fine = opz.fine ?? Date.now();

    const righe = assegnaPosizioni(righePartita(p, opz.punteggi));
    const vincitori = opz.vincitori?.map(String)
      ?? righe.filter(r => r.posizione === 1 && (r.migliore != null || (r.punti ?? 0) > 0)).map(r => r.id);
    // con vincitori decisi dal gameplay, li porto in cima
    if (opz.vincitori) {
      righe.sort((a, b) => (vincitori.includes(b.id) - vincitori.includes(a.id)) || confrontaRisultati(a, b));
      righe.forEach((r, i) => { r.posizione = vincitori.includes(r.id) ? 1 : (i > 0 && confrontaRisultati(r, righe[i - 1]) === 0 && !vincitori.includes(righe[i - 1].id) ? righe[i - 1].posizione : i + 1); });
    }

    const risultato = {
      id: p.id, inizio: p.inizio, fine: p.fine, modalita: p.modalita,
      lunghezzaPista: p.lunghezzaPista, lanciPerGiocatore: p.lanciPerGiocatore, manche: p.manche,
      classifica: righe.map(({ distanze, ...r }) => r),
      vincitori,
      lanciExtra: p.lanci.filter(x => x.extra).length,
      lanci: p.lanci,
    };

    const pareggio = vincitori.length > 1;
    const statiVisti = new Set();
    for (const r of righe) {
      const g = p.giocatori.find(x => x.id === r.id);
      const ls = p.lanci.filter(x => x.idGiocatore === r.id);
      const vinto = vincitori.includes(r.id);

      // giocatore
      const st = this._d.giocatori[r.id] ||= statsVuote(g);
      Object.assign(st, { nome: g.nome, tipo: g.tipo, livello: g.livello, stato: g.stato ?? st.stato });
      st.partite++;
      if (vinto && !pareggio) st.vittorie++;
      if (vinto && pareggio) st.pareggi++;
      if (vinto) { st.serieVittorie++; st.serieVittorieMax = Math.max(st.serieVittorieMax, st.serieVittorie); }
      else st.serieVittorie = 0;
      if (r.posizione <= 3 && p.giocatori.length > 1) st.podi++;
      st.punti += r.punti ?? 0;
      st.lanci += r.lanci; st.lanciNulli += r.nulli; st.lanciValidi += r.distanze.length;
      st.lanciExtra += r.extra; st.muriToccati += r.muriToccati;
      st.sommaDistanze += r.distanze.reduce((s, x) => s + x, 0);
      if (r.migliore != null) {
        st.sommaMiglioriPartita += r.migliore;
        st.migliorDistanza = st.migliorDistanza == null ? r.migliore : Math.min(st.migliorDistanza, r.migliore);
      }
      for (const l of ls) if (l.elastico != null) aggiungiLancio(st.perElastico[l.elastico] ||= contatoriLanci(), l);
      if (g.stato) st.perStato[g.stato] = (st.perStato[g.stato] || 0) + 1;
      st.primaPartita ??= p.inizio;
      st.ultimaPartita = p.fine;

      // stato rappresentato
      if (g.stato) {
        const s = this._d.stati[g.stato] ||= statoVuoto(g.stato, g.nomeStato);
        if (g.nomeStato && g.nomeStato !== g.stato) s.nome = g.nomeStato;
        s.partite++;
        if (vinto && !statiVisti.has(g.stato)) s.vittorie++;
        statiVisti.add(g.stato);
        s.lanci += r.lanci; s.lanciValidi += r.distanze.length;
        s.sommaDistanze += r.distanze.reduce((a, x) => a + x, 0);
        if (r.migliore != null) s.migliorDistanza = s.migliorDistanza == null ? r.migliore : Math.min(s.migliorDistanza, r.migliore);
        if (!s.giocatori.includes(g.id)) s.giocatori.push(g.id);
      }
    }

    for (const l of p.lanci) {
      if (l.nullo) continue;
      const g = p.giocatori.find(x => x.id === l.idGiocatore);
      this._d.recordLanci.push({
        distanza: l.distanza, idGiocatore: g.id, nome: g.nome, tipo: g.tipo, livello: g.livello,
        stato: g.stato, idPartita: p.id, data: l.t, tappo: l.tappo, elastico: l.elastico,
        extra: l.extra, toccatoMuro: l.toccatoMuro,
      });
    }
    this._d.recordLanci.sort((a, b) => a.distanza - b.distanza || a.data - b.data);
    this._d.recordLanci.length = Math.min(this._d.recordLanci.length, MAX_LANCI_RECORD);

    this._d.partite.unshift(risultato);
    this._d.partite.length = Math.min(this._d.partite.length, MAX_PARTITE_IN_CRONOLOGIA);
    this._d.partitaInCorso = null;
    this._salva();
    this._emetti('partitaTerminata', risultato);
    return risultato;
  }

  /**
   * Chiude una partita col formato che manda il gameplay (docs/gioco.md).
   * e = { partitaId, data, manche, vincitore, giocatori:[{ nome, tipo, livelloBot, stato, tappo, punti, sommaDistanze, migliorDistanza }] }
   */
  registraPartita(e) {
    const giocatori = (e.giocatori || []).map(normalizzaGiocatore);
    let p = this._d.partitaInCorso;
    if (!p || (e.partitaId != null && p.id !== String(e.partitaId))) {
      this.iniziaPartita({ id: e.partitaId, giocatori, manche: e.manche, lanciPerGiocatore: e.lanciPerGiocatore });
      p = this._d.partitaInCorso;
    }
    for (const g of giocatori) {
      const x = p.giocatori.find(y => y.id === g.id);
      if (!x) p.giocatori.push(g);
      else for (const k of ['stato', 'nomeStato', 'tappo', 'livello']) if (g[k] != null) x[k] = g[k];
    }
    if (e.manche != null) p.manche = e.manche;
    const punteggi = {};
    (e.giocatori || []).forEach((g, i) => { punteggi[giocatori[i].id] = { punti: g.punti, sommaDistanze: g.sommaDistanze, migliorDistanza: g.migliorDistanza, tappo: g.tappo }; });
    let vincitori;
    if (e.vincitori) vincitori = e.vincitori.map(v => typeof v === 'object' ? idGiocatore(v) : (giocatori.find(g => g.nome === v || g.id === v)?.id ?? String(v)));
    else if (e.vincitore != null && e.vincitore !== '') {
      const v = e.vincitore;
      vincitori = [typeof v === 'object' ? idGiocatore(v) : (giocatori.find(g => g.nome === v || g.id === v)?.id ?? String(v))];
    }
    return this.terminaPartita({ vincitori, punteggi, fine: e.data ? Date.parse(e.data) || undefined : undefined });
  }

  /** Scarta la partita in corso senza registrarla nelle statistiche. */
  annullaPartita() {
    if (!this._d.partitaInCorso) return;
    const p = this._d.partitaInCorso;
    this._d.partitaInCorso = null;
    this._salva();
    this._emetti('partitaAnnullata', p);
  }

  /** Partita in corso (copia), o null. */
  partitaInCorso() { return this._d.partitaInCorso ? structuredClone(this._d.partitaInCorso) : null; }

  /** Classifica provvisoria della partita in corso (per l'HUD), ordinata per miglior distanza. */
  classificaPartitaInCorso() {
    const p = this._d.partitaInCorso;
    if (!p) return [];
    return assegnaPosizioni(righePartita(p)).map(({ distanze, ...r }) => r);
  }

  // ----------------------------------------------------------- lettura

  /** Statistiche di un giocatore con valori derivati, o null. */
  statisticheGiocatore(id) {
    const st = this._d.giocatori[String(id)];
    if (!st) return null;
    const perElastico = {};
    for (const [d, c] of Object.entries(st.perElastico || {})) perElastico[d] = { ...c, media: media(c.somma, c.validi), percentualeNulli: c.lanci ? arrotonda(100 * c.nulli / c.lanci, 1) : 0 };
    const elasticoPreferito = Object.entries(perElastico).sort((a, b) => b[1].lanci - a[1].lanci)[0]?.[0];
    const elasticoMigliore = Object.entries(perElastico).filter(([, c]) => c.validi >= 3).sort((a, b) => a[1].media - b[1].media)[0]?.[0];
    return {
      ...st,
      perElastico,
      elasticoPreferito: elasticoPreferito != null ? +elasticoPreferito : null,
      elasticoMigliore: elasticoMigliore != null ? +elasticoMigliore : null,
      mediaDistanza: media(st.sommaDistanze, st.lanciValidi),
      mediaMigliorePartita: media(st.sommaMiglioriPartita, st.partite),
      percentualeVittorie: st.partite ? arrotonda(100 * st.vittorie / st.partite, 1) : 0,
      percentualeNulli: st.lanci ? arrotonda(100 * st.lanciNulli / st.lanci, 1) : 0,
    };
  }

  /** Tutti i giocatori conosciuti, con statistiche derivate. */
  giocatori() { return Object.keys(this._d.giocatori).map(id => this.statisticheGiocatore(id)); }

  /**
   * Classifica dei giocatori.
   * @param {object} [opz]
   * @param {'vittorie'|'percentuale'|'migliore'|'media'|'punti'} [opz.criterio='vittorie']
   * @param {'tutti'|'umani'|'bot'} [opz.tipo='tutti']
   * @param {string} [opz.stato] solo chi ha come stato attuale questo codice
   * @param {number} [opz.minimoPartite=0]
   * @param {number} [opz.limite=20]
   */
  classificaGiocatori(opz = {}) {
    const { criterio = 'vittorie', tipo = 'tutti', stato, minimoPartite = 0, limite = 20 } = opz;
    const inf = x => (x == null ? Infinity : x);
    const ordini = {
      vittorie: (a, b) => b.vittorie - a.vittorie || b.percentualeVittorie - a.percentualeVittorie || inf(a.migliorDistanza) - inf(b.migliorDistanza),
      percentuale: (a, b) => b.percentualeVittorie - a.percentualeVittorie || b.partite - a.partite,
      migliore: (a, b) => inf(a.migliorDistanza) - inf(b.migliorDistanza),
      media: (a, b) => inf(a.mediaDistanza) - inf(b.mediaDistanza),
      punti: (a, b) => b.punti - a.punti || b.vittorie - a.vittorie,
    };
    if (!ordini[criterio]) throw new Error('classificaGiocatori: criterio sconosciuto ' + criterio);
    return this.giocatori()
      .filter(g => tipo === 'tutti' || (tipo === 'umani' ? g.tipo !== 'bot' : g.tipo === 'bot'))
      .filter(g => !stato || g.stato === String(stato).toUpperCase())
      .filter(g => g.partite >= minimoPartite)
      .sort(ordini[criterio])
      .slice(0, limite)
      .map((g, i) => ({ posizione: i + 1, ...g }));
  }

  /**
   * Classifica degli stati rappresentati (medagliere delle nazioni).
   * @param {object} [opz] { criterio:'vittorie'|'migliore'|'media', limite=50 }
   */
  classificaStati(opz = {}) {
    const { criterio = 'vittorie', limite = 50 } = opz;
    const inf = x => (x == null ? Infinity : x);
    const righe = Object.values(this._d.stati).map(s => ({
      ...s,
      giocatori: s.giocatori.length,
      mediaDistanza: media(s.sommaDistanze, s.lanciValidi),
      percentualeVittorie: s.partite ? arrotonda(100 * s.vittorie / s.partite, 1) : 0,
    }));
    const ordini = {
      vittorie: (a, b) => b.vittorie - a.vittorie || b.percentualeVittorie - a.percentualeVittorie || inf(a.migliorDistanza) - inf(b.migliorDistanza),
      migliore: (a, b) => inf(a.migliorDistanza) - inf(b.migliorDistanza),
      media: (a, b) => inf(a.mediaDistanza) - inf(b.mediaDistanza),
    };
    return righe.sort(ordini[criterio] || ordini.vittorie).slice(0, limite).map((s, i) => ({ posizione: i + 1, ...s }));
  }

  /**
   * Statistiche per durezza dell'elastico (1..5), su tutti i giocatori o su uno.
   * @returns {Array<{durezza,lanci,validi,nulli,media,migliore,percentualeNulli}>}
   */
  statisticheElastici(opz = {}) {
    const fonti = opz.idGiocatore != null ? [this._d.giocatori[String(opz.idGiocatore)]].filter(Boolean) : Object.values(this._d.giocatori);
    return DUREZZE_ELASTICO.map(d => {
      const c = contatoriLanci();
      for (const st of fonti) {
        const x = st.perElastico?.[d];
        if (!x) continue;
        c.lanci += x.lanci; c.validi += x.validi; c.nulli += x.nulli; c.somma += x.somma;
        if (x.migliore != null) c.migliore = c.migliore == null ? x.migliore : Math.min(c.migliore, x.migliore);
      }
      return { durezza: d, lanci: c.lanci, validi: c.validi, nulli: c.nulli, media: media(c.somma, c.validi), migliore: c.migliore, percentualeNulli: c.lanci ? arrotonda(100 * c.nulli / c.lanci, 1) : 0 };
    });
  }

  /**
   * Migliori lanci di sempre (più vicini al muro).
   * @param {object} [opz] { limite=10, tipo:'tutti'|'umani'|'bot', idGiocatore, stato, elastico }
   */
  classificaLanci(opz = {}) {
    const { limite = 10, tipo = 'tutti', idGiocatore: idG, stato, elastico } = opz;
    return this._d.recordLanci
      .filter(l => tipo === 'tutti' || (tipo === 'umani' ? l.tipo !== 'bot' : l.tipo === 'bot'))
      .filter(l => idG == null || l.idGiocatore === String(idG))
      .filter(l => !stato || l.stato === String(stato).toUpperCase())
      .filter(l => elastico == null || elastico === '' || l.elastico === +elastico)
      .slice(0, limite)
      .map((l, i) => ({ posizione: i + 1, ...l }));
  }

  /** Ultime partite, dalla più recente. @param {object} [opz] { limite=20, idGiocatore, stato } */
  cronologia(opz = {}) {
    const { limite = 20, idGiocatore: idG, stato } = opz;
    return this._d.partite
      .filter(p => idG == null || p.classifica.some(r => r.id === String(idG)))
      .filter(p => !stato || p.classifica.some(r => r.stato === String(stato).toUpperCase()))
      .slice(0, limite);
  }

  /** Numeri generali. */
  riepilogo() {
    const gs = Object.values(this._d.giocatori);
    return {
      partite: this._d.partite.length,
      giocatori: gs.length,
      stati: Object.keys(this._d.stati).length,
      lanci: gs.reduce((s, g) => s + g.lanci, 0),
      record: this._d.recordLanci[0] || null,
    };
  }

  // ----------------------------------------------------------- manutenzione

  esporta() { return JSON.stringify(this._d); }
  importa(json) {
    const d = typeof json === 'string' ? JSON.parse(json) : json;
    if (!d || d.versione !== VERSIONE_SCHEMA) throw new Error('importa: formato non valido');
    this._d = { ...datiVuoti(), ...d };
    this._salva();
  }
  azzera() { this._d = datiVuoti(); this._salva(); }
  rimuoviGiocatore(id) {
    delete this._d.giocatori[String(id)];
    this._d.recordLanci = this._d.recordLanci.filter(l => l.idGiocatore !== String(id));
    this._salva();
  }
}

// ---------------------------------------------------------------- formattazione

/** Distanza leggibile, con tre decimali: sotto 1 m in centimetri ("6,103 cm"), da 1 m in su in metri ("1,254 m"). */
export function formattaDistanza(m) {
  if (m == null) return '—';
  const f = x => x.toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  return m < 1 ? f(m * 100) + ' cm' : f(m) + ' m';
}

/** Emoji della bandiera da codice ISO alfa-2 ('IT' -> 🇮🇹). Stringa vuota se il codice non è di 2 lettere. */
export function bandiera(codice) {
  if (!codice || !/^[A-Za-z]{2}$/.test(codice)) return '';
  return String.fromCodePoint(...[...codice.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}

// Icone 3D dei tappi con le bandiere (tappi-bandiere.js, modulo dei tappi). Caricate solo nel browser e
// facoltative: se mancano si usano le emoji delle bandiere.
let icone = null;
let caricamentoIcone = null;
function caricaIcone() {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return caricamentoIcone ||= import('./tappi-bandiere.js').then(m => {
    icone = m;
    // le bandiere vere arrivano a richiesta: quando una è pronta ridisegno le viste aperte (una volta per frame)
    let attesa = false;
    m.suBandieraPronta?.(() => {
      if (attesa) return;
      attesa = true;
      requestAnimationFrame(() => { attesa = false; for (const f of vistePerIcone) f(); });
    });
    return m;
  }).catch(() => null);
}
const vistePerIcone = new Set();
function iconaStato(codice, lato = 24) {
  if (!codice) return '';
  try {
    if (icone?.iconaTappoURL && (!icone.haBandiera || icone.haBandiera(codice))) {
      return `<img class="cl-icona" src="${icone.iconaTappoURL(codice, lato)}" width="${lato}" height="${lato}" alt="${esc(codice)}">`;
    }
  } catch { /* ripiego sotto */ }
  return bandiera(codice) || esc(codice);
}

const fmtData = t => new Date(t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const etichettaGiocatore = g =>
  (g.stato ? `<span class="cl-band" title="${esc(g.nomeStato || g.stato)}">${iconaStato(g.stato)}</span> ` : '')
  + esc(g.nome)
  + (g.tipo === 'bot' ? ` <span class="cl-bot">🤖${g.livello != null ? ' ' + esc(g.livello) : ''}</span>` : '');
const medaglia = pos => ({ 1: '🥇', 2: '🥈', 3: '🥉' }[pos] || pos);
const percento = x => (x ?? 0).toLocaleString('it-IT') + '%';

// ---------------------------------------------------------------- interfaccia grafica (DOM)

const CSS = `
/* stile "latta smaltata / insegna da bar anni '60", allineato alle variabili --latta-* di index.html */
.cl-pannello{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:1000;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));box-sizing:border-box;
  background:var(--grana,none),var(--venature,none),radial-gradient(120% 80% at 50% 0%,#7a4a24,#4a2a12 55%,#2a160a)}
.cl-scheda{width:min(760px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;padding:10px 6px 6px;
  background:radial-gradient(circle at 14px 14px,#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),radial-gradient(circle at calc(100% - 14px) 14px,#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),radial-gradient(circle at 14px calc(100% - 14px),#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),radial-gradient(circle at calc(100% - 14px) calc(100% - 14px),#fff 0 1.5px,#8f877a 2.5px,#5b554b 4.5px,#0000 5px),
    var(--grana,none),linear-gradient(160deg,#fbf5e4 0,var(--latta-crema,#f6edd6) 45%,var(--latta-crema2,#efe0bd) 100%);
  border:5px solid var(--latta-rosso,#c8221d);border-radius:20px;
  box-shadow:inset 0 0 0 3px var(--latta-crema,#f6edd6),inset 0 0 0 5px #b8955a,0 3px 0 var(--latta-rosso-scuro,#7e1411),0 14px 34px #0007;
  animation:clEntra .5s cubic-bezier(.2,1.3,.4,1) both;transform-origin:50% -40px}
@keyframes clEntra{0%{opacity:0;transform:translateY(-36px) rotate(-5deg)}60%{opacity:1;transform:translateY(4px) rotate(1.5deg)}100%{transform:none}}
@media (prefers-reduced-motion:reduce){.cl-scheda{animation:none}}
.cl-radice,.cl-scheda,.cl-pannello{font:17px/1.5 Nunito,system-ui,sans-serif;color:var(--latta-nero,#1d1a17)}
.cl-radice{background:transparent;display:flex;flex-direction:column;min-height:0;min-width:0;width:100%;max-height:100%;overflow:hidden;box-sizing:border-box}
.cl-testa{flex:none;display:flex;align-items:center;gap:12px;padding:12px 16px 6px}
.cl-testa h2{margin:0;flex:1;min-width:0;font:400 clamp(26px,7vw,30px)/1.1 "Lilita One",Nunito,sans-serif;letter-spacing:.5px;color:var(--latta-rosso,#c8221d);text-shadow:0 2px 0 #fff,0 3px 0 #0002;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cl-indietro{flex:none;width:48px;height:48px;min-width:48px;margin:0;padding:0 0 4px;border:0;border-radius:50%;cursor:pointer;color:var(--latta-nero,#1d1a17);font:400 32px/1 Nunito,sans-serif;
  background:radial-gradient(circle at 35% 30%,#fffaf0,#d9ccab);box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 3px 0 #3d2511}
.cl-indietro:active{box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 1px 0 #3d2511;transform:translateY(2px)}
.cl-schede{flex:none;display:flex;gap:8px;padding:8px 14px 12px;overflow-x:auto;overflow-y:hidden;white-space:nowrap;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.cl-schede button{flex:none;width:auto;min-width:0;height:auto;min-height:48px;margin:0 0 4px;line-height:1.2;padding:10px 16px;border:0;border-radius:18px;cursor:pointer;white-space:nowrap;
  font:400 17px "Lilita One",Nunito,sans-serif;letter-spacing:.3px;color:var(--latta-nero,#1d1a17);text-shadow:none;
  background:linear-gradient(180deg,#fffaf0,#efe3c6);box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 4px 0 #8a7a55,0 6px 10px #0002}
.cl-schede button.attiva{color:#fff6de;text-shadow:0 1px 0 #0005;background:linear-gradient(180deg,#e4433d 0,var(--latta-rosso,#c8221d) 55%,#a91a16 100%);box-shadow:inset 0 0 0 2px #ffffff55,inset 0 2px 0 #ffffff66,0 4px 0 var(--latta-rosso-scuro,#7e1411),0 6px 10px #0003}
.cl-corpo{flex:1;min-height:0;padding:6px 14px 18px;overflow-y:auto;overflow-x:hidden;min-width:0}
.cl-filtri{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
.cl-filtri select{min-height:48px;max-width:100%;font:700 16px Nunito,sans-serif;color:var(--latta-nero,#1d1a17);padding:0 12px;border-radius:12px;border:2px solid var(--latta-nero,#1d1a17);background:#fffdf6;box-shadow:inset 0 2px 0 #0000000d}
.cl-scorri{overflow-x:auto;max-width:100%;background:#fffdf6;border-radius:14px;box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 3px 0 #8a7a55}
.cl-tab{width:100%;border-collapse:collapse;font-size:16px}
.cl-tab th{text-align:left;font:400 15px "Lilita One",Nunito,sans-serif;letter-spacing:.4px;color:var(--latta-blu,#0d4f7a);border-bottom:2px solid var(--latta-nero,#1d1a17);padding:10px 8px;white-space:nowrap}
.cl-tab td{padding:10px 8px;border-bottom:1px solid #e4d6b3;vertical-align:middle}
.cl-tab tr:last-child td{border-bottom:0}
.cl-tab td.n,.cl-tab th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.cl-tab tr.cl-vince td{background:linear-gradient(#f7d98a,var(--latta-oro,#e9b44c));font-weight:800}
.cl-tab tr[data-id]{cursor:pointer}
.cl-band{display:inline-block;vertical-align:middle;margin-right:4px}
.cl-icona{vertical-align:middle;display:inline-block}
.cl-bot,.cl-nota{font-size:14px;color:#4d5964}
.cl-vuoto{color:#4d5964;text-align:center;padding:28px 12px;background:#fffdf6;border-radius:14px;box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17)}
.cl-titolo{font:400 24px/1.1 "Lilita One",Nunito,sans-serif;letter-spacing:.3px;color:var(--latta-rosso,#c8221d);margin:4px 0 12px}
.cl-sottotitolo{font:400 20px/1.1 "Lilita One",Nunito,sans-serif;letter-spacing:.3px;color:var(--latta-blu,#0d4f7a);margin:20px 0 8px}
.cl-griglia{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.cl-cella{background:var(--grana,none),linear-gradient(160deg,#fffdf6,var(--latta-crema2,#efe0bd));border-radius:14px;padding:10px 12px;box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 3px 0 #8a7a55}
.cl-cella b{display:block;font:400 24px/1.2 "Lilita One",Nunito,sans-serif;color:var(--latta-blu,#0d4f7a);font-variant-numeric:tabular-nums}
.cl-cella span{font-size:14px;color:#4d5964;line-height:1.3;display:block}
.cl-barra{display:inline-block;height:10px;border-radius:5px;background:var(--latta-rosso,#c8221d);box-shadow:inset 0 0 0 1px var(--latta-rosso-scuro,#7e1411)}
.cl-azioni{display:flex;flex-direction:column;gap:12px;margin-top:16px}
.cl-azioni button{width:100%;margin:0;min-height:52px;padding:10px 16px;border:0;border-radius:18px;cursor:pointer;font:400 20px "Lilita One",Nunito,sans-serif;letter-spacing:.3px;color:var(--latta-nero,#1d1a17);text-shadow:none;
  background:linear-gradient(180deg,#fffaf0,#efe3c6);box-shadow:inset 0 0 0 2px var(--latta-nero,#1d1a17),0 4px 0 #8a7a55,0 6px 10px #0002}
.cl-azioni button.grande{min-height:60px;border-radius:20px;color:#fff6de;font-size:28px;letter-spacing:2px;text-shadow:0 1px 0 #0005;
  background:linear-gradient(180deg,#e94a42,var(--latta-rosso,#c8221d) 60%,#9f1813);box-shadow:inset 0 0 0 3px #fff6de,inset 0 0 0 6px var(--latta-rosso,#c8221d),0 6px 0 var(--latta-rosso-scuro,#7e1411),0 12px 20px #0006}
.cl-azioni button:active,.cl-schede button:active{transform:translateY(3px)}
.cl-avviso{position:fixed;top:max(18px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:1001;max-width:90vw;text-align:center;pointer-events:none;transition:opacity .4s;
  padding:10px 20px;border-radius:14px;color:#fff6de;font:400 18px "Lilita One",Nunito,sans-serif;letter-spacing:.5px;
  background:var(--grana,none),linear-gradient(#174f7a,#0b3554);border:3px solid var(--latta-crema,#f6edd6);box-shadow:0 0 0 3px var(--latta-blu,#0d4f7a),0 10px 24px #0008}
@media (max-width:520px){.cl-tab .cl-opz,.cl-tab th.cl-opz2,.cl-tab td.cl-opz2{display:none}.cl-tab{font-size:15px}.cl-tab td,.cl-tab th{padding:9px 5px}}
`;

function iniettaCss(doc) {
  if (doc.getElementById('cl-stile')) return;
  const st = doc.createElement('style');
  st.id = 'cl-stile'; st.textContent = CSS;
  doc.head.appendChild(st);
}

function creaPannello(titolo, alChiudere) {
  iniettaCss(document);
  const fondo = document.createElement('div');
  fondo.className = 'cl-pannello';
  fondo.innerHTML = `<div class="cl-scheda" role="dialog" aria-label="${esc(titolo)}">
    <div class="cl-testa"><button class="cl-indietro" aria-label="Indietro">‹</button><h2>${esc(titolo)}</h2></div>
    <div class="cl-contenuto" style="display:flex;flex-direction:column;min-height:0;flex:1"></div></div>`;
  const pulizie = [];
  const chiudi = () => { fondo.remove(); document.removeEventListener('keydown', tasto); pulizie.forEach(f => f()); alChiudere?.(); };
  const tasto = e => { if (e.key === 'Escape') chiudi(); };
  fondo.querySelector('.cl-indietro').onclick = chiudi;
  fondo.addEventListener('click', e => { if (e.target === fondo) chiudi(); });
  document.addEventListener('keydown', tasto);
  document.body.appendChild(fondo);
  return { fondo, contenuto: fondo.querySelector('.cl-contenuto'), chiudi, pulizie };
}

function tabellaLanci(righe) {
  if (!righe.length) return '<div class="cl-vuoto">Nessun lancio registrato.</div>';
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>#</th><th>Giocatore</th><th class="n">Dal muro</th><th class="n">Elastico</th><th class="cl-opz">Data</th></tr></thead><tbody>
    ${righe.map(l => `<tr data-id="${esc(l.idGiocatore)}"><td>${medaglia(l.posizione)}</td><td>${etichettaGiocatore(l)}</td><td class="n">${formattaDistanza(l.distanza)}${l.toccatoMuro ? ' 🧱' : ''}${l.extra ? ' <span class="cl-nota">extra</span>' : ''}</td><td class="n">${l.elastico ?? '—'}</td><td class="cl-opz">${fmtData(l.data)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function tabellaGiocatori(righe) {
  if (!righe.length) return '<div class="cl-vuoto">Nessuna partita giocata.</div>';
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>#</th><th>Giocatore</th><th class="n">Partite</th><th class="n">Vittorie</th><th class="n cl-opz">%</th><th class="n">Migliore</th><th class="n">Media</th></tr></thead><tbody>
    ${righe.map(g => `<tr data-id="${esc(g.id)}"><td>${medaglia(g.posizione)}</td><td>${etichettaGiocatore(g)}</td><td class="n">${g.partite}</td><td class="n">${g.vittorie}</td><td class="n cl-opz">${percento(g.percentualeVittorie)}</td><td class="n">${formattaDistanza(g.migliorDistanza)}</td><td class="n">${formattaDistanza(g.mediaDistanza)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function tabellaStati(righe) {
  if (!righe.length) return '<div class="cl-vuoto">Nessuno stato ha ancora giocato.</div>';
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>#</th><th>Stato</th><th class="n">Partite</th><th class="n">Vittorie</th><th class="n cl-opz">Giocatori</th><th class="n cl-opz2">Migliore</th><th class="n">Media</th></tr></thead><tbody>
    ${righe.map(s => `<tr><td>${medaglia(s.posizione)}</td><td><span class="cl-band">${iconaStato(s.codice, 28)}</span> ${esc(s.nome)}</td><td class="n">${s.partite}</td><td class="n">${s.vittorie}</td><td class="n cl-opz">${s.giocatori}</td><td class="n cl-opz2">${formattaDistanza(s.migliorDistanza)}</td><td class="n">${formattaDistanza(s.mediaDistanza)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function tabellaElastici(righe) {
  if (!righe.some(r => r.lanci)) return '<div class="cl-vuoto">Nessun lancio con elastico registrato.</div>';
  const max = Math.max(...righe.map(r => r.lanci), 1);
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>Durezza</th><th>Uso</th><th class="n">Lanci</th><th class="n">Media</th><th class="n">Migliore</th><th class="n">Fuori</th></tr></thead><tbody>
    ${righe.map(r => `<tr><td>${'●'.repeat(r.durezza)}${'○'.repeat(5 - r.durezza)} ${r.durezza}</td><td><span class="cl-barra" style="width:${Math.round(70 * r.lanci / max)}px"></span></td><td class="n">${r.lanci}</td><td class="n">${formattaDistanza(r.media)}</td><td class="n">${formattaDistanza(r.migliore)}</td><td class="n">${percento(r.percentualeNulli)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function tabellaPartita(classifica, vincitori = []) {
  const conPunti = classifica.some(r => r.punti != null);
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>#</th><th>Giocatore</th>${conPunti ? '<th class="n">Punti</th>' : ''}<th class="n">Migliore</th><th class="n">Media</th><th class="n cl-opz2">Lanci</th><th class="n cl-opz2">Fuori</th></tr></thead><tbody>
    ${classifica.map(r => `<tr class="${vincitori.includes(r.id) ? 'cl-vince' : ''}"><td>${medaglia(r.posizione)}</td><td>${etichettaGiocatore(r)}</td>${conPunti ? `<td class="n">${r.punti ?? 0}</td>` : ''}<td class="n">${formattaDistanza(r.migliore)}</td><td class="n">${formattaDistanza(r.media)}</td><td class="n cl-opz2">${r.lanci}${r.extra ? ` <span class="cl-nota cl-opz">(+${r.extra} extra)</span>` : ''}</td><td class="n cl-opz2">${r.nulli}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function htmlCronologia(partite) {
  if (!partite.length) return '<div class="cl-vuoto">Nessuna partita giocata.</div>';
  return `<div class="cl-scorri"><table class="cl-tab"><thead><tr><th>Data</th><th>Vincitore</th><th class="n">Migliore</th><th class="cl-opz">Giocatori</th></tr></thead><tbody>
    ${partite.map(p => {
      const v = p.classifica.filter(r => p.vincitori.includes(r.id));
      return `<tr><td>${fmtData(p.fine)}</td><td>${v.length ? v.map(etichettaGiocatore).join(', ') : '—'}</td><td class="n">${formattaDistanza(v[0]?.migliore)}</td><td class="cl-opz">${p.classifica.map(r => (bandiera(r.stato) ? bandiera(r.stato) + ' ' : '') + esc(r.nome)).join(', ')}${p.lanciExtra ? ' <span class="cl-nota">· con extra</span>' : ''}</td></tr>`;
    }).join('')}
  </tbody></table></div>`;
}

function htmlStatistiche(cl, id) {
  const st = cl.statisticheGiocatore(id);
  if (!st) return '<div class="cl-vuoto">Giocatore senza statistiche.</div>';
  const c = (v, e) => `<div class="cl-cella"><b>${v}</b><span>${e}</span></div>`;
  const stati = Object.entries(st.perStato || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${bandiera(k) || esc(k)} ${n}`).join(' · ');
  return `<h3 class="cl-titolo">${etichettaGiocatore(st)}</h3><div class="cl-griglia">
    ${c(st.partite, 'Partite')}${c(st.vittorie, 'Vittorie')}${c(percento(st.percentualeVittorie), 'Percentuale vittorie')}
    ${c(st.podi, 'Podi')}${c(st.serieVittorieMax, 'Serie di vittorie più lunga')}${c(st.punti, 'Punti totali')}
    ${c(formattaDistanza(st.migliorDistanza), 'Lancio migliore')}${c(formattaDistanza(st.mediaDistanza), 'Media dal muro')}
    ${c(formattaDistanza(st.mediaMigliorePartita), 'Media del migliore per partita')}
    ${c(st.lanci, 'Lanci')}${c(st.lanciExtra, 'Lanci extra')}${c(st.lanciNulli + ' (' + percento(st.percentualeNulli) + ')', 'Lanci fuori')}
    ${c(st.elasticoPreferito ?? '—', 'Elastico più usato')}${c(st.elasticoMigliore ?? '—', 'Elastico più preciso')}${c(st.muriToccati, 'Muri toccati')}
  </div>
  ${stati ? `<p class="cl-nota" style="margin:12px 0 0">Stati rappresentati (partite): ${stati}</p>` : ''}
  <h4 class="cl-sottotitolo">Per durezza dell'elastico</h4>${tabellaElastici(cl.statisticheElastici({ idGiocatore: id }))}
  <h4 class="cl-sottotitolo">Lanci migliori</h4>${tabellaLanci(cl.classificaLanci({ idGiocatore: id, limite: 5 }))}`;
}

const SCHEDE = [['lanci', 'Lanci migliori'], ['giocatori', 'Giocatori'], ['stati', 'Stati'], ['elastici', 'Elastici'], ['partite', 'Ultime partite'], ['statistiche', 'Statistiche']];

/**
 * Disegna classifiche e statistiche dentro un elemento (es. la schermata "Classifiche" del menu).
 * Si aggiorna da solo quando cambiano i dati.
 * @param {Classifiche} cl
 * @param {HTMLElement} contenitore
 * @param {object} [opz] { scheda: 'lanci'|'giocatori'|'stati'|'elastici'|'partite'|'statistiche', idGiocatore }
 * @returns {{ distruggi:Function, vai:(scheda:string, idGiocatore?:string)=>void }}
 */
export function disegnaClassifiche(cl, contenitore, opz = {}) {
  iniettaCss(contenitore.ownerDocument || document);
  const radice = document.createElement('div');
  radice.className = 'cl-radice';
  radice.innerHTML = `<div class="cl-schede">${SCHEDE.map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('')}</div><div class="cl-corpo"></div>`;
  contenitore.replaceChildren(radice);
  const barra = radice.querySelector('.cl-schede'), corpo = radice.querySelector('.cl-corpo');
  const stato = { scheda: opz.scheda || 'lanci', tipo: 'tutti', criterio: 'vittorie', criterioStati: 'vittorie', elastico: '', stato: '', idGiocatore: opz.idGiocatore ?? null };

  const sel = (f, voci) => `<select data-f="${f}">${voci.map(([v, t]) => `<option value="${esc(v)}"${String(stato[f]) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const selTipo = () => sel('tipo', [['tutti', 'Tutti'], ['umani', 'Solo umani'], ['bot', 'Solo bot']]);
  const selStato = () => {
    const ss = cl.classificaStati({ limite: 500 }).sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
    return ss.length ? sel('stato', [['', 'Tutti gli stati'], ...ss.map(s => [s.codice, `${bandiera(s.codice)} ${s.nome}`])]) : '';
  };

  function disegna() {
    barra.querySelectorAll('button').forEach(b => b.classList.toggle('attiva', b.dataset.k === stato.scheda));
    let h = '';
    if (stato.scheda === 'lanci') {
      h = `<div class="cl-filtri">${selTipo()}${selStato()}${sel('elastico', [['', 'Tutti gli elastici'], ...DUREZZE_ELASTICO.map(d => [d, 'Elastico ' + d])])}</div>`
        + tabellaLanci(cl.classificaLanci({ limite: 20, tipo: stato.tipo, stato: stato.stato, elastico: stato.elastico }));
    } else if (stato.scheda === 'giocatori') {
      h = `<div class="cl-filtri">${selTipo()}${selStato()}${sel('criterio', [['vittorie', 'Per vittorie'], ['percentuale', 'Per % vittorie'], ['punti', 'Per punti'], ['migliore', 'Per lancio migliore'], ['media', 'Per media']])}</div>`
        + tabellaGiocatori(cl.classificaGiocatori({ tipo: stato.tipo, stato: stato.stato, criterio: stato.criterio }));
    } else if (stato.scheda === 'stati') {
      h = `<div class="cl-filtri">${sel('criterioStati', [['vittorie', 'Per vittorie'], ['migliore', 'Per lancio migliore'], ['media', 'Per media']])}</div>`
        + tabellaStati(cl.classificaStati({ criterio: stato.criterioStati }));
    } else if (stato.scheda === 'elastici') {
      h = '<p class="cl-nota" style="margin:0 0 12px">Come vanno i lanci con ciascuna durezza (1 = morbido, 5 = duro), tutti i giocatori.</p>'
        + tabellaElastici(cl.statisticheElastici());
    } else if (stato.scheda === 'partite') {
      h = `<div class="cl-filtri">${selStato()}</div>` + htmlCronologia(cl.cronologia({ limite: 30, stato: stato.stato }));
    } else {
      const gs = cl.giocatori();
      if (!gs.length) h = '<div class="cl-vuoto">Nessuna partita giocata.</div>';
      else {
        if (!gs.some(g => g.id === stato.idGiocatore)) stato.idGiocatore = (gs.find(g => g.tipo !== 'bot') || gs[0]).id;
        h = `<div class="cl-filtri">${sel('idGiocatore', gs.map(g => [g.id, `${bandiera(g.stato)} ${g.nome}${g.tipo === 'bot' ? ' (bot)' : ''}`.trim()]))}</div>`
          + htmlStatistiche(cl, stato.idGiocatore);
      }
    }
    corpo.innerHTML = h;
    corpo.querySelectorAll('select[data-f]').forEach(s => s.onchange = () => { stato[s.dataset.f] = s.value; disegna(); });
    corpo.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => { stato.scheda = 'statistiche'; stato.idGiocatore = tr.dataset.id; disegna(); });
  }
  barra.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) { stato.scheda = k; disegna(); } };
  const togli = cl.on('aggiornamento', () => { if (radice.isConnected) disegna(); });
  disegna();
  const ridisegnaIcone = () => { if (radice.isConnected) disegna(); else vistePerIcone.delete(ridisegnaIcone); };
  vistePerIcone.add(ridisegnaIcone);
  if (!icone) caricaIcone().then(m => { if (m) ridisegnaIcone(); });
  return {
    distruggi() { togli(); vistePerIcone.delete(ridisegnaIcone); radice.remove(); },
    vai(scheda, idG) { stato.scheda = scheda; if (idG != null) stato.idGiocatore = String(idG); disegna(); },
  };
}

/**
 * Pannello sovrapposto con le classifiche.
 * @param {Classifiche} cl
 * @param {object} [opz] { scheda, idGiocatore, alChiudere }
 * @returns {{chiudi:Function}}
 */
export function mostraClassifiche(cl, opz = {}) {
  const pann = creaPannello('Classifiche', opz.alChiudere);
  const v = disegnaClassifiche(cl, pann.contenuto, opz);
  pann.pulizie.push(v.distruggi);
  return { chiudi: pann.chiudi };
}

/**
 * Riepilogo di fine partita, sovrapposto.
 * @param {object} risultato quello restituito da terminaPartita() / registraPartita()
 * @param {object} [opz] { classifiche: Classifiche (mostra il pulsante "Classifiche"), alRigiocare, alChiudere }
 */
export function mostraRisultatoPartita(risultato, opz = {}) {
  if (!icone) caricaIcone();
  const v = risultato.classifica.filter(r => risultato.vincitori.includes(r.id));
  const titolo = v.length === 0 ? 'Partita finita' : v.length === 1 ? `Vince ${v[0].nome}!` : 'Pareggio!';
  const pann = creaPannello(titolo, opz.alChiudere);
  iniettaCss(document);
  pann.contenuto.innerHTML = `<div class="cl-corpo">${tabellaPartita(risultato.classifica, risultato.vincitori)}
    ${risultato.lanciExtra ? `<p class="cl-nota">Decisa con ${risultato.lanciExtra} lanci extra.</p>` : ''}
    <div class="cl-azioni">${opz.classifiche ? '' : ''}${opz.alRigiocare ? '<button class="grande" data-a="ri">Gioca ancora</button>' : ''}${opz.classifiche ? '<button data-a="cl">Classifiche</button>' : ''}</div></div>`;
  pann.contenuto.querySelector('[data-a="cl"]')?.addEventListener('click', () => { pann.chiudi(); mostraClassifiche(opz.classifiche, { scheda: 'giocatori' }); });
  pann.contenuto.querySelector('[data-a="ri"]')?.addEventListener('click', () => { pann.chiudi(); opz.alRigiocare(); });
  return { chiudi: pann.chiudi };
}

/** Breve avviso in alto che si chiude da solo. */
export function mostraAvviso(testo, ms = 2200) {
  iniettaCss(document);
  const el = document.createElement('div');
  el.className = 'cl-avviso'; el.textContent = testo;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, ms);
}

/** Mostra "Nuovo record!" / "Record personale" quando un lancio lo merita. Ritorna la funzione per scollegare. */
export function attivaAvvisiRecord(cl) {
  return cl.on('lancioRegistrato', l => {
    if (l.record) mostraAvviso('🏆 Nuovo record: ' + formattaDistanza(l.distanza) + ' dal muro!');
    else if (l.personale) mostraAvviso('⭐ Record personale: ' + formattaDistanza(l.distanza));
  });
}

// ---------------------------------------------------------------- funzioni pronte (istanza condivisa)

/** Istanza condivisa, salvata in localStorage. */
export const classifiche = new Classifiche();

/** Vedi Classifiche#registraLancio. Formato del gameplay: { partitaId, manche, giocatore, tipo, livelloBot, stato, elastico, extra, tensione, angolo, distanza, fuori } */
export const registraLancio = e => classifiche.registraLancio(e);
/** Vedi Classifiche#registraPartita. Ritorna il risultato da passare a mostraRisultatoPartita. */
export const registraPartita = e => classifiche.registraPartita(e);
/** Disegna le classifiche nel contenitore della schermata "Classifiche". */
export const mostraClassifica = (contenitore, opz) => disegnaClassifiche(classifiche, contenitore, opz);

export default classifiche;
