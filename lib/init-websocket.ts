import 'server-only';

import {
  initializeWebSocketServer,
  isWebSocketServerRunning,
} from './websocket-server';

// Inicializar o servidor WebSocket quando este módulo for importado
if (typeof window === 'undefined' && !isWebSocketServerRunning()) {
  // Só executar no servidor
  console.info('Inicializando servidor WebSocket...');
  initializeWebSocketServer();
} else if (typeof window === 'undefined' && isWebSocketServerRunning()) {
  console.info('Servidor WebSocket já está rodando, pulando inicialização...');
}
