'use strict';
/*
 * THS ARENA ROYALE 3D — servidor multiplayer online.
 * Node + WebSocket. Salas por codigo de 4 letras (ate 8 jogadores reais,
 * todos no mesmo esquadrao), partida rapida, bots preenchem a ilha.
 * O servidor e autoritativo: roda o mesmo motor do jogo (engine.js) e
 * decide vida, dano, zona, mortes e vencedor. Cliente so manda comandos.
 */
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const E = require('./engine.js');

const PORT = process.env.PORT || 3000;
const MAX_JOGADORES_SALA = 8;
const TOTAL_COMBATENTES = 12; // humanos + bots
const TICK_MS = 50; // 20x/s

const servidorHttp = http.createServer((req, res) => {
  if (req.url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, jogo: 'THS ARENA ROYALE 3D', versao: '2.2.0', salas: salas.size, perfis: perfis.size, contas: contas.size }));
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
// Contas em MEMORIA (Render Free sem banco permanente): usuario -> {salt, hash, progresso}
const contas = new Map();
const tokens = new Map(); // token -> usuario
const conectados = new Map(); // jogadorId -> jogador (presenca/convites)
const MODOS = ['solo', 'duo', 'squad', 'contra'];
function modoLimpo(m) { return MODOS.indexOf(m) >= 0 ? m : 'squad'; }
function visualLimpo(v) {
  if (!v || typeof v !== 'object') return null;
  const cor = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? String(c) : null;
  const ac = ['nenhum', 'bone', 'oculos', 'faixa', 'fone', 'mascara'].indexOf(v.acessorio) >= 0 ? v.acessorio : 'nenhum';
  return { mochilaCor: cor(v.mochilaCor), acessorio: ac, acessorioCor: cor(v.acessorioCor), calcadoCor: cor(v.calcadoCor) };
}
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
    visual: p ? p.visual : null,
    nivel: p ? p.nivel : null, pontosRank: p ? p.pontosRank : null,
    curtidas: p ? p.curtidas : 0, stats: p ? p.stats : null
  };
}
function enviarSala(sala) {
  const jogadores = [...sala.jogadores.values()].map(perfilPublicoDe);
  sala.jogadores.forEach((j) => {
    enviar(j.ws, { tipo: 'sala', codigo: sala.codigo, dono: sala.dono, meuId: j.id, jogadores, mapa: sala.mapa || 'ilha', modo: sala.modo || 'squad' });
  });
}
function criarSala(dono, rapida) {
  const sala = {
    codigo: novoCodigo(), dono: dono.id, rapida: !!rapida,
    jogadores: new Map(), estado: null, timer: null, encerradaEm: null, mapa: 'ilha', modo: 'squad'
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
  if (msg.perfil && msg.perfil.jogadorId) {
    jogador.jogadorId = String(msg.perfil.jogadorId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 16);
    if (jogador.jogadorId) conectados.set(jogador.jogadorId, jogador);
  }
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
    visual: visualLimpo(p.visual),
    nivel: numLimpo(p.nivel, 1, 999),
    pontosRank: numLimpo(p.pontosRank, 0, 999999),
    // curtidas: o maior entre o que o aparelho salvou e o que o servidor contou
    curtidas: Math.max(anterior ? anterior.curtidas : 0, numLimpo(p.curtidas, 0, 999999)),
    stats: {
      partidas: numLimpo(st.partidas, 0, 999999), vitorias: numLimpo(st.vitorias, 0, 999999),
      eliminacoes: numLimpo(st.eliminacoes, 0, 999999), mortes: numLimpo(st.mortes, 0, 999999),
      eliminacoesCabeca: numLimpo(st.eliminacoesCabeca, 0, 999999),
      derrotas: numLimpo(st.derrotas, 0, 999999),
      precisao: numLimpo(st.precisao, 0, 100)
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
  const modo = modoLimpo(sala.modo);
  const humanos = [...sala.jogadores.values()].slice(0, modo === 'contra' ? 8 : MAX_JOGADORES_SALA);
  const usados = humanos.map((h) => h.nome);
  const nomesBot = E.BOT_NAMES.filter((n) => usados.indexOf(n) < 0)
    .sort(() => Math.random() - 0.5);
  const equipeHumano = (idx) => {
    if (modo === 'solo') return idx;
    if (modo === 'duo') return Math.floor(idx / 2);
    if (modo === 'contra') return idx < Math.ceil(humanos.length / 2) ? 0 : 1;
    return 0; // squad: todos juntos
  };
  const lutadores = humanos.map((h, idx) => {
    const pub = perfilPublicoDe(h);
    return {
      id: h.id, nome: h.nome, equipe: equipeHumano(idx), principal: true,
      personagem: personagemLimpo(h.personagem), cor: CORES_PERSONAGEM[personagemLimpo(h.personagem)],
      avatar: pub.avatar, jogadorId: pub.jogadorId, nivel: pub.nivel,
      pontosRank: pub.pontosRank, statsPub: pub.stats, curtidas: pub.curtidas, visual: pub.visual
    };
  });
  const totalAlvo = modo === 'contra' ? 8 : TOTAL_COMBATENTES;
  const qtdBots = Math.max(0, totalAlvo - humanos.length);
  const contagem = {};
  lutadores.forEach((l) => { contagem[l.equipe] = (contagem[l.equipe] || 0) + 1; });
  for (let i = 0; i < qtdBots; i++) {
    let equipe;
    if (modo === 'solo') equipe = humanos.length + i;
    else if (modo === 'duo') {
      equipe = 0;
      while ((contagem[equipe] || 0) >= 2) equipe++;
    } else if (modo === 'contra') {
      equipe = (contagem[0] || 0) <= (contagem[1] || 0) ? 0 : 1;
      if ((contagem[equipe] || 0) >= 4) equipe = 1 - equipe;
    } else {
      equipe = i < Math.max(0, 4 - humanos.length) ? 0 : (i % 2 === 0 ? 1 : 2);
    }
    contagem[equipe] = (contagem[equipe] || 0) + 1;
    lutadores.push({ id: 'bot' + i + '_' + sala.codigo, nome: nomesBot[i % nomesBot.length], bot: true, equipe });
  }
  sala.estado = E.novaPartida({ lutadores, mapa: sala.mapa || 'ilha', modo: modo === 'contra' ? 'contra' : 'br' });
  const foto = E.snapshot(sala.estado);
  sala.jogadores.forEach((j) => {
    enviar(j.ws, { tipo: 'comecou', meuId: j.id, obstaculos: sala.estado.obstaculos, foto, mapa: sala.mapa || 'ilha', modo });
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

function hashSenha(senha, salt) {
  return crypto.scryptSync(String(senha), salt, 64).toString('hex');
}
function novoToken(usuario) {
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, usuario);
  return token;
}
function progressoLimpo(prog) {
  if (!prog || typeof prog !== 'object') return null;
  const json = JSON.stringify(prog);
  if (json.length > 120000) return null;
  return JSON.parse(json);
}
function tratarConta(jogador, msg) {
  const ws = jogador.ws;
  if (msg.tipo === 'contaToken') {
    const usuario = tokens.get(String(msg.token || ''));
    if (usuario && contas.has(usuario)) jogador.conta = usuario;
    return;
  }
  if (msg.tipo === 'contaSalvar' || msg.tipo === 'contaBaixar') {
    const usuario = tokens.get(String(msg.token || ''));
    if (!usuario || !contas.has(usuario)) {
      enviar(ws, { tipo: 'contaErro', mensagem: 'Sessão da conta expirada. Entre de novo.' });
      return;
    }
    if (msg.tipo === 'contaSalvar') {
      const prog = progressoLimpo(msg.progresso);
      if (prog) contas.get(usuario).progresso = prog;
      enviar(ws, { tipo: 'contaSalvo' });
    } else {
      enviar(ws, { tipo: 'contaOk', usuario, token: msg.token,
        progresso: contas.get(usuario).progresso, mensagem: 'Progresso baixado da conta!' });
    }
    return;
  }
  const usuario = String(msg.usuario || '').trim();
  const senha = String(msg.senha || '');
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(usuario) || senha.length < 4 || senha.length > 40) {
    enviar(ws, { tipo: 'contaErro', mensagem: 'Usuário ou senha inválidos.' });
    return;
  }
  if (msg.tipo === 'contaCriar') {
    if (contas.has(usuario)) {
      enviar(ws, { tipo: 'contaErro', mensagem: 'Esse usuário já existe. Toque em ENTRAR.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    contas.set(usuario, { salt, hash: hashSenha(senha, salt), progresso: progressoLimpo(msg.progresso) });
    jogador.conta = usuario;
    enviar(ws, { tipo: 'contaOk', usuario, token: novoToken(usuario),
      mensagem: 'Conta criada! Seu progresso foi salvo nela.' });
    return;
  }
  // contaEntrar
  const conta = contas.get(usuario);
  if (!conta) {
    enviar(ws, { tipo: 'contaErro', mensagem: 'Conta não encontrada (o servidor pode ter reiniciado). Crie a conta de novo.' });
    return;
  }
  const tentativa = hashSenha(senha, conta.salt);
  if (!crypto.timingSafeEqual(Buffer.from(tentativa, 'hex'), Buffer.from(conta.hash, 'hex'))) {
    enviar(ws, { tipo: 'contaErro', mensagem: 'Senha errada. Confira e tente de novo.' });
    return;
  }
  jogador.conta = usuario;
  enviar(ws, { tipo: 'contaOk', usuario, token: novoToken(usuario),
    progresso: conta.progresso, mensagem: 'Bem-vindo de volta, ' + usuario + '!' });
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
      sala.modo = modoLimpo(msg.modo);
      entrarNaSala(sala, jogador);
      return;
    }
    if (msg.tipo === 'rapida') {
      aplicarPerfil(jogador, msg);
      sairDaSala(jogador);
      const modoRapida = modoLimpo(msg.modo);
      let sala = [...salas.values()].find((s) => s.rapida && !s.estado && s.modo === modoRapida && s.jogadores.size < MAX_JOGADORES_SALA);
      if (!sala) { sala = criarSala(jogador, true); sala.modo = modoRapida; if (E.MAPAS.indexOf(msg.mapa) >= 0) sala.mapa = msg.mapa; }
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
    if (msg.tipo === 'modo') {
      const sala = jogador.sala;
      if (sala && sala.dono === jogador.id && !sala.estado) {
        sala.modo = modoLimpo(msg.modo);
        enviarSala(sala);
      }
      return;
    }
    if (msg.tipo === 'presenca') {
      const online = {};
      (Array.isArray(msg.ids) ? msg.ids.slice(0, 40) : []).forEach((id) => {
        const limpo = String(id).replace(/[^A-Za-z0-9-]/g, '').slice(0, 16);
        const outro = conectados.get(limpo);
        online[limpo] = !!(outro && outro.ws.readyState === 1);
      });
      enviar(ws, { tipo: 'presenca', online });
      return;
    }
    if (msg.tipo === 'buscar') {
      const termo = String(msg.termo || '').trim().toLowerCase().slice(0, 20);
      const resultados = [];
      if (termo.length >= 2) {
        perfis.forEach((p) => {
          if (p.jogadorId === jogador.jogadorId) return;
          if (p.nome.toLowerCase().includes(termo) || p.jogadorId.toLowerCase().includes(termo)) {
            const outro = conectados.get(p.jogadorId);
            resultados.push({ jogadorId: p.jogadorId, nome: p.nome, avatar: p.avatar,
              nivel: p.nivel, online: !!(outro && outro.ws.readyState === 1) });
          }
        });
      }
      enviar(ws, { tipo: 'busca', resultados: resultados.slice(0, 10) });
      return;
    }
    if (msg.tipo === 'onlineAgora') {
      const lista = [];
      conectados.forEach((j, id) => {
        if (j.ws.readyState !== 1 || id === jogador.jogadorId) return;
        const p = perfis.get(id);
        lista.push({ jogadorId: id, nome: j.nome, nivel: p ? p.nivel : null, avatar: p ? p.avatar : 0 });
      });
      enviar(ws, { tipo: 'onlineAgora', jogadores: lista.slice(0, 30) });
      return;
    }
    if (msg.tipo === 'convidar') {
      const sala = jogador.sala;
      const alvoId = String(msg.alvoId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16);
      if (!sala || sala.estado) { enviar(ws, { tipo: 'conviteErro', mensagem: 'Crie uma sala primeiro para convidar.' }); return; }
      const alvo = conectados.get(alvoId);
      if (!alvo || alvo.ws.readyState !== 1) {
        enviar(ws, { tipo: 'conviteErro', mensagem: 'Esse amigo não está online agora.' });
        return;
      }
      enviar(alvo.ws, { tipo: 'convite', de: jogador.nome, codigo: sala.codigo, mapa: sala.mapa, modo: sala.modo });
      return;
    }
    if (msg.tipo === 'voz') {
      const sala = jogador.sala;
      if (!sala) return;
      const alvo = sala.jogadores.get(String(msg.para || ''));
      if (alvo && alvo.id !== jogador.id) {
        const dados = JSON.stringify(msg.dados || {});
        if (dados.length < 20000) enviar(alvo.ws, { tipo: 'voz', de: jogador.id, dados: msg.dados });
      }
      return;
    }
    if (msg.tipo === 'contaCriar' || msg.tipo === 'contaEntrar' || msg.tipo === 'contaToken' ||
        msg.tipo === 'contaSalvar' || msg.tipo === 'contaBaixar') {
      tratarConta(jogador, msg);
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
      eu.entrada.precisao = Math.max(0.45, Math.min(1.6, Number(msg.precisao) || 1));
      eu.entrada.recarregarAuto = msg.recarregarAuto !== false;
      return;
    }
  });
  const limpar = () => {
    if (jogador.jogadorId && conectados.get(jogador.jogadorId) === jogador) conectados.delete(jogador.jogadorId);
    sairDaSala(jogador);
  };
  ws.on('close', limpar);
  ws.on('error', limpar);
});

servidorHttp.listen(PORT, () => {
  console.log('THS ARENA ROYALE 3D servidor na porta ' + PORT);
});
