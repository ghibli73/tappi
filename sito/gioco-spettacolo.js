// gioco-spettacolo.js — eventi "da flipper" della partita (thread gameplay).
// Riconosce dal tiro gli episodi spettacolari (scontro, bocciata, carambola, tiro perfetto, ...)
// e li mette in fila: uno alla volta vanno al tabellone (amb.tabellone.evento), alla scena
// (amb.festeggia), ai suoni (gioco-suoni.js spettacolo) e a una scritta sullo schermo stile display a punti.
// Formato dell'evento: { tipo, titolo, sottotitolo, punti, giocatore: { nome, stato, set }, intensita 0..1, posizione {x,z}, durata ms }

export const PRIORITA = ['vittoria', 'perfetto', 'jackpot', 'cappotto', 'treSuTre', 'dueSuDue', 'carambola', 'bocciata', 'pariMillimetro', 'siluro', 'fascia3', 'quasi',
  'boomerang', 'rimbalzo', 'sponda', 'sorpasso', 'matchPoint', 'autogol', 'ciabattata', 'scontro', 'fuori', 'corto'];

/**
 * Analizza un tiro concluso.
 * @param {object} c cronaca: { attivo: id, giocatore, prima: Map id->{g,d,punti}, dopo: Map id->{g,d,punti},
 *   urti: [{a,b,intensita}], muro: bool, sponde: n, puntoPrima: idGiocatore|null, puntoDopo: idGiocatore|null, zMuro, posizione }
 */
