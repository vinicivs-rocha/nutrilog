'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  RefreshCw,
  Wifi,
  WifiOff,
  AlertCircle,
  Cpu,
  Usb,
  Settings,
  TestTube,
} from 'lucide-react';
import { SerialDevice, getDeviceType } from '@/types/device';
import { SerialConfig, DEFAULT_SERIAL_CONFIG } from '@/types/serial';

export default function Home() {
  const router = useRouter();
  const [devices, setDevices] = useState<SerialDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serialConfig, setSerialConfig] = useState<SerialConfig>(
    DEFAULT_SERIAL_CONFIG
  );
  const [wsServerStatus, setWsServerStatus] = useState<
    'checking' | 'running' | 'error'
  >('checking');

  const checkWebSocketServerStatus = async () => {
    try {
      const response = await fetch('/api/websocket');
      const data = await response.json();
      if (data.status === 'running') {
        setWsServerStatus('running');
        return true;
      } else {
        setWsServerStatus('error');
        return false;
      }
    } catch (error) {
      console.error('Erro ao verificar status do WebSocket:', error);
      setWsServerStatus('error');
      return false;
    }
  };

  const fetchDevices = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/serial/list');
      const data = await response.json();

      if (data.success) {
        setDevices(data.devices);
      } else {
        setError(data.error || 'Erro ao carregar dispositivos');
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao carregar dispositivos: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const navigateToBlend = (devicePath: string) => {
    // Verificar se o servidor WebSocket está rodando primeiro
    if (wsServerStatus !== 'running') {
      setError(
        'Servidor WebSocket não está rodando. Verifique se o servidor está iniciado na porta 8080.'
      );
      return;
    }

    // Navegar para a página blend com o dispositivo selecionado
    router.push(`/blend?device=${encodeURIComponent(devicePath)}`);
  };

  const isMockDevice = (device: SerialDevice): boolean => {
    const mockPaths = ['/dev/ttyACM0', '/dev/ttyUSB0', 'COM3'];
    return (
      mockPaths.includes(device.path) &&
      (device.serialNumber?.startsWith('MOCK') ?? false)
    );
  };

  const getDeviceTypeBadge = (device: SerialDevice) => {
    const deviceType = getDeviceType(device);
    const isMock = isMockDevice(device);

    if (isMock) {
      return (
        <Badge variant="secondary" className="bg-orange-100 text-orange-800">
          <TestTube className="w-3 h-3 mr-1" />
          MOCK
        </Badge>
      );
    }

    switch (deviceType) {
      case 'CDC':
        return (
          <Badge variant="secondary" className="bg-blue-100 text-blue-800">
            <Cpu className="w-3 h-3 mr-1" />
            CDC
          </Badge>
        );
      case 'USB-UART':
        return (
          <Badge variant="secondary" className="bg-purple-100 text-purple-800">
            <Usb className="w-3 h-3 mr-1" />
            USB-UART
          </Badge>
        );
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  useEffect(() => {
    const initializeApp = async () => {
      // Primeiro verificar o status do WebSocket
      await checkWebSocketServerStatus();
      // Depois carregar os dispositivos
      await fetchDevices();
    };

    initializeApp();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Dispensador de Fertilizante
            </h1>
            <p className="text-gray-600 mt-2">
              Gerencie dispositivos CDC e USB-UART conectados via porta serial
            </p>
          </div>
          <Button
            onClick={fetchDevices}
            disabled={loading}
            className="flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>

        {/* Status do Servidor WebSocket */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5" />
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

        {/* Alertas */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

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
                >
                  <option value="none">None</option>
                  <option value="even">Even</option>
                  <option value="odd">Odd</option>
                  <option value="mark">Mark</option>
                  <option value="space">Space</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Lista de Dispositivos */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {devices.length === 0 && !loading ? (
            <div className="col-span-full text-center py-12">
              <WifiOff className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Nenhum dispositivo CDC/USB-UART encontrado
              </h3>
              <p className="text-gray-600">
                Conecte um dispositivo CDC (Arduino) ou USB-UART (FTDI, CH340,
                etc.) e clique em "Atualizar"
              </p>
            </div>
          ) : (
            devices.map(device => (
              <Card
                key={device.path}
                className="transition-all duration-200 hover:shadow-md border-gray-200 bg-white"
              >
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-lg font-semibold">
                        {device.manufacturer || 'Dispositivo Serial'}
                      </CardTitle>
                      <CardDescription className="text-sm text-gray-600">
                        {device.path}
                      </CardDescription>
                    </div>
                    <div className="flex flex-col gap-2 items-end">
                      {getDeviceTypeBadge(device)}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-0">
                  <div className="space-y-2 text-sm text-gray-600">
                    {device.serialNumber && (
                      <div>
                        <span className="font-medium">Série:</span>{' '}
                        {device.serialNumber}
                      </div>
                    )}
                    {device.vendorId && (
                      <div>
                        <span className="font-medium">Vendor ID:</span>{' '}
                        {device.vendorId}
                      </div>
                    )}
                    {device.productId && (
                      <div>
                        <span className="font-medium">Product ID:</span>{' '}
                        {device.productId}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    <Button
                      onClick={() => navigateToBlend(device.path)}
                      disabled={wsServerStatus !== 'running'}
                      className="w-full"
                    >
                      {wsServerStatus !== 'running' ? (
                        <>
                          <WifiOff className="w-4 h-4 mr-2" />
                          WebSocket Inativo
                        </>
                      ) : (
                        <>
                          <Wifi className="w-4 h-4 mr-2" />
                          Ir para Blend
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Loading State */}
        {loading && devices.length === 0 && (
          <div className="text-center py-12">
            <RefreshCw className="w-8 h-8 text-gray-400 mx-auto mb-4 animate-spin" />
            <p className="text-gray-600">Carregando dispositivos...</p>
          </div>
        )}
      </div>
    </div>
  );
}
