import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

export function DispenseHeader({
  isServerUp,
  isConnected,
  portPath,
  onRefresh,
}: {
  isServerUp: boolean;
  isConnected: boolean;
  portPath?: string;
  onRefresh: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
          Dispensar
        </h1>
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
            onClick={onRefresh}
            title="Atualizar status"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
