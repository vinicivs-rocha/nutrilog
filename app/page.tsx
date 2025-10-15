'use client';

import { useState, useEffect } from 'react';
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
  Send,
  TestTube,
} from 'lucide-react';
import { SerialDevice, DeviceWithStatus, getDeviceType } from '@/types/device';
import { SerialConfig, DEFAULT_SERIAL_CONFIG } from '@/types/serial';

export default function Home() {
  const [devices, setDevices] = useState<DeviceWithStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [serialConfig, setSerialConfig] = useState<SerialConfig>(
    DEFAULT_SERIAL_CONFIG
  );
  const [sendData, setSendData] = useState('');
  const [receivedData, setReceivedData] = useState<string[]>([]);

  const fetchDevices = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/serial/list');
      const data = await response.json();

      if (data.success) {
        const devicesWithStatus = data.devices.map((device: SerialDevice) => ({
          ...device,
          status: 'disconnected' as const,
        }));
        setDevices(devicesWithStatus);
      } else {
        setError(data.error || 'Erro ao carregar dispositivos');
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao carregar dispositivos: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  const connectToDevice = async (devicePath: string) => {
    setError(null);
    setSuccess(null);

    // Atualizar status para connecting
    setDevices(prev =>
      prev.map(device =>
        device.path === devicePath
          ? { ...device, status: 'connecting' }
          : device
      )
    );

    try {
      const response = await fetch('/api/serial/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          devicePath,
          config: serialConfig,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message);
        setConnectedDevice(devicePath);
        setDevices(prev =>
          prev.map(device =>
            device.path === devicePath
              ? { ...device, status: 'connected' }
              : device
          )
        );
        // Limpar dados recebidos anteriores
        setReceivedData([]);
      } else {
        setError(data.error || 'Erro ao conectar ao dispositivo');
        setDevices(prev =>
          prev.map(device =>
            device.path === devicePath ? { ...device, status: 'error' } : device
          )
        );
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao conectar ao dispositivo: ${error}`);
      setDevices(prev =>
        prev.map(device =>
          device.path === devicePath ? { ...device, status: 'error' } : device
        )
      );
    }
  };

  const disconnectFromDevice = async () => {
    if (!connectedDevice) return;

    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/serial/disconnect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message);
        setConnectedDevice(null);
        setDevices(prev =>
          prev.map(device =>
            device.path === connectedDevice
              ? { ...device, status: 'disconnected' }
              : device
          )
        );
        setReceivedData([]);
      } else {
        setError(data.error || 'Erro ao desconectar do dispositivo');
      }
    } catch (error: unknown) {
      setError(`Erro de conexão ao desconectar do dispositivo: ${error}`);
    }
  };

  const sendDataToDevice = async () => {
    if (!connectedDevice || !sendData.trim()) return;

    try {
      const response = await fetch('/api/serial/write', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ data: sendData }),
      });

      const data = await response.json();

      if (data.success) {
        setSendData('');
        setSuccess('Dados enviados com sucesso');
      } else {
        setError(data.error || 'Erro ao enviar dados');
      }
    } catch (error: unknown) {
      setError(`Erro ao enviar dados: ${error}`);
    }
  };

  const fetchReceivedData = async () => {
    if (!connectedDevice) return;

    try {
      const response = await fetch('/api/serial/read?lastOnly=true');
      const data = await response.json();

      if (data.success && data.data.data.length > 0) {
        const newData = data.data.data[0].data;
        setReceivedData(prev => [...prev.slice(-9), newData]); // Manter últimos 10
      }
    } catch (error: unknown) {
      console.error('Erro ao obter dados recebidos:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'connected':
        return (
          <Badge variant="default" className="bg-green-500">
            <Wifi className="w-3 h-3 mr-1" />
            Conectado
          </Badge>
        );
      case 'connecting':
        return (
          <Badge variant="secondary">
            <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
            Conectando
          </Badge>
        );
      case 'error':
        return (
          <Badge variant="destructive">
            <AlertCircle className="w-3 h-3 mr-1" />
            Erro
          </Badge>
        );
      default:
        return (
          <Badge variant="outline">
            <WifiOff className="w-3 h-3 mr-1" />
            Desconectado
          </Badge>
        );
    }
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected':
        return 'border-green-200 bg-green-50';
      case 'connecting':
        return 'border-blue-200 bg-blue-50';
      case 'error':
        return 'border-red-200 bg-red-50';
      default:
        return 'border-gray-200 bg-white';
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  // Buscar dados recebidos periodicamente quando conectado
  useEffect(() => {
    if (!connectedDevice) return;

    const interval = setInterval(fetchReceivedData, 1000); // A cada 1 segundo
    return () => clearInterval(interval);
  }, [connectedDevice]);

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

        {/* Controles de Comunicação */}
        {connectedDevice && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5" />
                Comunicação Serial - {connectedDevice}
                {isMockDevice({
                  path: connectedDevice,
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
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Ajuda para Mock */}
              {isMockDevice({
                path: connectedDevice,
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
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sendData}
                      onChange={e => setSendData(e.target.value)}
                      placeholder="Digite os dados para enviar..."
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      onKeyPress={e => e.key === 'Enter' && sendDataToDevice()}
                    />
                    <Button
                      onClick={sendDataToDevice}
                      disabled={!sendData.trim()}
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Dados Recebidos */}
                <div>
                  <h4 className="font-medium text-gray-900 mb-3">
                    Dados Recebidos
                  </h4>
                  <div className="bg-gray-100 p-3 rounded-md h-32 overflow-y-auto">
                    {receivedData.length === 0 ? (
                      <p className="text-gray-500 text-sm">
                        Nenhum dado recebido ainda...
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
            </CardContent>
          </Card>
        )}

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
                className={`transition-all duration-200 hover:shadow-md ${getStatusColor(device.status)}`}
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
                      {getStatusBadge(device.status)}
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
                    {device.status === 'connected' ? (
                      <Button
                        onClick={disconnectFromDevice}
                        className="w-full"
                        variant="destructive"
                      >
                        <WifiOff className="w-4 h-4 mr-2" />
                        Desconectar
                      </Button>
                    ) : (
                      <Button
                        onClick={() => connectToDevice(device.path)}
                        disabled={device.status === 'connecting'}
                        className="w-full"
                      >
                        {device.status === 'connecting' ? (
                          <>
                            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            Conectando...
                          </>
                        ) : (
                          <>
                            <Wifi className="w-4 h-4 mr-2" />
                            Conectar
                          </>
                        )}
                      </Button>
                    )}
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
