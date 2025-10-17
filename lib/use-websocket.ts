'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

export interface WebSocketMessage<T = unknown> {
  type:
    | 'serial_data'
    | 'connection_status'
    | 'error'
    | 'heartbeat'
    | 'command_response';
  data?: T;
  timestamp: number;
  portPath?: string;
}

export interface UseWebSocketOptions<T = unknown> {
  url: string;
  clientId?: string;
  onMessage?: (message: WebSocketMessage<T>) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Event) => void;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export function useWebSocket<T extends WebSocketMessage['data'] = unknown>({
  url,
  clientId,
  onMessage,
  onOpen,
  onClose,
  onError,
  reconnectInterval = 3000,
  maxReconnectAttempts = 5,
}: UseWebSocketOptions<T>) {
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'disconnected' | 'error'
  >('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const shouldReconnectRef = useRef(true);
  const lastUrlRef = useRef<string | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.info('WebSocket já está conectado, ignorando nova conexão');
      return;
    }

    // Fechar conexão existente se houver
    if (wsRef.current) {
      console.info('Fechando conexão WebSocket existente antes de criar nova');
      wsRef.current.close();
      wsRef.current = null;
    }

    try {
      setConnectionStatus('connecting');
      console.info('Criando nova conexão WebSocket para:', url);
      wsRef.current = new WebSocket(url);

      wsRef.current.onopen = () => {
        console.info('WebSocket conectado');
        setIsConnected(true);
        setConnectionStatus('connected');
        reconnectAttemptsRef.current = 0;
        onOpen?.();
      };

      wsRef.current.onmessage = event => {
        try {
          const message: WebSocketMessage<unknown> = JSON.parse(event.data);
          onMessage?.(message as WebSocketMessage<T>);
        } catch (error) {
          console.error('Erro ao processar mensagem WebSocket:', error);
        }
      };

      wsRef.current.onclose = event => {
        console.info('WebSocket desconectado:', event.code, event.reason);
        setIsConnected(false);
        setConnectionStatus('disconnected');
        wsRef.current = null;
        onClose?.();

        // Tentar reconectar se necessário
        if (
          shouldReconnectRef.current &&
          reconnectAttemptsRef.current < maxReconnectAttempts &&
          url &&
          (lastUrlRef.current !== url || !wsRef.current)
        ) {
          lastUrlRef.current = url;
          reconnectAttemptsRef.current++;
          console.info(
            `Tentativa de reconexão ${reconnectAttemptsRef.current}/${maxReconnectAttempts}`
          );

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, reconnectInterval);
        }
      };

      wsRef.current.onerror = error => {
        console.error('Erro no WebSocket:', error);
        setConnectionStatus('error');
        onError?.(error);
      };
    } catch (error) {
      console.error('Erro ao conectar WebSocket:', error);
      setConnectionStatus('error');
    }
  }, [
    url,
    onMessage,
    onOpen,
    onClose,
    onError,
    reconnectInterval,
    maxReconnectAttempts,
  ]);

  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsConnected(false);
    setConnectionStatus('disconnected');
  }, []);

  const sendMessage = useCallback((message: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const sendCommand = useCallback(
    (command: string) => {
      return sendMessage({
        type: 'send_command',
        command,
        clientId,
        timestamp: Date.now(),
      });
    },
    [sendMessage, clientId]
  );

  const sendPing = useCallback(() => {
    return sendMessage({
      type: 'ping',
      clientId,
      timestamp: Date.now(),
    });
  }, [sendMessage, clientId]);

  // Conectar automaticamente quando o hook é montado
  useEffect(() => {
    // Conectar sempre que o hook é montado, mesmo sem URL específica
    // A URL será definida dinamicamente quando necessário
    shouldReconnectRef.current = true;

    // Só conectar se a URL mudou ou se não há conexão ativa
    if (url && (lastUrlRef.current !== url || !wsRef.current)) {
      lastUrlRef.current = url;
      connect();
    }

    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]); // Removido connect e disconnect das dependências para evitar loops

  // Cleanup ao desmontar
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  return {
    isConnected,
    connectionStatus,
    connect,
    disconnect,
    sendMessage,
    sendCommand,
    sendPing,
  };
}
