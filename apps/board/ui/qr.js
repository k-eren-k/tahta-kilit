const VERSIONS = [
  { version: 1, dataWords: 19, ecWords: 7, alignment: [] },
  { version: 2, dataWords: 34, ecWords: 10, alignment: [6, 18] },
  { version: 3, dataWords: 55, ecWords: 15, alignment: [6, 22] },
  { version: 4, dataWords: 80, ecWords: 20, alignment: [6, 26] },
];

const FILL_BYTES = [0xec, 0x11];
const FORMAT_LEVEL_L = 1;
const EXP = new Array(512);
const LOG = new Array(256);

let accumulator = 1;
for (let index = 0; index < 255; index += 1) {
  EXP[index] = accumulator;
  LOG[accumulator] = index;
  accumulator <<= 1;
  if (accumulator & 0x100) accumulator ^= 0x11d;
}
for (let index = 255; index < 512; index += 1) EXP[index] = EXP[index - 255];

function multiply(left, right) {
  if (left === 0 || right === 0) return 0;
  return EXP[LOG[left] + LOG[right]];
}

function generatorPolynomial(degree) {
  let result = [1];
  for (let index = 0; index < degree; index += 1) {
    const next = new Array(result.length + 1).fill(0);
    result.forEach((coefficient, position) => {
      next[position] ^= coefficient;
      next[position + 1] ^= multiply(coefficient, EXP[index]);
    });
    result = next;
  }
  return result;
}

function errorCorrection(data, ecWords) {
  const generator = generatorPolynomial(ecWords);
  const remainder = new Array(ecWords).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift();
    remainder.push(0);
    for (let index = 0; index < ecWords; index += 1) remainder[index] ^= multiply(generator[index + 1], factor);
  }
  return remainder;
}

function pickVersion(length) {
  const found = VERSIONS.find((entry) => length + 2 <= entry.dataWords);
  if (!found) throw new Error('QR verisi çok uzun');
  return found;
}

function dataCodewords(bytes, spec) {
  const bits = [];
  const push = (value, count) => {
    for (let shift = count - 1; shift >= 0; shift -= 1) bits.push((value >> shift) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((byte) => push(byte, 8));
  push(0, Math.min(4, spec.dataWords * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const words = [];
  for (let index = 0; index < bits.length; index += 8) words.push(parseInt(bits.slice(index, index + 8).join(''), 2));
  for (let fill = 0; words.length < spec.dataWords; fill += 1) words.push(FILL_BYTES[fill % 2]);
  return words;
}

function createGrid(size) {
  const make = (value) => Array.from({ length: size }, () => new Array(size).fill(value));
  return { size, dark: make(false), reserved: make(false) };
}

function setModule(grid, x, y, dark) {
  grid.dark[y][x] = dark;
  grid.reserved[y][x] = true;
}

function drawFinder(grid, left, top) {
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const x = left + dx;
      const y = top + dy;
      if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) continue;
      const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      setModule(grid, x, y, distance !== 2 && distance !== 4);
    }
  }
}

function drawAlignment(grid, centerX, centerY) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) setModule(grid, centerX + dx, centerY + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
}

function drawAlignments(grid, positions) {
  const last = positions.length - 1;
  positions.forEach((row, rowIndex) => {
    positions.forEach((column, columnIndex) => {
      const onFinder = (rowIndex === 0 && columnIndex === 0) || (rowIndex === 0 && columnIndex === last) || (rowIndex === last && columnIndex === 0);
      if (!onFinder) drawAlignment(grid, column, row);
    });
  });
}

function drawFixedPatterns(grid, spec) {
  drawFinder(grid, 0, 0);
  drawFinder(grid, grid.size - 7, 0);
  drawFinder(grid, 0, grid.size - 7);
  for (let index = 8; index < grid.size - 8; index += 1) {
    setModule(grid, index, 6, index % 2 === 0);
    setModule(grid, 6, index, index % 2 === 0);
  }
  drawAlignments(grid, spec.alignment);
}

function formatBits(mask) {
  const data = (FORMAT_LEVEL_L << 3) | mask;
  let remainder = data;
  for (let index = 0; index < 10; index += 1) remainder = (remainder << 1) ^ ((remainder >> 9) * 0x537);
  return ((data << 10) | remainder) ^ 0x5412;
}

