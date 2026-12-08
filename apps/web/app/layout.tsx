import type { Metadata, Viewport } from 'next';
import { Hind_Siliguri, Inter } from 'next/font/google';
import './globals.css';

// Self-hosted at build time by next/font (SIL Open Font License).
const hind = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-hind', display: 'swap' });
const inter = Inter({ subsets: ['latin'], weight: ['600'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'GK Quest · বাংলাদেশ বিষয়াবলি', template: '%s · GK Quest' },
  description: 'বিসিএস প্রিলিমিনারির বাংলাদেশ বিষয়াবলি: লেকচার স্লাইড থেকে উৎসসহ তথ্য, স্পেসড রিপিটিশন আর মডেল টেস্ট।',
};

export const viewport: Viewport = { themeColor: '#0F1B2D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${hind.variable} ${inter.variable}`}>
      <body className="bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
