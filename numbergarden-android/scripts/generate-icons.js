#!/usr/bin/env node
/**
 * Rasterize Number Garden launcher icons from site/numbergarden/icons/icon-1024.png
 * into Android mipmap densities + adaptive foreground.
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '../site/numbergarden/icons/icon-1024.png');
const RES = path.resolve(ROOT, 'android/app/src/main/res');
const BG = { r: 0xdc, g: 0xef, b: 0xfc, a: 255 }; // #DCEFFC

const DENSITIES = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
};

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function writePng(file, png) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
}

function resizeNearest(src, size) {
  const out = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x / size) * src.width));
      const sy = Math.min(src.height - 1, Math.floor((y / size) * src.height));
      const si = (src.width * sy + sx) << 2;
      const di = (size * y + x) << 2;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = src.data[si + 3];
    }
  }
  return out;
}

/** Adaptive foreground: source centered in a larger canvas with transparent padding (safe zone). */
function adaptiveForeground(src, size) {
  const out = new PNG({ width: size, height: size, fill: true });
  out.data.fill(0);
  const inset = Math.round(size * 0.18);
  const inner = size - inset * 2;
  const scaled = resizeNearest(src, inner);
  for (let y = 0; y < inner; y++) {
    for (let x = 0; x < inner; x++) {
      const si = (inner * y + x) << 2;
      const di = (size * (y + inset) + (x + inset)) << 2;
      out.data[di] = scaled.data[si];
      out.data[di + 1] = scaled.data[si + 1];
      out.data[di + 2] = scaled.data[si + 2];
      out.data[di + 3] = scaled.data[si + 3];
    }
  }
  return out;
}

function solid(size, color) {
  const out = new PNG({ width: size, height: size });
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = color.r;
    out.data[i + 1] = color.g;
    out.data[i + 2] = color.b;
    out.data[i + 3] = color.a;
  }
  return out;
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.error('Missing source icon:', SRC);
    process.exit(1);
  }
  const src = readPng(SRC);

  for (const [folder, size] of Object.entries(DENSITIES)) {
    const dir = path.join(RES, folder);
    writePng(path.join(dir, 'ic_launcher.png'), resizeNearest(src, size));
    writePng(path.join(dir, 'ic_launcher_round.png'), resizeNearest(src, size));
    writePng(path.join(dir, 'ic_launcher_foreground.png'), adaptiveForeground(src, size * 2));
  }

  // Keep adaptive XML backgrounds on brand sky color.
  const bgXml = path.join(RES, 'values', 'ic_launcher_background.xml');
  fs.writeFileSync(
    bgXml,
    `<?xml version="1.0" encoding="utf-8"?>\n` +
      `<resources>\n    <color name="ic_launcher_background">#DCEFFC</color>\n</resources>\n`
  );

  // Replace vector drawables that Capacitor ships by default with solid sky (unused if mipmaps win).
  writePng(path.join(RES, 'drawable', 'ic_launcher_background.png'), solid(108, BG));

  const anydpi = path.join(RES, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpi, { recursive: true });
  const adaptive =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n` +
    `    <background android:drawable="@color/ic_launcher_background"/>\n` +
    `    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n` +
    `</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anydpi, 'ic_launcher.xml'), adaptive);
  fs.writeFileSync(path.join(anydpi, 'ic_launcher_round.xml'), adaptive);

  console.log('Wrote Number Garden launcher icons under android/app/src/main/res/mipmap-*');
}

main();
