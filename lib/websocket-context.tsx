'use client';

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  useEffect,
  ReactNode,
  Context,
} from 'react';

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

export interface WebSocketContextType<
  T extends WebSocketMessage['data'] = unknown,
> {
  isConnected: boolean;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'error';
  connect: (url: string, clientId?: string) => void;
  disconnect: () => void;
  sendMessage: (message: unknown) => boolean;
  sendCommand: (command: string) => boolean;
  sendPing: () => boolean;
  addMessageListener: (
    listener: (message: WebSocketMessage<T>) => void
  ) => () => void;
  addOpenListener: (listener: () => void) => () => void;
  addCloseListener: (listener: () => void) => () => void;
  addErrorListener: (listener: (error: Event) => void) => () => void;
  currentUrl: string | null;
  currentClientId: string | null;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(
  undefined
);

export interface WebSocketProviderProps {
  children: ReactNode;
  defaultUrl?: string;
  defaultClientId?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export function WebSocketProvider<
  T extends WebSocketMessage['data'] = unknown,
>({
  children,
  defaultUrl = 'ws://localhost:8080',
  defaultClientId,
  reconnectInterval = 3000,
  maxReconnectAttempts = 5,
}: WebSocketProviderProps) {
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'disconnected' | 'error'
  >('disconnected');
  const [currentUrl, setCurrentUrl] = useState<string | null>(defaultUrl);
  const [currentClientId, setCurrentClientId] = useState<string | null>(
    defaultClientId || null
  );

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const shouldReconnectRef = useRef(true);
  const lastUrlRef = useRef<string | null>(defaultUrl);

  // Listeners
  const messageListenersRef = useRef<
    Set<(message: WebSocketMessage<T>) => void>
  >(new Set());
  const openListenersRef = useRef<Set<() => void>>(new Set());
  const closeListenersRef = useRef<Set<() => void>>(new Set());
  const errorListenersRef = useRef<Set<(error: Event) => void>>(new Set());

  const connect = useCallback(
    (url: string) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        return;
      }

      // Fechar conexão existente se houver
      if (wsRef.current) {
        console.info(
          'Fechando conexão WebSocket existente antes de criar nova'
        );
        wsRef.current.close();
        wsRef.current = null;
      }

      try {
        setConnectionStatus('connecting');
        setCurrentUrl(url);
        wsRef.current = new WebSocket(url);

        wsRef.current.onopen = () => {
          console.info('WebSocket conectado');
          setIsConnected(true);
          setConnectionStatus('connected');
          reconnectAttemptsRef.current = 0;

          // Notificar todos os listeners de abertura
          openListenersRef.current.forEach(listener => listener());
        };

        wsRef.current.onmessage = event => {
          try {
            const message: WebSocketMessage<T> = JSON.parse(event.data);

            // Tratar mensagens específicas do contexto
            if (message.type === 'connection_status' && message.data) {
              const statusData = (
                message as unknown as WebSocketMessage<{
                  status?: string;
                  clientId?: string;
                }>
              ).data;
              if (statusData?.status === 'connected' && statusData?.clientId) {
                // Atualizar o clientId se recebido do servidor
                setCurrentClientId(statusData.clientId);
              }
            }

            // Notificar todos os listeners de mensagem
            messageListenersRef.current.forEach(listener => listener(message));
          } catch (error) {
            console.error('Erro ao processar mensagem WebSocket:', error);
          }
        };

        wsRef.current.onclose = event => {
          console.info('WebSocket desconectado:', event.code, event.reason);
          setIsConnected(false);
          setConnectionStatus('disconnected');
          wsRef.current = null;

          // Notificar todos os listeners de fechamento
          closeListenersRef.current.forEach(listener => listener());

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
              connect(url);
            }, reconnectInterval);
          }
        };

        wsRef.current.onerror = error => {
          console.error('Erro no WebSocket:', error);
          setConnectionStatus('error');

          // Notificar todos os listeners de erro
          errorListenersRef.current.forEach(listener => listener(error));
        };
      } catch (error) {
        console.error('Erro ao conectar WebSocket:', error);
        setConnectionStatus('error');
      }
    },
    [reconnectInterval, maxReconnectAttempts]
  );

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
    setCurrentUrl(null);
    setCurrentClientId(null);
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
        clientId: currentClientId,
        timestamp: Date.now(),
      });
    },
    [sendMessage, currentClientId]
  );

  const sendPing = useCallback(() => {
    return sendMessage({
      type: 'ping',
      clientId: currentClientId,
      timestamp: Date.now(),
    });
  }, [sendMessage, currentClientId]);

  // Funções para gerenciar listeners
  const addMessageListener = useCallback(
    (listener: (message: WebSocketMessage<T>) => void) => {
      messageListenersRef.current.add(listener);
      return () => {
        messageListenersRef.current.delete(listener);
      };
    },
    []
  );

  const addOpenListener = useCallback((listener: () => void) => {
    openListenersRef.current.add(listener);
    return () => {
      openListenersRef.current.delete(listener);
    };
  }, []);

  const addCloseListener = useCallback((listener: () => void) => {
    closeListenersRef.current.add(listener);
    return () => {
      closeListenersRef.current.delete(listener);
    };
  }, []);

  const addErrorListener = useCallback((listener: (error: Event) => void) => {
    errorListenersRef.current.add(listener);
    return () => {
      errorListenersRef.current.delete(listener);
    };
  }, []);

  // Conectar automaticamente quando o provider é montado
  useEffect(() => {
    shouldReconnectRef.current = true;

    if (defaultUrl && (lastUrlRef.current !== defaultUrl || !wsRef.current)) {
      lastUrlRef.current = defaultUrl;
      connect(defaultUrl);
    }

    return () => {
      disconnect();
    };
  }, [defaultUrl, defaultClientId, connect, disconnect]);

  // Cleanup ao desmontar
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  const value: WebSocketContextType = {
    isConnected,
    connectionStatus,
    connect,
    disconnect,
    sendMessage,
    sendCommand,
    sendPing,
    addMessageListener,
    addOpenListener,
    addCloseListener,
    addErrorListener,
    currentUrl,
    currentClientId,
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocketContext<
  T extends WebSocketMessage['data'] = unknown,
>(): WebSocketContextType<T> {
  const context = useContext(
    WebSocketContext as Context<WebSocketContextType<T>>
  );
  if (context === undefined) {
    throw new Error(
      'useWebSocketContext deve ser usado dentro de um WebSocketProvider'
    );
  }
  return context;
}
