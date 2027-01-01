import type { Metadata, Viewport } from 'next';
import { Bagel_Fat_One } from 'next/font/google';
import '@/styles/tokens.scss';
import '@/styles/globals.scss';
import { HubProvider } from '@/core/HubProvider';
import { SessionProvider } from '@/core/SessionProvider';

const bagelFatOne = Bagel_Fat_One({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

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
  themeColor: '#FAF2E3',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={bagelFatOne.variable}>
      <body>
        <SessionProvider>
          <HubProvider>{children}</HubProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
