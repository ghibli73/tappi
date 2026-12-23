// gioco-intro.js — sequenza d'apertura dell'app (thread gameplay).
// 1) Schermata "Tocca per iniziare" con il logo (serve anche a sbloccare audio e voce, che i telefoni
//    avviano solo dopo un tocco). 2) Intro di ~7 s: musica, volo di camera sull'arena (amb.intro se c'è,
//    altrimenti le viste della telecamera), titolo animato. Un tocco salta. 3) Menu.

const LOGO = new URL('./logo-512.png', import.meta.url).href;
const CSS = `
#intro{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
  color:#fff;text-align:center;cursor:pointer;touch-action:manipulation;overflow:hidden;
  background:radial-gradient(70% 45% at 50% 42%,#7a1418 0,#3a0a14 38%,#120614 70%,#05030a 100%);transition:background .8s}
#intro[hidden]{display:none}
#intro .faro{position:absolute;bottom:-10%;width:140vmax;height:140vmax;pointer-events:none;mix-blend-mode:screen;opacity:0;animation:introFaroIn 1s .2s forwards}
#intro .faro.s{left:-70vmax;transform-origin:50% 100%;background:conic-gradient(from -8deg at 50% 100%,transparent 0,#fff3c455 4deg,#fff3c4 8deg,#fff3c455 12deg,transparent 16deg);animation:introFaroIn 1s .2s forwards,introFaroS 7s ease-in-out infinite alternate}
#intro .faro.d{right:-70vmax;transform-origin:50% 100%;background:conic-gradient(from -8deg at 50% 100%,transparent 0,#c4e4ff55 4deg,#c4e4ff 8deg,#c4e4ff55 12deg,transparent 16deg);animation:introFaroIn 1s .4s forwards,introFaroD 8s ease-in-out infinite alternate}
@keyframes introFaroIn{to{opacity:.32}}
@keyframes introFaroS{from{rotate:12deg}to{rotate:42deg}}
@keyframes introFaroD{from{rotate:-12deg}to{rotate:-44deg}}
#intro .coriandoli i{position:absolute;top:-4vh;width:8px;height:14px;border-radius:2px;opacity:.85;animation:introCade linear infinite}
@keyframes introCade{to{transform:translateY(112vh) rotate(720deg)}}
#intro .scena{position:relative;width:min(78vw,330px);height:min(78vw,330px);display:grid;place-items:center}
#intro .raggi{position:absolute;inset:-60%;border-radius:50%;background:repeating-conic-gradient(from 0deg,#ffd76a26 0 8deg,transparent 8deg 18deg);
  -webkit-mask:radial-gradient(closest-side,#000 30%,transparent);mask:radial-gradient(closest-side,#000 30%,transparent);
  opacity:0;animation:introRaggiIn .6s .95s forwards,introRaggi 24s linear infinite;pointer-events:none}
@keyframes introRaggiIn{to{opacity:1}}
@keyframes introRaggi{to{rotate:360deg}}
#intro .anello{position:absolute;inset:0;animation:introRaggi 40s linear infinite reverse}
#intro .anello img{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;filter:drop-shadow(0 4px 6px #000a);
  opacity:0;animation:introCapIn .5s cubic-bezier(.2,1.6,.4,1) forwards,introRaggi 40s linear infinite}
@keyframes introCapIn{from{opacity:0;scale:0}to{opacity:1;scale:1}}
#intro .onda{position:absolute;left:50%;top:50%;width:200px;height:200px;margin:-100px;border-radius:50%;border:6px solid #ffe7b0;opacity:0;animation:introOnda .9s .78s ease-out}
#intro .onda.b{border-color:#ff5a4e;animation-delay:.9s}
@keyframes introOnda{from{opacity:1;scale:.6}to{opacity:0;scale:2.6}}
#intro .scintilla{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:#fff6cf;box-shadow:0 0 10px 3px #ffcc4d;opacity:0;animation:introScintilla .9s .8s ease-out}
@keyframes introScintilla{0%{opacity:1;transform:none}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.3)}}
#intro .logo{position:relative;width:min(52vw,210px);aspect-ratio:1;animation:introCade2 .95s cubic-bezier(.3,1.35,.5,1) both;transform-style:preserve-3d}
#intro .logo img{width:100%;height:100%;display:block;filter:drop-shadow(0 14px 18px #000b)}
#intro .logo::after{content:"";position:absolute;inset:0;-webkit-mask:url("${LOGO}") center/contain no-repeat;mask:url("${LOGO}") center/contain no-repeat;
  background:linear-gradient(115deg,transparent 35%,#fff9 48%,#fff 50%,#fff9 52%,transparent 65%) 0 0/300% 100% no-repeat;
  background-position:120% 0;animation:introLuccica 3.2s 1.4s ease-in-out infinite;mix-blend-mode:screen}
@keyframes introCade2{0%{transform:translateY(-75vh) rotateY(900deg) scale(.5)}70%{transform:translateY(0) rotateY(0) scale(1.08)}85%{transform:translateY(0) scale(.94,1.04)}100%{transform:none}}
@keyframes introLuccica{0%{background-position:120% 0}45%,100%{background-position:-20% 0}}
#intro .logo.batte{animation:introCade2 .95s cubic-bezier(.3,1.35,.5,1) both,introBatte 1.6s 2.2s ease-in-out infinite}
@keyframes introBatte{0%,100%{scale:1}12%{scale:1.06}24%{scale:1}}
#intro h1{font:400 clamp(70px,21vw,108px)/1 "Lilita One",sans-serif;letter-spacing:4px;margin:4px 0 0;position:relative;display:flex;justify-content:center}
#intro h1 span{display:inline-block;background:linear-gradient(#fff 0 40%,#ffe9c2 60%,#ffc95a);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 5px 0 #8e1016) drop-shadow(0 10px 14px #000a);animation:introLettera .55s cubic-bezier(.2,1.8,.4,1) both}
@keyframes introLettera{from{transform:translateY(-60px) scale(.3) rotate(-25deg);opacity:0}to{transform:none;opacity:1}}
#intro .motto{font:800 16px Nunito,sans-serif;color:#ffd9d4;letter-spacing:2px;position:relative;animation:introSu .6s 1.9s both}
#intro .tocca{margin-top:28px;font:400 23px "Lilita One",sans-serif;letter-spacing:1px;position:relative;padding:12px 28px;border-radius:999px;
  background:linear-gradient(#e43a37,#a8141b);border:3px solid #ffe9c2;box-shadow:0 6px 0 #5e0a0f,0 10px 24px #000a;
  animation:introSu .6s 2.2s both,introPulsa 1.4s 2.9s ease-in-out infinite}
@keyframes introSu{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}
@keyframes introPulsa{50%{scale:.95;filter:brightness(1.25)}}
#intro.via .logo{animation:introVia .6s ease-in forwards}
#intro.via .anello,#intro.via h1,#intro.via .motto,#intro.via .tocca,#intro.via .raggi,#intro.via .onda,#intro.via .scintilla{animation:none;transition:opacity .3s;opacity:0}
@keyframes introVia{to{transform:scale(7) rotate(120deg);opacity:0}}
#intro.volo{background:transparent;pointer-events:auto;justify-content:flex-start;padding-top:max(48px,10vh)}
#intro.volo .faro,#intro.volo .coriandoli,#intro.volo .scena,#intro.volo .tocca,#intro.volo .motto{display:none}
#intro.volo h1{opacity:1;animation:introVolo 7s ease-in-out both}
#intro.volo h1::before{content:"";width:.9em;height:.9em;margin-right:.15em;background:url("${LOGO}") center/contain no-repeat;filter:drop-shadow(0 6px 8px #0009)}
@keyframes introVolo{0%{transform:scale(1.4);opacity:0}12%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:scale(.8) translateY(-30px)}}
#intro .salta{position:fixed;right:14px;bottom:max(18px,env(safe-area-inset-bottom));font:800 14px Nunito,sans-serif;background:#0008;border-radius:999px;padding:8px 14px;display:none}
#intro.volo .salta{display:block}
@media (prefers-reduced-motion:reduce){#intro *,#intro *::after{animation:none!important;opacity:1}}
`;

