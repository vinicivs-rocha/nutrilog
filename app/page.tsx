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
import { RefreshCw, Wifi, WifiOff, AlertCircle, Cpu, Usb } from 'lucide-react';
import { SerialDevice, DeviceWithStatus, getDeviceType } from '@/types/device';

export default function Home() {
  const [devices, setDevices] = useState<DeviceWithStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
      const response = await fetch('/api/serial/list', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ devicePath }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message);
        setDevices(prev =>
          prev.map(device =>
            device.path === devicePath
              ? { ...device, status: 'connected' }
              : device
          )
        );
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

  const getDeviceTypeBadge = (device: SerialDevice) => {
    const deviceType = getDeviceType(device);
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

                  <div className="mt-4">
                    <Button
                      onClick={() => connectToDevice(device.path)}
                      disabled={
                        device.status === 'connecting' ||
                        device.status === 'connected'
                      }
                      className="w-full"
                      variant={
                        device.status === 'connected' ? 'outline' : 'default'
                      }
                    >
                      {device.status === 'connecting' ? (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                          Conectando...
                        </>
                      ) : device.status === 'connected' ? (
                        <>
                          <Wifi className="w-4 h-4 mr-2" />
                          Conectado
                        </>
                      ) : (
                        <>
                          <Wifi className="w-4 h-4 mr-2" />
                          Conectar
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
