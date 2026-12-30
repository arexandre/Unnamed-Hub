import type { Metadata, Viewport } from 'next';
import '@/styles/tokens.scss';
import '@/styles/globals.scss';
import { HubProvider } from '@/core/HubProvider';

export const metadata: Metadata = {
  title: 'Hub',
  description: 'Hub pessoal de hábitos, rotinas e metas.',
  manifest: '/manifest.webmanifest',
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
        <HubProvider>{children}</HubProvider>
      </body>
    </html>
  );
}