/**
 * @param {object} o
 * @param {HTMLElement} o.radice    dove mettere lo strato
 * @param {(codice:string, lato:number)=>string} o.icona  data URL dell'icona tappo 3D
 * @param {object} o.amb            ambiente (amb.intro facoltativo)
 * @param {(nome:string)=>void} o.vista  cambia vista della telecamera (ripiego senza amb.intro)
 * @param {object} o.suoni          gioco-suoni.js (sblocca, musicaIntro)
 * @param {()=>void} [o.sblocca]    altri sblocchi al primo tocco (voce)
 * @returns {Promise<void>}          risolta quando si arriva al menu
 */
export function avviaIntro({ radice = document.body, icona, amb, vista, suoni, sblocca, breve = false }) {
  if (!document.getElementById('intro-css')) { const st = document.createElement('style'); st.id = 'intro-css'; st.textContent = CSS; document.head.append(st); }
  const el = document.createElement('div');
  el.id = 'intro';
  const giro = ['BR', 'JP', 'FR', 'AR', 'DE', 'US', 'ES', 'MX'];
  // l'icona può arrivare subito (stringa) o dopo (Promise, per esempio aspettando la bandiera vera)
  const ic = (c, l) => {
    let r = ''; try { r = icona?.(c, l) || ''; } catch {}
    if (typeof r === 'string') return r;
    Promise.resolve(r).then((u) => { const img = el.querySelector(`img[data-c="${c}"]`); if (img && u) img.src = u; }).catch(() => {});
    return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  };
  const COLORI = ['#e43a37', '#fff', '#ffc95a', '#ff8a7a', '#ffe9c2'];
  const coriandoli = Array.from({ length: 22 }, (_, i) =>
    `<i style="left:${(i * 47) % 100}%;background:${COLORI[i % COLORI.length]};animation-duration:${5 + (i * 7) % 5}s;animation-delay:${1 + (i * 0.37) % 4}s"></i>`).join('');
  const scintille = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, r = 120 + (i % 3) * 40;
    return `<b class="scintilla" style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r)}px"></b>`; }).join('');
  const raggio = Math.round(Math.min(innerWidth * 0.39, 165));
  el.innerHTML = `<div class="faro s"></div><div class="faro d"></div><div class="coriandoli">${coriandoli}</div>
    <div class="scena"><div class="raggi"></div>
      <div class="anello">${giro.map((c, i) => { const a = (i / giro.length) * 360;
        return `<img data-c="${c}" src="${ic(c, 96)}" alt="" style="translate:${Math.round(Math.cos(a * Math.PI / 180) * raggio)}px ${Math.round(Math.sin(a * Math.PI / 180) * raggio)}px;animation-delay:${1.1 + i * 0.08}s,0s">`; }).join('')}</div>
      <div class="onda"></div><div class="onda b"></div>${scintille}
      <div class="logo batte"><img src="${LOGO}" alt="Tappi"></div></div>
    <h1>${[...'TAPPI'].map((l, i) => `<span style="animation-delay:${1.15 + i * 0.09}s">${l}</span>`).join('')}</h1>
    <div class="motto">IL MONDIALE DEI TAPPI CORONA</div>
    <div class="tocca">Tocca per iniziare</div><div class="salta">Tocca per saltare ›</div>`;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Tocca per iniziare');
  radice.append(el);

  return new Promise((risolvi) => {
    let fase = 'attesa', musica = null, volo = null, timer = 0;
    const fine = () => {
      if (fase === 'fine') return; fase = 'fine';
      clearTimeout(timer);
      try { musica?.ferma(); } catch {}
      try { volo?.salta?.(); amb?.intro?.salta?.(); } catch {}
      el.style.transition = 'opacity .35s'; el.style.opacity = '0';
      setTimeout(() => { el.remove(); risolvi(); }, 360);
    };
    el.addEventListener('pointerup', () => {
      if (fase === 'volo') { fine(); return; }
      if (fase !== 'attesa') return;
      fase = 'volo';
      try { suoni?.sblocca?.(); } catch {}
      try { sblocca?.(); } catch {}
      el.classList.add('via'); el.setAttribute('aria-label', 'Tocca per saltare');
      setTimeout(() => { if (fase === 'volo') { el.classList.remove('via'); el.classList.add('volo'); } }, 520);
      setTimeout(() => {
        if (fase !== 'volo') return;
        try { musica = suoni?.musicaIntro?.(); } catch (e) { console.error(e); }
        const cue = (n) => { try { musica?.cue(n); } catch {} };
        // dalla seconda volta l'intro 3D è corta (~3,5 s)
        const durata = breve ? 3500 : 7000;
        if (typeof amb?.intro === 'function') {
          try {
            volo = amb.intro({ durata, breve, cue });
            Promise.resolve(volo?.then ? volo : volo?.fatto).then(() => { if (fase === 'volo') fine(); }).catch(() => {});
          } catch (e) { console.error(e); volo = null; }
        }
        if (!volo) {
          // ripiego: tre viste della telecamera a tempo con la musica
          const passi = [[0, 'arena', 'pubblico'], [2300, 'tabellone', 'tabellone'], [4700, 'lancio', 'arrivo']];
          for (const [t, v, c] of passi) setTimeout(() => { if (fase === 'volo') { try { vista?.(v); } catch {} cue(c); } }, t);
        }
        timer = setTimeout(fine, durata + 800);
      }, 120);
    });
  });
}
