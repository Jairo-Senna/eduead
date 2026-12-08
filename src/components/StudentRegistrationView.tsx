import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, MessageCircle, UserPlus } from 'lucide-react';
import { createStudentEnrollment } from '../firebase/services';
import { PaymentMethod, StudentEnrollment, UserProfile } from '../types/domain';
import {
  buildWelcomeMessage,
  formatBRL,
  formatCPF,
  formatWhatsApp,
  isValidCPF,
  isValidEmail,
  isValidWhatsApp,
  paymentMethodLabel,
  SCHEMA_LIMITS,
  whatsappWelcomeHref,
} from '../utils/validators';

interface StudentRegistrationViewProps {
  currentUser: UserProfile;
  isDirectorOrMaster: boolean;
  users: UserProfile[];
  existingStudents: StudentEnrollment[];
  onNavigateToStudents: () => void;
}

function parsePriceInput(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return NaN;
  return Math.round(num * 100) / 100;
}

export const StudentRegistrationView: React.FC<StudentRegistrationViewProps> = ({
  currentUser,
  isDirectorOrMaster,
  users,
  existingStudents,
  onNavigateToStudents,
}) => {
  const activeSellers = useMemo(
    () => users.filter((u) => u.status === 'ativo'),
    [users],
  );

  const uniqueCourseNames = useMemo(
    () =>
      Array.from(
        new Set(existingStudents.map((s) => s.courseName.trim()).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [existingStudents],
  );

  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [courseName, setCourseName] = useState('');
  const [coursePriceRaw, setCoursePriceRaw] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [sellerId, setSellerId] = useState(currentUser.uid);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [lastSaved, setLastSaved] = useState<{
    fullName: string;
    whatsapp: string;
    courseName: string;
    coursePrice: number;
    paymentMethod: PaymentMethod;
    commissionAmount: number;
  } | null>(null);

  const targetSeller = useMemo(() => {
    if (!isDirectorOrMaster) return currentUser;
    return activeSellers.find((u) => u.uid === sellerId) || currentUser;
  }, [isDirectorOrMaster, activeSellers, sellerId, currentUser]);

  const parsedPrice = useMemo(() => parsePriceInput(coursePriceRaw), [coursePriceRaw]);
  const validPrice =
    Number.isFinite(parsedPrice) && parsedPrice >= 0 && parsedPrice <= SCHEMA_LIMITS.PRICE_MAX
      ? parsedPrice
      : 0;

  const estimatedCommission = useMemo(() => {
    return Math.round(validPrice * (targetSeller.commissionRate / 100) * 100) / 100;
  }, [validPrice, targetSeller]);

  const duplicateEnrollment = useMemo(() => {
    const normalizedCourse = courseName.trim().toLowerCase();
    if (!cpf || !normalizedCourse || !isValidCPF(cpf)) return false;
    return existingStudents.some(
      (s) =>
        s.cpf === cpf &&
        s.courseName.trim().toLowerCase() === normalizedCourse &&
        s.enrollmentStatus !== 'cancelada',
    );
  }, [cpf, courseName, existingStudents]);

  const handleCopySummary = async () => {
    if (!lastSaved) return;
    try {
      await navigator.clipboard.writeText(buildWelcomeMessage(lastSaved));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setFormError('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCopiedSummary(false);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCourse = courseName.trim();

    if (trimmedName.length < SCHEMA_LIMITS.FULL_NAME_MIN) {
      setFormError('Informe o nome completo do aluno (mínimo de 3 caracteres).');
      return;
    }
    if (!isValidCPF(cpf)) {
      setFormError('CPF inválido. Verifique os 11 dígitos informados.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setFormError('Informe um endereço de e-mail válido.');
      return;
    }
    if (!isValidWhatsApp(whatsapp)) {
      setFormError('Informe um WhatsApp válido com DDD, no formato (00) 00000-0000.');
      return;
    }
    if (trimmedCourse.length < SCHEMA_LIMITS.COURSE_TITLE_MIN) {
      setFormError('Informe o nome do curso vendido (mínimo de 2 caracteres).');
      return;
    }
    if (
      !coursePriceRaw.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0 ||
      parsedPrice > SCHEMA_LIMITS.PRICE_MAX
    ) {
      setFormError('Informe um valor válido maior que zero para a venda do curso.');
      return;
    }

    setSubmitting(true);
    try {
      await createStudentEnrollment({
        fullName: trimmedName,
        cpf,
        email: trimmedEmail,
        whatsapp,
        courseName: trimmedCourse,
        coursePrice: parsedPrice,
        paymentMethod,
        seller: targetSeller,
        actor: currentUser,
        notes,
      });

      setLastSaved({
        fullName: trimmedName,
        whatsapp,
        courseName: trimmedCourse,
        coursePrice: parsedPrice,
        paymentMethod,
        commissionAmount: estimatedCommission,
      });

      setFullName('');
      setCpf('');
      setEmail('');
      setWhatsapp('');
      setCourseName('');
      setCoursePriceRaw('');
      setPaymentMethod('pix');
      setNotes('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar aluno.';
      setFormError(`Não foi possível salvar a matrícula: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="pb-6 border-b border-slate-200">
          <h2 className="text-xl font-semibold text-slate-900">Cadastro de Novo Aluno EAD</h2>
          <p className="mt-1 text-sm text-slate-600">
            Preencha os dados do aluno, o curso, o valor da venda e a forma de pagamento para calcular a comissão automaticamente.
          </p>
        </div>

        {lastSaved && (
          <div
            role="status"
            className="mt-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-emerald-950">
                  Matrícula registrada: {lastSaved.fullName}
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Curso: {lastSaved.courseName} ({formatBRL(lastSaved.coursePrice)} ·{' '}
                  {paymentMethodLabel(lastSaved.paymentMethod)}) · Comissão prevista:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {formatBRL(lastSaved.commissionAmount)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pl-8">
              <a
                href={whatsappWelcomeHref(lastSaved.whatsapp, lastSaved)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 text-xs font-medium rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Enviar boas-vindas no WhatsApp
              </a>
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 text-xs font-medium rounded-md hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Resumo copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar resumo
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onNavigateToStudents}
                className="text-xs font-medium text-emerald-900 underline underline-offset-4 hover:text-emerald-700 cursor-pointer whitespace-nowrap ml-1"
              >
                Ver lista
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="student-fullname" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nome completo *
            </label>
            <input
              id="student-fullname"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.FULL_NAME_MAX}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex.: Mariana Oliveira Santos"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="student-cpf" className="block text-sm font-medium text-slate-700 mb-1.5">
                CPF *
              </label>
              <input
                id="student-cpf"
                type="text"
                inputMode="numeric"
                required
                maxLength={14}
                value={cpf}
                onChange={(e) => setCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
              {cpf.length === 14 && !isValidCPF(cpf) && (
                <p className="mt-1 text-xs text-rose-700">Dígito verificador de CPF inválido.</p>
              )}
            </div>

            <div>
              <label htmlFor="student-whatsapp" className="block text-sm font-medium text-slate-700 mb-1.5">
                WhatsApp *
              </label>
              <input
                id="student-whatsapp"
                type="text"
                inputMode="tel"
                required
                maxLength={15}
                value={whatsapp}
                onChange={(e) => setWhatsapp(formatWhatsApp(e.target.value))}
                placeholder="(11) 99999-9999"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="student-email" className="block text-sm font-medium text-slate-700 mb-1.5">
              E-mail *
            </label>
            <input
              id="student-email"
              type="email"
              required
              maxLength={SCHEMA_LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aluno@exemplo.com"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
            <div className="sm:col-span-2">
              <label htmlFor="student-course" className="block text-sm font-medium text-slate-700 mb-1.5">
                Curso *
              </label>
              <input
                id="student-course"
                type="text"
                list="cursos-sugeridos"
                required
                maxLength={SCHEMA_LIMITS.COURSE_TITLE_MAX}
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Ex.: Gestão Comercial e Vendas B2B"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
              <datalist id="cursos-sugeridos">
                {uniqueCourseNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="student-price" className="block text-sm font-medium text-slate-700 mb-1.5">
                Valor vendido (R$) *
              </label>
              <input
                id="student-price"
                type="text"
                inputMode="decimal"
                required
                value={coursePriceRaw}
                onChange={(e) => setCoursePriceRaw(e.target.value)}
                placeholder="Ex.: 697,00"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="student-payment-method" className="block text-sm font-medium text-slate-700 mb-1.5">
                Pagamento *
              </label>
              <select
                id="student-payment-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                <option value="pix">Pix</option>
                <option value="cartao">Cartão</option>
                <option value="boleto">Boleto</option>
                <option value="outro">Outro</option>
              </select>
            </div>
          </div>

          {duplicateEnrollment && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              Atenção: já existe uma matrícula ativa com este CPF neste mesmo curso. Confira antes de salvar para evitar duplicidade.
            </div>
          )}

          {isDirectorOrMaster && activeSellers.length > 0 && (
            <div>
              <label htmlFor="student-seller" className="block text-sm font-medium text-slate-700 mb-1.5">
                Vendedor responsável pela matrícula
              </label>
              <select
                id="student-seller"
                value={targetSeller.uid}
                onChange={(e) => setSellerId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                {activeSellers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.commissionRate}% comissão)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="student-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
              Observações internas (opcional)
            </label>
            <textarea
              id="student-notes"
              rows={3}
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Condições de parcelamento, turma ou observações de atendimento..."
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800"
            >
              {formError}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setFullName('');
                setCpf('');
                setEmail('');
                setWhatsapp('');
                setCourseName('');
                setCoursePriceRaw('');
                setPaymentMethod('pix');
                setNotes('');
                setFormError(null);
                setCopiedSummary(false);
              }}
              className="px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Limpar campos
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              {submitting ? 'Registrando matrícula...' : 'Cadastrar aluno'}
            </button>
          </div>
        </form>
      </div>

      {/* Painel lateral de resumo financeiro transparente */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="pb-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Resumo da Matrícula</h3>
          <p className="text-xs text-slate-500 mt-1">
            Cálculo automático da venda e comissão do vendedor.
          </p>
        </div>

        <dl className="space-y-3.5 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Vendedor</dt>
            <dd className="font-medium text-slate-900 text-right truncate max-w-[180px]">
              {targetSeller.name}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Curso informado</dt>
            <dd className="font-medium text-slate-900 text-right truncate max-w-[180px]">
              {courseName.trim() ? courseName.trim() : '—'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Forma de pagamento</dt>
            <dd className="font-medium text-slate-900 text-right">
              {paymentMethodLabel(paymentMethod)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <dt className="text-slate-600">Valor da venda</dt>
            <dd className="font-mono tabular-nums font-semibold text-slate-900">
              {formatBRL(validPrice)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Taxa de comissão</dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {targetSeller.commissionRate}%
            </dd>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200">
            <dt className="font-semibold text-slate-900">Comissão gerada</dt>
            <dd className="font-mono tabular-nums text-lg font-semibold text-blue-700">
              {formatBRL(estimatedCommission)}
            </dd>
          </div>
        </dl>

        <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
          Toda nova matrícula entra como <strong className="text-slate-700">Aguardando Pgto.</strong> e comissão <strong className="text-slate-700">Pendente</strong> para conferência e liberação pela Diretoria.
        </p>
      </aside>
    </div>
  );
};