export function analizzaTiro(c) {
  const ev = [];
  const me = c.dopo.get(c.attivo) || { d: null, punti: 0 };
  const g = c.giocatore;
  const add = (tipo, titolo, sottotitolo, extra = {}) => ev.push({ tipo, titolo, sottotitolo, giocatore: g, posizione: c.posizione, distanza: me.d, durata: 1600, intensita: 0.7, ...extra });
  const cm = (d) => `${(d * 100).toFixed(3).replace('.', ',')} cm`;

  // urti: tappi colpiti direttamente dal mio e tappi mossi in catena
  const diretti = new Set(), toccati = new Set();
  let forza = 0;
  for (const u of c.urti) {
    forza = Math.max(forza, u.intensita ?? 0);
    if (u.a === c.attivo) diretti.add(u.b); else if (u.b === c.attivo) diretti.add(u.a);
    for (const x of [u.a, u.b]) if (x !== c.attivo) toccati.add(x);
  }
  let bocciati = 0, persi = 0, autogol = 0;
  for (const id of toccati) {
    const p = c.prima.get(id), d = c.dopo.get(id);
    if (!p) continue;
    const giu = (d?.punti ?? 0) < p.punti || (p.d != null && d?.d == null);
    if (!giu) continue;
    if (p.g === g.id) autogol++; else { bocciati++; persi += p.punti - (d?.punti ?? 0); }
  }

  if (me.d != null && me.d < 0.005) add('perfetto', 'PERFETTO!', `${g.nome} a ${cm(me.d)}`, { punti: me.punti, intensita: 1, durata: 2600 });
  else if (me.punti >= 3) add('fascia3', 'WOW! +3', `${g.nome} a ${cm(me.d)}`, { punti: 3, intensita: 0.85 });
  if (toccati.size >= 3) add('carambola', 'CARAMBOLA!', `${toccati.size} tappi in movimento`, { intensita: Math.min(1, 0.6 + toccati.size * 0.1) });
  if (bocciati) add('bocciata', bocciati > 1 ? `BOCCIATA x${bocciati}!` : 'BOCCIATA!', persi ? `−${persi} all'avversario` : 'tappo avversario spostato', { punti: -persi, intensita: Math.min(1, 0.6 + forza) });
  if (c.muro && me.punti > 0) add('rimbalzo', 'RIMBALZO!', 'sulla gomma e dentro la fascia', { punti: me.punti });
  if (c.sponde > 0 && me.punti > 0) add('sponda', c.sponde > 1 ? 'DOPPIA SPONDA!' : 'DI SPONDA!', `+${me.punti}`, { punti: me.punti });
  if (c.puntoDopo === g.id && c.puntoPrima && c.puntoPrima !== g.id) add('sorpasso', 'SORPASSO!', `${g.nome} in punto`);
  if (autogol) add('autogol', 'AUTOGOL!', 'hai spostato un tuo tappo', { intensita: 0.4 });
  if (!bocciati && toccati.size < 3 && forza > 0.45) add('scontro', 'CRASH!', 'scontro fra tappi', { intensita: forza });
  // eventi spiritosi ed esaltanti (animazioni dell'ambiente): c.maxZ = punto più avanti del tappo, c.forza = forza del lancio 0..1
  const percorso = me.d != null ? c.zMuro - me.d : null;
  if (me.d == null) add('fuori', 'FUORI!', g.nome, { intensita: 0.3 });
  else if (percorso < 1.0) add('ciabattata', 'CIABATTATA!', `${g.nome}: ${percorso < 0.5 ? 'non è nemmeno partito' : 'si ferma subito'}`, { intensita: 0.3, durata: 2200 });
  else if (me.d > c.zMuro - 1.5) add('corto', 'CORTO!', 'serve più elastico', { intensita: 0.2 });
  if (c.muro && me.d != null && c.maxZ != null && c.maxZ - (c.zMuro - me.d) > 1.0) add('boomerang', 'BOOMERANG!', 'la gomma lo rispedisce indietro', { intensita: 0.4, durata: 2200 });
  if (me.d != null && me.punti === 2 && me.d - 0.05 < 0.01) { const mm = Math.max(0.1, (me.d - 0.05) * 1000); add('quasi', 'PER UN PELO!', `mancava ${mm.toFixed(1).replace('.', ',')} mm al 3`, { mancava_mm: mm, intensita: 0.5, durata: 2000 }); }
  if (c.muro && (c.forza ?? 0) > 0.9) add('siluro', 'SILURO!', `${g.nome} a tutta velocità`, { intensita: 1, festa: 1, durata: 2200 });
  if (me.punti >= 3 && c.precedenteDa3) {
    // conta davvero i +3 di fila: il terzo non è un "due su due" (segnalato dalla persona)
    const k = Math.max(2, (c.serieDa3 || 1) + 1);
    const N = ['', '', 'DUE', 'TRE', 'QUATTRO', 'CINQUE', 'SEI', 'SETTE', 'OTTO', 'NOVE', 'DIECI'][k] || String(k);
    if (k === 2) add('dueSuDue', 'DUE SU DUE!', `${g.nome}: un altro +3`, { punti: 3, intensita: 1, festa: 1, durata: 2400, serie: 2 });
    else add('treSuTre', `${N} SU ${N}!`, `${g.nome}: ${k} volte +3 di fila`, { punti: 3, intensita: 1, festa: 1, durata: 2600, serie: k });
  }
  if (me.d != null) {
    for (const [id, x] of c.dopo) {
      if (id === c.attivo || x.g === g.id || x.d == null) continue;
      if (Math.abs(x.d - me.d) < 0.001) { add('pariMillimetro', 'FOTOFINISH!', `meno di un millimetro di differenza`, { altro: c.giocatori?.[x.g] || null, intensita: 0.8, durata: 2200 }); break; }
    }
  }
  ev.sort((a, b) => PRIORITA.indexOf(a.tipo) - PRIORITA.indexOf(b.tipo));
  // al massimo un evento grande (camera sul tabellone) per tiro: gli altri restano piccoli
  let primo = true;
  for (const e of ev) { e.grande = GRANDI.has(e.tipo) && primo; if (e.grande) primo = false; }
  return ev.slice(0, 3);
}

