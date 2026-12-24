import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIcon(size: number, maskable: boolean): Buffer {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? size * 0.22 : size * 0.14;
  const rInner = size / 2 - pad;

  const bg: [number, number, number] = [0x0f, 0x11, 0x15];
  const surface: [number, number, number] = [0x18, 0x1b, 0x22];
  const coral: [number, number, number] = [0xff, 0x6b, 0x6b];
  const menta: [number, number, number] = [0x2e, 0xd3, 0xa0];
  const gold: [number, number, number] = [0xff, 0xd1, 0x66];

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      let rgb = bg;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Subtle inner circular card for contrast
      if (!maskable && dist <= size * 0.44) {
        rgb = surface;
      }

      // Intertwined couple ring: left half coral, right half menta
      const ringDist = Math.abs(dist - rInner * 0.88);
      if (ringDist <= rInner * 0.14) {
        const t = Math.min(1, Math.max(0, (dx / (rInner * 0.88) + 1) / 2));
        rgb = [
          Math.round(coral[0] * (1 - t) + menta[0] * t),
          Math.round(coral[1] * (1 - t) + menta[1] * t),
          Math.round(coral[2] * (1 - t) + menta[2] * t),
        ];
      }

      // Dumbbell glyph in center
      const nx = dx / rInner;
      const ny = dy / rInner;
      const onBar = Math.abs(ny) <= 0.10 && Math.abs(nx) <= 0.56;
      const onLeftPlate = Math.abs(ny) <= 0.34 && nx >= -0.58 && nx <= -0.36;
      const onRightPlate = Math.abs(ny) <= 0.34 && nx >= 0.36 && nx <= 0.58;
      const onLeftCap = Math.abs(ny) <= 0.24 && nx >= -0.70 && nx < -0.58;
      const onRightCap = Math.abs(ny) <= 0.24 && nx > 0.58 && nx <= 0.70;

      if (onLeftPlate || onLeftCap) {
        rgb = coral;
      } else if (onRightPlate || onRightCap) {
        rgb = menta;
      } else if (onBar) {
        rgb = [0xf3, 0xf4, 0xf6];
      }

      // Small gold spark above the dumbbell
      const sparkDist = Math.hypot(nx, ny + 0.42);
      if (sparkDist <= 0.10) {
        rgb = gold;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = rgb[0];
      raw[px + 1] = rgb[1];
      raw[px + 2] = rgb[2];
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function buildMinimalMp3(): Buffer {
  // Single valid MPEG-1 Layer III 128kbps 44.1kHz stereo frame (417 bytes) repeated 4 times.
  const frame = Buffer.alloc(417, 0);
  frame[0] = 0xff;
  frame[1] = 0xfb;
  frame[2] = 0x90;
  frame[3] = 0x64;
  return Buffer.concat([frame, frame, frame, frame]);
}

function encodePng(width: number, height: number, raw: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function renderSplash(width: number, height: number): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  const cx = width / 2;
  const cy = height / 2;
  const iconSize = Math.round(Math.min(width, height) * 0.34);
  const rInner = iconSize / 2;
  const glowRadius = iconSize * 0.95;

  const bgR = 0x0f;
  const bgG = 0x11;
  const bgB = 0x15;
  const coral: [number, number, number] = [0xff, 0x6b, 0x6b];
  const menta: [number, number, number] = [0x2e, 0xd3, 0xa0];
  const gold: [number, number, number] = [0xff, 0xd1, 0x66];
  const barColor: [number, number, number] = [0xf3, 0xf4, 0xf6];

  const yMin = Math.max(0, Math.floor(cy - glowRadius));
  const yMax = Math.min(height - 1, Math.ceil(cy + glowRadius));
  const xMin = Math.max(0, Math.floor(cx - glowRadius));
  const xMax = Math.min(width - 1, Math.ceil(cx + glowRadius));

  // Fill entire background once with solid #0F1115 (alpha 255).
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = bgR;
      raw[px + 1] = bgG;
      raw[px + 2] = bgB;
      raw[px + 3] = 255;
    }
  }

  // Draw subtle radial glow + centered FitApp Dúo emblem.
  for (let y = yMin; y <= yMax; y++) {
    const rowStart = y * stride;
    const dy = y - cy;
    const ny = dy / rInner;
    for (let x = xMin; x <= xMax; x++) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > glowRadius) continue;

      let r = bgR;
      let g = bgG;
      let b = bgB;

      // Soft coral/menta ambient glow behind emblem
      const glow = Math.pow(1 - dist / glowRadius, 2.2) * 0.22;
      const t = Math.min(1, Math.max(0, (dx / glowRadius + 1) / 2));
      r = Math.round(bgR + (coral[0] * (1 - t) + menta[0] * t - bgR) * glow);
      g = Math.round(bgG + (coral[1] * (1 - t) + menta[1] * t - bgG) * glow);
      b = Math.round(bgB + (coral[2] * (1 - t) + menta[2] * t - bgB) * glow);

      // Subtle inner circular card
      if (dist <= rInner * 1.12) {
        r = 0x18;
        g = 0x1b;
        b = 0x22;
      }

      // Couple gradient ring
      const ringDist = Math.abs(dist - rInner * 0.88);
      if (ringDist <= rInner * 0.13) {
        const rt = Math.min(1, Math.max(0, (dx / (rInner * 0.88) + 1) / 2));
        r = Math.round(coral[0] * (1 - rt) + menta[0] * rt);
        g = Math.round(coral[1] * (1 - rt) + menta[1] * rt);
        b = Math.round(coral[2] * (1 - rt) + menta[2] * rt);
      }

      // Centered dumbbell
      const nx = dx / rInner;
      const onBar = Math.abs(ny) <= 0.095 && Math.abs(nx) <= 0.56;
      const onLeftPlate = Math.abs(ny) <= 0.34 && nx >= -0.58 && nx <= -0.36;
      const onRightPlate = Math.abs(ny) <= 0.34 && nx >= 0.36 && nx <= 0.58;
      const onLeftCap = Math.abs(ny) <= 0.24 && nx >= -0.70 && nx < -0.58;
      const onRightCap = Math.abs(ny) <= 0.24 && nx > 0.58 && nx <= 0.70;

      if (onLeftPlate || onLeftCap) {
        [r, g, b] = coral;
      } else if (onRightPlate || onRightCap) {
        [r, g, b] = menta;
      } else if (onBar) {
        [r, g, b] = barColor;
      }

      // Gold spark above dumbbell
      if (Math.hypot(nx, ny + 0.42) <= 0.095) {
        [r, g, b] = gold;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  return encodePng(width, height, raw);
}

const SPLASH_SPECS: readonly [number, number][] = [
  [1320, 2868], // iPhone 16/17 Pro Max
  [1206, 2622], // iPhone 16/17 Pro
  [1290, 2796], // iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus
  [1179, 2556], // iPhone 14 Pro / 15 / 15 Pro / 16
  [1284, 2778], // iPhone 12/13 Pro Max / 14 Plus
  [1170, 2532], // iPhone 12/13/14
  [1125, 2436], // iPhone X/XS/11 Pro/12-13 mini
  [1242, 2688], // iPhone XS Max/11 Pro Max
  [828, 1792],  // iPhone XR/11
  [750, 1334],  // iPhone SE/8
];

const root = process.cwd();
const iconsDir = path.join(root, 'public', 'icons');
const soundsDir = path.join(root, 'public', 'sounds');
const splashDir = path.join(root, 'public', 'splash');
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(soundsDir, { recursive: true });
fs.mkdirSync(splashDir, { recursive: true });

fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(iconsDir, 'maskable-512.png'), renderIcon(512, true));
fs.writeFileSync(path.join(iconsDir, 'apple-touch-icon.png'), renderIcon(180, false));
fs.writeFileSync(path.join(soundsDir, 'rest-done.mp3'), buildMinimalMp3());

for (const [w, h] of SPLASH_SPECS) {
  fs.writeFileSync(path.join(splashDir, `splash-${w}x${h}.png`), renderSplash(w, h));
}

console.log(`Generated PWA icons, ${SPLASH_SPECS.length} iOS splash screens & rest chime in public/.`);
