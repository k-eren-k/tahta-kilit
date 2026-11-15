const VERSIONS = [
  { version: 1, size: 21, dataWords: 19, ecWords: 7, alignment: [] },
  { version: 2, size: 25, dataWords: 34, ecWords: 10, alignment: [6, 18] },
  { version: 3, size: 29, dataWords: 55, ecWords: 15, alignment: [6, 22] },
  { version: 4, size: 33, dataWords: 80, ecWords: 20, alignment: [6, 26] },
];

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

function divide(left, right) {
  if (right === 0) return 0;
  if (left === 0) return 0;
  return EXP[(LOG[left] - LOG[right] + 255) % 255];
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

const impulseCache = new Map();

function getImpulses(spec) {
  let list = impulseCache.get(spec.version);
  if (list) return list;
  list = [];
  for (let index = 0; index < spec.dataWords; index += 1) {
    const unit = new Array(spec.dataWords).fill(0);
    unit[index] = 1;
    list.push(errorCorrection(unit, spec.ecWords));
  }
  impulseCache.set(spec.version, list);
  return list;
}

function verifyAndCorrect(data, ec, spec) {
  const computed = errorCorrection(data, spec.ecWords);
  const diff = new Array(spec.ecWords);
  let nonZero = 0;
  for (let index = 0; index < spec.ecWords; index += 1) {
    diff[index] = computed[index] ^ ec[index];
    if (diff[index] !== 0) nonZero += 1;
  }
  if (nonZero <= 1) return data;
  const impulses = getImpulses(spec);
  for (let wordIndex = 0; wordIndex < spec.dataWords; wordIndex += 1) {
    const impulse = impulses[wordIndex];
    const refIndex = impulse.findIndex((value) => value !== 0);
    if (refIndex === -1) continue;
    const delta = divide(diff[refIndex], impulse[refIndex]);
    if (delta === 0) continue;
    let matches = true;
    for (let j = 0; j < spec.ecWords; j += 1) {
      if (multiply(delta, impulse[j]) !== diff[j]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const fixed = data.slice();
      fixed[wordIndex] ^= delta;
      return fixed;
    }
  }
  return null;
}

function formatBits(mask) {
  const data = (FORMAT_LEVEL_L << 3) | mask;
  let remainder = data;
  for (let index = 0; index < 10; index += 1) remainder = (remainder << 1) ^ ((remainder >> 9) * 0x537);
  return ((data << 10) | remainder) ^ 0x5412;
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

function buildReserved(spec) {
  const { size, alignment } = spec;
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));
  const markFinder = (left, top) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const x = left + dx;
        const y = top + dy;
        if (x >= 0 && y >= 0 && x < size && y < size) reserved[y][x] = true;
      }
    }
  };
  markFinder(0, 0);
  markFinder(size - 7, 0);
  markFinder(0, size - 7);
  for (let index = 8; index < size - 8; index += 1) {
    reserved[6][index] = true;
    reserved[index][6] = true;
  }
  const last = alignment.length - 1;
  alignment.forEach((row, rowIndex) => {
    alignment.forEach((column, columnIndex) => {
      const onFinder = (rowIndex === 0 && columnIndex === 0) || (rowIndex === 0 && columnIndex === last) || (rowIndex === last && columnIndex === 0);
      if (onFinder) return;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) reserved[row + dy][column + dx] = true;
      }
    });
  });
  for (let index = 0; index <= 5; index += 1) reserved[index][8] = true;
  reserved[7][8] = true;
  reserved[8][8] = true;
  reserved[8][7] = true;
  for (let index = 9; index < 15; index += 1) reserved[8][14 - index] = true;
  for (let index = 0; index < 8; index += 1) reserved[8][size - 1 - index] = true;
  for (let index = 8; index < 15; index += 1) reserved[size - 15 + index][8] = true;
  reserved[size - 8][8] = true;
  return reserved;
}

const reservedCache = new Map();

function getReserved(spec) {
  let reserved = reservedCache.get(spec.version);
  if (!reserved) {
    reserved = buildReserved(spec);
    reservedCache.set(spec.version, reserved);
  }
  return reserved;
}

function bitWeight(value) {
  let count = 0;
  let current = value;
  while (current) {
    current &= current - 1;
    count += 1;
  }
  return count;
}

