import React, { useMemo } from 'react';
import { ArrowRight, UserPlus } from 'lucide-react';
import { DateRange, PeriodPreset, StudentEnrollment, UserProfile } from '../types/domain';
import {
  commissionStatusLabel,
  formatBRL,
  formatDateBR,
  isWithinDateRange,
  toDate,
} from '../utils/validators';
import { PeriodSelector } from './PeriodSelector';

interface OverviewDashboardProps {
  currentUser: UserProfile;
  isDirectorOrMaster: boolean;
  students: StudentEnrollment[];
  users: UserProfile[];
  loadingData: boolean;
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  dateRange: DateRange;
  onNavigateRegister: () => void;
  onNavigateStudents: () => void;
  onNavigateReports: () => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  currentUser,
  isDirectorOrMaster,
  students,
  users,
  loadingData,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  dateRange,
  onNavigateRegister,
  onNavigateStudents,
  onNavigateReports,
}) => {
  const periodStudents = useMemo(
    () => students.filter((s) => isWithinDateRange(s.createdAt, dateRange)),
    [students, dateRange],
  );

  const validSales = useMemo(
    () => periodStudents.filter((s) => s.enrollmentStatus !== 'cancelada'),
    [periodStudents],
  );

  const metrics = useMemo(() => {
    const totalRevenue = validSales.reduce((sum, s) => sum + s.coursePrice, 0);
    const totalCommission = validSales.reduce(
      (sum, s) => (s.commissionStatus !== 'cancelado' ? sum + s.commissionAmount : sum),
      0,
    );
    const paidCommission = validSales.reduce(
      (sum, s) => (s.commissionStatus === 'pago' ? sum + s.commissionAmount : sum),
      0,
    );
    const pendingCommission = validSales.reduce(
      (sum, s) =>
        s.commissionStatus === 'pendente' || s.commissionStatus === 'aprovado'
          ? sum + s.commissionAmount
          : sum,
      0,
    );
    const avgTicket = validSales.length > 0 ? totalRevenue / validSales.length : 0;

    return {
      count: validSales.length,
      totalRevenue,
      totalCommission,
      paidCommission,
      pendingCommission,
      netSchoolRevenue: totalRevenue - totalCommission,
      avgTicket,
    };
  }, [validSales]);

  // Agrupamento diário para gráfico limpo em SVG (últimos 14 dias com vendas ou dias do período)
  const dailySeries = useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; count: number }>();
    for (const s of validSales) {
      const d = toDate(s.createdAt) || new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
        2,
        '0',
      )}`;
      const prev = map.get(key) || { label, revenue: 0, count: 0 };
      prev.revenue += s.coursePrice;
      prev.count += 1;
      map.set(key, prev);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, v]) => v);
  }, [validSales]);

  const maxDailyRevenue = useMemo(
    () => Math.max(1, ...dailySeries.map((d) => d.revenue)),
    [dailySeries],
  );

  // Ranking por vendedor (para Diretor/Master) ou Progresso da Meta (para Vendedor)
  const sellerRanking = useMemo(() => {
    if (!isDirectorOrMaster) return [];
    const map = new Map<
      string,
      { sellerId: string; sellerName: string; count: number; revenue: number; commission: number }
    >();
    for (const s of validSales) {
      const prev = map.get(s.sellerId) || {
        sellerId: s.sellerId,
        sellerName: s.sellerName,
        count: 0,
        revenue: 0,
        commission: 0,
      };
      prev.count += 1;
      prev.revenue += s.coursePrice;
      if (s.commissionStatus !== 'cancelado') {
        prev.commission += s.commissionAmount;
      }
      map.set(s.sellerId, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [isDirectorOrMaster, validSales]);

  const goalProgress = useMemo(() => {
    const goal = currentUser.monthlyGoal > 0 ? currentUser.monthlyGoal : 10000;
    const pct = Math.min(100, Math.round((metrics.totalRevenue / goal) * 100));
    return { goal, pct };
  }, [currentUser.monthlyGoal, metrics.totalRevenue]);

  const activeSellersCount = useMemo(
    () => users.filter((u) => u.status === 'ativo').length,
    [users],
  );

  return (
    <div className="space-y-6">
      {/* Barra de período */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {isDirectorOrMaster ? 'Painel Consolidado da Escola' : `Olá, ${currentUser.name.split(' ')[0]}`}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isDirectorOrMaster
              ? `Acompanhamento de vendas, comissões e ${activeSellersCount} membro(s) ativos · ${dateRange.label}`
              : `Desempenho individual e comissões · ${dateRange.label}`}
          </p>
        </div>

        <PeriodSelector
          preset={preset}
          onPresetChange={onPresetChange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={onCustomStartChange}
          onCustomEndChange={onCustomEndChange}
        />
      </div>

      {/* Faixa 4 colunas de KPIs */}
      {loadingData ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Matrículas no período</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {metrics.count}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              Ticket médio: {formatBRL(metrics.avgTicket)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {isDirectorOrMaster ? 'Faturamento bruto EAD' : 'Total vendido'}
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatBRL(metrics.totalRevenue)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {isDirectorOrMaster
                ? `Líquido escola: ${formatBRL(metrics.netSchoolRevenue)}`
                : `Sua taxa: ${currentUser.commissionRate}%`}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {isDirectorOrMaster ? 'Comissões a pagar' : 'Comissão a receber'}
            </p>
            <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
              {formatBRL(metrics.pendingCommission)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">Pendentes e aprovadas</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {isDirectorOrMaster ? 'Comissões pagas' : 'Comissões recebidas'}
            </p>
            <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatBRL(metrics.paidCommission)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              Total geral: {formatBRL(metrics.totalCommission)}
            </p>
          </div>
        </div>
      )}

      {/* Gráfico de vendas no período + Ranking ou Meta */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Evolução de Vendas por Dia</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Faturamento diário consolidado no período selecionado
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateReports}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Relatório completo
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {dailySeries.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm text-slate-600">
                Nenhuma venda registrada neste período.
              </p>
              <button
                type="button"
                onClick={onNavigateRegister}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Cadastrar primeiro aluno
              </button>
            </div>
          ) : (
            <div className="mt-6">
              <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4">
                {dailySeries.map((day) => {
                  const heightPct = Math.max(8, Math.round((day.revenue / maxDailyRevenue) * 100));
                  return (
                    <div
                      key={day.label}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group"
                    >
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 mb-1.5 opacity-0 group-hover:opacity-100 transition-opacity truncate max-w-full">
                        {formatBRL(day.revenue)}
                      </span>
                      <div
                        style={{ height: `${heightPct}%` }}
                        title={`${day.label}: ${day.count} matrícula(s) · ${formatBRL(day.revenue)}`}
                        className="w-full max-w-[36px] bg-blue-700/85 hover:bg-blue-700 rounded-t-md transition-colors"
                      />
                      <span className="mt-2 text-[11px] font-mono tabular-nums text-slate-500 truncate max-w-full">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          {isDirectorOrMaster ? (
            <>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Desempenho por Vendedor
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Ranking no período selecionado</p>
                </div>
              </div>

              {sellerRanking.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Sem movimentação de vendedores no período.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {sellerRanking.slice(0, 6).map((item, idx) => (
                    <div key={item.sellerId} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {idx + 1}. {item.sellerName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {item.count} matrícula(s) · Comissão {formatBRL(item.commission)}
                        </p>
                      </div>
                      <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 shrink-0">
                        {formatBRL(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-900">Meta de Faturamento</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Progresso frente à sua meta configurada pela diretoria
                </p>
              </div>

              <div className="mt-6 space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    {goalProgress.pct}%
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    Meta: {formatBRL(goalProgress.goal)}
                  </span>
                </div>

                <div className="w-full h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-blue-700 transition-all duration-300"
                    style={{ width: `${goalProgress.pct}%` }}
                  />
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Realizado no período</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatBRL(metrics.totalRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Restante para meta</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatBRL(Math.max(0, goalProgress.goal - metrics.totalRevenue))}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Últimas matrículas */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Matrículas Recentes</h3>
            <p className="text-xs text-slate-500 mt-0.5">Últimos registros no período selecionado</p>
          </div>
          <button
            type="button"
            onClick={onNavigateStudents}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Ver todos os alunos
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {periodStudents.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Nenhum aluno cadastrado neste período.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Aluno</th>
                  <th className="py-2.5 px-4">Curso</th>
                  {isDirectorOrMaster && <th className="py-2.5 px-4">Vendedor</th>}
                  <th className="py-2.5 px-4">Data</th>
                  <th className="py-2.5 px-4 text-right">Valor</th>
                  <th className="py-2.5 px-4 text-right">Comissão</th>
                  <th className="py-2.5 px-4">Status Comissão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {periodStudents.slice(0, 8).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {s.fullName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-[220px] truncate">
                      {s.courseName}
                    </td>
                    {isDirectorOrMaster && (
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {s.sellerName}
                      </td>
                    )}
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateBR(s.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBRL(s.coursePrice)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBRL(s.commissionAmount)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          s.commissionStatus === 'pago'
                            ? 'text-emerald-700'
                            : s.commissionStatus === 'aprovado'
                              ? 'text-blue-700'
                              : s.commissionStatus === 'cancelado'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                        }
                      >
                        {commissionStatusLabel(s.commissionStatus)}
                      </span>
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
