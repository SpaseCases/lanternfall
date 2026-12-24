// M12: draws the sounds in the background, so the game never waits for them.
import { make, type Made, type Order } from './bank.ts';

export interface Ask { n: number; order: Order }
export interface Answer { n: number; made: Made }

const port = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage(m: Answer, move: Transferable[]): void };
port.onmessage = ({ data: { n, order } }) => {
  const made = make(order);
  port.postMessage({ n, made }, made.channels.map((c) => c.buffer as ArrayBuffer));
};
