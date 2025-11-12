import { httpServer } from './src/http_server/index.js';
import { WebSocketServer } from 'ws';
import { GameManager } from './dist/managers/gameManager.js';
import { PlayerManager } from './dist/managers/playerManager.js';
import { MessageHandler } from './dist/managers/messageHandler.js';

const HTTP_PORT = 8181;
const WS_PORT = 3000;

console.log(`Start static HTTP server on port ${HTTP_PORT}!`);
httpServer.listen(HTTP_PORT);

console.log(`Start WebSocket server on port ${WS_PORT}!`);
const wss = new WebSocketServer({ port: WS_PORT });

const gameManager = new GameManager();
const playerManager = new PlayerManager();
const messageHandler = new MessageHandler(gameManager, playerManager);

const connections = new Map();

const wsToPlayer = new Map();

wss.on('connection', (ws) => {
  console.log('New client connected');

  ws.on('message', async (rawData) => {
    try {
      const message = JSON.parse(rawData.toString());
      console.log('Received message:', message);

      if (typeof message.data === 'string' && message.data !== '') {
        try {
          message.data = JSON.parse(message.data);
        } catch {
          console.warn('message.data was a string but not valid JSON, keeping original');
        }
      }

      if (message.type === 'create_room' && message.data === '') {
        message.data = {};
      }

      const responses = await messageHandler.handleMessage(message, ws);
      if (!responses) return;

      for (const response of responses) {
        const { target, data } = response;

        if (!data || typeof data !== 'object') {
          console.warn('Response data is not an object, skipping:', data);
          continue;
        }

        if (data.type === 'reg' && typeof data.data === 'string') {
          try {
            const regData = JSON.parse(data.data);
            if (!regData.error) {
              wsToPlayer.set(ws, {
                index: regData.index,
                name: regData.name,
              });

              connections.set(String(regData.index), ws);
              playerManager.setConnection(String(regData.index), ws);
              console.log(` Player "${regData.name}" registered as ${regData.index}`);
            }
          } catch (e) {
            console.error('Failed to parse reg data:', e);
          }
        }

        const jsonData = JSON.stringify(data);
        console.log('Sending:', data.type, 'to', target);

        switch (target) {
          case 'all':
            connections.forEach((client) => {
              if (client.readyState === 1) {
                client.send(jsonData);
              }
            });
            break;

          case 'self':
            if (ws.readyState === 1) {
              ws.send(jsonData);
            }
            break;

          default: {
            const client = connections.get(String(target));
            if (client && client.readyState === 1) {
              client.send(jsonData);
            } else {
              console.warn(`Client ${target} not found or not ready`);
            }
          }
        }
      }
    } catch (error) {
      console.error(' Error handling message:', error);
      if (ws.readyState === 1) {
        ws.send(
          JSON.stringify({
            type: 'error',
            data: JSON.stringify({ errorText: 'Invalid message format' }),
            id: 0,
          }),
        );
      }
    }
  });

  ws.on('close', () => {
    const playerData = wsToPlayer.get(ws);
    if (playerData) {
      connections.delete(String(playerData.index));
      wsToPlayer.delete(ws);
      console.log(`Player ${playerData.name} (${playerData.index}) disconnected`);
    } else {
      console.log('Client disconnected (unregistered)');
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

console.log('Servers are ready!');
console.log(`HTTP: http://localhost:${HTTP_PORT}`);
console.log(`WebSocket: ws://localhost:${WS_PORT}`);
