// rete-ui.js — schermata "Gioca con un amico": online con codice stanza, oppure vicini con due QR.
// Uso (dal gioco): apriGiocaInDue({ set, bandieraURL, profilo, sceltaTavola, avvia, chiudi }) — vedi docs/rete.md.
import qrcode from './vendor/qrcode.mjs';
import * as R from './rete.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CHIAVE = 'tappi-rete-profilo';
let aperta = null;

const CSS = `
/* stile unico "latta smaltata" del gioco (variabili in index.html), con valori di riserva */
#rete{background:var(--grana,none),var(--venature,none),
  repeating-linear-gradient(90deg,#0000 0 calc(25% - 3px),#3a220f99 calc(25% - 3px) 25%),
  linear-gradient(90deg,#b98450,#c99561 18%,#ad7744 33%,#c48d58 52%,#b17b47 70%,#c99662 86%,#b07a46);
  background-size:300px 300px,400px 800px,100% 100%,100% 100%;box-shadow:inset 0 0 120px #2a160acc}
#rete .scheda h2{color:var(--latta-rosso,#c8221d)}
#rete .targa{margin:10px auto;width:max-content;max-width:100%;padding:6px 22px;border-radius:12px;background:var(--grana,none),linear-gradient(#174f7a,#0b3554);
  box-shadow:inset 0 0 0 3px var(--latta-crema,#f6edd6),inset 0 0 0 5px var(--latta-oro,#e9b44c),0 4px 0 #06263d,0 8px 16px #0005}
#rete .codiceStanza{font-family:"Lilita One",Nunito,sans-serif;font-size:clamp(40px,13vw,60px);letter-spacing:.14em;text-align:center;margin:0;color:var(--latta-oro,#e9b44c);text-shadow:0 2px 0 #06263d}
#rete .qr{display:block;margin:10px auto;width:min(78vw,340px);height:auto;image-rendering:pixelated;background:#fff;padding:10px;border-radius:12px;box-shadow:inset 0 0 0 3px var(--latta-nero,#1d1a17),0 0 0 4px var(--latta-rosso,#c8221d),0 6px 14px #0004}
#rete video{display:block;width:100%;max-height:52vh;object-fit:cover;border-radius:14px;background:#000;box-shadow:0 0 0 4px var(--latta-nero,#1d1a17)}
#rete .mirino{position:relative}
#rete .mirino::after{content:"";position:absolute;inset:18% 22%;border:4px solid var(--latta-oro,#e9b44c);border-radius:18px;pointer-events:none}
#rete textarea{width:100%;min-height:90px;border-radius:12px;padding:8px;font:13px/1.3 monospace;user-select:text;-webkit-user-select:text}
#rete .stato{font-weight:800;text-align:center;margin:10px 0;color:var(--latta-blu,#0d4f7a)}
#rete .stato.errore{color:var(--latta-rosso,#c8221d)}
#rete .avv{display:flex;align-items:center;gap:10px;justify-content:center;font:400 24px "Lilita One",Nunito,sans-serif;color:var(--latta-nero,#1d1a17);margin:10px 0}
#rete .avv img{width:48px;height:48px;filter:drop-shadow(0 3px 2px #0005)}
#rete .contro{display:block;width:max-content;margin:4px auto;padding:2px 14px;border-radius:6px;background:var(--latta-nero,#1d1a17);color:var(--latta-oro,#e9b44c);font:400 15px "Lilita One",sans-serif;letter-spacing:1.5px;text-transform:uppercase}
#rete .scelta{display:grid;gap:12px;margin-top:12px}
#rete .scelta button{text-align:left;border-radius:16px;padding:14px 18px;line-height:1.25;font-family:"Lilita One",Nunito,sans-serif;font-weight:400;font-size:21px;letter-spacing:.4px}
#rete .scelta small{display:block;font:700 14px Nunito,sans-serif;letter-spacing:0;opacity:.9}
#rete .attesa::after{content:"";display:inline-block;width:1em;text-align:left;animation:puntini 1.2s steps(4) infinite}
@keyframes puntini{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}
#rete .profilo{display:grid;grid-template-columns:48px minmax(0,1fr);gap:8px;align-items:center;margin:8px 0}
#rete .profilo img{width:48px;height:48px;filter:drop-shadow(0 3px 2px #0005)}
#rete .profilo input,#rete .profilo select{grid-column:2}
`;

