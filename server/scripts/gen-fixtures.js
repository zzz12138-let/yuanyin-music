/**
 * 生成测试环境所需的音频与图片占位文件（纯 Node 实现，无第三方依赖）。
 * 用法：node scripts/gen-fixtures.js
 * 产物：uploads/audio/demo-*.wav、uploads/cover/*.png、uploads/avatar/default.png
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'uploads', 'audio');
const COVER_DIR = path.join(ROOT, 'uploads', 'cover');
const AVATAR_DIR = path.join(ROOT, 'uploads', 'avatar');
[AUDIO_DIR, COVER_DIR, AVATAR_DIR].forEach((d) => fs.mkdirSync(d, { recursive: true }));

/* ------------------------------ WAV ------------------------------ */
const SAMPLE_RATE = 16000;

function writeWav(filePath, seconds, rootMidi) {
  const total = SAMPLE_RATE * seconds;
  const data = Buffer.alloc(total * 2);
  const chord = [0, 4, 7, 11];
  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0;
    chord.forEach((semi, idx) => {
      const freq = 440 * Math.pow(2, (rootMidi + semi - 69) / 12);
      // 每个音符依次进入，形成简单的琶音层次
      const enter = idx * 0.35;
      const env = t < enter ? 0 : Math.min(1, (t - enter) / 0.4);
      sample += Math.sin(2 * Math.PI * freq * t) * env * 0.22;
    });
    // 整体淡入淡出，避免爆音
    const fade = Math.min(1, t / 0.8, (seconds - t) / 1.2);
    sample *= Math.max(0, fade) * 0.8;
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(filePath, Buffer.concat([header, data]));
}

/* ------------------------------ PNG ------------------------------ */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function writePng(filePath, size, painter) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b] = painter(x, y, size);
      const offset = y * (size * 3 + 1) + 1 + x * 3;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

function coverPainter(from, to, seed) {
  return (x, y, size) => {
    const t = (x + y) / (2 * size);
    let r = Math.round(from[0] + (to[0] - from[0]) * t);
    let g = Math.round(from[1] + (to[1] - from[1]) * t);
    let b = Math.round(from[2] + (to[2] - from[2]) * t);
    const cx = size / 2 + Math.cos(seed) * size * 0.12;
    const cy = size / 2 + Math.sin(seed) * size * 0.12;
    const d = Math.hypot(x - cx, y - cy);
    // 同心圆环，作为唱片意象
    const ring = Math.sin(d / (size / 26) + seed) * 0.5 + 0.5;
    const factor = 0.88 + ring * 0.18;
    // 暗角
    const vignette = 1 - Math.min(0.35, Math.hypot(x - size / 2, y - size / 2) / size);
    r = Math.min(255, r * factor * vignette + 8);
    g = Math.min(255, g * factor * vignette + 6);
    b = Math.min(255, b * factor * vignette + 10);
    return [r, g, b];
  };
}

/* ------------------------------ 执行 ------------------------------ */
const PALETTE = [
  [[244, 162, 97], [90, 49, 92]],
  [[99, 179, 168], [24, 44, 74]],
  [[238, 150, 75], [61, 39, 64]],
  [[142, 202, 230], [30, 47, 87]],
  [[168, 181, 193], [43, 47, 66]],
  [[120, 160, 187], [18, 30, 49]],
  [[214, 182, 148], [74, 48, 40]],
  [[160, 140, 200], [34, 28, 60]],
  [[190, 200, 160], [40, 55, 44]],
  [[236, 128, 128], [60, 30, 60]],
  [[150, 150, 165], [28, 28, 38]],
];

const DURATIONS = [18, 16, 14, 12, 15, 17, 19, 13, 11, 20, 12];
const ROOTS = [57, 52, 60, 55, 62, 45, 50, 64, 59, 53, 48];

DURATIONS.forEach((duration, i) => {
  const n = i + 1;
  writeWav(path.join(AUDIO_DIR, `demo-${n}.wav`), duration, ROOTS[i]);
  const [from, to] = PALETTE[i];
  writePng(path.join(COVER_DIR, `demo-${n}.png`), 600, coverPainter(from, to, i * 1.7));
});

// 歌单封面
[1, 2, 3].forEach((n) => {
  writePng(path.join(COVER_DIR, `playlist-${n}.png`), 600, coverPainter([80, 120, 160], [22, 26, 44], n * 2.1));
});
writePng(path.join(COVER_DIR, 'playlist-default.png'), 600, coverPainter([110, 110, 130], [30, 30, 44], 0.6));

// 默认头像（圆形渐变在 CSS 中再裁切）
writePng(path.join(AVATAR_DIR, 'default.png'), 256, (x, y, size) => {
  const t = (x + y) / (2 * size);
  const r = Math.round(120 + 60 * t);
  const g = Math.round(130 + 50 * t);
  const b = Math.round(160 + 40 * t);
  const d = Math.hypot(x - size / 2, y - size / 2);
  if (d > size * 0.46) return [245, 243, 238];
  return [r, g, b];
});

console.log('测试资产生成完成：');
console.log(' - 音频', DURATIONS.length, '个（16000Hz WAV，时长与 init.sql 的 duration 一致）');
console.log(' - 封面/头像已写入 uploads/cover 与 uploads/avatar');
