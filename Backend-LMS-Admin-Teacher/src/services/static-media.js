const fs = require('node:fs/promises');
const path = require('node:path');

// Serves immutable uploaded image/media assets with cross-origin embed headers and ENOENT 404 mapping.
async function sendImmutableMediaFile(res, next, filePath) {
  if (!filePath) return res.sendStatus(404);
  try {
    await fs.access(filePath);
    res.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff'
    });
    res.type(path.extname(filePath));
    res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    if (error.code === 'ENOENT') return res.sendStatus(404);
    next(error);
  }
}

// Registers standard SSE keep-alive heartbeats, JWT-expiry close timer, and stream-counter cleanup.
function attachSseHeartbeatAndExpiry(req, res, { streamKey, activeStreams, onClose }) {
  const heartbeat = setInterval(() => {
    if (req.user?.exp && Date.now() >= Number(req.user.exp) * 1000) {
      res.end();
      return;
    }
    res.write(': keep-alive\n\n');
  }, 25000);
  const rawRemainingMs = ((Number(req.user.exp) || Math.floor(Date.now() / 1000) + 8 * 60 * 60) * 1000) - Date.now();
  const remainingSessionMs = Math.min(2_147_483_647, Math.max(1000, rawRemainingMs));
  const expiry = setTimeout(() => res.end(), remainingSessionMs);
  res.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    if (typeof onClose === 'function') onClose();
    const nextCount = Math.max(0, (activeStreams.get(streamKey) || 1) - 1);
    if (nextCount) activeStreams.set(streamKey, nextCount);
    else activeStreams.delete(streamKey);
  });
}

module.exports = {
  sendImmutableMediaFile,
  attachSseHeartbeatAndExpiry
};

