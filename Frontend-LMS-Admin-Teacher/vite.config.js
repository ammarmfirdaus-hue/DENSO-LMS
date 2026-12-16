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
    }
  };
  const injectLiveCodeHighlight = {
    name: 'inject-live-code-highlight',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(
        '</body>',
        '<script src="http://127.0.0.1:47821/client.js" defer></script></body>'
      );
    }
  };
  return {
    base: normalizedBase,
    plugins: [rewritePublicAssetsInCss, injectLiveCodeHighlight, react(), tailwindcss()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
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
                  message: 'Backend API tidak dapat dihubungi. Pastikan Backend LMS berjalan, lalu coba kembali.'
                }
              });
              response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
              response.end(body);
            });
          }
        },
        '/uploads': { target: apiTarget, changeOrigin: false }
      }
    },
    preview: { host: '127.0.0.1', port: 5173, strictPort: true },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('react-router') || id.includes('/react-dom/') || id.includes('/react/')) return 'vendor-react';
            if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'vendor-charts';
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('sweetalert2') || id.includes('driver.js')) return 'vendor-ui';
            return 'vendor-misc';
          }
        }
      }
    }
  };
});
