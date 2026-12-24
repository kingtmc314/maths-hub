/** Conventional Mark Six number colours, for display only. They do not affect the draw. */
const RED = new Set([1,2,7,8,12,13,18,19,23,24,29,30,34,35,40,45,46]);
const BLUE = new Set([3,4,9,10,14,15,20,25,26,31,36,37,41,42,47,48]);
export type BallColor = 'red' | 'blue' | 'green';
export function ballColor(number: number): BallColor {
  if (!Number.isInteger(number) || number < 1 || number > 49) throw new RangeError('Ball number must be an integer from 1 to 49');
  return RED.has(number) ? 'red' : BLUE.has(number) ? 'blue' : 'green';
}
