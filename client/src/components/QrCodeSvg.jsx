import { useMemo } from 'react';

/**
 * Minimal pure-JS ISO/IEC 18004 QR encoder (Byte mode, ECC Level L, Versions 1–5).
 * Supports URLs up to 106 bytes with zero external npm dependencies.
 */
const VERSIONS_L = [
  { version: 1, size: 21, dataCw: 19, eccCw: 7, align: [] },
  { version: 2, size: 25, dataCw: 34, eccCw: 10, align: [6, 18] },
  { version: 3, size: 29, dataCw: 55, eccCw: 15, align: [6, 22] },
  { version: 4, size: 33, dataCw: 80, eccCw: 20, align: [6, 26] },
  { version: 5, size: 37, dataCw: 108, eccCw: 26, align: [6, 30] },
];

// GF(256) lookup tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(dataBytes, eccLen) {
  const gen = rsGeneratorPoly(eccLen);
  const res = new Uint8Array(dataBytes.length + eccLen);
  res.set(dataBytes);
  for (let i = 0; i < dataBytes.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(dataBytes.length);
}

function computeFormatBits(maskPattern) {
  // ECC Level L = 01 (bits 4..3), Mask = 3 bits
  const data = (0b01 << 3) | maskPattern;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function buildQrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS_L.find((v) => bytes.length + 2 <= v.dataCw);
  if (!spec) return null;

  // 1. Encode Byte-mode bitstream: mode(0100), length(8 bits), data, terminator, pad bytes
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = spec.dataCw * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataBytes = new Uint8Array(spec.dataCw);
  for (let i = 0; i < spec.dataCw; i += 1) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) val = (val << 1) | bits[i * 8 + b];
    dataBytes[i] = val;
  }
  const eccBytes = rsEncode(dataBytes, spec.eccCw);
  const allCodewords = new Uint8Array(dataBytes.length + eccBytes.length);
  allCodewords.set(dataBytes);
  allCodewords.set(eccBytes, dataBytes.length);

  // 2. Build module grid (-1 = unset, 0 = light, 1 = dark)
  const n = spec.size;
  const grid = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  const setModule = (r, c, dark) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = dark ? 1 : 0;
      reserved[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(r0 + r, c0 + c, inside && (border || center));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment pattern for V2–V5 (bottom-right intersection only)
  if (spec.align.length === 2) {
    const pos = spec.align[1];
    for (let r = -2; r <= 2; r += 1) {
      for (let c = -2; c <= 2; c += 1) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setModule(pos + r, pos + c, dark);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i += 1) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module + reserve format info areas
  setModule(4 * spec.version + 9, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = n - 8; i < n; i += 1) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }

  // 3. Place data + ECC bits with mask 0 ((r + c) % 2 === 0)
  const maskPattern = 0;
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;

  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step += 1) {
      const r = upward ? n - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          const byte = allCodewords[bitIdx >> 3];
          bit = (byte >> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        grid[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // 4. Write format info
  const fmt = computeFormatBits(maskPattern);
  for (let i = 0; i < 15; i += 1) {
    const bit = (fmt >> i) & 1;
    if (i < 6) grid[i][8] = bit;
    else if (i < 8) grid[i + 1][8] = bit;
    else grid[n - 15 + i][8] = bit;

    if (i < 8) grid[8][n - 1 - i] = bit;
    else if (i < 9) grid[8][15 - i] = bit;
    else grid[8][14 - i] = bit;
  }

  return grid;
}

/**
 * QrCodeSvg — renders a scannable SVG QR code for inventory verification URLs.
 */
export default function QrCodeSvg({ value, size = 180, className = '' }) {
  const matrix = useMemo(() => buildQrMatrix(String(value || '')), [value]);

  if (!matrix) {
    return (
      <div className="rounded-lg border border-surface-alt bg-bg p-3 text-xs text-body">
        QR URL too long to encode
      </div>
    );
  }

  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={`QR verification code for ${value}`}
      className={`rounded-lg border border-surface-alt bg-white p-1 ${className}`}
    >
      <rect width={total} height={total} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell === 1 ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#073642"
            />
          ) : null
        )
      )}
    </svg>
  );
}
