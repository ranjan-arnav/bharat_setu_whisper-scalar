import type { Metadata, Viewport } from 'next';
import '../styles/globals.css';
import '@fontsource/material-symbols-outlined';
// Fonts are loaded at runtime from a stylesheet (see <head>) rather than with
// next/font/google, so `docker compose up --build` never depends on downloading
// fonts during the build. System fonts are used if the stylesheet is offline.
const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Public+Sans:wght@300;400;500;600;700;800&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap';

export const metadata: Metadata = {
  title: 'Bharat Setu - भारत सेतु | Bridging the Digital Divide',
  description: 'Voice-first civic assistant: speak a problem in your language, get it routed to the right department and tracked.',
  manifest: '/manifest.json',
  icons: {
    icon: '/logo.png',
    apple: '/icons/icon-192.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'भारत सेतु',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#FF9933',
  viewportFit: 'cover',
};

import { ThemeProvider } from '@/components/ThemeProvider';
import IOSFileOpenGuard from '@/components/IOSFileOpenGuard';
import DomTranslator from '@/components/DomTranslator';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={GOOGLE_FONTS_URL} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className="bg-slate-50 dark:bg-[#0a1628] text-slate-800 dark:text-slate-100 min-h-[100dvh] overflow-hidden transition-colors duration-300">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <IOSFileOpenGuard />
          <DomTranslator />
          {children}
        </ThemeProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js')
                    .then(function(reg) { console.log('SW registered:', reg.scope); })
                    .catch(function(err) { console.log('SW registration failed:', err); });
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
