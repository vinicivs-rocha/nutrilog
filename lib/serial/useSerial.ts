'use client';

import { useSerialContext } from '@/lib/serial-context';
import { useWebSocketContext } from '@/lib/websocket-context';
import { useCallback, useEffect, useState } from 'react';
import { SerialConfig } from '../../types/serial';
import { useSearchParams } from 'next/navigation';

export interface UseSerialReturn {
  // Estados de conexão
  isServerUp: boolean;
  isConnected: boolean;
  portPath: string | null;

  // Estados de dados
  receivedLines: string[];
  textPayload: string;
  jsonPayload: object | null;

  // Estados de operação
  sending: boolean;
  withinTolerance: boolean;

  // Taxa de dispensa (read-only)
  rateGs?: number;

  // Target de dispensa (gerenciado pelo hook)
  targetG: number;
  setTargetG: (target: number) => void;

  // Peso atual de dispensa (read-only)
  weightG: number;

  // Estado de dispensa (read-only)
  state: 'IDLE' | 'DISPENSING' | 'PAUSED' | 'COMPLETED' | 'ERROR';

  // Métodos
  refresh: (config?: Partial<SerialConfig>) => void;
  onSendText: (text: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onBack: () => void;
}

export function useSerial(): UseSerialReturn {
  const serialContext = useSerialContext();
  const wsContext = useWebSocketContext();
  const devicePath = useSearchParams().get('device');

  // Derivar estados do contexto serial
  const isServerUp = wsContext.connectionStatus === 'connected';
  const isConnected = serialContext.deviceConnectionStatus === 'connected';
  const portPath = serialContext.currentDevicePath;
  const receivedLines = serialContext.receivedData;
  const sending = serialContext.deviceConnectionStatus === 'connecting';

  // Placeholder para payloads - estes serão definidos pelos componentes que usam o hook
  const [textPayload] = useState<string>('');
  const [jsonPayload] = useState<object | null>(null);
  const [withinTolerance] = useState<boolean>(false);

  // Função para fazer refresh do status
  const refresh = useCallback(
    async (config?: Partial<SerialConfig>) => {
      if (!devicePath) return;
      // Verificar status do WebSocket
      try {
        const response = await fetch('/api/websocket');
        const data = await response.json();
        if (data.status !== 'running') {
          wsContext.disconnect();
        }
      } catch (error) {
        console.error('Erro ao verificar status do WebSocket:', error);
        wsContext.disconnect();
      }
      await serialContext.connectToDevice(devicePath, config);
    },
    [wsContext, devicePath, serialContext]
  );

  // Função para enviar texto
  const onSendText = useCallback(
    async (text: string) => {
      await serialContext.sendDataToDevice(text);
    },
    [serialContext]
  );

  // Função para desconectar
  const onDisconnect = useCallback(async () => {
    await serialContext.disconnectFromDevice();
  }, [serialContext]);

  // Função para voltar (será implementada pelo componente que usa o hook)
  const onBack = useCallback(() => {
    // Esta função será sobrescrita pelo componente que usa o hook
    console.warn('onBack called - implementar no componente');
  }, []);

  // Parser para taxa de dispensa e target dos logs recebidos
  useEffect(() => {
    if (receivedLines.length > 0) {
      const lastLine = receivedLines[receivedLines.length - 1];

      if (typeof lastLine === 'string') {
        // Aceitar diferentes formatos: "RATE:<g_per_s>", "rate:<g_per_s>", "rate=<g_per_s>"
        const rateMatch =
          lastLine.match(/(?:^|\s)rate\s*:\s*([\d.]+)/i) ||
          lastLine.match(/^\s*rate\s*=\s*([\d.]+)/i) ||
          lastLine.match(/^\s*RATE\s*:\s*([\d.]+)/);

        if (rateMatch) {
          const val = Number(rateMatch[1]);
          if (!Number.isNaN(val) && val >= 0) {
            serialContext.setRateGs(val);
          }
        }

        // Parser para target: "TARGET:<grams>", "target:<grams>", "target=<grams>"
        const targetMatch =
          lastLine.match(/(?:^|\s)target\s*:\s*([\d.]+)/i) ||
          lastLine.match(/^\s*target\s*=\s*([\d.]+)/i) ||
          lastLine.match(/^\s*TARGET\s*:\s*([\d.]+)/);

        if (targetMatch) {
          const val = Number(targetMatch[1]);
          if (!Number.isNaN(val) && val >= 0) {
            serialContext.setTargetG(val);
          }
        }

        // Parser para estado: "STATE:<estado>", "state:<estado>", "state=<estado>"
        const stateMatch =
          lastLine.match(/(?:^|\s)state\s*:\s*([\w]+)/i) ||
          lastLine.match(/^\s*state\s*=\s*([\w]+)/i) ||
          lastLine.match(/^\s*STATE\s*:\s*([\w]+)/);

        if (stateMatch) {
          serialContext.setState(
            stateMatch[1] as
              | 'IDLE'
              | 'DISPENSING'
              | 'PAUSED'
              | 'COMPLETED'
              | 'ERROR'
          );
        }

        // Parser para peso: "WEIGHT:<peso>", "weight:<peso>", "weight=<peso>"
        const weightMatch =
          lastLine.match(/(?:^|\s)weight\s*:\s*([\d.]+)/i) ||
          lastLine.match(/^\s*weight\s*=\s*([\d.]+)/i) ||
          lastLine.match(/^\s*WEIGHT\s*:\s*([\d.]+)/);

        if (weightMatch) {
          const val = Number(weightMatch[1]);
          if (!Number.isNaN(val) && val >= 0) {
            serialContext.setWeightG(val);
          }
        }
      }
    }
  }, [receivedLines, serialContext]);

  return {
    // Estados de conexão
    isServerUp,
    isConnected,
    portPath,

    // Estados de dados
    receivedLines,
    textPayload,
    jsonPayload,

    // Estados de operação
    sending,
    withinTolerance,

    // Taxa de dispensa
    rateGs: serialContext.rateGs,

    // Target de dispensa
    targetG: serialContext.targetG,
    setTargetG: serialContext.setTargetG,
    weightG: serialContext.weightG,
    state: serialContext.state,

    // Métodos
    refresh,
    onSendText,
    onDisconnect,
    onBack,
  };
}
