// 7c: the pieces a wall drag's ghost is drawn from (no DOM, so the preview tool can use it too):
// a core per tile, turned along the run, and an arm each way between neighbouring tiles.

import type { ModelName } from './city/buildings.ts';

/**
 * 7c: the pieces a line ghost draws for its wall tiles: each tile's post and an arm to the next
 * tile and back from it (straight or diagonal), so the ghost reads as the wall it will be.
 * Returns [model, tile x, tile y, turn in radians] per piece.
 */
export function lineGhostPieces(tiles: Array<[number, number]>, grade: number): Array<[ModelName, number, number, number]> {
  const core: ModelName = grade === 1 ? 'wallCore' : 'palisadeCore';
  const arm = (diag: boolean): ModelName => (grade === 1 ? (diag ? 'wallArmDiag' : 'wallArm') : diag ? 'palisadeArmDiag' : 'palisadeArm');
  const out: Array<[ModelName, number, number, number]> = [];
  tiles.forEach(([x, y], i) => {
    const next = tiles[i + 1];
    let along = 0;
    if (next) {
      const dx = next[0] - x;
      const dy = next[1] - y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) {
        const ry = Math.atan2(-dy, dx);
        along = ry;
        out.push([arm(dx !== 0 && dy !== 0), x, y, ry], [arm(dx !== 0 && dy !== 0), next[0], next[1], ry + Math.PI]);
      }
    } else if (i > 0) {
      const [px, py] = tiles[i - 1]!;
      along = Math.atan2(-(y - py), x - px);
    }
    out.push([core, x, y, along]);
  });
  return out;
}
