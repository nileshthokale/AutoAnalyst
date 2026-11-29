import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  return {
    define:
      command === 'build'
        ? {
            'process.env.NODE_ENV': JSON.stringify('production'),
          }
        : undefined,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      // Dev-only middleware so /api/* routes invoke project-root api/*.ts instead of Vite's SPA HTML fallback
      {
        name: 'dev-api-routes',
        apply: 'serve',
        configureServer(server) {
          const allowedEndpoints = new Set([
            '/api/register',
            '/api/signup',
            '/api/login',
            '/api/session',
          ]);
          server.middlewares.use(async (req, res, next) => {
            const urlPath = (req.url || '').split('?')[0].replace(/\/+$/, '');
            if (!urlPath.startsWith('/api/')) {
              next();
              return;
            }
            if (!allowedEndpoints.has(urlPath)) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false, error: 'not-found' }));
              return;
            }
            try {
              const chunks: Buffer[] = [];
              let totalBytes = 0;
              if (req.method === 'POST') {
                await new Promise<void>((resolve, reject) => {
                  req.on('data', (chunk: Buffer) => {
                    totalBytes += chunk.length;
                    if (totalBytes <= 16384) chunks.push(chunk);
                  });
                  req.on('end', () => resolve());
                  req.on('error', reject);
                });
              }
              const rawBody = chunks.length > 0 ? Buffer.concat(chunks).toString('utf-8') : undefined;
              const mod = await server.ssrLoadModule(`${urlPath}.ts`);
              let statusCode = 200;
              const apiRes = {
                setHeader(name: string, value: string) {
                  res.setHeader(name, value);
                },
                status(code: number) {
                  statusCode = code;
                  return apiRes;
                },
                json(payload: unknown) {
                  res.statusCode = statusCode;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify(payload));
                },
              };
              await mod.default(
                {
                  method: req.method,
                  body: rawBody,
                  headers: req.headers,
                  socket: { remoteAddress: req.socket?.remoteAddress },
                },
                apiRes
              );
            } catch {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false }));
            }
          });
        },
      },
    ],
    build: {
      sourcemap: true,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