function drawFormat(grid, mask) {
  const bits = formatBits(mask);
  const bit = (index) => ((bits >> index) & 1) === 1;
  const { size } = grid;
  for (let index = 0; index <= 5; index += 1) setModule(grid, 8, index, bit(index));
  setModule(grid, 8, 7, bit(6));
  setModule(grid, 8, 8, bit(7));
  setModule(grid, 7, 8, bit(8));
  for (let index = 9; index < 15; index += 1) setModule(grid, 14 - index, 8, bit(index));
  for (let index = 0; index < 8; index += 1) setModule(grid, size - 1 - index, 8, bit(index));
  for (let index = 8; index < 15; index += 1) setModule(grid, 8, size - 15 + index, bit(index));
  setModule(grid, 8, size - 8, true);
}

function placeCodewords(grid, words) {
  const total = words.length * 8;
  let position = 0;
  for (let right = grid.size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < grid.size; step += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? grid.size - 1 - step : step;
        if (grid.reserved[y][x] || position >= total) continue;
        grid.dark[y][x] = ((words[position >> 3] >> (7 - (position & 7))) & 1) === 1;
        position += 1;
      }
    }
  }
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(grid, mask) {
  for (let y = 0; y < grid.size; y += 1) {
    for (let x = 0; x < grid.size; x += 1) {
      if (!grid.reserved[y][x] && MASKS[mask](x, y)) grid.dark[y][x] = !grid.dark[y][x];
    }
  }
}

function lines(grid) {
  const rows = grid.dark;
  const columns = rows.map((_, x) => rows.map((row) => row[x]));
  return rows.concat(columns);
}

function runPenalty(line) {
  let penalty = 0;
  let run = 1;
  for (let index = 1; index <= line.length; index += 1) {
    if (index < line.length && line[index] === line[index - 1]) {
      run += 1;
      continue;
    }
    if (run >= 5) penalty += 3 + run - 5;
    run = 1;
  }
  return penalty;
}

function patternPenalty(line) {
  const text = line.map((cell) => (cell ? '1' : '0')).join('');
  const matches = (text.match(/(?=(00001011101|10111010000))/g) || []).length;
  return matches * 40;
}

function blockPenalty(grid) {
  let penalty = 0;
  for (let y = 0; y < grid.size - 1; y += 1) {
    for (let x = 0; x < grid.size - 1; x += 1) {
      const value = grid.dark[y][x];
      if (value === grid.dark[y][x + 1] && value === grid.dark[y + 1][x] && value === grid.dark[y + 1][x + 1]) penalty += 3;
    }
  }
  return penalty;
}

function balancePenalty(grid) {
  const total = grid.size * grid.size;
  const dark = grid.dark.flat().filter(Boolean).length;
  return (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
}

function penalty(grid) {
  const all = lines(grid);
  const runs = all.reduce((sum, line) => sum + runPenalty(line), 0);
  const patterns = all.reduce((sum, line) => sum + patternPenalty(line), 0);
  return runs + patterns + blockPenalty(grid) + balancePenalty(grid);
}

function bestMask(grid) {
  let best = { mask: 0, score: Infinity };
  for (let mask = 0; mask < 8; mask += 1) {
    applyMask(grid, mask);
    drawFormat(grid, mask);
    const score = penalty(grid);
    applyMask(grid, mask);
    if (score < best.score) best = { mask, score };
  }
  return best.mask;
}

export function encodeQr(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = pickVersion(bytes.length);
  const data = dataCodewords(bytes, spec);
  const words = data.concat(errorCorrection(data, spec.ecWords));
  const grid = createGrid(17 + spec.version * 4);
  drawFixedPatterns(grid, spec);
  drawFormat(grid, 0);
  placeCodewords(grid, words);
  const mask = bestMask(grid);
  applyMask(grid, mask);
  drawFormat(grid, mask);
  return grid.dark;
}

export function qrToSvg(matrix, quietZone = 4) {
  const size = matrix.length + quietZone * 2;
  const cells = [];
  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) cells.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
    });
  });
  const xmlns = 'http://www.w3.org/2000/svg';
  return `<svg xmlns="${xmlns}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${cells.join('')}" fill="#000"/></svg>`;
}
