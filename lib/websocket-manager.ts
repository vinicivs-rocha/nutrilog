import 'server-only';

import { SerialData } from '@/types/serial';
import { EventEmitter } from 'events';
import { WebSocket } from 'ws';

// Interface para mensagens WebSocket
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

// Interface para conexão WebSocket do cliente
interface ClientConnection {
  ws: WebSocket;
  portPath: string | undefined;
  isAlive: boolean;
  lastPing: number;
}

// Augment global for TS
declare global {
  var _websocketManager: WebSocketManager | undefined;
}

// Gerenciador singleton de WebSockets
class WebSocketManager extends EventEmitter {
  private clients: Map<string, ClientConnection> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private static isInitialized = false;

  private constructor() {
    super();
    this.startHeartbeat();
    WebSocketManager.isInitialized = true;
  }

  public static getInstance(): WebSocketManager {
    if (!globalThis._websocketManager) {
      globalThis._websocketManager = new WebSocketManager();
    } else {
    }
    return globalThis._websocketManager;
  }

  public static isInstanceInitialized(): boolean {
    return WebSocketManager.isInitialized;
  }

  /**
   * Adiciona um novo cliente WebSocket
   */
  public addClient(clientId: string, ws: WebSocket): void {
    const connection: ClientConnection = {
      ws,
      portPath: undefined,
      isAlive: true,
      lastPing: Date.now(),
    };

    this.clients.set(clientId, connection);

    // Configurar eventos do WebSocket
    ws.on('message', data => {
      this.handleMessage(clientId, data.toString());
    });

    ws.on('close', () => {
      this.removeClient(clientId);
    });

    ws.on('error', error => {
      console.error(`WebSocket error for client ${clientId}:`, error);
      this.removeClient(clientId);
    });

    ws.on('pong', () => {
      const connection = this.clients.get(clientId);
      if (connection) {
        connection.isAlive = true;
        connection.lastPing = Date.now();
      }
    });
  }

  /**
   * Remove um cliente WebSocket
   */
  public removeClient(clientId: string): void {
    const connection = this.clients.get(clientId);
    if (connection) {
      connection.ws.close();
      this.clients.delete(clientId);
    }
  }

  /**
   * Associa um cliente a uma porta serial
   */
  public associateClientWithPort(clientId: string, portPath: string): void {
    const connection = this.clients.get(clientId);
    if (connection) {
      connection.portPath = portPath;
      this.sendToClient(clientId, {
        type: 'connection_status',
        data: { portPath, status: 'associated' },
        timestamp: Date.now(),
        portPath,
      });
    }
  }

  /**
   * Desassocia um cliente de uma porta serial
   */
  public disassociateClientFromPort(clientId: string): void {
    const connection = this.clients.get(clientId);
    if (connection) {
      const portPath = connection.portPath;
      connection.portPath = undefined;
      this.sendToClient(clientId, {
        type: 'connection_status',
        data: { portPath, status: 'disassociated' },
        timestamp: Date.now(),
        portPath,
      });
    }
  }

  /**
   * Envia dados seriais para todos os clientes conectados à porta
   */
  public broadcastSerialData(portPath: string, serialData: SerialData): void {
    const message: WebSocketMessage<unknown> = {
      type: 'serial_data',
      data: serialData,
      timestamp: Date.now(),
      portPath,
    };

    this.clients.forEach((connection, clientId) => {
      if (connection.portPath === portPath) {
        this.sendToClient(clientId, message);
      }
    });
  }

  /**
   * Envia status de conexão para clientes
   */
  public broadcastConnectionStatus(
    portPath: string,
    status: 'connected' | 'disconnected' | 'error'
  ): void {
    const message: WebSocketMessage<unknown> = {
      type: 'connection_status',
      data: { portPath, status },
      timestamp: Date.now(),
      portPath,
    };

    this.clients.forEach((connection, clientId) => {
      if (connection.portPath === portPath) {
        this.sendToClient(clientId, message);
      }
    });
  }

  /**
   * Envia resposta de comando para cliente específico
   */
  public sendCommandResponse(
    clientId: string,
    portPath: string,
    response: string
  ): void {
    const message: WebSocketMessage<unknown> = {
      type: 'command_response',
      data: { response, portPath },
      timestamp: Date.now(),
      portPath,
    };

    this.sendToClient(clientId, message);
  }

  /**
   * Envia mensagem para um cliente específico
   */
  private sendToClient(
    clientId: string,
    message: WebSocketMessage<unknown>
  ): void {
    const connection = this.clients.get(clientId);
    if (connection && connection.ws.readyState === WebSocket.OPEN) {
      try {
        connection.ws.send(JSON.stringify(message));
      } catch (error) {
        console.error(
          `Erro ao enviar mensagem para cliente ${clientId}:`,
          error
        );
        this.removeClient(clientId);
      }
    }
  }

  /**
   * Processa mensagens recebidas dos clientes
   */
  private handleMessage(clientId: string, message: string): void {
    try {
      const data = JSON.parse(message);
      const connection = this.clients.get(clientId);

      if (!connection) {
        console.warn(`Cliente ${clientId} não encontrado`);
        return;
      }

      switch (data.type) {
        case 'ping':
          this.sendToClient(clientId, {
            type: 'heartbeat',
            data: { pong: true },
            timestamp: Date.now(),
          });
          break;

        case 'send_command':
          if (connection.portPath && data.command) {
            // Emitir evento para o SerialManager processar
            this.emit('send_command', {
              clientId,
              portPath: connection.portPath,
              command: data.command,
            });
          } else {
            console.warn(
              `Cliente ${clientId} tentou enviar comando sem porta associada ou comando vazio:`,
              {
                portPath: connection.portPath,
                command: data.command,
              }
            );
            this.sendToClient(clientId, {
              type: 'error',
              data: { message: 'Porta não associada ou comando vazio' },
              timestamp: Date.now(),
            });
          }
          break;

        case 'heartbeat':
          connection.isAlive = true;
          connection.lastPing = Date.now();
          break;

        default:
          console.warn(`Tipo de mensagem desconhecido: ${data.type}`);
      }
    } catch (error) {
      console.error(
        `Erro ao processar mensagem do cliente ${clientId}:`,
        error
      );
    }
  }

  /**
   * Inicia heartbeat para manter conexões vivas
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.clients.forEach((connection, clientId) => {
        if (!connection.isAlive) {
          console.warn(
            `Cliente ${clientId} não respondeu ao ping, removendo...`
          );
          this.removeClient(clientId);
          return;
        }

        connection.isAlive = false;
        if (connection.ws.readyState === WebSocket.OPEN) {
          connection.ws.ping();
        }
      });
    }, 30000); // Ping a cada 30 segundos
  }

  /**
   * Para o heartbeat
   */
  public stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Obtém estatísticas das conexões
   */
  public getStats(): { totalClients: number; connectedPorts: Set<string> } {
    const connectedPorts = new Set<string>();
    this.clients.forEach(connection => {
      if (connection.portPath) {
        connectedPorts.add(connection.portPath);
      }
    });

    return {
      totalClients: this.clients.size,
      connectedPorts,
    };
  }

  /**
   * Limpa todas as conexões
   */
  public cleanup(): void {
    this.clients.forEach((connection, clientId) => {
      this.removeClient(clientId);
    });
    this.stopHeartbeat();

    // Limpar instâncias globais
    globalThis._websocketManager = undefined;
  }
}

// Exportar instância singleton
export const websocketManager = WebSocketManager.getInstance();
