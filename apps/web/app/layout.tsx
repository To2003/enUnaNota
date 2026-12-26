import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Atkinson_Hyperlegible, Bricolage_Grotesque } from 'next/font/google';
import { MotionProvider } from '@/components/ui/Motion';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
});
const atkinson = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-atkinson',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'LaSaco — ¿La sacás en una nota?',
  description: 'Suena un pedacito de un tema. El primero que toca ¡YO! la dice o la tararea.',
};

export const viewport: Viewport = { themeColor: '#140a24', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR" className={`${bricolage.variable} ${atkinson.variable}`}>
      <body className="antialiased">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
