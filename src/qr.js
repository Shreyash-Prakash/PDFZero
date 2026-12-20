const capacities = [0, 19, 34, 55];
const eccLength = [0, 7, 10, 15];
function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
function generator(degree) {
  let result = [1], root = 1;
  for (let i = 0; i < degree; i++) {
    const next = new Array(result.length + 1).fill(0);
    for (let j = 0; j < result.length; j++) {
      next[j] ^= result[j];
      next[j + 1] ^= gfMultiply(result[j], root);
    }
    result = next;
    root = gfMultiply(root, 2);
  }
  return result;
}
function ecc(data, length) {
  const poly = generator(length), result = new Array(length).fill(0);
  for (const value of data) {
    const factor = value ^ result.shift();
    result.push(0);
    for (let i = 0; i < length; i++) result[i] ^= gfMultiply(poly[i + 1], factor);
  }
  return result;
}
function appendBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
}
function formatBits(matrix, mask) {
  const size = matrix.length, value = (1 << 3) | mask;
  let remainder = value << 10;
  for (let i = 14; i >= 10; i--) if ((remainder >>> i) & 1) remainder ^= 0x537 << (i - 10);
  const bits = ((value << 10) | remainder) ^ 0x5412;
  const set = (r, c, i) => matrix[r][c] = ((bits >>> i) & 1) !== 0;
  for (let i = 0; i <= 5; i++) set(i, 8, i);
  set(7, 8, 6); set(8, 8, 7); set(8, 7, 8);
  for (let i = 9; i < 15; i++) set(8, 14 - i, i);
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, i);
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, i);
  matrix[size - 8][8] = true;
}
function makeMatrix(data, version) {
  const size = 17 + version * 4, matrix = Array.from({ length: size }, () => new Array(size).fill(null));
  const finder = (top, left) => {
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const r = top + dy, c = left + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      matrix[r][c] = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6 && (dy === 0 || dy === 6 || dx === 0 || dx === 6 || (dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4));
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }
  if (version > 1) {
    const center = 4 * version + 10;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) matrix[center + dy][center + dx] = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
  }
  formatBits(matrix, 0);
  const stream = data.flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >>> (7 - i)) & 1));
  let bit = 0, upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const col = right - offset;
        if (matrix[row][col] !== null) continue;
        const value = stream[bit++] || 0;
        matrix[row][col] = ((row + col) % 2 === 0) ? !value : !!value;
      }
    }
    upward = !upward;
  }
  formatBits(matrix, 0);
  return matrix;
}
export function qrSvg(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (!bytes.length) throw Error("Enter text or a URL for the QR code.");
  if (bytes.length > 53) throw Error("This local QR generator supports up to 53 UTF-8 bytes per code.");
  const version = bytes.length <= 17 ? 1 : bytes.length <= 32 ? 2 : 3;
  const bits = [];
  appendBits(bits, 4, 4); // Byte mode
  appendBits(bits, bytes.length, 8);
  for (const byte of bytes) appendBits(bits, byte, 8);
  const bitCapacity = capacities[version] * 8;
  appendBits(bits, 0, Math.min(4, bitCapacity - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((n, bit) => (n << 1) | bit, 0));
  for (let pad = 0; data.length < capacities[version]; pad++) data.push(pad % 2 ? 0x11 : 0xec);
  const matrix = makeMatrix([...data, ...ecc(data, eccLength[version])], version), size = matrix.length;
  const path = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (matrix[r][c]) path.push(`M${c+4} ${r+4}h1v1h-1z`);
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/[\u0000-\u001f]/g, " ").slice(0, 100);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size+8} ${size+8}" role="img" aria-label="QR code for ${escaped}"><rect width="100%" height="100%" fill="#fff"/><path d="${path.join("")}" fill="#000"/></svg>`;
}
