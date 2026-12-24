// M12: lets Node read and write compressed sound with no extra packages: a hidden Chrome on this computer does
// the decoding (mp3, ogg, wav in; plain numbers out) and the Opus encoding, over a page served to it alone.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const CHROME = [process.env['CHROME'], 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
export interface Sound { rate: number; channels: Float32Array[] }
type Job = { do: 'decode'; file: string; rate: number } | { do: 'encode'; sound: Sound; kbps: number };

const PAGE = `<!doctype html><script>(async()=>{
const jobs=await (await fetch('/jobs')).json();
const send=(i,b)=>fetch('/done/'+i,{method:'POST',body:b});
await Promise.all([0,1,2].map(async()=>{for(let j;(j=jobs.shift());){try{
 const data=await (await fetch('/in/'+j.i)).arrayBuffer();
 if(j.do==='decode'){const b=await new OfflineAudioContext(1,1,j.rate).decodeAudioData(data);
  const out=new Float32Array(1+b.length*b.numberOfChannels);out[0]=b.numberOfChannels;
  for(let c=0;c<b.numberOfChannels;c++)out.set(b.getChannelData(c),1+c*b.length);await send(j.i,out);
 }else{const all=new Float32Array(data),n=all.length/j.channels,bits=[];let head=null;
  const e=new AudioEncoder({output:(c,m)=>{if(m?.decoderConfig?.description&&!head)head=new Uint8Array(m.decoderConfig.description.slice?m.decoderConfig.description.slice(0):m.decoderConfig.description);const d=new Uint8Array(c.byteLength);c.copyTo(d);bits.push(d)},error:x=>{throw x}});
  e.configure({codec:'opus',sampleRate:48000,numberOfChannels:j.channels,bitrate:j.kbps*1000,opus:{frameDuration:20000}});
  for(let f=0;f<n;f+=48000){const k=Math.min(48000,n-f),d=new Float32Array(k*j.channels);for(let c=0;c<j.channels;c++)d.set(all.subarray(c*n+f,c*n+f+k),c*k);
   e.encode(new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:k,numberOfChannels:j.channels,timestamp:f/48000*1e6,data:d}));}
  await e.flush();const all2=[head??new Uint8Array(0),...bits],len=new Uint32Array([all2.length,...all2.map(b=>b.length)]);await send(j.i,new Blob([len,...all2]));}
}catch(x){await fetch('/bad/'+j.i,{method:'POST',body:String(x)})}}}));
await fetch('/end',{method:'POST'});})()</script>`;

async function run(jobs: Job[]): Promise<Buffer[]> {
  if (!CHROME) throw new Error('no Chrome found; set CHROME to its path');
  const out: Buffer[] = [], profile = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-browser-'));
  return new Promise((done, fail) => {
    const server = http.createServer((q, r) => {
      const [, what, i] = q.url!.split('/'), j = jobs[Number(i)];
      if (q.method === 'POST') {
        const parts: Buffer[] = [];
        q.on('data', (d: Buffer) => parts.push(d)).on('end', () => {
          r.end();
          if (what === 'done') out[Number(i)] = Buffer.concat(parts);
          else if (what === 'bad') stop(new Error(`${j?.do === 'decode' ? j.file : `encoding ${i}`}: ${Buffer.concat(parts).toString()}`));
          else if (what === 'end') stop();
        });
      } else if (what === 'jobs') r.end(JSON.stringify(jobs.map((x, n) => (x.do === 'decode' ? { i: n, do: x.do, rate: x.rate } : { i: n, do: x.do, kbps: x.kbps, channels: x.sound.channels.length }))));
      else if (what === 'in' && j) r.end(j.do === 'decode' ? fs.readFileSync(j.file) : Buffer.concat(j.sound.channels.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))));
      else r.setHeader('content-type', 'text/html').end(what === '' ? PAGE : '');
    });
    let over = false;
    const stop = (e?: Error): void => {
      if (over) return;
      over = true;
      clearTimeout(late);
      chrome.once('exit', () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system clears its temp folder */ } });
      chrome.kill();
      server.close();
      server.closeAllConnections();
      if (e) fail(e); else done(out);
    };
    let chrome: ReturnType<typeof spawn>;
    const late = setTimeout(() => stop(new Error('Chrome took over 4 minutes')), 240e3);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
      chrome.on('error', stop);
    });
  });
}

export async function decode(files: string[], rate: number): Promise<Sound[]> {
  return (await run(files.map((file) => ({ do: 'decode', file, rate })))).map((b) => {
    const a = new Float32Array(new Uint8Array(b).buffer), c = a[0]!, n = (a.length - 1) / c;
    return { rate, channels: Array.from({ length: c }, (_, i) => a.slice(1 + i * n, 1 + (i + 1) * n)) };
  });
}

/** Sounds at 48 kHz into Ogg Opus files. */
export async function encode(sounds: Sound[], kbps: number): Promise<Buffer[]> {
  if (sounds.some((s) => s.rate !== 48000)) throw new Error('Opus wants 48 kHz');
  return (await run(sounds.map((sound) => ({ do: 'encode', sound, kbps })))).map((b, k) => {
    const n = b.readUInt32LE(0), parts: Buffer[] = [];
    let at = 4 + n * 4;
    for (let i = 0; i < n; i++) { const len = b.readUInt32LE(4 + i * 4); parts.push(b.subarray(at, at + len)); at += len; }
    return ogg(parts[0]!, parts.slice(1), sounds[k]!.channels[0]!.length, sounds[k]!.channels.length);
  });
}

const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
function ogg(head: Buffer, packets: Buffer[], frames: number, channels: number): Buffer {
  const pages: Buffer[] = [];
  if (head.length < 19) { head = Buffer.from('OpusHead\x01\x00\x38\x01\x80\xbb\x00\x00\x00\x00\x00', 'latin1'); head[9] = channels; }
  const skip = head.readUInt16LE(10);
  const page = (ps: Buffer[], granule: number, flag: number): void => {
    const lace = ps.flatMap((p) => [...Array<number>(Math.floor(p.length / 255)).fill(255), p.length % 255]);
    const h = Buffer.alloc(27 + lace.length);
    h.write('OggS'); h[5] = flag; h.writeBigInt64LE(BigInt(granule), 6); h.writeUInt32LE(0x4c46, 14); h.writeUInt32LE(pages.length, 18); h[26] = lace.length;
    h.set(lace, 27);
    const all = Buffer.concat([h, ...ps]);
    let c = 0;
    for (const v of all) c = ((c << 8) ^ CRC[(c >>> 24) ^ v]!) >>> 0;
    all.writeUInt32LE(c, 22);
    pages.push(all);
  };
  const tags = Buffer.from('OpusTags\x00\x00\x00\x00\x00\x00\x00\x00', 'latin1');
  page([head], 0, 2);
  page([tags], 0, 0);
  for (let i = 0; i < packets.length; i += 25) {
    const last = i + 25 >= packets.length;
    page(packets.slice(i, i + 25), last ? Math.min(frames + skip, packets.length * 960) : (i + 25) * 960, last ? 4 : 0);
  }
  return Buffer.concat(pages);
}
