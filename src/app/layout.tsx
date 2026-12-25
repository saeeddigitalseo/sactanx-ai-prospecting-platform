import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import './globals.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SactanX — AI Prospecting, Website Prototype & Outreach Platform',
  description:
    'Intelligent B2B prospecting, automated business research, custom website prototype generation, and human-approved outreach platform for SactanX Digital Agency.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans bg-[#1E232B] text-white antialiased min-h-screen">{children}</body>
    </html>
  );
}
