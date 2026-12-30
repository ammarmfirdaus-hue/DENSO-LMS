// Transcodes uploaded videos to adaptive HLS streams via ffmpeg and optional S3 upload.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const env = require('../../config/env');
const { pool, sql } = require('../../config/database');
const { uploadDirectory } = require('../../middleware/material-upload');
const { isObjectStorageEnabled, putObjectBuffer } = require('./object-storage');
const { logAppEvent } = require('../app-logger');

const hlsRootDir = path.resolve(uploadDirectory, '../hls');
fs.mkdirSync(hlsRootDir, { recursive: true });

function safeHlsDir(materialKey) {
  const clean = String(materialKey || '').replaceAll(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) return null;
  const resolved = path.resolve(hlsRootDir, clean);
  return resolved.startsWith(`${hlsRootDir}${path.sep}`) ? resolved : null;
}

function buildFfmpegArgs(inputPath, outDir) {
  return [
    '-y',
    '-i',
    inputPath,
    '-filter_complex',
    '[0:v]split=2[v1][v2];[v1]scale=w=-2:h=360[v1out];[v2]scale=w=-2:h=720[v2out]',
    '-map',
    '[v1out]',
    '-c:v:0',
    'libx264',
    '-b:v:0',
    '800k',
    '-preset',
    'veryfast',
    '-map',
    '[v2out]',
    '-c:v:1',
    'libx264',
    '-b:v:1',
    '2200k',
    '-preset',
    'veryfast',
    '-map',
    '0:a?',
    '-c:a:0',
    'aac',
    '-b:a:0',
    '96k',
    '-map',
    '0:a?',
    '-c:a:1',
    'aac',
    '-b:a:1',
    '128k',
    '-f',
    'hls',
    '-hls_time',
    '6',
    '-hls_playlist_type',
    'vod',
    '-hls_segment_filename',
    path.join(outDir, 'v%v_seg_%03d.ts'),
    '-master_pl_name',
    'master.m3u8',
    '-var_stream_map',
    'v:0,a:0 v:1,a:1',
    path.join(outDir, 'v%v_index.m3u8'),
  ];
}

function runFfmpeg(inputPath, outDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH || 'ffmpeg', buildFfmpegArgs(inputPath, outDir), { stdio: 'ignore' });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}`));
    });
  });
}

async function uploadHlsArtifacts(outDir, materialKey) {
  if (!isObjectStorageEnabled()) return `/uploads/hls/${materialKey}/master.m3u8`;
  const files = await fs.promises.readdir(outDir);
  await Promise.all(
    files.map(async (name) => {
      const contentType = name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t';
      const data = await fs.promises.readFile(path.join(outDir, name));
      await putObjectBuffer(`hls/${materialKey}/${name}`, data, contentType);
    })
  );
  return `/uploads/hls/${materialKey}/master.m3u8`;
}

async function transcodeVideoToHls({ submissionId = null, materialId = null, sourceFilePath }) {
  const key = materialId ? `mat_${materialId}` : `sub_${submissionId}`;
  const outDir = safeHlsDir(key);
  if (!outDir || !sourceFilePath || !fs.existsSync(sourceFilePath)) {
    throw new Error('File sumber video tidak ditemukan.');
  }
  await fs.promises.mkdir(outDir, { recursive: true });
  await runFfmpeg(sourceFilePath, outDir);
  const manifestPath = await uploadHlsArtifacts(outDir, key);

  if (submissionId && pool?.connected) {
    await pool
      .request()
      .input('id', sql.BigInt, submissionId)
      .input('hls', sql.NVarChar(500), manifestPath)
      .query(
        'UPDATE dbo.material_submissions SET hls_manifest_path=@hls, updated_at=SYSUTCDATETIME() WHERE submission_id=@id'
      )
      .catch(() => {});
  }
  if (materialId && pool?.connected) {
    await pool
      .request()
      .input('id', sql.BigInt, materialId)
      .input('hls', sql.NVarChar(500), manifestPath)
      .query('UPDATE dbo.course_materials SET hls_manifest_path=@hls WHERE material_id=@id')
      .catch(() => {});
  }
  logAppEvent({ level: 'INFO', action: 'TRANSCODE', resource: 'HLS', message: `HLS generated at ${manifestPath}` });
  return manifestPath;
}

function registerHlsJobHandler(registerJobHandler) {
  registerJobHandler('video_hls_transcode', async (item) => {
    const manifestPath = await transcodeVideoToHls(item || {});
    return {
      status: 'success',
      label: `HLS ${item?.title || item?.materialId || item?.submissionId}`,
      message: manifestPath,
    };
  });
}

module.exports = {
  hlsRootDir,
  safeHlsDir,
  buildFfmpegArgs,
  transcodeVideoToHls,
  registerHlsJobHandler,
};
