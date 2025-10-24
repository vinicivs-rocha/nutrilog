import { Button } from '@/components/ui/button';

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
  return (
    <div className="flex flex-wrap items-center gap-3 justify-center">
      <Button
        variant="outline"
        onClick={onTare}
        disabled={disabled}
        onDoubleClick={onCalibrate}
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
