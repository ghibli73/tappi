// gioco-tutorial.js — schede del tutorial al primo avvio (thread gameplay).
// La sequenza (tre lanci guidati) la conduce gioco.js; qui ci sono le schede di testo, la mano che mostra
// il gesto e il ricordo di averlo già fatto (localStorage 'tappi-tutorial').

const CHIAVE = 'tappi-tutorial';
export const fatto = () => { try { return localStorage.getItem(CHIAVE) === 'fatto'; } catch { return true; } };
export const segnaFatto = () => { try { localStorage.setItem(CHIAVE, 'fatto'); } catch {} };

const CSS = `
#tutorial{position:fixed;left:50%;transform:translateX(-50%);width:min(440px,calc(100vw - 24px));z-index:8;color:#1d1a17;
  background:var(--grana,none),linear-gradient(160deg,#fbf5e4,var(--latta-crema2,#efe0bd));border:4px solid var(--latta-blu,#0d4f7a);
  border-radius:18px;padding:16px 18px 14px;box-shadow:inset 0 0 0 3px #f6edd6,inset 0 0 0 5px #b8955a,0 3px 0 #06283f,0 12px 30px #0008;font:600 17px/1.45 Nunito,sans-serif;animation:tutEntra .35s cubic-bezier(.2,1.4,.4,1)}
#tutorial.alto{top:calc(max(10px,env(safe-area-inset-top)) + 56px)}
#tutorial.centro{top:50%;translate:0 -50%}
#tutorial h3{margin:0 0 6px;font:400 22px "Lilita One",sans-serif;color:#c8102e;letter-spacing:.3px}
#tutorial p{margin:0 0 8px}
#tutorial .passi{font:800 12px Nunito,sans-serif;color:#7a6a45;text-transform:uppercase;letter-spacing:1px;margin-bottom:2px}
#tutorial .riga-btn{display:flex;gap:8px;margin-top:6px}
#tutorial .riga-btn button{flex:1}
@keyframes tutEntra{from{opacity:0;scale:.85}}
#tutMano{position:fixed;z-index:7;font-size:46px;pointer-events:none;filter:drop-shadow(0 4px 6px #000a);animation:tutTira 2.2s ease-in-out infinite;left:50%;top:58%;margin-left:-23px}
@keyframes tutTira{0%{transform:translate(0,0);opacity:0}15%{opacity:1}55%{transform:translate(0,110px)}70%{transform:translate(30px,110px)}85%{opacity:1}100%{transform:translate(30px,110px);opacity:0}}
.tut-luce{outline:4px solid #ffc95a!important;outline-offset:3px;border-radius:14px;animation:tutLuce 1s ease-in-out infinite alternate}
@keyframes tutLuce{to{outline-color:#ff5a4e}}
`;

export function creaTutorial(radice = document.body) {
  if (!document.getElementById('tutorial-css')) { const st = document.createElement('style'); st.id = 'tutorial-css'; st.textContent = CSS; document.head.append(st); }
  let scheda = null, mano = null, luce = [];
  const togli = () => {
    scheda?.remove(); scheda = null; mano?.remove(); mano = null;
    luce.forEach((e) => e.classList.remove('tut-luce')); luce = [];
  };
  return {
    /**
     * Mostra una scheda. pulsanti: [{id, testo, sec?}]; senza pulsanti la scheda resta finché non si chiama chiudi().
     * Ritorna una Promise con l'id del pulsante premuto.
     */
    mostra({ passo = '', titolo = '', testo = '', posizione = 'alto', pulsanti = [{ id: 'ok', testo: 'Ho capito' }], gesto = false, evidenzia = [] } = {}) {
      togli();
      scheda = document.createElement('div');
      scheda.id = 'tutorial'; scheda.className = posizione; scheda.setAttribute('role', 'dialog');
      scheda.innerHTML = `${passo ? `<div class="passi">${passo}</div>` : ''}${titolo ? `<h3>${titolo}</h3>` : ''}${testo}
        ${pulsanti.length ? `<div class="riga-btn">${pulsanti.map((b) => `<button data-id="${b.id}"${b.sec ? ' class="sec"' : ''}>${b.testo}</button>`).join('')}</div>` : ''}`;
      radice.append(scheda);
      if (gesto) { mano = document.createElement('div'); mano.id = 'tutMano'; mano.textContent = '👆'; radice.append(mano); }
      for (const s of evidenzia) { const e = document.querySelector(s); if (e) { e.classList.add('tut-luce'); luce.push(e); } }
      return new Promise((r) => {
        scheda.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) { togli(); r(b.dataset.id); } });
      });
    },
    nascondiGesto() { mano?.remove(); mano = null; },
    chiudi: togli,
    get aperta() { return !!scheda; },
  };
}
