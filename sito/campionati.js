// campionati.js — campionati e tornei fra stati (gironi, qualificazioni, mondiali, eliminazione diretta,
// campionati continentali). Motore puro: nessuna dipendenza, nessun DOM, gira anche in Node.
// Le schermate sono in campionati-ui.js. Interfaccia: docs/campionati.md.
//
// Una partita di torneo è sempre uno contro uno, con le regole del gioco: una sola mano, 5 tappi a testa
// che restano in pista; ogni tappo vale a fasce (1 entro 50 cm, 2 entro 20, 3 entro 5); più mani, vince chi
// arriva prima a 11. Quindi non ci sono pareggi.
// Le partite fra due squadre del computer sono simulate (statistica, istantanea); quelle in cui gioca
// una persona le gioca il gameplay (gioco.js) e ci passa il risultato.

// ------------------------------------------------------------------ stati e continenti
const NOMI = 'AF Afghanistan;AL Albania;DZ Algeria;AD Andorra;AO Angola;AG Antigua e Barbuda;SA Arabia Saudita;AR Argentina;AM Armenia;AU Australia;AT Austria;AZ Azerbaigian;BS Bahamas;BH Bahrein;BD Bangladesh;BB Barbados;BY Bielorussia;BE Belgio;BZ Belize;BJ Benin;BT Bhutan;BO Bolivia;BA Bosnia ed Erzegovina;BW Botswana;BR Brasile;BN Brunei;BG Bulgaria;BF Burkina Faso;BI Burundi;KH Cambogia;CM Camerun;CA Canada;CV Capo Verde;CZ Cechia;CF Repubblica Centrafricana;TD Ciad;CL Cile;CN Cina;CY Cipro;CO Colombia;KM Comore;CG Congo;CD Repubblica Democratica del Congo;KP Corea del Nord;KR Corea del Sud;CI Costa d\'Avorio;CR Costa Rica;HR Croazia;CU Cuba;DK Danimarca;DM Dominica;DO Repubblica Dominicana;EC Ecuador;EG Egitto;SV El Salvador;AE Emirati Arabi Uniti;ER Eritrea;EE Estonia;SZ Eswatini;ET Etiopia;FJ Figi;PH Filippine;FI Finlandia;FR Francia;GA Gabon;GM Gambia;GE Georgia;DE Germania;GH Ghana;JM Giamaica;JP Giappone;DJ Gibuti;JO Giordania;GR Grecia;GD Grenada;GT Guatemala;GN Guinea;GW Guinea-Bissau;GQ Guinea Equatoriale;GY Guyana;HT Haiti;HN Honduras;IN India;ID Indonesia;IR Iran;IQ Iraq;IE Irlanda;IS Islanda;IL Israele;IT Italia;KZ Kazakistan;KE Kenya;KG Kirghizistan;KI Kiribati;KW Kuwait;LA Laos;LS Lesotho;LV Lettonia;LB Libano;LR Liberia;LY Libia;LI Liechtenstein;LT Lituania;LU Lussemburgo;MK Macedonia del Nord;MG Madagascar;MW Malawi;MV Maldive;MY Malesia;ML Mali;MT Malta;MA Marocco;MH Isole Marshall;MR Mauritania;MU Mauritius;MX Messico;FM Micronesia;MD Moldavia;MC Monaco;MN Mongolia;ME Montenegro;MZ Mozambico;MM Myanmar;NA Namibia;NR Nauru;NP Nepal;NI Nicaragua;NE Niger;NG Nigeria;NO Norvegia;NZ Nuova Zelanda;NL Paesi Bassi;OM Oman;PK Pakistan;PW Palau;PS Palestina;PA Panama;PG Papua Nuova Guinea;PY Paraguay;PE Perù;PL Polonia;PT Portogallo;QA Qatar;GB Regno Unito;RO Romania;RW Ruanda;RU Russia;KN Saint Kitts e Nevis;LC Santa Lucia;VC Saint Vincent e Grenadine;WS Samoa;SM San Marino;ST São Tomé e Príncipe;SN Senegal;RS Serbia;SC Seychelles;SL Sierra Leone;SG Singapore;SY Siria;SK Slovacchia;SI Slovenia;SB Isole Salomone;SO Somalia;ES Spagna;LK Sri Lanka;US Stati Uniti;ZA Sudafrica;SS Sud Sudan;SD Sudan;SR Suriname;SE Svezia;CH Svizzera;TJ Tagikistan;TZ Tanzania;TH Thailandia;TL Timor Est;TG Togo;TO Tonga;TT Trinidad e Tobago;TN Tunisia;TR Turchia;TM Turkmenistan;TV Tuvalu;UA Ucraina;UG Uganda;HU Ungheria;UY Uruguay;UZ Uzbekistan;VU Vanuatu;VA Città del Vaticano;VE Venezuela;VN Vietnam;YE Yemen;ZM Zambia;ZW Zimbabwe';
const NOME_STATO = new Map(NOMI.split(';').map((s) => [s.slice(0, 2), s.slice(3)]));

/** Continenti per i campionati continentali, dal più popoloso di stati. */
export const CONTINENTI = Object.freeze([
  { id: 'africa', nome: 'Africa', titolo: 'Campionato africano' },
  { id: 'europa', nome: 'Europa', titolo: 'Campionato europeo' },
  { id: 'asia', nome: 'Asia', titolo: 'Campionato asiatico' },
  { id: 'nordamerica', nome: 'Nord e Centro America', titolo: 'Campionato nord e centroamericano' },
  { id: 'oceania', nome: 'Oceania', titolo: 'Campionato oceaniano' },
  { id: 'sudamerica', nome: 'Sud America', titolo: 'Campionato sudamericano' },
].map(Object.freeze));

// Divisione "sportiva": Caucaso, Turchia, Cipro e Russia giocano in Europa; Israele in Asia.
const PER_CONTINENTE = {
  europa: 'AL AD AM AT AZ BY BE BA BG HR CY CZ DK EE FI FR GE DE GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH TR UA GB VA',
  africa: 'DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  asia: 'AF SA BH BD BT BN KH CN KP KR AE PH IN ID IR IQ IL JP JO KZ KG KW LA LB MY MV MN MM NP OM PK PS QA SG SY LK TJ TH TL TM UZ VN YE',
  nordamerica: 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US',
  sudamerica: 'AR BO BR CL CO EC GY PY PE SR UY VE',
  oceania: 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU',
};
/** codice ISO → id del continente */
export const CONTINENTE_DI = Object.freeze(Object.fromEntries(
  Object.entries(PER_CONTINENTE).flatMap(([c, s]) => s.split(' ').map((k) => [k, c]))));

/** Stati che possono giocare (quelli con bandiera in tappi.js, più quelli aggiunti con aggiungiStati). */
let STATI_NOTI = [...NOME_STATO.keys()];
/** Per set futuri (marchi, stati non riconosciuti...): aggiungiStati([{ codice, nome, continente? }]) */
export function aggiungiStati(lista) {
  for (const s of lista || []) {
    const c = String(s.codice ?? s.id); if (!c) continue;
    NOME_STATO.set(c, s.nome ?? c);
    if (!STATI_NOTI.includes(c)) STATI_NOTI.push(c);
    if (s.continente) CONTINENTE_DI_MUT[c] = s.continente;
  }
}
const CONTINENTE_DI_MUT = { ...CONTINENTE_DI };
export const continenteDi = (c) => CONTINENTE_DI_MUT[c] ?? null;
export const nomeStato = (c) => NOME_STATO.get(c) ?? String(c);
export function statiDi(continente) {
  return STATI_NOTI.filter((c) => !continente || continente === 'mondo' || continenteDi(c) === continente)
    .sort((a, b) => nomeStato(a).localeCompare(nomeStato(b), 'it'));
}

