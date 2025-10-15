import 'server-only';

import { EventEmitter } from 'events';
import { SerialConfig } from '@/types/serial';

// Mock de porta serial que simula um Arduino
export class MockArduinoSerialPort extends EventEmitter {
  private _isOpen: boolean = false;
  private config: SerialConfig;
  private dataInterval: NodeJS.Timeout | null = null;
  private commandHandlers: Map<string, () => string> = new Map();

  constructor(config: SerialConfig) {
    super();
    this.config = config;
    this.setupCommandHandlers();
  }

  private setupCommandHandlers() {
    // Simular comandos que um Arduino real poderia responder
    this.commandHandlers.set('ping', () => 'pong');
    this.commandHandlers.set('status', () => 'OK');
    this.commandHandlers.set('version', () => 'Arduino Mock v1.0.0');
    this.commandHandlers.set(
      'temp',
      () => `${(20 + Math.random() * 10).toFixed(1)}C`
    );
    this.commandHandlers.set(
      'humidity',
      () => `${(40 + Math.random() * 20).toFixed(1)}%`
    );
    this.commandHandlers.set('led_on', () => 'LED_ON');
    this.commandHandlers.set('led_off', () => 'LED_OFF');
    this.commandHandlers.set(
      'help',
      () =>
        'Available commands: ping, status, version, temp, humidity, led_on, led_off, help'
    );
  }

  // Simular abertura da porta
  public open(): Promise<void> {
    return new Promise(resolve => {
      setTimeout(() => {
        this._isOpen = true;
        this.emit('open');
        this.startDataSimulation();
        resolve();
      }, 100); // Simular delay de abertura
    });
  }

  // Simular fechamento da porta
  public close(): Promise<void> {
    return new Promise(resolve => {
      setTimeout(() => {
        this._isOpen = false;
        this.stopDataSimulation();
        this.emit('close');
        resolve();
      }, 50);
    });
  }

  // Simular escrita de dados
  public write(
    data: string,
    callback?: (error?: Error | null) => void
  ): boolean {
    if (!this._isOpen) {
      callback?.(new Error('Port is not open'));
      return false;
    }

    // Simular processamento de comando
    setTimeout(() => {
      const command = data.trim().toLowerCase();
      const response = this.processCommand(command);

      if (response) {
        // Simular delay de resposta do Arduino
        setTimeout(
          () => {
            this.emit('data', Buffer.from(response + '\n'));
          },
          50 + Math.random() * 100
        );
      }

      callback?.();
    }, 10);

    return true;
  }

  private processCommand(command: string): string {
    // Comando direto
    if (this.commandHandlers.has(command)) {
      return this.commandHandlers.get(command)!();
    }

    // Comando com parâmetros (ex: "led 1", "sensor temp")
    const parts = command.split(' ');
    const baseCommand = parts[0];

    if (baseCommand === 'led') {
      const state = parts[1];
      return state === '1' || state === 'on' ? 'LED_ON' : 'LED_OFF';
    }

    if (baseCommand === 'sensor') {
      const sensor = parts[1];
      if (sensor === 'temp') {
        return `${(20 + Math.random() * 10).toFixed(1)}C`;
      }
      if (sensor === 'humidity') {
        return `${(40 + Math.random() * 20).toFixed(1)}%`;
      }
    }

    // Comando não reconhecido
    return `Unknown command: ${command}`;
  }

  // Simular dados automáticos (como sensores)
  private startDataSimulation() {
    this.dataInterval = setInterval(
      () => {
        if (this._isOpen) {
          // Simular dados de sensores a cada 3-5 segundos
          const dataTypes = ['sensor_data', 'heartbeat', 'status_update'];
          const randomType =
            dataTypes[Math.floor(Math.random() * dataTypes.length)];

          let data = '';
          switch (randomType) {
            case 'sensor_data':
              data = `SENSOR:temp=${(20 + Math.random() * 10).toFixed(1)}C,humidity=${(40 + Math.random() * 20).toFixed(1)}%\n`;
              break;
            case 'heartbeat':
              data = `HEARTBEAT:${Date.now()}\n`;
              break;
            case 'status_update':
              data = `STATUS:OK,uptime=${Math.floor(Math.random() * 1000)}s\n`;
              break;
          }

          this.emit('data', Buffer.from(data));
        }
      },
      3000 + Math.random() * 2000
    );
  }

  private stopDataSimulation() {
    if (this.dataInterval) {
      clearInterval(this.dataInterval);
      this.dataInterval = null;
    }
  }

  // Propriedades para compatibilidade com SerialPort
  public get isOpen(): boolean {
    return this._isOpen;
  }

  // Simular erro ocasional
  public simulateError() {
    this.emit('error', new Error('Mock Arduino connection error'));
  }

  // Simular desconexão
  public simulateDisconnect() {
    this.close();
  }
}

// Função para criar uma porta mock
export function createMockArduinoPort(
  config: SerialConfig
): MockArduinoSerialPort {
  return new MockArduinoSerialPort(config);
}

// Lista de portas mock disponíveis para teste
export const MOCK_PORTS = [
  {
    path: '/dev/ttyACM0',
    manufacturer: 'Arduino LLC',
    serialNumber: 'MOCK001',
    vendorId: '2341',
    productId: '0043',
    description: 'Arduino Uno Mock',
  },
  {
    path: '/dev/ttyUSB0',
    manufacturer: 'FTDI',
    serialNumber: 'MOCK002',
    vendorId: '0403',
    productId: '6001',
    description: 'FTDI USB-UART Mock',
  },
  {
    path: 'COM3',
    manufacturer: 'Arduino LLC',
    serialNumber: 'MOCK003',
    vendorId: '2341',
    productId: '0042',
    description: 'Arduino Mega Mock',
  },
];