/** Eventi di fine mano: { per: {id:punti}, tappiInFascia: {id:n tappi nella fascia da 3}, tappiAtesta, giocatori:[{id,nome,stato,set,punti}], obiettivo, vincitore } */
export function analizzaMano(m) {
  const ev = [];
  const gg = m.giocatori;
  for (const g of gg) {
    if ((m.tappiInFascia[g.id] ?? 0) >= m.tappiAtesta) ev.push({ tipo: 'jackpot', titolo: 'JACKPOT!', sottotitolo: `${g.nome}: tutti i tappi da 3!`, punti: m.per[g.id], giocatore: g, intensita: 1, durata: 2400 });
  }
  if (gg.length === 2) {
    const [a, b] = gg, pa = m.per[a.id] ?? 0, pb = m.per[b.id] ?? 0;
    const w = pa > 0 && pb === 0 ? a : pb > 0 && pa === 0 ? b : null;
    if (w && (m.per[w.id] ?? 0) >= 3) ev.push({ tipo: 'cappotto', titolo: 'CAPPOTTO!', sottotitolo: `${w.nome} lascia l'avversario a zero`, punti: m.per[w.id], giocatore: w, intensita: 0.9, durata: 2200 });
  }
  if (m.vincitore) {
    const v = gg.find((g) => g.id === m.vincitore.id) || m.vincitore;
    ev.unshift({ tipo: 'vittoria', titolo: 'VITTORIA!', sottotitolo: `${v.nome} a ${v.punti}`, punti: v.punti, giocatore: v, intensita: 1, durata: 4500 });
  } else {
    const mp = gg.filter((g) => g.punti >= m.obiettivo - 2);
    if (mp.length) ev.push({ tipo: 'matchPoint', titolo: 'MATCH POINT', sottotitolo: mp.map((g) => `${g.nome} ${g.punti}`).join(' · '), giocatore: mp[0], intensita: 0.7, durata: 1800 });
  }
  return ev;
}

// Eventi davvero spettacolari: la camera va sul tabellone e il gioco aspetta la fine dell'animazione.
// Gli altri vanno solo sul tabellone, senza fermare il gioco.
export const GRANDI = new Set(['perfetto', 'carambola', 'bocciata', 'jackpot', 'cappotto', 'vittoria',
  'ciabattata', 'boomerang', 'quasi', 'siluro', 'dueSuDue', 'treSuTre', 'pariMillimetro']);

/**
 * Coda che mostra gli eventi uno alla volta.
 * uscite: { tabellone(e), festeggia(e), suono(tipo, intensita), cue(nome, info, tipo), schermo(e) (solo se manca il tabellone),
 *           inizioGrande(e), fineGrandi(), pulisci() }
 */
const eGrande = (e) => e.grande ?? GRANDI.has(e.tipo);
export function creaRegia(uscite) {
  const coda = [];
  let occupato = false, timer = 0, inGrande = false;
  const attese = [];
  function libera() { while (attese.length) { try { attese.shift()(); } catch (err) { console.error(err); } } }
  function prossimo() {
    const e = coda.shift();
    if (!e) {
      occupato = false;
      if (inGrande) { inGrande = false; try { uscite.fineGrandi?.(); } catch (err) { console.error(err); } }
      libera(); return;
    }
    occupato = true;
    e.grande = e.grande ?? GRANDI.has(e.tipo);
    if (e.grande) { inGrande = true; try { uscite.inizioGrande?.(e); } catch (err) { console.error(err); } }
    // e.cue(nome, info): l'animazione chiama i suoi momenti chiave e il suono parte a tempo.
    // Se entro 150 ms non arriva nessun cue, suona la sequenza fissa dell'evento.
    e.cue = (nome, info) => { e.cueUsati = true; try { uscite.cue?.(nome, info || {}, e.tipo); } catch (err) { console.error(err); } };
    let suTabellone = false;
    try { suTabellone = uscite.tabellone?.(e) !== false; } catch (err) { console.error(err); }
    if (!suTabellone) { try { uscite.schermo?.(e); } catch (err) { console.error(err); } }
    if (e.grande) { try { uscite.festeggia?.(e); } catch (err) { console.error(err); } }
    setTimeout(() => { if (!e.cueUsati) { try { uscite.suono?.(e.tipo, e.intensita); } catch {} } }, 150);
    // il telecronista parla subito dopo il primo colpo di suono
    setTimeout(() => { try { uscite.voce?.(e); } catch (err) { console.error(err); } }, e.grande ? 450 : 250);
    // i grandi si guardano fino in fondo (più lo stacco di camera), i piccoli si accavallano un po'
    timer = setTimeout(prossimo, e.grande ? (e.durata ?? 2000) + 500 : Math.max(900, (e.durata ?? 1600) * 0.8));
  }
  return {
    accoda(lista) { for (const e of lista || []) coda.push(e); if (!occupato) prossimo(); },
    svuota() { coda.length = 0; clearTimeout(timer); occupato = false; inGrande = false; uscite.pulisci?.(); libera(); },
    get occupato() { return occupato; },
    /** true se in coda o in corso c'è un evento grande */
    get grande() { return inGrande || coda.some(eGrande); },
    /** chiama fn quando la coda dei grandi è finita (subito se non ce ne sono) */
    dopoGrandi(fn) { if (inGrande || coda.some(eGrande)) attese.push(fn); else fn(); },
  };
}

