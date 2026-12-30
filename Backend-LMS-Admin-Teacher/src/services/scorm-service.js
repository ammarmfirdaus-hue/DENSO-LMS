// Extracts SCORM zip packages safely, parses imsmanifest.xml, and stores package metadata.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { uploadDirectory } = require('../middleware/material-upload');
const { scanBufferForMalware } = require('./security/malware-scan');

const scormRootDir = path.resolve(uploadDirectory, '../scorm');
fs.mkdirSync(scormRootDir, { recursive: true });

const MAX_SCORM_ENTRIES = 500;
const MAX_SCORM_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const ALLOWED_SCORM_EXT = new Set([
  '.html',
  '.htm',
  '.js',
  '.css',
  '.json',
  '.xml',
  '.xsd',
  '.dtd',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.woff',
  '.woff2',
  '.ttf',
  '.mp3',
  '.wav',
  '.ogg',
  '.mp4',
  '.webm',
  '.pdf',
  '.swf',
]);

function parseImsManifestXml(xmlText) {
  const xml = String(xmlText || '');
  const schemaVer = /<schemaversion>([^<]+)<\/schemaversion>/i.exec(xml)?.[1]?.trim() || '';
  const is2004 = schemaVer.includes('2004') || /adlcp_v1p3/i.test(xml);
  const titleMatch = /<title>([^<]+)<\/title>/i.exec(xml)?.[1]?.trim() || '';
  const resourceMatch =
    /<resource\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i.exec(xml) ||
    /<resource\b[^>]*\btype=["']webcontent["'][^>]*\bhref=["']([^"']+)["']/i.exec(xml);
  const rawHref = (resourceMatch?.[1] || 'index.html').split('?')[0].replaceAll('\\', '/').replace(/^\/+/, '');
  const safeLaunch = rawHref.includes('..') ? 'index.html' : rawHref;
  return {
    scormVersion: is2004 ? '2004' : '1.2',
    manifestTitle: titleMatch,
    launchHref: safeLaunch || 'index.html',
  };
}

function safePackageSubdir(folderName) {
  const clean = String(folderName || '').replaceAll(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) return null;
  const resolved = path.resolve(scormRootDir, clean);
  return resolved.startsWith(`${scormRootDir}${path.sep}`) ? resolved : null;
}

function resolveScormAssetPath(storageDir, relativeFile) {
  const pkgRoot = safePackageSubdir(storageDir);
  if (!pkgRoot) return null;
  const cleanRel = String(relativeFile || 'index.html')
    .replaceAll('\\', '/')
    .replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
  const resolved = path.resolve(pkgRoot, cleanRel);
  if (!resolved.startsWith(`${pkgRoot}${path.sep}`) && resolved !== pkgRoot) return null;
  return resolved;
}

function collectSafeScormWrites(entries, destRoot) {
  let totalBytes = 0;
  let manifestXml = '';
  const filesToWrite = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const cleanName = String(entry.entryName || '')
      .replaceAll('\\', '/')
      .replace(/^\/+/, '');
    if (!cleanName || cleanName.includes('..') || cleanName.includes('\0')) {
      throw Object.assign(new Error('Struktur path file SCORM tidak valid.'), { status: 400 });
    }
    const ext = path.extname(cleanName).toLowerCase();
    if (ext && !ALLOWED_SCORM_EXT.has(ext)) {
      throw Object.assign(new Error(`Ekstensi file ${ext} tidak diizinkan di dalam paket SCORM.`), { status: 415 });
    }
    const data = entry.getData();
    totalBytes += data.length;
    if (totalBytes > MAX_SCORM_UNCOMPRESSED_BYTES) {
      throw Object.assign(new Error('Total ukuran ekstrak SCORM melebihi batas 100 MB.'), { status: 413 });
    }
    const outFile = path.resolve(destRoot, cleanName);
    if (!outFile.startsWith(`${destRoot}${path.sep}`)) {
      throw Object.assign(new Error('Path traversal terdeteksi pada arsip SCORM.'), { status: 400 });
    }
    filesToWrite.push({ outFile, data });
    if (cleanName.toLowerCase() === 'imsmanifest.xml') {
      manifestXml = data.toString('utf8');
    }
  }
  return { filesToWrite, manifestXml };
}

async function extractScormZipPackage(zipBuffer, originalTitle = '') {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 4) {
    throw Object.assign(new Error('File paket SCORM tidak valid.'), { status: 400 });
  }
  const scan = await scanBufferForMalware(zipBuffer);
  if (!scan.clean) {
    throw Object.assign(new Error(`Paket SCORM ditolak pemindai keamanan (${scan.virus}).`), { status: 422 });
  }

  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  if (!entries.length || entries.length > MAX_SCORM_ENTRIES) {
    throw Object.assign(new Error('Jumlah file dalam paket SCORM melebihi batas (1–500 file).'), { status: 400 });
  }

  const folderKey = `pkg_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
  const destRoot = safePackageSubdir(folderKey);
  await fs.promises.mkdir(destRoot, { recursive: true });

  let manifestXml = '';
  try {
    const collected = collectSafeScormWrites(entries, destRoot);
    manifestXml = collected.manifestXml;
    const dirs = [...new Set(collected.filesToWrite.map((f) => path.dirname(f.outFile)))];
    await Promise.all(dirs.map((d) => fs.promises.mkdir(d, { recursive: true })));
    await Promise.all(collected.filesToWrite.map((f) => fs.promises.writeFile(f.outFile, f.data)));
  } catch (err) {
    await fs.promises.rm(destRoot, { recursive: true, force: true }).catch(() => {});
    throw err;
  }

  const parsed = parseImsManifestXml(manifestXml);
  return {
    storageDir: folderKey,
    scormVersion: parsed.scormVersion,
    launchHref: parsed.launchHref,
    title: originalTitle || parsed.manifestTitle || 'Paket SCORM',
    manifestXml: manifestXml.slice(0, 64000),
  };
}

module.exports = {
  scormRootDir,
  parseImsManifestXml,
  safePackageSubdir,
  resolveScormAssetPath,
  extractScormZipPackage,
};