function rankedMasks(matrix, size) {
  const readBit = (x, y) => (matrix[y][x] ? 1 : 0);
  let format1 = 0;
  for (let index = 0; index <= 5; index += 1) format1 |= readBit(8, index) << index;
  format1 |= readBit(8, 7) << 6;
  format1 |= readBit(8, 8) << 7;
  format1 |= readBit(7, 8) << 8;
  for (let index = 9; index < 15; index += 1) format1 |= readBit(14 - index, 8) << index;

  let format2 = 0;
  for (let index = 0; index < 8; index += 1) format2 |= readBit(size - 1 - index, 8) << index;
  for (let index = 8; index < 15; index += 1) format2 |= readBit(8, size - 15 + index) << index;

  return Array.from({ length: 8 }, (_, mask) => {
    const target = formatBits(mask);
    const distance = Math.min(bitWeight(format1 ^ target), bitWeight(format2 ^ target));
    return { mask, distance };
  }).sort((left, right) => left.distance - right.distance).map((entry) => entry.mask);
}

function readCodewords(matrix, reserved, mask, totalWords) {
  const size = matrix.length;
  const words = new Array(totalWords).fill(0);
  const maskFn = MASKS[mask];
  let position = 0;
  const limit = totalWords * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - step : step;
        if (reserved[y][x]) continue;
        let bit = Boolean(matrix[y][x]);
        if (maskFn(x, y)) bit = !bit;
        if (bit) words[position >> 3] |= 1 << (7 - (position & 7));
        position += 1;
        if (position >= limit) return words;
      }
    }
  }
  return words;
}

function decodeBytePayload(data, spec) {
  if ((data[0] >> 4) !== 0b0100) return null;
  const length = ((data[0] & 0x0f) << 4) | (data[1] >> 4);
  if (length < 1 || length > spec.dataWords - 2) return null;
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = ((data[index + 1] & 0x0f) << 4) | (data[index + 2] >> 4);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function rotateMatrix(matrix) {
  const size = matrix.length;
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => Boolean(matrix[size - 1 - x][y])));
}

function hasFinderCenters(matrix, size) {
  return Boolean(matrix[3][3] && matrix[3][size - 4] && matrix[size - 4][3]);
}

function tryDecodeOrientation(matrix, spec) {
  const reserved = getReserved(spec);
  const masks = rankedMasks(matrix, spec.size);
  const totalWords = spec.dataWords + spec.ecWords;
  for (const mask of masks) {
    const words = readCodewords(matrix, reserved, mask, totalWords);
    const data = words.slice(0, spec.dataWords);
    const ec = words.slice(spec.dataWords);
    const corrected = verifyAndCorrect(data, ec, spec);
    if (!corrected) continue;
    const text = decodeBytePayload(corrected, spec);
    if (text !== null) return text;
  }
  return null;
}

export function decodeQrMatrix(matrix) {
  if (!Array.isArray(matrix)) return null;
  const size = matrix.length;
  const spec = VERSIONS.find((entry) => entry.size === size);
  if (!spec || matrix.some((row) => !Array.isArray(row) || row.length !== size)) return null;
  let current = matrix;
  for (let rotation = 0; rotation < 4; rotation += 1) {
    if (hasFinderCenters(current, size)) {
      const text = tryDecodeOrientation(current, spec);
      if (text !== null) return text;
    }
    current = rotateMatrix(current);
  }
  return null;
}

function buildDarkMap(data, width, height, adaptive) {
  const total = width * height;
  const lum = new Uint8Array(total);
  let minLum = 255;
  let maxLum = 0;
  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const value = (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8;
    lum[index] = value;
    if (value < minLum) minLum = value;
    if (value > maxLum) maxLum = value;
  }
  const range = maxLum - minLum;
  if (range < 16) return null;
  const dark = new Uint8Array(total);
  if (!adaptive) {
    const threshold = minLum + range * 0.5;
    for (let index = 0; index < total; index += 1) {
      if (lum[index] < threshold) dark[index] = 1;
    }
    return dark;
  }
  const stride = width + 1;
  const integral = new Int32Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    const rowOffset = y * width;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < width; x += 1) {
      rowSum += lum[rowOffset + x];
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }
  const radius = Math.max(6, Math.round(Math.min(width, height) / 8));
  const darkFloor = minLum + range * 0.25;
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const dy = y1 - y0 + 1;
    const intTop = y0 * stride;
    const intBot = (y1 + 1) * stride;
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = dy * (x1 - x0 + 1);
      const sum = integral[intBot + x1 + 1] - integral[intTop + x1 + 1] - integral[intBot + x0] + integral[intTop + x0];
      const value = lum[rowOffset + x];
      if (value * area < sum * 0.92 || (sum < darkFloor * area && value * area <= sum * 1.06 + 6 * area)) {
        dark[rowOffset + x] = 1;
      }
    }
  }
  return dark;
}

