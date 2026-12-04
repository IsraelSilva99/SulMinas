import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SulMinas — Sistema de Trade Marketing',
  description:
    'Plataforma oficial de gestão de degustação, acompanhamento de vendas informadas, PDVs, concorrência e relatórios da SulMinas.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
