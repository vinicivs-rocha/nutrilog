interface RateIndicatorProps {
  rateGs: number | undefined;
  state: string;
}

export function RateIndicator({ rateGs, state }: RateIndicatorProps) {
  // Só renderiza quando dispensando ou pausado
  if (state !== 'DISPENSING' && state !== 'PAUSED') {
    return null;
  }

  // Se não há taxa disponível, não renderiza
  if (typeof rateGs !== 'number' || rateGs <= 0) {
    return null;
  }

  // Lógica das barras: 4 barras com thresholds de 5, 10, 15, 20 g/s
  const getBarHeight = (barIndex: number) => {
    const thresholds = [5, 10, 15, 20];
    const threshold = thresholds[barIndex];
    const percentage = Math.min(100, (rateGs / threshold) * 100);
    return Math.max(0, percentage);
  };

  return (
    <div>
      {/* Barras verticais */}
      <div className="flex items-end justify-center gap-2 h-16">
        {[0, 1, 2, 3].map(barIndex => {
          const height = getBarHeight(barIndex);
          const isActive = height > 0;

          return (
            <div
              key={barIndex}
              className={`w-6 rounded-t transition-all duration-300 ${
                isActive ? 'bg-blue-400' : 'bg-gray-600'
              }`}
              style={{
                height: `${Math.max(8, height)}%`,
              }}
            />
          );
        })}
      </div>

      {/* Valor numérico */}
      <div className="text-center">
        <p className="text-xl font-semibold">{rateGs.toFixed(1)} g/s</p>
      </div>
    </div>
  );
}
