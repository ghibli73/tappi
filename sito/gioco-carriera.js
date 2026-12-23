// gioco-carriera.js — carriera e sblocchi (thread gameplay).
// Si guadagnano stelle: torneo vinto 3, secondo posto 2, terzo 1, sfida del giorno risolta 1.
// Campi, tavole e tipi di tappo si sbloccano uno alla volta, ogni 3 stelle (cioè un torneo vinto).
// All'inizio sono liberi il primo campo, due legni e il primo tipo di tappo.
// Salvataggio in localStorage 'tappi-carriera'.

const CHIAVE = 'tappi-carriera';
export const STELLE = { torneo1: 3, torneo2: 2, torneo3: 1, sfida: 1 };
// traguardi nei tornei (li manda campionati-ui.js con opz.traguardo): una volta sola per torneo e per fase
export const STELLE_TRAGUARDO = { qualificato: 2, primoGirone: 1, gironeSuperato: 1, ripescato: 1, tabellone: 1, ottavi: 1, quarti: 1, semifinale: 1, finale: 1, trentaduesimi: 0, sedicesimi: 0 };
export const NOMI_TRAGUARDO = { qualificato: 'Qualificato', primoGirone: 'Primo nel girone', gironeSuperato: 'Girone superato', ripescato: 'Ripescato',
  tabellone: 'Eliminazione diretta', ottavi: 'Agli ottavi', quarti: 'Ai quarti', semifinale: 'In semifinale', finale: 'In finale' };
