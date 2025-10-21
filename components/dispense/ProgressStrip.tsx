import { Progress } from '@/components/ui/progress';

export function ProgressStrip({
  weight,
  target,
}: {
  weight: number;
  target: number;
}) {
  const percent = target > 0 ? Math.min(100, (weight / target) * 100) : 0;
  return (
    <div className="space-y-1">
      <Progress value={percent} />
      <p className="text-sm text-muted-foreground text-center">
        {percent.toFixed(1)}%
      </p>
    </div>
  );
}
