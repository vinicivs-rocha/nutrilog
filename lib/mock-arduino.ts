import 'server-only';

import { EventEmitter } from 'events';
import { SerialConfig } from '@/types/serial';

// DispenserController.ts
export type DispenserCommand =
  | { mode: 'stop' }
  | { mode: 'continuous'; rate: number } // 0..1
  | { mode: 'pulse'; duty: number; periodMs: number }; // duty 0..1

// Mock de porta serial que simula um Arduino
export class MockArduinoSerialPort extends EventEmitter {
  private _isOpen: boolean = false;
  private config: SerialConfig;
  private dataInterval: NodeJS.Timeout | null = null;
  private pulseTimer: NodeJS.Timeout | null = null;
  private pulseState: boolean = false;
  private commandHandlers: Map<string, () => string> = new Map();

  // Estado do dispensador simulado
  private currentWeight: number = 0;
  private targetWeight: number = 0;
  private dispensingRate: number = 2.5; // g/s
  private deviceState:
    | 'IDLE'
    | 'DISPENSING'
    | 'PAUSED'
    | 'COMPLETED'
    | 'ERROR' = 'IDLE';
  private blendItems: Array<Record<string, string>> = [];
  private lastUpdateTime: number = 0;

  private emaWeight?: number;
  private farThreshold: number = 100;
  private nearThreshold: number = 20;
  private deadband: number = 1;
  private maxRate: number = 30;
  private minRate: number = 5;
  private pulsePeriodMs: number = 30;
  private emaAlpha?: number = 0.75;

  constructor(config: SerialConfig) {
    super();
    this.config = config;
    this.setupCommandHandlers();
  }

