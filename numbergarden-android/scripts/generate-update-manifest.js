#!/usr/bin/env node
/**
 * Generate site/numbergarden/update.json for the Android overnight updater.
 * Version comes from the CACHE constant in sw.js (e.g. number-garden-v5).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '../../site/numbergarden');
const OUT = path.join(ROOT, 'update.json');
const BASE_URL = 'https://www.stoopidtv.com/numbergarden/';

function walk(dir, base = '') {
  const entries = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (name === 'update.json') continue;
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const st = fs.statSync(full);
    if (st.isDirectory()) entries.push(...walk(full, rel));
    else if (st.isFile()) entries.push(rel.replace(/\\/g, '/'));
  }
  return entries;
}

function sha256File(file) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(file));
  return hash.digest('hex');
}

function readCacheVersion() {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const m = sw.match(/const\s+CACHE\s*=\s*['"]([^'"]+)['"]/);
  if (!m) throw new Error('Could not find CACHE version in sw.js');
  return m[1];
}

function main() {
  const version = readCacheVersion();
  const files = walk(ROOT).map((rel) => {
    const full = path.join(ROOT, rel);
    const buf = fs.readFileSync(full);
    return {
      path: rel,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      bytes: buf.length,
    };
  });

  const manifest = {
    version,
    baseUrl: BASE_URL,
    generatedAt: new Date().toISOString(),
    fileCount: files.length,
    files,
  };

  fs.writeFileSync(OUT, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Wrote ${OUT}`);
  console.log(`version=${version} files=${files.length}`);
}

main();
