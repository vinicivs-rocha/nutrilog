export const Commands = {
  tare: () => 'TARE\n',
  calibrate: () => 'CALIBRATE\n',
  start: () => 'START\n',
  stop: () => 'STOP\n',
  setTarget: (g: number) => `SET TARGET:${g}\n`,
  ping: () => 'PING\n',
};
