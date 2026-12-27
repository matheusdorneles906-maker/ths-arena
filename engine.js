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
    sniper:   { nome: 'Sniper AWM', dano: 105, cadencia: 1.5, balas: 5, recarga: 2.4, vel: 1250, alcance: 980, dispersao: 0.004, projeteis: 1, auto: false, cor: '#c77dff' },
    smg:      { nome: 'Submetralhadora', dano: 14, cadencia: 0.065, balas: 36, recarga: 1.4, vel: 780, alcance: 500, dispersao: 0.085, projeteis: 1, auto: true, cor: '#34d399' },
    punho:    { nome: 'Punho',    dano: 34, cadencia: 0.45, balas: 0,  recarga: 0,   vel: 0,    alcance: 52,  dispersao: 0,     projeteis: 0, auto: false, cor: '#ffffff' }
  };
  var BOT_NAMES = ['Vortex', 'Luna', 'RafaZ', 'Kaito', 'BiaFPS', 'Trovão', 'NinjaBR', 'Sofia', 'Ghost', 'Pedrão', 'Mika', 'Zero', 'Fox', 'Duda', 'Rex'];
  var COLORS = ['#8b5cf6', '#06b6d4', '#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#eab308', '#14b8a6', '#f97316', '#a855f7', '#38bdf8'];
  // personagens selecionaveis (v2.1.0): variantes do THEUS_01 + 2 por codigo
  var PERSONAGENS = ['theus-roxo', 'theus-vermelho', 'theus-azul', 'mia', 'theus-dourado', 'brutus', 'theus-neve', 'theus-verde'];
  var EMOTES = { dance_01: 3.4, wave_goodbye_01: 2.2, greet_01: 2.4, heart_pose: 2.6 };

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

  // Ilha THS: layout fixo inspirado no mapa de referencia (original).
  // Norte farol, leste porto, oeste fabrica, centro cidadezinha, lago
  // centro-oeste, campo sudeste, vila da praia sudoeste.
  function gerarIlha(rng) {
    var obstaculos = [];
    function casa(cx, cy, w, h) {
      obstaculos.push({ tipo: 'casa', x: cx - w / 2, y: cy - h / 2, w: w, h: h, tom: rng() });
    }
    function caixa(cx, cy) {
      var s = 42 + rng() * 22;
      obstaculos.push({ tipo: 'caixa', x: cx - s / 2, y: cy - s / 2, w: s, h: s, tom: rng() });
    }
    // pontos famosos (obstaculos proprios, desenhados em 3D pelo cliente)
    obstaculos.push({ tipo: 'farol', x: 1200, y: 235, r: 48, tom: 0 });
    obstaculos.push({ tipo: 'torreFabrica', x: 255, y: 725, r: 66, tom: 0 });
    obstaculos.push({ tipo: 'torreFabrica', x: 425, y: 650, r: 66, tom: 0.5 });
    obstaculos.push({ tipo: 'relogio', x: 1295, y: 1045, r: 38, tom: 0 });
    obstaculos.push({ tipo: 'torre', x: 1760, y: 1810, r: 54, tom: 0 }); // torre de agua (sudeste)
    obstaculos.push({ tipo: 'outdoor', x: 1430, y: 1470, w: 235, h: 36, tom: 0 });
    // centro: cidadezinha em volta da praca/fonte (1200,1170)
    [[1010, 980], [1180, 940], [1370, 980], [1470, 1130], [1400, 1330], [1210, 1390],
     [1020, 1340], [940, 1160], [1090, 1090], [1340, 1240]].forEach(function (p) {
      casa(p[0] + (rng() - 0.5) * 30, p[1] + (rng() - 0.5) * 30, 135 + rng() * 55, 110 + rng() * 45);
    });
    // porto (leste): galpoes grandes
    casa(1990, 300, 235, 135); casa(2070, 540, 200, 125); casa(1835, 440, 155, 115); casa(1910, 700, 150, 110);
    // fabrica (oeste): galpoes
    casa(310, 940, 215, 125); casa(545, 845, 180, 115); casa(585, 640, 140, 105);
    // vila da praia (sudoeste)
    [[330, 1900], [520, 1860], [680, 1960], [400, 2070], [610, 2130], [780, 2080]].forEach(function (p) {
      casa(p[0] + (rng() - 0.5) * 26, p[1] + (rng() - 0.5) * 26, 120 + rng() * 45, 100 + rng() * 40);
    });
    // casas espalhadas
    [[760, 420], [1560, 420], [1750, 900], [1980, 1150], [900, 1620], [620, 1450],
     [2050, 1600], [1500, 2050], [1050, 1980], [420, 1180]].forEach(function (p) {
      casa(p[0] + (rng() - 0.5) * 40, p[1] + (rng() - 0.5) * 40, 125 + rng() * 55, 105 + rng() * 45);
    });
    // caixas: mais no porto/fabrica/centro
    var pontosCaixa = [[1990, 430], [1900, 610], [2130, 430], [380, 820], [480, 760], [1200, 1010],
      [1330, 1310], [1050, 1260], [1600, 1640], [470, 1980], [1200, 360], [1760, 1720]];
    pontosCaixa.forEach(function (p) { caixa(p[0] + (rng() - 0.5) * 90, p[1] + (rng() - 0.5) * 90); caixa(p[0] + (rng() - 0.5) * 140, p[1] + (rng() - 0.5) * 140); });
    for (var i = 0; i < 10; i++) caixa(180 + rng() * (WORLD - 360), 180 + rng() * (WORLD - 360));
    // natureza: evita lago (820,1080), campo (1420-1800,1520-1780), praca e pontos famosos
    function livreNatureza(x, y) {
      var dl = Math.pow((x - 820) / 300, 2) + Math.pow((y - 1080) / 205, 2);
      if (dl < 1) return false;
      if (x > 1400 && x < 1820 && y > 1500 && y < 1800) return false;
      if (Math.hypot(x - 1200, y - 1170) < 165) return false;
      for (var k = 0; k < obstaculos.length; k++) {
        var o = obstaculos[k];
        var ox = o.w ? o.x + o.w / 2 : o.x, oy = o.h ? o.y + o.h / 2 : o.y;
        var orr = o.w ? Math.max(o.w, o.h) / 2 : o.r;
        if (Math.hypot(x - ox, y - oy) < orr + 55) return false;
      }
      return true;
    }
    var tentativas = 0, colocadas = 0;
    while (colocadas < 58 && tentativas++ < 500) {
      var x = 130 + rng() * (WORLD - 260), y = 130 + rng() * (WORLD - 260);
      if (!livreNatureza(x, y)) continue;
      obstaculos.push({ tipo: 'arvore', x: x, y: y, r: 26 + rng() * 17, tom: rng() });
      colocadas++;
    }
    tentativas = 0; colocadas = 0;
    while (colocadas < 24 && tentativas++ < 400) { // palmeiras perto das praias
      var angP = rng() * Math.PI * 2, raioP = WORLD * (0.40 + rng() * 0.065);
      var px2 = WORLD / 2 + Math.cos(angP) * raioP, py2 = WORLD / 2 + Math.sin(angP) * raioP;
      if (!livreNatureza(px2, py2)) continue;
      obstaculos.push({ tipo: 'palmeira', x: px2, y: py2, r: 27 + rng() * 11, tom: rng() });
      colocadas++;
    }
    tentativas = 0; colocadas = 0;
    while (colocadas < 24 && tentativas++ < 400) {
      var rx = 120 + rng() * (WORLD - 240), ry = 120 + rng() * (WORLD - 240);
      if (!livreNatureza(rx, ry)) continue;
      obstaculos.push({ tipo: 'pedra', x: rx, y: ry, r: 27 + rng() * 23, tom: rng() });
      colocadas++;
    }
    // Loot: melhor nos pontos famosos (porto/fabrica/centro/farol)
    var loot = [], id = 1;
    var famosos = [[2000, 440], [2050, 600], [385, 815], [490, 740], [1200, 1100], [1310, 1290], [1200, 370], [1760, 1700]];
    var comuns = [[470, 1980], [1600, 1640], [760, 500], [1750, 980], [900, 1620], [1500, 2050], [620, 1450], [1050, 1980]];
    var armasBoas = ['rifle', 'smg', 'sniper', 'escopeta', 'rifle', 'smg'];
    var armas = ['pistola', 'smg', 'rifle', 'pistola', 'escopeta', 'sniper'];
    for (var j = 0; j < 68; j++) {
      var famoso = j < 34;
      var ancora = famoso ? famosos[j % famosos.length] : comuns[j % comuns.length];
      var lx = clamp(ancora[0] + (rng() - 0.5) * 330, 70, WORLD - 70);
      var ly = clamp(ancora[1] + (rng() - 0.5) * 330, 70, WORLD - 70);
      var sorte = rng(), item;
      if (famoso) item = sorte < 0.62 ? armasBoas[Math.floor(rng() * armasBoas.length)] : sorte < 0.84 ? 'colete' : 'kit';
      else item = sorte < 0.52 ? armas[Math.floor(rng() * armas.length)] : sorte < 0.82 ? 'kit' : 'colete';
      loot.push({ id: id++, item: item, x: Math.round(lx), y: Math.round(ly) });
    }
    return { obstaculos: obstaculos, loot: loot };
  }

  // Variantes jogaveis do mesmo motor: purgatorio, kalahari e alpes.
  // Mesmo tamanho/protocolo; mudam layout, pontos famosos e tema visual.
  var MAPAS = ['ilha', 'purgatorio', 'kalahari', 'alpes'];
  function gerarVariante(rng, mapa) {
    var obstaculos = [];
    function casa(cx, cy, w, h) {
      obstaculos.push({ tipo: 'casa', x: cx - w / 2, y: cy - h / 2, w: w, h: h, tom: rng() });
    }
    function caixa(cx, cy) {
      var s = 42 + rng() * 22;
      obstaculos.push({ tipo: 'caixa', x: cx - s / 2, y: cy - s / 2, w: s, h: s, tom: rng() });
    }
    function cluster(cx, cy, qtd, raio) {
      for (var i = 0; i < qtd; i++) {
        var a = (i / qtd) * Math.PI * 2 + rng() * 0.5;
        casa(cx + Math.cos(a) * raio * (0.55 + rng() * 0.6),
             cy + Math.sin(a) * raio * (0.55 + rng() * 0.6),
             120 + rng() * 60, 100 + rng() * 45);
      }
    }
    var famosos = [];
    if (mapa === 'purgatorio') {
      obstaculos.push({ tipo: 'relogio', x: 1200, y: 1045, r: 38, tom: 0 }); // igreja/centro
      obstaculos.push({ tipo: 'farol', x: 1200, y: 260, r: 48, tom: 0 }); // torre norte
      obstaculos.push({ tipo: 'torreFabrica', x: 330, y: 700, r: 62, tom: 0 });
      obstaculos.push({ tipo: 'torre', x: 1780, y: 1780, r: 54, tom: 0 });
      obstaculos.push({ tipo: 'outdoor', x: 1460, y: 1460, w: 235, h: 36, tom: 0 });
      cluster(1200, 1170, 9, 300); cluster(480, 1980, 6, 240); cluster(1980, 480, 6, 250);
      cluster(620, 620, 5, 220); cluster(1800, 1500, 5, 240);
      famosos = [[1200, 1120], [1980, 520], [430, 760], [1200, 380], [1780, 1700]];
    } else if (mapa === 'kalahari') {
      obstaculos.push({ tipo: 'moinho', x: 1640, y: 760, r: 42, tom: 0 });
      obstaculos.push({ tipo: 'relogio', x: 1150, y: 1120, r: 38, tom: 0 }); // ruinas/templo
      obstaculos.push({ tipo: 'torre', x: 430, y: 430, r: 54, tom: 0 });
      obstaculos.push({ tipo: 'outdoor', x: 1420, y: 1500, w: 235, h: 36, tom: 0 });
      cluster(1150, 1200, 7, 290); cluster(520, 1900, 5, 230); cluster(1900, 1750, 5, 240);
      cluster(760, 520, 4, 210); cluster(1850, 1150, 4, 220);
      famosos = [[1150, 1180], [1640, 860], [520, 1920], [430, 540], [1900, 1720]];
    } else { // alpes
      obstaculos.push({ tipo: 'farol', x: 1200, y: 250, r: 48, tom: 0 }); // mirante
      obstaculos.push({ tipo: 'relogio', x: 1240, y: 1060, r: 38, tom: 0 }); // vila alpina
      obstaculos.push({ tipo: 'torre', x: 1800, y: 1760, r: 54, tom: 0 });
      obstaculos.push({ tipo: 'outdoor', x: 1440, y: 1480, w: 235, h: 36, tom: 0 });
      cluster(1200, 1180, 9, 300); cluster(500, 1960, 6, 240); cluster(1960, 520, 6, 250);
      cluster(600, 640, 5, 220); cluster(1780, 1480, 5, 240);
      famosos = [[1200, 1140], [1960, 560], [1200, 370], [500, 1980], [1800, 1680]];
    }
    [[760, 420], [1560, 420], [900, 1620], [2050, 1150], [1050, 2020], [420, 1220]].forEach(function (p) {
      casa(p[0] + (rng() - 0.5) * 40, p[1] + (rng() - 0.5) * 40, 120 + rng() * 50, 100 + rng() * 40);
    });
    famosos.forEach(function (p) {
      caixa(p[0] + (rng() - 0.5) * 110, p[1] + (rng() - 0.5) * 110);
      caixa(p[0] + (rng() - 0.5) * 170, p[1] + (rng() - 0.5) * 170);
    });
    for (var i = 0; i < 16; i++) caixa(180 + rng() * (WORLD - 360), 180 + rng() * (WORLD - 360));
    function livre(x, y) {
      for (var k = 0; k < obstaculos.length; k++) {
        var o = obstaculos[k];
        var ox = o.w ? o.x + o.w / 2 : o.x, oy = o.h ? o.y + o.h / 2 : o.y;
        var orr = o.w ? Math.max(o.w, o.h) / 2 : o.r;
        if (Math.hypot(x - ox, y - oy) < orr + 55) return false;
      }
      return true;
    }
    var qtdArvores = mapa === 'kalahari' ? 26 : 64;
    var tentativas = 0, colocadas = 0;
    while (colocadas < qtdArvores && tentativas++ < 600) {
      var x = 130 + rng() * (WORLD - 260), y = 130 + rng() * (WORLD - 260);
      if (!livre(x, y)) continue;
      obstaculos.push({ tipo: 'arvore', x: x, y: y, r: 26 + rng() * 17, tom: rng() });
      colocadas++;
    }
    tentativas = 0; colocadas = 0;
    var qtdPalmas = mapa === 'kalahari' ? 20 : mapa === 'purgatorio' ? 8 : 0;
    while (colocadas < qtdPalmas && tentativas++ < 400) {
      var px = 150 + rng() * (WORLD - 300), py = 150 + rng() * (WORLD - 300);
      if (mapa === 'kalahari' && Math.hypot(px - 820, py - 1080) > 520 && rng() < 0.7) continue; // oasis
      if (!livre(px, py)) continue;
      obstaculos.push({ tipo: 'palmeira', x: px, y: py, r: 27 + rng() * 11, tom: rng() });
      colocadas++;
    }
    tentativas = 0; colocadas = 0;
    var qtdPedras = mapa === 'alpes' ? 38 : mapa === 'kalahari' ? 34 : 28;
    while (colocadas < qtdPedras && tentativas++ < 500) {
      var rx = 120 + rng() * (WORLD - 240), ry = 120 + rng() * (WORLD - 240);
      if (!livre(rx, ry)) continue;
      obstaculos.push({ tipo: 'pedra', x: rx, y: ry, r: 28 + rng() * 30, tom: rng() });
      colocadas++;
    }
    var loot = [], id = 1;
    var armasBoas = ['rifle', 'smg', 'sniper', 'escopeta', 'rifle', 'smg'];
    var armas = ['pistola', 'smg', 'rifle', 'pistola', 'escopeta', 'sniper'];
    for (var j = 0; j < 68; j++) {
      var famoso = j < 34;
      var ancora = famosos[j % famosos.length];
      var lx = clamp(ancora[0] + (rng() - 0.5) * (famoso ? 330 : 900), 70, WORLD - 70);
      var ly = clamp(ancora[1] + (rng() - 0.5) * (famoso ? 330 : 900), 70, WORLD - 70);
      var sorte = rng(), item;
      if (famoso) item = sorte < 0.62 ? armasBoas[Math.floor(rng() * armasBoas.length)] : sorte < 0.84 ? 'colete' : 'kit';
      else item = sorte < 0.52 ? armas[Math.floor(rng() * armas.length)] : sorte < 0.82 ? 'kit' : 'colete';
      loot.push({ id: id++, item: item, x: Math.round(lx), y: Math.round(ly) });
    }
    return { obstaculos: obstaculos, loot: loot };
  }
  function gerarMapa(rng, mapa) {
    if (mapa && mapa !== 'ilha' && MAPAS.indexOf(mapa) >= 0) return gerarVariante(rng, mapa);
    return gerarIlha(rng);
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
    var mapaId = MAPAS.indexOf(opcoes.mapa) >= 0 ? opcoes.mapa : 'ilha';
    var mapa = gerarMapa(rng, mapaId);
    var estado = {
      tempo: 0, encerrada: false, vencedorId: null, mapa: mapaId,
      modo: opcoes.modo === 'contra' ? 'contra' : 'br',
      placar: { 0: 0, 1: 0 }, rodada: 1, rodadaPausa: 0,
      obstaculos: mapa.obstaculos, loot: mapa.loot,
      lutadores: [], balas: [], eventos: [],
      zona: { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, alvoX: WORLD / 2, alvoY: WORLD / 2, alvoR: WORLD * 0.72, fase: 0, timer: 26, encolhendo: false, dps: 2 },
      rng: rng, proxBala: 1
    };
    if (estado.modo === 'contra') { estado.zona.r = 1750; estado.zona.alvoR = 1750; estado.zona.timer = 9999; }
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
      var spawns = [[540, 1760], [1820, 820], [560, 560], [1820, 1980], [1200, 520], [1200, 1980]];
      var idxEq = equipes.indexOf(eq);
      var spawn = equipes.length > 6
        ? [1200 + Math.cos(idxEq / equipes.length * Math.PI * 2) * 760, 1200 + Math.sin(idxEq / equipes.length * Math.PI * 2) * 760]
        : spawns[idxEq % spawns.length];
      var cx = spawn[0], cy = spawn[1];
      var ang = Math.atan2(WORLD / 2 - cy, WORLD / 2 - cx);
      var x = cx + ((posEquipe - 1) % 2) * 74 - 37 + (rng() - 0.5) * 26;
      var y = cy + Math.floor((posEquipe - 1) / 2) * 74 - 37 + (rng() - 0.5) * 26;
      // nunca nascer dentro de casa/obstaculo: procura o ponto livre mais perto
      var bloqueado = function (px, py) {
        return mapa.obstaculos.some(function (o) { return colideObstaculo(o, px, py, 34); });
      };
      if (bloqueado(x, y)) {
        var achou = false;
        for (var raio = 60; raio <= 420 && !achou; raio += 45) {
          for (var k = 0; k < 12 && !achou; k++) {
            var px = clamp(x + Math.cos(k / 12 * Math.PI * 2) * raio, 80, WORLD - 80);
            var py = clamp(y + Math.sin(k / 12 * Math.PI * 2) * raio, 80, WORLD - 80);
            if (!bloqueado(px, py)) { x = px; y = py; achou = true; }
          }
        }
      }
      estado.lutadores.push({
        id: cfg.id, nome: cfg.nome, bot: !!cfg.bot, cor: cfg.cor || COLORS[idx % COLORS.length],
        personagem: PERSONAGENS.indexOf(cfg.personagem) >= 0 ? cfg.personagem : PERSONAGENS[idx % PERSONAGENS.length],
        avatar: (typeof cfg.avatar === 'number' && cfg.avatar >= 0 && cfg.avatar < 32) ? cfg.avatar | 0 : (idx * 7 + 3) % 32,
        jogadorId: cfg.jogadorId || null, nivel: cfg.nivel || null,
        pontosRank: typeof cfg.pontosRank === 'number' ? cfg.pontosRank : null,
        statsPub: cfg.statsPub || null, curtidas: cfg.curtidas || 0,
        visual: cfg.visual || null, spawnX: x, spawnY: y, spawnAngulo: ang, tiros: 0, acertos: 0,
        equipe: cfg.equipe || 0, principal: !!cfg.principal,
        x: x, y: y, vx: 0, vy: 0, angulo: ang, vida: 200, vidaMax: 200, vivo: true,
        slots: [{ tipo: 'pistola', municao: WEAPONS.pistola.balas, reserva: 48 }, null],
        slotAtual: 0, recarregando: 0, cooldown: 0, agachado: false,
        kits: 1, colete: 0, eliminacoes: 0, eliminacoesCabeca: 0, tirosCabeca: 0, colocacao: null, curando: 0,
        dashCd: 0, dashTempo: 0, passo: 0, movendo: false, velocidade: 0, correndo: false,
        emote: null, emoteAte: 0, ultimoDanoDe: null,
        entrada: { mx: 0, my: 0, mira: ang, atirar: false, recarregar: false, curar: false, dash: false, correr: false, agachar: false, mirando: false, trocar: -1, emote: null },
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

  function aplicarDano(estado, vitima, dano, atacanteId, causa, cabeca) {
    if (!vitima.vivo || estado.encerrada) return;
    var final = dano * (1 - vitima.colete * 0.18);
    vitima.vida -= final;
    vitima.curando = 0;
    if (atacanteId) vitima.ultimoDanoDe = atacanteId;
    estado.eventos.push({ tipo: 'dano', id: vitima.id, x: vitima.x, y: vitima.y, valor: Math.round(final), cabeca: !!cabeca, atacanteId: atacanteId || null });
    if (vitima.vida <= 0) {
      vitima.vida = 0; vitima.vivo = false;
      var restantes = vivos(estado).length;
      var equipesVivas = {};
      vivos(estado).forEach(function (o) { equipesVivas[o.equipe] = true; });
      vitima.colocacao = Object.keys(equipesVivas).length + (equipesVivas[vitima.equipe] ? 0 : 1);
      var matador = null;
      estado.lutadores.forEach(function (l) { if (l.id === atacanteId) matador = l; });
      if (matador && matador.id !== vitima.id) {
        matador.eliminacoes++;
        if (cabeca) matador.eliminacoesCabeca++;
      }
      estado.eventos.push({
        tipo: 'morte', id: vitima.id, nome: vitima.nome,
        matadorId: matador ? matador.id : null, matadorNome: matador ? matador.nome : (causa === 'zona' ? 'A zona' : '—'),
        causa: causa || 'tiro', cabeca: !!cabeca, x: vitima.x, y: vitima.y
      });
      // solta kit e arma onde caiu
      estado.loot.push({ id: 10000 + estado.proxBala++, item: 'kit', x: Math.round(vitima.x + 18), y: Math.round(vitima.y) });
      if (Object.keys(equipesVivas).length <= 1 && estado.modo === 'contra' && !estado.rodadaPausa) {
        var vencedorRodada = vivos(estado)[0] ? vivos(estado)[0].equipe : (vitima.equipe === 0 ? 1 : 0);
        estado.placar[vencedorRodada] = (estado.placar[vencedorRodada] || 0) + 1;
        estado.eventos.push({ tipo: 'rodada', vencedorEquipe: vencedorRodada,
          placar: { 0: estado.placar[0] || 0, 1: estado.placar[1] || 0 }, rodada: estado.rodada });
        if (estado.placar[vencedorRodada] >= 4) {
          estado.encerrada = true;
          estado.vencedorEquipe = vencedorRodada;
          estado.vencedorId = vivos(estado)[0] ? vivos(estado)[0].id : null;
          vivos(estado).forEach(function (o) { o.colocacao = 1; });
          estado.lutadores.forEach(function (o) { if (o.equipe !== vencedorRodada) o.colocacao = 2; });
          estado.eventos.push({ tipo: 'fim', vencedorId: estado.vencedorId, vencedorEquipe: vencedorRodada });
        } else {
          estado.rodadaPausa = 3.2;
        }
      } else if (Object.keys(equipesVivas).length <= 1 && estado.modo !== 'contra') {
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
    if (!slot || slot.municao <= 0) { if (l.entrada.recarregarAuto !== false) iniciarRecarga(l); return; }
    l.cooldown = arma.cadencia;
    slot.municao--;
    l.tiros++;
    var precisao = (l.agachado ? 0.45 : 1) * (l.entrada.mirando ? 0.4 : 1) *
      clamp(typeof l.entrada.precisao === 'number' ? l.entrada.precisao : 1, 0.45, 1.6);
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
    if (slot.municao === 0 && l.entrada.recarregarAuto !== false) iniciarRecarga(l);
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
    var inimigo = null, melhor = 720 * 720;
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
      if (dInimigo < alcance && (dInimigo < 240 || !pontoBloqueado(estado.obstaculos, (l.x + inimigo.x) / 2, (l.y + inimigo.y) / 2))) {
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
    if (estado.modo === 'contra' && estado.rodadaPausa > 0) {
      estado.rodadaPausa -= dt;
      if (estado.rodadaPausa <= 0) {
        estado.rodada++;
        estado.balas = [];
        estado.lutadores.forEach(function (l) {
          l.vivo = true; l.vida = l.vidaMax; l.x = l.spawnX; l.y = l.spawnY;
          l.angulo = l.spawnAngulo; l.colocacao = null; l.recarregando = 0; l.curando = 0;
          l.kits = Math.max(l.kits, 1);
          l.slots.forEach(function (sl) { if (sl) { sl.municao = WEAPONS[sl.tipo].balas; sl.reserva = Math.max(sl.reserva, WEAPONS[sl.tipo].balas * 2); } });
        });
        estado.eventos.push({ tipo: 'novaRodada', rodada: estado.rodada,
          placar: { 0: estado.placar[0] || 0, 1: estado.placar[1] || 0 } });
      }
      return;
    }
    if (estado.modo !== 'contra') atualizarZona(estado, dt);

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
      l.velocidade = l.movendo ? mag * vel : 0;
      l.correndo = !!(e.correr && l.movendo && !e.atirar);
      if (l.movendo) l.passo += dt * (2.2 + l.velocidade / 26); // passada acompanha a velocidade
      // emote: toca parado, cancela ao andar/atirar
      if (e.emote && EMOTES[e.emote] && !l.movendo && !e.atirar) {
        l.emote = e.emote; l.emoteAte = estado.tempo + EMOTES[e.emote];
        estado.eventos.push({ tipo: 'emote', id: l.id, emote: e.emote });
      }
      e.emote = null;
      if (l.movendo || e.atirar || estado.tempo > l.emoteAte) l.emote = null;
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
            var cabeca = dist2(b.x, b.y, alvo.x, alvo.y) < 9 * 9;
            if (cabeca) {
              var atirador = estado.lutadores.filter(function (l2) { return l2.id === b.dono; })[0];
              if (atirador) atirador.tirosCabeca++;
            }
            var donoBala = estado.lutadores.filter(function (l3) { return l3.id === b.dono; })[0];
            if (donoBala) donoBala.acertos++;
            aplicarDano(estado, alvo, cabeca ? b.dano * 1.6 : b.dano, b.dono, 'tiro', cabeca);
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
      vivos: vivos(estado).length, total: estado.totalInicial, modo: estado.modo,
      placar: { 0: estado.placar[0] || 0, 1: estado.placar[1] || 0 }, rodada: estado.rodada,
      rodadaPausa: Math.max(0, Math.round(estado.rodadaPausa * 10) / 10),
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
          eliminacoes: l.eliminacoes, eliminacoesCabeca: l.eliminacoesCabeca, tirosCabeca: l.tirosCabeca,
          colocacao: l.colocacao, avatar: l.avatar, jogadorId: l.jogadorId, nivel: l.nivel,
          pontosRank: l.pontosRank, statsPub: l.statsPub, curtidas: l.curtidas,
          movendo: l.movendo, passo: Math.round(l.passo * 10) / 10, curando: l.curando > 0,
          personagem: l.personagem, visual: l.visual, tiros: l.tiros, acertos: l.acertos, dash: l.dashTempo > 0,
          velocidade: Math.round(l.velocidade || 0), correndo: !!l.correndo,
          emote: estado.encerrada && l.vivo && l.equipe === estado.vencedorEquipe ? 'dance_01' : l.emote,
          atirando: l.cooldown > 0 && l.vivo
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
    WORLD: WORLD, WEAPONS: WEAPONS, BOT_NAMES: BOT_NAMES, COLORS: COLORS, MAPAS: MAPAS, PERSONAGENS: PERSONAGENS,
    EMOTES: EMOTES, novaPartida: novaPartida, passo: passo, snapshot: snapshot, vivos: vivos
  };
});
