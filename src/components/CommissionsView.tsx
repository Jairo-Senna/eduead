import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, CreditCard, History, XCircle } from 'lucide-react';
import { batchMarkCommissionsPaid, updateStudentByManager } from '../firebase/services';
import {
  CommissionStatus,
  DateRange,
  PeriodPreset,
  StudentEnrollment,
  UserProfile,
} from '../types/domain';
import {
  commissionStatusLabel,
  formatBRL,
  formatDateBR,
  isWithinDateRange,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../utils/validators';
import { AuditHistoryModal } from './AuditHistoryModal';
import { PeriodSelector } from './PeriodSelector';

interface CommissionsViewProps {
  currentUser: UserProfile;
  isDirectorOrMaster: boolean;
  students: StudentEnrollment[];
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  dateRange: DateRange;
}

export const CommissionsView: React.FC<CommissionsViewProps> = ({
  currentUser,
  isDirectorOrMaster,
  students,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  dateRange,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | CommissionStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusySeller, setBatchBusySeller] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [historyStudent, setHistoryStudent] = useState<StudentEnrollment | null>(null);

  const isMasterAdmin = currentUser.role === 'admin_master' && currentUser.status === 'ativo';

  const periodStudents = useMemo(
    () => students.filter((s) => isWithinDateRange(s.createdAt, dateRange)),
    [students, dateRange],
  );

  const totals = useMemo(() => {
    let pendente = 0;
    let aprovado = 0;
    let pago = 0;
    let cancelado = 0;

    for (const s of periodStudents) {
      if (s.commissionStatus === 'pendente') pendente += s.commissionAmount;
      else if (s.commissionStatus === 'aprovado') aprovado += s.commissionAmount;
      else if (s.commissionStatus === 'pago') pago += s.commissionAmount;
      else if (s.commissionStatus === 'cancelado') cancelado += s.commissionAmount;
    }

    return { pendente, aprovado, pago, cancelado };
  }, [periodStudents]);

  const sellerSummaries = useMemo(() => {
    if (!isDirectorOrMaster) return [];
    const map = new Map<
      string,
      {
        sellerId: string;
        sellerName: string;
        pendingAmount: number;
        approvedAmount: number;
        paidAmount: number;
        payableItems: StudentEnrollment[];
      }
    >();

    for (const s of periodStudents) {
      const entry = map.get(s.sellerId) || {
        sellerId: s.sellerId,
        sellerName: s.sellerName,
        pendingAmount: 0,
        approvedAmount: 0,
        paidAmount: 0,
        payableItems: [],
      };

      if (s.commissionStatus === 'pendente') {
        entry.pendingAmount += s.commissionAmount;
        entry.payableItems.push(s);
      } else if (s.commissionStatus === 'aprovado') {
        entry.approvedAmount += s.commissionAmount;
        entry.payableItems.push(s);
      } else if (s.commissionStatus === 'pago') {
        entry.paidAmount += s.commissionAmount;
      }

      map.set(s.sellerId, entry);
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.pendingAmount + b.approvedAmount - (a.pendingAmount + a.approvedAmount),
    );
  }, [isDirectorOrMaster, periodStudents]);

  const filteredList = useMemo(() => {
    if (statusFilter === 'all') return periodStudents;
    return periodStudents.filter((s) => s.commissionStatus === statusFilter);
  }, [periodStudents, statusFilter]);

  const handleSingleStatus = async (
    student: StudentEnrollment,
    nextStatus: CommissionStatus,
  ) => {
    setBusyId(student.id);
    setFeedback(null);
    try {
      await updateStudentByManager(student.id, student, currentUser, {
        commissionStatus: nextStatus,
        enrollmentStatus:
          nextStatus === 'cancelado' ? 'cancelada' : student.enrollmentStatus,
      });
      setFeedback(
        `Comissão de ${student.fullName} atualizada para ${commissionStatusLabel(nextStatus)}.`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmStudentPayment = async (student: StudentEnrollment) => {
    setBusyId(student.id);
    setFeedback(null);
    try {
      await updateStudentByManager(student.id, student, currentUser, {
        paymentStatus: 'confirmado',
        commissionStatus: student.commissionStatus,
        enrollmentStatus: student.enrollmentStatus,
      });
      setFeedback(`Pagamento do aluno ${student.fullName} confirmado.`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePaySellerBatch = async (
    sellerId: string,
    sellerName: string,
    items: StudentEnrollment[],
  ) => {
    if (items.length === 0) return;
    setBatchBusySeller(sellerId);
    setFeedback(null);
    try {
      const count = await batchMarkCommissionsPaid(items, currentUser);
      setFeedback(`${count} comissão(ões) de ${sellerName} marcadas como pagas.`);
    } finally {
      setBatchBusySeller(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {isDirectorOrMaster ? 'Controle de Comissões da Equipe' : 'Minhas Comissões'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isDirectorOrMaster
              ? 'Confirme o pagamento do aluno, aprove e registre quitações aos vendedores por período'
              : 'Acompanhe o status do pagamento do aluno e da liberação de sua comissão'}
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

      {/* KPIs de comissões */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pendentes de conferência</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {formatBRL(totals.pendente)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Aprovadas para pagamento</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-blue-700">
            {formatBRL(totals.aprovado)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Comissões pagas</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatBRL(totals.pago)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Canceladas</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-500">
            {formatBRL(totals.cancelado)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900"
        >
          {feedback}
        </div>
      )}

      {/* Fechamento em lote por vendedor (Diretor/Master) */}
      {isDirectorOrMaster && sellerSummaries.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Fechamento Consolidado por Vendedor
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Resumo financeiro e quitação rápida por vendedor no período selecionado
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Vendedor</th>
                  <th className="py-2.5 px-4 text-right">Pendente</th>
                  <th className="py-2.5 px-4 text-right">Aprovada</th>
                  <th className="py-2.5 px-4 text-right">Total a Pagar</th>
                  <th className="py-2.5 px-4 text-right">Já Pago</th>
                  <th className="py-2.5 px-4 text-right">Ação em lote</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sellerSummaries.map((row) => {
                  const totalPayable = row.pendingAmount + row.approvedAmount;
                  return (
                    <tr key={row.sellerId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {row.sellerName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                        {formatBRL(row.pendingAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700 whitespace-nowrap">
                        {formatBRL(row.approvedAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatBRL(totalPayable)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatBRL(row.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {row.payableItems.length > 0 ? (
                          <button
                            type="button"
                            disabled={batchBusySeller === row.sellerId}
                            onClick={() =>
                              handlePaySellerBatch(
                                row.sellerId,
                                row.sellerName,
                                row.payableItems,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            {batchBusySeller === row.sellerId
                              ? 'Quitando...'
                              : `Quitar (${row.payableItems.length})`}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Quitado</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Extrato detalhado de comissões */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">Extrato por Matrícula</h3>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'pendente', label: 'Pendentes' },
                { id: 'aprovado', label: 'Aprovadas' },
                { id: 'pago', label: 'Pagas' },
                { id: 'cancelado', label: 'Canceladas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredList.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Nenhuma comissão encontrada neste filtro e período.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Data</th>
                  <th className="py-2.5 px-4">Aluno</th>
                  <th className="py-2.5 px-4">Curso</th>
                  {isDirectorOrMaster && <th className="py-2.5 px-4">Vendedor</th>}
                  <th className="py-2.5 px-4 text-right">Venda &amp; Pgto.</th>
                  <th className="py-2.5 px-4 text-right">Taxa</th>
                  <th className="py-2.5 px-4 text-right">Comissão</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Controle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredList.map((s) => {
                  const canConfirmPayment =
                    isDirectorOrMaster &&
                    s.paymentStatus !== 'confirmado' &&
                    s.enrollmentStatus !== 'cancelada' &&
                    (s.commissionStatus !== 'pago' || isMasterAdmin);

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatDateBR(s.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {s.fullName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[190px] truncate">
                        {s.courseName}
                      </td>
                      {isDirectorOrMaster && (
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {s.sellerName}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className="font-mono tabular-nums text-slate-700 block">
                          {formatBRL(s.coursePrice)}
                        </span>
                        <span
                          className={`block text-[11px] font-medium ${
                            s.paymentStatus === 'confirmado'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {paymentMethodLabel(s.paymentMethod)} · {paymentStatusLabel(s.paymentStatus)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {s.commissionRate}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatBRL(s.commissionAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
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
                        {s.paidAt && (
                          <span className="block text-[11px] text-slate-400 font-mono tabular-nums">
                            Pago em {formatDateBR(s.paidAt)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setHistoryStudent(s)}
                            title="Ver histórico de alterações"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            Histórico
                          </button>

                          {canConfirmPayment && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => handleConfirmStudentPayment(s)}
                              title="Confirmar recebimento do pagamento do aluno"
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-xs font-medium rounded-md cursor-pointer"
                            >
                              <CreditCard className="w-3 h-3" />
                              Confirmar pgto.
                            </button>
                          )}

                          {isDirectorOrMaster &&
                            s.commissionStatus !== 'pago' &&
                            s.commissionStatus !== 'cancelado' && (
                              <>
                                {s.commissionStatus === 'pendente' && (
                                  <button
                                    type="button"
                                    disabled={busyId === s.id}
                                    onClick={() => handleSingleStatus(s, 'aprovado')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-medium rounded-md cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    Aprovar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === s.id}
                                  onClick={() => handleSingleStatus(s, 'pago')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium rounded-md cursor-pointer"
                                >
                                  <CheckCheck className="w-3 h-3" />
                                  Pagar
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === s.id}
                                  onClick={() => handleSingleStatus(s, 'cancelado')}
                                  aria-label="Cancelar comissão"
                                  className="p-1 text-slate-400 hover:text-rose-700 rounded-md cursor-pointer"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AuditHistoryModal student={historyStudent} onClose={() => setHistoryStudent(null)} />
    </div>
  );
};
