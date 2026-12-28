// 26: hands the browser a town to keep as a file.

import { fileName, townFile } from '../game/saves.ts';

/** `text`: `packTown`'s. Returns the file's name. */
export function downloadTown(name: string, text: string): string {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([townFile(name, text)], { type: 'application/json' }));
  a.download = fileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return a.download;
}