  private setupCommandHandlers() {
    // Comandos do sistema de dispensação
    this.commandHandlers.set('tare', () => {
      this.currentWeight = 0;
      this.deviceState = 'IDLE';
      return 'ACK:TARE';
    });

    this.commandHandlers.set('start', () => {
      if (this.deviceState === 'IDLE' && this.targetWeight > 0) {
        this.deviceState = 'DISPENSING';
        this.lastUpdateTime = Date.now();
        return 'ACK:START';
      } else if (this.deviceState === 'PAUSED') {
        this.deviceState = 'DISPENSING';
        this.lastUpdateTime = Date.now();
        return 'ACK:START';
      }
      return 'ERR:INVALID_STATE:Device not ready to start';
    });

    this.commandHandlers.set('stop', () => {
      if (this.deviceState === 'DISPENSING') {
        this.deviceState = 'IDLE';
        return 'ACK:STOP';
      } else if (this.deviceState === 'PAUSED') {
        this.deviceState = 'IDLE';
        return 'ACK:STOP';
      }
      return 'ERR:INVALID_STATE:Not dispensing';
    });

    this.commandHandlers.set('ping', () => 'ACK:PING');

    // Comando para pausar dispensação
    this.commandHandlers.set('pause', () => {
      if (this.deviceState === 'DISPENSING') {
        this.deviceState = 'PAUSED';
        return 'ACK:PAUSE';
      }
      return 'ERR:INVALID_STATE:Not dispensing';
    });

    this.commandHandlers.set('calibrate', () => {
      this.deviceState = 'IDLE';
      return 'ACK:CALIBRATE';
    });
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
      const lines = data.trim().split('\n');

      if (lines.length === 1) {
        // Comando simples
        const command = lines[0].trim().toLowerCase();
        const response = this.processCommand(command);

        if (response) {
          setTimeout(
            () => {
              this.emit('data', Buffer.from(response + '\n'));
            },
            50 + Math.random() * 100
          );
        }
      } else {
        // Payload multi-linha (ex: BLEND)
        this.processMultiLineCommand(lines);
      }

      callback?.();
    }, 10);

    return true;
  }

  private processMultiLineCommand(lines: string[]) {
    const firstLine = lines[0].trim().toLowerCase();

    if (firstLine.startsWith('blend v1')) {
      this.processBlendPayload(lines);
    }
  }

  private processBlendPayload(lines: string[]) {
    // Processar payload de blend
    const items: Array<Record<string, string>> = [];

    for (const line of lines) {
      if (line.startsWith('ITEM:')) {
        // Parse item: ITEM:name|N%:x|P%:y|K%:z|KG:w
        const itemData = line.substring(5);
        const parts = itemData.split('|');
        const item: Record<string, string> = {};

        parts.forEach(part => {
          const [key, value] = part.split(':');
          if (key && value !== undefined) {
            item[key] = value;
          }
        });

        if (item.name && item.KG) {
          items.push(item);
        }
      } else if (line.startsWith('TOTAL:')) {
        // Parse total weight
        const totalWeight = parseFloat(line.substring(6));
        if (!isNaN(totalWeight)) {
          this.targetWeight = totalWeight;
        }
      } else if (line === 'END') {
        break;
      }
    }

    this.blendItems = items;

    // Emit acknowledgment
    setTimeout(() => {
      this.emit('data', Buffer.from('ACK:BLEND\n'));
    }, 100);
  }

  private processCommand(command: string): string {
    // Comando direto
    if (this.commandHandlers.has(command)) {
      return this.commandHandlers.get(command)!();
    }

    // Comando com parâmetros
    const parts = command.split(' ');
    const baseCommand = parts[0];

    // SET TARGET:<valor>
    if (baseCommand === 'set' && parts[1] === 'target') {
      const targetValue = parseFloat(parts[2]);
      if (!isNaN(targetValue) && targetValue > 0) {
        this.targetWeight = targetValue;
        return `ACK:SET_TARGET\nTARGET:${targetValue}`;
      }
      return 'ERR:INVALID_VALUE:Target must be a positive number';
    }

    // BLEND v1 (comando multi-linha)
    if (baseCommand === 'blend' && parts[1] === 'v1') {
      this.blendItems = []; // Reset blend items
      return 'ACK:BLEND';
    }

    // Comando não reconhecido
    return `Unknown command: ${command}`;
  }

  // Simular dados automáticos (como sensores)
  private startDataSimulation() {
    this.dataInterval = setInterval(
      () => {
        if (this._isOpen) {
          this.updateDispensingLogic();
          this.emitDispenserData();
        }
      },
      100 // Atualizar a cada 100ms para simulação mais realista
    );
  }

  private updateDispensingLogic() {
    if (this.deviceState === 'DISPENSING') {
      const now = Date.now();
      const deltaTime = (now - this.lastUpdateTime) / 1000; // segundos

      if (deltaTime > 0) {
        const w = this.smooth(this.currentWeight);
        const error = Math.max(0, this.targetWeight - w); // we only dispense if we're under target

        if (error <= this.deadband) {
          this.currentWeight = this.targetWeight;
          this.deviceState = 'COMPLETED';
          this.setPulse(false);
          return { mode: 'stop' };
        }

        if (error <= this.nearThreshold) {
          // Duty increases with error from deadband..nearThreshold
          const duty = this.remapSmooth(
            error,
            this.deadband,
            this.nearThreshold,
            0.15, // min duty so pulses still move product
            0.8 // cap duty to avoid mini-overshoots
          );
          const onMs = Math.round(duty * this.pulsePeriodMs);
          const offMs = this.pulsePeriodMs - onMs;
          this.setPulse(true, onMs, offMs);
        }

        this.dispensingRate = this.remapSmooth(
          Math.min(error, this.farThreshold),
          this.nearThreshold,
          this.farThreshold,
          this.minRate,
          this.maxRate
        );
        const weightIncrease = this.dispensingRate * deltaTime;
        this.currentWeight += weightIncrease;
        this.lastUpdateTime = now;
        this.setPulse(false);
      }
    } else if (this.deviceState === 'PAUSED') {
      // Durante pausa, não incrementar peso mas manter timestamp atualizado
      this.lastUpdateTime = Date.now();
    }
  }

  private smooth(x: number): number {
    const a = this.emaAlpha ?? 0;
    if (a <= 0) return x;
    if (this.emaWeight == null) {
      this.emaWeight = x;
    } else {
      this.emaWeight = a * x + (1 - a) * this.emaWeight;
    }
    return this.emaWeight;
  }

  /** Smoothstep remap: gently eases in/out to avoid jumps. */
  private remapSmooth(
    x: number,
    inMin: number,
    inMax: number,
    outMin: number,
    outMax: number
  ): number {
    // clamp
    const t = Math.max(0, Math.min(1, (x - inMin) / (inMax - inMin)));
    // smoothstep (3t^2 - 2t^3)
    const s = t * t * (3 - 2 * t);
    return outMin + s * (outMax - outMin);
  }

  /**
   * setPulse controls pulsed dispensing.
   * @param enable  true to start pulsing, false to stop
   * @param onMs    duration ON in ms (default 100ms)
   * @param offMs   duration OFF in ms (default 200ms)
   */
  private setPulse(enable: boolean, onMs = 100, offMs = 200): void {
    // Stop any existing pulse first
    if (this.pulseTimer) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }

    if (!enable) {
      this.pulseState = false;
      return;
    }

    this.pulseState = true;

    let phaseTimer: NodeJS.Timeout | null = null;

    this.pulseTimer = setInterval(() => {
      if (this.pulseState) {
        this.pulseState = false;
        if (phaseTimer) clearTimeout(phaseTimer);
        phaseTimer = setTimeout(() => {
          this.pulseState = true;
        }, offMs);
      }
    }, onMs + offMs);
  }

  private emitDispenserData() {
    const data =
      [
        `WEIGHT:${this.currentWeight.toFixed(2)}`,
        `RATE:${this.dispensingRate.toFixed(1)}`,
        `TARGET:${this.targetWeight.toFixed(2)}`,
        `STATE:${this.deviceState}`,
      ].join('\n') + '\n';

    this.emit('data', Buffer.from(data));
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

  // Métodos para obter estado atual do dispensador
  public getCurrentWeight(): number {
    return this.currentWeight;
  }

  public getTargetWeight(): number {
    return this.targetWeight;
  }

  public getDeviceState(): string {
    return this.deviceState;
  }

  public getDispensingRate(): number {
    return this.dispensingRate;
  }

  public getBlendItems(): Array<Record<string, string>> {
    return this.blendItems;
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
    path: 'COM3',
    manufacturer: 'Arduino LLC',
    serialNumber: 'MOCK003',
    vendorId: '2341',
    productId: '0042',
    description: 'Arduino Mega Mock',
  },
];
