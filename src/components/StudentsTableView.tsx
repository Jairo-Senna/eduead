import React, { useMemo, useState } from 'react';
import {
  Download,
  History,
  MessageCircle,
  Pencil,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { updateStudentByManager, updateStudentBySeller } from '../firebase/services';
import {
  CommissionStatus,
  DateRange,
  EnrollmentStatus,
  PaymentMethod,
  PaymentStatus,
  PeriodPreset,
  StudentEnrollment,
  UserProfile,
} from '../types/domain';
import {
  commissionStatusLabel,
  enrollmentStatusLabel,
  exportCSV,
  formatBRL,
  formatCPF,
  formatDateBR,
  formatWhatsApp,
  isValidCPF,
  isValidEmail,
  isValidWhatsApp,
  isWithinDateRange,
  paymentMethodLabel,
  paymentStatusLabel,
  SCHEMA_LIMITS,
  whatsappWelcomeHref,
} from '../utils/validators';
import { AuditHistoryModal } from './AuditHistoryModal';
import { PeriodSelector } from './PeriodSelector';

interface StudentsTableViewProps {
  currentUser: UserProfile;
  isDirectorOrMaster: boolean;
  isMasterAdmin: boolean;
  students: StudentEnrollment[];
  users: UserProfile[];
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  dateRange: DateRange;
  onNavigateRegister: () => void;
}

export const StudentsTableView: React.FC<StudentsTableViewProps> = ({
  currentUser,
  isDirectorOrMaster,
  isMasterAdmin,
  students,
  users,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  dateRange,
  onNavigateRegister,
}) => {
  const [search, setSearch] = useState('');
  const [sellerFilter, setSellerFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [commissionFilter, setCommissionFilter] = useState<'all' | CommissionStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');

  const [historyStudent, setHistoryStudent] = useState<StudentEnrollment | null>(null);
  const [editing, setEditing] = useState<StudentEnrollment | null>(null);
  const [editName, setEditName] = useState('');
  const [editCpf, setEditCpf] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editCourseName, setEditCourseName] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('pix');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('aguardando');
  const [editNotes, setEditNotes] = useState('');
  const [editCommStatus, setEditCommStatus] = useState<CommissionStatus>('pendente');
  const [editEnrollStatus, setEditEnrollStatus] = useState<EnrollmentStatus>('ativa');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const uniqueCourseNames = useMemo(
    () =>
      Array.from(new Set(students.map((s) => s.courseName).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR'),
      ),
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (!isWithinDateRange(s.createdAt, dateRange)) return false;
      if (sellerFilter !== 'all' && s.sellerId !== sellerFilter) return false;
      if (courseFilter !== 'all' && s.courseName !== courseFilter) return false;
      if (commissionFilter !== 'all' && s.commissionStatus !== commissionFilter) return false;
      if (paymentFilter !== 'all' && (s.paymentStatus || 'aguardando') !== paymentFilter) {
        return false;
      }
      if (q) {
        const hay = `${s.fullName} ${s.cpf} ${s.email} ${s.whatsapp} ${s.courseName} ${s.sellerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    students,
    dateRange,
    sellerFilter,
    courseFilter,
    commissionFilter,
    paymentFilter,
    search,
  ]);

  const openEdit = (student: StudentEnrollment) => {
    setEditing(student);
    setEditName(student.fullName);
    setEditCpf(student.cpf);
    setEditEmail(student.email);
    setEditWhatsapp(student.whatsapp);
    setEditCourseName(student.courseName);
    setEditPaymentMethod(student.paymentMethod || 'pix');
    setEditPaymentStatus(student.paymentStatus || 'aguardando');
    setEditNotes(student.notes || '');
    setEditCommStatus(student.commissionStatus);
    setEditEnrollStatus(student.enrollmentStatus);
    setEditError(null);
  };

  const canEditStudent = (s: StudentEnrollment): boolean => {
    if (isMasterAdmin) return true;
    if (isDirectorOrMaster) return s.commissionStatus !== 'pago';
    return (
      s.sellerId === currentUser.uid &&
      s.commissionStatus === 'pendente' &&
      s.enrollmentStatus === 'ativa'
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError(null);

    if (editName.trim().length < SCHEMA_LIMITS.FULL_NAME_MIN) {
      setEditError('Nome completo inválido.');
      return;
    }
    if (!isValidCPF(editCpf)) {
      setEditError('CPF inválido.');
      return;
    }
    if (!isValidEmail(editEmail)) {
      setEditError('E-mail inválido.');
      return;
    }
    if (!isValidWhatsApp(editWhatsapp)) {
      setEditError('WhatsApp inválido.');
      return;
    }
    if (editCourseName.trim().length < SCHEMA_LIMITS.COURSE_TITLE_MIN) {
      setEditError('Informe o nome do curso.');
      return;
    }

    setSavingEdit(true);
    try {
      if (isDirectorOrMaster) {
        await updateStudentByManager(editing.id, editing, currentUser, {
          fullName: editName.trim(),
          cpf: editCpf,
          email: editEmail.trim().toLowerCase(),
          whatsapp: editWhatsapp,
          courseName: editCourseName.trim(),
          paymentMethod: editPaymentMethod,
          paymentStatus: editPaymentStatus,
          notes: editNotes.trim(),
          commissionStatus: editCommStatus,
          enrollmentStatus: editEnrollStatus,
        });
      } else {
        await updateStudentBySeller(editing.id, currentUser, {
          fullName: editName.trim(),
          cpf: editCpf,
          email: editEmail.trim().toLowerCase(),
          whatsapp: editWhatsapp,
          courseName: editCourseName.trim(),
          paymentMethod: editPaymentMethod,
          notes: editNotes.trim(),
        });
      }
      setEditing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao atualizar aluno.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExport = () => {
    exportCSV(
      `alunos_ead_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Nome Completo',
        'CPF',
        'E-mail',
        'WhatsApp',
        'Curso',
        'Valor Curso (R$)',
        'Forma Pagamento',
        'Pgto. Aluno',
        'Vendedor',
        'Taxa Comissão (%)',
        'Comissão (R$)',
        'Status Comissão',
        'Status Matrícula',
        'Data Cadastro',
      ],
      filteredStudents.map((s) => [
        s.fullName,
        s.cpf,
        s.email,
        s.whatsapp,
        s.courseName,
        s.coursePrice.toFixed(2).replace('.', ','),
        paymentMethodLabel(s.paymentMethod),
        paymentStatusLabel(s.paymentStatus),
        s.sellerName,
        s.commissionRate,
        s.commissionAmount.toFixed(2).replace('.', ','),
        commissionStatusLabel(s.commissionStatus),
        enrollmentStatusLabel(s.enrollmentStatus),
        formatDateBR(s.createdAt),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {isDirectorOrMaster ? 'Todos os Alunos Cadastrados' : 'Meus Alunos Cadastrados'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5 font-mono tabular-nums">
            {filteredStudents.length} matrícula(s) exibidas · {dateRange.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={onNavigateRegister}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Cadastrar aluno
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <PeriodSelector
          preset={preset}
          onPresetChange={onPresetChange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={onCustomStartChange}
          onCustomEndChange={onCustomEndChange}
        />

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            isDirectorOrMaster ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-3 pt-2 border-t border-slate-100`}
        >
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, CPF, e-mail..."
              aria-label="Buscar aluno"
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-700"
            />
          </div>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filtrar por curso"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-blue-700"
          >
            <option value="all">Todos os cursos</option>
            {uniqueCourseNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {isDirectorOrMaster && (
            <select
              value={sellerFilter}
              onChange={(e) => setSellerFilter(e.target.value)}
              aria-label="Filtrar por vendedor"
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-blue-700"
            >
              <option value="all">Todos os vendedores</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentStatus)}
            aria-label="Filtrar por pagamento do aluno"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-blue-700"
          >
            <option value="all">Todos os pagamentos</option>
            <option value="confirmado">Pgto. Confirmado</option>
            <option value="aguardando">Aguardando Pgto.</option>
          </select>

          <select
            value={commissionFilter}
            onChange={(e) => setCommissionFilter(e.target.value as 'all' | CommissionStatus)}
            aria-label="Filtrar por status da comissão"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-blue-700"
          >
            <option value="all">Todas as comissões</option>
            <option value="pendente">Comissão Pendente</option>
            <option value="aprovado">Comissão Aprovada</option>
            <option value="pago">Comissão Paga</option>
            <option value="cancelado">Comissão Cancelada</option>
          </select>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-600">
              Nenhum aluno encontrado com os filtros atuais.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Nome Completo</th>
                  <th className="py-2.5 px-4">CPF</th>
                  <th className="py-2.5 px-4">Contato</th>
                  <th className="py-2.5 px-4">Curso</th>
                  {isDirectorOrMaster && <th className="py-2.5 px-4">Vendedor</th>}
                  <th className="py-2.5 px-4 text-right">Valor &amp; Pgto.</th>
                  <th className="py-2.5 px-4 text-right">Comissão</th>
                  <th className="py-2.5 px-4">Status Comissão</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 whitespace-nowrap">{s.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {formatDateBR(s.createdAt)} · {enrollmentStatusLabel(s.enrollmentStatus)}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {s.cpf}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-slate-700 truncate max-w-[180px]">{s.email}</p>
                      <a
                        href={whatsappWelcomeHref(s.whatsapp, s)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Enviar boas-vindas no WhatsApp"
                        className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-blue-700 hover:underline mt-0.5 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3 h-3" />
                        {s.whatsapp}
                      </a>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-[200px] truncate">{s.courseName}</td>
                    {isDirectorOrMaster && (
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{s.sellerName}</td>
                    )}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="font-mono tabular-nums text-slate-900 block">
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
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBRL(s.commissionAmount)}
                      <span className="block text-[11px] text-slate-400">{s.commissionRate}%</span>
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
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryStudent(s)}
                          title="Ver histórico de alterações"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700 px-2 py-1.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          Histórico
                        </button>
                        {canEditStudent(s) ? (
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-700 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 px-1.5">Finalizada</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de edição */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-student-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <h3 id="edit-student-title" className="text-lg font-semibold text-slate-900">
                Editar Dados da Matrícula
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Fechar modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome completo
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">CPF</label>
                  <input
                    type="text"
                    required
                    maxLength={14}
                    value={editCpf}
                    onChange={(e) => setEditCpf(formatCPF(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(formatWhatsApp(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Curso</label>
                  <input
                    type="text"
                    list="cursos-sugeridos-edit"
                    required
                    maxLength={SCHEMA_LIMITS.COURSE_TITLE_MAX}
                    value={editCourseName}
                    onChange={(e) => setEditCourseName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <datalist id="cursos-sugeridos-edit">
                    {uniqueCourseNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pagamento</label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="pix">Pix</option>
                    <option value="cartao">Cartão</option>
                    <option value="boleto">Boleto</option>
                    <option value="outro">Outro</option>
                  </select>
                </div>
              </div>

              {isDirectorOrMaster && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Pgto. do Aluno
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="aguardando">Aguardando Pgto.</option>
                      <option value="confirmado">Confirmado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status da Matrícula
                    </label>
                    <select
                      value={editEnrollStatus}
                      onChange={(e) => setEditEnrollStatus(e.target.value as EnrollmentStatus)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="ativa">Ativa</option>
                      <option value="concluida">Concluída</option>
                      <option value="cancelada">Cancelada</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status da Comissão
                    </label>
                    <select
                      value={editCommStatus}
                      onChange={(e) => setEditCommStatus(e.target.value as CommissionStatus)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="pendente">Pendente</option>
                      <option value="aprovado">Aprovada</option>
                      <option value="pago">Paga</option>
                      <option value="cancelado">Cancelada</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.NOTES_MAX}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              {editError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  {editError}
                </p>
              )}

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-blue-400 cursor-pointer"
                >
                  {savingEdit ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AuditHistoryModal student={historyStudent} onClose={() => setHistoryStudent(null)} />
    </div>
  );
};
