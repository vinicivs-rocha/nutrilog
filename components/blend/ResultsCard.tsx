'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BlendSolveResult } from '@/types/blend';
import { Send, ArrowRight } from 'lucide-react';

interface ResultsCardProps {
  result: BlendSolveResult | null;
  onSendToDispenser: () => void;
  onGoToDispense?: () => void;
  isSending?: boolean;
}

export function ResultsCard({
  result,
  onSendToDispenser,
  onGoToDispense,
  isSending = false,
}: ResultsCardProps) {
  const getDeviationBadgeVariant = (deviation: number) => {
    const absDeviation = Math.abs(deviation);
    if (absDeviation <= 3) return 'default';
    return 'destructive';
  };

  const canSendToDispenser = result && result.summary.withinTolerance;

  return (
    result && (
      <Card>
        <CardHeader>
          <CardTitle>Blend Results</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-4">
            {/* Badges de desvio */}
            <div className="flex flex-wrap gap-2">
              <Badge
                variant={getDeviationBadgeVariant(
                  result.summary.deviationPct.N
                )}
              >
                N Deviation: {result.summary.deviationPct.N.toFixed(1)}%
              </Badge>
              <Badge
                variant={getDeviationBadgeVariant(
                  result.summary.deviationPct.P2O5
                )}
              >
                P₂O₅ Deviation: {result.summary.deviationPct.P2O5.toFixed(1)}%
              </Badge>
              <Badge
                variant={getDeviationBadgeVariant(
                  result.summary.deviationPct.K2O
                )}
              >
                K₂O Deviation: {result.summary.deviationPct.K2O.toFixed(1)}%
              </Badge>
            </div>

            {/* Detalhes da mistura calculada */}
            <div className="p-4 bg-muted rounded-lg">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <div className="text-muted-foreground">Total Weight</div>
                  <div className="font-semibold">
                    {result.summary.totalKg.toFixed(2)} g
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">N Content</div>
                  <div className="font-semibold">
                    {result.summary.achieved.N.toFixed(2)} g N
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">P₂O₅ Content</div>
                  <div className="font-semibold">
                    {result.summary.achieved.P2O5.toFixed(2)} g P₂O₅
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">K₂O Content</div>
                  <div className="font-semibold">
                    {result.summary.achieved.K2O.toFixed(2)} g K₂O
                  </div>
                </div>
              </div>
            </div>

            {/* Detalhes dos produtos na mistura */}
            {result.items.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Blend Composition:</h4>
                <div className="space-y-1">
                  {result.items.map((item, index) => (
                    <div
                      key={index}
                      className="flex justify-between text-sm p-2 bg-muted rounded"
                    >
                      <span>{item.name}</span>
                      <span className="font-medium">
                        {item.qtyKg.toFixed(2)} g
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Botões de ação */}
            <div className="flex gap-2">
              <Button
                onClick={onSendToDispenser}
                disabled={!canSendToDispenser || isSending}
                className="flex-1"
                size="lg"
              >
                <Send className="h-4 w-4 mr-2" />
                {isSending ? 'Sending...' : 'Send to Dispenser'}
              </Button>

              {canSendToDispenser && onGoToDispense && (
                <Button
                  onClick={onGoToDispense}
                  variant="default"
                  className="flex-1"
                  size="lg"
                >
                  <ArrowRight className="h-4 w-4 mr-2" />
                  Ir para Dispensar
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  );
}
