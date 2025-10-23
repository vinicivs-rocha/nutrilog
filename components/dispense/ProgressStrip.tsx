import { Progress } from '@/components/ui/progress';
import { useEffect, useState } from 'react';

export function ProgressStrip({
  weight,
  target,
}: {
  weight: number;
  target: number;
}) {
  const percent = target > 0 ? Math.min(100, (weight / target) * 100) : 0;
  const [displayPercent, setDisplayPercent] = useState(percent);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (Math.abs(percent - displayPercent) > 0.1) {
      setIsAnimating(true);

      const startPercent = displayPercent;
      const endPercent = percent;
      const duration = 100;
      const startTime = Date.now();

      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Easing function for smooth animation
        const easeOutCubic = 1 - Math.pow(1 - progress, 3);
        const currentPercent =
          startPercent + (endPercent - startPercent) * easeOutCubic;

        setDisplayPercent(currentPercent);

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          setDisplayPercent(endPercent);
          setIsAnimating(false);
        }
      };

      requestAnimationFrame(animate);
    }
  }, [percent, displayPercent]);

  return (
    <div className="space-y-1">
      <Progress value={displayPercent} />
      <p
        className={`text-sm text-muted-foreground text-center transition-all duration-300 ${
          isAnimating ? 'scale-105 text-blue-600 font-semibold' : 'scale-100'
        }`}
      >
        {displayPercent.toFixed(1)}%
      </p>
    </div>
  );
}
