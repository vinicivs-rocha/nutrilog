import 'server-only';

import { SerialPort } from 'serialport';
import {
  SerialConfig,
  DEFAULT_SERIAL_CONFIG,
  SerialData,
} from '@/types/serial';
import { MockArduinoSerialPort, MOCK_PORTS } from './mock-arduino';
import { websocketManager } from './websocket-manager';

// Interface comum para portas seriais
interface ISerialPort {
  isOpen: boolean;
  write(data: string, callback?: (error?: Error | null) => void): boolean;
  close(): Promise<void> | void;
  on(event: string, listener: (...args: any[]) => void): this;
}

// Interface para conexão serial com dados
interface SerialConnection {
  port: ISerialPort;
  config: SerialConfig;
  lastData: SerialData | null;
  isConnected: boolean;
  isMock: boolean;
}

declare global {
  var _serialManager: SerialManager | undefined;
}

// Singleton para gerenciar conexões seriais
class SerialManager {
  private connections: Map<string, SerialConnection> = new Map();
  private dataBuffer: Map<string, SerialData[]> = new Map();

  private constructor() {}

  public static getInstance(): SerialManager {
    if (!globalThis._serialManager) {
      globalThis._serialManager = new SerialManager();
    }
    return globalThis._serialManager;
  }

  /**
   * Conecta a uma porta serial
   */
  public async connect(
    portPath: string,
    config: Partial<SerialConfig> = {}
  ): Promise<boolean> {
    try {
      // Se já existe uma conexão, desconecta primeiro
      if (this.connections.has(portPath)) {
        await this.disconnect(portPath);
      }

      const finalConfig = { ...DEFAULT_SERIAL_CONFIG, ...config };

      // Verificar se é uma porta mock
      const isMockPort = MOCK_PORTS.some(mock => mock.path === portPath);
      let port: ISerialPort;

      if (isMockPort) {
        // Usar mock Arduino
        port = new MockArduinoSerialPort(finalConfig);
      } else {
        // Usar porta serial real
        port = new SerialPort({
          path: portPath,
          baudRate: finalConfig.baudRate,
          dataBits: finalConfig.dataBits,
          stopBits: finalConfig.stopBits,
          parity: finalConfig.parity,
          flowControl: finalConfig.flowControl,
        });
      }

      // Configurar listeners de dados
      port.on('data', (data: Buffer) => {
        const serialData: SerialData = {
          data: data.toString(),
          timestamp: Date.now(),
          port: portPath,
        };

        // Atualizar último dado
        const connection = this.connections.get(portPath);
        if (connection) {
          connection.lastData = serialData;
        }

        // Adicionar ao buffer (manter últimos 100 dados)
        if (!this.dataBuffer.has(portPath)) {
          this.dataBuffer.set(portPath, []);
        }
        const buffer = this.dataBuffer.get(portPath)!;
        buffer.push(serialData);
        if (buffer.length > 100) {
          buffer.shift(); // Remove o mais antigo
        }

        // Enviar dados via WebSocket para clientes conectados
        websocketManager.broadcastSerialData(portPath, serialData);
      });

      port.on('error', error => {
        console.error(`Erro na porta ${portPath}:`, error);
        const connection = this.connections.get(portPath);
        if (connection) {
          connection.isConnected = false;
        }
      });

      port.on('close', () => {
        console.log(`Porta ${portPath} fechada`);
        const connection = this.connections.get(portPath);
        if (connection) {
          connection.isConnected = false;
        }
      });

      // Aguardar abertura da porta
      await new Promise<void>((resolve, reject) => {
        port.on('open', () => {
          console.log(`Porta ${portPath} aberta com sucesso`);
          resolve();
        });

        port.on('error', reject);

        if (isMockPort) {
          (port as MockArduinoSerialPort).open();
        }

        // Timeout de 5 segundos
        setTimeout(() => {
          reject(new Error('Timeout ao abrir porta serial'));
        }, 5000);
      });

      // Salvar conexão
      this.connections.set(portPath, {
        port,
        config: finalConfig,
        lastData: null,
        isConnected: true,
        isMock: isMockPort,
      });

      // Notificar via WebSocket que a porta foi conectada
      websocketManager.broadcastConnectionStatus(portPath, 'connected');

      return true;
    } catch (error) {
      console.error(`Erro ao conectar na porta ${portPath}:`, error);
      return false;
    }
  }

