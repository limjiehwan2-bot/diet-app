// 사용법: node make-icons.mjs <출력 폴더>
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
if (!out) { console.error("출력 폴더를 인자로 주세요"); process.exit(1); }
mkdirSync(out, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
};
const png = (w, h, rgb) => {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const A = hex("#4C9AFF"), B = hex("#1B5FD6");
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function pixel(u, v) {           // u,v: 0..1 (이미지 좌표)
  let col = mix(A, B, (u + v) / 2);
  const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y);
  const R = 0.30, T = 0.085, FILL = 0.72;
  const ang = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI); // 12시부터 시계방향 0..1
  const inRing = Math.abs(r - R) <= T / 2;
  let a = 0;
  if (inRing) a = ang <= FILL ? 1 : 0.28;
  for (const f of [0, FILL]) {   // 둥근 끝
    const cx = Math.sin(f * 2 * Math.PI) * R, cy = -Math.cos(f * 2 * Math.PI) * R;
    if (Math.hypot(x - cx, y - cy) <= T / 2) a = 1;
  }
  if (r <= 0.095) a = 1;         // 가운데 점
  return mix(col, [255, 255, 255], a);
}

function render(size) {
  const buf = Buffer.alloc(size * size * 3), SS = 3;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let s = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = pixel((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
      s[0] += c[0]; s[1] += c[1]; s[2] += c[2];
    }
    const o = (py * size + px) * 3;
    buf[o] = s[0] / (SS * SS); buf[o + 1] = s[1] / (SS * SS); buf[o + 2] = s[2] / (SS * SS);
  }
  return png(size, size, buf);
}

for (const [name, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]])
  writeFileSync(join(out, name), render(size));
console.log("icons written to", out);
