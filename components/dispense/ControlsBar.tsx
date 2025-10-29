import { Button } from '@/components/ui/button';
import { useRef } from 'react';

export function ControlsBar({
  state,
  disabled,
  onTare,
  onStart,
  onStop,
  onCalibrate,
}: {
  state: string;
  disabled: boolean;
  onTare: () => void;
  onStart: () => void;
  onStop: () => void;
  onCalibrate: () => void;
  target: number;
}) {
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleClick = () => {
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
      return; // This was a double click, ignore the single click
    }

    clickTimeoutRef.current = setTimeout(() => {
      onTare();
      clickTimeoutRef.current = null;
    }, 200);
  };

  const handleDoubleClick = () => {
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
    }
    onCalibrate();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 justify-center">
      <Button
        variant="outline"
        onClick={handleClick}
        disabled={disabled}
        onDoubleClick={handleDoubleClick}
      >
        Tare
      </Button>
      {state === 'DISPENSING' ? (
        <Button variant="destructive" onClick={onStop} disabled={disabled}>
          Parar
        </Button>
      ) : (
        <Button variant="default" onClick={onStart} disabled={disabled}>
          Iniciar
        </Button>
      )}
    </div>
  );
}
