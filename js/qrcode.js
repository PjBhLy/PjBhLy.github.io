/**
 * Compact ISO/IEC 18004 QR Code SVG Generator (Versions 1-5, ECC Level L, Byte Mode)
 * Zero external dependencies — generates scannable QR codes offline for WeChat sharing.
 */
(function (global) {
  'use strict';

  const VERSIONS = [
    { ver: 1, size: 21, dataCw: 19, ecCw: 7, maxBytes: 17, align: [] },
    { ver: 2, size: 25, dataCw: 34, ecCw: 10, maxBytes: 32, align: [6, 18] },
    { ver: 3, size: 29, dataCw: 55, ecCw: 15, maxBytes: 53, align: [6, 22] },
    { ver: 4, size: 33, dataCw: 80, ecCw: 20, maxBytes: 78, align: [6, 26] },
    { ver: 5, size: 37, dataCw: 108, ecCw: 26, maxBytes: 106, align: [6, 30] }
  ];

  // GF(256) with primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return Array.from(res.slice(data.length));
  }

  function computeFormatBits(ecBits, maskPattern) {
    const data = (ecBits << 3) | maskPattern;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function encodeQr(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text)));
    const spec = VERSIONS.find((v) => bytes.length <= v.maxBytes) || VERSIONS[VERSIONS.length - 1];
    const payload = bytes.slice(0, spec.maxBytes);

    // Bit stream: Byte mode (0100) + 8-bit length + payload + terminator + padding
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    payload.forEach((b) => pushBits(b, 8));

    const maxBits = spec.dataCw * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      dataCw.push(val);
    }
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (dataCw.length < spec.dataCw) {
      dataCw.push(padBytes[p % 2]);
      p++;
    }

    const ecCw = rsEncode(dataCw, spec.ecCw);
    const allCw = dataCw.concat(ecCw);
    const size = spec.size;

    const matrix = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        matrix[r][c] = dark ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };

    // Finder patterns + separators
    const drawFinder = (tr, tc) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = tr + dr;
          const c = tc + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          const dark = dist !== 2 && dist !== 4;
          setFunc(r, c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    if (spec.align.length) {
      const coords = spec.align;
      for (const ar of coords) {
        for (const ac of coords) {
          if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              setFunc(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
            }
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Reserve format info + dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      setFunc(size - 1 - i, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Data placement (zigzag)
    const stream = [];
    allCw.forEach((b) => {
      for (let i = 7; i >= 0; i--) stream.push((b >>> i) & 1);
    });

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!isFunc[r][c]) {
            const rawBit = bitIdx < stream.length ? stream[bitIdx++] : 0;
            // Apply mask 0: (r + c) % 2 === 0
            const masked = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
            matrix[r][c] = masked;
          }
        }
      }
      upward = !upward;
    }

    // Write format info (EC Level L = 0b01, Mask = 0b000)
    const fmt = computeFormatBits(0b01, 0);
    for (let i = 0; i <= 5; i++) matrix[8][i] = (fmt >>> (14 - i)) & 1;
    matrix[8][7] = (fmt >>> 8) & 1;
    matrix[8][8] = (fmt >>> 7) & 1;
    matrix[7][8] = (fmt >>> 6) & 1;
    for (let i = 9; i < 15; i++) matrix[14 - i][8] = (fmt >>> (14 - i)) & 1;

    for (let i = 0; i < 8; i++) matrix[8][size - 1 - i] = (fmt >>> i) & 1;
    for (let i = 0; i < 7; i++) matrix[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;

    return { size, matrix };
  }

  function renderSvg(text, px = 200) {
    const { size, matrix } = encodeQr(text);
    const quiet = 3;
    const total = size + quiet * 2;
    let paths = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c]) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths}" fill="#14161f"/></svg>`;
  }

  global.AtelierQR = { encodeQr, renderSvg };
})(window);
