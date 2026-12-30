const MAX_EDGE = 1920;
const SMALL_FILE_LIMIT = 360 * 1024;
const MAX_SOURCE_SIZE = 25 * 1024 * 1024;
const QUALITY_STEPS = [0.88, 0.84, 0.8];
const WEBP_MIME = 'image/webp';

// Compresses static forum images before upload while leaving animated formats untouched.
export async function compressForumImage(file) {
  return compressImageToWebP(file, { forceWebp: false });
}

function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((image) => ({ image, imageUrl: '' }));
  }
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  image.src = imageUrl;
  return image.decode().then(() => ({ image, imageUrl }));
}

function getSourceDimensions(image) {
  return {
    width: image.width || image.naturalWidth,
    height: image.height || image.naturalHeight,
  };
}

async function encodeCanvasToWebP(canvas, file, forceWebp) {
  for (const quality of QUALITY_STEPS) {
    const blob = await canvasBlob(canvas, quality);
    if (blob?.type !== WEBP_MIME) continue;
    if (!forceWebp && blob.size >= file.size) return file;
    if (blob.size <= 2 * 1024 * 1024 || quality === QUALITY_STEPS.at(-1)) {
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
      return new File([blob], `${baseName}.webp`, { type: WEBP_MIME, lastModified: file.lastModified });
    }
  }
  return file;
}

// Resizes and re-encodes static JPEG/PNG/WebP images to WebP in the browser, stepping down quality if >2 MB.
// Skips files over 25 MB, animated WebPs, or small images when forceWebp is false.
export async function compressImageToWebP(file, { forceWebp = true, maxEdge = MAX_EDGE } = {}) {
  if (
    !(file instanceof File) ||
    !['image/jpeg', 'image/png', WEBP_MIME].includes(file.type) ||
    file.size > MAX_SOURCE_SIZE
  )
    return file;
  if (file.type === WEBP_MIME && (await isAnimatedWebP(file))) return file;

  let image;
  let imageUrl = '';
  try {
    ({ image, imageUrl } = await decodeImageSource(file));
    const { width, height } = getSourceDimensions(image);
    if (!width || !height) return file;
    if (!forceWebp && file.size <= SMALL_FILE_LIMIT && Math.max(width, height) <= maxEdge) return file;

    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await encodeCanvasToWebP(canvas, file, forceWebp);
  } catch {
    // Keep image upload working if this browser cannot decode or encode the file.
  } finally {
    image?.close?.();
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }
  return file;
}

function canvasBlob(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, WEBP_MIME, quality));
}

// Inspects the first 64 KB of a WebP container for ANIM/ANMF chunks to avoid flattening animations.
async function isAnimatedWebP(file) {
  try {
    const bytes = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
    if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') return false;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const chunk = readAscii(bytes, offset, 4);
      if (chunk === 'ANIM' || chunk === 'ANMF') return true;
      const size = view.getUint32(offset + 4, true);
      offset += 8 + size + (size % 2);
    }
  } catch {
    // A malformed WebP will be rejected by the API's image signature validation.
  }
  return false;
}

function readAscii(bytes, offset, length) {
  return String.fromCodePoint(...bytes.subarray(offset, offset + length));
}
