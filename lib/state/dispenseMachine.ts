export type DispenseState =
  | 'IDLE'
  | 'DISPENSING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'ERROR';

export function isActive(s: DispenseState) {
  return s === 'DISPENSING' || s === 'PAUSED';
}