/** Scritta sullo schermo stile display a punti del flipper (arancione su nero). */
export function creaSchermo(contenitore = document.body) {
  const el = document.createElement('div');
  el.id = 'dmd'; el.hidden = true;
  el.innerHTML = '<div class="dmd-t"></div><div class="dmd-s"></div>';
  contenitore.append(el);
  const st = document.createElement('style');
  st.textContent = `
#dmd{position:fixed;left:50%;top:22%;transform:translate(-50%,0);z-index:30;pointer-events:none;min-width:min(86vw,360px);max-width:92vw;
  padding:10px 16px 12px;border-radius:10px;background:#120800;border:3px solid #3a2410;box-shadow:0 0 0 2px #000,0 8px 30px #0009,inset 0 0 18px #000;
  text-align:center;color:#ff9a1f;font-family:'Lilita One',system-ui,sans-serif;text-shadow:0 0 6px #ff7a00,0 0 14px #ff5a00;
  background-image:radial-gradient(#ff8a1a22 1px,transparent 1.3px);background-size:4px 4px}
#dmd .dmd-t{font-size:clamp(30px,10vw,46px);letter-spacing:2px;line-height:1.05}
#dmd .dmd-s{font-family:'Nunito',system-ui,sans-serif;font-weight:800;font-size:15px;color:#ffc27a;margin-top:4px;text-shadow:0 0 4px #ff7a00}
#dmd.in{animation:dmdIn .5s cubic-bezier(.2,1.6,.4,1) both}
#dmd.in .dmd-t{animation:dmdBlink .18s steps(2) 4}
#dmd.forte{border-color:#ffb000;box-shadow:0 0 0 2px #000,0 0 40px #ff8a00aa,inset 0 0 18px #000}
#dmd.meh{color:#c8a070;text-shadow:none}
@keyframes dmdIn{from{transform:translate(-50%,-30px) scale(.4);opacity:0}to{transform:translate(-50%,0) scale(1);opacity:1}}
@keyframes dmdBlink{50%{opacity:.25}}
@media (prefers-reduced-motion: reduce){#dmd.in,#dmd.in .dmd-t{animation:none}}`;
  document.head.append(st);
  let timer = 0;
  return {
    mostra(e) {
      el.querySelector('.dmd-t').textContent = e.titolo || '';
      el.querySelector('.dmd-s').textContent = e.sottotitolo || '';
      el.className = (e.intensita ?? 0.7) >= 0.85 ? 'forte' : (e.intensita ?? 0.7) < 0.35 ? 'meh' : '';
      el.hidden = false; void el.offsetWidth; el.classList.add('in');
      clearTimeout(timer); timer = setTimeout(() => { el.hidden = true; }, Math.max(800, (e.durata ?? 1600) * 0.75));
    },
    nascondi() { clearTimeout(timer); el.hidden = true; },
  };
}