function validRatio(counts) {
  const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
  if (total < 7) return 0;
  const unit = total / 7;
  const variance = unit * 0.6;
  if (
    Math.abs(counts[0] - unit) > variance ||
    Math.abs(counts[1] - unit) > variance ||
    Math.abs(counts[2] - 3 * unit) > 3 * variance ||
    Math.abs(counts[3] - unit) > variance ||
    Math.abs(counts[4] - unit) > variance
  ) {
    return 0;
  }
  return unit;
}

function checkVerticalFinder(dark, width, height, cx, startY, unit) {
  const maxSpan = Math.round(unit * 2.5);
  let y = startY;
  while (y >= 0 && dark[y * width + cx]) y -= 1;
  if (y < 0 || startY - y > maxSpan) return null;
  let up = 0;
  let up1 = 0;
  let down = 0;
  let down1 = 0;
  let center = 0;
  let scan = startY;
  while (scan >= 0 && dark[scan * width + cx]) {
    center += 1;
    scan -= 1;
  }
  if (scan < 0) return null;
  while (scan >= 0 && !dark[scan * width + cx] && up1 <= maxSpan) {
    up1 += 1;
    scan -= 1;
  }
  if (scan < 0 || up1 === 0) return null;
  while (scan >= 0 && dark[scan * width + cx] && up <= maxSpan) {
    up += 1;
    scan -= 1;
  }
  scan = startY + 1;
  while (scan < height && dark[scan * width + cx]) {
    center += 1;
    scan += 1;
  }
  if (scan >= height) return null;
  const centerEnd = scan;
  while (scan < height && !dark[scan * width + cx] && down1 <= maxSpan) {
    down1 += 1;
    scan += 1;
  }
  if (scan >= height || down1 === 0) return null;
  while (scan < height && dark[scan * width + cx] && down <= maxSpan) {
    down += 1;
    scan += 1;
  }
  const counts = [up, up1, center, down1, down];
  const vUnit = validRatio(counts);
  if (!vUnit) return null;
  if (Math.max(unit, vUnit) > Math.min(unit, vUnit) * 1.6) return null;
  return { cy: centerEnd - center / 2, unit: (unit + vUnit) / 2 };
}

function findFinderClusters(dark, width, height) {
  const clusters = [];
  const stepY = height > 240 ? 2 : 1;
  for (let y = 0; y < height; y += stepY) {
    const row = y * width;
    const counts = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x <= width; x += 1) {
      const isDark = x < width && dark[row + x] === 1;
      if (isDark) {
        if (state === 1 || state === 3) state += 1;
        counts[state] += 1;
      } else if (x === width || state === 4) {
        if (state === 4) {
          const unit = validRatio(counts);
          if (unit) {
            const cx = x - counts[4] - counts[3] - counts[2] / 2;
            const vertical = checkVerticalFinder(dark, width, height, Math.round(cx), y, unit);
            if (vertical) {
              let merged = false;
              for (const cluster of clusters) {
                const limit = Math.max(cluster.unit, vertical.unit) * 2.5;
                if (
                  Math.hypot(cx - cluster.x, vertical.cy - cluster.y) < limit &&
                  Math.max(cluster.unit, vertical.unit) <= Math.min(cluster.unit, vertical.unit) * 1.6
                ) {
                  const totalCount = cluster.count + 1;
                  cluster.x = (cluster.x * cluster.count + cx) / totalCount;
                  cluster.y = (cluster.y * cluster.count + vertical.cy) / totalCount;
                  cluster.unit = (cluster.unit * cluster.count + vertical.unit) / totalCount;
                  cluster.count = totalCount;
                  merged = true;
                  break;
                }
              }
              if (!merged) clusters.push({ x: cx, y: vertical.cy, unit: vertical.unit, count: 1 });
            }
          }
          counts[0] = counts[2];
          counts[1] = counts[3];
          counts[2] = counts[4];
          counts[3] = 1;
          counts[4] = 0;
          state = 3;
        } else {
          if (state === 0 || state === 2) state += 1;
          counts[state] += 1;
        }
      } else {
        if (state === 0 || state === 2) state += 1;
        counts[state] += 1;
      }
    }
  }
  clusters.sort((left, right) => right.count - left.count);
  return clusters.slice(0, 12);
}

function sampleBit(dark, width, height, px, py, step) {
  const rx = Math.round(px);
  const ry = Math.round(py);
  if (rx < 0 || ry < 0 || rx >= width || ry >= height) return false;
  if (step < 4) return dark[ry * width + rx] === 1;
  let hits = 0;
  let total = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const sx = rx + dx;
      const sy = ry + dy;
      if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
        total += 1;
        hits += dark[sy * width + sx];
      }
    }
  }
  return hits * 2 >= total;
}