  /**
   * Desconecta de uma porta serial
   */
  public async disconnect(portPath: string): Promise<boolean> {
    try {
      const connection = this.connections.get(portPath);
      if (!connection) {
        return true; // Já desconectado
      }

      if (connection.port.isOpen) {
        if (connection.isMock) {
          // Para mock, usar método close() diretamente
          await (connection.port as MockArduinoSerialPort).close();
        } else {
          // Para porta real, usar callback
          await new Promise<void>(resolve => {
            (connection.port as SerialPort).close(() => {
              resolve();
            });
          });
        }
      }

      this.connections.delete(portPath);
      this.dataBuffer.delete(portPath);

      // Notificar via WebSocket que a porta foi desconectada
      websocketManager.broadcastConnectionStatus(portPath, 'disconnected');

      console.log(`Porta ${portPath} desconectada`);
      return true;
    } catch (error) {
      console.error(`Erro ao desconectar da porta ${portPath}:`, error);
      return false;
    }
  }

  /**
   * Verifica se uma porta está conectada
   */
  public isConnected(portPath: string): boolean {
    const connection = this.connections.get(portPath);
    return connection
      ? connection.isConnected && connection.port.isOpen
      : false;
  }

  /**
   * Obtém uma conexão
   */
  public getConnection(portPath: string): SerialConnection | null {
    return this.connections.get(portPath) || null;
  }

  /**
   * Envia dados para uma porta serial
   */
  public async send(portPath: string, data: string): Promise<boolean> {
    try {
      const connection = this.connections.get(portPath);
      if (!connection || !connection.isConnected) {
        throw new Error('Porta não conectada');
      }

      if (connection.isMock) {
        // Para mock, usar método write() diretamente
        const success = (connection.port as MockArduinoSerialPort).write(data);
        if (!success) {
          throw new Error('Failed to write to mock port');
        }
      } else {
        // Para porta real, usar callback
        await new Promise<void>((resolve, reject) => {
          (connection.port as SerialPort).write(data, error => {
            if (error) {
              reject(error);
            } else {
              resolve();
            }
          });
        });
      }

      console.log(`Dados enviados para ${portPath}: ${data}`);
      return true;
    } catch (error) {
      console.error(`Erro ao enviar dados para ${portPath}:`, error);
      return false;
    }
  }

  /**
   * Obtém o último dado recebido
   */
  public getLastData(portPath: string): SerialData | null {
    const connection = this.connections.get(portPath);
    return connection ? connection.lastData : null;
  }

  /**
   * Obtém buffer de dados
   */
  public getDataBuffer(portPath: string, limit: number = 10): SerialData[] {
    const buffer = this.dataBuffer.get(portPath) || [];
    return buffer.slice(-limit); // Últimos N dados
  }

  /**
   * Lista todas as conexões ativas
   */
  public getActiveConnections(): string[] {
    return Array.from(this.connections.keys()).filter(portPath =>
      this.isConnected(portPath)
    );
  }

  /**
   * Desconecta todas as portas
   */
  public async disconnectAll(): Promise<void> {
    const promises = Array.from(this.connections.keys()).map(portPath =>
      this.disconnect(portPath)
    );
    await Promise.all(promises);
  }

  /**
   * Envia comando via WebSocket e retorna resposta
   */
  public async sendCommandViaWebSocket(
    portPath: string,
    command: string,
    clientId: string
  ): Promise<boolean> {
    try {
      const connection = this.connections.get(portPath);
      if (!connection || !connection.isConnected) {
        websocketManager.sendCommandResponse(
          clientId,
          portPath,
          'ERRO: Porta não conectada'
        );
        return false;
      }

      // Enviar comando para a porta serial
      const success = await this.send(portPath, command);

      if (success) {
        // A resposta será enviada automaticamente quando os dados chegarem
        // via listener de 'data' que já está configurado
        return true;
      } else {
        websocketManager.sendCommandResponse(
          clientId,
          portPath,
          'ERRO: Falha ao enviar comando'
        );
        return false;
      }
    } catch (error) {
      console.error(`Erro ao enviar comando via WebSocket:`, error);
      websocketManager.sendCommandResponse(
        clientId,
        portPath,
        `ERRO: ${error}`
      );
      return false;
    }
  }
}

// Exportar instância singleton
export const serialManager = SerialManager.getInstance();
