import fs from 'node:fs';

let inPath = process.argv[2];
let outPath = process.argv[3];
if (!inPath) {
  const name = fs.readdirSync('/input')[0];
  inPath = '/input/' + name;
  outPath = '/output/' + name.replace(/\.in$/, '.out');
}
const buf = fs.readFileSync(inPath);
const n = buf.length;

// Open-addressing hash table over word bytes in the input buffer.
// starts[k] holds word offset + 1 (0 = empty slot).
let cap = 1024;
while (cap < n / 16) cap *= 2;
let mask = cap - 1;
let used = 0;
let starts = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Int32Array(cap);

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c <= 32) { i++; continue; }
  const start = i;
  let h = 0;
  while (i < n && (c = buf[i]) > 32) {
    h = (Math.imul(h, 257) ^ c) | 0;
    i++;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  const len = i - start;
  let idx = h & mask;
  for (;;) {
    const st = starts[idx];
    if (!st) {
      starts[idx] = start + 1;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      used++;
      if (used * 2 > cap) {
        const os = starts, ol = lens, oc = counts, oh = hashes;
        cap *= 2;
        mask = cap - 1;
        starts = new Int32Array(cap);
        lens = new Int32Array(cap);
        counts = new Int32Array(cap);
        hashes = new Int32Array(cap);
        for (let k = 0; k < os.length; k++) {
          if (os[k]) {
            let t = oh[k] & mask;
            while (starts[t]) t = (t + 1) & mask;
            starts[t] = os[k];
            lens[t] = ol[k];
            counts[t] = oc[k];
            hashes[t] = oh[k];
          }
        }
      }
      break;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      const s0 = st - 1;
      let eq = true;
      for (let k = 0; k < len; k++) {
        if (buf[s0 + k] !== buf[start + k]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Lexicographic byte compare of two words in buf: -1, 0 or 1.
function cmpWord(aStart, aLen, bStart, bLen) {
  const m = aLen < bLen ? aLen : bLen;
  for (let k = 0; k < m; k++) {
    const d = buf[aStart + k] - buf[bStart + k];
    if (d) return d;
  }
  return aLen - bLen;
}

// Keep the best 10: count descending, word ascending on ties.
const top = []; // [count, start, len]
for (let k = 0; k < cap; k++) {
  const st = starts[k];
  if (!st) continue;
  const cnt = counts[k];
  const start = st - 1;
  const len = lens[k];
  if (top.length === 10) {
    const worst = top[9];
    if (cnt < worst[0]) continue;
    if (cnt === worst[0] && cmpWord(start, len, worst[1], worst[2]) >= 0) continue;
  }
  let pos = top.length;
  while (pos > 0) {
    const e = top[pos - 1];
    if (e[0] > cnt) break;
    if (e[0] === cnt && cmpWord(e[1], e[2], start, len) < 0) break;
    pos--;
  }
  top.splice(pos, 0, [cnt, start, len]);
  if (top.length > 10) top.length = 10;
}

let out = '';
for (const e of top) {
  out += buf.toString('latin1', e[1], e[1] + e[2]) + ' ' + e[0] + '\n';
}
fs.writeFileSync(outPath, out);
