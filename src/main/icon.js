'use strict';

const zlib = require('zlib');

/**
 * Generates the app/tray icon as a PNG at any size.
 *
 * Drawing it in code keeps the repository free of binary assets and lets the
 * tray icon adapt to the platform (monochrome template image on macOS, full
 * colour elsewhere) without shipping several files.
 */
function drawIcon(size, { monochrome = false } = {}) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  const s = size;
  const radius = s * 0.22;
  const bg = monochrome ? [0, 0, 0] : [37, 99, 235];
  const fg = monochrome ? [0, 0, 0] : [255, 255, 255];

  const boardX0 = s * 0.28;
  const boardX1 = s * 0.72;
  const boardY0 = s * 0.24;
  const boardY1 = s * 0.80;
  const clipX0 = s * 0.40;
  const clipX1 = s * 0.60;
  const clipY0 = s * 0.16;
  const clipY1 = s * 0.30;

  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) {
      const i = (y * s + x) * 4;
      const inCard = insideRoundedRect(x + 0.5, y + 0.5, 0, 0, s, s, radius);
      if (!inCard) continue;

      let colour = monochrome ? null : bg;
      let alpha = monochrome ? 0 : 255;

      const onBoard = insideRoundedRect(x + 0.5, y + 0.5, boardX0, boardY0, boardX1, boardY1, s * 0.07);
      const inBoardHole = insideRoundedRect(x + 0.5, y + 0.5, boardX0 + s * 0.07, boardY0 + s * 0.07, boardX1 - s * 0.07, boardY1 - s * 0.07, s * 0.04);
      const onClip = insideRoundedRect(x + 0.5, y + 0.5, clipX0, clipY0, clipX1, clipY1, s * 0.05);

      if ((onBoard && !inBoardHole) || onClip) {
        colour = fg;
        alpha = 255;
      } else if (inBoardHole) {
        // Two "lines of copied text" inside the board.
        const rel = (y - boardY0) / (boardY1 - boardY0);
        const inLine = (rel > 0.35 && rel < 0.45) || (rel > 0.58 && rel < 0.68);
        const withinWidth = x > boardX0 + s * 0.12 && x < boardX1 - s * 0.12;
        if (inLine && withinWidth) {
          colour = fg;
          alpha = 255;
        }
      }

      if (!colour) continue;
      pixels[i] = colour[0];
      pixels[i + 1] = colour[1];
      pixels[i + 2] = colour[2];
      pixels[i + 3] = alpha;
    }
  }

  return encodePng(pixels, size, size);
}

function insideRoundedRect(px, py, x0, y0, x1, y1, r) {
  if (px < x0 || px > x1 || py < y0 || py > y1) return false;
  const cx = Math.min(Math.max(px, x0 + r), x1 - r);
  const cy = Math.min(Math.max(py, y0 + r), y1 - r);
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

function encodePng(rgba, width, height) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData) >>> 0, 0);
  return Buffer.concat([length, typeAndData, crc]);
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

module.exports = { drawIcon };
