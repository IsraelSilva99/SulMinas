'use client';

import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, Printer } from 'lucide-react';
import type { Closing, GlobalFilters, Product, Promoter } from '@/types/database';
import {
  buildCompetitorComparisons,
  computeOverviewMetrics,
  getClosingUnits,
} from '@/lib/analytics';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatNumber,
  formatPercent,
} from '@/lib/format';

interface ReportsTabProps {
  closings: Closing[];
  products: Product[];
  promoters: Promoter[];
  filters: GlobalFilters;
}

export function ReportsTab({ closings, products, promoters, filters }: ReportsTabProps) {
  const [exporting, setExporting] = useState(false);

  const metrics = useMemo(
    () => computeOverviewMetrics(closings, products, filters.productId),
    [closings, products, filters.productId]
  );

  const competitors = useMemo(
    () => buildCompetitorComparisons(closings, products),
    [closings, products]
  );

  const promoterSummary = useMemo(() => {
    return promoters
      .map((p) => {
        const list = closings.filter((c) => c.promoter_id === p.id);
        const totalUnits = list.reduce((acc, c) => acc + getClosingUnits(c, filters.productId), 0);
        const totalHours = list.reduce((acc, c) => acc + (Number(c.duration_hours) || 0), 0);
        return {
          Demonstradora: p.name,
          Acoes: list.length,
          Total_Unidades_Informadas: list.length > 0 ? totalUnits : 'Sem dados',
          Media_Por_Acao:
            list.length > 0 ? Number((totalUnits / list.length).toFixed(2)) : 'Sem dados',
          Media_Por_Hora:
            totalHours > 0 ? Number((totalUnits / totalHours).toFixed(2)) : 'Sem dados',
        };
      })
      .sort(
        (a, b) => Number(b.Total_Unidades_Informadas || 0) - Number(a.Total_Unidades_Informadas || 0)
      );
  }, [closings, promoters, filters.productId]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Sistema de Trade Marketing SulMinas';
      wb.created = new Date();

      const addStyledSheet = (
        name: string,
        rows: Array<Record<string, string | number | null | undefined>>
      ) => {
        const sheet = wb.addWorksheet(name);
        if (rows.length === 0) {
          sheet.addRow(['Sem dados para o filtro selecionado']);
          return;
        }
        const headers = Object.keys(rows[0]);
        sheet.columns = headers.map((h) => ({
          header: h,
          key: h,
          width: Math.max(16, h.length + 4),
        }));

        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF0F2759' },
        };

        rows.forEach((row) => sheet.addRow(row));
      };

      // Aba 1: Resumo Geral
      addStyledSheet('Resumo Geral', [
        {
          Indicador: 'Período Filtrado',
          Valor: `${filters.startDate || 'Início'} até ${filters.endDate || 'Hoje'}`,
        },
        { Indicador: 'Total de Ações Realizadas', Valor: metrics.totalActions },
        { Indicador: 'Demonstradoras Participantes', Valor: metrics.participatingPromoters },
        { Indicador: 'Lojas Atendidas', Valor: metrics.attendedStores },
        {
          Indicador: 'Total de Unidades Vendidas (Informadas)',
          Valor: metrics.totalUnitsSold ?? 'Sem dados',
        },
        {
          Indicador: 'Média de Vendas por Ação',
          Valor:
            metrics.avgPerAction !== null ? Number(metrics.avgPerAction.toFixed(2)) : 'Sem dados',
        },
        {
          Indicador: 'Média de Vendas por Hora',
          Valor: metrics.avgPerHour !== null ? Number(metrics.avgPerHour.toFixed(2)) : 'Sem dados',
        },
        {
          Indicador: 'Clientes que Experimentaram',
          Valor: metrics.totalClientsTasted ?? 'Sem dados',
        },
        {
          Indicador: 'Taxa de Conversão (%)',
          Valor:
            metrics.conversionRate !== null
              ? Number(metrics.conversionRate.toFixed(2))
              : 'Sem dados',
        },
        { Indicador: 'Ocorrências de Ruptura', Valor: metrics.ruptureCount },
      ]);

      // Aba 2: Fechamentos Individuais
      const productMap = new Map(products.map((p) => [p.id, p.name]));
      const closingsRows = closings.map((c) => {
        const base: Record<string, string | number | null> = {
          ID: c.id,
          Data_Acao: formatDateBR(c.action_date),
          Enviado_Em: formatDateTimeBR(c.submitted_at),
          Demonstradora: c.promoter?.name || '',
          Rede: c.store?.chains?.name || '',
          Loja: c.store?.name || '',
          Entrada: c.entry_time.slice(0, 5),
          Saida: c.exit_time.slice(0, 5),
          Horas: Number(c.duration_hours),
          Atraso_Liberacao: c.store_release_delay ? 'Sim' : 'Não',
          Motivo_Atraso: c.store_release_delay_reason || '',
          Total_Unidades_Vendidas: c.total_units_sold,
          Copos_Degustacao: c.cups_tasting ?? '',
          Copos_Perdidos: c.cups_lost ?? '',
          Motivos_Perdas: (c.loss_reasons || []).join(', '),
          Clientes_Experimentaram: c.clients_tasted ?? '',
          Clientes_Compraram: c.clients_bought_after_tasting ?? '',
          Comentarios_Consumidor: (c.consumer_comments || []).join('; '),
          Status_Gondola: c.gondola_status,
          Status_Insumos: c.pdv_supplies_status,
          Solicitacao_Reposicao: c.restock_request || '',
          Observacoes_Gerais: c.general_notes || '',
          Possivel_Duplicidade: c.possible_duplicate ? 'Sim' : 'Não',
        };

        c.product_sales.forEach((ps) => {
          const pName = productMap.get(ps.product_id) || ps.product_id;
          base[`${pName} - Trabalhado`] = ps.worked ? 'Sim' : 'Não';
          base[`${pName} - Qtd`] = ps.worked ? (ps.quantity_sold ?? '') : 'Não trabalhado';
          base[`${pName} - Preco R$`] = ps.worked ? (ps.store_price ?? '') : '';
        });

        return base;
      });
      addStyledSheet('Fechamentos Individuais', closingsRows);

      // Aba 3: Ranking Demonstradoras
      addStyledSheet('Ranking Demonstradoras', promoterSummary);

      // Aba 4: Vendas por Produto
      const productRows = metrics.productTotals.map((pt) => ({
        Produto: pt.productName,
        Acoes_Trabalhadas: pt.workedActionsCount,
        Total_Vendido_Un: pt.totalSold,
        Participacao_Pct:
          pt.sharePercent !== null ? Number(pt.sharePercent.toFixed(2)) : 'Sem dados',
        Media_Por_Acao:
          pt.avgPerAction !== null ? Number(pt.avgPerAction.toFixed(2)) : 'Sem dados',
        Media_Por_Hora: pt.avgPerHour !== null ? Number(pt.avgPerHour.toFixed(2)) : 'Sem dados',
        Preco_Medio_RS: pt.avgPrice !== null ? Number(pt.avgPrice.toFixed(2)) : 'Sem dados',
      }));
      addStyledSheet('Vendas por Produto', productRows);

      // Aba 5: Concorrência
      const compRows = competitors.map((r) => ({
        Data: formatDateBR(r.actionDate),
        Rede: r.chainName,
        Loja: r.storeName,
        Marca_Concorrente: r.competitorBrand,
        Produto_Concorrente: r.competitorProduct,
        Gramatura_g: r.competitorWeightGrams ?? '',
        Preco_Concorrente_RS: r.competitorPrice ?? '',
        Preco_Roseli_RS: r.roseliPrice ?? '',
        Diferenca_RS:
          r.priceDiffReais !== null ? Number(r.priceDiffReais.toFixed(2)) : 'Não equival.',
        Diferenca_Pct:
          r.priceDiffPercent !== null ? Number(r.priceDiffPercent.toFixed(2)) : 'Não equival.',
        Promocao: r.onPromotion || '',
        Exposicao: r.exposure || '',
      }));
      addStyledSheet('Concorrencia', compRows);

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio-trade-marketing-sulminas-${new Date().toISOString().split('T')[0]}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-base font-extrabold text-blue-950">
            Central de Relatórios e Exportação
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Os relatórios abaixo refletem exatamente os filtros globais selecionados no topo (
            {closings.length} fechamento(s)).
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold shadow disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Exportar Excel Completo (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-950 hover:bg-slate-900 text-white text-xs font-bold shadow"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / Salvar PDF</span>
          </button>
        </div>
      </div>

      {/* Prévia Executiva */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
        <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] uppercase tracking-wider font-extrabold text-blue-700">
              SulMinas Alimentos • Relatório Gerencial de Trade Marketing
            </span>
            <h3 className="text-xl font-extrabold text-blue-950 mt-0.5">
              Consolidado de Vendas Informadas pelas Demonstradoras
            </h3>
          </div>
          <div className="text-xs text-slate-500 text-right">
            <div>
              <strong>Período:</strong>{' '}
              {filters.startDate ? formatDateBR(filters.startDate) : 'Início'} a{' '}
              {filters.endDate ? formatDateBR(filters.endDate) : 'Hoje'}
            </div>
            <div>
              <strong>Gerado em:</strong> {formatDateTimeBR(new Date().toISOString())}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border p-3">
            <span className="text-slate-500 font-bold uppercase text-[10px]">Total de Ações</span>
            <div className="text-lg font-extrabold text-blue-950">{metrics.totalActions}</div>
          </div>
          <div className="rounded-xl bg-slate-50 border p-3">
            <span className="text-slate-500 font-bold uppercase text-[10px]">Unidades Vendidas</span>
            <div className="text-lg font-extrabold text-blue-800">
              {metrics.totalUnitsSold !== null
                ? `${formatNumber(metrics.totalUnitsSold)} un.`
                : 'Sem dados'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border p-3">
            <span className="text-slate-500 font-bold uppercase text-[10px]">Média / Hora</span>
            <div className="text-lg font-extrabold text-blue-950">
              {metrics.avgPerHour !== null
                ? `${formatNumber(metrics.avgPerHour, 2)} un/h`
                : 'Sem dados'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border p-3">
            <span className="text-slate-500 font-bold uppercase text-[10px]">
              Taxa de Conversão
            </span>
            <div className="text-lg font-extrabold text-blue-950">
              {formatPercent(metrics.conversionRate)}
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold uppercase text-blue-950 mb-2">
            Vendas por Produto
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2 border-b">Produto</th>
                  <th className="px-3 py-2 border-b text-right">Ações</th>
                  <th className="px-3 py-2 border-b text-right">Unidades</th>
                  <th className="px-3 py-2 border-b text-right">Part. %</th>
                  <th className="px-3 py-2 border-b text-right">Preço Médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.productTotals.map((pt) => (
                  <tr key={pt.productId}>
                    <td className="px-3 py-2 font-bold text-blue-950">{pt.productName}</td>
                    <td className="px-3 py-2 text-right">{pt.workedActionsCount}</td>
                    <td className="px-3 py-2 text-right font-bold">{formatNumber(pt.totalSold)}</td>
                    <td className="px-3 py-2 text-right">{formatPercent(pt.sharePercent)}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(pt.avgPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold uppercase text-blue-950 mb-2">
            Desempenho por Demonstradora
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2 border-b">Demonstradora</th>
                  <th className="px-3 py-2 border-b text-right">Ações</th>
                  <th className="px-3 py-2 border-b text-right">Total Vendido</th>
                  <th className="px-3 py-2 border-b text-right">Média / Ação</th>
                  <th className="px-3 py-2 border-b text-right">Média / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promoterSummary.map((r) => (
                  <tr key={r.Demonstradora}>
                    <td className="px-3 py-2 font-bold text-blue-950">{r.Demonstradora}</td>
                    <td className="px-3 py-2 text-right">{r.Acoes}</td>
                    <td className="px-3 py-2 text-right font-bold">
                      {r.Total_Unidades_Informadas}
                    </td>
                    <td className="px-3 py-2 text-right">{r.Media_Por_Acao}</td>
                    <td className="px-3 py-2 text-right">{r.Media_Por_Hora}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
