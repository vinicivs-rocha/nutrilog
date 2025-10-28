import { BlendSolveResult } from '@/types/blend';

/**
 * Constrói payload de texto para dispositivo serial
 * Formato: TARGET:...\n
 */
export function buildBlendTextPayload(result: BlendSolveResult): string {
  return `TARGET:${result.summary.totalKg.toFixed(2)}\n`;
}

/**
 * Constrói payload JSON para dispositivo serial
 */
export function buildBlendJson(result: BlendSolveResult): object {
  return {
    version: '1.0',
    timestamp: new Date().toISOString(),
    mode: result.mode,
    items: result.items.map(item => ({
      name: item.name,
      qtyKg: Number(item.qtyKg.toFixed(2)),
      contribN: Number(item.contribN.toFixed(2)),
      contribP2O5: Number(item.contribP2O5.toFixed(2)),
      contribK2O: Number(item.contribK2O.toFixed(2)),
      cost: item.cost ? Number(item.cost.toFixed(2)) : undefined,
    })),
    summary: {
      totalKg: Number(result.summary.totalKg.toFixed(2)),
      achieved: {
        N: Number(result.summary.achieved.N.toFixed(2)),
        P2O5: Number(result.summary.achieved.P2O5.toFixed(2)),
        K2O: Number(result.summary.achieved.K2O.toFixed(2)),
      },
      deviationKg: {
        N: Number(result.summary.deviationKg.N.toFixed(2)),
        P2O5: Number(result.summary.deviationKg.P2O5.toFixed(2)),
        K2O: Number(result.summary.deviationKg.K2O.toFixed(2)),
      },
      deviationPct: {
        N: Number(result.summary.deviationPct.N.toFixed(1)),
        P2O5: Number(result.summary.deviationPct.P2O5.toFixed(1)),
        K2O: Number(result.summary.deviationPct.K2O.toFixed(1)),
      },
      withinTolerance: result.summary.withinTolerance,
    },
  };
}

/**
 * Extrai taxa de dosagem de uma linha recebida do dispositivo
 * Procura por padrão: RATE:<número>g/s ou RATE:<número>
 */
export function parseDispenseRate(line: string): number | null {
  const match = line.match(/RATE:\s*(\d+(?:\.\d+)?)\s*(?:g\/s)?/i);
  if (match) {
    return parseFloat(match[1]);
  }
  return null;
}