// ------------------------------------------------------------------ set di squadre
// Ogni set di tappi (tappi.js) ha le sue squadre, le sue "aree" (continenti, macroregioni...) e i campionati
// che ha senso proporre. Il set 'stati' è già qui; gli altri li registra campionati-ui.js con i nomi presi
// da tappi-bandiere.js (registraSetTornei), usando le aree e i formati qui sotto (CONFIG_SET).
const SETS = new Map();
const pref = (...p) => (c) => p.some((x) => c === x || c.startsWith(x + '-'));
const US_REGIONI = {
  nordest: 'CT ME MA NH RI VT NJ NY PA', midwest: 'IL IN MI OH WI IA KS MN MO NE ND SD',
  sud: 'DE FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX', ovest: 'AZ CO ID MT NV NM UT WY AK CA HI OR WA',
};
const CONFIG_SET = {
  stati: {
    nome: 'Stati del mondo', squadra: 'stato', areaNome: 'Continente', tuttoNome: 'Tutto il mondo',
    formati: {
      campionato: { nome: 'Campionato', descrizione: 'Girone all\'italiana: tutti contro tutti, vince chi fa più punti.' },
      mondiale: { nome: 'Mondiali (con qualificazioni)', titolo: 'Mondiali', descrizione: 'Tutti i 195 stati: qualificazioni in gironi da 10 (passano le prime 4), poi gironi da 5 (passano le prime 3 e le migliori quarte), poi eliminazione diretta.' },
      fasefinale: { nome: 'Mondiali (solo fase finale)', titolo: 'Mondiali', descrizione: '40 squadre in 8 gironi da 5: passano le prime 3 e le 8 migliori quarte, poi sedicesimi, ottavi, quarti, semifinali e finale.' },
      continentale: { nome: 'Campionato continentale', descrizione: 'Come i mondiali, fra gli stati di un continente.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa dei tappi', descrizione: 'Tabellone secco: chi perde è fuori.' },
    },
  },
  nonRiconosciuti: {
    nome: 'Nazioni non riconosciute', squadra: 'nazione', areaNome: 'Area', tuttoNome: 'Tutte',
    // squadre dei tornei fra popoli senza stato che nei tappi stanno in altri set
    ospiti: ['GB-CORN', 'IM', 'CH-TI', 'GL', 'FR-OCC', 'FR-PAC', 'SE-M', 'JE', 'IT-SAR', 'IT-SIC', 'US-HI', 'MC', 'KI', 'TV', 'LS'],
    aree: [{ id: 'europa', nome: 'Europa', titolo: 'Europeo dei Popoli',
      in: (c) => ['XAB', 'XNC', 'XK', 'XOS', 'XTR', 'XN-NIZ', 'XN-DSI', 'XN-FRA', 'XN-HEL', 'XN-ELB', 'XN-KAR', 'XN-PAD', 'XN-ROM', 'XN-RAE', 'XN-SAP', 'XN-SZE', 'XN-YOR',
        'GB-CORN', 'IM', 'CH-TI', 'FR-OCC', 'FR-PAC', 'SE-M', 'JE', 'IT-SAR', 'IT-SIC', 'MC',
        'XN-FRI', 'XN-LAD', 'XN-STI', 'XN-VEN', 'XN-GEN', 'XN-DAL', 'XN-LUS', 'XN-KSZ', 'XN-SLA', 'XN-MOR', 'XN-BOE', 'XN-TRS', 'XN-GAG', 'XN-CRI', 'XN-CIR', 'XN-TAT', 'XN-BAS', 'XN-KRL'].includes(c) }],
    formati: {
      campionato: { nome: 'Campionato', titolo: 'Campionato delle nazioni non riconosciute', descrizione: 'Girone all\'italiana fra le nazioni non riconosciute e i popoli senza stato.' },
      mondiale: { nome: 'Mondiale dei Popoli', titolo: 'Mondiale dei Popoli', squadre: 16, piano: 'gironi4',
        fissi: ['XN-KAR', 'XN-KUR', 'XN-RAE', 'XN-SZE', 'GB-CORN', 'XN-TAM', 'XN-TIB', 'XN-KAB', 'XAB', 'XN-KAS', 'XN-DSI', 'XOS', 'CH-TI'],
        descrizione: 'Ispirato ai mondiali veri delle nazioni senza stato: le 13 squadre qualificate nel 2024 (Kárpátalja, Kurdistan, Raetia, Siculi, Cornovaglia, Tamil Eelam, Tibet, Cabilia, Abcasia, Kashmir, Due Sicilie, Ossezia del Sud, Canton Ticino) più 3 invitate, in 4 gironi da 4: passano le prime 2, poi quarti, semifinali e finale.' },
      continentale: { nome: 'Europeo dei Popoli', squadre: 12, piano: 'gironi4',
        descrizione: 'L\'europeo delle nazioni senza stato: 12 squadre europee in 3 gironi da 4, passano le prime 2 e le 2 migliori terze, poi quarti, semifinali e finale.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa delle nazioni', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 16 },
    },
  },
  regioniItaliane: {
    nome: 'Regioni italiane', squadra: 'regione', areaNome: 'Area', tuttoNome: 'Tutta Italia',
    aree: [
      { id: 'nord', nome: 'Nord', titolo: 'Campionato del Nord', in: pref('IT-VDA', 'IT-PIE', 'IT-LIG', 'IT-LOM', 'IT-TAA', 'IT-VEN', 'IT-FVG', 'IT-EMR') },
      { id: 'centrosud', nome: 'Centro, Sud e isole', titolo: 'Campionato del Centro-Sud', in: (c) => c.startsWith('IT-') && !pref('IT-VDA', 'IT-PIE', 'IT-LIG', 'IT-LOM', 'IT-TAA', 'IT-VEN', 'IT-FVG', 'IT-EMR')(c) },
    ],
    formati: {
      campionato: { nome: 'Campionato delle regioni', titolo: 'Campionato delle regioni', descrizione: 'Girone all\'italiana fra 10 regioni, o tutte e 20.' },
      mondiale: { nome: 'Torneo delle Venti Regioni', titolo: 'Torneo delle Venti Regioni', descrizione: 'Tutte le 20 regioni in 4 gironi da 5: passano le prime 3 e le 4 migliori quarte, poi ottavi, quarti, semifinali e finale.' },
      continentale: { nome: 'Campionato di area', descrizione: 'Nord oppure Centro, Sud e isole: girone unico, poi semifinali e finale.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa tricolore dei tappi', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 16 },
    },
  },
  regioniEuropee: {
    nome: 'Regioni europee', squadra: 'regione', areaNome: 'Area', tuttoNome: 'Tutta Europa',
    aree: [
      { id: 'iberia', nome: 'Penisola iberica', titolo: 'Campionato iberico', in: pref('ES', 'PT', 'GI') },
      { id: 'germania', nome: 'Germania e Austria', titolo: 'Campionato tedesco-austriaco', in: pref('DE', 'AT') },
      { id: 'svizzera', nome: 'Svizzera', titolo: 'Campionato dei cantoni', in: pref('CH') },
      { id: 'francia', nome: 'Francia e Benelux', titolo: 'Campionato franco-belga-olandese', in: pref('FR', 'BE', 'NL', 'LU') },
      { id: 'italia', nome: 'Italia', titolo: 'Campionato delle regioni d\'Italia', in: pref('IT') },
      { id: 'polonia', nome: 'Polonia', titolo: 'Campionato dei voivodati', in: pref('PL') },
      { id: 'nord', nome: 'Isole britanniche e Nord', titolo: 'Campionato del Nord', in: pref('GB', 'IE', 'IM', 'JE', 'GG', 'FO', 'GL', 'AX', 'SE', 'DK', 'NO', 'FI', 'IS') },
    ],
    formati: {
      campionato: { nome: 'Campionato', titolo: 'Campionato delle regioni europee', descrizione: 'Girone all\'italiana: tutti contro tutti, vince chi fa più punti.' },
      mondiale: { nome: 'Europeo delle regioni', titolo: 'Europeo delle regioni', descrizione: 'Tutte le regioni: qualificazioni in gironi da 10 (passano le prime 4), poi gironi da 5, poi eliminazione diretta.' },
      continentale: { nome: 'Campionato di area', descrizione: 'Le regioni di un\'area d\'Europa: gironi, poi eliminazione diretta.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa delle regioni europee', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 32 },
    },
  },
  capoluoghi: {
    nome: 'Capoluoghi di provincia', squadra: 'città', areaNome: 'Area', tuttoNome: 'Tutta Italia',
    aree: [
      ...[['nord', 'Nord', 'IT-PIE IT-VDA IT-LOM IT-TAA IT-VEN IT-FVG IT-LIG IT-EMR'], ['centro', 'Centro', 'IT-TOS IT-UMB IT-MAR IT-LAZ'],
        ['sud', 'Sud', 'IT-ABR IT-MOL IT-CAM IT-PUG IT-BAS IT-CAL'], ['isole', 'Isole', 'IT-SIC IT-SAR']].map(([id, nome, reg]) => (
        { id, nome, titolo: `Campionato delle città del ${nome === 'Isole' ? 'le isole' : nome}`.replace('del le', 'delle'), in: (c, v) => reg.split(' ').includes(v.regione) })),
      // campionati regionali, dove i capoluoghi bastano per un girone
      ...[['IT-LOM', 'Lombardia'], ['IT-TOS', 'Toscana'], ['IT-SIC', 'Sicilia'], ['IT-EMR', 'Emilia-Romagna'], ['IT-PIE', 'Piemonte'], ['IT-PUG', 'Puglia'], ['IT-VEN', 'Veneto']]
        .map(([r, nome]) => ({ id: r.toLowerCase(), nome, titolo: `Campionato regionale ${nome}`, in: (c, v) => v.regione === r })),
    ],
    formati: {
      campionato: { nome: 'Campionato delle città', titolo: 'Campionato delle città', descrizione: 'Girone all\'italiana fra capoluoghi a sorte, di tutta Italia o di un\'area.' },
      mondiale: { nome: 'Torneo dei Cento Campanili', titolo: 'Torneo dei Cento Campanili', descrizione: 'Tutti i 109 capoluoghi: qualificazioni in gironi da 10 (passano le prime 4), poi gironi da 5 con ripescaggio, poi eliminazione diretta.' },
      continentale: { nome: 'Campionato di area o regionale', descrizione: 'Nord, Centro, Sud, Isole, oppure le città di una regione grande: gironi e poi eliminazione diretta.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa dei campanili', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 32 },
    },
  },
  statiUsa: {
    nome: 'Stati USA', squadra: 'stato', areaNome: 'Regione', tuttoNome: 'Tutti gli USA',
    aree: Object.entries({ nordest: 'Nordest', midwest: 'Midwest', sud: 'Sud', ovest: 'Ovest' }).map(([id, nome]) => (
      { id, nome, titolo: nome === 'Ovest' ? 'Campionato dell\'Ovest' : `Campionato del ${nome}`, in: (c) => US_REGIONI[id].split(' ').includes(c.slice(3)) && c.startsWith('US-') })),
    formati: {
      campionato: { nome: 'Campionato', titolo: 'Campionato degli Stati Uniti', descrizione: 'Girone all\'italiana: tutti contro tutti, vince chi fa più punti.' },
      mondiale: { nome: 'Campionato nazionale USA', titolo: 'Campionato nazionale USA', descrizione: 'Tutti i 50 stati: qualificazioni in 5 gironi da 10 (passano le prime 4), poi 4 gironi da 5, poi ottavi e via fino alla finale.' },
      continentale: { nome: 'Campionato di regione', descrizione: 'Nordest, Midwest, Sud o Ovest: gironi e poi eliminazione diretta.' },
      coppa: { nome: 'Coppa a eliminazione diretta', titolo: 'Coppa USA dei tappi', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 32 },
    },
  },
};
/**
 * Registra (o aggiorna) il set di squadre di un set di tappi. voci = [{ codice, nome }].
 * Per gli id conosciuti (CONFIG_SET) aree e campionati sono già pronti; per un set nuovo si possono passare
 * { nome, aree: [{ id, nome, titolo, codici: [...] }], formati: { campionato: {...}, coppa: {...} } }.
 */
