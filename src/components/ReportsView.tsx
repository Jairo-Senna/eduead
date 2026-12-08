import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  DateRange,
  PeriodPreset,
  StudentEnrollment,
  UserProfile,
} from '../types/domain';
import {
  commissionStatusLabel,
  exportCSV,
  formatBRL,
  formatDateBR,
  isWithinDateRange,
  toDate,
} from '../utils/validators';
import { PeriodSelector } from './PeriodSelector';

interface ReportsViewProps {
  currentUser: UserProfile;
  isDirectorOrMaster: boolean;
  students: StudentEnrollment[];
  users: UserProfile[];
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  dateRange: DateRange;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  isDirectorOrMaster,
  students,
  users,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  dateRange,
}) => {
  const [selectedCourseName, setSelectedCourseName] = useState('all');
  const [focusedSellerId, setFocusedSellerId] = useState<string>(
    isDirectorOrMaster ? 'all' : currentUser.uid,
  );

  const uniqueCourseNames = useMemo(
    () =>
      Array.from(new Set(students.map((s) => s.courseName).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR'),
      ),
    [students],
  );

  const periodSales = useMemo(() => {
    return students.filter((s) => {
      if (s.enrollmentStatus === 'cancelada') return false;
      if (!isWithinDateRange(s.createdAt, dateRange)) return false;
      if (selectedCourseName !== 'all' && s.courseName !== selectedCourseName) return false;
      return true;
    });
  }, [students, dateRange, selectedCourseName]);

  // Performance individual por vendedor
  const sellerPerformance = useMemo(() => {
    const userMap = new Map(users.map((u) => [u.uid, u]));
    const perfMap = new Map<
      string,
      {
        sellerId: string;
        sellerName: string;
        count: number;
        revenue: number;
        commissionTotal: number;
        commissionPaid: number;
        commissionPending: number;
        monthlyGoal: number;
      }
    >();

    // Para Diretor/Master, inclui vendedores ativos mesmo com 0 vendas no período
    if (isDirectorOrMaster) {
      for (const u of users) {
        if (u.status === 'ativo') {
          perfMap.set(u.uid, {
            sellerId: u.uid,
            sellerName: u.name,
            count: 0,
            revenue: 0,
            commissionTotal: 0,
            commissionPaid: 0,
            commissionPending: 0,
            monthlyGoal: u.monthlyGoal || 10000,
          });
        }
      }
    }

    for (const s of periodSales) {
      const u = userMap.get(s.sellerId);
      const entry = perfMap.get(s.sellerId) || {
        sellerId: s.sellerId,
        sellerName: s.sellerName,
        count: 0,
        revenue: 0,
        commissionTotal: 0,
        commissionPaid: 0,
        commissionPending: 0,
        monthlyGoal: u?.monthlyGoal || currentUser.monthlyGoal || 10000,
      };
      entry.count += 1;
      entry.revenue += s.coursePrice;
      if (s.commissionStatus !== 'cancelado') {
        entry.commissionTotal += s.commissionAmount;
        if (s.commissionStatus === 'pago') {
          entry.commissionPaid += s.commissionAmount;
        } else {
          entry.commissionPending += s.commissionAmount;
        }
      }
      perfMap.set(s.sellerId, entry);
    }

    return Array.from(perfMap.values()).sort((a, b) => b.revenue - a.revenue);
  }, [periodSales, users, isDirectorOrMaster, currentUser.monthlyGoal]);

  // Dados filtrados para o vendedor focado (ou consolidado se 'all')
  const focusedSales = useMemo(() => {
    if (!isDirectorOrMaster) return periodSales;
    if (focusedSellerId === 'all') return periodSales;
    return periodSales.filter((s) => s.sellerId === focusedSellerId);
  }, [isDirectorOrMaster, focusedSellerId, periodSales]);

  const focusedSellerLabel = useMemo(() => {
    if (!isDirectorOrMaster) return currentUser.name;
    if (focusedSellerId === 'all') return 'Toda a Equipe';
    return (
      sellerPerformance.find((p) => p.sellerId === focusedSellerId)?.sellerName ||
      'Vendedor selecionado'
    );
  }, [isDirectorOrMaster, focusedSellerId, sellerPerformance, currentUser.name]);

  const focusedTotals = useMemo(() => {
    const count = focusedSales.length;
    const revenue = focusedSales.reduce((acc, s) => acc + s.coursePrice, 0);
    const commissionTotal = focusedSales.reduce(
      (acc, s) => (s.commissionStatus !== 'cancelado' ? acc + s.commissionAmount : acc),
      0,
    );
    const commissionPaid = focusedSales.reduce(
      (acc, s) => (s.commissionStatus === 'pago' ? acc + s.commissionAmount : acc),
      0,
    );
    const avgTicket = count > 0 ? revenue / count : 0;
    return { count, revenue, commissionTotal, commissionPaid, avgTicket };
  }, [focusedSales]);

  // Breakdown por curso no recorte focado
  const courseBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { courseName: string; count: number; revenue: number; commission: number }
    >();
    for (const s of focusedSales) {
      const key = s.courseName.trim().toLowerCase();
      const prev = map.get(key) || {
        courseName: s.courseName,
        count: 0,
        revenue: 0,
        commission: 0,
      };
      prev.count += 1;
      prev.revenue += s.coursePrice;
      if (s.commissionStatus !== 'cancelado') prev.commission += s.commissionAmount;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [focusedSales]);

  // Série diária do recorte focado
  const dailyBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; count: number; revenue: number }>();
    for (const s of focusedSales) {
      const d = toDate(s.createdAt) || new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
        2,
        '0',
      )}`;
      const prev = map.get(key) || { label, count: 0, revenue: 0 };
      prev.count += 1;
      prev.revenue += s.coursePrice;
      map.set(key, prev);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-15)
      .map(([, v]) => v);
  }, [focusedSales]);

  const maxDayRev = useMemo(
    () => Math.max(1, ...dailyBreakdown.map((d) => d.revenue)),
    [dailyBreakdown],
  );

  const handleExportReport = () => {
    exportCSV(
      `relatorio_desempenho_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Período',
        'Vendedor',
        'Matrículas',
        'Faturamento (R$)',
        'Ticket Médio (R$)',
        'Meta Mensal (R$)',
        '% Meta',
        'Comissão Total (R$)',
        'Comissão Paga (R$)',
        'Comissão Pendente (R$)',
      ],
      sellerPerformance.map((p) => {
        const goalPct =
          p.monthlyGoal > 0 ? Math.round((p.revenue / p.monthlyGoal) * 100) : 0;
        const avg = p.count > 0 ? p.revenue / p.count : 0;
        return [
          dateRange.label,
          p.sellerName,
          p.count,
          p.revenue.toFixed(2).replace('.', ','),
          avg.toFixed(2).replace('.', ','),
          p.monthlyGoal.toFixed(2).replace('.', ','),
          `${goalPct}%`,
          p.commissionTotal.toFixed(2).replace('.', ','),
          p.commissionPaid.toFixed(2).replace('.', ','),
          p.commissionPending.toFixed(2).replace('.', ','),
        ];
      }),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Relatórios de Vendas e Desempenho Individual
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Análise por período, produtividade individual e distribuição de receita por curso
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            disabled={sellerPerformance.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar desempenho CSV
          </button>
        </div>
      </div>

      {/* Filtros do relatório */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 no-print">
        <PeriodSelector
          preset={preset}
          onPresetChange={onPresetChange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={onCustomStartChange}
          onCustomEndChange={onCustomEndChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          {isDirectorOrMaster && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Vendedor em foco (Desempenho Individual)
              </label>
              <select
                value={focusedSellerId}
                onChange={(e) => setFocusedSellerId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800"
              >
                <option value="all">Todos os vendedores (Consolidado)</option>
                {sellerPerformance.map((p) => (
                  <option key={p.sellerId} value={p.sellerId}>
                    {p.sellerName} ({p.count} matrículas)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Filtrar por curso EAD
            </label>
            <select
              value={selectedCourseName}
              onChange={(e) => setSelectedCourseName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800"
            >
              <option value="all">Todos os cursos</option>
              {uniqueCourseNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tabela comparativa de desempenho individual (visão Diretor/Master) */}
      {isDirectorOrMaster && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Desempenho Individual dos Vendedores · {dateRange.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Clique em um vendedor para isolar o detalhamento individual abaixo
            </p>
          </div>

          {sellerPerformance.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Nenhum vendedor encontrado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Vendedor</th>
                    <th className="py-2.5 px-4 text-right">Matrículas</th>
                    <th className="py-2.5 px-4 text-right">Faturamento</th>
                    <th className="py-2.5 px-4 text-right">Ticket Médio</th>
                    <th className="py-2.5 px-4 text-right">% Meta</th>
                    <th className="py-2.5 px-4 text-right">Comissão Total</th>
                    <th className="py-2.5 px-4 text-right">Paga</th>
                    <th className="py-2.5 px-4 text-right">A Pagar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sellerPerformance.map((p) => {
                    const avg = p.count > 0 ? p.revenue / p.count : 0;
                    const goalPct =
                      p.monthlyGoal > 0 ? Math.round((p.revenue / p.monthlyGoal) * 100) : 0;
                    const isFocused = focusedSellerId === p.sellerId;

                    return (
                      <tr
                        key={p.sellerId}
                        onClick={() =>
                          setFocusedSellerId(isFocused ? 'all' : p.sellerId)
                        }
                        className={`cursor-pointer transition-colors ${
                          isFocused ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {p.sellerName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                          {p.count}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {formatBRL(p.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatBRL(avg)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {goalPct}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatBRL(p.commissionTotal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatBRL(p.commissionPaid)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                          {formatBRL(p.commissionPending)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Detalhamento Individual / Focado */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Detalhamento: {focusedSellerLabel}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Período: {dateRange.label}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm font-mono tabular-nums">
            <span>
              <strong className="text-slate-900">{focusedTotals.count}</strong>{' '}
              <span className="text-slate-500 font-sans text-xs">matrículas</span>
            </span>
            <span>
              <strong className="text-slate-900">{formatBRL(focusedTotals.revenue)}</strong>{' '}
              <span className="text-slate-500 font-sans text-xs">vendidos</span>
            </span>
            <span>
              <strong className="text-blue-700">
                {formatBRL(focusedTotals.commissionTotal)}
              </strong>{' '}
              <span className="text-slate-500 font-sans text-xs">em comissões</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Gráfico diário */}
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-slate-600 mb-3">
              Faturamento diário no recorte
            </p>
            {dailyBreakdown.length === 0 ? (
              <p className="py-10 text-sm text-slate-500">Sem vendas neste recorte.</p>
            ) : (
              <div className="h-44 flex items-end gap-2 pt-4">
                {dailyBreakdown.map((d) => {
                  const h = Math.max(8, Math.round((d.revenue / maxDayRev) * 100));
                  return (
                    <div
                      key={d.label}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                    >
                      <div
                        style={{ height: `${h}%` }}
                        title={`${d.label}: ${d.count} venda(s) · ${formatBRL(d.revenue)}`}
                        className="w-full max-w-[32px] bg-slate-800 hover:bg-blue-700 rounded-t-sm transition-colors"
                      />
                      <span className="mt-1.5 text-[10px] font-mono tabular-nums text-slate-500 truncate max-w-full">
                        {d.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Distribuição por curso */}
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-slate-600 mb-3">Vendas por curso EAD</p>
            {courseBreakdown.length === 0 ? (
              <p className="py-10 text-sm text-slate-500">Sem cursos vendidos.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {courseBreakdown.map((c) => (
                  <div key={c.courseName} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {c.courseName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {c.count} matrícula(s) · Comissão {formatBRL(c.commission)}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatBRL(c.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Lista de alunos do recorte */}
        {focusedSales.length > 0 && (
          <div className="pt-4 border-t border-slate-100 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Data</th>
                  <th className="py-2 px-4">Aluno</th>
                  <th className="py-2 px-4">Curso</th>
                  <th className="py-2 px-4 text-right">Valor</th>
                  <th className="py-2 px-4 text-right">Comissão</th>
                  <th className="py-2 pl-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {focusedSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateBR(s.createdAt)}
                    </td>
                    <td className="py-2 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {s.fullName}
                    </td>
                    <td className="py-2 px-4 text-slate-600 truncate max-w-[200px]">
                      {s.courseName}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBRL(s.coursePrice)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBRL(s.commissionAmount)}
                    </td>
                    <td className="py-2 pl-4 font-medium whitespace-nowrap">
                      {commissionStatusLabel(s.commissionStatus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
