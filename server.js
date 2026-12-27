'use strict';
/*
 * THS ARENA ROYALE 3D — servidor multiplayer online.
 * Node + WebSocket. Salas por codigo de 4 letras (ate 8 jogadores reais,
 * todos no mesmo esquadrao), partida rapida, bots preenchem a ilha.
 * O servidor e autoritativo: roda o mesmo motor do jogo (engine.js) e
 * decide vida, dano, zona, mortes e vencedor. Cliente so manda comandos.
 */
const http = require('http');
const { WebSocketServer } = require('ws');
const E = require('./engine.js');

const PORT = process.env.PORT || 3000;
const MAX_JOGADORES_SALA = 8;
const TOTAL_COMBATENTES = 12; // humanos + bots
const TICK_MS = 50; // 20x/s

const servidorHttp = http.createServer((req, res) => {
  if (req.url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, jogo: 'THS ARENA ROYALE 3D', salas: salas.size, perfis: perfis.size }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<h1>THS ARENA ROYALE 3D</h1><p>Servidor online do jogo. Abra o jogo no celular e toque em ONLINE.</p>');
});

const wss = new WebSocketServer({ server: servidorHttp });
const salas = new Map(); // codigo -> sala
// Perfis publicos por ID do jogador, em MEMORIA enquanto o servidor estiver
// no ar (plano gratuito sem banco permanente): avatar, nivel, patente,
// estatisticas publicas e curtidas recebidas.
const perfis = new Map(); // jogadorId -> perfil
const curtidasFeitas = new Set(); // "quemId>alvoId" (1 curtida por par)
let proxId = 1;

function novoCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let codigo;
  do {
    codigo = Array.from({ length: 4 }, () => letras[(Math.random() * letras.length) | 0]).join('');
  } while (salas.has(codigo));
  return codigo;
}
function enviar(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function perfilPublicoDe(j) {
  const p = j.jogadorId ? perfis.get(j.jogadorId) : null;
  return {
    id: j.id, nome: j.nome, jogadorId: j.jogadorId || null,
    avatar: p ? p.avatar : 0, personagem: personagemLimpo(j.personagem),
    nivel: p ? p.nivel : null, pontosRank: p ? p.pontosRank : null,
    curtidas: p ? p.curtidas : 0, stats: p ? p.stats : null
  };
}
function enviarSala(sala) {
  const jogadores = [...sala.jogadores.values()].map(perfilPublicoDe);
  sala.jogadores.forEach((j) => {
    enviar(j.ws, { tipo: 'sala', codigo: sala.codigo, dono: sala.dono, meuId: j.id, jogadores, mapa: sala.mapa || 'ilha' });
  });
}
function criarSala(dono, rapida) {
  const sala = {
    codigo: novoCodigo(), dono: dono.id, rapida: !!rapida,
    jogadores: new Map(), estado: null, timer: null, encerradaEm: null, mapa: 'ilha'
  };
  salas.set(sala.codigo, sala);
  return sala;
}
function entrarNaSala(sala, jogador) {
  jogador.sala = sala;
  sala.jogadores.set(jogador.id, jogador);
  enviarSala(sala);
}
function sairDaSala(jogador, avisar) {
  const sala = jogador.sala;
  if (!sala) return;
  sala.jogadores.delete(jogador.id);
  jogador.sala = null;
  if (sala.jogadores.size === 0) {
    if (sala.timer) clearInterval(sala.timer);
    salas.delete(sala.codigo);
    return;
  }
  if (sala.dono === jogador.id) sala.dono = sala.jogadores.keys().next().value;
  if (avisar !== false && !sala.estado) enviarSala(sala);
}
const CORES_PERSONAGEM = { 'theus-roxo': '#a855f7', 'theus-vermelho': '#ef4444', 'theus-azul': '#06b6d4',
  'theus-dourado': '#f59e0b', 'theus-neve': '#e2e8f0', 'theus-verde': '#22c55e', mia: '#ec4899', brutus: '#eab308' };
function personagemLimpo(p) { return E.PERSONAGENS.indexOf(p) >= 0 ? p : 'theus-roxo'; }
function numLimpo(v, min, max) {
  const n = Math.floor(Number(v) || 0);
  return Math.max(min, Math.min(max, n));
}
function aplicarPerfil(jogador, msg) {
  jogador.nome = nomeLimpo(msg.nome);
  jogador.personagem = personagemLimpo(msg.personagem);
  const p = msg.perfil;
  if (!p || typeof p !== 'object') return;
  const id = String(p.jogadorId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16);
  if (!id) return;
  jogador.jogadorId = id;
  const anterior = perfis.get(id);
  const st = (p.stats && typeof p.stats === 'object') ? p.stats : {};
  perfis.set(id, {
    jogadorId: id, nome: jogador.nome,
    avatar: numLimpo(p.avatar, 0, 31),
    personagem: personagemLimpo(p.personagem || msg.personagem),
    nivel: numLimpo(p.nivel, 1, 999),
    pontosRank: numLimpo(p.pontosRank, 0, 999999),
    // curtidas: o maior entre o que o aparelho salvou e o que o servidor contou
    curtidas: Math.max(anterior ? anterior.curtidas : 0, numLimpo(p.curtidas, 0, 999999)),
    stats: {
      partidas: numLimpo(st.partidas, 0, 999999), vitorias: numLimpo(st.vitorias, 0, 999999),
      eliminacoes: numLimpo(st.eliminacoes, 0, 999999), mortes: numLimpo(st.mortes, 0, 999999),
      eliminacoesCabeca: numLimpo(st.eliminacoesCabeca, 0, 999999)
    },
    atualizadoEm: Date.now()
  });
}
function nomeLimpo(nome) {
  const n = String(nome || 'Jogador').replace(/[<>"'&]/g, '').trim().slice(0, 14);
  return n || 'Jogador';
}

function iniciarPartida(sala) {
  if (sala.estado) return;
  const humanos = [...sala.jogadores.values()];
  const usados = humanos.map((h) => h.nome);
  const nomesBot = E.BOT_NAMES.filter((n) => usados.indexOf(n) < 0)
    .sort(() => Math.random() - 0.5);
  const lutadores = humanos.map((h) => {
    const pub = perfilPublicoDe(h);
    return {
      id: h.id, nome: h.nome, equipe: 0, principal: true,
      personagem: personagemLimpo(h.personagem), cor: CORES_PERSONAGEM[personagemLimpo(h.personagem)],
      avatar: pub.avatar, jogadorId: pub.jogadorId, nivel: pub.nivel,
      pontosRank: pub.pontosRank, statsPub: pub.stats, curtidas: pub.curtidas
    };
  });
  const qtdBots = TOTAL_COMBATENTES - humanos.length;
  for (let i = 0; i < qtdBots; i++) {
    // 3 bots aliados completam o esquadrao (se houver vaga), resto e inimigo
    const equipe = i < Math.max(0, 4 - humanos.length) ? 0 : (i % 2 === 0 ? 1 : 2);
    lutadores.push({ id: 'bot' + i + '_' + sala.codigo, nome: nomesBot[i % nomesBot.length], bot: true, equipe });
  }
  sala.estado = E.novaPartida({ lutadores, mapa: sala.mapa || 'ilha' });
  const foto = E.snapshot(sala.estado);
  sala.jogadores.forEach((j) => {
    enviar(j.ws, { tipo: 'comecou', meuId: j.id, obstaculos: sala.estado.obstaculos, foto, mapa: sala.mapa || 'ilha' });
  });
  sala.timer = setInterval(() => {
    if (!salas.has(sala.codigo)) { clearInterval(sala.timer); return; }
    E.passo(sala.estado, TICK_MS / 1000);
    const snap = E.snapshot(sala.estado);
    sala.jogadores.forEach((j) => enviar(j.ws, { tipo: 'estado', foto: snap }));
    if (sala.estado.encerrada) {
      if (!sala.encerradaEm) sala.encerradaEm = Date.now();
      if (Date.now() - sala.encerradaEm > 15000) {
        clearInterval(sala.timer);
        sala.jogadores.forEach((j) => { j.sala = null; enviar(j.ws, { tipo: 'salaEncerrada' }); });
        salas.delete(sala.codigo);
      }
    }
  }, TICK_MS);
}

wss.on('connection', (ws) => {
  const jogador = { id: 'j' + proxId++, nome: 'Jogador', personagem: 'theus-roxo', jogadorId: null, ws, sala: null };
  ws.on('message', (dados) => {
    let msg;
    try { msg = JSON.parse(dados.toString()); } catch (e) { return; }
    if (msg.tipo === 'ping') { enviar(ws, { tipo: 'pong', t: msg.t }); return; }
    if (msg.tipo === 'ola') {
      aplicarPerfil(jogador, msg);
      if (jogador.sala && !jogador.sala.estado) enviarSala(jogador.sala);
      return;
    }
    if (msg.tipo === 'curtir') {
      const alvoId = String(msg.alvoId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16);
      if (!jogador.jogadorId || !alvoId || alvoId === jogador.jogadorId) return;
      const alvo = perfis.get(alvoId);
      if (!alvo) return;
      const chave = jogador.jogadorId + '>' + alvoId;
      if (!curtidasFeitas.has(chave)) {
        curtidasFeitas.add(chave);
        alvo.curtidas++;
      }
      enviar(ws, { tipo: 'curtidas', jogadorId: alvoId, curtidas: alvo.curtidas });
      // avisa o alvo se estiver conectado (em qualquer sala)
      salas.forEach((sala) => sala.jogadores.forEach((j) => {
        if (j.jogadorId === alvoId) enviar(j.ws, { tipo: 'curtidas', jogadorId: alvoId, curtidas: alvo.curtidas });
      }));
      return;
    }
    if (msg.tipo === 'criar') {
      aplicarPerfil(jogador, msg);
      sairDaSala(jogador);
      const sala = criarSala(jogador, false);
      if (E.MAPAS.indexOf(msg.mapa) >= 0) sala.mapa = msg.mapa;
      entrarNaSala(sala, jogador);
      return;
    }
    if (msg.tipo === 'rapida') {
      aplicarPerfil(jogador, msg);
      sairDaSala(jogador);
      let sala = [...salas.values()].find((s) => s.rapida && !s.estado && s.jogadores.size < MAX_JOGADORES_SALA);
      if (!sala) sala = criarSala(jogador, true);
      entrarNaSala(sala, jogador);
      // partida rapida comeca sozinha em 6s (da tempo de mais gente entrar)
      if (!sala.inicioAgendado) {
        sala.inicioAgendado = setTimeout(() => { if (salas.has(sala.codigo)) iniciarPartida(sala); }, 6000);
        sala.jogadores.forEach((j) => enviar(j.ws, { tipo: 'erro', mensagem: 'Partida rápida começa em 6 segundos... ⏳' }));
      }
      return;
    }
    if (msg.tipo === 'entrar') {
      aplicarPerfil(jogador, msg);
      const codigo = String(msg.codigo || '').toUpperCase().trim();
      const sala = salas.get(codigo);
      if (!sala) { enviar(ws, { tipo: 'erro', mensagem: 'Sala ' + codigo + ' não encontrada. Confira o código!' }); return; }
      if (sala.estado) { enviar(ws, { tipo: 'erro', mensagem: 'Essa partida já começou. Peça um código novo!' }); return; }
      if (sala.jogadores.size >= MAX_JOGADORES_SALA) { enviar(ws, { tipo: 'erro', mensagem: 'Sala cheia (8 jogadores).' }); return; }
      sairDaSala(jogador);
      entrarNaSala(sala, jogador);
      return;
    }
    if (msg.tipo === 'mapa') {
      const sala = jogador.sala;
      if (sala && sala.dono === jogador.id && !sala.estado && E.MAPAS.indexOf(msg.mapa) >= 0) {
        sala.mapa = msg.mapa;
        enviarSala(sala);
      }
      return;
    }
    if (msg.tipo === 'chat') {
      const sala = jogador.sala;
      const texto = String(msg.texto || '').replace(/[<>]/g, '').trim().slice(0, 120);
      const agora = Date.now();
      if (!sala || !texto || agora - (jogador.ultimoChat || 0) < 700) return;
      jogador.ultimoChat = agora;
      sala.jogadores.forEach((j) => enviar(j.ws, { tipo: 'chat', nome: jogador.nome, texto }));
      return;
    }
    if (msg.tipo === 'iniciar') {
      const sala = jogador.sala;
      if (sala && sala.dono === jogador.id) iniciarPartida(sala);
      return;
    }
    if (msg.tipo === 'entrada') {
      const sala = jogador.sala;
      if (!sala || !sala.estado) return;
      const eu = sala.estado.lutadores.find((l) => l.id === jogador.id);
      if (!eu || !eu.vivo) return;
      const num = (v, min, max) => Math.max(min, Math.min(max, Number(v) || 0));
      eu.entrada.mx = num(msg.mx, -1, 1);
      eu.entrada.my = num(msg.my, -1, 1);
      if (typeof msg.mira === 'number' && isFinite(msg.mira)) eu.entrada.mira = msg.mira;
      eu.entrada.atirar = !!msg.atirar;
      eu.entrada.recarregar = !!msg.recarregar;
      eu.entrada.curar = !!msg.curar;
      eu.entrada.dash = !!msg.dash;
      eu.entrada.correr = !!msg.correr;
      eu.entrada.agachar = !!msg.agachar;
      eu.entrada.mirando = !!msg.mirando;
      if (typeof msg.trocar === 'number' && msg.trocar >= 0) eu.entrada.trocar = msg.trocar;
      if (msg.emote && E.EMOTES[msg.emote]) eu.entrada.emote = msg.emote;
      return;
    }
  });
  ws.on('close', () => sairDaSala(jogador));
  ws.on('error', () => sairDaSala(jogador));
});

servidorHttp.listen(PORT, () => {
  console.log('THS ARENA ROYALE 3D servidor na porta ' + PORT);
});