export function registraSetTornei(id, voci, extra = {}) {
  const cfg = { ...(CONFIG_SET[id] ?? { nome: id, squadra: 'squadra', tuttoNome: 'Tutte', formati: { campionato: { nome: 'Campionato', descrizione: 'Girone all\'italiana.' }, coppa: { nome: 'Coppa', descrizione: 'Eliminazione diretta.' } } }), ...extra };
  const codici = [], voceDi = new Map();
  for (const v of voci || []) {
    const c = String(v.codice ?? v.id); if (!c) continue;
    NOME_STATO.set(c, v.nome ?? c); codici.push(c); voceDi.set(c, v);
  }
  for (const c of codici) if (!SET_DI.has(c)) SET_DI.set(c, id); // una squadra resta del primo set che la registra (IT-SIC: regioni italiane)
  // ospiti: squadre di altri set che giocano anche in questi tornei (es. regioni che giocano il Mondiale dei Popoli)
  for (const c of cfg.ospiti || []) if (!codici.includes(c)) codici.push(c);
  const aree = (cfg.aree || []).map((a) => ({ id: a.id, nome: a.nome, titolo: a.titolo ?? `Campionato ${a.nome}`,
    codici: a.codici ?? codici.filter((c) => a.in(c, voceDi.get(c) ?? {})) }));
  for (const a of aree) for (const c of a.codici) if (SET_DI.get(c) === id) AREA_DI.set(c, a.id);
  SETS.set(id, { id, nome: cfg.nome, squadra: cfg.squadra, areaNome: cfg.areaNome ?? 'Area', tuttoNome: cfg.tuttoNome ?? 'Tutte', aree, formati: cfg.formati, codici });
  return SETS.get(id);
}
const AREA_DI = new Map(), SET_DI = new Map();
/** Set registrati: [{ id, nome, squadre, aree: [{ id, nome, titolo, codici }], formati: [{ id, nome, descrizione, titolo }] }] */
export function elencoSetTornei() {
  return [...SETS.values()].map((x) => ({ id: x.id, nome: x.nome, squadre: x.codici.length, squadra: x.squadra, areaNome: x.areaNome, tuttoNome: x.tuttoNome,
    aree: x.aree.map((a) => ({ ...a, squadre: a.codici.length })), formati: formatiDi(x.id) }));
}
export const setTornei = (id) => elencoSetTornei().find((x) => x.id === id) ?? null;
export const setDi = (c) => SET_DI.get(c) ?? null;
export const areaDi = (c) => AREA_DI.get(c) ?? null;
/** Formati proposti per un set, con nomi e testi del set */
export function formatiDi(setId) {
  const x = SETS.get(setId); if (!x) return [];
  return Object.entries(x.formati).filter(([f]) => f !== 'continentale' || x.aree.length)
    .map(([f, v]) => ({ id: f, nome: v.nome, descrizione: v.descrizione, titolo: v.titolo, squadre: v.squadre, piano: v.piano, fissi: v.fissi }));
}
/** Squadre di un set, eventualmente di una sola area, in ordine alfabetico */
export function elementiDi(setId = 'stati', area = null) {
  const x = SETS.get(setId); if (!x) return [];
  const a = area && area !== 'tutto' && area !== 'mondo' ? x.aree.find((y) => y.id === area) : null;
  return [...(a ? a.codici : x.codici)].sort((p, q) => nomeStato(p).localeCompare(nomeStato(q), 'it'));
}

// ------------------------------------------------------------------ formati
export const FORMATI = Object.freeze([
  { id: 'campionato', nome: 'Campionato', descrizione: 'Girone all\'italiana da 10: tutti contro tutti, vince chi fa più punti.', squadre: 10 },
  { id: 'mondiale', nome: 'Mondiali (con qualificazioni)', descrizione: 'Qualificazioni in gironi da 10 (passano le prime 4), poi gironi da 5 (passano le prime 3 e le migliori quarte), poi eliminazione diretta.' },
  { id: 'fasefinale', nome: 'Mondiali (solo fase finale)', descrizione: '40 squadre in 8 gironi da 5: passano le prime 3 e le 8 migliori quarte, poi sedicesimi, ottavi, quarti, semifinali e finale.', squadre: 40 },
  { id: 'continentale', nome: 'Campionato continentale', descrizione: 'Come i mondiali, fra gli stati di un continente.' },
  { id: 'coppa', nome: 'Coppa a eliminazione diretta', descrizione: 'Tabellone secco: chi perde è fuori.', squadre: 16 },
].map(Object.freeze));

export const PUNTI_VITTORIA = 3;
/** Punti carriera proposti per i traguardi nei tornei (il gameplay può usarli o fare a modo suo). */
export const PUNTI_TRAGUARDO = Object.freeze({ qualificato: 20, primoGirone: 15, gironeSuperato: 10, ripescato: 10, tabellone: 30,
  trentaduesimi: 10, sedicesimi: 10, ottavi: 15, quarti: 15, semifinale: 20, finale: 40, terzo: 30, secondo: 50, campione: 100 });
const TIPO_TURNO = { 64: 'trentaduesimi', 32: 'sedicesimi', 16: 'ottavi', 8: 'quarti', 4: 'semifinale', 2: 'finale' };
/** I tornei più grandi valgono di più. */
export const MOLTIPLICATORE_TRAGUARDI = Object.freeze({ mondiale: 1.5, fasefinale: 1.2, continentale: 1.2, campionato: 1, coppa: 0.8 });          // in classifica girone (non ci sono pareggi)
const NOMI_TURNI = { 2: 'Finale', 4: 'Semifinali', 8: 'Quarti di finale', 16: 'Ottavi di finale', 32: 'Sedicesimi di finale', 64: 'Trentaduesimi di finale', 128: 'Sessantaquattresimi di finale' };
export const nomeTurno = (n) => NOMI_TURNI[n] ?? `Turno a ${n}`;
const LETTERE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const nomeGirone = (i) => i < 26 ? LETTERE[i] : LETTERE[Math.floor(i / 26) - 1] + LETTERE[i % 26];

/**
 * Come si svolge un torneo con n squadre (senza crearlo): utile per descriverlo nel menu.
 * Regola: con più di 25 squadre ci sono le qualificazioni in ceil(n/10) gironi (al massimo 10 squadre),
 * passano le prime 4; la fase finale ha ceil(q/5) gironi (al massimo 5), passano le prime 3 più le
 * migliori quarte fino a riempire un tabellone a potenza di 2. Se le quarte non bastano (pochi gironi),
 * il tabellone si accorcia e passano prime, seconde e le migliori terze.
 */
export function pianoTorneo(formato, n, { qualificazioni = true, stile = null } = {}) {
  if (stile === 'gironi4' && formato !== 'campionato' && formato !== 'coppa') {
    // gironi da 4, passano le prime 2 (più le migliori terze se servono)
    const g = Math.max(1, Math.ceil(n / 4)), dim = dimensioniGironi(n, g);
    const k = tabellone(dim, 2);
    return [{ tipo: 'gironi', nome: 'Gironi', gironi: g, squadre: n, ...k.regola },
      { tipo: 'eliminazione', nome: 'Eliminazione diretta', squadre: k.k }];
  }
  if (formato === 'campionato') return [{ tipo: 'gironi', nome: 'Campionato', gironi: 1, squadre: n, passano: 0 }];
  if (formato === 'coppa') return [{ tipo: 'eliminazione', nome: 'Tabellone', squadre: potenzaDue(n) }];
  const fasi = [];
  if (n <= 12) { // poche squadre: girone unico, poi semifinali e finale
    return [{ tipo: 'gironi', nome: 'Girone', gironi: 1, squadre: n, passano: Math.min(4, n), ripescate: 0 },
      { tipo: 'eliminazione', nome: 'Eliminazione diretta', squadre: potenzaDue(Math.min(4, n)) }];
  }
  let q = n;
  if (qualificazioni && formato !== 'fasefinale' && n > 25) {
    const g = Math.ceil(n / 10);
    fasi.push({ tipo: 'gironi', nome: 'Qualificazioni', gironi: g, squadre: n, passano: 4, ripescate: 0 });
    q = g * 4;
  }
  const g = Math.ceil(q / 5);
  const dim = dimensioniGironi(q, g);
  const k = tabellone(dim);
  fasi.push({ tipo: 'gironi', nome: fasi.length ? 'Fase finale' : 'Gironi', gironi: g, squadre: q, ...k.regola });
  fasi.push({ tipo: 'eliminazione', nome: 'Eliminazione diretta', squadre: k.k });
  return fasi;
}
const potenzaDue = (n) => 2 ** Math.floor(Math.log2(Math.max(2, n)));
function dimensioniGironi(n, g) {
  const base = Math.floor(n / g), resto = n % g;
  return Array.from({ length: g }, (_, i) => base + (i < resto ? 1 : 0));
}
// quante squadre passano dai gironi della fase finale: prime 3 + migliori quarte (o accorciato)
function tabellone(dim, prime = 3) {
  const g = dim.length, perPos = (p) => dim.filter((d) => d >= p).length;
  let tre = 0; for (let q = 1; q <= prime; q++) tre += perPos(q);
  const quattro = tre + perPos(prime + 1);
  const tutte = dim.reduce((x, y) => x + y, 0);
  let k = 2 ** Math.ceil(Math.log2(Math.max(2, tre)));
  if (k > quattro || k >= tutte) k = 2 ** Math.floor(Math.log2(Math.max(2, tre))); // non passano proprio tutte
  if (k >= tutte) k /= 2;
  // fissa passano (intere posizioni) e ripescate (le migliori della posizione successiva)
  let presi = 0, p = 0;
  while (p < prime && presi + perPos(p + 1) <= k) { presi += perPos(p + 1); p++; }
  if (g === 1) return { k, regola: { passano: Math.min(k, dim[0]), ripescate: 0 } };
  return { k, regola: { passano: p, ripescate: k - presi } };
}

