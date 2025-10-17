'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  ArrowLeft,
  Send,
  TestTube,
  Radio,
  AlertCircle,
  Wifi,
  WifiOff,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { SerialDevice } from '@/types/device';
import { SerialConfig, DEFAULT_SERIAL_CONFIG } from '@/types/serial';
import { useWebSocketContext, WebSocketMessage } from '@/lib/websocket-context';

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

export default function BlendPage() {
  const devicePath = useSearchParams().get('device');
  const router = useRouter();
  const [sendData, setSendData] = useState('');
  const [receivedData, setReceivedData] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [deviceConnectionStatus, setDeviceConnectionStatus] = useState<
    'disconnected' | 'connecting' | 'connected' | 'error' | 'disconnecting'
  >('disconnected');
  const [serialConfig, setSerialConfig] = useState<SerialConfig>(
    DEFAULT_SERIAL_CONFIG
  );
  const userManuallyDisconnectedRef = useRef<boolean>(false);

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

  // WebSocket context
  const {
    isConnected: wsConnected,
    sendCommand: wsSendCommand,
    connectionStatus: wsConnectionStatus,
    disconnect: wsDisconnect,
    addMessageListener,
    addOpenListener,
    addCloseListener,
    addErrorListener,
    currentClientId,
  } = useWebSocketContext<
    | SerialDataMessage
    | ConnectionStatusMessage
    | CommandResponseMessage
    | ErrorMessage
  >();

  // wsServerStatus agora é derivado do contexto WebSocket
  const wsServerStatus =
    wsConnectionStatus === 'connected'
      ? 'running'
      : wsConnectionStatus === 'connecting'
        ? 'checking'
        : 'error';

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
    addMessageListener,
    addOpenListener,
    addCloseListener,
    addErrorListener,
    handleWebSocketMessage,
    handleWebSocketOpen,
    handleWebSocketClose,
    handleWebSocketError,
  ]);

  const sendDataToDevice = async () => {
    if (!sendData.trim()) return;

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
      const success = wsSendCommand(sendData);
      if (success) {
        setSendData('');
        setSuccess('Dados enviados via WebSocket');
      } else {
        setError('Erro ao enviar dados via WebSocket');
      }
      return;
    }
  };

  const isMockDevice = (device: SerialDevice): boolean => {
    const mockPaths = ['/dev/ttyACM0', '/dev/ttyUSB0', 'COM3'];
    return (
      mockPaths.includes(device.path) &&
      (device.serialNumber?.startsWith('MOCK') ?? false)
    );
  };

  const disconnectFromDevice = async () => {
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
        userManuallyDisconnectedRef.current = true;
      } else {
        setError(data.error || 'Erro ao desconectar do dispositivo');
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao desconectar do dispositivo: ${error}`);
    }
  };

  // Verificar status do servidor WebSocket
  const checkWebSocketServerStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/websocket');
      const data = await response.json();
      if (data.status === 'running') {
        return true;
      } else {
        wsDisconnect();
        return false;
      }
    } catch (error) {
      console.error('Erro ao verificar status do WebSocket:', error);
      wsDisconnect();
      return false;
    }
  }, [wsDisconnect]);

  const connectToDevice = useCallback(async () => {
    if (
      !devicePath ||
      deviceConnectionStatus !== 'disconnected' ||
      !currentClientId
    )
      return;

    setDeviceConnectionStatus('connecting');
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/serial/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          devicePath,
          clientId: currentClientId,
          config: serialConfig,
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
  }, [devicePath, currentClientId, serialConfig, deviceConnectionStatus]);

  // Verificar se há um dispositivo conectado ao carregar a página
  useEffect(() => {
    if (!devicePath) {
      return;
    }

    // Inicializar a página: verificar WebSocket e conectar ao dispositivo
    const initializePage = async () => {
      // Só conectar automaticamente se o usuário não desconectou manualmente
      if (
        deviceConnectionStatus === 'disconnected' &&
        !userManuallyDisconnectedRef.current &&
        (await checkWebSocketServerStatus())
      ) {
        await connectToDevice();
      }
    };

    initializePage();
  }, [
    checkWebSocketServerStatus,
    connectToDevice,
    deviceConnectionStatus,
    devicePath,
    userManuallyDisconnectedRef,
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="outline"
            onClick={() => router.push('/')}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Modo Blend - Comunicação Serial
            </h1>
            <p className="text-gray-600 mt-2">
              Interface de comunicação em tempo real com o dispositivo
            </p>
          </div>
        </div>

        {/* Status do Servidor WebSocket */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Radio className="w-5 h-5" />
                <span className="font-medium">
                  Status do Servidor WebSocket
                </span>
              </div>
              <div className="flex items-center gap-2">
                {wsServerStatus === 'checking' && (
                  <Badge
                    variant="secondary"
                    className="bg-yellow-100 text-yellow-800"
                  >
                    <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                    Verificando...
                  </Badge>
                )}
                {wsServerStatus === 'running' && (
                  <Badge
                    variant="secondary"
                    className="bg-green-100 text-green-800"
                  >
                    <Wifi className="w-3 h-3 mr-1" />
                    Servidor Ativo
                  </Badge>
                )}
                {wsServerStatus === 'error' && (
                  <Badge variant="destructive">
                    <AlertCircle className="w-3 h-3 mr-1" />
                    Servidor Inativo
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={checkWebSocketServerStatus}
                  disabled={wsServerStatus === 'checking'}
                >
                  <RefreshCw
                    className={`w-4 h-4 ${
                      wsServerStatus === 'checking' ? 'animate-spin' : ''
                    }`}
                  />
                </Button>
              </div>
            </div>
            {wsServerStatus === 'error' && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md">
                <p className="text-sm text-red-800">
                  O servidor WebSocket não está rodando. Verifique se o servidor
                  está iniciado na porta 8080.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status da Conexão do Dispositivo */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5" />
                <span className="font-medium">
                  Status da Conexão do Dispositivo
                </span>
              </div>
              <div className="flex items-center gap-2">
                {deviceConnectionStatus === 'disconnected' && (
                  <Badge variant="outline">
                    <WifiOff className="w-3 h-3 mr-1" />
                    Desconectado
                  </Badge>
                )}
                {deviceConnectionStatus === 'connecting' && (
                  <Badge
                    variant="secondary"
                    className="bg-blue-100 text-blue-800"
                  >
                    <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                    Conectando...
                  </Badge>
                )}
                {deviceConnectionStatus === 'connected' && (
                  <Badge
                    variant="secondary"
                    className="bg-green-100 text-green-800"
                  >
                    <Wifi className="w-3 h-3 mr-1" />
                    Conectado
                  </Badge>
                )}
                {deviceConnectionStatus === 'error' && (
                  <Badge variant="destructive">
                    <AlertCircle className="w-3 h-3 mr-1" />
                    Erro
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={connectToDevice}
                  disabled={
                    wsServerStatus !== 'running' ||
                    deviceConnectionStatus !== 'connected'
                  }
                >
                  <RefreshCw
                    className={`w-4 h-4 ${
                      deviceConnectionStatus === 'connecting'
                        ? 'animate-spin'
                        : ''
                    }`}
                  />
                </Button>
              </div>
            </div>
            {deviceConnectionStatus === 'error' && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md">
                <p className="text-sm text-red-800">
                  Erro ao conectar ao dispositivo. Verifique se o dispositivo
                  está conectado e tente novamente.
                </p>
              </div>
            )}
            {deviceConnectionStatus === 'disconnected' && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-blue-800">
                    Dispositivo desconectado. Clique em "Conectar" para
                    estabelecer a conexão.
                  </p>
                  <Button
                    onClick={() => {
                      connectToDevice();
                    }}
                    size="sm"
                    disabled={wsServerStatus !== 'running' || !currentClientId}
                  >
                    <Wifi className="w-4 h-4 mr-1" />
                    Conectar
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Configurações de Porta Serial */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Configurações da Porta Serial
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Baud Rate
                </label>
                <select
                  value={serialConfig.baudRate}
                  onChange={e =>
                    setSerialConfig(prev => ({
                      ...prev,
                      baudRate: parseInt(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={
                    deviceConnectionStatus === 'connected' ||
                    deviceConnectionStatus === 'connecting'
                  }
                >
                  <option value={9600}>9600</option>
                  <option value={19200}>19200</option>
                  <option value={38400}>38400</option>
                  <option value={57600}>57600</option>
                  <option value={115200}>115200</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Data Bits
                </label>
                <select
                  value={serialConfig.dataBits}
                  onChange={e =>
                    setSerialConfig(prev => ({
                      ...prev,
                      dataBits: parseInt(e.target.value) as 5 | 6 | 7 | 8,
                    }))
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={
                    deviceConnectionStatus === 'connected' ||
                    deviceConnectionStatus === 'connecting'
                  }
                >
                  <option value={8}>8</option>
                  <option value={7}>7</option>
                  <option value={6}>6</option>
                  <option value={5}>5</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Stop Bits
                </label>
                <select
                  value={serialConfig.stopBits}
                  onChange={e =>
                    setSerialConfig(prev => ({
                      ...prev,
                      stopBits: parseInt(e.target.value) as 1 | 2,
                    }))
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={
                    deviceConnectionStatus === 'connected' ||
                    deviceConnectionStatus === 'connecting'
                  }
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Parity
                </label>
                <select
                  value={serialConfig.parity}
                  onChange={e =>
                    setSerialConfig(prev => ({
                      ...prev,
                      parity: e.target.value as
                        | 'none'
                        | 'even'
                        | 'odd'
                        | 'mark'
                        | 'space',
                    }))
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={
                    deviceConnectionStatus === 'connected' ||
                    deviceConnectionStatus === 'connecting'
                  }
                >
                  <option value="none">None</option>
                  <option value="even">Even</option>
                  <option value="odd">Odd</option>
                  <option value="mark">Mark</option>
                  <option value="space">Space</option>
                </select>
              </div>
            </div>
            {deviceConnectionStatus === 'connected' && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <p className="text-sm text-blue-800">
                  <AlertCircle className="w-4 h-4 inline mr-1" />
                  As configurações da porta serial não podem ser alteradas
                  enquanto o dispositivo estiver conectado. Desconecte o
                  dispositivo para modificar as configurações.
                </p>
              </div>
            )}
            {deviceConnectionStatus === 'disconnected' && (
              <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-md">
                <p className="text-sm text-green-800">
                  <Settings className="w-4 h-4 inline mr-1" />
                  As configurações podem ser alteradas. Clique em "Conectar"
                  para aplicar as novas configurações.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Alertas */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="mb-6 border-green-200 bg-green-50 text-green-800">
            <Wifi className="h-4 w-4" />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}

        {/* Controles de Comunicação */}
        {deviceConnectionStatus === 'connected' && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5" />
                Comunicação Serial - {devicePath}
                {isMockDevice({
                  path: devicePath,
                  serialNumber: 'MOCK',
                } as SerialDevice) && (
                  <Badge
                    variant="secondary"
                    className="bg-orange-100 text-orange-800 ml-2"
                  >
                    <TestTube className="w-3 h-3 mr-1" />
                    MOCK
                  </Badge>
                )}
                <Badge
                  variant="secondary"
                  className={`ml-2 ${
                    wsConnected
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  <Radio className="w-3 h-3 mr-1" />
                  {wsConnected ? 'WebSocket Ativo' : 'WebSocket Inativo'}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Ajuda para Mock */}
              {isMockDevice({
                path: devicePath,
                serialNumber: 'MOCK',
              } as SerialDevice) && (
                <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-md">
                  <h4 className="font-medium text-orange-800 mb-2">
                    <TestTube className="w-4 h-4 inline mr-1" />
                    Comandos Mock Arduino Disponíveis:
                  </h4>
                  <div className="text-sm text-orange-700 grid grid-cols-2 gap-1">
                    <div>
                      <code>ping</code> - Responde "pong"
                    </div>
                    <div>
                      <code>status</code> - Status do dispositivo
                    </div>
                    <div>
                      <code>version</code> - Versão do firmware
                    </div>
                    <div>
                      <code>temp</code> - Temperatura simulada
                    </div>
                    <div>
                      <code>humidity</code> - Umidade simulada
                    </div>
                    <div>
                      <code>led_on</code> - Liga LED
                    </div>
                    <div>
                      <code>led_off</code> - Desliga LED
                    </div>
                    <div>
                      <code>help</code> - Lista comandos
                    </div>
                  </div>
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-6">
                {/* Envio de Dados */}
                <div>
                  <h4 className="font-medium text-gray-900 mb-3">
                    Enviar Dados
                  </h4>
                  {deviceConnectionStatus !== 'connected' && (
                    <div className="mb-3 p-2 bg-yellow-50 border border-yellow-200 rounded-md">
                      <p className="text-sm text-yellow-800">
                        <AlertCircle className="w-4 h-4 inline mr-1" />
                        {deviceConnectionStatus === 'connecting'
                          ? 'Conectando ao dispositivo...'
                          : 'Dispositivo não conectado. Conecte primeiro.'}
                      </p>
                    </div>
                  )}
                  {deviceConnectionStatus === 'connected' && !wsConnected && (
                    <div className="mb-3 p-2 bg-yellow-50 border border-yellow-200 rounded-md">
                      <p className="text-sm text-yellow-800">
                        <AlertCircle className="w-4 h-4 inline mr-1" />
                        Aguardando conexão WebSocket...
                      </p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sendData}
                      onChange={e => setSendData(e.target.value)}
                      placeholder={
                        deviceConnectionStatus !== 'connected'
                          ? 'Conecte ao dispositivo primeiro...'
                          : !wsConnected
                            ? 'Aguardando conexão WebSocket...'
                            : 'Digite os dados para enviar...'
                      }
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      onKeyPress={e => e.key === 'Enter' && sendDataToDevice()}
                      disabled={
                        deviceConnectionStatus !== 'connected' || !wsConnected
                      }
                    />
                    <Button
                      onClick={sendDataToDevice}
                      disabled={
                        !sendData.trim() ||
                        deviceConnectionStatus !== 'connected' ||
                        !wsConnected
                      }
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Dados Recebidos */}
                <div>
                  <h4 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                    Dados Recebidos
                    {wsConnected && (
                      <Badge
                        variant="secondary"
                        className="bg-green-100 text-green-800 text-xs"
                      >
                        <Radio className="w-3 h-3 mr-1" />
                        Tempo Real
                      </Badge>
                    )}
                  </h4>
                  <div className="bg-gray-100 p-3 rounded-md h-32 overflow-y-auto">
                    {receivedData.length === 0 ? (
                      <p className="text-gray-500 text-sm">
                        {wsConnected
                          ? 'Aguardando dados em tempo real...'
                          : 'Nenhum dado recebido ainda...'}
                      </p>
                    ) : (
                      receivedData.map((data, index) => (
                        <div key={index} className="text-sm font-mono mb-1">
                          {data}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Botões de Controle */}
              <div className="mt-6 pt-6 border-t border-gray-200">
                <div className="flex gap-3">
                  <Button
                    onClick={disconnectFromDevice}
                    variant="destructive"
                    className="flex-1"
                    disabled={deviceConnectionStatus !== 'connected'}
                  >
                    <WifiOff className="w-4 h-4 mr-2" />
                    Desconectar
                  </Button>
                  <Button
                    onClick={() => router.push('/')}
                    variant="outline"
                    className="flex-1"
                  >
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Voltar
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Estado quando não há dispositivo conectado */}
        {deviceConnectionStatus === 'disconnected' && (
          <Card>
            <CardContent className="text-center py-12">
              <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Nenhum dispositivo conectado
              </h3>
              <p className="text-gray-600 mb-4">
                Conecte um dispositivo na página principal para usar esta
                interface.
              </p>
              <Button onClick={() => router.push('/')}>
                Ir para Página Principal
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
