'use client';

import { useWebSocketContext, WebSocketMessage } from '@/lib/websocket-context';
import { SerialDevice } from '@/types/device';
import { DEFAULT_SERIAL_CONFIG, SerialConfig } from '@/types/serial';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

// Tipos específicos para as mensagens WebSocket
interface SerialDataMessage {
  data: string;
}

interface ConnectionStatusMessage {
  status: 'disconnected' | 'connected';
  clientId: string;
}

interface CommandResponseMessage {
  response: string;
}

interface ErrorMessage {
  error: string;
}

// Tipos do contexto
interface SerialContextType {
  // Estados
  deviceConnectionStatus:
    | 'disconnected'
    | 'connecting'
    | 'connected'
    | 'error'
    | 'disconnecting';
  serialConfig: SerialConfig;
  receivedData: string[];
  error: string | null;
  success: string | null;
  currentDevicePath: string | null;
  userManuallyDisconnected: boolean;
  rateGs: number;
  targetG: number;
  state: 'IDLE' | 'DISPENSING' | 'PAUSED' | 'COMPLETED' | 'ERROR';
  weightG: number;

  // Métodos
  setState: (
    state: 'IDLE' | 'DISPENSING' | 'PAUSED' | 'COMPLETED' | 'ERROR'
  ) => void;
  setWeightG: (weight: number) => void;
  setRateGs: (rate: number) => void;
  setTargetG: (target: number) => void;
  connectToDevice: (
    devicePath: string,
    config?: Partial<SerialConfig>
  ) => Promise<void>;
  disconnectFromDevice: () => Promise<void>;
  sendDataToDevice: (data: string) => Promise<void>;
  updateSerialConfig: (config: Partial<SerialConfig>) => void;
  clearReceivedData: () => void;
  clearMessages: () => void;

  // Helpers
  isMockDevice: (device: SerialDevice) => boolean;
}

// Criar o contexto
const SerialContext = createContext<SerialContextType | undefined>(undefined);

// Provider do contexto
interface SerialProviderProps {
  children: ReactNode;
}

