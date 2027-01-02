import type { Metadata, Viewport } from 'next';
import '@/styles/tokens.scss';
import '@/styles/globals.scss';
import { AppearanceProvider } from '@/core/AppearanceProvider';
import { HubProvider } from '@/core/HubProvider';
import { SessionProvider } from '@/core/SessionProvider';
import { RouteProgressBar } from '@/components/ui/RouteProgressBar';
import { buildAppearanceBootScript } from '@/core/appearance/bootScript';

export const metadata: Metadata = {
  title: 'Hub',
  description: 'Hub pessoal privado.',
  manifest: '/manifest.webmanifest',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png?v=1', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Unnamed Hub',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FAF2E3',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <head>
        <script dangerouslySetInnerHTML={{ __html: buildAppearanceBootScript() }} />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        <RouteProgressBar />
        <SessionProvider>
          <AppearanceProvider>
            <HubProvider>{children}</HubProvider>
          </AppearanceProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