// ------------------------------------------------------------------ caso riproducibile
function rng(stato) { // mulberry32; stato = { s } salvato nel torneo
  return () => {
    let t = (stato.s = (stato.s + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }
function mescola(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// ------------------------------------------------------------------ forza e simulazione
/**
 * Livelli dei bot nei tornei: numeri da 1 (il più scarso) a 10 (il più forte).
 * Con impostaLivelliBot(LIVELLI_BOT di bot.js) configPartita dà anche l'id del bot.js corrispondente.
 */
export const NUMERO_LIVELLI = 10;
let ID_LIVELLI = ['facile', 'medio', 'difficile', 'campione'];
export function impostaLivelliBot(lista) {
  const ids = (lista || []).map((l) => (typeof l === 'string' ? l : l?.id)).filter(Boolean);
  if (ids.length) ID_LIVELLI = ids;
}
/** livello 1..10 → id di bot.js (se bot.js ha meno livelli, si scala in proporzione) */
export function idLivelloBot(n) {
  const k = ID_LIVELLI.length;
  return ID_LIVELLI[Math.min(k - 1, Math.max(0, Math.floor((n - 1) * k / NUMERO_LIVELLI)))];
}
export const livelloDaForza = (f) => Math.max(1, Math.min(NUMERO_LIVELLI, 1 + Math.floor(f * NUMERO_LIVELLI)));
const DIFFICOLTA = { facile: -0.18, normale: 0, difficile: 0.15 };
/** Ostacoli in pista nelle partite del torneo (al massimo 3 a partita, regola della persona). */
export const OSTACOLI_TORNEO = Object.freeze([
  { id: 'no', nome: 'Nessuno' }, { id: '1', nome: '1 a partita' }, { id: '2', nome: '2 a partita' }, { id: '3', nome: '3 a partita' },
  { id: 'caso', nome: 'A caso (0–3)' }, { id: 'crescenti', nome: 'Crescono verso la finale (0→3)' }]);
/** Campo delle partite del torneo: a caso a ogni partita (richiesta della persona) o quello scelto nel menu. */
export const CAMPI_TORNEO = Object.freeze([{ id: 'caso', nome: 'A caso a ogni partita' }, { id: 'menu', nome: 'Quello scelto nel menu' }]);
export const DIFFICOLTA_TORNEO = Object.freeze([
  { id: 'facile', nome: 'Avversari morbidi' }, { id: 'normale', nome: 'Normale' }, { id: 'difficile', nome: 'Avversari tosti' }]);


// ------------------------------------------------------------------ storico degli stati
// Ogni stato ha un punteggio stile Elo (1000..2000 ≈ forza 0..1) che parte CASUALE la prima volta che
// lo stato compare, e poi sale o scende con ogni risultato (anche le partite simulate e quelle contro le
// persone). Così il livello del bot di ogni stato si aggiusta con la storia dei risultati.
// Anche le persone hanno un punteggio (per nome), che serve solo a pesare le loro vittorie.
const CHIAVE_STORICO = 'tappi.campionati.storico.v1';
export const forzaDaPunteggio = (r) => Math.max(0, Math.min(1, (r - 1000) / 1000));
export class StoricoStati {
  constructor({ storage, chiave = CHIAVE_STORICO, caso = Math.random } = {}) {
    this.s = store(storage); this.k = chiave; this.caso = caso;
    let d = null; try { d = JSON.parse(this.s.getItem(this.k)); } catch {}
    this.d = { stati: d?.stati ?? {}, persone: d?.persone ?? {} };
  }
  _scrivi() { try { this.s.setItem(this.k, JSON.stringify(this.d)); } catch {} }
  /** { punteggio, partite, vinte, livello, forza } di uno stato; se non c'è ancora lo crea a caso */
  stato(c) {
    let x = this.d.stati[c];
    if (!x) { x = this.d.stati[c] = { punteggio: Math.round(1050 + 900 * this.caso()), partite: 0, vinte: 0, titoli: 0 }; this._scrivi(); }
    const forza = forzaDaPunteggio(x.punteggio);
    return { codice: c, ...x, forza, livello: livelloDaForza(forza) };
  }
  persona(nome) { return this.d.persone[nome] ?? { punteggio: 1500, partite: 0, vinte: 0 }; }
  /**
   * Aggiorna dopo una partita. a/b = { stato, persona? } (persona = nome, se a giocare era una persona).
   * Il vincitore guadagna di più se era sfavorito e se ha vinto con tanti punti di scarto.
   */
  registra(a, b, { vincitore, punti = [1, 0], simulata = false } = {}) {
    const lato = (x) => (x.persona ? (this.d.persone[x.persona] ||= { punteggio: 1500, partite: 0, vinte: 0 }) : (this.stato(x.stato), this.d.stati[x.stato]));
    const A = lato(a), B = lato(b);
    const atteso = 1 / (1 + 10 ** ((B.punteggio - A.punteggio) / 340)); // 340: tarato sulla simulazione (mani da 5 tappi, a 11 punti)
    const scarto = 1 + Math.min(11, Math.abs(punti[0] - punti[1])) / 11;
    const delta = (simulata ? 12 : 20) * scarto * ((vincitore === 0 ? 1 : 0) - atteso);
    for (const [x, d, v] of [[A, delta, vincitore === 0], [B, -delta, vincitore === 1]]) {
      x.punteggio = Math.round(Math.max(1000, Math.min(2000, x.punteggio + d)));
      x.partite++; if (v) x.vinte++;
    }
    this._scrivi();
  }
  titolo(c) { this.stato(c); this.d.stati[c].titoli = (this.d.stati[c].titoli || 0) + 1; this._scrivi(); }
  /** Tutti gli stati già visti, dal più forte */
  classifica() { return Object.keys(this.d.stati).map((c) => ({ ...this.stato(c), nome: nomeStato(c) })).sort((a, b) => b.punteggio - a.punteggio); }
  azzera() { this.d = { stati: {}, persone: {} }; this._scrivi(); }
}

/**
 * Un lancio simulato: distanza dal muro in metri, o null se fuori.
 * Mediane allineate a bot.md: forza 0 ≈ 18 cm (sotto il Principiante), forza 1 ≈ 1,2 cm (Campione).
 */
export function lancioSimulato(forza, r = Math.random) {
  const f = Math.max(0, Math.min(1, forza));
  if (r() < 0.11 - 0.1 * f) return null;
  const mediana = Math.exp(Math.log(0.18) + (Math.log(0.012) - Math.log(0.18)) * f);
  return Math.min(3, mediana * Math.exp(0.85 * gauss(r)));
}

/** Lanci a testa in una partita (regola della persona: 5, più gli extra se si è pari). */
export let LANCI_PER_PARTITA = 5;
export function impostaLanci(n) { if (n >= 1) LANCI_PER_PARTITA = Math.round(n); }

/** Punteggio (scelta della persona, 20/12, "1 e 3"): a fine mano ogni tappo vale secondo la fascia di
 *  distanza dal muro (1 entro 50 cm, 2 entro 20 cm, 3 entro 5 cm), per tutti e due i giocatori; si giocano più
 *  mani e vince chi arriva per primo a 11 punti (se ci arrivano insieme, chi ne ha di più; se pari, altra mano). */
export const PUNTEGGIO = Object.freeze({ fasce: Object.freeze([[0.05, 3], [0.20, 2], [0.50, 1]]), obiettivo: 11 });
export const puntiTappo = (d) => (d == null ? 0 : PUNTEGGIO.fasce.find(([m]) => d < m)?.[1] ?? 0);

/**
 * Partita simulata con le regole del gioco: mani da 5 tappi a testa (gli urti fra tappi non sono simulati),
 * punti a fasce, vince chi arriva prima a 11. extra = mani giocate oltre la prima (solo informativo).
 */
export function simulaPartita(forzaA, forzaB, r = Math.random, lanci = LANCI_PER_PARTITA, ostacoli = 0) {
  const punti = [0, 0], migliori = [null, null];
  const min = (a, b) => (a == null ? b : b == null ? a : Math.min(a, b));
  let mani = 0;
  for (; mani < 60; mani++) {
    for (const [k, f] of [[0, forzaA], [1, forzaB]]) for (let i = 0; i < lanci; i++) {
      let d = lancioSimulato(f, r);
      // ogni ostacolo devia un tiro su 25: il tappo finisce più lontano, a volte fuori
      for (let o = 0; o < ostacoli && d != null; o++) if (r() < 0.04) d = r() < 0.3 ? null : Math.min(3, d * Math.exp(Math.abs(gauss(r))));
      migliori[k] = min(migliori[k], d); punti[k] += puntiTappo(d);
    }
    if (Math.max(...punti) >= PUNTEGGIO.obiettivo && punti[0] !== punti[1]) break;
  }
  if (punti[0] === punti[1]) punti[r() < 0.5 ? 0 : 1]++; // non succede in pratica
  return { punti, vincitore: punti[0] > punti[1] ? 0 : 1, migliori, mani: mani + 1, extra: 0 };
}

// ------------------------------------------------------------------ calendari
/** Girone all'italiana col metodo del cerchio: giornate di partite [casa, ospite]. */
export function calendarioGirone(squadre, andataRitorno = false) {
  const s = [...squadre]; if (s.length % 2) s.push(null);
  const n = s.length, giornate = [];
  for (let g = 0; g < n - 1; g++) {
    const p = [];
    for (let i = 0; i < n / 2; i++) {
      const a = s[i], b = s[n - 1 - i];
      if (a != null && b != null) p.push((g + i) % 2 ? [b, a] : [a, b]);
    }
    giornate.push(p);
    s.splice(1, 0, s.pop()); // ruota tutti tranne il primo
  }
  if (andataRitorno) giornate.push(...giornate.map((p) => p.map(([a, b]) => [b, a])));
  return giornate;
}
// ordine delle teste di serie nel tabellone: 1 e 2 si incontrano solo in finale
function ordineTabellone(k) {
  let o = [1];
  while (o.length < k) { const m = o.length * 2; o = o.flatMap((s) => [s, m + 1 - s]); }
  return o;
}

// ------------------------------------------------------------------ classifiche dei gironi
function righeGirone(girone, partite) {
  const r = new Map(girone.squadre.map((c) => [c, { codice: c, giocate: 0, vinte: 0, perse: 0, punti: 0, fatti: 0, subiti: 0, migliore: null, extra: 0 }]));
  for (const p of partite) {
    if (!p.risultato) continue;
    const [a, b] = [r.get(p.casa), r.get(p.ospite)]; if (!a || !b) continue;
    const { punti: [pa, pb], vincitore, migliori = [] } = p.risultato;
    for (const [x, f, s, m, v] of [[a, pa, pb, migliori[0], vincitore === 0], [b, pb, pa, migliori[1], vincitore === 1]]) {
      x.giocate++; x.fatti += f; x.subiti += s;
      if (v) { x.vinte++; x.punti += PUNTI_VITTORIA; } else x.perse++;
      if (m != null) x.migliore = x.migliore == null ? m : Math.min(x.migliore, m);
      if (p.risultato.extra) x.extra++;
    }
  }
  return [...r.values()];
}
const conf = (a, b) => (a.migliore ?? 99) - (b.migliore ?? 99);
/** Ordina: punti, scontri diretti fra le pari, differenza punti, punti fatti, lancio migliore, sorteggio fisso. */
function ordinaGirone(righe, partite, seme) {
  const base = (a, b) => b.punti - a.punti;
  const gruppi = new Map();
  for (const x of righe) { if (!gruppi.has(x.punti)) gruppi.set(x.punti, []); gruppi.get(x.punti).push(x); }
  for (const g of gruppi.values()) {
    if (g.length < 2) continue;
    const ids = new Set(g.map((x) => x.codice)), dir = new Map(g.map((x) => [x.codice, 0]));
    for (const p of partite) if (p.risultato && ids.has(p.casa) && ids.has(p.ospite)) {
      const v = p.risultato.vincitore === 0 ? p.casa : p.ospite; dir.set(v, dir.get(v) + 1);
    }
    for (const x of g) x.direttiVinti = dir.get(x.codice);
  }
  return righe.sort((a, b) => base(a, b) || (b.direttiVinti ?? 0) - (a.direttiVinti ?? 0)
    || (b.fatti - b.subiti) - (a.fatti - a.subiti) || b.fatti - a.fatti || conf(a, b)
    || hash(seme + a.codice) - hash(seme + b.codice));
}
// confronto fra squadre di gironi diversi (ripescaggio, teste di serie): medie per partita
function ordinaFraGironi(righe, seme) {
  const m = (x, k) => x.giocate ? x[k] / x.giocate : 0;
  return righe.sort((a, b) => m(b, 'punti') - m(a, 'punti') || (m(b, 'fatti') - m(b, 'subiti')) - (m(a, 'fatti') - m(a, 'subiti'))
    || m(b, 'fatti') - m(a, 'fatti') || conf(a, b) || hash(seme + a.codice) - hash(seme + b.codice));
}

// ------------------------------------------------------------------ il torneo
let contatore = 0;

/**
 * Crea un torneo nuovo.
 * @param {object} o
 *   formato        'campionato' | 'mondiale' | 'fasefinale' | 'continentale' | 'coppa'
 *   umani          [{ stato: 'IT', nome: 'Marco' }]  da 0 a 4 persone, ognuna con uno stato diverso
 *   continente     per 'continentale' (obbligatorio) e, se vuoi, per pescare le squadre del 'campionato'/'coppa'
 *   squadre        numero di squadre (campionato: 10 di default, 4..20; coppa: 8, 16, 32 o 64)
 *   partecipanti   facoltativo: elenco preciso di codici (si aggiungono gli umani se mancano)
 *   andataRitorno  solo campionato: ogni coppia si incontra due volte
 *   difficolta     'facile' | 'normale' | 'difficile' (sposta la forza delle squadre del computer)
 *   seme, nome, id facoltativi
 */
export function creaTorneo(o = {}) {
  const setId = o.set ?? 'stati';
  const setX = SETS.get(setId);
  if (!setX) throw new Error(`Set di squadre sconosciuto: ${setId}`);
  const fmt = formatiDi(setId).find((f) => f.id === o.formato);
  const formato = fmt?.id;
  if (!formato) throw new Error(`Formato non disponibile per ${setX.nome}: ${o.formato}`);
  const umani = (o.umani || []).map((u) => ({ stato: String(u.stato), nome: String(u.nome || '').trim() || nomeStato(u.stato) }));
  if (new Set(umani.map((u) => u.stato)).size !== umani.length) throw new Error('Due persone non possono rappresentare lo stesso stato');
  if (umani.length > 4) throw new Error('Al massimo 4 persone');
  const areaIn = o.area ?? o.continente;
  const continente = formato === 'continentale' ? areaIn : (areaIn && areaIn !== 'mondo' && areaIn !== 'tutto' && formato !== 'mondiale' && formato !== 'fasefinale' ? areaIn : null);
  const area = setX.aree.find((a) => a.id === continente);
  if (formato === 'continentale' && !area) throw new Error(`Scegli: ${setX.areaNome.toLowerCase()}`);
  for (const u of umani) {
    if (!o.partecipanti && !setX.codici.includes(u.stato)) throw new Error(`${nomeStato(u.stato)} non fa parte di ${setX.nome}`);
    if (area && !area.codici.includes(u.stato) && !o.partecipanti) throw new Error(`${nomeStato(u.stato)} non è in ${area.nome}`);
  }

  const seme = o.seme ?? Math.floor(Math.random() * 2 ** 31);
  const st = { s: seme | 0 }, r = rng(st);
  const pool = elementiDi(setId, continente);
  const quante = {
    campionato: Math.max(4, Math.min(20, o.squadre ?? fmt.squadre ?? 10)), coppa: potenzaDue(Math.max(4, Math.min(64, pool.length, o.squadre ?? fmt.squadre ?? 16))),
    fasefinale: 40, mondiale: fmt.squadre ?? pool.length, continentale: fmt.squadre ?? pool.length,
  }[formato];

  // forza: un fondo fisso per stato (così le "grandi" restano grandi da un torneo all'altro) più la forma del momento
  // forza: dallo storico (casuale la prima volta, poi segue i risultati); senza storico, a caso
  const sposta = DIFFICOLTA[o.difficolta] ?? 0;
  const storico = o.storico ?? null;
  const forzaDi = (c) => Math.max(0, Math.min(1, (storico ? storico.stato(c).forza : r()) + sposta));
  const forze = new Map(pool.map((c) => [c, forzaDi(c)]));
  for (const u of umani) if (!forze.has(u.stato)) forze.set(u.stato, forzaDi(u.stato));

  let scelti;
  if (o.partecipanti?.length) scelti = [...new Set([...umani.map((u) => u.stato), ...o.partecipanti.map(String)])];
  else {
    // squadre fisse del formato (es. le 13 del Mondiale dei Popoli), poi le altre a sorte
    const fissi = (fmt.fissi || []).filter((c) => pool.includes(c) && !umani.some((u) => u.stato === c));
    const altri = [...fissi, ...mescola(pool.filter((c) => !umani.some((u) => u.stato === c) && !fissi.includes(c)), r)];
    // fase finale dei mondiali: le più forti (più una spruzzata di caso); campionato e coppa: a sorte
    const ordinati = formato !== 'fasefinale' ? altri
      : altri.sort((a, b) => forze.get(b) + 0.15 * hash(seme + b) - forze.get(a) - 0.15 * hash(seme + a));
    scelti = [...umani.map((u) => u.stato), ...ordinati].slice(0, Math.max(quante, umani.length));
  }
  if (scelti.length < 2) throw new Error('Servono almeno 2 squadre');

  const squadre = {};
  for (const c of scelti) {
    const u = umani.find((x) => x.stato === c);
    const f = forze.get(c) ?? forzaDi(c);
    // il livello dipende dal posto in classifica di forza, così ogni torneo ha qualche campione
    squadre[c] = { codice: c, nome: nomeStato(c), forza: +f.toFixed(3), livello: livelloDaForza(f),
      umano: !!u, giocatore: u?.nome ?? null, continente: areaDi(c) };
  }

  const titolo = o.nome || (formato === 'continentale' ? area.titolo
    : `${fmt.titolo ?? fmt.nome}${area && (formato === 'campionato' || formato === 'coppa') ? ` · ${area.nome}` : ''}`);

  const t = new Torneo({
    versione: 3, set: setId, id: o.id ?? `t${Date.now().toString(36)}${(contatore++).toString(36)}`, formato, nome: titolo,
    continente, difficolta: o.difficolta ?? 'normale', ostacoli: OSTACOLI_TORNEO.some((x) => x.id === o.ostacoli) ? o.ostacoli : 'no', campo: o.campo === 'menu' ? 'menu' : 'caso', andataRitorno: !!o.andataRitorno, creato: new Date().toISOString(),
    seme, rng: st.s, squadre, umani, fasi: [], piano: pianoTorneo(formato, scelti.length, { stile: fmt.piano }), finito: false, podio: null,
  }, { storico });
  t._costruisciFase(0, scelti);
  return t;
}

export class Torneo {
  constructor(dati, { storico = null } = {}) { this.d = dati; this._ascolti = {}; this.storico = storico; }
  /** Ricarica un torneo salvato; passate lo storico perché i risultati continuino ad aggiornarlo. */
  static daJSON(j, opz = {}) { return new Torneo(typeof j === 'string' ? JSON.parse(j) : structuredCloneSicuro(j), opz); }
  toJSON() { return this.d; }

  get id() { return this.d.id; }
  get nome() { return this.d.nome; }
  get formato() { return this.d.formato; }
  get finito() { return this.d.finito; }
  get fasi() { return this.d.fasi; }
  get faseCorrente() { return this.d.fasi.at(-1); }
  squadra(c) { return this.d.squadre[c]; }
  get squadre() { return Object.values(this.d.squadre); }
  get umani() { return this.d.umani; }
  on(ev, cb) { (this._ascolti[ev] ||= []).push(cb); return () => { this._ascolti[ev] = this._ascolti[ev].filter((f) => f !== cb); }; }
  _emetti(ev, x) { for (const f of this._ascolti[ev] || []) try { f(x, this); } catch (e) { console.error(e); } }
  _r() { const st = { s: this.d.rng }; const r = rng(st); return { r, fine: () => { this.d.rng = st.s; } }; }

  /** Tutte le partite, in ordine di gioco. */
  partite() { return this.d.fasi.flatMap((f) => f.partite); }
  partita(id) { return this.partite().find((p) => p.id === id); }
  /** Una partita coinvolge almeno una persona? */
  conUmano(p) { return !!(this.d.squadre[p.casa]?.umano || this.d.squadre[p.ospite]?.umano); }

  // ---------------------------------------------------- costruzione delle fasi
  _costruisciFase(i, squadre) {
    const piano = this.d.piano[i]; if (!piano) return;
    const { r, fine } = this._r();
    const fase = { indice: i, tipo: piano.tipo, nome: piano.nome, partite: [], finita: false };
    if (piano.tipo === 'gironi') {
      fase.passano = piano.passano; fase.ripescate = piano.ripescate ?? 0;
      const g = piano.gironi;
      // sorteggio a fasce: le teste di serie (più forti, o meglio piazzate nella fase prima) in gironi diversi
      const ord = i === 0 ? [...squadre].sort((a, b) => this.d.squadre[b].forza - this.d.squadre[a].forza) : [...squadre];
      const gironi = Array.from({ length: g }, (_, k) => ({ nome: g === 1 ? '' : nomeGirone(k), squadre: [] }));
      for (let f = 0; f * g < ord.length; f++) {
        const fascia = mescola(ord.slice(f * g, f * g + g), r);
        const posti = mescola([...gironi.keys()], r).sort((a, b) => gironi[a].squadre.length - gironi[b].squadre.length);
        fascia.forEach((c, k) => gironi[posti[k]].squadre.push(c));
      }
      fase.gironi = gironi;
      gironi.forEach((gi, k) => {
        calendarioGirone(gi.squadre, this.d.andataRitorno && g === 1).forEach((giornata, gg) => giornata.forEach(([a, b]) => {
          fase.partite.push({ id: `${i}${gi.nome || 'U'}${gg + 1}${a}${b}`, fase: i, girone: k, giornata: gg + 1, casa: a, ospite: b, risultato: null });
        }));
      });
      fase.partite.sort((a, b) => a.giornata - b.giornata || a.girone - b.girone);
      fase.giornate = Math.max(...fase.partite.map((p) => p.giornata));
    } else {
      // tabellone: le squadre arrivano già ordinate per merito (teste di serie)
      let k = potenzaDue(squadre.length);
      let teste = squadre.slice(0, k);
      if (i === 0) teste = teste.sort((a, b) => this.d.squadre[b].forza - this.d.squadre[a].forza);
      const ordine = ordineTabellone(k).map((s) => teste[s - 1]);
      // evita di rigiocare subito una partita dello stesso girone
      const gir = this._gironeDi(i - 1);
      for (let p = 0; p < ordine.length; p += 2) {
        if (gir && gir(ordine[p]) != null && gir(ordine[p]) === gir(ordine[p + 1])) {
          for (let q = (p + 2) % ordine.length; q !== p; q = (q + 2) % ordine.length) {
            if (gir(ordine[q + 1]) !== gir(ordine[p]) && gir(ordine[p + 1]) !== gir(ordine[q])) { [ordine[p + 1], ordine[q + 1]] = [ordine[q + 1], ordine[p + 1]]; break; }
          }
        }
      }
      fase.squadre = k; fase.turni = [];
      this._aggiungiTurno(fase, ordine);
    }
    fine();
    this.d.fasi.push(fase);
    this._emetti('fase', fase);
  }
  _gironeDi(i) {
    const f = this.d.fasi[i]; if (!f || f.tipo !== 'gironi') return null;
    const m = new Map(); f.gironi.forEach((g, k) => g.squadre.forEach((c) => m.set(c, k)));
    return (c) => m.get(c);
  }
  _aggiungiTurno(fase, squadre) {
    const n = squadre.length, t = fase.turni.length;
    fase.turni.push({ nome: nomeTurno(n), squadre: n });
    for (let p = 0; p < n; p += 2) fase.partite.push({ id: `${fase.indice}T${t}-${p / 2}`, fase: fase.indice, turno: t, giornata: t + 1, casa: squadre[p], ospite: squadre[p + 1], risultato: null });
    if (n === 4) fase._semifinali = true;
  }

  // ---------------------------------------------------- classifiche
  /** Classifica di un girone: [{ posizione, codice, nome, giocate, vinte, perse, punti, fatti, subiti, differenza, migliore, umano, esito }] */
  classifica(faseIdx = this.d.fasi.length - 1, gironeIdx = 0) {
    const f = this.d.fasi[faseIdx]; if (!f || f.tipo !== 'gironi') return [];
    const g = f.gironi[gironeIdx];
    const partite = f.partite.filter((p) => p.girone === gironeIdx);
    const righe = ordinaGirone(righeGirone(g, partite), partite, this.d.seme + ':' + faseIdx);
    const ripescate = new Set(f.finita ? f.ripescateCodici || [] : this._ripescateProvvisorie(f, faseIdx));
    return righe.map((x, k) => ({ ...x, posizione: k + 1, nome: nomeStato(x.codice), differenza: x.fatti - x.subiti,
      umano: !!this.d.squadre[x.codice]?.umano,
      esito: !f.passano ? (k === 0 ? 'primo' : null) : k < f.passano ? 'passa' : ripescate.has(x.codice) ? 'ripescata' : null }));
  }
  _ripescateProvvisorie(f, faseIdx) {
    if (!f.ripescate) return [];
    const cand = f.gironi.map((g, k) => {
      const p = f.partite.filter((x) => x.girone === k);
      return ordinaGirone(righeGirone(g, p), p, this.d.seme + ':' + faseIdx)[f.passano];
    }).filter(Boolean);
    return ordinaFraGironi(cand, this.d.seme).slice(0, f.ripescate).map((x) => x.codice);
  }
  /** Classifica delle squadre al posto del ripescaggio (es. le quarte), con chi è dentro. */
  classificaRipescaggio(faseIdx = this.d.fasi.length - 1) {
    const f = this.d.fasi[faseIdx]; if (!f?.ripescate) return [];
    const dentro = new Set(this._ripescateProvvisorie(f, faseIdx));
    const cand = f.gironi.map((g, k) => ({ ...this.classifica(faseIdx, k)[f.passano], girone: g.nome })).filter((x) => x.codice);
    return ordinaFraGironi(cand, this.d.seme).map((x, k) => ({ ...x, posizione: k + 1, esito: dentro.has(x.codice) ? 'ripescata' : null }));
  }

  // ---------------------------------------------------- svolgimento
  /** La prossima partita da giocare (con persona o no), o null se il torneo è finito. */
  prossima() {
    this._chiudiFasi();
    const f = this.faseCorrente; if (!f || this.d.finito) return null;
    return f.partite.find((p) => !p.risultato) ?? null;
  }
  /**
   * Simula tutte le partite del computer fino alla prossima partita con una persona e la ritorna.
   * Ritorna null quando non ci sono più persone in gara (allora simulaTutto() porta il torneo alla fine).
   * Le partite del computer della stessa giornata vengono simulate prima della partita della persona.
   */
  avanza() {
    for (let giri = 0; giri < 100000; giri++) {
      const p = this.prossima(); if (!p) return null;
      if (this.conUmano(p)) {
        // simula prima le altre partite della stessa giornata della fase
        const f = this.d.fasi[p.fase];
        for (const q of f.partite) if (!q.risultato && q.giornata === p.giornata && !this.conUmano(q)) this.simula(q.id);
        return p;
      }
      this.simula(p.id);
    }
    return null;
  }
  /** Simula una partita (anche di una persona, se non vuole giocarla). */
  simula(id) {
    const p = this.partita(id); if (!p || p.risultato) return p;
    const { r, fine } = this._r();
    const [a, b] = [this.d.squadre[p.casa], this.d.squadre[p.ospite]];
    const fz = (x) => (!x.umano ? x.forza : this.storico ? forzaDaPunteggio(this.storico.persona(x.giocatore).punteggio) : 0.5);
    const ris = simulaPartita(fz(a), fz(b), r, LANCI_PER_PARTITA, this.ostacoliPartita(p));
    fine();
    return this._salvaRisultato(p, { ...ris, simulata: true });
  }
  /** Porta il torneo alla fine simulando tutto, comprese le partite delle persone. */
  simulaTutto() { for (let p; (p = this.prossima());) this.simula(p.id); return this; }

  /**
   * Risultato di una partita giocata nel gioco. Forme accettate:
   *   { punti: [casa, ospite], vincitore: 0|1|codice, migliori?: [m, m], extra? }
   *   { punti: { IT: 6, FR: 4 }, vincitore: 'IT', migliori?: { IT: 0.02 } }
   *   { giocatori: [{ stato, punti, migliorDistanza }], vincitore: 'IT' | nome }  (come registraPartita di classifiche.js)
   */
  registraRisultato(id, ris) {
    const p = this.partita(id); if (!p) throw new Error(`Partita ${id} inesistente`);
    if (p.risultato) throw new Error('Partita già giocata');
    return this._salvaRisultato(p, { ...normalizzaRisultato(p, ris), simulata: false });
  }
  _salvaRisultato(p, ris) {
    const tondo = (m) => (m == null ? null : Math.round(m * 1e5) / 1e5);
    p.risultato = { punti: ris.punti, vincitore: ris.vincitore, migliori: (ris.migliori ?? [null, null]).map(tondo), extra: ris.extra || 0, simulata: !!ris.simulata };
    if (this.storico) {
      const lato = (c) => { const s = this.d.squadre[c]; return { stato: c, persona: s.umano ? s.giocatore : null }; };
      try {
        this.storico.registra(lato(p.casa), lato(p.ospite), p.risultato);
        // il livello delle squadre del computer segue lo storico anche durante il torneo
        const sposta = DIFFICOLTA[this.d.difficolta] ?? 0;
        for (const c of [p.casa, p.ospite]) {
          const s = this.d.squadre[c]; if (s.umano) continue;
          s.forza = +Math.max(0, Math.min(1, this.storico.stato(c).forza + sposta)).toFixed(3);
          s.livello = livelloDaForza(s.forza);
        }
      } catch (e) { console.warn(e); }
    }
    this._emetti('risultato', p);
    // traguardi nell'eliminazione diretta: turno superato, finale raggiunta
    const fz = this.d.fasi[p.fase];
    if (fz.tipo === 'eliminazione' && !p.finale && !p.terzoPosto) {
      const w = p.risultato.vincitore === 0 ? p.casa : p.ospite;
      if (this.d.squadre[w]?.umano) this._turnoRaggiunto(w, fz.turni[p.turno].squadre / 2, fz.nome);
    }
    this._chiudiFasi();
    return p;
  }

  _turnoRaggiunto(c, n, fase) {
    const tipo = TIPO_TURNO[n]; if (!tipo) return;
    const testo = { finale: 'In finale!', semifinale: 'In semifinale', quarti: 'Ai quarti di finale', ottavi: 'Agli ottavi di finale',
      sedicesimi: 'Ai sedicesimi di finale', trentaduesimi: 'Ai trentaduesimi di finale' }[tipo];
    this._traguardo(tipo, c, { fase, turno: nomeTurno(n), descrizione: testo });
  }

  /** Traguardi delle persone (per i punti carriera): salvati nel torneo e mandati con l'evento 'traguardo'. */
  _traguardo(tipo, c, extra = {}) {
    const s = this.d.squadre[c]; if (!s?.umano) return;
    const molt = MOLTIPLICATORE_TRAGUARDI[this.d.formato] ?? 1;
    const e = { id: `${this.d.id}:${tipo}${extra.chiave ? ':' + extra.chiave : ''}`, tipo, titolo: this.d.nome, torneoId: this.d.id, torneo: this.d.nome, formato: this.d.formato, set: this.d.set ?? 'stati',
      stato: c, nomeStato: s.nome, giocatore: s.giocatore, squadre: Object.keys(this.d.squadre).length,
      punti: Math.round((PUNTI_TRAGUARDO[tipo] ?? 0) * molt), data: new Date().toISOString(), ...extra };
    (this.d.traguardi ||= []).push(e);
    this._emetti('traguardo', e);
  }

  _chiudiFasi() {
    for (;;) {
      const f = this.faseCorrente; if (!f || this.d.finito) return;
      if (f.partite.some((p) => !p.risultato)) return;
      if (f.tipo === 'eliminazione') {
        const t = f.turni.length - 1, ult = f.partite.filter((p) => p.turno === t);
        const vinc = ult.map((p) => (p.risultato.vincitore === 0 ? p.casa : p.ospite));
        if (vinc.length > 1) {
          if (ult.length === 2) { // dopo le semifinali: finale per il 3° posto, poi la finale
            const perd = ult.map((p) => (p.risultato.vincitore === 0 ? p.ospite : p.casa));
            const n = f.turni.length;
            f.turni.push({ nome: 'Finale per il 3° posto', squadre: 2, terzo: true });
            f.partite.push({ id: `${f.indice}T${n}-0`, fase: f.indice, turno: n, giornata: n + 1, casa: perd[0], ospite: perd[1], risultato: null, terzoPosto: true });
            const nf = f.turni.length;
            f.turni.push({ nome: 'Finale', squadre: 2 });
            f.partite.push({ id: `${f.indice}T${nf}-0`, fase: f.indice, turno: nf, giornata: nf + 1, casa: vinc[0], ospite: vinc[1], risultato: null, finale: true });
          } else this._aggiungiTurno(f, vinc);
          continue;
        }
        // finita la finale (o il terzo posto che la precede)
        const fin = f.partite.find((p) => p.finale) ?? ult[0];
        const ter = f.partite.find((p) => p.terzoPosto);
        const v = (p, w) => (p.risultato.vincitore === (w ? 0 : 1) ? p.casa : p.ospite);
        f.finita = true;
        this._fine([v(fin, true), v(fin, false), ...(ter ? [v(ter, true), v(ter, false)] : [])]);
        return;
      }
      // gironi finiti: chi passa
      f.finita = true;
      const classifiche = f.gironi.map((_, k) => this.classifica(f.indice, k));
      if (!f.passano) { this._fine(classifiche[0].map((x) => x.codice)); return; }
      f.ripescateCodici = this._ripescateProvvisorie(f, f.indice);
      // ordine di merito per il sorteggio successivo: tutte le prime, poi le seconde, ... poi le ripescate
      const per = [];
      for (let pos = 0; pos < f.passano; pos++) per.push(...ordinaFraGironi(classifiche.map((c) => c[pos]).filter(Boolean), this.d.seme).map((x) => x.codice));
      per.push(...f.ripescateCodici);
      f.qualificate = per;
      // traguardi: qualificazione (alla fase a gironi successiva) o accesso al tabellone
      const prossima = this.d.piano[f.indice + 1];
      for (const u of this.d.umani) {
        if (!per.includes(u.stato)) continue;
        const ripescata = f.ripescateCodici.includes(u.stato);
        const k = f.gironi.findIndex((g) => g.squadre.includes(u.stato));
        const pos = classifiche[k]?.find((x) => x.codice === u.stato)?.posizione;
        const gn = f.gironi[k].nome, dove = gn ? `nel girone ${gn}` : 'nel girone';
        const base = { fase: f.nome, posizione: pos, chiave: f.indice };
        if (pos === 1) this._traguardo('primoGirone', u.stato, { ...base, girone: gn, descrizione: `Primo ${dove}` });
        this._traguardo('gironeSuperato', u.stato, { ...base, girone: gn, descrizione: `Superato il girone (${f.nome.toLowerCase()})` });
        if (ripescata) this._traguardo('ripescato', u.stato, { ...base, descrizione: 'Ripescato fra le migliori' });
        if (prossima?.tipo === 'gironi') this._traguardo('qualificato', u.stato, { fase: f.nome, ripescata, posizione: pos, descrizione: `Qualificato alla ${prossima.nome.toLowerCase()}` });
        else if (prossima?.tipo === 'eliminazione') {
          this._traguardo('tabellone', u.stato, { fase: f.nome, ripescata, posizione: pos, descrizione: 'Nel tabellone a eliminazione diretta' });
          this._turnoRaggiunto(u.stato, prossima.squadre, prossima.nome);
        }
      }
      this._emetti('faseFinita', f);
      this._costruisciFase(f.indice + 1, per);
      if (!this.d.piano[f.indice + 1]) { this._fine(per); return; }
    }
  }
  _fine(ordine) {
    if (this.storico && ordine[0]) try { this.storico.titolo(ordine[0]); } catch {}
    // il podio lo premia il gameplay con premiazione(podio): qui resta solo nell'elenco del torneo
    ['campione', 'secondo', 'terzo'].forEach((tipo, k) => {
      if (ordine[k]) this._traguardo(tipo, ordine[k], { posizione: k + 1, podio: true, descrizione: ['Campione!', 'Secondo posto', 'Terzo posto'][k] });
    });
    this.d.finito = true; this.d.podio = ordine.slice(0, 3);
    this.d.terminato = new Date().toISOString();
    this._emetti('fine', this.riepilogo());
  }

  // ---------------------------------------------------- per le schermate
  /** Dati per gioco.js: chi gioca, con che stato e quale bot. */
  configPartita(id) {
    const p = this.partita(id); if (!p) return null;
    const f = this.d.fasi[p.fase];
    const g = (c) => { const s = this.d.squadre[c]; return { stato: c, nomeStato: s.nome, nome: s.umano ? s.giocatore : s.nome, tipo: s.umano ? 'umano' : 'bot', set: setDi(c) ?? this.d.set ?? 'stati', livello: s.umano ? null : s.livello, livelloBot: s.umano ? null : idLivelloBot(s.livello) }; };
    return { torneoId: this.d.id, partitaId: p.id, titolo: this.titoloPartita(p), torneo: this.d.nome, fase: f.nome,
      eliminazioneDiretta: f.tipo === 'eliminazione', giocatori: [g(p.casa), g(p.ospite)], contesto: this.contestoPartita(p),
      ostacoli: this.ostacoliPartita(p),  // numero 0–3: gli oggetti li sceglie il gameplay
      // campo: 'caso' = il gameplay lo estrae col numero semeArena (uguale per la stessa partita); null = quello del menu
      arena: (this.d.campo ?? 'caso') === 'caso' ? 'caso' : null, semeArena: Math.floor(hash(`${this.d.seme}:arena:${p.id}`) * 2 ** 31) };
  }

  /** Quanti ostacoli nella partita (0–3), sempre uguale per la stessa partita (dal seme del torneo). */
  ostacoliPartita(p) {
    const modo = this.d.ostacoli ?? 'no', h = (k) => hash(`${this.d.seme}:ost:${p.id}:${k}`);
    let n = 0;
    if (/^[123]$/.test(modo)) n = +modo;
    else if (modo === 'caso') n = Math.min(3, Math.floor(h('n') * 4));
    else if (modo === 'crescenti') {
      // dalla prima fase alla finale: 0 → 3
      const f = this.d.fasi[p.fase], tot = this.d.piano.length;
      const passo = f.tipo === 'eliminazione' ? (p.turno + 1) / f.turni.length : (p.giornata / Math.max(1, f.giornate || 1)) * 0.5;
      n = Math.min(3, Math.round(3 * ((p.fase + passo) / tot)));
    }
    return n;
  }

  /** Numeri dei due contendenti per il commento d'apertura (classifica, serie, punti...). */
  contestoPartita(p) {
    const f = this.d.fasi[p.fase];
    // su tutto il torneo, nelle partite già giocate in ordine
    const storia = (c) => {
      let vinte = 0, perse = 0, fatti = 0, subiti = 0, serie = 0;
      for (const fz of this.d.fasi) for (const q of fz.partite) {
        if (!q.risultato || (q.casa !== c && q.ospite !== c)) continue;
        const io = q.casa === c ? 0 : 1, v = q.risultato.vincitore === io;
        fatti += q.risultato.punti[io]; subiti += q.risultato.punti[1 - io];
        if (v) { vinte++; serie = serie > 0 ? serie + 1 : 1; } else { perse++; serie = serie < 0 ? serie - 1 : -1; }
      }
      return { giocate: vinte + perse, vinte, perse, serie, fatti, subiti, diff: fatti - subiti };
    };
    if (f.tipo === 'eliminazione') {
      const nome = f.turni[p.turno].nome;
      const decisiva = p.finale ? 'chi vince è campione' : p.terzoPosto ? 'in palio il terzo posto' : nome === 'Semifinali' ? 'chi vince va in finale' : null;
      return { tipo: 'eliminazione', turno: nome, fase: f.nome, decisiva,
        giocatori: [p.casa, p.ospite].map((c) => ({ stato: c, nomeStato: nomeStato(c), ...storia(c) })) };
    }
    const tab = this.classifica(p.fase, p.girone), g = f.gironi[p.girone];
    const pf = f.partite.filter((q) => q.girone === p.girone);
    const restano = (c) => pf.filter((q) => !q.risultato && (q.casa === c || q.ospite === c)).length;
    const riga = (c) => tab.find((x) => x.codice === c);
    const certa = (c, o) => {
      if (!f.passano) return null;
      const r = riga(c), dopoVittoria = r.punti + PUNTI_VITTORIA;
      // con la vittoria: passa di sicuro se meno di "passano" altre squadre possono arrivare ai suoi punti
      const sopra = tab.filter((x) => x.codice !== c && x.punti + PUNTI_VITTORIA * (restano(x.codice) - (x.codice === o ? 1 : 0)) >= dopoVittoria).length;
      if (sopra < f.passano) {
        const ora = tab.filter((x) => x.codice !== c && x.punti + PUNTI_VITTORIA * restano(x.codice) >= r.punti).length;
        if (ora >= f.passano) return `una vittoria qualifica ${nomeStato(c)}`;
      }
      // con la sconfitta (senza ripescaggio): fuori di sicuro se almeno "passano" altre sono già irraggiungibili
      if (!f.ripescate) {
        const max = r.punti + PUNTI_VITTORIA * (restano(c) - 1);
        if (tab.filter((x) => x.codice !== c && (x.punti + (x.codice === o ? PUNTI_VITTORIA : 0)) > max).length >= f.passano
          && tab.filter((x) => x.codice !== c && x.punti > r.punti + PUNTI_VITTORIA * restano(c)).length < f.passano)
          return `${nomeStato(c)} perdendo è fuori`;
      }
      return null;
    };
    const decisive = [certa(p.casa, p.ospite), certa(p.ospite, p.casa)].filter(Boolean);
    return { tipo: 'girone', fase: f.nome, girone: g.nome, giornata: p.giornata, giornate: Math.max(...pf.map((q) => q.giornata)),
      passano: f.passano ?? null, decisiva: decisive.join('; ') || null,
      giocatori: [p.casa, p.ospite].map((c) => {
        const r = riga(c), t = storia(c);
        return { stato: c, nomeStato: nomeStato(c), posizione: r.posizione, squadre: g.squadre.length, punti: r.punti,
          giocate: r.giocate, vinte: r.vinte, perse: r.perse, serie: t.serie, diff: r.fatti - r.subiti, fatti: r.fatti, subiti: r.subiti,
          restano: restano(c), giaQualificata: !!f.passano && tab.filter((x) => x.codice !== c && x.punti + PUNTI_VITTORIA * restano(x.codice) >= r.punti).length < f.passano,
          torneo: { vinte: t.vinte, perse: t.perse, fatti: t.fatti } };
      }) };
  }
  titoloPartita(p) {
    const f = this.d.fasi[p.fase];
    if (f.tipo === 'eliminazione') return `${this.d.nome} · ${f.turni[p.turno].nome}`;
    const gn = f.gironi[p.girone].nome;
    return `${this.d.nome} · ${f.nome}${gn ? `, girone ${gn}` : ''} · giornata ${p.giornata}`;
  }
  /** A che punto è ogni persona: { stato, nome, inGara, dove, esito } */
  statoUmani() {
    return this.d.umani.map((u) => {
      const c = u.stato; let inGara = true, dove = '', esito = null;
      for (const f of this.d.fasi) {
        if (f.tipo === 'gironi') {
          const k = f.gironi.findIndex((g) => g.squadre.includes(c));
          if (k < 0) { inGara = false; break; }
          const r = this.classifica(f.indice, k).find((x) => x.codice === c);
          dove = `${f.nome}${f.gironi[k].nome ? `, girone ${f.gironi[k].nome}` : ''}: ${r.posizione}° posto`;
          if (f.finita && f.passano && !f.qualificate.includes(c)) { inGara = false; esito = `eliminato ${{ Qualificazioni: 'nelle qualificazioni', 'Fase finale': 'nella fase a gironi', Gironi: 'nei gironi' }[f.nome] ?? 'nei gironi'}`; }
        } else {
          const mie = f.partite.filter((p) => (p.casa === c || p.ospite === c) && !p.terzoPosto);
          const ult = mie.at(-1); if (!ult) { inGara = false; break; }
          dove = f.turni[ult.turno].nome;
          if (ult.risultato && (ult.risultato.vincitore === 0 ? ult.ospite : ult.casa) === c) {
            const ter = f.partite.find((p) => p.terzoPosto && (p.casa === c || p.ospite === c));
            if (ter && !ter.risultato) dove = 'Finale per il 3° posto';
            else { inGara = false; esito = `eliminato: ${dove.toLowerCase()}`; }
          }
        }
      }
      if (this.d.finito) {
        const pos = this.d.podio.indexOf(c);
        esito = pos === 0 ? 'campione!' : pos === 1 ? '2° posto' : pos === 2 ? '3° posto' : esito ?? (this.d.formato === 'campionato' ? `${this.classifica(0, 0).find((x) => x.codice === c)?.posizione}° posto` : null);
        inGara = false;
      }
      return { stato: c, nome: u.nome, inGara, dove, esito };
    });
  }
  /** Partite di una squadra, in ordine. */
  partiteDi(c) { return this.partite().filter((p) => p.casa === c || p.ospite === c); }
  avanzamento() {
    const tutte = this.partite(), giocate = tutte.filter((p) => p.risultato).length;
    return { giocate, totale: tutte.length, fase: this.faseCorrente?.nome, fasiPreviste: this.d.piano.map((p) => p.nome) };
  }
  riepilogo() {
    const pod = this.d.podio || [];
    return { id: this.d.id, nome: this.d.nome, set: this.d.set ?? 'stati', formato: this.d.formato, continente: this.d.continente, data: this.d.terminato ?? this.d.creato,
      squadre: Object.keys(this.d.squadre).length, campione: pod[0] ?? null, secondo: pod[1] ?? null, terzo: pod[2] ?? null,
      umani: this.statoUmani().map(({ stato, nome, esito }) => ({ stato, nome, esito })) };
  }
}

function structuredCloneSicuro(x) { return JSON.parse(JSON.stringify(x)); }

function normalizzaRisultato(p, ris) {
  const idx = (k) => (k === 0 || k === 1 ? k : k === p.casa ? 0 : k === p.ospite ? 1 : -1);
  let punti, migliori = [null, null], vincitore;
  if (Array.isArray(ris.giocatori)) {
    const trova = (c) => ris.giocatori.find((g) => (g.stato?.codice ?? g.stato ?? g.elemento) === c) ?? {};
    const a = trova(p.casa), b = trova(p.ospite);
    punti = [a.punti ?? 0, b.punti ?? 0];
    migliori = [a.migliorDistanza ?? a.migliore ?? null, b.migliorDistanza ?? b.migliore ?? null];
    let v = ris.vincitore ?? ris.vincitori?.[0];
    if (v && typeof v === 'object') v = v.stato ?? v.nome;
    vincitore = idx(v); if (vincitore < 0) vincitore = [a, b].findIndex((g) => g.nome === v);
  } else {
    punti = Array.isArray(ris.punti) ? [...ris.punti] : [ris.punti?.[p.casa] ?? 0, ris.punti?.[p.ospite] ?? 0];
    if (ris.migliori) migliori = Array.isArray(ris.migliori) ? [...ris.migliori] : [ris.migliori[p.casa] ?? null, ris.migliori[p.ospite] ?? null];
    vincitore = idx(ris.vincitore);
  }
  if (vincitore < 0 || vincitore == null) vincitore = punti[0] > punti[1] ? 0 : punti[1] > punti[0] ? 1 : -1;
  if (vincitore < 0) throw new Error('Una partita di torneo deve avere un vincitore (lanci extra)');
  return { punti, migliori, vincitore, extra: ris.extra ? 1 : 0 };
}

// ------------------------------------------------------------------ salvataggio
const CHIAVE = 'tappi.campionati.v1';
const memoria = new Map();
function store(s) {
  if (s !== undefined) return s;
  try { if (typeof localStorage !== 'undefined') { localStorage.getItem('x'); return localStorage; } } catch {}
  return { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k) };
}

/** Archivio dei tornei (in corso e albo d'oro) salvato in localStorage. */
export class ArchivioTornei {
  constructor({ storage, chiave = CHIAVE, storico = null } = {}) { this.s = store(storage); this.k = chiave; this.storico = storico; this._carica(); }
  _carica() {
    let d = null; try { d = JSON.parse(this.s.getItem(this.k)); } catch {}
    this.d = { tornei: Array.isArray(d?.tornei) ? d.tornei : [], albo: Array.isArray(d?.albo) ? d.albo : [] };
    // nomi vecchi di tornei salvati: niente marchi o nomi di competizioni reali
    const NUOVI = { 'CONIFA World Football Cup': 'Mondiale dei Popoli', 'CONIFA European Football Cup': 'Europeo dei Popoli',
      'Coppa delle Regioni': 'Torneo delle Venti Regioni', 'Coppa Italia dei tappi': 'Coppa tricolore dei tappi' };
    for (const x of [...this.d.tornei, ...this.d.albo]) if (NUOVI[x.nome]) x.nome = NUOVI[x.nome];
  }
  _scrivi() { try { this.s.setItem(this.k, JSON.stringify(this.d)); } catch (e) { console.warn('Tornei non salvati', e); } }
  /** Tornei salvati, il più recente per primo (anche finiti, finché non li cancelli). */
  elenco() { return this.d.tornei.map((t) => Torneo.daJSON(t, { storico: this.storico })); }
  carica(id) { const t = this.d.tornei.find((x) => x.id === id); return t ? Torneo.daJSON(t, { storico: this.storico }) : null; }
  salva(t) {
    const j = JSON.parse(JSON.stringify(t.toJSON()));
    this.d.tornei = [j, ...this.d.tornei.filter((x) => x.id !== j.id)].slice(0, 8);
    if (t.finito && !this.d.albo.some((a) => a.id === t.id)) this.d.albo.unshift(t.riepilogo());
    this.d.albo = this.d.albo.slice(0, 200);
    this._scrivi();
  }
  elimina(id) { this.d.tornei = this.d.tornei.filter((x) => x.id !== id); this._scrivi(); }
  /** Albo d'oro: [{ nome, formato, data, campione, secondo, terzo, umani: [{ stato, nome, esito }] }] */
  albo() { return this.d.albo; }
  /** Quante volte ogni stato ha vinto: [{ codice, nome, titoli, finali }] */
  medagliere() {
    const m = new Map();
    for (const a of this.d.albo) for (const [c, k] of [[a.campione, 'titoli'], [a.secondo, 'finali'], [a.terzo, 'terzi']]) {
      if (!c) continue; if (!m.has(c)) m.set(c, { codice: c, nome: nomeStato(c), titoli: 0, finali: 0, terzi: 0 });
      m.get(c)[k]++;
    }
    return [...m.values()].sort((a, b) => b.titoli - a.titoli || b.finali - a.finali || b.terzi - a.terzi);
  }
  azzera() { this.d = { tornei: [], albo: [] }; this._scrivi(); }
}

// il set degli stati è sempre disponibile (anche in Node, senza tappi-bandiere.js)
registraSetTornei('stati', [...NOME_STATO.entries()].map(([codice, nome]) => ({ codice, nome })),
  { aree: CONTINENTI.map((c) => ({ ...c, codici: Object.keys(CONTINENTE_DI).filter((k) => CONTINENTE_DI[k] === c.id) })) });