// ---------------------------------------------------------------- apertura
export function apriGiocaInDue(opz = {}) {
  aperta?.chiudi(true);
  const radice = document.getElementById('gioco') || document.body;
  if (!document.getElementById('rete-css')) { const st = document.createElement('style'); st.id = 'rete-css'; st.textContent = CSS; document.head.append(st); }
  const strato = document.createElement('div');
  strato.id = 'rete'; strato.className = 'strato';
  strato.innerHTML = '<div class="scheda"></div>';
  radice.append(strato);
  const scheda = strato.firstElementChild;
  const stato = { pulizie: [], partita: null, stanza: null, chiusa: false };
  const pulisci = () => { for (const f of stato.pulizie.splice(0)) { try { f(); } catch {} } };
  const disp = R.disponibilita();
  const profilo = { ...caricaProfilo(), ...(opz.profilo || {}) };
  const set = (opz.set || [])[0] || { id: 'stati', elementi: [] };
  if (!profilo.set) profilo.set = set.id;
  if (!profilo.elemento && set.elementi.length) profilo.elemento = set.elementi.find((e) => e.id === 'IT')?.id ?? set.elementi[0].id;

  const api = {
    chiudi(silenziosa) {
      if (stato.chiusa) return; stato.chiusa = true;
      pulisci(); strato.remove(); aperta = null;
      if (!silenziosa) opz.chiudi?.();
    },
    nascondi() { strato.hidden = true; },
    mostra() { strato.hidden = false; },
  };
  aperta = api;

  function mostra(html, collega) { pulisci(); scheda.innerHTML = html; scheda.scrollTop = 0; collega?.(); }
  const $ = (sel) => scheda.querySelector(sel);
  const indietro = (dove = home) => { const b = $('[data-indietro]'); if (b) b.onclick = () => { annullaTutto(); dove(); }; };
  function annullaTutto() { try { stato.stanza?.chiudi(); } catch {} stato.stanza = null; if (stato.partita) { stato.partita.esci(); stato.partita = null; } }
  const errore = (e) => { const s = $('.stato'); if (s) { s.className = 'stato errore'; s.textContent = e?.message || String(e); } };
  const bandiera = (p) => { const u = opz.bandieraURL?.(p.set, p.elemento); return u ? `<img src="${u}" alt="">` : ''; };
  const nomeDi = (p) => (p.nome || '').trim() || (opz.set || []).find((s) => s.id === p.set)?.elementi.find((e) => e.id === p.elemento)?.nome || 'Amico';

  // ------------------------------------------------ 1. scelta
  function home() {
    mostra(`
      <h2 style="font-size:28px">Gioca con un amico</h2>
      <div class="profilo">
        <span id="rBand">${bandiera(profilo)}</span>
        <select id="rElem" aria-label="Il tuo stato">${set.elementi.map((e) => `<option value="${esc(e.id)}"${e.id === profilo.elemento ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>
        <input id="rNome" placeholder="Il tuo nome (se vuoto, lo stato)" maxlength="24" value="${esc(profilo.nome || '')}" aria-label="Il tuo nome">
      </div>
      <div class="scelta">
        <button id="rOnline"${disp.online ? '' : ' disabled'}>Online<small>Ognuno a casa sua: crei una stanza e mandi il codice all'amico.</small></button>
        <button id="rVicini" class="sec"${disp.vicini ? '' : ' disabled'}>Vicini, senza internet<small>Due telefoni sullo stesso Wi-Fi o hotspot: vi collegate inquadrando due QR.</small></button>
      </div>
      <p class="piccolo">Il Bluetooth fra due telefoni non è disponibile per le app web: "Vicini" fa la stessa cosa sul Wi-Fi o sull'hotspot di uno dei due.</p>
      <div class="riga-btn"><button class="sec" data-indietro>Indietro</button></div>`, () => {
      $('#rElem').onchange = (e) => { profilo.elemento = e.target.value; $('#rBand').innerHTML = bandiera(profilo); salvaProfilo(profilo); };
      $('#rNome').oninput = (e) => { profilo.nome = e.target.value; salvaProfilo(profilo); };
      $('#rOnline').onclick = online;
      $('#rVicini').onclick = vicini;
      $('[data-indietro]').onclick = () => api.chiudi();
    });
  }

  // ------------------------------------------------ 2a. online
  function online() {
    mostra(`
      <h2 style="font-size:28px">Online</h2>
      <div class="scelta">
        <button id="rCrea">Crea una stanza<small>Ricevi un codice da mandare all'amico.</small></button>
      </div>
      <p style="margin:16px 0 6px;font-weight:800">Hai un codice? Entra nella stanza</p>
      <div style="display:flex;gap:8px"><input id="rCodice" maxlength="7" autocomplete="off" autocapitalize="characters" placeholder="CODICE" style="flex:1;text-transform:uppercase;letter-spacing:.2em;font-weight:800"><button id="rEntra">Entra</button></div>
      <p class="stato"></p>
      <div class="riga-btn"><button class="sec" data-indietro>Indietro</button></div>`, () => {
      indietro();
      $('#rCrea').onclick = creaStanza;
      $('#rEntra').onclick = () => entra($('#rCodice').value);
      $('#rCodice').onkeydown = (e) => { if (e.key === 'Enter') entra(e.target.value); };
      if (opz.codice) { $('#rCodice').value = opz.codice; opz.codice = null; entra($('#rCodice').value); }
    });
  }
  async function creaStanza() {
    mostra(`<h2 style="font-size:28px">La tua stanza</h2><p class="stato attesa">Creo la stanza</p><div class="riga-btn"><button class="sec" data-indietro>Annulla</button></div>`, () => indietro(online));
    let partita = null;
    try {
      stato.stanza = await R.creaStanzaOnline({
        suFilo: (filo) => {
          if (partita) { partita.collegamento.usaFilo(filo); return; } // l'amico si è ricollegato
          partita = R.partitaSuFilo({ ruolo: 'ospite', profilo: { ...profilo }, filo });
          collegati(partita, 'online');
        },
        suErrore: (e) => { if (!partita) errore(e); },
      });
    } catch (e) { errore(e); return; }
    if (stato.chiusa) { stato.stanza.chiudi(); return; }
    const c = stato.stanza.codice;
    const link = linkStanza(c);
    mostra(`
      <h2 style="font-size:28px">La tua stanza</h2>
      <p style="margin:6px 0 0;text-align:center">Manda questo codice all'amico:</p>
      <div class="targa"><div class="codiceStanza">${c}</div></div>
      <div class="riga-btn"><button id="rCondividi">Manda il codice</button></div>
      <p class="stato attesa">Aspetto l'amico</p>
      <p class="piccolo">Tieni aperta questa schermata finché l'amico non entra.</p>
      <div class="riga-btn"><button class="sec" data-indietro>Chiudi la stanza</button></div>`, () => {
      indietro(online);
      $('#rCondividi').onclick = () => condividi(`Sfida a Tappi! Entra nella mia stanza con il codice ${c}${link ? `: ${link}` : ''}`, $('#rCondividi'));
    });
  }
  async function entra(codice) {
    const c = R.normalizzaCodice(codice);
    if (c.length !== 5) { errore(new Error('Il codice ha 5 caratteri')); return; }
    mostra(`<h2 style="font-size:28px">Stanza ${esc(c)}</h2><p class="stato attesa">Mi collego</p><div class="riga-btn"><button class="sec" data-indietro>Annulla</button></div>`, () => indietro(online));
    let s;
    try { s = await R.entraStanzaOnline(c); } catch (e) { if (!stato.chiusa) errore(e); return; }
    if (stato.chiusa) { s.chiudi(); return; }
    stato.stanza = s;
    const partita = R.partitaSuFilo({ ruolo: 'invitato', profilo: { ...profilo }, filo: s.filo });
    // se cade, provo a ricollegarmi da solo per un minuto
    let ricollego = false;
    partita.collegamento.on('filoChiuso', async () => {
      if (ricollego || stato.chiusa) return; ricollego = true;
      const fine = Date.now() + 60000;
      while (Date.now() < fine && !stato.chiusa && partita.collegamento.stato !== 'chiuso') {
        try { partita.collegamento.usaFilo(await s.ricollega()); break; } catch { await new Promise((r) => setTimeout(r, 3000)); }
      }
      ricollego = false;
    });
    collegati(partita, 'online');
  }

  // ------------------------------------------------ 2b. vicini (QR)
  function vicini() {
    mostra(`
      <h2 style="font-size:28px">Vicini</h2>
      <p>Mettetevi sullo <b>stesso Wi-Fi</b>, oppure uno dei due accende l'<b>hotspot</b> e l'altro si collega. Internet non serve.</p>
      <div class="scelta">
        <button id="rInvita">Crea la partita<small>Mostri un QR all'amico, poi inquadri il suo.</small></button>
        <button id="rUnisciti" class="sec">Unisciti<small>Inquadri il QR dell'amico, poi gli fai inquadrare il tuo.</small></button>
      </div>
      <p class="stato"></p>
      <div class="riga-btn"><button class="sec" data-indietro>Indietro</button></div>`, () => {
      indietro();
      $('#rInvita').onclick = invitaVicino;
      $('#rUnisciti').onclick = uniscitiVicino;
    });
  }
  async function invitaVicino() {
    mostra(`<h2 style="font-size:28px">Crea la partita</h2><p class="stato attesa">Preparo il QR</p><div class="riga-btn"><button class="sec" data-indietro>Annulla</button></div>`, () => indietro(vicini));
    let inv;
    try { inv = await R.invitoVicini(); } catch (e) { errore(e); return; }
    stato.pulizie.push(() => {});
    const annullaInv = () => { if (!stato.partita) inv.annulla(); };
    mostra(`
      <h2 style="font-size:28px">1. Fai inquadrare questo QR</h2>
      <p style="margin:4px 0">L'amico tocca <b>Vicini → Unisciti</b> e inquadra:</p>
      <img class="qr" alt="QR dell'invito" src="${qrImmagine(inv.testo)}">
      <div class="riga-btn"><button id="rAvanti">2. Ora inquadra il suo QR</button></div>
      <details class="piccolo"><summary>Senza fotocamera: copia il codice</summary><textarea readonly>${esc(inv.testo)}</textarea><button class="sec" id="rCopia">Copia</button></details>
      <div class="riga-btn"><button class="sec" data-indietro>Annulla</button></div>`, () => {
      indietro(() => { annullaInv(); vicini(); });
      $('#rCopia').onclick = () => copia(inv.testo, $('#rCopia'));
      $('#rAvanti').onclick = () => leggi({
        titolo: '2. Inquadra il QR dell\'amico',
        alTesto: async (t) => {
          const filo = await inv.accetta(t);
          collegati(R.partitaSuFilo({ ruolo: 'ospite', profilo: { ...profilo }, filo }), 'vicini');
        },
        indietro: invitaVicino,
      });
    });
  }
  function uniscitiVicino() {
    leggi({
      titolo: '1. Inquadra il QR dell\'amico',
      alTesto: async (t) => {
        const r = await R.rispostaVicini(t);
        mostra(`
          <h2 style="font-size:28px">2. Fai inquadrare questo QR</h2>
          <p style="margin:4px 0">Ora l'amico tocca <b>"Ora inquadra il suo QR"</b> e inquadra:</p>
          <img class="qr" alt="QR della risposta" src="${qrImmagine(r.testo)}">
          <p class="stato attesa">Aspetto il collegamento</p>
          <details class="piccolo"><summary>Senza fotocamera: copia il codice</summary><textarea readonly>${esc(r.testo)}</textarea><button class="sec" id="rCopia">Copia</button></details>
          <div class="riga-btn"><button class="sec" data-indietro>Annulla</button></div>`, () => {
          indietro(() => { r.annulla(); vicini(); });
          $('#rCopia').onclick = () => copia(r.testo, $('#rCopia'));
        });
        try {
          const filo = await r.collegato;
          if (stato.chiusa) return;
          collegati(R.partitaSuFilo({ ruolo: 'invitato', profilo: { ...profilo }, filo }), 'vicini');
        } catch (e) { errore(e); }
      },
      indietro: vicini,
    });
  }
  // fotocamera + BarcodeDetector; senza, casella dove incollare il codice
  function leggi({ titolo, alTesto, indietro: dove }) {
    mostra(`
      <h2 style="font-size:26px">${esc(titolo)}</h2>
      ${disp.leggiQR ? '<div class="mirino"><video playsinline muted></video></div>' : '<p>Questo telefono non legge i QR da qui: incolla il codice ricevuto.</p>'}
      <p class="stato"></p>
      <details class="piccolo"${disp.leggiQR ? '' : ' open'}><summary>Incolla il codice a mano</summary><textarea id="rIncolla" placeholder="TAPPI1..."></textarea><button id="rUsa">Usa il codice</button></details>
      <div class="riga-btn"><button class="sec" data-indietro>Indietro</button></div>`, () => {
      indietro(dove);
      let fatto = false;
      const usa = async (t) => {
        if (fatto) return; fatto = true;
        const s = $('.stato'); if (s) { s.className = 'stato attesa'; s.textContent = 'Collego i telefoni'; }
        try { await alTesto(t); } catch (e) { fatto = false; errore(e); }
      };
      $('#rUsa').onclick = () => usa($('#rIncolla').value);
      if (disp.leggiQR) avviaFotocamera($('video'), (t) => { if (t.includes('TAPPI1.')) usa(t); }).then((stop) => stato.pulizie.push(stop))
        .catch(() => { errore(new Error('Non posso usare la fotocamera: consenti l\'accesso o incolla il codice.')); scheda.querySelector('details').open = true; });
    });
  }

  // ------------------------------------------------ 3. collegati: sala d'attesa e partite
  function collegati(partita, modo) {
    stato.partita = partita;
    try { stato.stanza?.chiudi && modo === 'vicini' && stato.stanza.chiudi(); } catch {}
    const sala = () => {
      const a = partita.avversario;
      mostra(`
        <h2 style="font-size:28px">Collegati!</h2>
        <div class="avv">${a ? `${bandiera(a)} ${esc(nomeDi(a))}` : '<span class="attesa">Arriva l\'amico</span>'}</div>
        <span class="contro">contro</span>
        <div class="avv">${bandiera(profilo)} ${esc(nomeDi(profilo))}</div>
        <p class="stato${partita.ruolo === 'ospite' ? '' : ' attesa'}">${partita.ruolo === 'ospite' ? '' : `Aspetto che ${esc(a ? nomeDi(a) : "l'amico")} inizi`}</p>
        <div class="riga-btn">${partita.ruolo === 'ospite' ? `<button id="rInizia"${a ? '' : ' disabled'}>Inizia la partita</button>` : ''}<button class="sec" id="rEsci">Esci</button></div>`, () => {
        $('#rEsci').onclick = () => { annullaTutto(); home(); };
        const b = $('#rInizia'); if (b) b.onclick = () => avviaComeOspite();
      });
    };
    function avviaComeOspite() {
      const tavola = opz.sceltaTavola?.() || {};
      try { partita.nuovaPartita({ tavola, mio: { ...profilo } }); } catch (e) { errore(e); }
    }
    partita.on('avversario', () => { if (!strato.hidden) sala(); });
    partita.on('errore', (e) => errore(new Error(e.testo)));
    partita.on('inizio', (config) => {
      api.nascondi();
      // avvia(config, partita, { rivincita }) — il gioco parte; rivincita() solo per chi ha creato la stanza
      opz.avvia?.(config, partita, { rivincita: partita.ruolo === 'ospite' ? avviaComeOspite : null, menu: () => { api.mostra(); sala(); } });
    });
    partita.on('uscito', () => { api.mostra(); sala(); errore(new Error("L'amico ha lasciato la partita")); });
    sala();
  }

  if (opz.codice) online(); else home();
  return api;
}

// ---------------------------------------------------------------- utilità
function qrImmagine(testo) {
  const q = qrcode(0, 'L');
  q.addData(testo, 'Byte'); q.make();
  const n = q.getModuleCount(), m = 2, k = Math.max(4, Math.floor(1000 / (n + m * 2)));
  const c = document.createElement('canvas'); c.width = c.height = (n + m * 2) * k;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect((col + m) * k, (r + m) * k, k, k);
  return c.toDataURL();
}
async function avviaFotocamera(video, trovato) {
  const flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
  video.srcObject = flusso; await video.play().catch(() => {});
  const det = new BarcodeDetector({ formats: ['qr_code'] });
  let via = true;
  (async function giro() {
    while (via) {
      try { if (video.readyState >= 2) { const r = await det.detect(video); for (const x of r) if (x.rawValue) trovato(x.rawValue); } } catch {}
      await new Promise((r) => setTimeout(r, 180));
    }
  })();
  return () => { via = false; for (const t of flusso.getTracks()) t.stop(); };
}
async function condividi(testo, bottone) {
  try { if (navigator.share) { await navigator.share({ title: 'Tappi', text: testo }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  copia(testo, bottone);
}
async function copia(testo, bottone) {
  try { await navigator.clipboard.writeText(testo); if (bottone) { const t = bottone.textContent; bottone.textContent = 'Copiato'; setTimeout(() => { bottone.textContent = t; }, 1500); } } catch {}
}
function linkStanza(c) {
  try { if (!/^https?:/.test(location.protocol)) return ''; const u = new URL(location.href); u.search = `?stanza=${c}`; u.hash = ''; return u.href; } catch { return ''; }
}
// codice nel link (?stanza=ABCDE): il gioco lo legge e apre direttamente "Entra"
export function codiceDalLink() {
  try { const c = new URLSearchParams(location.search).get('stanza'); return c ? R.normalizzaCodice(c) : null; } catch { return null; }
}
function caricaProfilo() { try { return JSON.parse(localStorage.getItem(CHIAVE)) || {}; } catch { return {}; } }
function salvaProfilo(p) { try { localStorage.setItem(CHIAVE, JSON.stringify({ nome: p.nome || '', set: p.set, elemento: p.elemento })); } catch {} }
