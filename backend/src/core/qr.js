import { fail } from './errors.js';

const VERSION = 6;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 136;
const BLOCK_DATA = 68;
const ECC_CODEWORDS = 18;
const ALIGNMENT = [6, 34];
const FORMAT_L_MASK0 = 0x77c4;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
let value = 1;
for (let i = 0; i < 255; i++) {
  EXP[i] = value;
  LOG[value] = i;
  value <<= 1;
  if (value & 0x100) value ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

function mul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function polyMul(a, b) {
  const out = new Uint8Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] ^= mul(a[i], b[j]);
  return [...out];
}

function generator(degree) {
  let g = [1];
  for (let i = 0; i < degree; i++) g = polyMul(g, [1, EXP[i]]);
  return g;
}

const RS_GENERATOR = generator(ECC_CODEWORDS);

function reedSolomon(data) {
  const rem = new Uint8Array(ECC_CODEWORDS);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ECC_CODEWORDS - 1] = 0;
    if (factor !== 0) for (let i = 0; i < ECC_CODEWORDS; i++) rem[i] ^= mul(RS_GENERATOR[i + 1], factor);
  }
  return [...rem];
}

function pushBits(bits, val, length) {
  for (let i = length - 1; i >= 0; i--) bits.push((val >>> i) & 1);
}

function encodeData(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > 134) fail('INVALID_INPUT', 400, { reason: 'QR_PAYLOAD_TOO_LONG' });
  const bits = [];
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  for (const b of bytes) pushBits(bits, b, 8);
  const capacity = DATA_CODEWORDS * 8;
  for (let i = 0; i < 4 && bits.length < capacity; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  let pad = 0;
  while (data.length < DATA_CODEWORDS) data.push((pad++ & 1) === 0 ? 0xec : 0x11);
  const a = data.slice(0, BLOCK_DATA), b = data.slice(BLOCK_DATA);
  const ea = reedSolomon(a), eb = reedSolomon(b), out = [];
  for (let i = 0; i < BLOCK_DATA; i++) out.push(a[i], b[i]);
  for (let i = 0; i < ECC_CODEWORDS; i++) out.push(ea[i], eb[i]);
  return out;
}

function finder(m, row, col) {
  for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
    const y = row + r, x = col + c;
    if (y < 0 || x < 0 || y >= SIZE || x >= SIZE) continue;
    m[y][x] = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
  }
}

function alignment(m, row, col) {
  if (m[row][col] !== null) return;
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) m[row + r][col + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
}

function reserveFunctions(m) {
  finder(m, 0, 0); finder(m, 0, SIZE - 7); finder(m, SIZE - 7, 0);
  for (const r of ALIGNMENT) for (const c of ALIGNMENT) alignment(m, r, c);
  for (let i = 8; i < SIZE - 8; i++) {
    if (m[i][6] === null) m[i][6] = i % 2 === 0;
    if (m[6][i] === null) m[6][i] = i % 2 === 0;
  }
  for (let i = 0; i < 15; i++) {
    const dark = ((FORMAT_L_MASK0 >>> i) & 1) !== 0;
    if (i < 6) m[i][8] = dark;
    else if (i < 8) m[i + 1][8] = dark;
    else m[SIZE - 15 + i][8] = dark;
    if (i < 8) m[8][SIZE - i - 1] = dark;
    else if (i === 8) m[8][7] = dark;
    else m[8][15 - i - 1] = dark;
  }
  m[SIZE - 8][8] = true;
}

function dataMatrix(text) {
  const m = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  reserveFunctions(m);
  const bytes = encodeData(text);
  let row = SIZE - 1, inc = -1, byteIndex = 0, bitIndex = 7;
  for (let col = SIZE - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    while (true) {
      for (let c = 0; c < 2; c++) {
        const x = col - c;
        if (m[row][x] !== null) continue;
        let dark = false;
        if (byteIndex < bytes.length) dark = ((bytes[byteIndex] >>> bitIndex) & 1) !== 0;
        if ((row + x) % 2 === 0) dark = !dark;
        m[row][x] = dark;
        bitIndex--;
        if (bitIndex < 0) { byteIndex++; bitIndex = 7; }
      }
      row += inc;
      if (row < 0 || row >= SIZE) { row -= inc; inc = -inc; break; }
    }
  }
  return m;
}

export function qrSvg(text, { scale = 8, margin = 4 } = {}) {
  const matrix = dataMatrix(String(text));
  const modules = SIZE + margin * 2;
  const rects = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (matrix[y][x]) rects.push(`<rect x="${(x + margin) * scale}" y="${(y + margin) * scale}" width="${scale}" height="${scale}"/>`);
  const px = modules * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px} ${px}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects.join('')}</g></svg>`;
}
