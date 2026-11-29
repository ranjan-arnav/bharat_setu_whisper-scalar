/** @type {import('next').NextConfig} */
const defaultAllowedOrigins = [
  'localhost:3000',
  '127.0.0.1:3000',
  '*.devtunnels.ms',
  '*.app.github.dev',
  '*.github.dev',
  '*.preview.app.github.dev',
  '*.ngrok-free.app',
  '*.trycloudflare.com',
  '*.loca.lt',
];

const envAllowedOrigins = (process.env.NEXT_SERVER_ACTIONS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const allowedOrigins = Array.from(new Set([
  ...defaultAllowedOrigins,
  ...envAllowedOrigins,
]));

const nextConfig = {
  reactStrictMode: true,
  // Allows a separate build folder (e.g. for local testing next to a running build)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  output: 'standalone',          // Required for Azure Container Apps / Docker deployment
  experimental: {
    serverActions: {
      allowedOrigins,
    },
    serverComponentsExternalPackages: ['pdfjs-dist', 'pdf-parse', '@napi-rs/canvas'],
    // pdf-parse loads the pdf.js worker and the native canvas binding at
    // runtime, so the standalone/Docker build must copy them explicitly.
    outputFileTracingIncludes: {
      '/api/document-assistant': [
        './node_modules/pdfjs-dist/legacy/build/**/*',
        './node_modules/pdf-parse/**/*',
        './node_modules/@napi-rs/canvas/**/*',
        './node_modules/@napi-rs/canvas-*/**/*',
      ],
    },
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    // Only a few small static images (logo, avatars, previews): serve them as-is
    // so the standalone/Docker build does not need the native `sharp` package.
    unoptimized: true,
    remotePatterns: [{ protocol: 'https', hostname: 'lh3.googleusercontent.com' }],
  },
};

module.exports = nextConfig;
