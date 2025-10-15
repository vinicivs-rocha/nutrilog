// Tipos para configuração de porta serial
export interface SerialConfig {
  baudRate: number;
  dataBits: 5 | 6 | 7 | 8;
  stopBits: 1 | 2;
  parity: 'none' | 'even' | 'odd' | 'mark' | 'space';
  flowControl?: 'none' | 'xon' | 'xoff' | 'rtscts' | 'dsrdtr';
}

// Payload do JWT
export interface JWTPayload {
  serialPortPath: string;
  iat: number;
  exp: number;
}

// Status de conexão
export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

// Dados recebidos da porta serial
export interface SerialData {
  data: string;
  timestamp: number;
  port: string;
}

// Resposta padrão da API
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Configuração padrão para porta serial
export const DEFAULT_SERIAL_CONFIG: SerialConfig = {
  baudRate: 57600,
  dataBits: 8,
  stopBits: 1,
  parity: 'none',
  flowControl: 'none',
};
