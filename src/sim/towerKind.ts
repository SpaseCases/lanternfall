// 7j: which tower stands on a tile, from what stands beside it (7c round 3 drew it so; 7j's
// costs and floor heights go by it too): alone, a wooden fire lookout; among palisades, a log
// watchtower; with stone beside it, the square stone tower (7n: which it stays while it carries an
// engine, whatever happens to the walls). Pure: `at` reads a neighbour.

export type TowerKind = 'lookout' | 'log' | 'stone';

/** The tower kind at (x, y) and whether it stands on a diagonal run only (the render turns it 45°). */
export function towerKindAt(at: (x: number, y: number) => { kind: string; grade: number; engine?: unknown } | null | undefined, x: number, y: number): { kind: TowerKind; diagonal: boolean } {
  let logs = 0;
  let stones = 0;
  let straight = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const n = at(x + dx, y + dy);
      if (!n || (n.kind !== 'wall' && n.kind !== 'gate')) continue;
      n.grade === 1 ? stones++ : logs++;
      if (!dx || !dy) straight++;
    }
  }
  if (at(x, y)?.engine) stones++;
  return { kind: logs + stones === 0 ? 'lookout' : stones === 0 ? 'log' : 'stone', diagonal: logs + stones > 0 && straight === 0 };
}
