'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuditLog,
  Chain,
  Closing,
  Product,
  Promoter,
  Store,
} from '@/types/database';
import {
  calcBoxes,
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatNumber,
  getEffectiveUnitsPerBox,
  GONDOLA_STATUSES,
  PDV_SUPPLIES_STATUSES,
} from '@/lib/format';

interface SettingsTabProps {
  promoters: Promoter[];
  chains: Chain[];
  stores: Store[];
  products: Product[];
  closings: Closing[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function SettingsTab({
  promoters,
  chains,
  stores,
  products,
  closings,
  auditLogs,
  onRefresh,
  onToast,
}: SettingsTabProps) {
  const [subTab, setSubTab] = useState<'promoters' | 'stores' | 'products' | 'closings' | 'audit'>(
    'promoters'
  );

  // Forms de criação
  const [newPromoterName, setNewPromoterName] = useState('');
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreChainId, setNewStoreChainId] = useState(chains[0]?.id || '');
  const [newChainName, setNewChainName] = useState('');
  const [newProductName, setNewProductName] = useState('');
  const [newProductCategory, setNewProductCategory] = useState('');
  const [newProductWeight, setNewProductWeight] = useState('');
  const [newProductUnitsPerBox, setNewProductUnitsPerBox] = useState('');
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);