function decodeByTriads(dark, width, height) {
  const clusters = findFinderClusters(dark, width, height);
  if (clusters.length < 3) return null;
  for (let i = 0; i < clusters.length - 2; i += 1) {
    for (let j = i + 1; j < clusters.length - 1; j += 1) {
      for (let k = j + 1; k < clusters.length; k += 1) {
        const a = clusters[i];
        const b = clusters[j];
        const c = clusters[k];
        const minUnit = Math.min(a.unit, b.unit, c.unit);
        const maxUnit = Math.max(a.unit, b.unit, c.unit);
        if (maxUnit > minUnit * 1.8) continue;
        const dab = Math.hypot(a.x - b.x, a.y - b.y);
        const dbc = Math.hypot(b.x - c.x, b.y - c.y);
        const dac = Math.hypot(a.x - c.x, a.y - c.y);
        let tl;
        let p1;
        let p2;
        if (dbc >= dab && dbc >= dac) {
          tl = a;
          p1 = b;
          p2 = c;
        } else if (dac >= dab && dac >= dbc) {
          tl = b;
          p1 = a;
          p2 = c;
        } else {
          tl = c;
          p1 = a;
          p2 = b;
        }
        const leg1 = Math.hypot(p1.x - tl.x, p1.y - tl.y);
        const leg2 = Math.hypot(p2.x - tl.x, p2.y - tl.y);
        if (leg1 < 7 * minUnit || leg2 < 7 * minUnit) continue;
        if (Math.max(leg1, leg2) > Math.min(leg1, leg2) * 1.65) continue;
        const dot = (p1.x - tl.x) * (p2.x - tl.x) + (p1.y - tl.y) * (p2.y - tl.y);
        if (Math.abs(dot / (leg1 * leg2)) > 0.45) continue;
        const cross = (p1.x - tl.x) * (p2.y - tl.y) - (p1.y - tl.y) * (p2.x - tl.x);
        const tr = cross > 0 ? p1 : p2;
        const bl = cross > 0 ? p2 : p1;
        const avgUnit = (tl.unit + tr.unit + bl.unit) / 3;
        const estSize = Math.round((leg1 + leg2) / (2 * avgUnit) + 7);
        const sizes = VERSIONS.map((entry) => entry.size).sort((s1, s2) => Math.abs(s1 - estSize) - Math.abs(s2 - estSize));
        const candidates = sizes.slice(0, 2);
        if (!candidates.includes(21)) candidates.push(21);
        for (const size of candidates) {
          const span = size - 7;
          const step = (leg1 + leg2) / (2 * span);
          const matrix = Array.from({ length: size }, (_, my) =>
            Array.from({ length: size }, (_, mx) => {
              const fx = (mx - 3) / span;
              const fy = (my - 3) / span;
              const px = tl.x + fx * (tr.x - tl.x) + fy * (bl.x - tl.x);
              const py = tl.y + fx * (tr.y - tl.y) + fy * (bl.y - tl.y);
              return sampleBit(dark, width, height, px, py, step);
            }),
          );
          const text = decodeQrMatrix(matrix);
          if (text !== null) return text;
        }
      }
    }
  }
  return null;
}

function decodeByBounds(dark, width, height) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (!dark[row + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const boxWidth = maxX - minX + 1;
  const boxHeight = maxY - minY + 1;
  if (boxWidth < 21 || boxHeight < 21 || Math.max(boxWidth, boxHeight) > Math.min(boxWidth, boxHeight) * 1.45) return null;
  for (const spec of VERSIONS) {
    const { size } = spec;
    const step = (boxWidth + boxHeight) / (2 * size);
    const matrix = Array.from({ length: size }, (_, my) =>
      Array.from({ length: size }, (_, mx) => {
        const px = minX + ((mx + 0.5) / size) * boxWidth;
        const py = minY + ((my + 0.5) / size) * boxHeight;
        return sampleBit(dark, width, height, px, py, step);
      }),
    );
    const text = decodeQrMatrix(matrix);
    if (text !== null) return text;
  }
  return null;
}

export function decodeQrImage(imageData) {
  if (!imageData || !imageData.data || !imageData.width || !imageData.height) return null;
  const { data, width, height } = imageData;
  for (const adaptive of [true, false]) {
    const dark = buildDarkMap(data, width, height, adaptive);
    if (!dark) continue;
    const fromTriads = decodeByTriads(dark, width, height);
    if (fromTriads !== null) return fromTriads;
    const fromBounds = decodeByBounds(dark, width, height);
    if (fromBounds !== null) return fromBounds;
  }
  return null;
}
