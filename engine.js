/*
 * THS ARENA ROYALE 2D — motor da partida (battle royale 2D original).
 * O mesmo motor roda no celular (modo Solo, offline) e no servidor
 * (modo Online, autoritativo: vida, dano, zona e mortes decididos aqui).
 * Sem dependencias. Funciona no navegador e no Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.THS_ENGINE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WORLD = 2400; // ilha quadrada WORLD x WORLD
  var WEAPONS = {
    pistola:  { nome: 'Pistola',  dano: 23, cadencia: 0.28, balas: 12, recarga: 1.1, vel: 720,  alcance: 520, dispersao: 0.045, projeteis: 1, auto: false, cor: '#ffd166' },
    rifle:    { nome: 'Rifle',    dano: 21, cadencia: 0.11, balas: 30, recarga: 1.6, vel: 860,  alcance: 640, dispersao: 0.055, projeteis: 1, auto: true,  cor: '#4cc9f0' },
    escopeta: { nome: 'Escopeta', dano: 17, cadencia: 0.85, balas: 6,  recarga: 2.0, vel: 640,  alcance: 330, dispersao: 0.16,  projeteis: 6, auto: false, cor: '#ff8fa3' },
    sniper:   { nome: 'Sniper',   dano: 105, cadencia: 1.5, balas: 5,  recarga: 2.4, vel: 1250, alcance: 980, dispersao: 0.004, projeteis: 1, auto: false, cor: '#c77dff' },
    punho:    { nome: 'Punho',    dano: 34, cadencia: 0.45, balas: 0,  recarga: 0,   vel: 0,    alcance: 52,  dispersao: 0,     projeteis: 0, auto: false, cor: '#ffffff' }
  };
  var BOT_NAMES = ['Vortex', 'Luna', 'RafaZ', 'Kaito', 'BiaFPS', 'Trovão', 'NinjaBR', 'Sofia', 'Ghost', 'Pedrão', 'Mika', 'Zero', 'Fox', 'Duda', 'Rex'];
  var COLORS = ['#8b5cf6', '#06b6d4', '#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#eab308', '#14b8a6', '#f97316', '#a855f7', '#38bdf8'];

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

  function gerarMapa(rng) {
    var obstaculos = []; // {tipo:'casa'|'caixa', x,y,w,h} ou {tipo:'arvore'|'pedra', x,y,r}
    var i, x, y, tent;
    function livre(x, y, raio) {
      if (x < 140 || y < 140 || x > WORLD - 140 || y > WORLD - 140) return false;
      for (var j = 0; j < obstaculos.length; j++) {
        var o = obstaculos[j];
        var ox = o.w ? o.x + o.w / 2 : o.x, oy = o.h ? o.y + o.h / 2 : o.y;
        var or_ = o.w ? Math.max(o.w, o.h) / 2 : o.r;
        if (dist2(x, y, ox, oy) < (raio + or_ + 70) * (raio + or_ + 70)) return false;
      }
      return true;
    }
    for (i = 0; i < 14; i++) { // casas
      tent = 0;
      do { x = 200 + rng() * (WORLD - 400); y = 200 + rng() * (WORLD - 400); tent++; }
      while (!livre(x, y, 110) && tent < 40);
      var w = 150 + rng() * 110, h = 120 + rng() * 90;
      obstaculos.push({ tipo: 'casa', x: x - w / 2, y: y - h / 2, w: w, h: h, tom: rng() });
    }
    for (i = 0; i < 46; i++) { // arvores
      tent = 0;
      do { x = 90 + rng() * (WORLD - 180); y = 90 + rng() * (WORLD - 180); tent++; }
      while (!livre(x, y, 26) && tent < 30);
      obstaculos.push({ tipo: 'arvore', x: x, y: y, r: 24 + rng() * 16, tom: rng() });
    }
    for (i = 0; i < 26; i++) { // pedras
      tent = 0;
      do { x = 90 + rng() * (WORLD - 180); y = 90 + rng() * (WORLD - 180); tent++; }
      while (!livre(x, y, 30) && tent < 30);
      obstaculos.push({ tipo: 'pedra', x: x, y: y, r: 26 + rng() * 22, tom: rng() });
    }
    for (i = 0; i < 34; i++) { // caixas
      tent = 0;
      do { x = 90 + rng() * (WORLD - 180); y = 90 + rng() * (WORLD - 180); tent++; }
      while (!livre(x, y, 24) && tent < 30);
      var s = 40 + rng() * 22;
      obstaculos.push({ tipo: 'caixa', x: x - s / 2, y: y - s / 2, w: s, h: s, tom: rng() });
    }
    // Torre de agua e outdoor THS ARENA (pontos de referencia da ilha)
    obstaculos.push({ tipo: 'torre', x: WORLD * 0.38, y: WORLD * 0.34, r: 52, tom: rng() });
    obstaculos.push({ tipo: 'outdoor', x: WORLD * 0.60, y: WORLD * 0.55, w: 230, h: 34, tom: rng() });
    for (i = 0; i < 18; i++) { // palmeiras perto da borda
      var angP = rng() * Math.PI * 2, raioP = WORLD * (0.40 + rng() * 0.07);
      x = WORLD / 2 + Math.cos(angP) * raioP; y = WORLD / 2 + Math.sin(angP) * raioP;
      obstaculos.push({ tipo: 'palmeira', x: x, y: y, r: 26 + rng() * 10, tom: rng() });
    }
    // Loot: armas, kits e coletes espalhados (perto de casas rende mais)
    var loot = [], id = 1;
    var armas = ['pistola', 'pistola', 'rifle', 'rifle', 'rifle', 'escopeta', 'escopeta', 'sniper'];
    for (i = 0; i < 64; i++) {
      var perto = obstaculos[Math.floor(rng() * obstaculos.length)];
      var px = perto.w ? perto.x + perto.w / 2 : perto.x, py = perto.h ? perto.y + perto.h / 2 : perto.y;
      x = clamp(px + (rng() - 0.5) * 320, 70, WORLD - 70);
      y = clamp(py + (rng() - 0.5) * 320, 70, WORLD - 70);
      var sorte = rng();
      var item = sorte < 0.55 ? armas[Math.floor(rng() * armas.length)]
        : sorte < 0.82 ? 'kit' : 'colete';
      loot.push({ id: id++, item: item, x: Math.round(x), y: Math.round(y) });
    }
    return { obstaculos: obstaculos, loot: loot };
  }

  function colideObstaculo(o, x, y, r) {
    if (o.w) {
      var cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
      return dist2(x, y, cx, cy) < r * r;
    }
    var rr = (o.tipo === 'arvore' || o.tipo === 'palmeira') ? o.r * 0.4 : o.r; // tronco fino, copa nao bloqueia
    return dist2(x, y, o.x, o.y) < (r + rr) * (r + rr);
  }
  function pontoBloqueado(obstaculos, x, y) {
    for (var i = 0; i < obstaculos.length; i++) {
      var o = obstaculos[i];
      if (o.tipo === 'arvore' || o.tipo === 'palmeira') continue; // tiro passa pela copa
      if (o.w) { if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true; }
      else if (dist2(x, y, o.x, o.y) < o.r * o.r) return true;
    }
    return false;
  }

  function novaPartida(opcoes) {
    opcoes = opcoes || {};
    var rng = mulberry(opcoes.seed || ((Math.random() * 1e9) | 0));
    var mapa = gerarMapa(rng);
    var estado = {
      tempo: 0, encerrada: false, vencedorId: null,
      obstaculos: mapa.obstaculos, loot: mapa.loot,
      lutadores: [], balas: [], eventos: [],
      zona: { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, alvoX: WORLD / 2, alvoY: WORLD / 2, alvoR: WORLD * 0.72, fase: 0, timer: 26, encolhendo: false, dps: 2 },
      rng: rng, proxBala: 1
    };
    var nomesBot = BOT_NAMES.slice();
    var equipes = [];
    (opcoes.lutadores || []).forEach(function (cfg) {
      if (equipes.indexOf(cfg.equipe || 0) < 0) equipes.push(cfg.equipe || 0);
    });
    var contagemEquipe = {};
    (opcoes.lutadores || []).forEach(function (cfg, idx) {
      // cada esquadrão cai junto num ponto da ilha, longe dos outros
      var eq = cfg.equipe || 0;
      var posEquipe = contagemEquipe[eq] = (contagemEquipe[eq] || 0) + 1;
      var angEquipe = (equipes.indexOf(eq) / Math.max(1, equipes.length)) * Math.PI * 2 + 0.6;
      var raioSpawn = WORLD * 0.33;
      var cx = WORLD / 2 + Math.cos(angEquipe) * raioSpawn;
      var cy = WORLD / 2 + Math.sin(angEquipe) * raioSpawn;
      var ang = angEquipe + Math.PI;
      var x = cx + ((posEquipe - 1) % 2) * 74 - 37 + (rng() - 0.5) * 26;
      var y = cy + Math.floor((posEquipe - 1) / 2) * 74 - 37 + (rng() - 0.5) * 26;
      estado.lutadores.push({
        id: cfg.id, nome: cfg.nome, bot: !!cfg.bot, cor: cfg.cor || COLORS[idx % COLORS.length],
        equipe: cfg.equipe || 0, principal: !!cfg.principal,
        x: x, y: y, vx: 0, vy: 0, angulo: ang + Math.PI, vida: 200, vidaMax: 200, vivo: true,
        slots: [{ tipo: 'pistola', municao: WEAPONS.pistola.balas, reserva: 48 }, null],
        slotAtual: 0, recarregando: 0, cooldown: 0, agachado: false,
        kits: 1, colete: 0, eliminacoes: 0, colocacao: null, curando: 0,
        dashCd: 0, dashTempo: 0, passo: 0, movendo: false, ultimoDanoDe: null,
        entrada: { mx: 0, my: 0, mira: ang + Math.PI, atirar: false, recarregar: false, curar: false, dash: false, correr: false, agachar: false, mirando: false, trocar: -1 },
        ia: cfg.bot ? { alvoX: x, alvoY: y, pensar: rng() * 0.5, strafe: 1, trocaStrafe: 0 } : null
      });
    });
    estado.totalInicial = estado.lutadores.length;
    return estado;
  }

  function slotDe(l) { return l.slotAtual === 2 ? { tipo: 'punho', municao: 0, reserva: 0 } : l.slots[l.slotAtual]; }
  function armaDe(l) { var s = slotDe(l); return s ? s.tipo : 'punho'; }
  function vivos(estado) {
    return estado.lutadores.filter(function (l) { return l.vivo; });
  }

  function aplicarDano(estado, vitima, dano, atacanteId, causa) {
    if (!vitima.vivo || estado.encerrada) return;
    var final = dano * (1 - vitima.colete * 0.18);
    vitima.vida -= final;
    vitima.curando = 0;
    if (atacanteId) vitima.ultimoDanoDe = atacanteId;
    estado.eventos.push({ tipo: 'dano', id: vitima.id, x: vitima.x, y: vitima.y, valor: Math.round(final) });
    if (vitima.vida <= 0) {
      vitima.vida = 0; vitima.vivo = false;
      var restantes = vivos(estado).length;
      var equipesVivas = {};
      vivos(estado).forEach(function (o) { equipesVivas[o.equipe] = true; });
      vitima.colocacao = Object.keys(equipesVivas).length + (equipesVivas[vitima.equipe] ? 0 : 1);
      var matador = null;
      estado.lutadores.forEach(function (l) { if (l.id === atacanteId) matador = l; });
      if (matador && matador.id !== vitima.id) matador.eliminacoes++;
      estado.eventos.push({
        tipo: 'morte', id: vitima.id, nome: vitima.nome,
        matadorId: matador ? matador.id : null, matadorNome: matador ? matador.nome : (causa === 'zona' ? 'A zona' : '—'),
        causa: causa || 'tiro', x: vitima.x, y: vitima.y
      });
      // solta kit e arma onde caiu
      estado.loot.push({ id: 10000 + estado.proxBala++, item: 'kit', x: Math.round(vitima.x + 18), y: Math.round(vitima.y) });
      if (Object.keys(equipesVivas).length <= 1) {
        estado.encerrada = true;
        var ultimo = vivos(estado)[0];
        estado.vencedorId = ultimo ? ultimo.id : null;
        estado.vencedorEquipe = ultimo ? ultimo.equipe : null;
        vivos(estado).forEach(function (o) { o.colocacao = 1; });
        estado.eventos.push({ tipo: 'fim', vencedorId: estado.vencedorId, vencedorEquipe: estado.vencedorEquipe });
      }
    }
  }

  function atirar(estado, l) {
    var slot = slotDe(l), tipo = armaDe(l), arma = WEAPONS[tipo];
    if (l.cooldown > 0 || l.recarregando > 0 || l.curando > 0) return;
    if (tipo === 'punho') {
      l.cooldown = arma.cadencia;
      estado.eventos.push({ tipo: 'soco', id: l.id, x: l.x, y: l.y });
      estado.lutadores.forEach(function (o) {
        if (!o.vivo || o.id === l.id || o.equipe === l.equipe) return;
        var d = Math.hypot(o.x - l.x, o.y - l.y);
        var dif = Math.atan2(o.y - l.y, o.x - l.x) - l.angulo;
        while (dif > Math.PI) dif -= Math.PI * 2;
        while (dif < -Math.PI) dif += Math.PI * 2;
        if (d < arma.alcance + 20 && Math.abs(dif) < 1.1) aplicarDano(estado, o, arma.dano, l.id, 'punho');
      });
      return;
    }
    if (!slot || slot.municao <= 0) { iniciarRecarga(l); return; }
    l.cooldown = arma.cadencia;
    slot.municao--;
    var precisao = (l.agachado ? 0.45 : 1) * (l.entrada.mirando ? 0.4 : 1);
    for (var i = 0; i < arma.projeteis; i++) {
      var ang = l.angulo + (estado.rng() - 0.5) * 2 * arma.dispersao * precisao;
      estado.balas.push({
        id: estado.proxBala++, dono: l.id, equipe: l.equipe,
        x: l.x + Math.cos(l.angulo) * 26, y: l.y + Math.sin(l.angulo) * 26,
        vx: Math.cos(ang) * arma.vel, vy: Math.sin(ang) * arma.vel,
        dano: arma.dano, vida: arma.alcance / arma.vel, arma: tipo
      });
    }
    estado.eventos.push({ tipo: 'tiro', id: l.id, x: l.x, y: l.y, arma: tipo });
    if (slot.municao === 0) iniciarRecarga(l);
  }
  function iniciarRecarga(l) {
    var slot = slotDe(l);
    if (!slot || slot.tipo === 'punho') return;
    var arma = WEAPONS[slot.tipo];
    if (l.recarregando <= 0 && slot.municao < arma.balas && slot.reserva > 0) l.recarregando = arma.recarga;
  }

  function pensarBot(estado, l, dt) {
    var ia = l.ia, e = l.entrada;
    ia.pensar -= dt; ia.trocaStrafe -= dt;
    if (ia.trocaStrafe <= 0) { ia.strafe = estado.rng() < 0.5 ? -1 : 1; ia.trocaStrafe = 0.8 + estado.rng() * 1.4; }
    // inimigo visivel mais proximo
    var inimigo = null, melhor = 560 * 560;
    estado.lutadores.forEach(function (o) {
      if (o.id === l.id || !o.vivo || o.equipe === l.equipe) return;
      var d = dist2(l.x, l.y, o.x, o.y);
      if (d < melhor) { melhor = d; inimigo = o; }
    });
    var zona = estado.zona;
    var foraZona = dist2(l.x, l.y, zona.alvoX, zona.alvoY) > (zona.alvoR * 0.92) * (zona.alvoR * 0.92);
    e.atirar = false; e.curar = false; e.recarregar = false; e.dash = false;
    if (l.vida < 85 && l.kits > 0 && (!inimigo || melhor > 300 * 300)) { e.curar = true; e.mx = 0; e.my = 0; return; }
    var meuSlot = slotDe(l);
    if (meuSlot && meuSlot.municao === 0 && meuSlot.reserva === 0 && l.slots[1 - l.slotAtual] && l.slots[1 - l.slotAtual].municao > 0) e.trocar = 1 - l.slotAtual;
    else if (meuSlot && meuSlot.municao === 0) e.recarregar = true;
    if (inimigo && !foraZona) {
      var dInimigo = Math.sqrt(melhor);
      var angAlvo = Math.atan2(inimigo.y - l.y, inimigo.x - l.x);
      // mira com erro humano, melhora de perto
      var erro = (estado.rng() - 0.5) * clamp(dInimigo / 2600, 0.02, 0.16);
      e.mira = angAlvo + erro;
      var ideal = armaDe(l) === 'escopeta' ? 150 : armaDe(l) === 'sniper' ? 430 : 280;
      var radial = dInimigo > ideal + 40 ? 1 : dInimigo < ideal - 60 ? -0.7 : 0;
      e.mx = Math.cos(angAlvo) * radial + Math.cos(angAlvo + Math.PI / 2) * ia.strafe * 0.75;
      e.my = Math.sin(angAlvo) * radial + Math.sin(angAlvo + Math.PI / 2) * ia.strafe * 0.75;
      var alcance = WEAPONS[armaDe(l)].alcance * 0.92;
      if (dInimigo < alcance && !pontoBloqueado(estado.obstaculos, (l.x + inimigo.x) / 2, (l.y + inimigo.y) / 2)) {
        e.atirar = estado.rng() < 0.92;
      }
      if (dInimigo < 130 && l.dashCd <= 0 && estado.rng() < 0.01) e.dash = true;
      return;
    }
    if (ia.pensar <= 0) {
      ia.pensar = 0.6 + estado.rng() * 0.8;
      if (foraZona) {
        var a = estado.rng() * Math.PI * 2, rr = zona.alvoR * (0.25 + estado.rng() * 0.5);
        ia.alvoX = zona.alvoX + Math.cos(a) * rr; ia.alvoY = zona.alvoY + Math.sin(a) * rr;
      } else {
        // procura loot melhor por perto, senao anda para o centro da zona
        var alvoLoot = null, dl = 700 * 700;
        estado.loot.forEach(function (item) {
          var util = (item.item !== 'kit' && item.item !== 'colete' && item.item !== armaDe(l)) ||
                     (item.item === 'kit' && l.kits < 3) || (item.item === 'colete' && l.colete < 2);
          if (!util) return;
          var d = dist2(l.x, l.y, item.x, item.y);
          if (d < dl) { dl = d; alvoLoot = item; }
        });
        if (alvoLoot) { ia.alvoX = alvoLoot.x; ia.alvoY = alvoLoot.y; }
        else {
          var a2 = estado.rng() * Math.PI * 2, rr2 = zona.alvoR * estado.rng() * 0.7;
          ia.alvoX = zona.alvoX + Math.cos(a2) * rr2; ia.alvoY = zona.alvoY + Math.sin(a2) * rr2;
        }
      }
    }
    var dx = ia.alvoX - l.x, dy = ia.alvoY - l.y, dd = Math.hypot(dx, dy);
    if (dd > 24) {
      e.mx = dx / dd; e.my = dy / dd; e.mira = Math.atan2(dy, dx);
      if (foraZona && l.dashCd <= 0 && estado.rng() < 0.008) e.dash = true;
    } else { e.mx = 0; e.my = 0; }
  }

  var FASES_ZONA = [
    { espera: 26, encolhe: 22, fator: 0.62, dps: 2 },
    { espera: 22, encolhe: 20, fator: 0.60, dps: 4 },
    { espera: 18, encolhe: 18, fator: 0.58, dps: 7 },
    { espera: 15, encolhe: 16, fator: 0.55, dps: 11 },
    { espera: 12, encolhe: 14, fator: 0.50, dps: 16 },
    { espera: 10, encolhe: 20, fator: 0.12, dps: 24 }
  ];

  function atualizarZona(estado, dt) {
    var z = estado.zona;
    z.timer -= dt;
    if (!z.encolhendo && z.timer <= 0 && z.fase < FASES_ZONA.length) {
      var f = FASES_ZONA[z.fase];
      z.alvoR = Math.max(60, z.r * f.fator);
      var maxDesloc = Math.max(0, z.r - z.alvoR) * 0.75;
      var a = estado.rng() * Math.PI * 2, d = estado.rng() * maxDesloc;
      z.alvoX = clamp(z.x + Math.cos(a) * d, z.alvoR * 0.4, WORLD - z.alvoR * 0.4);
      z.alvoY = clamp(z.y + Math.sin(a) * d, z.alvoR * 0.4, WORLD - z.alvoR * 0.4);
      z.encolhendo = true; z.timer = f.encolhe; z.dps = f.dps;
      z.inicioX = z.x; z.inicioY = z.y; z.inicioR = z.r; z.duracao = f.encolhe;
      estado.eventos.push({ tipo: 'zona', fase: z.fase + 1 });
    } else if (z.encolhendo) {
      var t = clamp(1 - z.timer / z.duracao, 0, 1);
      z.x = z.inicioX + (z.alvoX - z.inicioX) * t;
      z.y = z.inicioY + (z.alvoY - z.inicioY) * t;
      z.r = z.inicioR + (z.alvoR - z.inicioR) * t;
      if (z.timer <= 0) {
        z.encolhendo = false; z.fase++;
        z.x = z.alvoX; z.y = z.alvoY; z.r = z.alvoR;
        z.timer = z.fase < FASES_ZONA.length ? FASES_ZONA[z.fase].espera : 9999;
      }
    }
    estado.lutadores.forEach(function (l) {
      if (!l.vivo) return;
      if (dist2(l.x, l.y, z.x, z.y) > z.r * z.r) {
        l.foraZonaAcum = (l.foraZonaAcum || 0) + dt;
        if (l.foraZonaAcum >= 0.5) { l.foraZonaAcum = 0; aplicarDano(estado, l, z.dps * 0.5, null, 'zona'); }
      } else l.foraZonaAcum = 0;
    });
  }

  function passo(estado, dt) {
    if (estado.encerrada) { estado.eventos = []; return; }
    dt = Math.min(dt, 0.05);
    estado.tempo += dt;
    estado.eventos = [];
    atualizarZona(estado, dt);

    estado.lutadores.forEach(function (l) {
      if (!l.vivo) return;
      if (l.bot) pensarBot(estado, l, dt);
      var e = l.entrada;
      l.cooldown = Math.max(0, l.cooldown - dt);
      l.dashCd = Math.max(0, l.dashCd - dt);
      if (l.recarregando > 0) {
        l.recarregando -= dt;
        if (l.recarregando <= 0) {
          var sl = slotDe(l);
          if (sl && sl.tipo !== 'punho') {
            var falta = WEAPONS[sl.tipo].balas - sl.municao;
            var usa = Math.min(falta, sl.reserva);
            sl.municao += usa; sl.reserva -= usa;
          }
        }
      }
      if (typeof e.trocar === 'number' && e.trocar >= 0 && e.trocar !== l.slotAtual) {
        if (e.trocar === 2 || l.slots[e.trocar]) { l.slotAtual = e.trocar; l.recarregando = 0; }
        e.trocar = -1;
      }
      l.agachado = !!e.agachar;
      if (e.recarregar) iniciarRecarga(l);
      if (e.curar && l.kits > 0 && l.vida < l.vidaMax && l.curando <= 0) { l.curando = 3; l.kits--; }
      if (l.curando > 0) {
        l.curando -= dt;
        if (l.curando <= 0) { l.vida = Math.min(l.vidaMax, l.vida + 110); estado.eventos.push({ tipo: 'curou', id: l.id }); }
      }
      // movimento
      var mx = clamp(e.mx || 0, -1, 1), my = clamp(e.my || 0, -1, 1);
      var mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
      if (e.dash && l.dashCd <= 0 && mag > 0.15) { l.dashTempo = 0.18; l.dashCd = 2.6; }
      l.dashTempo = Math.max(0, l.dashTempo - dt);
      var vel = (l.curando > 0 ? 95 : l.agachado ? 118 : e.correr && !e.atirar ? 292 : e.mirando ? 150 : 218) * (l.dashTempo > 0 ? 2.5 : 1);
      var nx = clamp(l.x + mx * vel * dt, 36, WORLD - 36);
      var ny = clamp(l.y + my * vel * dt, 36, WORLD - 36);
      // colisao separada por eixo (desliza na parede)
      var bloqueadoX = false, bloqueadoY = false, i;
      for (i = 0; i < estado.obstaculos.length; i++) {
        if (colideObstaculo(estado.obstaculos[i], nx, l.y, 20)) bloqueadoX = true;
        if (colideObstaculo(estado.obstaculos[i], l.x, ny, 20)) bloqueadoY = true;
      }
      if (!bloqueadoX) l.x = nx;
      if (!bloqueadoY) l.y = ny;
      l.movendo = mag > 0.15 && (!bloqueadoX || !bloqueadoY);
      if (l.movendo) l.passo += dt * (l.dashTempo > 0 ? 16 : 10);
      if (typeof e.mira === 'number') l.angulo = e.mira;
      else if (mag > 0.15) l.angulo = Math.atan2(my, mx);
      if (e.atirar) atirar(estado, l);
      // loot automatico ao passar por cima
      for (i = estado.loot.length - 1; i >= 0; i--) {
        var item = estado.loot[i];
        if (dist2(l.x, l.y, item.x, item.y) > 34 * 34) continue;
        var pegou = false;
        if (item.item === 'kit') { if (l.kits < 4) { l.kits++; pegou = true; } }
        else if (item.item === 'colete') { if (l.colete < 2) { l.colete++; pegou = true; } }
        else {
          var existente = null;
          l.slots.forEach(function (sl2) { if (sl2 && sl2.tipo === item.item) existente = sl2; });
          if (existente) { existente.reserva += WEAPONS[item.item].balas * 2; pegou = true; }
          else if (!l.slots[1]) {
            l.slots[1] = { tipo: item.item, municao: WEAPONS[item.item].balas, reserva: WEAPONS[item.item].balas * 3 };
            l.slotAtual = 1; pegou = true;
          } else if (l.slotAtual !== 2) {
            l.slots[l.slotAtual] = { tipo: item.item, municao: WEAPONS[item.item].balas, reserva: WEAPONS[item.item].balas * 3 };
            l.recarregando = 0; pegou = true;
          }
        }
        if (pegou) {
          estado.loot.splice(i, 1);
          estado.eventos.push({ tipo: 'loot', id: l.id, item: item.item, x: item.x, y: item.y });
        }
      }
    });

    // balas
    for (var i = estado.balas.length - 1; i >= 0; i--) {
      var b = estado.balas[i];
      b.vida -= dt;
      var passos = 3, morreu = false;
      for (var s = 0; s < passos && !morreu; s++) {
        b.x += (b.vx * dt) / passos; b.y += (b.vy * dt) / passos;
        if (b.x < 0 || b.y < 0 || b.x > WORLD || b.y > WORLD || pontoBloqueado(estado.obstaculos, b.x, b.y)) {
          morreu = true; break;
        }
        for (var j = 0; j < estado.lutadores.length; j++) {
          var alvo = estado.lutadores[j];
          if (!alvo.vivo || alvo.id === b.dono || alvo.equipe === b.equipe) continue;
          if (dist2(b.x, b.y, alvo.x, alvo.y) < 21 * 21) {
            aplicarDano(estado, alvo, b.dano, b.dono, 'tiro');
            morreu = true; break;
          }
        }
      }
      if (morreu || b.vida <= 0) estado.balas.splice(i, 1);
    }
  }

  // Foto do estado para enviar ao cliente online (leve, ~20x/s)
  function snapshot(estado) {
    return {
      tempo: Math.round(estado.tempo * 10) / 10,
      encerrada: estado.encerrada, vencedorId: estado.vencedorId, vencedorEquipe: (typeof estado.vencedorEquipe === 'number' ? estado.vencedorEquipe : null),
      vivos: vivos(estado).length, total: estado.totalInicial,
      zona: {
        x: Math.round(estado.zona.x), y: Math.round(estado.zona.y), r: Math.round(estado.zona.r),
        alvoX: Math.round(estado.zona.alvoX), alvoY: Math.round(estado.zona.alvoY), alvoR: Math.round(estado.zona.alvoR),
        encolhendo: estado.zona.encolhendo, timer: Math.max(0, Math.round(estado.zona.timer))
      },
      lutadores: estado.lutadores.map(function (l) {
        return {
          id: l.id, nome: l.nome, cor: l.cor, bot: l.bot, equipe: l.equipe, principal: l.principal,
          x: Math.round(l.x), y: Math.round(l.y), angulo: Math.round(l.angulo * 100) / 100,
          vida: Math.ceil(l.vida), vidaMax: l.vidaMax, vivo: l.vivo, arma: armaDe(l),
          municao: slotDe(l) ? slotDe(l).municao : 0, reserva: slotDe(l) ? slotDe(l).reserva : 0,
          slots: l.slots.map(function (sl3) { return sl3 ? { tipo: sl3.tipo, municao: sl3.municao, reserva: sl3.reserva } : null; }),
          slotAtual: l.slotAtual, agachado: l.agachado,
          recarregando: l.recarregando > 0, kits: l.kits, colete: l.colete,
          eliminacoes: l.eliminacoes, colocacao: l.colocacao,
          movendo: l.movendo, passo: Math.round(l.passo * 10) / 10, curando: l.curando > 0
        };
      }),
      balas: estado.balas.map(function (b) {
        return { x: Math.round(b.x), y: Math.round(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy), arma: b.arma };
      }),
      loot: estado.loot,
      eventos: estado.eventos
    };
  }

  return {
    WORLD: WORLD, WEAPONS: WEAPONS, BOT_NAMES: BOT_NAMES, COLORS: COLORS,
    novaPartida: novaPartida, passo: passo, snapshot: snapshot, vivos: vivos
  };
});