  // Modal de edição/visualização de fechamento
  const [editingClosing, setEditingClosing] = useState<Closing | null>(null);
  const [closingToDelete, setClosingToDelete] = useState<Closing | null>(null);
  const [editGondola, setEditGondola] = useState('');
  const [editSupplies, setEditSupplies] = useState('');
  const [editDailyRate, setEditDailyRate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const apiCall = async (url: string, method: string, body?: unknown) => {
    setSaving(true);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || 'Erro ao executar operação.', 'error');
        return false;
      }
      await onRefresh();
      return true;
    } catch {
      onToast('Erro de comunicação com o servidor.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAddPromoter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoterName.trim()) return;
    const ok = await apiCall('/api/admin/promoters', 'POST', { name: newPromoterName.trim() });
    if (ok) {
      setNewPromoterName('');
      onToast('Demonstradora cadastrada com sucesso!', 'success');
    }
  };

  const handleTogglePromoter = async (p: Promoter) => {
    const ok = await apiCall('/api/admin/promoters', 'PATCH', { id: p.id, active: !p.active });
    if (ok) onToast(`Demonstradora ${!p.active ? 'ativada' : 'desativada'}.`, 'success');
  };

  const handleAddStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreName.trim()) return;
    const payload =
      newStoreChainId === 'NEW'
        ? { name: newStoreName.trim(), new_chain_name: newChainName.trim() }
        : { name: newStoreName.trim(), chain_id: newStoreChainId };
    const ok = await apiCall('/api/admin/stores', 'POST', payload);
    if (ok) {
      setNewStoreName('');
      setNewChainName('');
      onToast('Loja cadastrada com sucesso!', 'success');
    }
  };

  const handleToggleStore = async (s: Store) => {
    const ok = await apiCall('/api/admin/stores', 'PATCH', { id: s.id, active: !s.active });
    if (ok) onToast(`Loja ${!s.active ? 'ativada' : 'desativada'}.`, 'success');
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductName.trim()) return;
    const ok = await apiCall('/api/admin/products', 'POST', {
      name: newProductName.trim(),
      category: newProductCategory.trim(),
      weight_grams: newProductWeight || null,
      units_per_box: newProductUnitsPerBox || null,
    });
    if (ok) {
      setNewProductName('');
      setNewProductCategory('');
      setNewProductWeight('');
      setNewProductUnitsPerBox('');
      onToast('Produto cadastrado com sucesso!', 'success');
    }
  };

  const handleUpdateProductWeight = async (p: Product, weightStr: string) => {
    const ok = await apiCall('/api/admin/products', 'PATCH', {
      id: p.id,
      weight_grams: weightStr || null,
    });
    if (ok) onToast(`Gramatura de "${p.name}" atualizada.`, 'success');
  };

  const handleUpdateProductUnitsPerBox = async (p: Product, boxStr: string) => {
    const ok = await apiCall('/api/admin/products', 'PATCH', {
      id: p.id,
      units_per_box: boxStr || null,
    });
    if (ok) onToast(`Unidades/caixa de "${p.name}" atualizada.`, 'success');
  };

  const handleToggleProduct = async (p: Product) => {
    const ok = await apiCall('/api/admin/products', 'PATCH', { id: p.id, active: !p.active });
    if (ok) onToast(`Produto ${!p.active ? 'ativado' : 'desativado'}.`, 'success');
  };

  const openEditClosing = (c: Closing) => {
    setEditingClosing(c);
    setEditGondola(c.gondola_status);
    setEditSupplies(c.pdv_supplies_status);
    setEditDailyRate(c.daily_rate !== null && c.daily_rate !== undefined ? String(c.daily_rate) : '');
    setEditNotes(c.general_notes || '');
  };

  const handleSaveClosing = async () => {
    if (!editingClosing) return;
    const ok = await apiCall(`/api/admin/closings/${editingClosing.id}`, 'PATCH', {
      gondola_status: editGondola,
      pdv_supplies_status: editSupplies,
      daily_rate: editDailyRate === '' ? null : editDailyRate,
      general_notes: editNotes,
    });
    if (ok) {
      setEditingClosing(null);
      onToast('Fechamento atualizado e registrado na auditoria.', 'success');
    }
  };

  const handleConfirmDeleteClosing = async () => {
    if (!closingToDelete) return;
    const ok = await apiCall(`/api/admin/closings/${closingToDelete.id}`, 'DELETE');
    if (ok) {
      setClosingToDelete(null);
      onToast('Fechamento excluído com sucesso.', 'success');
    }
  };

  const filteredClosings = onlyDuplicates
    ? closings.filter((c) => c.possible_duplicate)
    : closings;

  return (
    <div className="space-y-5">
      {/* Sub-navegação */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'promoters', label: `Demonstradoras (${promoters.length})` },
          { id: 'stores', label: `Lojas e Redes (${stores.length})` },
          { id: 'products', label: `Produtos (${products.length})` },
          { id: 'closings', label: `Fechamentos (${closings.length})` },
          { id: 'audit', label: `Histórico de Alterações (${auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              subTab === t.id
                ? 'bg-blue-950 text-white border-blue-950'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ==================== DEMONSTRADORAS ==================== */}
      {subTab === 'promoters' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <form onSubmit={handleAddPromoter} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newPromoterName}
              onChange={(e) => setNewPromoterName(e.target.value)}
              placeholder="Nome completo da nova demonstradora..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Adicionar Demonstradora
            </button>
          </form>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {promoters.map((p) => (
              <div key={p.id} className="py-4 px-2 flex items-center justify-between gap-3 text-sm hover:bg-slate-50/80 transition">
                <div>
                  <span className="font-bold text-blue-950">{p.name}</span>
                  <span
                    className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      p.active ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {p.active ? 'Ativa' : 'Inativa'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleTogglePromoter(p)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{p.active ? 'Desativar' : 'Reativar'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== LOJAS ==================== */}
      {subTab === 'stores' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <form onSubmit={handleAddStore} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select
              value={newStoreChainId}
              onChange={(e) => setNewStoreChainId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold bg-white"
            >
              {chains.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="NEW">+ Nova Rede...</option>
            </select>
            {newStoreChainId === 'NEW' && (
              <input
                type="text"
                value={newChainName}
                onChange={(e) => setNewChainName(e.target.value)}
                placeholder="Nome da nova rede"
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            )}
            <input
              type="text"
              value={newStoreName}
              onChange={(e) => setNewStoreName(e.target.value)}
              placeholder="Nome da nova unidade da loja..."
              className={`${newStoreChainId === 'NEW' ? 'sm:col-span-1' : 'sm:col-span-2'} rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm`}
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Adicionar Loja
            </button>
          </form>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {stores.map((s) => (
              <div key={s.id} className="py-4 px-2 flex items-center justify-between gap-3 text-sm hover:bg-slate-50/80 transition">
                <div>
                  <span className="text-[11px] font-bold text-slate-500 mr-2">
                    [{s.chains?.name}]
                  </span>
                  <span className="font-bold text-blue-950">{s.name}</span>
                  <span
                    className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      s.active ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {s.active ? 'Ativa' : 'Inativa'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleStore(s)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{s.active ? 'Desativar' : 'Reativar'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== PRODUTOS ==================== */}
      {subTab === 'products' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="text-xs text-slate-600 bg-blue-50 border border-blue-100 rounded-xl p-3">
            <strong>Padrão de caixas SulMinas:</strong> ao informar a gramatura, o sistema sugere automaticamente
            <strong> 1.200g = 12 un/cx</strong> • <strong>1.500g = 10 un/cx</strong> • <strong>1.800g = 8 un/cx</strong> • <strong>400g = 24 un/cx</strong> (você também pode ajustar livremente).
          </div>
          <form onSubmit={handleAddProduct} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              value={newProductName}
              onChange={(e) => setNewProductName(e.target.value)}
              placeholder="Nome do produto..."
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newProductCategory}
              onChange={(e) => setNewProductCategory(e.target.value)}
              placeholder="Categoria (ex: Requeijão)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="number"
              min="0"
              value={newProductWeight}
              onChange={(e) => setNewProductWeight(e.target.value)}
              placeholder="Gramatura (g)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="number"
              min="1"
              value={newProductUnitsPerBox}
              onChange={(e) => setNewProductUnitsPerBox(e.target.value)}
              placeholder="Un. por caixa (opc.)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Adicionar Produto
            </button>
          </form>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {products.map((p) => {
              const effectiveBox = getEffectiveUnitsPerBox(p.units_per_box, p.weight_grams);
              return (
                <div key={p.id} className="py-4 px-2 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50/80 transition">
                  <div>
                    <span className="font-bold text-blue-950">{p.name}</span>
                    <span className="text-xs text-slate-500 ml-2">{p.category}</span>
                    <span
                      className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        p.active ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {p.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      defaultValue={p.weight_grams ?? ''}
                      placeholder="Gramatura (g)"
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (String(p.weight_grams ?? '') !== val) {
                          handleUpdateProductWeight(p, val);
                        }
                      }}
                      className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      title="Informe a gramatura em gramas e saia do campo para salvar"
                    />
                    <input
                      type="number"
                      min="1"
                      defaultValue={effectiveBox ?? ''}
                      placeholder="Un./caixa"
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (String(p.units_per_box ?? '') !== val) {
                          handleUpdateProductUnitsPerBox(p, val);
                        }
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      title="Quantidade de unidades por caixa (saia do campo para salvar)"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleToggleProduct(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{p.active ? 'Desativar' : 'Ativar'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== FECHAMENTOS ==================== */}
      {subTab === 'closings' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase text-blue-950">
              Gerenciamento de Fechamentos Enviados
            </span>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyDuplicates}
                onChange={(e) => setOnlyDuplicates(e.target.checked)}
              />
              <span>Mostrar apenas possíveis duplicidades</span>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 text-slate-700 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Data / Horas</th>
                  <th className="px-4 py-3.5">Demonstradora / Loja</th>
                  <th className="px-4 py-3.5">Produtos Trabalhados & Saída</th>
                  <th className="px-4 py-3.5">Insumos</th>
                  <th className="px-4 py-3.5 text-right">Diária (R$)</th>
                  <th className="px-4 py-3.5">Fotos / Flags</th>
                  <th className="px-4 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredClosings.map((c) => {
                  const workedSales = (c.product_sales || []).filter((ps) => ps.worked);
                  return (
                    <tr key={c.id} className="even:bg-slate-50/60 hover:bg-blue-50/40 align-top transition">
                      <td className="px-4 py-4 whitespace-nowrap space-y-0.5">
                        <div className="font-bold">{formatDateBR(c.action_date)}</div>
                        <div className="text-[11px] text-blue-800 font-semibold">
                          {c.entry_time.slice(0, 5)}–{c.exit_time.slice(0, 5)} ({c.duration_hours}h)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Envio: {formatDateTimeBR(c.submitted_at)}
                        </div>
                      </td>
                      <td className="px-4 py-4 space-y-0.5">
                        <div className="font-semibold text-blue-950">{c.promoter?.name}</div>
                        <div className="text-[11px] text-slate-600">{c.store?.name}</div>
                      </td>
                      <td className="px-4 py-4 space-y-1.5 min-w-[220px]">
                        <div className="font-extrabold text-blue-800">
                          Total: {c.total_units_sold} un.
                        </div>
                        {workedSales.length === 0 ? (
                          <span className="text-[11px] text-slate-400">Nenhum trabalhado</span>
                        ) : (
                          workedSales.map((ps) => {
                            const prod = products.find((p) => p.id === ps.product_id);
                            const upb = getEffectiveUnitsPerBox(prod?.units_per_box, prod?.weight_grams);
                            const boxes = calcBoxes(ps.quantity_sold, upb);
                            return (
                              <div key={ps.id} className="text-[11px] text-slate-700 leading-snug">
                                <span className="font-semibold">{prod?.name || 'Produto'}:</span>{' '}
                                <strong>{ps.quantity_sold ?? 0} un.</strong>
                                {boxes !== null && (
                                  <span className="text-blue-700"> ({formatNumber(boxes, 2)} cx)</span>
                                )}
                                {(ps.initial_stock !== null || ps.final_stock !== null) && (
                                  <span className="text-slate-500">
                                    {' '}
                                    [Est: {ps.initial_stock ?? '-'}→{ps.final_stock ?? '-'}]
                                  </span>
                                )}
                              </div>
                            );
                          })
                        )}
                      </td>
                      <td className="px-4 py-4 text-[11px] text-slate-700 space-y-1 min-w-[170px]">
                        <div className="font-semibold text-blue-950">{c.pdv_supplies_status}</div>
                        <div>T: {c.supply_toasts_status}</div>
                        <div>C: {c.supply_spoons_status}</div>
                        <div>G: {c.supply_napkins_status}</div>
                        {(c.cups_tasting !== null || c.tubes_requeijao_used !== null || c.tubes_cheddar_used !== null) && (
                          <div className="text-slate-500 pt-0.5">
                            Copos: {c.cups_tasting ?? '-'} | Req: {c.tubes_requeijao_used ?? '-'} | Ched: {c.tubes_cheddar_used ?? '-'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right whitespace-nowrap">
                        <span className="font-bold text-slate-800">
                          {c.daily_rate !== null && c.daily_rate !== undefined
                            ? formatCurrency(c.daily_rate)
                            : 'Não inf.'}
                        </span>
                      </td>
                      <td className="px-4 py-4 space-y-1.5">
                        <div className="text-[11px]">{c.photos.length} foto(s)</div>
                        <div className="flex flex-wrap gap-1">
                          {c.possible_duplicate && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> Duplicidade
                            </span>
                          )}
                          {c.has_critical_alert && (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[10px]">
                              Crítico
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditClosing(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 font-bold text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" /> Editar / Fotos
                        </button>
                        <button
                          type="button"
                          onClick={() => setClosingToDelete(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 font-bold text-[11px] transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Excluir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== AUDITORIA ==================== */}
      {subTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 text-slate-700 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Data / Hora</th>
                  <th className="px-4 py-3.5">Administrador</th>
                  <th className="px-4 py-3.5">Ação</th>
                  <th className="px-4 py-3.5">Entidade</th>
                  <th className="px-4 py-3.5">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma alteração administrativa registrada ainda.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="even:bg-slate-50/60 hover:bg-blue-50/40 transition">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {formatDateTimeBR(log.created_at)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold">{log.admin_email}</td>
                      <td className="px-4 py-3.5 font-bold text-blue-900">{log.action}</td>
                      <td className="px-4 py-3.5">{log.entity_type}</td>
                      <td className="px-4 py-3.5 text-[11px] text-slate-600 font-mono">
                        {log.details ? JSON.stringify(log.details) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {closingToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => !saving && setClosingToDelete(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Excluir fechamento?
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Esta ação é permanente e também removerá todas as fotos vinculadas a este registro.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1 text-slate-700">
                <p className="truncate">
                  <strong>Demonstradora:</strong> {closingToDelete.promoter?.name || '-'}
                </p>
                <p className="truncate">
                  <strong>Loja:</strong> {closingToDelete.store?.name || '-'}
                </p>
                <p>
                  <strong>Data:</strong> {formatDateBR(closingToDelete.action_date)} •{' '}
                  <strong>Vendas:</strong> {closingToDelete.total_units_sold} un.
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setClosingToDelete(null)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmDeleteClosing}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{saving ? 'Excluindo...' : 'Sim, excluir permanentemente'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Edição e Fotos do Fechamento */}
      {editingClosing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border">
            <div className="sticky top-0 bg-blue-950 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">
                  Fechamento — {editingClosing.promoter?.name}
                </h3>
                <span className="text-xs text-blue-200">
                  {editingClosing.store?.name} • {formatDateBR(editingClosing.action_date)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingClosing(null)}
                className="p-2 rounded-xl bg-blue-900 hover:bg-blue-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Status na gôndola
                </label>
                <select
                  value={editGondola}
                  onChange={(e) => setEditGondola(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {GONDOLA_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Status dos insumos
                </label>
                <select
                  value={editSupplies}
                  onChange={(e) => setEditSupplies(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {PDV_SUPPLIES_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Valor da Diária da Demonstradora (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editDailyRate}
                  onChange={(e) => setEditDailyRate(e.target.value)}
                  placeholder="Ex: 150.00 (opcional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Observações gerais
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {editingClosing.photos.length > 0 && (
                <div>
                  <span className="block text-xs font-bold uppercase text-slate-700 mb-2">
                    Fotos anexadas ({editingClosing.photos.length})
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {editingClosing.photos.map((ph) =>
                      ph.signed_url ? (
                        <a
                          key={ph.id}
                          href={ph.signed_url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl overflow-hidden border block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ph.signed_url}
                            alt={ph.caption || 'Foto'}
                            className="w-full h-32 object-cover"
                          />
                          <span className="text-[10px] block px-2 py-1 bg-slate-50 truncate">
                            {ph.caption || ph.photo_type}
                          </span>
                        </a>
                      ) : null
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingClosing(null)}
                  className="px-4 py-2 rounded-xl border text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveClosing}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-800 text-white text-xs font-bold"
                >
                  <Save className="w-4 h-4" /> Salvar Alterações
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
