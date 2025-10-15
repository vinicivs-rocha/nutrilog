import 'server-only';

import { WebSocketServer } from 'ws';
import { websocketManager } from '@/lib/websocket-manager';
import { serialManager } from '@/lib/serial-manager';

// Manter referência global do servidor WebSocket
let wss: WebSocketServer | null = null;

export function initializeWebSocketServer() {
  if (wss) {
    console.log('Servidor WebSocket já está rodando');
    return;
  }

  try {
    console.log('Tentando criar servidor WebSocket na porta 8080...');
    // Criar servidor WebSocket
    wss = new WebSocketServer({
      port: 8080,
      perMessageDeflate: false,
    });

    // Configurar listener para comandos do SerialManager (uma única vez)
    websocketManager.on(
      'send_command',
      async ({ clientId, portPath, command }) => {
        console.log('send_command', clientId, portPath, command);
        await serialManager.sendCommandViaWebSocket(
          portPath,
          command,
          clientId
        );
      }
    );

    // Configurar eventos do servidor WebSocket
    wss.on('connection', ws => {
      // Gerar ID único para o cliente
      const clientId = `client_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

      console.log(`Nova conexão WebSocket: ${clientId}`);

      // Adicionar cliente ao gerenciador
      websocketManager.addClient(clientId, ws);

      // Enviar mensagem de boas-vindas
      ws.send(
        JSON.stringify({
          type: 'connection_status',
          data: { status: 'connected', clientId },
          timestamp: Date.now(),
        })
      );
    });

    wss.on('error', error => {
      console.error('Erro no servidor WebSocket:', error);
    });

    console.log('Servidor WebSocket iniciado na porta 8080');
  } catch (error) {
    console.error('Erro ao iniciar servidor WebSocket:', error);
    console.error('Detalhes do erro:', error);
  }
}

// Função para parar o servidor WebSocket (útil para cleanup)
export function stopWebSocketServer() {
  if (wss) {
    wss.close();
    wss = null;
    websocketManager.cleanup();
    console.log('Servidor WebSocket parado');
  }
}

export function isWebSocketServerRunning() {
  return wss !== null;
}
