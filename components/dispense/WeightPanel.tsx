import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useEffect, useState } from 'react';

export function WeightPanel({
  weight,
  target,
  state,
}: {
  weight: number;
  target: number;
  state: string;
}) {
  const [displayWeight, setDisplayWeight] = useState(weight);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (Math.abs(weight - displayWeight) > 0.1) {
      setIsAnimating(true);

      const startWeight = displayWeight;
      const endWeight = weight;
      const duration = 100;
      const startTime = Date.now();

      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Easing function for smooth animation
        const easeOutCubic = 1 - Math.pow(1 - progress, 3);
        const currentWeight =
          startWeight + (endWeight - startWeight) * easeOutCubic;

        setDisplayWeight(currentWeight);

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          setDisplayWeight(endWeight);
          setIsAnimating(false);
        }
      };

      requestAnimationFrame(animate);
    }
  }, [weight, displayWeight]);

  return (
    <Card className="rounded-2xl shadow-sm text-center">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Peso Atual</CardTitle>
        <CardDescription>Leitura em tempo real</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <p
          className={`text-5xl md:text-6xl font-semibold transition-all duration-300 ${
            isAnimating ? 'scale-105 text-blue-600' : 'scale-100'
          }`}
        >
          {displayWeight.toFixed(1)} g
        </p>
        <p className="text-sm text-muted-foreground">
          Meta: {target.toFixed(1)} g
        </p>
        <div className="flex justify-center">
          <Badge
            variant={
              state === 'DISPENSING'
                ? 'default'
                : state === 'CALIBRATION NEEDED'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {state}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
