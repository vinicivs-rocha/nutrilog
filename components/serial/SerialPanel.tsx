'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SerialConfig } from '@/types/serial';
import {
  ChevronDown,
  ChevronRight,
  Radio,
  Send,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

interface SerialPanelProps {
  isConnected: boolean;
  sending: boolean;
  textPayload: string;
  jsonPayload: object | null;
  receivedLines: string[];
  serialConfig: SerialConfig;
  onSendText: (text: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onConfigChange: (config: Partial<SerialConfig>) => void;
}

export function SerialPanel({
  isConnected,
  sending,
  textPayload,
  jsonPayload,
  receivedLines,
  serialConfig,
  onSendText,
  onDisconnect,
  onConfigChange,
}: SerialPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [sendText, setSendText] = useState('');

  // Estado padrão: expandido no desktop, colapsado no mobile
  useEffect(() => {
    const isDesktop = window.innerWidth >= 768;
    const savedState = localStorage.getItem('serialPanelOpen');

    if (savedState !== null) {
      setIsOpen(savedState === '1');
    } else {
      setIsOpen(isDesktop);
    }
  }, []);

  // Salvar estado no localStorage
  useEffect(() => {
    localStorage.setItem('serialPanelOpen', isOpen ? '1' : '0');
  }, [isOpen]);

  const handleSendText = async () => {
    if (!sendText.trim()) return;

    try {
      await onSendText(sendText);
      setSendText('');
      toast.success('Dados enviados com sucesso');
    } catch (error: unknown) {
      console.error('Falha ao enviar dados', error);
      toast.error('Falha ao enviar dados');
    }
  };

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {isOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <CardTitle className="flex items-center gap-2">
                  <Radio className="h-4 w-4" />
                  Painel Serial
                </CardTitle>
                <Badge variant={isConnected ? 'default' : 'destructive'}>
                  {isConnected ? (
                    <>
                      <Wifi className="h-3 w-3 mr-1" />
                      Conectado
                    </>
                  ) : (
                    'Desconectado'
                  )}
                </Badge>
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <CardContent className="space-y-4">
            {/* Tabs para Texto, JSON e Configuração */}
            <Tabs defaultValue="texto" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="texto">Texto</TabsTrigger>
                <TabsTrigger value="json">JSON</TabsTrigger>
                <TabsTrigger value="config">Configuração</TabsTrigger>
              </TabsList>

              <TabsContent value="texto" className="space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Payload de Texto (somente leitura)
                  </label>
                  <div className="bg-muted p-3 rounded-md font-mono text-sm min-h-[60px]">
                    {textPayload || 'Nenhum payload de texto disponível'}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="json" className="space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Payload JSON (somente leitura)
                  </label>
                  <div className="bg-muted p-3 rounded-md font-mono text-sm min-h-[60px]">
                    {jsonPayload ? (
                      <pre>{JSON.stringify(jsonPayload, null, 2)}</pre>
                    ) : (
                      'Nenhum payload JSON disponível'
                    )}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="config" className="space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    <h3 className="font-medium">
                      Configurações da Porta Serial
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Baud Rate
                      </label>
                      <select
                        value={serialConfig.baudRate}
                        onChange={e =>
                          onConfigChange({
                            baudRate: parseInt(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isConnected || sending}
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
                          onConfigChange({
                            dataBits: parseInt(e.target.value) as 5 | 6 | 7 | 8,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isConnected || sending}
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
                          onConfigChange({
                            stopBits: parseInt(e.target.value) as 1 | 2,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isConnected || sending}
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
                          onConfigChange({
                            parity: e.target.value as
                              | 'none'
                              | 'even'
                              | 'odd'
                              | 'mark'
                              | 'space',
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isConnected || sending}
                      >
                        <option value="none">None</option>
                        <option value="even">Even</option>
                        <option value="odd">Odd</option>
                        <option value="mark">Mark</option>
                        <option value="space">Space</option>
                      </select>
                    </div>
                  </div>

                  {isConnected && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                      <p className="text-sm text-blue-800">
                        <Settings className="w-4 h-4 inline mr-1" />
                        As configurações da porta serial não podem ser alteradas
                        enquanto o dispositivo estiver conectado. Desconecte o
                        dispositivo para modificar as configurações.
                      </p>
                    </div>
                  )}

                  {!isConnected && (
                    <div className="p-3 bg-green-50 border border-green-200 rounded-md">
                      <p className="text-sm text-green-800">
                        <Settings className="w-4 h-4 inline mr-1" />
                        As configurações podem ser alteradas. Conecte o
                        dispositivo para aplicar as novas configurações.
                      </p>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>

            {/* Campo de envio */}
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Enviar Comando
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sendText}
                  onChange={e => setSendText(e.target.value)}
                  placeholder="Digite o comando para enviar..."
                  className="flex-1 px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                  onKeyDown={e => e.key === 'Enter' && handleSendText()}
                  disabled={!isConnected || sending}
                />
                <Button
                  onClick={handleSendText}
                  disabled={!sendText.trim() || !isConnected || sending}
                  size="icon"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Console de dados recebidos */}
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Console (dados recebidos)
              </label>
              <div className="bg-muted p-3 rounded-md font-mono text-sm h-32 overflow-y-auto">
                {receivedLines.length === 0 ? (
                  <p className="text-muted-foreground">Aguardando dados...</p>
                ) : (
                  receivedLines.map((line, index) => (
                    <div key={index} className="mb-1">
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Botões de ação */}
            <div className="flex gap-3 pt-4 border-t">
              <Button
                onClick={onDisconnect}
                variant="destructive"
                disabled={!isConnected}
                className="flex-1"
              >
                <WifiOff className="h-4 w-4 mr-2" />
                Desconectar
              </Button>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
