// gioco-salvataggi.js — esporta e importa i salvataggi (thread gameplay).
// Tutto ciò che il gioco tiene sul telefono sta in localStorage con chiavi che iniziano per "tappi":
// menu, tavola, campo, suono, classifiche, tornei, carriera, sfida del giorno... Qui si raccolgono in un
// "codice" (testo compresso) o in un file, per portarli su un altro telefono o tenerne una copia.
// Nell'app Android, se c'è il ponte window.TappiApp.salvaFile(nome, mime, base64), il file passa da lì.

const PREFISSO = 'TAPPI-SAV1:';
const tutteLeChiavi = () => { const k = []; try { for (let i = 0; i < localStorage.length; i++) { const c = localStorage.key(i); if (c && /^tappi[.\-]/.test(c)) k.push(c); } } catch {} return k.sort(); };

export function raccogli() {
  const dati = {};
  for (const k of tutteLeChiavi()) { try { dati[k] = localStorage.getItem(k); } catch {} }
  return { app: 'tappi', versione: 1, data: new Date().toISOString(), dati };
}

const aBase64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const daBase64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
async function comprimi(testo) {
  if (typeof CompressionStream !== 'function') return null;
  const s = new Blob([testo]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function decomprimi(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).text();
}

/** Codice di testo da copiare: "TAPPI-SAV1:" + gzip in base64 (o il JSON puro dove non si può comprimere). */
export async function codice() {
  const json = JSON.stringify(raccogli());
  try { const z = await comprimi(json); if (z) return PREFISSO + aBase64(z); } catch {}
  return json;
}

/** Legge un codice o il contenuto di un file; ritorna quante voci contiene (senza scrivere niente). */
export async function leggi(testo) {
  let t = String(testo || '').trim();
  const i = t.indexOf(PREFISSO);
  if (i >= 0) t = await decomprimi(daBase64(t.slice(i + PREFISSO.length).replace(/\s+/g, '')));
  const o = JSON.parse(t);
  if (!o || o.app !== 'tappi' || typeof o.dati !== 'object') throw new Error('Non è un salvataggio di Tappi');
  return o;
}

/** Sostituisce i salvataggi di questo telefono con quelli letti. */
export function scrivi(o) {
  for (const k of tutteLeChiavi()) { try { localStorage.removeItem(k); } catch {} }
  let n = 0;
  for (const [k, v] of Object.entries(o.dati)) if (/^tappi[.\-]/.test(k) && typeof v === 'string') { try { localStorage.setItem(k, v); n++; } catch {} }
  return n;
}

/** Salva un Blob come file: ponte dell'app Android, condivisione del telefono o download. */
export async function salvaFile(blob, nome) {
  const ponte = globalThis.TappiApp;
  if (ponte?.salvaFile) {
    const b64 = aBase64(new Uint8Array(await blob.arrayBuffer()));
    const r = ponte.salvaFile(nome, blob.type || 'application/octet-stream', b64);
    return r === false ? 'no' : 'app';
  }
  const file = new File([blob], nome, { type: blob.type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: nome }); return 'condiviso'; } } catch (e) { if (e?.name === 'AbortError') return 'annullato'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'scaricato';
}


/** Pannello "Salvataggi" (stile delle altre schede del menu). */
export function apriPannello({ avviso = () => {} } = {}) {
  const el = document.createElement('div');
  el.className = 'strato'; el.style.zIndex = 30;
  const n = tutteLeChiavi().length;
  el.innerHTML = `<div class="scheda">
    <h2 style="font-size:28px">Salvataggi</h2>
    <p>Il gioco salva da solo su questo telefono: giocatori, tavola e campo, classifiche, tornei, carriera e sfide del giorno (${n} voci).
    Per portarli su un altro telefono, o tenerne una copia, salvali qui e caricali dall'altra parte.</p>
    <div class="riga-btn"><button id="svFile">💾 Salva su file</button><button class="sec" id="svCopia">📋 Copia il codice</button></div>
    <h3 style="margin:16px 0 6px">Carica</h3>
    <p class="piccolo">Attenzione: quello che carichi sostituisce i salvataggi di questo telefono.</p>
    <textarea id="svTesto" rows="3" placeholder="Incolla qui il codice (inizia con TAPPI-SAV1)" style="width:100%;box-sizing:border-box;border-radius:12px;border:2px solid #d8c48f;padding:10px;font:14px monospace"></textarea>
    <div class="riga-btn"><button class="sec" id="svIncolla">Carica il codice</button><button class="sec" id="svApri">📂 Carica da file</button></div>
    <input type="file" id="svInput" accept=".tappi,.json,.txt,text/plain,application/json" hidden>
    <p class="piccolo" id="svStato" role="status"></p>
    <div class="riga-btn"><button id="svChiudi">Chiudi</button></div></div>`;
  document.getElementById('gioco').append(el);
  const $ = (id) => el.querySelector('#' + id);
  const stato = (t) => { $('svStato').textContent = t; };
  const chiudi = () => el.remove();
  $('svChiudi').onclick = chiudi;
  el.addEventListener('click', (e) => { if (e.target === el) chiudi(); });
  const data = new Date().toISOString().slice(0, 10);
  $('svFile').onclick = async () => {
    try {
      const r = await salvaFile(new Blob([await codice()], { type: 'text/plain' }), `tappi-salvataggi-${data}.tappi`);
      stato(r === 'annullato' ? '' : r === 'no' ? 'Non sono riuscito a salvare il file: usa "Copia il codice".' : 'File dei salvataggi pronto.');
    } catch (e) { console.error(e); stato('Non sono riuscito a salvare il file: usa "Copia il codice".'); }
  };
  $('svCopia').onclick = async () => {
    const c = await codice();
    try { await navigator.clipboard.writeText(c); stato('Codice copiato: incollalo dove vuoi tenerlo (una nota, un messaggio a te stesso...).'); }
    catch { $('svTesto').value = c; $('svTesto').select(); stato('Ecco il codice: selezionalo tutto e copialo.'); }
  };
  const carica = async (testo) => {
    let o;
    try { o = await leggi(testo); } catch (e) { stato('Questo codice non è un salvataggio di Tappi, o è incompleto.'); return; }
    const quando = o.data ? new Date(o.data).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    if (!confirm(`Caricare i salvataggi${quando ? ` del ${quando}` : ''} (${Object.keys(o.dati).length} voci)? Quelli di questo telefono verranno sostituiti.`)) return;
    scrivi(o);
    avviso('Salvataggi caricati', 1500);
    setTimeout(() => location.reload(), 600);
  };
  $('svIncolla').onclick = async () => {
    let t = $('svTesto').value.trim();
    if (!t) { try { t = await navigator.clipboard.readText(); $('svTesto').value = t; } catch {} }
    if (!t) { stato('Incolla prima il codice nella casella.'); return; }
    carica(t);
  };
  $('svApri').onclick = () => $('svInput').click();
  $('svInput').onchange = async (e) => { const f = e.target.files?.[0]; if (f) carica(await f.text()); e.target.value = ''; };
  return { chiudi };
}
