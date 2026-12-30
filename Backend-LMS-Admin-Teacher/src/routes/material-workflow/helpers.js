const fs = require('node:fs');
const path = require('node:path');
const { z } = require('zod');
const env = require('../../config/env');
const { uploadDirectory, hasExpectedFileSignature } = require('../../middleware/material-upload');
const { convertDiskImageToWebP } = require('../../services/media/image-converter');
const { scanFileForMalware } = require('../../services/security/malware-scan');
const { putObjectFromFile } = require('../../services/media/object-storage');

const materialTypes = ['text', 'video', 'pdf', 'image', 'link', 'audio', 'document'];
const officeExtensions = new Set(['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.ods', '.odp']);
const typeExtensions = {
  pdf: new Set(['.pdf']),
  image: new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']),
  video: new Set(['.mp4', '.webm', '.mov', '.ogv']),
  audio: new Set(['.mp3', '.wav', '.ogg', '.m4a']),
  document: officeExtensions,
};

const submissionInputSchema = z.object({
  title: z.string().trim().min(2).max(200),
  type: z.enum(materialTypes),
  content: z.string().max(20000).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
  minReadMinutes: z.coerce.number().int().min(0).max(180).default(1),
});

function isYouTubeUrl(value) {
  try {
    const url = new URL(value);
    return (
      [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'youtu.be',
        'www.youtube-nocookie.com',
        'youtube-nocookie.com',
      ].includes(url.hostname.toLowerCase()) && url.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

function cleanFile(file) {
  if (file?.path) fs.promises.unlink(file.path).catch(() => {});
}

// Confines a stored material filename strictly inside uploadDirectory to prevent path traversal.
function fileOnDisk(filePath) {
  if (!filePath || path.basename(filePath) !== filePath) return null;
  const resolved = path.resolve(uploadDirectory, filePath);
  return resolved.startsWith(`${uploadDirectory}${path.sep}`) ? resolved : null;
}

// Validates magic-byte signature and optimizes image uploads to WebP in place.
async function processUploadedSubmissionFile(req, type) {
  if (!req.file) return null;
  const extension = path.extname(req.file.filename).toLowerCase();
  if (!(await hasExpectedFileSignature(req.file.path, extension))) {
    cleanFile(req.file);
    return {
      status: 415,
      error: { code: 'INVALID_FILE_CONTENT', message: 'Isi file tidak cocok dengan format yang dipilih.' },
    };
  }
  const scanResult = await scanFileForMalware(req.file.path);
  if (!scanResult.clean) {
    cleanFile(req.file);
    return {
      status: 422,
      error: { code: 'MALWARE_DETECTED', message: `File ditolak oleh pemindai keamanan (${scanResult.virus}).` },
    };
  }
  if (type === 'image' || typeExtensions.image.has(extension)) {
    const webpConversion = await convertDiskImageToWebP(req.file.path);
    if (webpConversion) {
      req.file.path = webpConversion.filePath;
      req.file.filename = webpConversion.filename;
      req.file.mimetype = webpConversion.mimeType;
      req.file.size = webpConversion.size;
    }
  }
  await putObjectFromFile(
    `materials/${req.file.filename}`,
    req.file.path,
    req.file.mimetype || 'application/octet-stream'
  ).catch(() => {});
  return null;
}

// Validates required text/link/media constraints before inserting or updating a submission.
function validateTextOrLinkMaterial(type, content, file) {
  const contentIsUrl = /^https:\/\//i.test(content);
  if (type === 'text' && !content.trim()) {
    cleanFile(file);
    return { status: 400, error: { code: 'CONTENT_REQUIRED', message: 'Isi materi teks wajib diisi.' } };
  }
  if (type === 'link' && (!contentIsUrl || !z.url().safeParse(content).success)) {
    cleanFile(file);
    return { status: 400, error: { code: 'INVALID_LINK', message: 'Masukkan URL HTTPS yang valid.' } };
  }
  return null;
}

// Builds a CSP frame-ancestors header permitting inline embeds from the staff and student portals.
function buildAllowedFrameAncestors() {
  const origins = new Set(["'self'"]);
  const extraOrigins = String(process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  for (const raw of [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL, ...extraOrigins]) {
    try {
      const u = new URL(String(raw || ''));
      origins.add(u.origin);
      if (u.hostname === '127.0.0.1') {
        const portPart = u.port ? `:${u.port}` : '';
        origins.add(`${u.protocol}//localhost${portPart}`);
      }
      if (u.hostname === 'localhost') {
        const portPart = u.port ? `:${u.port}` : '';
        origins.add(`${u.protocol}//127.0.0.1${portPart}`);
      }
    } catch {
      /* ignore invalid */
    }
  }
  return `frame-ancestors ${[...origins].join(' ')}`;
}

// Streams a stored material file inline (PDF/media/image) or as attachment (Office docs) with nosniff/CORP headers.
async function sendStoredFile(res, record) {
  const filePath = fileOnDisk(record.file_path);
  if (!filePath) {
    return res.status(404).json({ error: { code: 'FILE_NOT_FOUND', message: 'File materi tidak ditemukan.' } });
  }
  try {
    await fs.promises.access(filePath);
  } catch {
    return res.status(404).json({ error: { code: 'FILE_NOT_FOUND', message: 'File materi tidak ditemukan.' } });
  }
  const extension = path.extname(filePath).toLowerCase();
  const inline = [
    '.pdf',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.mp4',
    '.webm',
    '.mov',
    '.ogv',
    '.mp3',
    '.wav',
    '.ogg',
    '.m4a',
  ].includes(extension);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy', buildAllowedFrameAncestors());
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${path.basename(filePath)}"`);
  res.type(extension);
  return res.sendFile(filePath);
}

// Validates route ID, payload schema, uploaded file signature, and text/link rules for submissions.
async function prepareSubmissionRequest(req, res, next, rawId) {
  const id = z.coerce.number().int().positive().safeParse(rawId);
  const input = submissionInputSchema.safeParse(req.body);
  if (!id.success || !input.success) {
    cleanFile(req.file);
    res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } });
    return null;
  }
  const { type, content } = input.data;
  try {
    const uploadErr = await processUploadedSubmissionFile(req, type);
    if (uploadErr) {
      res.status(uploadErr.status).json({ error: uploadErr.error });
      return null;
    }
  } catch (error) {
    cleanFile(req.file);
    next(error);
    return null;
  }
  const textLinkErr = validateTextOrLinkMaterial(type, content, req.file);
  if (textLinkErr) {
    res.status(textLinkErr.status).json({ error: textLinkErr.error });
    return null;
  }
  return {
    id: id.data,
    data: input.data,
    extension: req.file ? path.extname(req.file.filename).toLowerCase() : '',
  };
}

module.exports = {
  materialTypes,
  typeExtensions,
  submissionInputSchema,
  isYouTubeUrl,
  cleanFile,
  fileOnDisk,
  processUploadedSubmissionFile,
  validateTextOrLinkMaterial,
  buildAllowedFrameAncestors,
  sendStoredFile,
  prepareSubmissionRequest,
};
