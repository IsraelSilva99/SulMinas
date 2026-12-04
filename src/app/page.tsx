import Link from 'next/link';
import { Lock } from 'lucide-react';
import { SulMinasLogo } from '@/components/SulMinasLogo';
import { PromoterForm } from '@/components/public/PromoterForm';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-blue-950 text-white border-b border-blue-900 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SulMinasLogo compact darkBg />
            <div className="hidden sm:block h-8 w-px bg-blue-800" />
            <div className="hidden sm:block">
              <span className="text-[10px] uppercase tracking-widest text-blue-300 font-bold block">
                Trade Marketing
              </span>
              <span className="text-sm font-bold text-white">Fechamento de Degustação</span>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-900/80 hover:bg-blue-800 text-blue-100 text-xs font-bold transition"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Área Administrativa</span>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <PromoterForm />
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center text-xs text-slate-500">
        SulMinas Alimentos • Sistema de Trade Marketing • Vendas informadas pelas promotoras
      </footer>
    </div>
  );
}
