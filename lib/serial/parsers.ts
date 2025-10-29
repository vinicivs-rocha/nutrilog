export type ParsedMsg =
  | { type: 'weight'; grams: number }
  | { type: 'rate'; gs: number }
  | { type: 'target'; grams: number }
  | {
      type: 'state';
      value:
        | 'IDLE'
        | 'DISPENSING'
        | 'TARING'
        | 'PAUSED'
        | 'COMPLETED'
        | 'ERROR'
        | 'CALIBRATING'
        | 'CALIBRATION NEEDED';
    }
  | { type: 'ack'; cmd: string }
  | { type: 'err'; code?: string; message?: string }
  | { type: 'other'; raw: string };

const num = (s: string) => {
  const v = Number(String(s).trim());
  return Number.isFinite(v) ? v : NaN;
};

export function parseLine(line: string): ParsedMsg {
  const t = line.trim();
  if (/^WEIGHT:/i.test(t))
    return { type: 'weight', grams: num(t.split(':')[1]) };
  if (/^RATE:/i.test(t)) return { type: 'rate', gs: num(t.split(':')[1]) };
  if (/^TARGET:/i.test(t))
    return { type: 'target', grams: num(t.split(':')[1]) };
  if (/^STATE:/i.test(t))
    return {
      type: 'state',
      value: t.split(':')[1]?.trim().toUpperCase() as
        | 'IDLE'
        | 'DISPENSING'
        | 'TARING'
        | 'PAUSED'
        | 'COMPLETED'
        | 'ERROR'
        | 'CALIBRATING'
        | 'CALIBRATION NEEDED',
    };
  if (/^ACK:/i.test(t))
    return { type: 'ack', cmd: t.split(':')[1]?.trim() ?? '' };
  if (/^ERR:/i.test(t)) {
    const [, rest] = t.split(':');
    const [code, ...msg] = (rest ?? '').split(':');
    return { type: 'err', code: code?.trim(), message: msg.join(':').trim() };
  }
  return { type: 'other', raw: line };
}
