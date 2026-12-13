import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type 0
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [17, 17, 17, 255]; // #111111
  const cream = [250, 247, 242, 255]; // #FAF7F2
  const orange = [234, 88, 12, 255]; // #EA580C

  const setPixel = (x, y, color) => {
    const idx = (y * size + x) * 4;
    buf[idx] = color[0];
    buf[idx + 1] = color[1];
    buf[idx + 2] = color[2];
    buf[idx + 3] = color[3];
  };

  const pad = maskable ? 0.2 : 0.14;
  const innerMin = Math.round(size * pad);
  const innerMax = Math.round(size * (1 - pad));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = bg;
      if (x >= innerMin && x <= innerMax && y >= innerMin && y <= innerMax) {
        col = cream;
      }

      // Normalized coords inside inner square [0, 1]
      const nx = (x - innerMin) / Math.max(1, innerMax - innerMin);
      const ny = (y - innerMin) / Math.max(1, innerMax - innerMin);

      if (nx >= 0.2 && nx <= 0.72 && ny >= 0.22 && ny <= 0.78) {
        const inLeftBar = nx <= 0.34;
        const inTopBar = ny <= 0.34;
        const inBottomBar = ny >= 0.66;
        if (inLeftBar || inTopBar || inBottomBar) {
          col = bg;
        }
      }

      if (nx >= 0.48 && nx <= 0.84 && ny >= 0.44 && ny <= 0.57) {
        col = orange;
      }

      setPixel(x, y, col);
    }
  }

  return encodePng(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), renderIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180, false));
console.log('Generated ClassFlow PNG icons in public/');
