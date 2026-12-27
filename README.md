# THS ARENA ROYALE 2D — servidor

Servidor multiplayer online do jogo THS ARENA ROYALE 2D (battle royale 2D
original). Node + WebSocket, sem banco de dados e sem segredos.

## O que ele faz
- Salas por código de 4 letras (até 8 jogadores reais, mesmo esquadrão)
- Partida rápida (entra numa sala aberta; começa sozinha em 6 segundos)
- Bots preenchem a ilha até 12 combatentes
- Servidor autoritativo: vida, dano, zona segura, mortes e vencedor são
  decididos aqui (`engine.js`, o mesmo motor do modo Solo do jogo)
- Rota de saúde: `GET /api/health`

## Rodar local
```bash
npm install
npm start        # porta 3000 (ou $PORT)
```

## Publicar no Render
1. Render → **New → Blueprint** → escolher o repositório `ths-arena` → **Apply**
2. Manter o nome do serviço **`ths-arena-2d`** (o APK já vem com esse
   endereço embutido e escondido; abrir o Online conecta sozinho)
3. Plano free dorme após ~15 min sem uso e acorda na primeira conexão
   (pode levar até ~1 minuto; o jogo mostra "Conectando ao servidor...")

Arquivos: `server.js` (salas/WebSocket), `engine.js` (motor da partida),
`package.json`, `render.yaml`.
