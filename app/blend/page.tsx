'use client';

import { ProductsTable } from '@/components/blend/ProductsTable';
import { ResultsCard } from '@/components/blend/ResultsCard';
import { TargetsCard } from '@/components/blend/TargetsCard';
import { SerialPanel } from '@/components/serial/SerialPanel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSerialContext } from '@/lib/serial-context';
import { buildBlendJson, buildBlendTextPayload } from '@/lib/serial/payload';
import { useSerial } from '@/lib/serial/useSerial';
import { solveBlend } from '@/lib/solver/npkSolver';
import { useWebSocketContext } from '@/lib/websocket-context';
import { BlendSolveResult, Product, TargetKg } from '@/types/blend';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

// Produtos pré-definidos disponíveis
const AVAILABLE_PRODUCTS: Product[] = [
  {
    id: 'urea',
    name: 'Urea 46-0-0',
    nPct: 46,
    pPct: 0,
    kPct: 0,
    costPerKg: 0,
  },
  {
    id: 'map',
    name: 'MAP 11-52-0',
    nPct: 11,
    pPct: 52,
    kPct: 0,
    costPerKg: 0,
  },
  {
    id: 'dap',
    name: 'DAP 18-46-0',
    nPct: 18,
    pPct: 46,
    kPct: 0,
    costPerKg: 0,
  },
  {
    id: 'mop',
    name: 'MOP 0-0-60',
    nPct: 0,
    pPct: 0,
    kPct: 60,
    costPerKg: 0,
  },
  {
    id: 'npk1',
    name: 'NPK 20-05-20',
    nPct: 20,
    pPct: 5,
    kPct: 20,
    costPerKg: 0,
  },
  {
    id: 'npk2',
    name: 'NPK 15-15-15',
    nPct: 15,
    pPct: 15,
    kPct: 15,
    costPerKg: 0,
  },
];

export default function BlendPage() {
  const devicePath = useSearchParams().get('device');
  const router = useRouter();

  // Estados para blend
  const [targets, setTargets] = useState<TargetKg>({
    N: 100,
    P2O5: 50,
    K2O: 50,
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [result, setResult] = useState<BlendSolveResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Usar o hook useSerial
  const { isServerUp, isConnected, portPath, refresh, onSendText, setTargetG } =
    useSerial();

  // Usar o contexto serial para funcionalidades específicas
  const {
    deviceConnectionStatus,
    serialConfig,
    receivedData,
    error,
    success,
    userManuallyDisconnected,
    connectToDevice,
    disconnectFromDevice,
    updateSerialConfig,
  } = useSerialContext();

  // WebSocket context
  const { disconnect: wsDisconnect } = useWebSocketContext();

  // Funções para manipulação de produtos
  const handleAddProduct = useCallback((productId: string) => {
    const product = AVAILABLE_PRODUCTS.find(p => p.id === productId);
    if (!product) return;

    setProducts(prev => [...prev, { ...product }]);
    setSelectedProducts(prev => [...prev, productId]);
  }, []);

  const handleRemoveProduct = useCallback((productId: string) => {
    setProducts(prev => prev.filter(p => p.id !== productId));
    setSelectedProducts(prev => prev.filter(id => id !== productId));
  }, []);

  const handleProductChange = useCallback(
    (productId: string, field: keyof Product, value: number) => {
      setProducts(prev =>
        prev.map(p => (p.id === productId ? { ...p, [field]: value } : p))
      );
    },
    []
  );

  const handleClearAll = useCallback(() => {
    setProducts([]);
    setSelectedProducts([]);
    setResult(null);
  }, []);

  // Função para calcular mistura
  const handleCalculateBlend = useCallback(async () => {
    if (products.length === 0) return;

    setIsCalculating(true);
    try {
      const blendResult = solveBlend(targets, products);
      setResult(blendResult);
    } catch (error) {
      console.error('Erro ao calcular mistura:', error);
      setResult(null);
    } finally {
      setIsCalculating(false);
    }
  }, [targets, products]);

  // Função para enviar para dispensador
  const handleSendToDispenser = useCallback(async () => {
    if (!result || !result.summary.withinTolerance) return;

    setIsSending(true);
    try {
      const textPayload = buildBlendTextPayload(result);

      await onSendText(textPayload);
    } catch (error) {
      console.error('Erro ao enviar para dispensador:', error);
    } finally {
      setIsSending(false);
    }
  }, [result, onSendText]);

  // Função para navegar para página de dispensar
  const handleGoToDispense = useCallback(() => {
    // Definir o target baseado no resultado do blend
    if (result && result.summary.withinTolerance) {
      const totalWeight = result.summary.totalKg;
      setTargetG(totalWeight);
    }

    const params = new URLSearchParams({ device: devicePath ?? '' });
    router.push(`/dispense?${params.toString()}`);
  }, [router, devicePath, result, setTargetG]);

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
        !userManuallyDisconnected &&
        (await checkWebSocketServerStatus())
      ) {
        await connectToDevice(devicePath);
      }
    };

    initializePage();
  }, [
    checkWebSocketServerStatus,
    connectToDevice,
    deviceConnectionStatus,
    devicePath,
    userManuallyDisconnected,
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-8">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              onClick={() => router.push('/')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </Button>
            <h1 className="text-2xl font-semibold tracking-tight">
              Modo Blend – Entrada de Mistura
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={isServerUp ? 'default' : 'destructive'}>
              {isServerUp ? 'Servidor Ativo' : 'Servidor Offline'}
            </Badge>

            {isConnected ? (
              <Badge variant="default">
                Dispositivo: {portPath ?? 'Conectado'}
              </Badge>
            ) : (
              <Badge variant="destructive">Desconectado</Badge>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={refresh.bind(null, { baudRate: 115200 })}
              title="Atualizar status"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Alertas */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="border-green-200 bg-green-50 text-green-800">
            <Wifi className="h-4 w-4" />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}

        {/* TargetsCard */}
        <TargetsCard targets={targets} onTargetsChange={setTargets} />

        {/* ProductsTable */}
        <ProductsTable
          products={products}
          selectedProducts={selectedProducts}
          onAddProduct={handleAddProduct}
          onRemoveProduct={handleRemoveProduct}
          onProductChange={handleProductChange}
          onClearAll={handleClearAll}
        />

        <div className="flex gap-2">
          <Button
            onClick={handleCalculateBlend}
            disabled={isCalculating}
            className="flex-1"
            size="lg"
          >
            <Calculator className="h-4 w-4 mr-2" />
            {isCalculating ? 'Calculating...' : 'Calculate Blend'}
          </Button>
        </div>

        {/* ResultsCard */}
        <ResultsCard
          result={result}
          onSendToDispenser={handleSendToDispenser}
          onGoToDispense={handleGoToDispense}
          isSending={isSending}
        />

        {/* SerialPanel */}
        <SerialPanel
          isConnected={isConnected}
          sending={deviceConnectionStatus === 'connecting'}
          textPayload={result ? buildBlendTextPayload(result) : ''}
          jsonPayload={result ? buildBlendJson(result) : null}
          receivedLines={receivedData}
          serialConfig={serialConfig}
          onSendText={onSendText}
          onDisconnect={disconnectFromDevice}
          onConfigChange={updateSerialConfig}
        />
      </div>
    </div>
  );
}
