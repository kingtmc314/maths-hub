export type DrawEvent = { kind: 'capture' | 'lift' | 'roll' | 'land'; index: number; at: number };

export const INITIAL_MIX_MS = 30_000;

/** Mix first, then seven balls travel one by one with pauses between them. */
export function drawTimeline(): DrawEvent[] {
  return Array.from({ length: 7 }, (_, index) => {
    const start = INITIAL_MIX_MS + index * 3100;
    return [
      { kind: 'capture' as const, index, at: start },
      { kind: 'lift' as const, index, at: start + 650 },
      { kind: 'roll' as const, index, at: start + 1500 },
      { kind: 'land' as const, index, at: start + 2350 },
    ];
  }).flat();
}

/** Visual accounting only: selection is already made by the independent draw engine. */
export function remainingBalls(drawn: readonly number[], activeBall: number | null): number[] {
  const removed = new Set(drawn);
  if (activeBall !== null) removed.add(activeBall);
  return Array.from({ length: 49 }, (_, i) => i + 1).filter(number => !removed.has(number));
}
