import type { Metadata, Viewport } from 'next';
import '@/styles/tokens.scss';
import '@/styles/globals.scss';
import { HubProvider } from '@/core/HubProvider';
import { SessionProvider } from '@/core/SessionProvider';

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
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Hub',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F7F7F6',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <SessionProvider>
          <HubProvider>{children}</HubProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
