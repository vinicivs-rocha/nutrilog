import 'server-only';

import {
  initializeWebSocketServer,
  isWebSocketServerRunning,
} from './websocket-server';

// Inicializar o servidor WebSocket quando este módulo for importado
if (typeof window === 'undefined' && !isWebSocketServerRunning()) {
  // Só executar no servidor
  console.log('Inicializando servidor WebSocket...');
  initializeWebSocketServer();
} else if (typeof window === 'undefined' && isWebSocketServerRunning()) {
  console.log('Servidor WebSocket já está rodando, pulando inicialização...');
}
