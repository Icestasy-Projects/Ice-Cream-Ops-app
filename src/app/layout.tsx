import type { Metadata, Viewport } from 'next';
import { Lato, Lora } from 'next/font/google';
import './globals.css';
import { Toaster } from 'react-hot-toast';

const lato = Lato({ subsets: ['latin'], weight: ['400', '700', '900'], variable: '--font-lato', display: 'swap' });
const lora = Lora({ subsets: ['latin'], variable: '--font-lora', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Icestasy Ops',
  description: 'Kitchen and factory operations for Icestasy',
  icons: {
    icon: '/logo1.jpeg',
    shortcut: '/logo1.jpeg',
    apple: '/logo1.jpeg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#4F1964',
};

// Runs before first paint so the saved theme never flashes the wrong colours.
const THEME_INIT = `try{var t=localStorage.getItem('icestasy_theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t);if(localStorage.getItem('ops_nav')==='collapsed')document.documentElement.classList.add('nav-collapsed');}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className={`${lato.variable} ${lora.variable} font-sans min-h-screen`}>
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 4000,
            style: {
              fontSize: '15px', maxWidth: '420px', fontWeight: 700, borderRadius: '14px',
              background: 'rgb(var(--surface))', color: 'rgb(var(--neutral-900))', border: '1px solid rgb(var(--neutral-200))',
              boxShadow: '0 18px 40px -12px rgba(33,23,31,.28)',
            },
            success: { style: { background: 'rgb(var(--pist-100))', color: 'rgb(var(--pist-700))', border: '1px solid rgb(var(--pist-200))' } },
            error: { style: { background: 'rgb(var(--bad-100))', color: 'rgb(var(--bad-700))', border: '1px solid rgb(var(--bad-200))' }, duration: 6000 },
          }}
        />
      </body>
    </html>
  );
}
