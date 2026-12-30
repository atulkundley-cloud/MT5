import type { Metadata } from 'next';
import { IBM_Plex_Sans } from 'next/font/google';
import './globals.css';

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-sans',
});

export const metadata: Metadata = {
  title: 'MT5 Reverse Trading Simulator',
  description: 'Independent Normal vs Reverse virtual trading simulator and analytics dashboard for MetaTrader 5.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={ibmPlexSans.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 font-sans">{children}</body>
    </html>
  );
}
