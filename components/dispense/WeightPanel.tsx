import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function WeightPanel({
  weight,
  target,
  state,
}: {
  weight: number;
  target: number;
  state: string;
}) {
  return (
    <Card className="rounded-2xl shadow-sm text-center">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Peso Atual</CardTitle>
        <CardDescription>Leitura em tempo real</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-5xl md:text-6xl font-semibold">
          {weight.toFixed(1)} g
        </p>
        <p className="text-sm text-muted-foreground">
          Meta: {target.toFixed(1)} g
        </p>
        <div className="flex justify-center">
          <Badge variant={state === 'DISPENSING' ? 'default' : 'secondary'}>
            {state}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
