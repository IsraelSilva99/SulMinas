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
  calcBoxes,
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatNumber,
  formatPercent,
  getEffectiveUnitsPerBox,
} from '@/lib/format';

interface ReportsTabProps {
  closings: Closing[];
  products: Product[];
  promoters: Promoter[];
  filters: GlobalFilters;
}

function excelColLetter(colIndex1Based: number): string {
  let letter = '';
  let n = colIndex1Based;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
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
        const rated = list.filter((c) => c.daily_rate !== null && c.daily_rate !== undefined);
        const totalDailyValue =
          rated.length > 0 ? rated.reduce((acc, c) => acc + Number(c.daily_rate || 0), 0) : null;

        return {
          name: p.name,
          diarias: list.length,
          totalHours: Number(totalHours.toFixed(2)),
          totalUnits,
          avgPerAction: list.length > 0 ? totalUnits / list.length : null,
          avgPerHour: totalHours > 0 ? totalUnits / totalHours : null,
          totalDailyValue,
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [closings, promoters, filters.productId]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Sistema de Trade Marketing SulMinas';
      wb.created = new Date();

      const styleHeader = (sheet: import('exceljs').Worksheet) => {
        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF0F2759' },
        };
      };

      const styleTotalRow = (row: import('exceljs').Row) => {
        row.font = { bold: true, color: { argb: 'FF0F2759' } };
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDBEAFE' },
        };
      };

      // ======================================================================
      // ABA 1: RESUMO GERAL
      // ======================================================================
      const resumoSheet = wb.addWorksheet('Resumo Geral');
      resumoSheet.columns = [
        { header: 'Indicador', key: 'ind', width: 42 },
        { header: 'Valor', key: 'val', width: 24 },
      ];
      styleHeader(resumoSheet);

      const totalHoursAll = closings.reduce((acc, c) => acc + (Number(c.duration_hours) || 0), 0);
      const totalDailyValueAll = closings.reduce((acc, c) => acc + (Number(c.daily_rate) || 0), 0);

      resumoSheet.addRows([
        {
          ind: 'Período Filtrado',
          val: `${filters.startDate || 'Início'} até ${filters.endDate || 'Hoje'}`,
        },
        { ind: 'Total de Ações / Diárias', val: metrics.totalActions },
        { ind: 'Demonstradoras Participantes', val: metrics.participatingPromoters },
        { ind: 'Lojas Atendidas', val: metrics.attendedStores },
        { ind: 'Total de Horas Trabalhadas', val: Number(totalHoursAll.toFixed(2)) },
        { ind: 'Valor Total de Diárias (R$)', val: Number(totalDailyValueAll.toFixed(2)) },
        {
          ind: 'Total de Unidades Vendidas (Informadas)',
          val: metrics.totalUnitsSold ?? 'Sem dados',
        },
        {
          ind: 'Média de Vendas por Ação',
          val:
            metrics.avgPerAction !== null ? Number(metrics.avgPerAction.toFixed(2)) : 'Sem dados',
        },
        {
          ind: 'Média de Vendas por Hora',
          val: metrics.avgPerHour !== null ? Number(metrics.avgPerHour.toFixed(2)) : 'Sem dados',
        },
        { ind: 'Clientes que Experimentaram', val: metrics.totalClientsTasted ?? 'Sem dados' },
        {
          ind: 'Taxa de Conversão (%)',
          val:
            metrics.conversionRate !== null
              ? Number(metrics.conversionRate.toFixed(2))
              : 'Sem dados',
        },
        { ind: 'Ocorrências de Ruptura', val: metrics.ruptureCount },
      ]);

      // ======================================================================
      // ABA 2: VENDAS POR PRODUTO (COM CAIXAS E FÓRMULAS NATIVAS)
      // ======================================================================
      const prodSheet = wb.addWorksheet('Vendas por Produto');
      prodSheet.columns = [
        { header: 'Produto', key: 'name', width: 32 },
        { header: 'Gramatura (g)', key: 'weight', width: 15 },
        { header: 'Un. por Caixa', key: 'upb', width: 15 },
        { header: 'Ações Trabalhadas', key: 'actions', width: 18 },
        { header: 'Total Vendido (un.)', key: 'units', width: 20 },
        { header: 'Total em Caixas (Fórmula)', key: 'boxes', width: 24 },
        { header: 'Participação % (Fórmula)', key: 'share', width: 24 },
        { header: 'Média / Ação (Fórmula)', key: 'avgAct', width: 22 },
        { header: 'Preço Médio (R$)', key: 'price', width: 18 },
      ];
      styleHeader(prodSheet);

      const prodStartRow = 2;
      const prodEndRow = prodStartRow + metrics.productTotals.length - 1;
      const prodTotalRowIdx = prodEndRow + 1;

      metrics.productTotals.forEach((pt, idx) => {
        const r = prodStartRow + idx;
        const prodObj = products.find((p) => p.id === pt.productId);
        const upb = getEffectiveUnitsPerBox(prodObj?.units_per_box, prodObj?.weight_grams);

        const row = prodSheet.addRow({
          name: pt.productName,
          weight: prodObj?.weight_grams ?? null,
          upb: upb ?? null,
          actions: pt.workedActionsCount,
          units: pt.totalSold,
          boxes: {
            formula: `IF(C${r}>0, E${r}/C${r}, 0)`,
            result: upb ? Number((pt.totalSold / upb).toFixed(2)) : 0,
          },
          share: {
            formula: `IF(E${prodTotalRowIdx}>0, E${r}/E${prodTotalRowIdx}, 0)`,
            result: pt.sharePercent !== null ? pt.sharePercent / 100 : 0,
          },
          avgAct: {
            formula: `IF(D${r}>0, E${r}/D${r}, 0)`,
            result: pt.avgPerAction !== null ? Number(pt.avgPerAction.toFixed(2)) : 0,
          },
          price: pt.avgPrice !== null ? Number(pt.avgPrice.toFixed(2)) : null,
        });

        row.getCell('boxes').numFmt = '#,##0.00';
        row.getCell('share').numFmt = '0.0%';
        row.getCell('avgAct').numFmt = '#,##0.00';
        row.getCell('price').numFmt = 'R$ #,##0.00';
      });

      if (metrics.productTotals.length > 0) {
        const totalRow = prodSheet.addRow({
          name: 'TOTAL GERAL',
          weight: '',
          upb: '',
          actions: { formula: `SUM(D${prodStartRow}:D${prodEndRow})` },
          units: { formula: `SUM(E${prodStartRow}:E${prodEndRow})` },
          boxes: { formula: `SUM(F${prodStartRow}:F${prodEndRow})` },
          share: { formula: `SUM(G${prodStartRow}:G${prodEndRow})` },
          avgAct: { formula: `IF(D${prodTotalRowIdx}>0, E${prodTotalRowIdx}/D${prodTotalRowIdx}, 0)` },
          price: '',
        });
        styleTotalRow(totalRow);
        totalRow.getCell('boxes').numFmt = '#,##0.00';
        totalRow.getCell('share').numFmt = '0.0%';
        totalRow.getCell('avgAct').numFmt = '#,##0.00';
      }

      // ======================================================================
      // ABA 3: DEMONSTRADORAS (DIÁRIAS, HORAS, VALORES E FÓRMULAS)
      // ======================================================================
      const promSheet = wb.addWorksheet('Demonstradoras');
      promSheet.columns = [
        { header: 'Demonstradora', key: 'name', width: 28 },
        { header: 'Diárias (Ações)', key: 'diarias', width: 16 },
        { header: 'Horas Trabalhadas', key: 'hours', width: 18 },
        { header: 'Total Vendido (un.)', key: 'units', width: 20 },
        { header: 'Média / Ação (Fórmula)', key: 'avgAct', width: 22 },
        { header: 'Média / Hora (Fórmula)', key: 'avgHour', width: 22 },
        { header: 'Valor Total Diárias (R$)', key: 'dailyVal', width: 24 },
        { header: 'Custo / Un. Vendida (Fórmula)', key: 'costUnit', width: 26 },
      ];
      styleHeader(promSheet);

      const promStartRow = 2;
      const promEndRow = promStartRow + promoterSummary.length - 1;

      promoterSummary.forEach((p, idx) => {
        const r = promStartRow + idx;
        const row = promSheet.addRow({
          name: p.name,
          diarias: p.diarias,
          hours: p.totalHours,
          units: p.totalUnits,
          avgAct: { formula: `IF(B${r}>0, D${r}/B${r}, 0)` },
          avgHour: { formula: `IF(C${r}>0, D${r}/C${r}, 0)` },
          dailyVal: p.totalDailyValue ?? 0,
          costUnit: { formula: `IF(D${r}>0, G${r}/D${r}, 0)` },
        });
        row.getCell('hours').numFmt = '#,##0.00';
        row.getCell('avgAct').numFmt = '#,##0.00';
        row.getCell('avgHour').numFmt = '#,##0.00';
        row.getCell('dailyVal').numFmt = 'R$ #,##0.00';
        row.getCell('costUnit').numFmt = 'R$ #,##0.00';
      });

      if (promoterSummary.length > 0) {
        const totRowIdx = promEndRow + 1;
        const totRow = promSheet.addRow({
          name: 'TOTAL GERAL',
          diarias: { formula: `SUM(B${promStartRow}:B${promEndRow})` },
          hours: { formula: `SUM(C${promStartRow}:C${promEndRow})` },
          units: { formula: `SUM(D${promStartRow}:D${promEndRow})` },
          avgAct: { formula: `IF(B${totRowIdx}>0, D${totRowIdx}/B${totRowIdx}, 0)` },
          avgHour: { formula: `IF(C${totRowIdx}>0, D${totRowIdx}/C${totRowIdx}, 0)` },
          dailyVal: { formula: `SUM(G${promStartRow}:G${promEndRow})` },
          costUnit: { formula: `IF(D${totRowIdx}>0, G${totRowIdx}/D${totRowIdx}, 0)` },
        });
        styleTotalRow(totRow);
        totRow.getCell('hours').numFmt = '#,##0.00';
        totRow.getCell('avgAct').numFmt = '#,##0.00';
        totRow.getCell('avgHour').numFmt = '#,##0.00';
        totRow.getCell('dailyVal').numFmt = 'R$ #,##0.00';
        totRow.getCell('costUnit').numFmt = 'R$ #,##0.00';
      }

      // ======================================================================
      // ABA 4: FECHAMENTOS INDIVIDUAIS (PRODUTOS, SAÍDA, ESTOQUE, INSUMOS, CAIXAS)
      // ======================================================================
      const closingsSheet = wb.addWorksheet('Fechamentos Individuais');
      const baseColumns: Array<{ header: string; key: string; width: number }> = [
        { header: 'Data Ação', key: 'actionDate', width: 13 },
        { header: 'Demonstradora', key: 'promoter', width: 24 },
        { header: 'Rede', key: 'chain', width: 15 },
        { header: 'Loja', key: 'store', width: 28 },
        { header: 'Entrada', key: 'entry', width: 10 },
        { header: 'Saída', key: 'exit', width: 10 },
        { header: 'Horas Trab.', key: 'hours', width: 13 },
        { header: 'Valor Diária (R$)', key: 'dailyRate', width: 17 },
        { header: 'Produtos Trabalhados', key: 'workedList', width: 34 },
        { header: 'Total Saída (un.)', key: 'totalUnits', width: 17 },
        { header: 'Total Caixas', key: 'totalBoxes', width: 15 },
        { header: 'Insumos (Status & Consumo)', key: 'supplies', width: 36 },
        { header: 'Status Gôndola', key: 'gondola', width: 28 },
        { header: 'Experimentaram', key: 'tasted', width: 15 },
        { header: 'Compraram', key: 'bought', width: 13 },
        { header: 'Conversão % (Fórmula)', key: 'conv', width: 20 },
      ];

      // Colunas dinâmicas por produto (Saída un., Caixas, Est. Ini, Est. Fim, Preço)
      products.forEach((p, i) => {
        baseColumns.push(
          { header: `${p.name} - Saída (un.)`, key: `p_${i}_qty`, width: 22 },
          { header: `${p.name} - Caixas`, key: `p_${i}_boxes`, width: 18 },
          { header: `${p.name} - Est. Inicial`, key: `p_${i}_ini`, width: 18 },
          { header: `${p.name} - Est. Final`, key: `p_${i}_fin`, width: 18 },
          { header: `${p.name} - Preço (R$)`, key: `p_${i}_price`, width: 18 }
        );
      });

      closingsSheet.columns = baseColumns;
      styleHeader(closingsSheet);

      if (closings.length === 0) {
        closingsSheet.addRow({ actionDate: 'Sem fechamentos para o filtro selecionado' });
      } else {
        const cStart = 2;
        const cEnd = cStart + closings.length - 1;

        closings.forEach((c, idx) => {
          const r = cStart + idx;
          const workedNames: string[] = [];
          let rowBoxesTotal = 0;

          const rowObj: Record<string, unknown> = {
            actionDate: formatDateBR(c.action_date),
            promoter: c.promoter?.name || '',
            chain: c.store?.chains?.name || '',
            store: c.store?.name || '',
            entry: c.entry_time.slice(0, 5),
            exit: c.exit_time.slice(0, 5),
            hours: Number(c.duration_hours) || 0,
            dailyRate: c.daily_rate !== null && c.daily_rate !== undefined ? Number(c.daily_rate) : 0,
            totalUnits: c.total_units_sold,
            supplies: `${c.pdv_supplies_status} | T:${c.supply_toasts_status} | C:${c.supply_spoons_status} | G:${c.supply_napkins_status} | Copos:${c.cups_tasting ?? '-'}`,
            gondola: c.gondola_status,
            tasted: c.clients_tasted ?? 0,
            bought: c.clients_bought_after_tasting ?? 0,
            conv: { formula: `IF(N${r}>0, O${r}/N${r}, 0)` },
          };

          products.forEach((p, i) => {
            const ps = c.product_sales.find((s) => s.product_id === p.id);
            const upb = getEffectiveUnitsPerBox(p.units_per_box, p.weight_grams);
            if (ps && ps.worked) {
              workedNames.push(`${p.name} (${ps.quantity_sold ?? 0} un.)`);
              const qty = ps.quantity_sold ?? 0;
              const qtyColIdx = 17 + i * 5;
              const qtyColLetter = excelColLetter(qtyColIdx);
              rowObj[`p_${i}_qty`] = qty;
              if (upb) {
                const bx = qty / upb;
                rowBoxesTotal += bx;
                rowObj[`p_${i}_boxes`] = { formula: `${qtyColLetter}${r}/${upb}`, result: Number(bx.toFixed(2)) };
              } else {
                rowObj[`p_${i}_boxes`] = null;
              }
              rowObj[`p_${i}_ini`] = ps.initial_stock ?? null;
              rowObj[`p_${i}_fin`] = ps.final_stock ?? null;
              rowObj[`p_${i}_price`] = ps.store_price ?? null;
            } else {
              rowObj[`p_${i}_qty`] = 0;
              rowObj[`p_${i}_boxes`] = 0;
              rowObj[`p_${i}_ini`] = null;
              rowObj[`p_${i}_fin`] = null;
              rowObj[`p_${i}_price`] = null;
            }
          });

          rowObj.workedList = workedNames.length > 0 ? workedNames.join(' | ') : 'Nenhum';
          rowObj.totalBoxes = Number(rowBoxesTotal.toFixed(2));

          const row = closingsSheet.addRow(rowObj);
          row.getCell('dailyRate').numFmt = 'R$ #,##0.00';
          row.getCell('totalBoxes').numFmt = '#,##0.00';
          row.getCell('conv').numFmt = '0.0%';
          products.forEach((_, i) => {
            row.getCell(`p_${i}_boxes`).numFmt = '#,##0.00';
            row.getCell(`p_${i}_price`).numFmt = 'R$ #,##0.00';
          });
        });

        const totRowObj: Record<string, unknown> = {
          actionDate: 'TOTAL GERAL',
          hours: { formula: `SUM(G${cStart}:G${cEnd})` },
          dailyRate: { formula: `SUM(H${cStart}:H${cEnd})` },
          totalUnits: { formula: `SUM(J${cStart}:J${cEnd})` },
          totalBoxes: { formula: `SUM(K${cStart}:K${cEnd})` },
          tasted: { formula: `SUM(N${cStart}:N${cEnd})` },
          bought: { formula: `SUM(O${cStart}:O${cEnd})` },
          conv: { formula: `IF(N${cEnd + 1}>0, O${cEnd + 1}/N${cEnd + 1}, 0)` },
        };

        products.forEach((_, i) => {
          const qtyCol = excelColLetter(17 + i * 5);
          const boxCol = excelColLetter(18 + i * 5);
          totRowObj[`p_${i}_qty`] = { formula: `SUM(${qtyCol}${cStart}:${qtyCol}${cEnd})` };
          totRowObj[`p_${i}_boxes`] = { formula: `SUM(${boxCol}${cStart}:${boxCol}${cEnd})` };
        });

        const totRow = closingsSheet.addRow(totRowObj);
        styleTotalRow(totRow);
        totRow.getCell('dailyRate').numFmt = 'R$ #,##0.00';
        totRow.getCell('totalBoxes').numFmt = '#,##0.00';
        totRow.getCell('conv').numFmt = '0.0%';
      }

      // ======================================================================
      // ABA 5: CONCORRÊNCIA
      // ======================================================================
      const compSheet = wb.addWorksheet('Concorrencia');
      compSheet.columns = [
        { header: 'Data', key: 'date', width: 13 },
        { header: 'Rede', key: 'chain', width: 15 },
        { header: 'Loja', key: 'store', width: 26 },
        { header: 'Marca Concorrente', key: 'brand', width: 20 },
        { header: 'Produto Concorrente', key: 'product', width: 26 },
        { header: 'Gramatura (g)', key: 'weight', width: 15 },
        { header: 'Preço Concorrente (R$)', key: 'compPrice', width: 22 },
        { header: 'Preço Roseli (R$)', key: 'roseliPrice', width: 18 },
        { header: 'Diferença (R$)', key: 'diffR', width: 16 },
        { header: 'Diferença (%)', key: 'diffP', width: 15 },
        { header: 'Promoção', key: 'promo', width: 15 },
        { header: 'Exposição', key: 'expo', width: 24 },
      ];
      styleHeader(compSheet);

      if (competitors.length === 0) {
        compSheet.addRow({ date: 'Sem registros de concorrência' });
      } else {
        competitors.forEach((r) => {
          const row = compSheet.addRow({
            date: formatDateBR(r.actionDate),
            chain: r.chainName,
            store: r.storeName,
            brand: r.competitorBrand,
            product: r.competitorProduct,
            weight: r.competitorWeightGrams ?? '',
            compPrice: r.competitorPrice ?? null,
            roseliPrice: r.roseliPrice ?? null,
            diffR: r.priceDiffReais !== null ? Number(r.priceDiffReais.toFixed(2)) : 'Não equival.',
            diffP: r.priceDiffPercent !== null ? Number(r.priceDiffPercent.toFixed(2)) : 'Não equival.',
            promo: r.onPromotion || '',
            expo: r.exposure || '',
          });
          row.getCell('compPrice').numFmt = 'R$ #,##0.00';
          row.getCell('roseliPrice').numFmt = 'R$ #,##0.00';
        });
      }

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
            Excel com <strong>fórmulas nativas (SOMA, médias, conversão e caixas)</strong>, estoque inicial/final, insumos, horas e diárias ({closings.length} fechamento(s)).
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
            <span>Exportar Excel com Fórmulas (.xlsx)</span>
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
            <span className="text-slate-500 font-bold uppercase text-[10px]">Total de Diárias / Ações</span>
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
            <span className="text-slate-500 font-bold uppercase text-[10px]">Horas Trabalhadas</span>
            <div className="text-lg font-extrabold text-blue-950">
              {metrics.totalHours > 0 ? `${formatNumber(metrics.totalHours, 1)}h` : 'Sem dados'}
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
            Vendas por Produto (Unidades e Caixas)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2 border-b">Produto</th>
                  <th className="px-3 py-2 border-b text-right">Ações</th>
                  <th className="px-3 py-2 border-b text-right">Unidades</th>
                  <th className="px-3 py-2 border-b text-right">Caixas</th>
                  <th className="px-3 py-2 border-b text-right">Part. %</th>
                  <th className="px-3 py-2 border-b text-right">Preço Médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.productTotals.map((pt) => {
                  const prodObj = products.find((p) => p.id === pt.productId);
                  const upb = getEffectiveUnitsPerBox(prodObj?.units_per_box, prodObj?.weight_grams);
                  const boxes = pt.workedActionsCount > 0 ? calcBoxes(pt.totalSold, upb) : null;
                  return (
                    <tr key={pt.productId}>
                      <td className="px-3 py-2 font-bold text-blue-950">{pt.productName}</td>
                      <td className="px-3 py-2 text-right">{pt.workedActionsCount}</td>
                      <td className="px-3 py-2 text-right font-bold">{formatNumber(pt.totalSold)}</td>
                      <td className="px-3 py-2 text-right font-bold text-blue-800">
                        {boxes !== null ? `${formatNumber(boxes, 2)} cx` : 'Sem dados'}
                      </td>
                      <td className="px-3 py-2 text-right">{formatPercent(pt.sharePercent)}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(pt.avgPrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-extrabold uppercase text-blue-950 mb-2">
            Desempenho, Diárias e Horas por Demonstradora
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2 border-b">Demonstradora</th>
                  <th className="px-3 py-2 border-b text-right">Diárias</th>
                  <th className="px-3 py-2 border-b text-right">Horas</th>
                  <th className="px-3 py-2 border-b text-right">Valor Diárias</th>
                  <th className="px-3 py-2 border-b text-right">Total Vendido</th>
                  <th className="px-3 py-2 border-b text-right">Média / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promoterSummary.map((r) => (
                  <tr key={r.name}>
                    <td className="px-3 py-2 font-bold text-blue-950">{r.name}</td>
                    <td className="px-3 py-2 text-right">{r.diarias}</td>
                    <td className="px-3 py-2 text-right">
                      {r.totalHours > 0 ? `${formatNumber(r.totalHours, 1)}h` : 'Sem dados'}
                    </td>
                    <td className="px-3 py-2 text-right">{formatCurrency(r.totalDailyValue)}</td>
                    <td className="px-3 py-2 text-right font-bold">
                      {r.diarias > 0 ? `${formatNumber(r.totalUnits)} un.` : 'Sem dados'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {r.avgPerHour !== null ? `${formatNumber(r.avgPerHour, 2)} un/h` : 'Sem dados'}
                    </td>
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
