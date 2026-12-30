import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3001';
  const basePath = env.VITE_BASE_PATH || '/';
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const rewritePublicAssetsInCss = {
    name: 'rewrite-public-assets-in-css',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.css') || normalizedBase === '/') return null;
      return code.replace(/url\((['"]?)\/assets\//g, `url($1${normalizedBase}assets/`);
    },
  };
  const securityHeaders = {
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
  const compressPreviewAssets = {
    name: 'compress-preview-assets',
    configurePreviewServer(server) {
      const distDir = path.resolve(process.cwd(), 'dist');
      const gzipCache = new Map();
      const mimeTypes = {
        '.js': 'application/javascript; charset=utf-8',
        '.mjs': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.svg': 'image/svg+xml; charset=utf-8',
        '.webmanifest': 'application/manifest+json; charset=utf-8',
      };
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const urlPath = String(req.url || '/').split('?')[0];
        if (urlPath.startsWith('/api') || urlPath.startsWith('/uploads')) return next();
        const enc = String(req.headers['accept-encoding'] || '');
        if (!enc.includes('gzip')) return next();
        let rel = '';
        try {
          rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
        } catch {
          return next();
        }
        let targetFile = path.resolve(distDir, rel);
        if (targetFile !== distDir && !targetFile.startsWith(distDir + path.sep)) return next();
        let ext = path.extname(targetFile).toLowerCase();
        if (!ext || !fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
          if (ext && ext !== '.html') return next();
          targetFile = path.join(distDir, 'index.html');
          ext = '.html';
        }
        const contentType = mimeTypes[ext];
        if (!contentType || !fs.existsSync(targetFile)) return next();
        let gz = gzipCache.get(targetFile);
        if (!gz) {
          gz = zlib.gzipSync(fs.readFileSync(targetFile), { level: 6 });
          if (gzipCache.size < 200) gzipCache.set(targetFile, gz);
        }
        for (const [hdr, val] of Object.entries(securityHeaders)) res.setHeader(hdr, val);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader(
          'Cache-Control',
          urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
        );
        res.statusCode = 200;
        if (req.method === 'HEAD') return res.end();
        return res.end(gz);
      });
    },
  };
  const precompressBuildAssets = {
    name: 'precompress-build-assets',
    apply: 'build',
    closeBundle() {
      const assetsDir = path.resolve(process.cwd(), 'dist', 'assets');
      if (!fs.existsSync(assetsDir)) return;
      const compressibleExt = new Set(['.js', '.mjs', '.css', '.svg', '.json', '.webmanifest']);
      for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!compressibleExt.has(ext)) continue;
        const fullPath = path.join(assetsDir, entry.name);
        const raw = fs.readFileSync(fullPath);
        if (raw.length < 1024) continue;
        fs.writeFileSync(`${fullPath}.gz`, zlib.gzipSync(raw, { level: 9 }));
      }
    },
  };
  return {
    base: normalizedBase,
    plugins: [rewritePublicAssetsInCss, compressPreviewAssets, precompressBuildAssets, react(), tailwindcss()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      headers: securityHeaders,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: false,
          configure(proxy) {
            proxy.on('error', (_error, _request, response) => {
              if (!response || response.headersSent || typeof response.writeHead !== 'function') return;
              const body = JSON.stringify({
                error: {
                  code: 'API_UNAVAILABLE',
                  message: 'Backend API tidak dapat dihubungi. Pastikan Backend LMS berjalan, lalu coba kembali.',
                },
              });
              response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
              response.end(body);
            });
          },
        },
        '/uploads': { target: apiTarget, changeOrigin: false },
      },
    },
    preview: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      headers: securityHeaders,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: false },
        '/uploads': { target: apiTarget, changeOrigin: false },
      },
    },
    build: {
      rollupOptions: {
        output: {
          assetFileNames(assetInfo) {
            const firstName = String(assetInfo?.names?.[0] || assetInfo?.name || '');
            if (firstName.endsWith('.mjs')) {
              return 'assets/[name]-[hash].js';
            }
            return 'assets/[name]-[hash][extname]';
          },
          manualChunks(id) {
            if (id.includes('/src/lang/en.json') || id.includes('/src/utils/i18n/')) return 'vendor-i18n';
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('hls.js')) return 'vendor-hls';
            if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'vendor-charts';
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('sweetalert2') || id.includes('driver.js')) return 'vendor-ui';
            if (id.includes('react-router') || id.includes('/react-dom/') || id.includes('/react/'))
              return 'vendor-react';
            return undefined;
          },
        },
      },
    },
  };
});
