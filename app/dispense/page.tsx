'use client';
import { ControlsBar } from '@/components/dispense/ControlsBar';
import { DispenseHeader } from '@/components/dispense/DispenseHeader';
import { EventsLog } from '@/components/dispense/EventsLog';
import { ProgressStrip } from '@/components/dispense/ProgressStrip';
import { RateIndicator } from '@/components/dispense/RateIndicator';
import { WeightPanel } from '@/components/dispense/WeightPanel';
import { Commands } from '@/lib/serial/commands';
import { useSerial } from '@/lib/serial/useSerial';
import { Suspense } from 'react';

function DispensePageContent() {
  const {
    isServerUp,
    isConnected,
    portPath,
    refresh,
    onSendText,
    receivedLines,
    rateGs,
    targetG,
    weightG,
    state,
  } = useSerial();

  const disabled = !isServerUp || !isConnected;
  const onTare = () => onSendText(Commands.tare());
  const onStart = () => onSendText(Commands.start());
  const onStop = () => onSendText(Commands.stop());
  const onCalibrate = () => onSendText(Commands.calibrate());

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6 md:space-y-8">
      <DispenseHeader
        isServerUp={isServerUp}
        isConnected={isConnected}
        portPath={portPath ?? undefined}
        onRefresh={refresh}
      />
      <section className="space-y-6 md:space-y-8">
        <WeightPanel weight={weightG} target={targetG} state={state} />
        <RateIndicator rateGs={rateGs} state={state} />
        <ProgressStrip weight={weightG} target={targetG} />
        <ControlsBar
          state={state}
          disabled={disabled}
          onTare={onTare}
          onStart={onStart}
          onStop={onStop}
          onCalibrate={onCalibrate}
          target={targetG}
        />
        <EventsLog lines={receivedLines} />
      </section>
    </div>
  );
}

export default function DispensePage() {
  return (
    <Suspense fallback={<div>Carregando...</div>}>
      <DispensePageContent />
    </Suspense>
  );
}
