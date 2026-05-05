// game.js — Mario Divs — Física IDÊNTICA ao Super Mario Bros (NES)
// Referência: https://meatfighter.com/nintendoassessment/
// COORDENADAS: py = altura dos PÉS acima do nível do chão (py=0 → no chão)
// CSS bottom = py + GROUND_H

(function () {
  "use strict";

  /* ══════════════════════════════════════════
     CONSTANTES — Valores fiéis ao SMB original
     (convertidos de pixels NES para pixels CSS)
  ══════════════════════════════════════════ */
  const GROUND_H   = 50;      // Altura da faixa de chão em CSS
  const PW         = 40;      // Largura do Mario
  const PH         = { small: 48, big: 68, fire: 68 };

  // Física SMB original (escala ~2.5x do NES)
  const G          = 0.625;   // Gravidade por frame
  const G_HOLD     = 0.25;    // Gravidade reduzida segurando pulo (float suave)
  const WALK_ACCEL = 0.55;    // Aceleração andando
  const RUN_ACCEL  = 0.85;    // Aceleração correndo (B pressionado)
  const WALK_MAX   = 4.5;     // Velocidade máxima andando
  const RUN_MAX    = 7.5;     // Velocidade máxima correndo
  const FRIC_GROUND= 0.82;    // Fricção no chão (soltando tecla)
  const FRIC_STOP  = 0.70;    // Fricção ao virar de lado (skid)
  const JUMP_V_WALK= 13.0;    // Velocidade de pulo andando
  const JUMP_V_RUN = 15.5;    // Velocidade de pulo correndo
  const JUMP_HOLD_FRAMES = 14;// Frames que pode sustentar o pulo
  const BOUNCE_V   = 9.5;     // Bounce ao pisar inimigo
  const BOUNCE_V_RUN = 12.0;  // Bounce maior se correr ao pisar

  /* ══════════════════════════════════════════
     SETUP
  ══════════════════════════════════════════ */
  const world    = document.getElementById("world");
  const ui       = document.getElementById("ui");
  const lvl      = window.LEVEL_CONFIG;
  const SCREEN_W = window.innerWidth;
  const SCREEN_H = window.innerHeight;

  // Animações CSS
  const styleTag = document.createElement("style");
  styleTag.textContent = `
    @keyframes coinUp {
      0%   { transform:translateY(0);    opacity:1; }
      100% { transform:translateY(72px); opacity:0; }
    }
    @keyframes squish {
      0%   { transform:scaleX(1)   scaleY(1);    opacity:1; }
      50%  { transform:scaleX(1.9) scaleY(0.15); opacity:.8; }
      100% { transform:scaleX(2.2) scaleY(0);    opacity:0; }
    }
    @keyframes bumpBlock {
      0%,100% { transform:translateY(0);    }
      40%     { transform:translateY(-8px); }
      70%     { transform:translateY(-4px); }
    }
    @keyframes fallAway {
      0%   { transform:rotate(0deg)   translateY(0);    opacity:1; }
      100% { transform:rotate(200deg) translateY(90px); opacity:0; }
    }
    @keyframes enemyDie {
      0%   { transform:translateY(0) scaleY(1); opacity:1; }
      30%  { transform:translateY(20px) scaleY(0.3); opacity:.9; }
      100% { transform:translateY(80px) scaleY(0); opacity:0; }
    }
    @keyframes starSpin {
      from { transform:rotate(0deg) scale(1); }
      50%  { transform:rotate(180deg) scale(1.3); }
      to   { transform:rotate(360deg) scale(1); }
    }
    @keyframes marioGrow {
      0%,100% { transform:scaleY(1); }
      50%     { transform:scaleY(1.15); }
    }
    @keyframes marioShrink {
      0%,100% { transform:scaleY(1); }
      50%     { transform:scaleY(0.85); }
    }
    @keyframes mushroomPop {
      0%   { transform: scaleY(0); opacity: 0; }
      60%  { transform: scaleY(1.15); opacity: 1; }
      100% { transform: scaleY(1); opacity: 1; }
    }
    @keyframes flowerPop {
      0%   { transform: scaleY(0) scaleX(0); opacity: 0; }
      60%  { transform: scaleY(1.2) scaleX(1.2); opacity: 1; }
      100% { transform: scaleY(1) scaleX(1); opacity: 1; }
    }
    @keyframes oneUp {
      0%   { transform: translateY(0) scale(1); opacity: 1; }
      100% { transform: translateY(-70px) scale(1.3); opacity: 0; }
    }
    @keyframes warpDown {
      from { transform: translateY(0); }
      to   { transform: translateY(60px); opacity: 0; }
    }
    @keyframes warpUp {
      from { transform: translateY(60px); opacity: 0; }
      to   { transform: translateY(0); opacity: 1; }
    }
    @keyframes scoreFloat {
      0%   { transform:translateY(0); opacity:1; }
      100% { transform:translateY(-60px); opacity:0; }
    }
    .koopa-el,.beetle-el,.piranha-wrap { position:absolute; box-sizing:border-box; }
    #mario-skid::before { content:""; position:absolute; bottom:-2px; left:4px;
      width:32px; height:4px; background:rgba(255,200,0,.7); border-radius:2px; }
  `;
  document.head.appendChild(styleTag);

  /* ══════════════════════════════════════════
     ESTADO DO PLAYER
  ══════════════════════════════════════════ */
  let px, py, pvx, pvy;
  let pjumping       = false;  // Está no ar
  let pjumpHeld      = false;  // Segurando tecla de pulo
  let pjumpFrames    = 0;      // Frames sustentando o pulo
  let pstate;                  // "small" | "big" | "fire"
  let pcoins         = 0;
  let pinv           = 0;      // Frames de invencibilidade
  let pdone          = false;
  let pskid          = false;  // Derrapando (virou de lado)
  let pface          = 1;      // 1=direita, -1=esquerda
  let prunning       = false;  // B pressionado
  let pOnGround      = false;
  let pScore         = 0;
  let pLives         = parseInt(localStorage.getItem("marioLives") || "3");
  let camX           = 0;   // câmera — nunca recua
  let stompCombo     = 0;   // combo de pisões consecutivos no ar

  /* ══════════════════════════════════════════
     LISTAS DE OBJETOS
  ══════════════════════════════════════════ */
  let solids    = [];
  let blockObjs = [];
  let luckyObjs = [];
  let coinObjs  = [];
  let goombas   = [];
  let koopas    = [];
  let beetles   = [];
  let piranhas  = [];
  let fballs    = [];
  let bfires    = [];
  let boss      = null;
  let particles = [];
  let mushrooms = [];  // cogumelos 1-UP
  let flowers   = [];  // flores de fogo
  let beezos    = [];  // Red Beezo (inimigos voadores)
  let shyguys   = [];  // Shyguy (andadores)
  let ninjis    = [];  // Ninji (pula)
  let pokeys    = [];  // Pokey (cacto)
  let pansers   = [];  // Panser (atira chama)
  let paratroopas = []; // Koopa Paratroopa (alado)
  let hammerBros = [];  // Hammer Bros
  let cheepCheeps = []; // Cheep-Cheep (peixe)
  let fireBars = [];    // Fire-Bar (barra giratória)
  let podoboos = [];    // Podoboo (bola fogo pula)

  // Estado do cano (warp)
  let pipeWarping  = false;  // Mario está entrando no cano
  let pipeWarpTimer = 0;
  let pipeWarpTarget = null; // cano de destino
 

  /* ══════════════════════════════════════════
     TECLADO
  ══════════════════════════════════════════ */
  const keys = {};
  let jumpPressed = false;

  document.addEventListener("keydown", e => {
    if (pdone) return;
    const prev = keys[e.key];
    keys[e.key] = true;

    // "B" = correr (Shift ou Z ou X)
    prunning = !!(keys["Shift"] || keys["z"] || keys["Z"] || keys["x"] || keys["X"]);

    // Pulo — apenas na borda de pressionamento (não mantido)
    if (!prev && (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W")) {
      if (!pjumping) {
        const speed = Math.abs(pvx);
        pvy = speed > 3.5 ? JUMP_V_RUN : JUMP_V_WALK;
        pjumping   = true;
        pjumpHeld  = true;
        pjumpFrames= 0;
        pOnGround  = false;
      }
    }
    // Fireball
    if (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "a") shootFireball();

    e.preventDefault && e.preventDefault();
  });

  document.addEventListener("keyup", e => {
    keys[e.key] = false;
    prunning = !!(keys["Shift"] || keys["z"] || keys["Z"] || keys["x"] || keys["X"]);

    // Soltar pulo encerra sustentação
    if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      pjumpHeld = false;
    }
  });

  /* ══════════════════════════════════════════
     UTILITÁRIOS
  ══════════════════════════════════════════ */
  function ph() { return PH[pstate] || 48; }
  function mbox() { return { x:px, y:py, w:PW, h:ph() }; }

  function hit(a, b) {
    return a.x < b.x+b.w && a.x+a.w > b.x
        && a.y < b.y+b.h && a.y+a.h > b.y;
  }

  function overlapX(a, b) {
    return a.x < b.x+b.w && a.x+a.w > b.x;
  }

  function mkEl(tag, css) {
    const d = document.createElement(tag);
    if (css) d.style.cssText = css;
    world.appendChild(d);
    return d;
  }

  // Efeito de pontuação flutuante
  function showScore(pts, x, y) {
    pScore += pts;
    const d = mkEl("div",
      `position:absolute;left:${x}px;bottom:${y+GROUND_H+10}px;
       color:#fff;font-family:'Courier New',monospace;font-weight:bold;font-size:14px;
       text-shadow:1px 1px 0 #000;pointer-events:none;z-index:50;
       animation:scoreFloat .8s ease-out forwards;`
    );
    d.textContent = pts;
    setTimeout(() => d.remove(), 850);
  }

  // Partícula de impacto
  function spawnParticle(x, y, color) {
    for (let i = 0; i < 5; i++) {
      const vx = (Math.random()-0.5)*5;
      const vy = Math.random()*5 + 2;
      particles.push({ x, y, vx, vy, life:30, color });
    }
  }

  /* ══════════════════════════════════════════
     PLAYER DOM
  ══════════════════════════════════════════ */
  const player = document.createElement("div");
  player.className = "player";
  player.id = "mario-el";
  world.appendChild(player);

  let sizeTransition = 0; // frames animando mudança de tamanho

  function syncPlayer() {
    let c = "player";
    if (pstate === "big")  c += " big";
    if (pstate === "fire") c += " fire big";

    const spd = Math.abs(pvx);
    if (spd > 0.3 && pOnGround) c += " running";

    // Indicador de derrapa (skid) — virou de lado ainda com velocidade
    pskid = pOnGround && (
      (pvx > 0.5 && keys["ArrowLeft"]) ||
      (pvx < -0.5 && keys["ArrowRight"])
    );

    player.className = c;
    player.id        = "mario-el" + (pskid ? " mario-skid" : "");
    player.style.left    = px + "px";
    player.style.bottom  = (py + GROUND_H) + "px";
    player.style.width   = PW + "px";
    player.style.height  = ph() + "px";
    // Espelha baseado na direção
    player.style.transform = pface < 0 ? "scaleX(-1)" : "scaleX(1)";
    // Piscada de invencibilidade (a cada 4 frames)
    player.style.opacity = (pinv > 0 && Math.floor(pinv/4)%2===0) ? "0.25" : "1";
  }

  /* ══════════════════════════════════════════
     COLISÃO VERTICAL DO PLAYER
     — SMB original: resolvida frame a frame
  ══════════════════════════════════════════ */
  function resolvePlayerVertical(prevPy) {
    if (pvy <= 0) {
      // Caindo → verificar pouso em sólidos
      for (const s of solids) {
        const sTop = s.y + s.h;
        if (px + PW <= s.x + 1 || px >= s.x + s.w - 1) continue;
        if (prevPy >= sTop - 1 && py <= sTop) {
          py = sTop;
          pvy = 0;
          pjumping  = false;
          pjumpHeld = false;
          pOnGround = true;
          return;
        }
      }
    } else {
      // Subindo → verificar cabeça em blocos/lucky
      // Usa sweep: qualquer ponto entre prevPy+ph e py+ph conta
      const hN = py + ph();
      const hP = prevPy + ph();

      // Verifica lucky blocks PRIMEIRO (prioridade sobre blocos marrons)
      for (const l of luckyObjs) {
        // Overlap horizontal mais generoso (4px de margem)
        if (px + PW <= l.x + 4 || px >= l.x + l.w - 4) continue;
        // Sweep vertical: cabeça cruzou a base do lucky neste frame
        if (hP <= l.y + l.h + 2 && hN >= l.y) {
          py  = l.y - ph();
          pvy = -2.5;
          if (!l.used) activateLucky(l);
          l.el.style.animation = "none";
          void l.el.offsetWidth;
          l.el.style.animation = "bumpBlock .18s ease";
          return;
        }
      }

      // Depois verifica blocos marrons
      for (const b of blockObjs) {
        if (px + PW <= b.x + 4 || px >= b.x + b.w - 4) continue;
        // A cabeça passou pela base do bloco neste frame
        if (hP <= b.y + b.h + 2 && hN >= b.y) {
          py  = b.y - ph();
          pvy = -2.5;
          b.el.style.animation = "none";
          void b.el.offsetWidth;
          b.el.style.animation = "bumpBlock .18s ease";
          return;
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     COLISÃO HORIZONTAL DO PLAYER
  ══════════════════════════════════════════ */
  function resolvePlayerHorizontal() {
    for (const s of solids) {
      // Sem sobreposição vertical real
      if (py + ph() <= s.y || py >= s.y + s.h) continue;

      // Se Mario está subindo (pvy > 0), ignora colisão horizontal com blocos/lucky
      // para que ele possa subir por baixo deles sem ser bloqueado lateralmente.
      // A colisão vertical cuidará do toque na base.
      if (pvy > 0 && s.isBlock) continue;

      // Se Mario está subindo e a cabeça ainda mal tocou na base do sólido,
      // deixa passar — a colisão vertical vai resolver (bater com a cabeça).
      if (pvy > 0 && py + ph() < s.y + 10) continue;

      const overlapRight = (px + PW) - s.x;
      const overlapLeft  = (s.x + s.w) - px;

      // Resolve pelo lado de menor invasão
      if (overlapRight > 0 && overlapLeft > 0) {
        if (pvx >= 0 && overlapRight < overlapLeft && overlapRight < PW) {
          px = s.x - PW; pvx = 0;
        } else if (pvx <= 0 && overlapLeft < overlapRight && overlapLeft < PW) {
          px = s.x + s.w; pvx = 0;
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     LUCKY BLOCK
  ══════════════════════════════════════════ */
  function activateLucky(l) {
    l.used = true;
    l.el.style.background  = "#888";
    l.el.style.borderColor = "#555";
    l.el.style.color       = "transparent";
    l.el.style.animation   = "bumpBlock .18s ease";

    const give1UP = (Math.random() < 0.25);

    if (give1UP) {
      // 1-UP sempre é cogumelo verde
      spawnMushroom(l.x, l.y, true);
    } else if (pstate === "small") {
      // Pequeno → cogumelo vermelho (cresce)
      spawnMushroom(l.x, l.y, false);
    } else if (pstate === "big") {
      // Grande → flor de fogo
      spawnFlower(l.x, l.y);
    } else {
      // Já fire → moeda
      const c = mkEl("div",
        `position:absolute;left:${l.x+10}px;bottom:${l.y+44+GROUND_H}px;
         width:20px;height:20px;
         background:radial-gradient(circle at 40% 35%,#ffe040,#c88000);
         border-radius:50%;border:2px solid #a06000;
         pointer-events:none;z-index:20;
         animation:coinUp .55s ease-out forwards;`
      );
      showScore(200, l.x, l.y + 44);
      setTimeout(() => c.remove(), 580);
    }
  }

  /* ══════════════════════════════════════════
     COGUMELO (1-UP verde ou cogumelo normal)
     — Aparece saindo do bloco, anda pelo chão
  ══════════════════════════════════════════ */
  function spawnMushroom(bx, by, isOneUp) {
    const el = document.createElement("div");
    const color = isOneUp ? "#00cc00" : "#e03000";
    const dotColor = isOneUp ? "#ffffff" : "#ffffff";
    el.style.cssText = `
      position:absolute;
      left:${bx}px;
      bottom:${by + 40 + GROUND_H}px;
      width:38px; height:38px;
      background: ${color};
      border: 3px solid #000;
      border-radius: 50% 50% 20% 20%;
      z-index: 12;
      box-sizing: border-box;
      transform: scaleY(0);
      animation: mushroomPop 0.35s ease-out 0.05s forwards;
    `;
    // Bolinhas do chapéu
    const dots = document.createElement("div");
    dots.style.cssText = `
      position:absolute; top:5px; left:4px;
      width:8px; height:8px;
      background:${dotColor}; border-radius:50%;
      box-shadow: 14px 0 0 ${dotColor}, 7px -6px 0 ${dotColor};
    `;
    // Rosto (base bege)
    const face = document.createElement("div");
    face.style.cssText = `
      position:absolute; bottom:0; left:2px; right:2px; height:45%;
      background:#f5deb3; border-radius:0 0 16px 16px;
      border-top: 2px solid #000;
    `;
    // Olhinhos
    const eyes = document.createElement("div");
    eyes.style.cssText = `
      position:absolute; top:3px; left:5px;
      width:6px; height:6px;
      background:#000; border-radius:50%;
      box-shadow: 12px 0 0 #000;
    `;
    face.appendChild(eyes);
    el.appendChild(dots);
    el.appendChild(face);
    world.appendChild(el);

    // Inicia fora do chão (subindo do bloco), depois cai
    mushrooms.push({
      el, x: bx, y: by + 40,
      vx: 1.8,   // anda para a direita
      vy: 0,
      w: 38, h: 38,
      isOneUp,
      popping: true,   // ainda saindo do bloco
      popTimer: 22     // frames subindo
    });
  }

  function updateMushrooms() {
    for (let i = mushrooms.length - 1; i >= 0; i--) {
      const m = mushrooms[i];

      if (m.popping) {
        // Sobe saindo do bloco
        m.popTimer--;
        m.y += 1.2;
        m.el.style.bottom = (m.y + GROUND_H) + "px";
        if (m.popTimer <= 0) m.popping = false;
        continue;
      }

      // Gravidade
      m.vy -= G;
      const prevY = m.y;
      m.y += m.vy;

      // Pousa em sólido
      if (m.vy <= 0) {
        for (const s of solids) {
          const sTop = s.y + s.h;
          if (m.x + m.w <= s.x + 1 || m.x >= s.x + s.w - 1) continue;
          if (prevY >= sTop - 2 && m.y <= sTop) {
            m.y = sTop; m.vy = 0; break;
          }
        }
      }

      // Anda horizontalmente
      m.x += m.vx;

      // Vira na borda de plataforma ou parede
      if (m.x <= 0 || m.x >= lvl.width - m.w) m.vx *= -1;
      for (const s of solids) {
        if (m.y + m.h > s.y && m.y < s.y + s.h) {
          if (m.vx > 0 && m.x + m.w > s.x && m.x < s.x) { m.vx *= -1; m.x = s.x - m.w; break; }
          if (m.vx < 0 && m.x < s.x + s.w && m.x + m.w > s.x + s.w) { m.vx *= -1; m.x = s.x + s.w; break; }
        }
      }
      // Vira na borda de plataforma (não cai)
      const edgeX = m.vx > 0 ? m.x + m.w + 2 : m.x - 2;
      if (!solidExistsBelow(edgeX, m.y, m.w)) m.vx *= -1;

      // Cai no void
      if (m.y < -300) { m.el.remove(); mushrooms.splice(i, 1); continue; }

      m.el.style.left   = m.x + "px";
      m.el.style.bottom = (m.y + GROUND_H) + "px";

      // Colisão com Mario
      if (hit(mbox(), { x:m.x, y:m.y, w:m.w, h:m.h })) {
        m.el.remove();
        mushrooms.splice(i, 1);
        if (m.isOneUp) {
          pLives++;
          localStorage.setItem("marioLives", pLives);
          // Exibe "1-UP!" flutuante
          const tag = mkEl("div",
            `position:absolute;left:${m.x - 5}px;bottom:${m.y + 50 + GROUND_H}px;
             color:#00ff44;font-family:'Courier New',monospace;font-weight:bold;font-size:16px;
             text-shadow:2px 2px 0 #000;pointer-events:none;z-index:60;
             animation:oneUp .9s ease-out forwards;`
          );
          tag.textContent = "1-UP!";
          setTimeout(() => tag.remove(), 950);
        } else {
          // Cogumelo normal → cresce Mario
          if (pstate === "small") {
            pstate = "big";
            player.style.animation = "marioGrow .3s steps(4) forwards";
            setTimeout(() => player.style.animation = "", 320);
            showScore(1000, m.x, m.y + 20);
          } else {
            showScore(1000, m.x, m.y + 20);
          }
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     FLOR DE FOGO — Visual fiel à imagem
     Fica parada no lugar (não anda), Mario coleta tocando
  ══════════════════════════════════════════ */
  function spawnFlower(bx, by) {
    const wrap = document.createElement("div");
    wrap.style.cssText = `
      position:absolute;
      left:${bx + 1}px;
      bottom:${by + 40 + GROUND_H}px;
      width:38px; height:46px;
      z-index:12; box-sizing:border-box;
      transform:scaleY(0) scaleX(0);
      animation: flowerPop 0.4s ease-out 0.05s forwards;
    `;
    // Caule
    const stem = document.createElement("div");
    stem.style.cssText = `
      position:absolute; bottom:0; left:50%; transform:translateX(-50%);
      width:6px; height:22px;
      background:#3ab800; border:1px solid #1a6600; border-radius:3px;
    `;
    // Folha esquerda
    const leafL = document.createElement("div");
    leafL.style.cssText = `
      position:absolute; bottom:6px; left:0;
      width:14px; height:9px;
      background:#4cc800; border:1px solid #1a6600;
      border-radius:50% 10% 50% 10%; transform:rotate(-20deg);
    `;
    // Folha direita
    const leafR = document.createElement("div");
    leafR.style.cssText = `
      position:absolute; bottom:6px; right:0;
      width:14px; height:9px;
      background:#4cc800; border:1px solid #1a6600;
      border-radius:10% 50% 10% 50%; transform:rotate(20deg);
    `;
    // Pétalas externas (vermelho)
    const petalOut = document.createElement("div");
    petalOut.style.cssText = `
      position:absolute; top:0; left:50%; transform:translateX(-50%);
      width:34px; height:26px;
      background:#e82020;
      border-radius:50%;
      border:2px solid #900;
    `;
    // Pétalas internas (amarelo)
    const petalIn = document.createElement("div");
    petalIn.style.cssText = `
      position:absolute; top:3px; left:50%; transform:translateX(-50%);
      width:24px; height:18px;
      background:#f5c800;
      border-radius:50%;
      border:1px solid #a07000;
    `;
    // Centro (branco)
    const center = document.createElement("div");
    center.style.cssText = `
      position:absolute; top:6px; left:50%; transform:translateX(-50%);
      width:14px; height:12px;
      background:radial-gradient(circle at 40% 35%, #fff, #ddd);
      border-radius:50%;
      border:1px solid #888;
    `;
    // Olhinhos
    const eyeL = document.createElement("div");
    eyeL.style.cssText = `position:absolute;top:3px;left:3px;width:3px;height:5px;background:#222;border-radius:2px;`;
    const eyeR = document.createElement("div");
    eyeR.style.cssText = `position:absolute;top:3px;right:3px;width:3px;height:5px;background:#222;border-radius:2px;`;
    center.appendChild(eyeL); center.appendChild(eyeR);
    wrap.appendChild(stem); wrap.appendChild(leafL); wrap.appendChild(leafR);
    wrap.appendChild(petalOut); wrap.appendChild(petalIn); wrap.appendChild(center);
    world.appendChild(wrap);

    flowers.push({ el:wrap, x:bx+1, y:by+40, w:38, h:46 });
  }

  function updateFlowers() {
    for (let i = flowers.length - 1; i >= 0; i--) {
      const f = flowers[i];
      if (hit(mbox(), { x:f.x, y:f.y, w:f.w, h:f.h })) {
        f.el.remove();
        flowers.splice(i, 1);
        pstate = "fire";
        player.style.animation = "marioGrow .3s steps(4) forwards";
        setTimeout(() => player.style.animation = "", 320);
        showScore(1000, f.x, f.y + 20);
      }
    }
  }

  /* ══════════════════════════════════════════
     CANOS FUNCIONAIS — Mario agacha (↓) em cima
     do cano para entrar. Teletransporta para o
     cano de saída definido no level config.
  ══════════════════════════════════════════ */
  let pipeObjs  = [];   // { x, pipeX, top, w, dest }
  let warpState = null; // null | "entering" | "black" | "exiting"
  let warpTimer = 0;
  let warpDest  = null; // { x, y } — posição de saída

  // Verifica se um pipeX tem piranha associada
  function pipeHasPiranha(pipeX) {
    return (lvl.piranhas || []).some(p => p.pipeX === pipeX);
  }

  function checkPipeWarp() {
    if (warpState || !pOnGround || pdone) return;
    const down = keys["ArrowDown"] || keys["s"] || keys["S"];
    if (!down) return;

    for (const p of pipeObjs) {
      if (!p.dest) continue;
      // Não deixa entrar se o destino tem piranha
      if (pipeHasPiranha(p.dest.pipeX)) continue;
      // Mario deve estar centralizado sobre o topo do cano
      const mCenterX = px + PW / 2;
      if (mCenterX > p.x + 4 && mCenterX < p.x + p.w - 4 && Math.abs(py - p.top) < 8) {
        startWarp(p.dest);
        return;
      }
    }
  }

  function startWarp(dest) {
    warpState = "entering";
    warpTimer = 36;
    warpDest  = dest;
    pvx = 0; pvy = 0;
    player.style.transition = "bottom 0.55s ease-in";
    player.style.bottom = (GROUND_H - 10) + "px";
  }

  function updateWarp() {
    if (!warpState) return;
    warpTimer--;

    if (warpState === "entering" && warpTimer <= 0) {
      warpState = "black";
      warpTimer = 28;
      let fade = document.getElementById("warpFade");
      if (!fade) {
        fade = document.createElement("div");
        fade.id = "warpFade";
        fade.style.cssText = `position:fixed;inset:0;background:#000;z-index:500;
          opacity:0;transition:opacity 0.25s;pointer-events:none;`;
        document.body.appendChild(fade);
      }
      requestAnimationFrame(() => { fade.style.opacity = "1"; });
    } else if (warpState === "black" && warpTimer <= 0) {
      // Teletransporta — posiciona Mario centralizado na boca do cano de saída
      const PIPE_BW = 60;
      px = warpDest.pipeX + (PIPE_BW - PW) / 2;
      py = warpDest.y || 0;
      pvx = 0; pvy = 0;
      warpState = "exiting";
      warpTimer = 40;
      player.style.transition = "none";
      syncPlayer();
      // Fade out
      const fade = document.getElementById("warpFade");
      if (fade) setTimeout(() => {
        fade.style.opacity = "0";
        setTimeout(() => fade.remove(), 280);
      }, 80);
    } else if (warpState === "exiting" && warpTimer <= 0) {
      warpState = null;
      player.style.transition = "none";
    }
  }

  /* ══════════════════════════════════════════
     DANO NO MARIO — SMB: 1 hit shrink, 2nd = morte
  ══════════════════════════════════════════ */
  function takeDamage() {
    if (pinv > 0 || pdone) return;
    pinv = 140;

    if (pstate === "fire" || pstate === "big") {
      pstate = "small";
      player.style.animation = "marioShrink .3s steps(4) forwards";
      setTimeout(() => player.style.animation = "", 320);
    } else {
      playerDie();
    }
  }

  function playerDie() {
    if (pdone) return;
    pdone = true;
    pvy = 0; pvx = 0; pjumping = false;
    player.style.transition = "none";
    player.style.transform  = "scaleX(1)";

    pLives--;
    localStorage.setItem("marioLives", Math.max(0, pLives));

    setTimeout(() => {
      // Animação de pulo de morte (igual SMB)
      let deadY = py;
      let deadV = 14;
      const deadInterval = setInterval(() => {
        deadV -= 0.65;
        deadY += deadV;
        player.style.bottom = (deadY + GROUND_H) + "px";
        if (deadY < -200) {
          clearInterval(deadInterval);
          setTimeout(() => {
            if (pLives <= 0) {
              showGameOver();
            } else {
              location.reload();
            }
          }, 400);
        }
      }, 16);
    }, 300);
  }

  function showGameOver() {
    localStorage.setItem("marioLives", "3"); // reset vidas
    localStorage.removeItem("totalCoins");
    document.body.innerHTML = `
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');
        body { margin:0; background:#000; display:flex; align-items:center; justify-content:center; height:100vh; }
        .go-wrap {
          font-family:'Press Start 2P', monospace;
          color:#fff;
          text-align:center;
          animation: goFadeIn .5s ease-out;
        }
        @keyframes goFadeIn { from{opacity:0;transform:scale(.8)} to{opacity:1;transform:scale(1)} }
        .go-title {
          font-size: clamp(28px,5vw,52px);
          color: #e52222;
          text-shadow: 4px 4px 0 #800, -2px -2px 0 #800;
          margin-bottom: 48px;
          letter-spacing: 4px;
        }
        .go-btn {
          display:block; width:280px; margin:14px auto;
          padding:16px; font-family:inherit; font-size:13px;
          background:#e52222; color:#fff;
          border:4px solid #fff;
          cursor:pointer;
          box-shadow:4px 4px 0 #800;
          transition:transform .1s, box-shadow .1s;
          letter-spacing:1px;
        }
        .go-btn:hover { transform:translate(2px,2px); box-shadow:2px 2px 0 #800; }
        .go-btn.green { background:#228b22; box-shadow:4px 4px 0 #0a4400; }
        .go-btn.green:hover { box-shadow:2px 2px 0 #0a4400; }
        .go-mario {
          font-size:64px; margin-bottom:24px;
          animation: marioBob .6s ease-in-out infinite alternate;
        }
        @keyframes marioBob { from{transform:translateY(0)} to{transform:translateY(-8px)} }
      </style>
      <div class="go-wrap">
        <div class="go-mario">🍄</div>
        <div class="go-title">GAME OVER</div>
        <button class="go-btn green" onclick="localStorage.setItem('marioLives','3');location.href='fase1-1.html'">
          ▶ CONTINUAR (1-1)
        </button>
        <button class="go-btn" onclick="location.href='index.html'">
          ✕ MENU PRINCIPAL
        </button>
      </div>`;
  }

  /* ══════════════════════════════════════════
     EFEITO DE MORTE DE INIMIGO (SMB: achata e some)
  ══════════════════════════════════════════ */
  function squishAt(x, y) {
    const e = mkEl("div",
      `position:absolute;left:${x}px;bottom:${y+GROUND_H}px;
       width:38px;height:16px;background:#8B1a00;border-radius:50%;
       pointer-events:none;z-index:15;
       animation:squish .32s ease-out forwards;`
    );
    setTimeout(() => e.remove(), 360);
  }

  function killEnemy(list, idx, pts) {
    const e = list[idx];
    squishAt(e.x, e.y);
    showScore(pts || 100, e.x, e.y);
    e.el.remove();
    list.splice(idx, 1);
  }

  /* ══════════════════════════════════════════
     FÍSICA GENÉRICA DE INIMIGO
  ══════════════════════════════════════════ */
  let lavaZones = [];

  function loadLavaZones() {
    lavaZones = [];
    document.querySelectorAll(".lava").forEach(el => {
      const x = parseFloat(el.style.left) || 0;
      const w = parseFloat(el.style.width) || 0;
      if (w > 0) lavaZones.push({ x, w });
    });
  }

  function inLava(ex, ew) {
    for (const z of lavaZones) {
      if (ex + ew > z.x && ex < z.x + z.w) return true;
    }
    return false;
  }

  function stepEnemy(e) {
    e.vy = (e.vy || 0) - G;
    const prevY = e.y;
    e.y += e.vy;

    // Pousa em sólido
    if (e.vy <= 0) {
      for (const s of solids) {
        const sTop = s.y + s.h;
        if (e.x + e.w <= s.x + 1 || e.x >= s.x + s.w - 1) continue;
        if (prevY >= sTop - 2 && e.y <= sTop) {
          e.y = sTop; e.vy = 0; e.onGround = true; break;
        }
      }
    } else {
      e.onGround = false;
    }

    // Caiu no void OU entrou na lava
    if (e.y < -400) return true;
    if (lavaZones.length > 0 && e.y <= 2 && inLava(e.x, e.w)) return true;
    return false;
  }

  // Verifica se há sólido abaixo (para inimigos não caírem da borda)
  function solidExistsBelow(edgeX, ey, ew) {
    for (const s of solids) {
      const sTop = s.y + s.h;
      if (Math.abs(sTop - ey) <= 10 && edgeX > s.x + 2 && edgeX < s.x + s.w - 2) return true;
    }
    return false;
  }

  /* ══════════════════════════════════════════
     FIREBALL DO MARIO
  ══════════════════════════════════════════ */
  let fireballCooldown = 0;

  function shootFireball() {
    if (pstate !== "fire" || fireballCooldown > 0 || fballs.length >= 2) return;
    fireballCooldown = 20; // Máximo 2 fireballs em tela (fiel ao SMB)
    const dir = pface;
    const e = document.createElement("div");
    e.className = "fireball";
    world.appendChild(e);
    fballs.push({
      el: e,
      x:  px + (dir > 0 ? PW : -18),
      y:  py + ph() * 0.4,
      vx: dir * 10,
      vy: 4
    });
  }

  function updateFireballs() {
    if (fireballCooldown > 0) fireballCooldown--;

    for (let i = fballs.length - 1; i >= 0; i--) {
      const f = fballs[i];
      f.vy -= 0.5;
      f.x  += f.vx;
      f.y  += f.vy;

      // Ricochete no chão (igual SMB — não some, quica)
      if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy) * 0.7 + 2.5; }
      if (f.y < -300) { f.el.remove(); fballs.splice(i,1); continue; }

      f.el.style.left   = f.x + "px";
      f.el.style.bottom = (f.y + GROUND_H) + "px";

      const fb = { x:f.x, y:f.y, w:18, h:18 };
      let dead = false;

      // Colisão com sólidos
      for (const s of solids) {
        if (hit(fb, s)) { dead = true; break; }
      }

      if (!dead) for (let j = goombas.length-1; j >= 0; j--) {
        if (hit(fb, goombas[j])) { killEnemy(goombas, j, 200); dead = true; break; }
      }
      if (!dead) for (let j = koopas.length-1; j >= 0; j--) {
        if (hit(fb, koopas[j])) { killEnemy(koopas, j, 200); dead = true; break; }
      }
      if (!dead) for (let j = beetles.length-1; j >= 0; j--) {
        if (hit(fb, beetles[j])) { killEnemy(beetles, j, 200); dead = true; break; }
      }
      if (!dead) for (let j = paratroopas.length-1; j >= 0; j--) {
        if (hit(fb, paratroopas[j])) { killEnemy(paratroopas, j, 200); dead = true; break; }
      }
      if (!dead) for (let j = hammerBros.length-1; j >= 0; j--) {
        if (hit(fb, hammerBros[j])) {
          if (hammerBros[j].hammers) hammerBros[j].hammers.forEach(h => h.el.remove());
          killEnemy(hammerBros, j, 300); dead = true; break;
        }
      }
      if (!dead) for (let j = cheepCheeps.length-1; j >= 0; j--) {
        if (hit(fb, cheepCheeps[j])) { killEnemy(cheepCheeps, j, 200); dead = true; break; }
      }
      if (!dead) for (let j = piranhas.length-1; j >= 0; j--) {
        const p = piranhas[j];
        if (p.phase !== "hidden") {
          const pb = { x:p.pipeX+8, y:p.yCur, w:44, h:68 };
          if (hit(fb, pb)) {
            showScore(200, p.pipeX, p.yCur + 30);
            p.wrap.style.animation = "fallAway .4s ease-out forwards";
            setTimeout(() => p.wrap.remove(), 430);
            piranhas.splice(j,1); dead = true; break;
          }
        }
      }
      if (!dead && boss && hit(fb, { x:boss.x, y:boss.y, w:boss.w, h:boss.h })) {
        hitBoss(); dead = true;
      }

      if (dead || f.x < -40 || f.x > lvl.width + 40) {
        f.el.remove(); fballs.splice(i,1);
      }
    }
  }

  /* ══════════════════════════════════════════
     GOOMBAS
  ══════════════════════════════════════════ */
  function updateGoombas() {
    for (let j = goombas.length-1; j >= 0; j--) {
      const g = goombas[j];
      if (stepEnemy(g)) { g.el.remove(); goombas.splice(j,1); continue; }

      if (g.onGround) {
        g.x += g.vx;
        // Vira nas bordas do mundo
        if (g.x <= 0)              { g.x = 0;              g.vx =  Math.abs(g.vx); }
        if (g.x >= lvl.width-g.w)  { g.x = lvl.width-g.w;  g.vx = -Math.abs(g.vx); }
        // Vira na borda de plataforma
        const edgeX = g.vx > 0 ? g.x+g.w+2 : g.x-2;
        if (!solidExistsBelow(edgeX, g.y, g.w)) g.vx *= -1;
      }

      g.el.style.left   = g.x + "px";
      g.el.style.bottom = (g.y + GROUND_H) + "px";

      // Colisão com Mario
      if (hit(mbox(), g)) {
        const prevPy = py - pvy;
        // Pisou em cima (vetor vindo de cima)
        if (pvy < 0 && prevPy + 2 >= g.y + g.h) {
          stompCombo++;
          const pts = Math.min(100 * Math.pow(2, stompCombo - 1), 1600);
          killEnemy(goombas, j, pts);
          pvy = prunning ? BOUNCE_V_RUN : BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     KOOPA TROOPA
  ══════════════════════════════════════════ */
  function makeKoopaEl(x) {
    const w = document.createElement("div");
    w.className = "koopa-el";
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;width:36px;height:48px;
      background:#3a8a00;border:3px solid #1a4400;border-radius:50% 50% 10% 10%;`;
    const shell = document.createElement("div");
    shell.style.cssText = `position:absolute;bottom:2px;left:2px;right:2px;height:55%;
      background:#4ab000;border-radius:40% 40% 10% 10%;border:2px solid #1a6600;`;
    const eyes = document.createElement("div");
    eyes.style.cssText = `position:absolute;top:8px;left:5px;width:10px;height:10px;
      background:#fff;border-radius:50%;box-shadow:14px 0 0 #fff;`;
    w.appendChild(shell); w.appendChild(eyes);
    world.appendChild(w);
    return w;
  }

  function updateKoopas() {
    for (let j = koopas.length-1; j >= 0; j--) {
      const k = koopas[j];
      if (stepEnemy(k)) { k.el.remove(); koopas.splice(j,1); continue; }

      if (k.shell) {
        k.shellTimer--;
        // Carapaça em movimento
        if (Math.abs(k.shellVx) > 0.3) {
          k.x += k.shellVx;
          // Fricção leve
          k.shellVx *= 0.997;

          if (k.x <= 0)             { k.x = 0;              k.shellVx =  Math.abs(k.shellVx); }
          if (k.x >= lvl.width-k.w) { k.x = lvl.width-k.w;  k.shellVx = -Math.abs(k.shellVx); }

          // Colide com sólidos lateralmente
          for (const s of solids) {
            if (k.y + k.h > s.y && k.y < s.y + s.h) {
              if (k.shellVx > 0 && k.x+k.w > s.x && k.x < s.x) {
                k.shellVx = -Math.abs(k.shellVx); break;
              }
              if (k.shellVx < 0 && k.x < s.x+s.w && k.x+k.w > s.x+s.w) {
                k.shellVx = Math.abs(k.shellVx); break;
              }
            }
          }

          // Carapaça mata goombas e outros koopas
          const kb = { x:k.x, y:k.y, w:k.w, h:k.h };
          for (let ei = goombas.length-1; ei >= 0; ei--) {
            if (hit(kb, goombas[ei])) {
              showScore(100, goombas[ei].x, goombas[ei].y);
              squishAt(goombas[ei].x, goombas[ei].y);
              goombas[ei].el.remove(); goombas.splice(ei,1);
            }
          }

          // Carapaça machuca Mario se em movimento
          if (hit(mbox(), kb)) takeDamage();
        }

        // Ressurge após timer
        if (k.shellTimer <= 0 && Math.abs(k.shellVx) < 0.5) {
          k.shell = false; k.vx = -1.5; k.h = 48;
          k.el.style.height = "48px";
          k.el.style.background = "#3a8a00";
          k.el.style.borderRadius = "50% 50% 10% 10%";
        }

        // Mario pisa na carapaça parada → chuta
        if (!hit(mbox(), { x:k.x, y:k.y, w:k.w, h:k.h })) {
          // ok
        } else {
          const prevPy = py - pvy;
          if (pvy < 0 && prevPy + 2 >= k.y + k.h) {
            if (Math.abs(k.shellVx) < 0.5) {
              // Chutar carapaça parada
              k.shellVx = px < k.x ? 9 : -9;
              showScore(400, k.x, k.y);
            }
            pvy = BOUNCE_V;
          }
        }

      } else {
        // Andando normalmente
        if (k.onGround) {
          k.x += k.vx;
          if (k.x <= 0)             { k.x = 0;              k.vx =  Math.abs(k.vx); }
          if (k.x >= lvl.width-k.w) { k.x = lvl.width-k.w;  k.vx = -Math.abs(k.vx); }
          const edgeX = k.vx > 0 ? k.x+k.w+2 : k.x-2;
          if (!solidExistsBelow(edgeX, k.y, k.w)) k.vx *= -1;
        }

        if (hit(mbox(), { x:k.x, y:k.y, w:k.w, h:k.h })) {
          const prevPy = py - pvy;
          if (pvy < 0 && prevPy + 2 >= k.y + k.h) {
            // Pisar → vira carapaça
            k.shell = true; k.shellVx = 0; k.shellTimer = 300; k.h = 26;
            k.el.style.height = "26px";
            k.el.style.background = "#b8860b";
            k.el.style.borderRadius = "6px";
            pvy = BOUNCE_V;
            showScore(100, k.x, k.y);
          } else {
            takeDamage();
          }
        }
      }

      k.el.style.left   = k.x + "px";
      k.el.style.bottom = (k.y + GROUND_H) + "px";
    }
  }

  /* ══════════════════════════════════════════
     BUZZY BEETLE
  ══════════════════════════════════════════ */
  function makeBeetleEl(x) {
    const w = document.createElement("div");
    w.className = "beetle-el";
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;width:36px;height:32px;
      background:#111155;border:3px solid #000033;border-radius:50% 50% 20% 20%;`;
    const shine = document.createElement("div");
    shine.style.cssText = `position:absolute;top:4px;left:6px;width:12px;height:7px;
      background:rgba(255,255,255,.22);border-radius:50%;`;
    w.appendChild(shine); world.appendChild(w);
    return w;
  }

  function updateBeetles() {
    for (let j = beetles.length-1; j >= 0; j--) {
      const b = beetles[j];
      if (stepEnemy(b)) { b.el.remove(); beetles.splice(j,1); continue; }

      if (b.stomped) {
        b.stompTimer--;
        if (b.stompTimer <= 0) {
          b.stomped = false; b.h = 32;
          b.el.style.height = "32px";
          b.el.style.background = "#111155";
        }
      }

      if (!b.stomped && b.onGround) {
        b.x += b.vx;
        if (b.x <= 0)             { b.x = 0;              b.vx =  Math.abs(b.vx); }
        if (b.x >= lvl.width-b.w) { b.x = lvl.width-b.w;  b.vx = -Math.abs(b.vx); }
        const edgeX = b.vx > 0 ? b.x+b.w+2 : b.x-2;
        if (!solidExistsBelow(edgeX, b.y, b.w)) b.vx *= -1;
      }

      b.el.style.left   = b.x + "px";
      b.el.style.bottom = (b.y + GROUND_H) + "px";

      if (hit(mbox(), { x:b.x, y:b.y, w:b.w, h:b.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= b.y + b.h) {
          if (!b.stomped) {
            b.stomped = true; b.stompTimer = 280; b.h = 16;
            b.el.style.height = "16px";
            b.el.style.background = "#000033";
            pvy = BOUNCE_V;
            showScore(100, b.x, b.y);
          } else {
            // Segundo pisão → morre
            showScore(200, b.x, b.y);
            squishAt(b.x, b.y);
            b.el.remove(); beetles.splice(j,1);
            pvy = BOUNCE_V;
          }
        } else {
          if (!b.stomped) takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     RED BEEZO — Inimigo voador que sobe/desce
  ══════════════════════════════════════════ */
  function makeBeezoEl(x, y) {
    const w = document.createElement("div");
    w.style.cssText = `left:${x}px;bottom:${y+GROUND_H}px;position:absolute;
      width:28px;height:28px;background:#e02020;border:2px solid #800;
      border-radius:50%;box-sizing:border-box;`;
    const wing1 = document.createElement("div");
    wing1.style.cssText = `position:absolute;top:2px;left:-8px;width:8px;height:8px;
      background:#e02020;border-radius:50%;`;
    const wing2 = document.createElement("div");
    wing2.style.cssText = `position:absolute;top:2px;right:-8px;width:8px;height:8px;
      background:#e02020;border-radius:50%;`;
    w.appendChild(wing1); w.appendChild(wing2); world.appendChild(w);
    return w;
  }

  function updateBeezos() {
    for (let j = beezos.length-1; j >= 0; j--) {
      const b = beezos[j];
      // Padrão de movimento: sobe e desce suavemente
      b.waveTime = (b.waveTime || 0) + 1;
      b.vy = Math.sin(b.waveTime * 0.05) * 2;
      b.y += b.vy;
      b.x += b.vx;

      // Limites
      if (b.x <= 0 || b.x >= lvl.width - b.w) b.vx *= -1;
      if (b.y < -100) { b.el.remove(); beezos.splice(j,1); continue; }

      b.el.style.left   = b.x + "px";
      b.el.style.bottom = (b.y + GROUND_H) + "px";

      // Colisão com Mario
      if (hit(mbox(), { x:b.x, y:b.y, w:b.w, h:b.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= b.y + b.h) {
          stompCombo++;
          const pts = Math.min(100 * Math.pow(2, stompCombo - 1), 1600);
          killEnemy(beezos, j, pts);
          pvy = prunning ? BOUNCE_V_RUN : BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     SHYGUY — Inimigo que anda
  ══════════════════════════════════════════ */
  function makeShyguyEl(x, color) {
    const w = document.createElement("div");
    const bgColor = color === "pink" ? "#ff69b4" : "#e02020";
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;position:absolute;
      width:32px;height:40px;background:${bgColor};border:2px solid #800;
      border-radius:3px;box-sizing:border-box;`;
    // Máscara
    const mask = document.createElement("div");
    mask.style.cssText = `position:absolute;top:8px;left:4px;width:24px;height:20px;
      background:#fff;border-radius:50%;border:2px solid #000;`;
    const eye = document.createElement("div");
    eye.style.cssText = `position:absolute;top:6px;left:4px;width:4px;height:4px;
      background:#000;border-radius:50%;box-shadow:12px 0 0 #000;`;
    mask.appendChild(eye);
    w.appendChild(mask); world.appendChild(w);
    return w;
  }

  function updateShyguys() {
    for (let j = shyguys.length-1; j >= 0; j--) {
      const s = shyguys[j];
      if (stepEnemy(s)) { s.el.remove(); shyguys.splice(j,1); continue; }

      if (s.onGround) {
        s.x += s.vx;
        if (s.x <= 0)             { s.x = 0;              s.vx =  Math.abs(s.vx); }
        if (s.x >= lvl.width-s.w) { s.x = lvl.width-s.w;  s.vx = -Math.abs(s.vx); }
        const edgeX = s.vx > 0 ? s.x+s.w+2 : s.x-2;
        if (!solidExistsBelow(edgeX, s.y, s.w)) s.vx *= -1;
      }

      s.el.style.left   = s.x + "px";
      s.el.style.bottom = (s.y + GROUND_H) + "px";

      if (hit(mbox(), { x:s.x, y:s.y, w:s.w, h:s.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= s.y + s.h) {
          stompCombo++;
          const pts = Math.min(100 * Math.pow(2, stompCombo - 1), 1600);
          killEnemy(shyguys, j, pts);
          pvy = prunning ? BOUNCE_V_RUN : BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     NINJI — Inimigo que pula
  ══════════════════════════════════════════ */
  function makeNinjiEl(x) {
    const w = document.createElement("div");
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;position:absolute;
      width:24px;height:32px;background:#333;border:2px solid #000;
      border-radius:2px;box-sizing:border-box;`;
    const eye = document.createElement("div");
    eye.style.cssText = `position:absolute;top:6px;left:6px;width:4px;height:4px;
      background:#fff;border-radius:50%;box-shadow:6px 0 0 #fff;`;
    w.appendChild(eye); world.appendChild(w);
    return w;
  }

  function updateNinjis() {
    for (let j = ninjis.length-1; j >= 0; j--) {
      const n = ninjis[j];
      if (stepEnemy(n)) { n.el.remove(); ninjis.splice(j,1); continue; }

      if (n.onGround) {
        n.x += n.vx;
        if (n.x <= 0)             { n.x = 0;              n.vx =  Math.abs(n.vx); }
        if (n.x >= lvl.width-n.w) { n.x = lvl.width-n.w;  n.vx = -Math.abs(n.vx); }

        // Pula periodicamente
        n.jumpTimer = (n.jumpTimer || 0) + 1;
        if (n.jumpTimer >= 80) { n.vy = 11; n.jumpTimer = 0; }
      }

      n.el.style.left   = n.x + "px";
      n.el.style.bottom = (n.y + GROUND_H) + "px";

      if (hit(mbox(), { x:n.x, y:n.y, w:n.w, h:n.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= n.y + n.h) {
          stompCombo++;
          const pts = Math.min(100 * Math.pow(2, stompCombo - 1), 1600);
          killEnemy(ninjis, j, pts);
          pvy = prunning ? BOUNCE_V_RUN : BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     POKEY — Cacto segmentado (imune a pisão)
  ══════════════════════════════════════════ */
  function makePokeySg(x) {
    const segments = 3;
    const els = [];
    for (let i = 0; i < segments; i++) {
      const seg = document.createElement("div");
      seg.style.cssText = `position:absolute;left:${x}px;bottom:${GROUND_H + i*20}px;
        width:20px;height:20px;background:#8B6914;border:2px solid #654321;
        border-radius:2px;box-sizing:border-box;`;
      // Espinhos
      const spine = document.createElement("div");
      spine.style.cssText = `position:absolute;top:-4px;left:6px;width:3px;height:6px;
        background:#8B6914;border-radius:50%;`;
      seg.appendChild(spine);
      world.appendChild(seg);
      els.push(seg);
    }
    return els;
  }

  function updatePokeys() {
    for (let j = pokeys.length-1; j >= 0; j--) {
      const p = pokeys[j];
      if (p.y < -300) {
        p.els.forEach(e => e.remove());
        pokeys.splice(j,1);
        continue;
      }

      if (p.onGround) {
        p.x += p.vx;
        if (p.x <= 0)             { p.x = 0;              p.vx =  Math.abs(p.vx); }
        if (p.x >= lvl.width-p.w) { p.x = lvl.width-p.w;  p.vx = -Math.abs(p.vx); }
        const edgeX = p.vx > 0 ? p.x+p.w+2 : p.x-2;
        if (!solidExistsBelow(edgeX, p.y, p.w)) p.vx *= -1;
      }

      p.vy -= G;
      p.y += p.vy;
      if (p.vy <= 0) {
        for (const s of solids) {
          if (p.x+p.w > s.x && p.x < s.x+s.w && p.y <= s.y+s.h) {
            p.y = s.y+s.h; p.vy = 0; p.onGround = true; break;
          }
        }
      }

      // Renderiza segmentos
      for (let i = 0; i < p.els.length; i++) {
        p.els[i].style.left   = (p.x) + "px";
        p.els[i].style.bottom = (p.y - i*20 + GROUND_H) + "px";
      }

      // Colisão com Mario — IMUNE a pisão (só mach dano)
      if (hit(mbox(), { x:p.x, y:p.y, w:p.w, h:p.h })) {
        takeDamage(); // Sempre mach dano, nunca pode pisar
      }
    }
  }

  /* ══════════════════════════════════════════
     PANSER — Atira chamas para cima
  ══════════════════════════════════════════ */
  function makePanserEl(x) {
    const w = document.createElement("div");
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;position:absolute;
      width:28px;height:36px;background:#8B4513;border:2px solid #654321;
      border-radius:2px;box-sizing:border-box;`;
    const mouth = document.createElement("div");
    mouth.style.cssText = `position:absolute;top:2px;left:8px;width:12px;height:8px;
      background:#ff6600;border:1px solid #ff3300;border-radius:50%;`;
    w.appendChild(mouth); world.appendChild(w);
    return w;
  }

  function updatePansers() {
    for (let j = pansers.length-1; j >= 0; j--) {
      const p = pansers[j];
      p.fireTimer = (p.fireTimer || 0) + 1;
      if (p.fireTimer >= 140) {
        p.fireTimer = 0;
        // Atira chama para cima
        const flm = document.createElement("div");
        flm.style.cssText = `position:absolute;left:${p.x+10}px;bottom:${GROUND_H+50}px;
          width:14px;height:14px;background:radial-gradient(circle,#fff,#ff6600);
          border:1px solid #ff3300;border-radius:50%;z-index:8;
          animation:panserFlame 1.2s ease-out forwards;pointer-events:none;`;
        world.appendChild(flm);
        pansersFlames.push({ el:flm, x:p.x+10, y:50, vy:8 });
        setTimeout(() => flm.remove(), 1300);
      }

      p.el.style.left = p.x + "px";
    }
  }

  let pansersFlames = [];
  function updatePansersFlames() {
    for (let i = pansersFlames.length-1; i >= 0; i--) {
      const f = pansersFlames[i];
      f.vy -= 0.3;
      f.y += f.vy;
      if (f.y > 300) { f.el.remove(); pansersFlames.splice(i,1); continue; }
      f.el.style.bottom = (f.y + GROUND_H) + "px";
      if (hit(mbox(), { x:f.x-7, y:f.y-7, w:14, h:14 })) {
        takeDamage(); f.el.remove(); pansersFlames.splice(i,1);
      }
    }
  }
  function makePiranhaEl(pipeX) {
    const wrap = document.createElement("div");
    wrap.className = "piranha-wrap";
    wrap.style.cssText = `
      left:${pipeX+11}px; bottom:${GROUND_H+50}px;
      width:38px; height:42px;
      display:none; overflow:visible; z-index:6;
    `;
    const stem = document.createElement("div");
    stem.style.cssText = `
      position:absolute; bottom:0; left:8px;
      width:22px; height:42px;
      background:#228B22; border:3px solid #145214; border-radius:4px;
    `;
    const head = document.createElement("div");
    head.style.cssText = `
      position:absolute; top:-24px; left:-5px;
      width:48px; height:28px;
      background:#cc2020; border:3px solid #700;
      border-radius:50% 50% 10% 10%;
    `;
    const teeth = document.createElement("div");
    teeth.style.cssText = `position:absolute;bottom:2px;left:5px;
      font-size:11px;color:#fff;letter-spacing:3px;font-weight:bold;`;
    teeth.textContent = "▲▲▲";
    head.appendChild(teeth);
    wrap.appendChild(stem); wrap.appendChild(head);
    world.appendChild(wrap);
    return { wrap, head };
  }

  function updatePiranhas() {
    for (let i = piranhas.length-1; i >= 0; i--) {
      const p = piranhas[i];
      // SMB original: piranha NÃO sobe se Mario estiver em cima do pipe
      const marioClose = Math.abs(px - p.pipeX) < 72;
      p.timer--;

      if (p.phase === "hidden") {
        if (p.timer <= 0 && !marioClose) {
          p.phase = "rising"; p.yCur = -42;
          p.wrap.style.display = "";
        }
      } else if (p.phase === "rising") {
        p.yCur = Math.min(p.yCur + 1.8, 44);
        p.wrap.style.bottom = (GROUND_H + 50 + p.yCur) + "px";
        if (p.yCur >= 44) { p.phase = "out"; p.timer = 80; }
      } else if (p.phase === "out") {
        if (p.timer <= 0) p.phase = "falling";
      } else if (p.phase === "falling") {
        p.yCur = Math.max(p.yCur - 1.8, -42);
        p.wrap.style.bottom = (GROUND_H + 50 + p.yCur) + "px";
        if (p.yCur <= -42) {
          p.phase = "hidden";
          p.timer = 55 + (Math.random() * 45 | 0);
          p.wrap.style.display = "none";
        }
      }

      // Hitbox
      if (p.phase !== "hidden") {
        const pb = { x:p.pipeX+6, y:p.yCur+20, w:46, h:52 };
        if (hit(mbox(), pb)) takeDamage();

        // Stompo na cabeça
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= pb.y + pb.h && hit({ x:px, y:py, w:PW, h:4 }, pb)) {
          showScore(200, p.pipeX, p.yCur + 30);
          p.wrap.style.animation = "fallAway .4s ease-out forwards";
          setTimeout(() => p.wrap.remove(), 430);
          piranhas.splice(i,1); pvy = BOUNCE_V;
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     BOWSER — Comportamento fiel ao NES
  ══════════════════════════════════════════ */
  function makeBossEl(x) {
    const wrap = document.createElement("div");
    wrap.className = "boss";
    wrap.style.left   = x + "px";
    wrap.style.bottom = GROUND_H + "px";

    const hpBar = document.createElement("div");
    hpBar.style.cssText = `position:absolute;top:-22px;left:0;right:0;
      height:10px;background:#400;border:2px solid #000;border-radius:5px;overflow:hidden;`;
    const hpFill = document.createElement("div");
    hpFill.id = "bossHpFill";
    hpFill.style.cssText = "height:100%;width:100%;background:#e00;transition:width .2s;";
    hpBar.appendChild(hpFill);
    wrap.appendChild(hpBar);
    world.appendChild(wrap);
    return wrap;
  }

  function spawnBossFire() {
    if (!boss) return;
    const dx  = (px + PW/2) - (boss.x + boss.w/2);
    const spd = 6.5;
    const vx  = dx > 0 ? spd : -spd;
    const e   = document.createElement("div");
    e.style.cssText = `position:absolute;width:24px;height:24px;
      background:radial-gradient(circle at 40% 35%,#fff,#ff5500);
      border:2px solid #ff2200;border-radius:50%;
      box-shadow:0 0 10px #ff6600;z-index:9;`;
    world.appendChild(e);
    bfires.push({ el:e, x:boss.x+(vx>0?boss.w:-24), y:boss.y+30, vx, vy:2 });
  }

  function updateBossFires() {
    for (let i = bfires.length-1; i >= 0; i--) {
      const f = bfires[i];
      f.vy -= 0.15; f.x += f.vx; f.y += f.vy;
      if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy)*0.6 + 1.5; }
      if (f.y < -300) { f.el.remove(); bfires.splice(i,1); continue; }
      f.el.style.left   = f.x + "px";
      f.el.style.bottom = (f.y + GROUND_H) + "px";
      if (hit({ x:f.x, y:f.y, w:24, h:24 }, mbox())) {
        takeDamage(); f.el.remove(); bfires.splice(i,1); continue;
      }
      if (f.x < -40 || f.x > lvl.width+40) { f.el.remove(); bfires.splice(i,1); }
    }
  }

  function hitBoss() {
    if (!boss || boss.invTimer > 0) return;
    boss.hp--;
    boss.invTimer = 45;
    boss.el.style.filter = "brightness(5) saturate(0)";
    setTimeout(() => { if (boss) boss.el.style.filter = ""; }, 230);
    const fill = document.getElementById("bossHpFill");
    if (fill) fill.style.width = Math.max(0, boss.hp / boss.maxHp * 100) + "%";
    if (boss.hp <= boss.maxHp / 2) boss.enraged = true;
    if (boss.hp <= 0) {
      // Explosão
      for (let i = 0; i < 14; i++) {
        const ex = document.createElement("div");
        ex.style.cssText = `position:absolute;
          left:${boss.x + Math.random()*80}px;
          bottom:${boss.y + GROUND_H + Math.random()*80}px;
          width:${10+Math.random()*26|0}px;height:${10+Math.random()*26|0}px;
          background:radial-gradient(circle,#fff,#ff8800,#ff0000);
          border-radius:50%;pointer-events:none;
          animation:squish .55s ease-out forwards;`;
        world.appendChild(ex);
        setTimeout(() => ex.remove(), 580);
      }
      boss.el.remove(); boss = null;
      bfires.forEach(f => f.el.remove()); bfires.length = 0;
      showScore(5000, px, py + 40);
    }
  }

  function updateBoss() {
    if (!boss) return;
    if (boss.invTimer > 0) boss.invTimer--;

    const spd    = boss.enraged ? 2.8 : 1.8;
    const jForce = boss.enraged ? 14  : 11;
    const fRate  = boss.enraged ? 65  : 120;

    boss.vy -= G * 0.7;
    boss.y  += boss.vy;
    if (boss.y <= 0) { boss.y = 0; boss.vy = 0; boss.jumping = false; }

    const dirToMario = px < boss.x ? -1 : 1;
    boss.x += dirToMario * spd * 0.5;
    if (boss.x < boss.arenaL) boss.x = boss.arenaL;
    if (boss.x > boss.arenaR) boss.x = boss.arenaR;

    boss.jumpTimer++;
    const jumpInterval = boss.enraged ? 80 : 130;
    if (boss.jumpTimer >= jumpInterval && !boss.jumping) {
      boss.jumpTimer = 0; boss.vy = jForce; boss.jumping = true;
    }

    boss.fireTimer++;
    if (boss.fireTimer >= fRate) {
      boss.fireTimer = 0;
      spawnBossFire();
      if (boss.enraged) setTimeout(() => { if (boss) spawnBossFire(); }, 260);
    }

    boss.el.style.left   = boss.x + "px";
    boss.el.style.bottom = (boss.y + GROUND_H) + "px";

    if (hit(mbox(), { x:boss.x, y:boss.y, w:boss.w, h:boss.h })) {
      const prevPy = py - pvy;
      if (pvy < 0 && prevPy + 2 >= boss.y + boss.h) {
        hitBoss(); pvy = JUMP_V_WALK;
      } else {
        takeDamage();
      }
    }
  }

  /* ══════════════════════════════════════════
     PARTÍCULAS
  ══════════════════════════════════════════ */
  let particleCanvas = null;
  let pCtx = null;

  function initParticleCanvas() {
    particleCanvas = document.createElement("canvas");
    particleCanvas.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:200;`;
    particleCanvas.width  = SCREEN_W;
    particleCanvas.height = SCREEN_H;
    document.body.appendChild(particleCanvas);
    pCtx = particleCanvas.getContext("2d");
  }

  function updateParticles() {
    if (!pCtx) return;
    pCtx.clearRect(0, 0, SCREEN_W, SCREEN_H);
    for (let i = particles.length-1; i >= 0; i--) {
      const p = particles[i];
      p.x  += p.vx; p.y  -= p.vy; p.vy -= 0.15; p.life--;
      if (p.life <= 0) { particles.splice(i,1); continue; }
      const camX = Math.max(0, Math.min(px - SCREEN_W/3, lvl.width - SCREEN_W));
      const sx = p.x - camX;
      const sy = SCREEN_H - (p.y + GROUND_H);
      pCtx.globalAlpha = p.life / 30;
      pCtx.fillStyle   = p.color || "#fff";
      pCtx.fillRect(sx - 3, sy - 3, 6, 6);
    }
    pCtx.globalAlpha = 1;
  }

  /* ══════════════════════════════════════════
     VITÓRIA
  ══════════════════════════════════════════ */
  function checkWin() {
    if (pdone) return;
    const allDead =
      goombas.length === 0 &&
      koopas.length === 0 &&
      beetles.length === 0 &&
      piranhas.length === 0 &&
      !boss;

    if (allDead) {
      pdone = true;
      const saved = parseInt(localStorage.getItem("totalCoins") || "0");
      localStorage.setItem("totalCoins", saved + pcoins);
      localStorage.setItem("marioLives", pLives);

      // Overlay de vitória estilo SMB
      const overlay = document.createElement("div");
      overlay.style.cssText = `
        position:fixed;inset:0;background:rgba(0,0,0,.7);
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        font-family:'Courier New',monospace;color:#fff;z-index:999;
        animation:none;
      `;
      overlay.innerHTML = `
        <div style="font-size:28px;text-shadow:2px 2px 0 #f90;margin-bottom:16px;">
          ★ FASE ${lvl.id} CLEAR! ★
        </div>
        <div style="font-size:16px;color:#ffd700;margin-bottom:8px;">
          MOEDAS: ${pcoins}
        </div>
        <div style="font-size:16px;color:#ffd700;margin-bottom:24px;">
          PONTOS: ${pScore}
        </div>
        <div style="font-size:11px;color:#aaa;">Carregando próxima fase...</div>
      `;
      document.body.appendChild(overlay);

      setTimeout(() => {
        if (lvl.nextLevel) window.location.href = lvl.nextLevel;
        else {
          overlay.innerHTML = `
            <div style="font-size:26px;text-shadow:2px 2px 0 #f90;margin-bottom:16px;">
              🎉 VOCÊ ZEROU! 🎉
            </div>
            <div style="font-size:14px;color:#ffd700;margin-bottom:8px;">PONTOS: ${pScore}</div>
            <button onclick="location.href='index.html'"
              style="margin-top:20px;padding:14px 36px;font-size:16px;background:#e52222;
                     color:#fff;border:4px solid #fff;cursor:pointer;font-family:inherit;">
              MENU
            </button>`;
        }
      }, 2500);
    }
  }

  /* ══════════════════════════════════════════
     KOOPA PARATROOPA — Tartaruga alada
  ══════════════════════════════════════════ */
  function makeParatroopaEl(x, color) {
    const clr = color === "red" ? "#cc2200" : "#3a8a00";
    const brd = color === "red" ? "#880000" : "#1a4400";
    const w = document.createElement("div");
    w.className = "koopa-el";
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;width:36px;height:48px;
      background:${clr};border:3px solid ${brd};border-radius:50% 50% 10% 10%;position:absolute;`;
    // Asas
    const wL = document.createElement("div");
    wL.style.cssText = `position:absolute;top:8px;left:-12px;width:14px;height:22px;
      background:#ffe040;border:2px solid #a08000;border-radius:50% 0 50% 50%;`;
    const wR = document.createElement("div");
    wR.style.cssText = `position:absolute;top:8px;right:-12px;width:14px;height:22px;
      background:#ffe040;border:2px solid #a08000;border-radius:0 50% 50% 50%;`;
    const eyes = document.createElement("div");
    eyes.style.cssText = `position:absolute;top:8px;left:5px;width:10px;height:10px;
      background:#fff;border-radius:50%;box-shadow:14px 0 0 #fff;`;
    w.appendChild(wL); w.appendChild(wR); w.appendChild(eyes);
    world.appendChild(w);
    return w;
  }

  function updateParatroopas() {
    for (let j = paratroopas.length-1; j >= 0; j--) {
      const p = paratroopas[j];
      if (p.grounded) {
        // Grounded after stomp — behaves like regular koopa
        if (stepEnemy(p)) { p.el.remove(); paratroopas.splice(j,1); continue; }
        if (p.onGround) {
          p.x += p.vx;
          if (p.x <= 0)             { p.x = 0;              p.vx =  Math.abs(p.vx); }
          if (p.x >= lvl.width-p.w) { p.x = lvl.width-p.w;  p.vx = -Math.abs(p.vx); }
        }
      } else {
        // Flying — bounces vertically
        p.jumpTimer = (p.jumpTimer||0) + 1;
        p.vy -= G * 0.5;
        p.y += p.vy;
        if (p.y <= (p.baseY||0)) {
          p.y = p.baseY||0; p.vy = p.jumpForce||8;
        }
        if (p.color === "red") {
          // Red: stays in horizontal range, reverses
          p.x += p.vx;
          if (p.x <= (p.minX||0))   { p.x = p.minX||0;   p.vx =  Math.abs(p.vx); }
          if (p.x >= (p.maxX||lvl.width)) { p.x = p.maxX||lvl.width; p.vx = -Math.abs(p.vx); }
        } else {
          p.x += p.vx;
          if (p.x <= 0 || p.x >= lvl.width-p.w) p.vx *= -1;
        }
      }

      if (p.y < -400) { p.el.remove(); paratroopas.splice(j,1); continue; }

      p.el.style.left   = p.x + "px";
      p.el.style.bottom = (p.y + GROUND_H) + "px";

      if (hit(mbox(), { x:p.x, y:p.y, w:p.w, h:p.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= p.y + p.h) {
          if (!p.grounded) {
            // First stomp: grounds it, removes wings
            p.grounded = true;
            p.vy = 0; p.y = p.baseY || 0;
            p.el.style.background = "#3a8a00";
            // Remove wing children
            const wings = p.el.querySelectorAll("div");
            if (wings.length >= 2) { wings[0].remove(); wings[1].remove(); }
            pvy = BOUNCE_V;
            showScore(100, p.x, p.y);
          } else {
            // Second stomp on grounded: shell
            p.shell = true; p.shellVx = 0; p.shellTimer = 300; p.h = 26;
            p.el.style.height = "26px";
            p.el.style.background = "#b8860b";
            p.el.style.borderRadius = "6px";
            pvy = BOUNCE_V; showScore(400, p.x, p.y);
          }
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     HAMMER BROS — Atiram martelos
  ══════════════════════════════════════════ */
  function makeHammerBroEl(x) {
    const w = document.createElement("div");
    w.style.cssText = `left:${x}px;bottom:${GROUND_H}px;position:absolute;
      width:36px;height:48px;background:#3a8a00;border:3px solid #1a4400;
      border-radius:50% 50% 10% 10%;box-sizing:border-box;`;
    const hat = document.createElement("div");
    hat.style.cssText = `position:absolute;top:-10px;left:-4px;width:44px;height:14px;
      background:#e02020;border:2px solid #800;border-radius:4px;`;
    const eyes = document.createElement("div");
    eyes.style.cssText = `position:absolute;top:10px;left:5px;width:8px;height:8px;
      background:#fff;border-radius:50%;box-shadow:14px 0 0 #fff;`;
    w.appendChild(hat); w.appendChild(eyes);
    world.appendChild(w);
    return w;
  }

  function makeHammerEl(x, y) {
    const h = document.createElement("div");
    h.style.cssText = `position:absolute;left:${x}px;bottom:${y+GROUND_H}px;
      width:20px;height:24px;background:#8B4513;border:2px solid #5a2d0c;
      border-radius:4px 4px 2px 2px;z-index:8;`;
    world.appendChild(h);
    return h;
  }

  function updateHammerBros() {
    for (let j = hammerBros.length-1; j >= 0; j--) {
      const hb = hammerBros[j];
      if (hb.y < -400) { hb.el.remove(); hammerBros.splice(j,1); continue; }

      // Vertical bounce
      hb.vy -= G * 0.6;
      hb.y  += hb.vy;
      if (hb.y <= (hb.baseY||0)) { hb.y = hb.baseY||0; hb.vy = 0; }

      // Horizontal patrol
      hb.patTimer = (hb.patTimer||0) + 1;
      if (hb.patTimer >= 80) {
        hb.patTimer = 0; hb.vx *= -1;
        if (hb.y <= (hb.baseY||0)) hb.vy = 9; // jump
      }
      hb.x += hb.vx;
      if (hb.x < (hb.minX||0))        { hb.x = hb.minX||0;        hb.vx =  Math.abs(hb.vx); }
      if (hb.x > (hb.maxX||lvl.width)) { hb.x = hb.maxX||lvl.width; hb.vx = -Math.abs(hb.vx); }

      // Throw hammer
      hb.fireTimer = (hb.fireTimer||0) + 1;
      if (hb.fireTimer >= 90) {
        hb.fireTimer = 0;
        const dir = px > hb.x ? 1 : -1;
        const hEl = makeHammerEl(hb.x + 8, hb.y + 48);
        hb.hammers = hb.hammers || [];
        hb.hammers.push({ el:hEl, x:hb.x+8, y:hb.y+48, vx:dir*5, vy:10 });
      }

      // Update flying hammers
      hb.hammers = hb.hammers || [];
      for (let hi = hb.hammers.length-1; hi >= 0; hi--) {
        const h = hb.hammers[hi];
        h.vy -= G;
        h.x += h.vx; h.y += h.vy;
        h.el.style.left   = h.x + "px";
        h.el.style.bottom = (h.y + GROUND_H) + "px";
        h.el.style.transform = `rotate(${h.x % 360}deg)`;
        if (h.y < -200 || h.x < -60 || h.x > lvl.width+60) {
          h.el.remove(); hb.hammers.splice(hi,1); continue;
        }
        if (hit(mbox(), { x:h.x, y:h.y, w:20, h:24 })) {
          takeDamage(); h.el.remove(); hb.hammers.splice(hi,1);
        }
      }

      hb.el.style.left   = hb.x + "px";
      hb.el.style.bottom = (hb.y + GROUND_H) + "px";

      if (hit(mbox(), { x:hb.x, y:hb.y, w:hb.w, h:hb.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= hb.y + hb.h) {
          stompCombo++;
          const pts = Math.min(200 * Math.pow(2, stompCombo-1), 3200);
          showScore(pts, hb.x, hb.y);
          squishAt(hb.x, hb.y);
          if (hb.hammers) hb.hammers.forEach(h => h.el.remove());
          hb.el.remove(); hammerBros.splice(j,1);
          pvy = prunning ? BOUNCE_V_RUN : BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     CHEEP-CHEEP — Peixe que pula da água/ar
  ══════════════════════════════════════════ */
  function makeCheepCheepEl(x, y, color) {
    const clr = color === "gray" ? "#888" : "#e02020";
    const brd = color === "gray" ? "#444" : "#800";
    const w = document.createElement("div");
    w.style.cssText = `left:${x}px;bottom:${y+GROUND_H}px;position:absolute;
      width:32px;height:22px;background:${clr};border:2px solid ${brd};
      border-radius:50% 50% 50% 50% / 60% 60% 40% 40%;box-sizing:border-box;`;
    // Tail
    const tail = document.createElement("div");
    tail.style.cssText = `position:absolute;right:-10px;top:4px;
      width:12px;height:14px;background:${clr};border:2px solid ${brd};
      border-radius:0 50% 50% 0;`;
    const eye = document.createElement("div");
    eye.style.cssText = `position:absolute;top:4px;left:6px;width:6px;height:6px;
      background:#fff;border-radius:50%;border:1px solid #000;`;
    w.appendChild(tail); w.appendChild(eye);
    world.appendChild(w);
    return w;
  }

  function updateCheepCheeps() {
    for (let j = cheepCheeps.length-1; j >= 0; j--) {
      const c = cheepCheeps[j];
      c.vy -= G;
      c.y  += c.vy;
      c.x  += c.vx;
      if (c.x <= 0 || c.x >= lvl.width-c.w) c.vx *= -1;
      // Bounces off ground
      if (c.y <= 0) { c.y = 0; c.vy = c.jumpV || 10; }
      if (c.y < -400) { c.el.remove(); cheepCheeps.splice(j,1); continue; }
      c.el.style.left   = c.x + "px";
      c.el.style.bottom = (c.y + GROUND_H) + "px";
      if (hit(mbox(), { x:c.x, y:c.y, w:c.w, h:c.h })) {
        const prevPy = py - pvy;
        if (pvy < 0 && prevPy + 2 >= c.y + c.h) {
          stompCombo++;
          const pts = Math.min(100 * Math.pow(2, stompCombo-1), 1600);
          killEnemy(cheepCheeps, j, pts);
          pvy = BOUNCE_V;
        } else {
          takeDamage();
        }
      }
    }
  }

  /* ══════════════════════════════════════════
     FIRE-BAR — Barra de fogo giratória
  ══════════════════════════════════════════ */
  function makeFireBarEl(x, y, len) {
    const container = document.createElement("div");
    container.style.cssText = `position:absolute;left:${x}px;bottom:${y+GROUND_H}px;
      width:0;height:0;z-index:8;`;
    const balls = [];
    for (let i = 1; i <= (len||5); i++) {
      const b = document.createElement("div");
      b.style.cssText = `position:absolute;width:12px;height:12px;
        background:radial-gradient(circle,#fff,#ff6600);border:1px solid #ff2200;
        border-radius:50%;margin-left:-6px;margin-top:-6px;`;
      container.appendChild(b);
      balls.push(b);
    }
    world.appendChild(container);
    return { el:container, balls };
  }

  function updateFireBars() {
    for (let j = fireBars.length-1; j >= 0; j--) {
      const fb = fireBars[j];
      fb.angle = (fb.angle||0) + (fb.speed||0.04);
      const len = fb.balls.length;
      for (let i = 0; i < len; i++) {
        const dist = (i+1) * 16;
        const bx = Math.cos(fb.angle) * dist;
        const by = Math.sin(fb.angle) * dist;
        fb.balls[i].style.left = bx + "px";
        fb.balls[i].style.top  = (-by) + "px";
        const worldX = fb.cx + bx - 6;
        const worldY = fb.cy + by - 6;
        if (hit(mbox(), { x:worldX, y:worldY, w:12, h:12 })) takeDamage();
      }
    }
  }

  /* ══════════════════════════════════════════
     PODOBOO — Bola de fogo que pula
  ══════════════════════════════════════════ */
  function makePodobooEl(x, y) {
    const e = document.createElement("div");
    e.style.cssText = `position:absolute;left:${x}px;bottom:${y+GROUND_H}px;
      width:20px;height:20px;
      background:radial-gradient(circle at 40% 30%,#fff,#ff8800,#ff3300);
      border:2px solid #ff2200;border-radius:50%;z-index:8;
      box-shadow:0 0 8px #ff6600;`;
    world.appendChild(e);
    return e;
  }

  function updatePodoboos() {
    for (let j = podoboos.length-1; j >= 0; j--) {
      const p = podoboos[j];
      p.timer = (p.timer||0) + 1;
      if (p.phase === "waiting") {
        if (p.timer >= (p.delay||60)) { p.timer = 0; p.phase = "jumping"; p.vy = p.jumpV||14; }
        continue;
      }
      p.vy -= G;
      p.y  += p.vy;
      if (p.y <= (p.baseY||0)) {
        p.y = p.baseY||0; p.vy = 0; p.phase = "waiting"; p.timer = 0;
      }
      p.el.style.left   = p.x + "px";
      p.el.style.bottom = (p.y + GROUND_H) + "px";
      if (hit(mbox(), { x:p.x, y:p.y, w:20, h:20 })) takeDamage();
    }
  }

  /* ══════════════════════════════════════════
     CARREGA NÍVEL
  ══════════════════════════════════════════ */
  function loadLevel() {
    world.innerHTML = "";
    world.appendChild(player);
    world.style.width = lvl.width + "px";
    solids = []; blockObjs = []; luckyObjs = []; coinObjs = [];
    goombas = []; koopas = []; beetles = []; piranhas = [];
    fballs = []; bfires = []; boss = null; pdone = false;
    particles = []; mushrooms = []; flowers = []; pipeObjs = [];
    beezos = []; shyguys = []; ninjis = []; pokeys = []; pansers = [];
    pansersFlames = [];
    paratroopas = []; hammerBros = []; cheepCheeps = []; fireBars = []; podoboos = [];
    warpState = null; warpDest = null; camX = 0; stompCombo = 0;

    // CHÃO
    (lvl.ground || []).forEach(g => {
      mkEl("div",
        `position:absolute;left:${g.x}px;bottom:0;width:${g.w}px;height:${GROUND_H}px;` +
        `background:#3a9a3a;border-top:4px solid #1a5a1a;box-sizing:border-box;` +
        `background-image:` +
          `repeating-linear-gradient(90deg,transparent,transparent 39px,rgba(0,0,0,.18) 39px,rgba(0,0,0,.18) 40px),` +
          `repeating-linear-gradient(0deg,transparent,transparent 24px,rgba(0,0,0,.12) 24px,rgba(0,0,0,.12) 25px);`
      );
      solids.push({ x:g.x, y:-GROUND_H, w:g.w, h:GROUND_H });
    });

    // PLATAFORMAS
    (lvl.platforms || []).forEach(p => {
      const h = p.h || 20;
      mkEl("div",
        `position:absolute;left:${p.x}px;bottom:${p.y + GROUND_H}px;` +
        `width:${p.w}px;height:${h}px;` +
        `background:${p.color||"#8B5E3C"};border:3px solid ${p.border||"#3d2b1f"};box-sizing:border-box;`
      );
      solids.push({ x:p.x, y:p.y, w:p.w, h });
    });

    // PIPES
    (lvl.pipes || []).forEach(p => {
      const bW = 60, hX = 10, hH = 20, h = p.h || 80;
      mkEl("div",
        `position:absolute;left:${p.x}px;bottom:${GROUND_H}px;` +
        `width:${bW}px;height:${h}px;background:#3ac83a;border:3px solid #155a15;` +
        `box-sizing:border-box;z-index:4;`
      );
      mkEl("div",
        `position:absolute;left:${p.x - hX/2}px;bottom:${GROUND_H + h - hH}px;` +
        `width:${bW + hX}px;height:${hH + 4}px;background:#2db82d;border:3px solid #155a15;` +
        `border-radius:4px 4px 0 0;box-sizing:border-box;z-index:5;`
      );
      const topY = h - hH;   // y do topo do cano (pé=0)
      solids.push({ x:p.x - hX/2, y:topY, w:bW + hX, h:hH });
      // Registro para warp — dest.pipeX aponta para o x do cano de saída
      pipeObjs.push({ x:p.x - hX/2, pipeX:p.x, top:topY + hH, w:bW + hX, dest:p.dest || null });
    });

    // BLOCOS MARRONS (indestrutíveis)
    (lvl.blocks || []).forEach(b => {
      const d = document.createElement("div");
      d.className = "block";
      d.style.left   = b.x + "px";
      d.style.bottom = (b.y + GROUND_H) + "px";
      world.appendChild(d);
      blockObjs.push({ el:d, x:b.x, y:b.y, w:40, h:40 });
      solids.push({ x:b.x, y:b.y, w:40, h:40, isBlock:true });
    });

    // LUCKY BLOCKS
    (lvl.lucky || []).forEach(l => {
      const d = document.createElement("div");
      d.className = "lucky";
      d.style.left   = l.x + "px";
      d.style.bottom = (l.y + GROUND_H) + "px";
      world.appendChild(d);
      luckyObjs.push({ el:d, x:l.x, y:l.y, w:40, h:40, used:false });
      solids.push({ x:l.x, y:l.y, w:40, h:40, isBlock:true });
    });

    // MOEDAS
    (lvl.coins || []).forEach(c => {
      const d = document.createElement("div");
      d.className = "coin";
      d.style.left   = c.x + "px";
      d.style.bottom = (c.y + GROUND_H) + "px";
      world.appendChild(d);
      coinObjs.push({ el:d, x:c.x, y:c.y, w:20, h:20 });
    });

    // GOOMBAS
    (lvl.enemies || []).forEach(e => {
      const d = document.createElement("div");
      d.className = "enemy";
      d.style.left   = e.x + "px";
      d.style.bottom = GROUND_H + "px";
      world.appendChild(d);
      const spawnY = findSpawnY(e.x, 40);
      goombas.push({ el:d, x:e.x, y:spawnY, w:40, h:40, vx:e.vx||-1.5, vy:0, onGround:true });
    });

    // KOOPAS
    (lvl.koopas || []).forEach(k => {
      const d = makeKoopaEl(k.x);
      const spawnY = findSpawnY(k.x, 36);
      koopas.push({ el:d, x:k.x, y:spawnY, w:36, h:48, vx:k.vx||-1.5, vy:0, onGround:true,
        shell:false, shellVx:0, shellTimer:0 });
    });

    // BEETLES
    (lvl.beetles || []).forEach(b => {
      const d = makeBeetleEl(b.x);
      const spawnY = findSpawnY(b.x, 36);
      beetles.push({ el:d, x:b.x, y:spawnY, w:36, h:32, vx:b.vx||-1.2, vy:0, onGround:true,
        stomped:false, stompTimer:0 });
    });

    // BEEZOS (SMB2)
    (lvl.beezos || []).forEach(b => {
      const d = makeBeezoEl(b.x, b.y || 200);
      beezos.push({ el:d, x:b.x, y:b.y || 200, w:28, h:28, vx:b.vx||-1.5, vy:0, waveTime:0 });
    });

    // SHYGUYS (SMB2)
    (lvl.shyguys || []).forEach(s => {
      const d = makeShyguyEl(s.x, s.color || "red");
      const spawnY = findSpawnY(s.x, 32);
      shyguys.push({ el:d, x:s.x, y:spawnY, w:32, h:40, vx:s.vx||-1.5, vy:0, onGround:true });
    });

    // NINJIS (SMB2)
    (lvl.ninjis || []).forEach(n => {
      const d = makeNinjiEl(n.x);
      const spawnY = findSpawnY(n.x, 24);
      ninjis.push({ el:d, x:n.x, y:spawnY, w:24, h:32, vx:n.vx||-1.5, vy:0, onGround:true, jumpTimer:0 });
    });

    // POKEYS (SMB2)
    (lvl.pokeys || []).forEach(p => {
      const els = makePokeySg(p.x);
      const spawnY = findSpawnY(p.x, 20);
      pokeys.push({ els, x:p.x, y:spawnY, w:20, h:60, vx:p.vx||-1.0, vy:0, onGround:true });
    });

    // PANSERS (SMB2)
    (lvl.pansers || []).forEach(p => {
      const d = makePanserEl(p.x);
      pansers.push({ el:d, x:p.x, y:0, w:28, h:36, fireTimer:p.delay||0 });
    });

    // PARATROOPAS
    (lvl.paratroopas || []).forEach(pt => {
      const d = makeParatroopaEl(pt.x, pt.color || "green");
      const baseY = findSpawnY(pt.x, 36);
      paratroopas.push({
        el:d, x:pt.x, y:baseY + (pt.flyHeight||60), w:36, h:48,
        vx:pt.vx||-1.5, vy:pt.jumpForce||8, onGround:false,
        grounded:false, shell:false, shellVx:0, shellTimer:0,
        color:pt.color||"green",
        baseY: baseY, jumpForce: pt.jumpForce||8,
        minX: pt.minX || Math.max(0, pt.x-120),
        maxX: pt.maxX || Math.min(lvl.width-36, pt.x+120)
      });
    });

    // HAMMER BROS
    (lvl.hammerBros || []).forEach(hb => {
      const d = makeHammerBroEl(hb.x);
      const baseY = findSpawnY(hb.x, 36);
      hammerBros.push({
        el:d, x:hb.x, y:baseY, w:36, h:48, vx:hb.vx||1.0, vy:0,
        baseY, patTimer:0, fireTimer:hb.delay||0, hammers:[],
        minX: hb.minX || Math.max(0, hb.x-80),
        maxX: hb.maxX || Math.min(lvl.width-36, hb.x+80)
      });
    });

    // CHEEP-CHEEPS
    (lvl.cheepCheeps || []).forEach(cc => {
      const d = makeCheepCheepEl(cc.x, cc.y||0, cc.color||"red");
      cheepCheeps.push({
        el:d, x:cc.x, y:cc.y||0, w:32, h:22,
        vx:cc.vx||-2, vy:cc.vy||0, jumpV:cc.jumpV||10
      });
    });

    // FIRE-BARS
    (lvl.fireBars || []).forEach(fb => {
      const { el, balls } = makeFireBarEl(fb.x, fb.y||0, fb.len||5);
      fireBars.push({
        el, balls, cx:fb.x, cy:fb.y||0,
        angle: fb.angle||0, speed: fb.speed||0.04
      });
    });

    // PODOBOOS
    (lvl.podoboos || []).forEach(pb => {
      const baseY = -GROUND_H; // at ground level
      const el = makePodobooEl(pb.x, baseY);
      podoboos.push({
        el, x:pb.x, y:baseY, baseY,
        vy:0, phase:"waiting", timer:0,
        delay:pb.delay||60, jumpV:pb.jumpV||14
      });
    });

    // PIRANHAS
    (lvl.piranhas || []).forEach(p => {
      const { wrap, head } = makePiranhaEl(p.pipeX);
      piranhas.push({ wrap, head, pipeX:p.pipeX, phase:"hidden", yCur:-42, timer:p.delay||60 });
    });

    // BOSS
    if (lvl.boss) {
      const bx = lvl.width - 360;
      const d  = makeBossEl(bx);
      boss = {
        el:d, x:bx, y:0, w:80, h:80, vx:-1, vy:0,
        hp:8, maxHp:8, invTimer:0,
        jumping:false, jumpTimer:0, fireTimer:50,
        enraged:false,
        arenaL:lvl.width - 680,
        arenaR:lvl.width - 90
      };
    }

    // MARIO
    px = 80; py = 0; pvx = 0; pvy = 0;
    pjumping = true; pjumpHeld = false; pjumpFrames = 0;
    pstate = "small"; pcoins = 0; pinv = 0; pScore = 0;
    pOnGround = false; pface = 1;
    syncPlayer();
  }

  function findSpawnY(ex, ew) {
    let best = 0;
    for (const s of solids) {
      const sTop = s.y + s.h;
      if (sTop <= 0) continue;
      if (ex + ew > s.x + 2 && ex < s.x + s.w - 2 && sTop > best) best = sTop;
    }
    return best;
  }

  /* ══════════════════════════════════════════
     LOOP PRINCIPAL — Física idêntica ao SMB
  ══════════════════════════════════════════ */
  function update() {
    if (pdone) return;
    if (pinv > 0) pinv--;

    /* ─── HORIZONTAL ─── */
    const movingRight = keys["ArrowRight"] || keys["d"] || keys["D"];
    const movingLeft  = keys["ArrowLeft"]  || keys["a"] || keys["A"];
    const accel = prunning ? RUN_ACCEL : WALK_ACCEL;
    const maxV  = prunning ? RUN_MAX   : WALK_MAX;

    if (movingRight) {
      // Derrapa se estava indo para esquerda
      if (pvx < -0.5) { pvx *= FRIC_STOP; }
      else             { pvx  = Math.min(pvx + accel, maxV); }
      pface = 1;
    } else if (movingLeft) {
      if (pvx > 0.5) { pvx *= FRIC_STOP; }
      else            { pvx  = Math.max(pvx - accel, -maxV); }
      pface = -1;
    } else {
      // Fricção natural (mais suave no ar)
      const fric = pOnGround ? FRIC_GROUND : 0.94;
      pvx *= fric;
      if (Math.abs(pvx) < 0.06) pvx = 0;
    }

    /* ─── GRAVIDADE — Pulo variável (segurar = mais alto) ─── */
    // SMB: se segurar o pulo e estiver subindo, gravidade é reduzida
    const holdingJump = keys[" "] || keys["ArrowUp"] || keys["w"] || keys["W"];
    if (pjumping && holdingJump && pjumpHeld && pvy > 0) {
      pjumpFrames++;
      if (pjumpFrames < JUMP_HOLD_FRAMES) {
        pvy -= G_HOLD; // Gravidade reduzida ao segurar
      } else {
        pjumpHeld = false;
        pvy -= G;
      }
    } else {
      pvy -= G;
    }

    /* ─── MOVER ─── */
    const prevPy = py;
    const prevPx = px;
    px += pvx;
    py += pvy;

    /* ─── LIMITES X ─── */
    if (px < 0)            { px = 0;            pvx = 0; }
    if (px > lvl.width-PW) { px = lvl.width-PW; pvx = 0; }

    /* ─── COLISÃO VERTICAL ─── */
    pOnGround = false;
    resolvePlayerVertical(prevPy);
    if (pOnGround) stompCombo = 0; // reset combo ao pousar

    /* ─── COLISÃO HORIZONTAL ─── */
    resolvePlayerHorizontal();

    /* ─── COLETANDO MOEDAS ─── */
    const mb = mbox();
    for (let i = coinObjs.length-1; i >= 0; i--) {
      if (hit(mb, coinObjs[i])) {
        coinObjs[i].el.remove();
        coinObjs.splice(i, 1);
        pcoins++;
        showScore(200, mb.x, mb.y + 20);
        spawnParticle(mb.x + 10, mb.y + 10, "#ffe040");
      }
    }

    /* ─── INIMIGOS E BOSS ─── */
    updateGoombas();
    updateKoopas();
    updateBeetles();
    updatePiranhas();
    updateBoss();
    updateFireballs();
    updateBossFires();
    updateMushrooms();
    updateFlowers();
    updateBeezos();
    updateShyguys();
    updateNinjis();
    updatePokeys();
    updatePansers();
    updatePansersFlames();
    updateParatroopas();
    updateHammerBros();
    updateCheepCheeps();
    updateFireBars();
    updatePodoboos();
    checkPipeWarp();
    updateWarp();

    /* ─── VOID E LAVA ─── */
    if (py < -400) { playerDie(); return; }
    if (lavaZones.length > 0 && py <= 2 && inLava(px, PW)) { playerDie(); return; }

    /* ─── RENDER ─── */
    syncPlayer();
    updateParticles();

    /* ─── CÂMERA PREGUIÇOSA — segue o Mario suavemente nos dois lados ─── */
    const ideal  = px - SCREEN_W / 2 + PW / 2;   // centraliza no Mario
    const maxCam = lvl.width - SCREEN_W;
    const target = Math.max(0, Math.min(ideal, maxCam));
    camX += (target - camX) * 0.08;              // lerp suave (8% por frame)
    world.style.transform = `translateX(${-camX}px)`;

    /* ─── HUD ─── */
    const bHud = boss ? `<span style="color:#ff4444">👿${boss.hp}HP${boss.enraged?"⚡":""}</span>` : "";
    const livesStr = `❤️×${pLives}`;
    const stateIcon = pstate === "fire" ? "🔥" : pstate === "big" ? "⬆️" : "🍄";
    ui.innerHTML =
      `<span style="color:#ffd700">MARIO</span> &nbsp; ${stateIcon} &nbsp; ` +
      `<span style="color:#fff">🪙${String(pcoins).padStart(2,"0")}</span> &nbsp; ` +
      `<span style="color:#fff">⭐${String(pScore).padStart(6,"0")}</span> &nbsp; ` +
      `<span style="color:#ff8888">${livesStr}</span> &nbsp; ` +
      `<span style="color:#aaf">W${lvl.id}</span>` +
      (bHud ? ` &nbsp; ${bHud}` : "");

    checkWin();
    requestAnimationFrame(update);
  }

  /* ══════════════════════════════════════════
     INICIALIZAÇÃO
  ══════════════════════════════════════════ */
  initParticleCanvas();
  loadLevel();
  loadLavaZones();
  requestAnimationFrame(update);

})();