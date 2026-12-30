const sharp = require('sharp');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tiff', '.avif']);
const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/avif',
]);

// Returns true if the MIME type or filename extension belongs to a supported image format.
function isConvertibleImage(mimeType, filename = '') {
  const mime = String(mimeType || '').toLowerCase();
  if (IMAGE_MIME_TYPES.has(mime)) return true;
  const ext = path.extname(filename || '').toLowerCase();
  return IMAGE_EXTENSIONS.has(ext);
}

// Converts any image buffer to compressed WebP (preserves animation when present).
async function convertImageBufferToWebP(inputBuffer, { quality = 85, maxEdge = 1920 } = {}) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    const error = new Error('Buffer gambar tidak valid atau kosong.');
    error.status = 400;
    throw error;
  }

  try {
    let pipeline = sharp(inputBuffer, { animated: true });
    const metadata = await pipeline.metadata();

    // Auto-orient based on EXIF orientation metadata.
    pipeline = pipeline.rotate();

    // Scale down proportionally when either edge exceeds maxEdge (never upscale).
    if (maxEdge && (metadata.width > maxEdge || metadata.height > maxEdge)) {
      pipeline = pipeline.resize({
        width: metadata.width >= metadata.height ? maxEdge : undefined,
        height: metadata.height > metadata.width ? maxEdge : undefined,
        fit: 'inside',
        withoutEnlargement: true,
      });
    }

    const webpBuffer = await pipeline.webp({ quality, effort: 4 }).toBuffer();

    return {
      buffer: webpBuffer,
      mimeType: 'image/webp',
      extension: '.webp',
      width: metadata.width,
      height: metadata.height,
      size: webpBuffer.length,
    };
  } catch (err) {
    const error = new Error(`Gagal mengonversi gambar ke WebP: ${err.message}`);
    error.status = 415;
    throw error;
  }
}

// Converts a saved disk image to WebP and removes the original non-WebP file.
async function convertDiskImageToWebP(filePath, options = {}) {
  const ext = path.extname(filePath).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(ext)) {
    return null; // Leave non-image files (PDF, Office docs, etc.) untouched.
  }

  const rawBuffer = await fs.readFile(filePath);
  const { buffer } = await convertImageBufferToWebP(rawBuffer, options);

  const dir = path.dirname(filePath);
  const baseUuid = crypto.randomUUID();
  const newFilename = `${baseUuid}.webp`;
  const newFilePath = path.join(dir, newFilename);

  await fs.writeFile(newFilePath, buffer, { mode: 0o640 });

  // Remove the original file when replaced by a new UUID WebP path.
  if (path.resolve(filePath) !== path.resolve(newFilePath)) {
    await fs.unlink(filePath).catch(() => {});
  }

  return {
    filePath: newFilePath,
    filename: newFilename,
    mimeType: 'image/webp',
    size: buffer.length,
  };
}

module.exports = {
  isConvertibleImage,
  convertImageBufferToWebP,
  convertDiskImageToWebP,
  IMAGE_EXTENSIONS,
  IMAGE_MIME_TYPES,
};