const PASSO = 3;
const LIBERI_LEGNI = ['faggio', 'acero'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function leggi() {
  try { const d = JSON.parse(localStorage.getItem(CHIAVE)); if (d && typeof d.stelle === 'number') return d; } catch {}
  return { stelle: 0, storia: [], tornei: { vinti: 0, secondi: 0, terzi: 0 }, sfide: 0 };
}

/**
 * @param {{arene:{id,nome,icona?}[], legni:{id,nome}[], varianti:{id,nome}[]}} cataloghi
 */
export function creaCarriera({ arene = [], legni = [], varianti = [] } = {}) {
  let d = leggi();
  const salva = () => { try { localStorage.setItem(CHIAVE, JSON.stringify(d)); } catch {} };

  // primi liberi, poi la fila degli sblocchi alternando campi, tavole e tappi
  const liberi = new Set([
    ...(arene[0] ? [`arena:${arene[0].id}`] : []),
    ...legni.filter((l) => LIBERI_LEGNI.includes(l.id)).map((l) => `legno:${l.id}`),
    ...(varianti[0] ? [`tappo:${varianti[0].id}`] : []),
  ]);
  if (legni.length && ![...liberi].some((k) => k.startsWith('legno:'))) liberi.add(`legno:${legni[0].id}`);
  const code = [
    arene.filter((a) => !liberi.has(`arena:${a.id}`)).map((a) => ({ tipo: 'arena', id: a.id, nome: a.nome, icona: a.icona || '🏟️', gruppo: 'Campo' })),
    legni.filter((l) => !liberi.has(`legno:${l.id}`)).map((l) => ({ tipo: 'legno', id: l.id, nome: l.nome, icona: '🪵', gruppo: 'Tavola' })),
    varianti.filter((v) => !liberi.has(`tappo:${v.id}`)).map((v) => ({ tipo: 'tappo', id: v.id, nome: v.nome, icona: '🍾', gruppo: 'Tappo' })),
  ];
  const fila = [];
  for (let i = 0; code.some((c) => c[i]); i++) for (const c of code) if (c[i]) fila.push(c[i]);
  fila.forEach((x, i) => { x.costo = (i + 1) * PASSO; });

  const sbloccato = (tipo, id) => liberi.has(`${tipo}:${id}`) || (fila.find((x) => x.tipo === tipo && x.id === id)?.costo ?? 0) <= d.stelle;
  const costo = (tipo, id) => (sbloccato(tipo, id) ? 0 : fila.find((x) => x.tipo === tipo && x.id === id)?.costo ?? 0);

  /** Aggiunge stelle; ritorna gli oggetti appena sbloccati (null se chiave era già stata premiata). */
  function premia(motivo, quante = STELLE[motivo] ?? 1, dettaglio = '', chiave = null) {
    if (!quante) return [];
    d = leggi(); // un altro pezzo del gioco può averla cambiata
    if (chiave) {
      d.premiati = d.premiati || [];
      if (d.premiati.includes(chiave)) return null;
      d.premiati = [...d.premiati, chiave].slice(-400);
      if (motivo.startsWith('traguardo')) d.traguardi = (d.traguardi || 0) + 1;
    }
    const prima = d.stelle;
    d.stelle += quante;
    d.storia = [...(d.storia || []), { data: new Date().toISOString(), motivo, stelle: quante, dettaglio }].slice(-60);
    if (motivo.startsWith('torneo')) { d.tornei = d.tornei || { vinti: 0, secondi: 0, terzi: 0 }; d.tornei[{ torneo1: 'vinti', torneo2: 'secondi', torneo3: 'terzi' }[motivo]]++; }
    if (motivo === 'sfida') d.sfide = (d.sfide || 0) + 1;
    salva();
    return fila.filter((x) => x.costo > prima && x.costo <= d.stelle);
  }

  function apriPannello() {
    d = leggi();
    const el = document.createElement('div');
    el.className = 'strato'; el.style.zIndex = 30;
    const prossimo = fila.find((x) => x.costo > d.stelle);
    const voci = fila.map((x) => {
      const ok = x.costo <= d.stelle;
      return `<li style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:${ok ? '#fff' : '#f1ead6'};margin-bottom:6px;opacity:${ok ? 1 : 0.8}">
        <span style="font-size:24px">${ok ? x.icona : '🔒'}</span><span style="flex:1"><b>${esc(x.nome)}</b><br><small>${esc(x.gruppo)}</small></span>
        <span style="font-weight:800">${ok ? '✓' : `${x.costo} ⭐`}</span></li>`;
    }).join('');
    const t = d.tornei || {};
    el.innerHTML = `<div class="scheda">
      <h2 style="font-size:28px">Carriera</h2>
      <p style="font-size:22px;margin:4px 0"><b>${d.stelle} ⭐</b></p>
      <p class="piccolo">Tornei vinti ${t.vinti || 0} · secondi ${t.secondi || 0} · terzi ${t.terzi || 0} · traguardi ${d.traguardi || 0} · sfide del giorno ${d.sfide || 0}</p>
      <p>Torneo vinto <b>3 ⭐</b>, secondo posto <b>2 ⭐</b>, terzo <b>1 ⭐</b>, sfida del giorno <b>1 ⭐</b>.
      Nei tornei valgono anche i traguardi: qualificazione <b>2 ⭐</b>; primo nel girone, girone superato, ripescaggio, accesso all'eliminazione diretta, ottavi, quarti, semifinale e finale <b>1 ⭐</b> ciascuno.
      ${prossimo ? `Prossimo sblocco: <b>${esc(prossimo.nome)}</b> a ${prossimo.costo} ⭐.` : 'Hai sbloccato tutto!'}</p>
      ${fila.length ? `<ul style="list-style:none;padding:0;margin:10px 0">${voci}</ul>` : ''}
      <div class="riga-btn"><button id="crChiudi">Chiudi</button></div></div>`;
    document.getElementById('gioco').append(el);
    const chiudi = () => el.remove();
    el.querySelector('#crChiudi').onclick = chiudi;
    el.addEventListener('click', (e) => { if (e.target === el) chiudi(); });
  }

  return { sbloccato, costo, premia, apriPannello, fila, stelle: () => leggi().stelle };
}