export function SerialProvider({ children }: SerialProviderProps) {
  // Estados
  const [deviceConnectionStatus, setDeviceConnectionStatus] = useState<
    'disconnected' | 'connecting' | 'connected' | 'error' | 'disconnecting'
  >('disconnected');
  const [serialConfig, setSerialConfig] = useState<SerialConfig>(
    DEFAULT_SERIAL_CONFIG
  );
  const [receivedData, setReceivedData] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [currentDevicePath, setCurrentDevicePath] = useState<string | null>(
    null
  );
  const [rateGs, setRateGs] = useState<number>(0);
  const [targetG, setTargetG] = useState<number>(0);
  const [weightG, setWeightG] = useState<number>(0);
  const [state, setState] = useState<
    'IDLE' | 'DISPENSING' | 'PAUSED' | 'COMPLETED' | 'ERROR'
  >('IDLE');
  // Refs
  const userManuallyDisconnectedRef = useRef<boolean>(false);

  // WebSocket context
  const {
    isConnected: wsConnected,
    sendCommand: wsSendCommand,
    currentClientId,
    addMessageListener,
    addOpenListener,
    addCloseListener,
    addErrorListener,
  } = useWebSocketContext<
    | SerialDataMessage
    | ConnectionStatusMessage
    | CommandResponseMessage
    | ErrorMessage
  >();

  // WebSocket handlers
  const handleWebSocketMessage = useCallback(
    (
      message: WebSocketMessage<
        | SerialDataMessage
        | ConnectionStatusMessage
        | CommandResponseMessage
        | ErrorMessage
      >
    ) => {
      switch (message.type) {
        case 'serial_data':
          const serialData = message.data as SerialDataMessage;
          if (serialData?.data) {
            setReceivedData(prev => [...prev.slice(-9), serialData.data]);
          }
          break;

        case 'connection_status':
          const statusData = message.data as ConnectionStatusMessage;
          if (
            statusData?.status === 'disconnected' &&
            deviceConnectionStatus === 'connected'
          ) {
            setError('Conexão com a porta serial foi perdida');
            setSuccess(null);
          } else if (statusData?.status === 'connected') {
            setSuccess('Conexão com a porta serial estabelecida');
            setError(null);
          }
          break;

        case 'command_response':
          const commandResponse = message.data as CommandResponseMessage;
          if (commandResponse?.response) {
            setReceivedData(prev => [
              ...prev.slice(-9),
              commandResponse.response,
            ]);
          }
          break;

        case 'error':
          const errorMessage = message.data as ErrorMessage;
          setError(
            `Erro na porta serial: ${errorMessage?.error || 'Erro desconhecido'}`
          );
          setSuccess(null);
          break;

        default:
          console.warn('Mensagem WebSocket não tratada:', message);
      }
    },
    [deviceConnectionStatus]
  );

  const handleWebSocketOpen = useCallback(() => {
    setSuccess('Conexão em tempo real estabelecida');
    setError(null);
  }, []);

  const handleWebSocketClose = useCallback(() => {
    setError('Conexão em tempo real perdida');
    setSuccess(null);
  }, []);

  const handleWebSocketError = useCallback(() => {
    setError(
      'Erro na conexão em tempo real - verifique se o servidor WebSocket está rodando na porta 8080'
    );
    setSuccess(null);
  }, []);

  // Configurar listeners do WebSocket
  useEffect(() => {
    const removeMessageListener = addMessageListener(handleWebSocketMessage);
    const removeOpenListener = addOpenListener(handleWebSocketOpen);
    const removeCloseListener = addCloseListener(handleWebSocketClose);
    const removeErrorListener = addErrorListener(handleWebSocketError);

    return () => {
      removeMessageListener();
      removeOpenListener();
      removeCloseListener();
      removeErrorListener();
    };
  }, [
    handleWebSocketMessage,
    handleWebSocketOpen,
    handleWebSocketClose,
    handleWebSocketError,
    addMessageListener,
    addOpenListener,
    addCloseListener,
    addErrorListener,
  ]);

  // Métodos
  const connectToDevice = useCallback(
    async (devicePath: string, config?: Partial<SerialConfig>) => {
      if (
        !devicePath ||
        deviceConnectionStatus !== 'disconnected' ||
        !currentClientId
      ) {
        return;
      }

      setDeviceConnectionStatus('connecting');
      setError(null);
      setSuccess(null);
      setCurrentDevicePath(devicePath);

      // Atualizar configuração se fornecida
      if (config) {
        setSerialConfig(prev => ({ ...prev, ...config }));
      }

      try {
        const response = await fetch('/api/serial/connect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            devicePath,
            clientId: currentClientId,
            config: config ? { ...serialConfig, ...config } : serialConfig,
          }),
        });

        const data = await response.json();

        if (data.success) {
          setDeviceConnectionStatus('connected');
          setSuccess(data.message);
          // Resetar flag de desconexão manual quando conectar com sucesso
          userManuallyDisconnectedRef.current = false;
        } else {
          setDeviceConnectionStatus('error');
          setError(data.error || 'Erro ao conectar ao dispositivo');
        }
      } catch (error: unknown) {
        setDeviceConnectionStatus('error');
        setError(`Erro de conexão ao conectar ao dispositivo: ${error}`);
      }
    },
    [currentClientId, serialConfig, deviceConnectionStatus]
  );

  const disconnectFromDevice = useCallback(async () => {
    if (deviceConnectionStatus !== 'connected') return;

    setDeviceConnectionStatus('disconnecting');
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/serial/disconnect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clientId: currentClientId,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message);
        setReceivedData([]);
        setDeviceConnectionStatus('disconnected');
        setCurrentDevicePath(null);
        userManuallyDisconnectedRef.current = true;
      } else {
        setError(data.error || 'Erro ao desconectar do dispositivo');
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao desconectar do dispositivo: ${error}`);
    }
  }, [deviceConnectionStatus, currentClientId]);

  const sendDataToDevice = useCallback(
    async (data: string) => {
      if (!data.trim()) return;

      // Verificar se o dispositivo está conectado
      if (deviceConnectionStatus !== 'connected') {
        setError(
          'Dispositivo não está conectado. Conecte ao dispositivo primeiro.'
        );
        return;
      }

      // Verificar se o WebSocket está conectado antes de tentar enviar
      if (!wsConnected) {
        setError(
          'WebSocket não está conectado. Aguarde a conexão ser estabelecida.'
        );
        return;
      }

      // Se WebSocket estiver conectado, usar WebSocket
      if (wsConnected && wsSendCommand) {
        const success = wsSendCommand(data);
        if (success) {
          setSuccess('Dados enviados via WebSocket');
        } else {
          setError('Erro ao enviar dados via WebSocket');
        }
        return;
      }
    },
    [deviceConnectionStatus, wsConnected, wsSendCommand]
  );

  const updateSerialConfig = useCallback((config: Partial<SerialConfig>) => {
    setSerialConfig(prev => ({ ...prev, ...config }));
  }, []);

  const clearReceivedData = useCallback(() => {
    setReceivedData([]);
  }, []);

  const clearMessages = useCallback(() => {
    setError(null);
    setSuccess(null);
  }, []);

  const isMockDevice = useCallback((device: SerialDevice): boolean => {
    const mockPaths = ['/dev/ttyACM0', '/dev/ttyUSB0', 'COM3'];
    return (
      mockPaths.includes(device.path) &&
      (device.serialNumber?.startsWith('MOCK') ?? false)
    );
  }, []);

  // Limpar dados quando desconectar
  useEffect(() => {
    if (deviceConnectionStatus === 'disconnected') {
      setReceivedData([]);
    }
  }, [deviceConnectionStatus]);

  const value: SerialContextType = {
    // Estados
    deviceConnectionStatus,
    serialConfig,
    receivedData,
    error,
    success,
    currentDevicePath,
    userManuallyDisconnected: userManuallyDisconnectedRef.current,
    rateGs,
    targetG,
    weightG,
    state,
    // Métodos
    setTargetG,
    setRateGs,
    setWeightG,
    setState,
    connectToDevice,
    disconnectFromDevice,
    sendDataToDevice,
    updateSerialConfig,
    clearReceivedData,
    clearMessages,

    // Helpers
    isMockDevice,
  };

  return (
    <SerialContext.Provider value={value}>{children}</SerialContext.Provider>
  );
}

// Hook para usar o contexto
export function useSerialContext(): SerialContextType {
  const context = useContext(SerialContext);
  if (context === undefined) {
    throw new Error(
      'useSerialContext deve ser usado dentro de um SerialProvider'
    );
  }
  return context;
}
