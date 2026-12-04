'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ClipboardCheck,
  FileSpreadsheet,
  Filter,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Store as StoreIcon,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type {
  AuditLog,
  Chain,
  Closing,
  GlobalFilters,
  Product,
  Promoter,
  Store,
} from '@/types/database';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { filterClosings } from '@/lib/analytics';
import { SulMinasLogo } from '@/components/SulMinasLogo';
import { OverviewTab } from './OverviewTab';
import { PromotersTab } from './PromotersTab';
import { StoresTab } from './StoresTab';
import { ProductsTab } from './ProductsTab';
import { CompetitorsTab } from './CompetitorsTab';
import { InventoryTab } from './InventoryTab';
import { ReportsTab } from './ReportsTab';
import { SettingsTab } from './SettingsTab';

type AdminTabId =
  | 'overview'
  | 'promoters'
  | 'stores'
  | 'products'
  | 'competitors'
  | 'inventory'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{ id: AdminTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'promoters', label: 'Demonstradoras', icon: Users },
  { id: 'stores', label: 'Pontos de Venda', icon: StoreIcon },
  { id: 'products', label: 'Produtos', icon: Package },
  { id: 'competitors', label: 'Concorrência', icon: Swords },
  { id: 'inventory', label: 'Estoque e Ocorrências', icon: AlertTriangle },
  { id: 'reports', label: 'Relatórios', icon: FileSpreadsheet },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export function AdminApp() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState('');

  const [promoters, setPromoters] = useState<Promoter[]>([]);
  const [chains, setChains] = useState<Chain[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [closings, setClosings] = useState<Closing[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const [filters, setFilters] = useState<GlobalFilters>({
    startDate: '',
    endDate: '',
    chainId: 'all',
    storeId: 'all',
    promoterId: 'all',
    productId: 'all',
  });

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/bootstrap', { cache: 'no-store' });
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao carregar dados administrativos.');
        return;
      }
      setAdminEmail(data.adminEmail || '');
      setPromoters(data.promoters || []);
      setChains(data.chains || []);
      setStores(data.stores || []);
      setProducts(data.products || []);
      setClosings(data.closings || []);
      setAuditLogs(data.auditLogs || []);
    } catch {
      setError('Falha ao conectar com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/admin/login');
    router.refresh();
  };

  const filteredStoresForSelect = useMemo(() => {
    if (filters.chainId === 'all') return stores;
    return stores.filter((s) => s.chain_id === filters.chainId);
  }, [stores, filters.chainId]);

  const filteredClosings = useMemo(
    () => filterClosings(closings, filters),
    [closings, filters]
  );

  const clearFilters = () => {
    setFilters({
      startDate: '',
      endDate: '',
      chainId: 'all',
      storeId: 'all',
      promoterId: 'all',
      productId: 'all',
    });
  };

  const hasActiveFilter =
    Boolean(filters.startDate) ||
    Boolean(filters.endDate) ||
    filters.chainId !== 'all' ||
    filters.storeId !== 'all' ||
    filters.promoterId !== 'all' ||
    filters.productId !== 'all';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white no-print ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-blue-900'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Topbar */}
      <header className="bg-blue-950 text-white border-b border-blue-900 sticky top-0 z-30 no-print">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl bg-blue-900 text-white"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <SulMinasLogo compact darkBg />
            <div className="hidden sm:block h-7 w-px bg-blue-800" />
            <div className="hidden sm:block">
              <span className="text-[10px] uppercase tracking-widest text-blue-300 font-bold block">
                DASHBOARD — TRADE MARKETING SULMINAS
              </span>
              <span className="text-xs text-blue-100">{adminEmail}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-900/80 hover:bg-blue-800 text-blue-100 text-xs font-bold"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Formulário Público</span>
            </Link>
            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              className="p-2 rounded-xl bg-blue-900/80 hover:bg-blue-800 text-blue-100"
              title="Atualizar dados"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Sidebar Desktop & Mobile Drawer */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 block pt-16' : 'hidden'
          } lg:block lg:static w-64 bg-white border-r border-slate-200 shrink-0 no-print`}
        >
          <nav className="p-3 space-y-1 sticky top-16">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? 'bg-blue-950 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-blue-50 hover:text-blue-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-blue-700'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Conteúdo Principal */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-6">
          {/* Barra de Filtros Globais */}
          {activeTab !== 'settings' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 no-print">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-blue-950">
                  <Filter className="w-4 h-4 text-blue-700" />
                  <span>Filtros Globais (todos os gráficos respondem simultaneamente)</span>
                </div>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-bold text-blue-700 hover:underline"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Data inicial
                  </label>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Data final
                  </label>
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Rede
                  </label>
                  <select
                    value={filters.chainId}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, chainId: e.target.value, storeId: 'all' }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    <option value="all">Todas as redes</option>
                    {chains.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Unidade da loja
                  </label>
                  <select
                    value={filters.storeId}
                    onChange={(e) => setFilters((f) => ({ ...f, storeId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    <option value="all">Todas as lojas</option>
                    {filteredStoresForSelect.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Demonstradora
                  </label>
                  <select
                    value={filters.promoterId}
                    onChange={(e) => setFilters((f) => ({ ...f, promoterId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    <option value="all">Todas as demonstradoras</option>
                    {promoters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Produto
                  </label>
                  <select
                    value={filters.productId}
                    onChange={(e) => setFilters((f) => ({ ...f, productId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    <option value="all">Todos os produtos</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-2xl border p-12 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-blue-700 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">
                Carregando dados do banco SulMinas...
              </p>
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-6 text-sm font-semibold">
              {error}
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewTab
                  closings={filteredClosings}
                  products={products}
                  selectedProductId={filters.productId}
                />
              )}
              {activeTab === 'promoters' && (
                <PromotersTab
                  closings={filteredClosings}
                  promoters={promoters}
                  products={products}
                  selectedProductId={filters.productId}
                />
              )}
              {activeTab === 'stores' && (
                <StoresTab
                  closings={filteredClosings}
                  stores={stores}
                  chains={chains}
                  products={products}
                  selectedProductId={filters.productId}
                />
              )}
              {activeTab === 'products' && (
                <ProductsTab closings={filteredClosings} products={products} />
              )}
              {activeTab === 'competitors' && (
                <CompetitorsTab closings={filteredClosings} products={products} />
              )}
              {activeTab === 'inventory' && <InventoryTab closings={filteredClosings} />}
              {activeTab === 'reports' && (
                <ReportsTab
                  closings={filteredClosings}
                  products={products}
                  promoters={promoters}
                  filters={filters}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsTab
                  promoters={promoters}
                  chains={chains}
                  stores={stores}
                  products={products}
                  closings={closings}
                  auditLogs={auditLogs}
                  onRefresh={fetchData}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      <footer className="bg-white border-t border-slate-200 py-3 px-4 text-center text-xs font-medium text-slate-500 no-print">
        Feito com ❤ por Israel
      </footer>
    </div>
  );
}
