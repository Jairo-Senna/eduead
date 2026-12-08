import { Timestamp } from 'firebase/firestore';
import { DateRange, PeriodPreset } from '../types/domain';

export const MASTER_ADMIN_EMAIL = 'jairosenna14@gmail.com';

export const SCHEMA_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 100,
  FULL_NAME_MIN: 3,
  FULL_NAME_MAX: 120,
  EMAIL_MIN: 5,
  EMAIL_MAX: 120,
  COURSE_TITLE_MIN: 2,
  COURSE_TITLE_MAX: 120,
  COURSE_CATEGORY_MIN: 2,
  COURSE_CATEGORY_MAX: 60,
  NOTES_MAX: 500,
  COMMISSION_MIN: 0,
  COMMISSION_MAX: 50,
  PRICE_MAX: 100000,
  GOAL_MAX: 1000000,
  WORKLOAD_MAX: 2000,
} as const;

export const SCHEMA_PATTERNS = {
  CPF: /^\d{3}\.\d{3}\.\d{3}-\d{2}$/,
  EMAIL: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  WHATSAPP: /^\(\d{2}\)\s\d{4,5}-\d{4}$/,
  ID: /^[a-zA-Z0-9_-]+$/,
} as const;

export function formatCPF(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function isValidCPF(cpf: string): boolean {
  if (!SCHEMA_PATTERNS.CPF.test(cpf)) return false;
  const digits = cpf.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  return remainder === Number(digits[10]);
}

export function formatWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function isValidWhatsApp(phone: string): boolean {
  return SCHEMA_PATTERNS.WHATSAPP.test(phone.trim());
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length >= SCHEMA_LIMITS.EMAIL_MIN &&
    trimmed.length <= SCHEMA_LIMITS.EMAIL_MAX &&
    SCHEMA_PATTERNS.EMAIL.test(trimmed)
  );
}

export function whatsappHref(phone: string, studentName?: string): string {
  const digits = phone.replace(/\D/g, '');
  const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
  const msg = studentName
    ? `?text=${encodeURIComponent(`Olá ${studentName}, tudo bem? Aqui é da equipe da plataforma EAD.`)}`
    : '';
  return `https://wa.me/${fullNumber}${msg}`;
}

export function buildWelcomeMessage(params: {
  fullName: string;
  courseName: string;
  coursePrice: number;
  paymentMethod?: string;
}): string {
  const firstName = params.fullName.trim().split(' ')[0] || params.fullName;
  const methodText = params.paymentMethod ? ` (${paymentMethodLabel(params.paymentMethod)})` : '';
  return [
    `Olá, ${firstName}! Seja bem-vindo(a) à nossa plataforma EAD.`,
    ``,
    `Sua matrícula foi registrada com sucesso:`,
    `• Aluno: ${params.fullName}`,
    `• Curso: ${params.courseName}`,
    `• Valor: ${formatBRL(params.coursePrice)}${methodText}`,
    ``,
    `Em breve você receberá as instruções de acesso ao portal. Qualquer dúvida, estamos à disposição por aqui!`,
  ].join('\n');
}

export function whatsappWelcomeHref(
  phone: string,
  params: {
    fullName: string;
    courseName: string;
    coursePrice: number;
    paymentMethod?: string;
  },
): string {
  const digits = phone.replace(/\D/g, '');
  const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(buildWelcomeMessage(params))}`;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function toDate(ts: Timestamp | Date | null | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate();
  }
  return null;
}

export function formatDateBR(ts: Timestamp | Date | null | undefined): string {
  const d = toDate(ts);
  if (!d) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeBR(ts: Timestamp | Date | null | undefined): string {
  const d = toDate(ts);
  if (!d) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function getDateRangeForPreset(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
): DateRange {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  switch (preset) {
    case 'today':
      return { start: startOfToday, end: endOfToday, label: 'Hoje' };
    case '7d': {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 6);
      return { start, end: endOfToday, label: 'Últimos 7 dias' };
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { start, end: endOfToday, label: 'Este Mês' };
    }
    case 'last_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start, end, label: 'Mês Anterior' };
    }
    case '90d': {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 89);
      return { start, end: endOfToday, label: 'Últimos 90 dias' };
    }
    case 'custom': {
      const start = customStart ? new Date(`${customStart}T00:00:00`) : null;
      const end = customEnd ? new Date(`${customEnd}T23:59:59.999`) : null;
      const label =
        customStart && customEnd
          ? `${customStart.split('-').reverse().join('/')} – ${customEnd.split('-').reverse().join('/')}`
          : 'Período Personalizado';
      return { start, end, label };
    }
    case 'all':
    default:
      return { start: null, end: null, label: 'Todo o Período' };
  }
}

export function isWithinDateRange(
  ts: Timestamp | Date | null | undefined,
  range: DateRange,
): boolean {
  if (!range.start && !range.end) return true;
  const d = toDate(ts);
  if (!d) return true;
  if (range.start && d < range.start) return false;
  if (range.end && d > range.end) return false;
  return true;
}

export function exportCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join(
      '\r\n',
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'admin_master':
      return 'Administrador Master';
    case 'diretor':
      return 'Diretor';
    case 'vendedor':
      return 'Vendedor';
    default:
      return role;
  }
}

export function commissionStatusLabel(status: string): string {
  switch (status) {
    case 'pendente':
      return 'Pendente';
    case 'aprovado':
      return 'Aprovada';
    case 'pago':
      return 'Paga';
    case 'cancelado':
      return 'Cancelada';
    default:
      return status;
  }
}

export function enrollmentStatusLabel(status: string): string {
  switch (status) {
    case 'ativa':
      return 'Ativa';
    case 'concluida':
      return 'Concluída';
    case 'cancelada':
      return 'Cancelada';
    default:
      return status;
  }
}

export function paymentMethodLabel(method?: string): string {
  switch (method) {
    case 'pix':
      return 'Pix';
    case 'cartao':
      return 'Cartão';
    case 'boleto':
      return 'Boleto';
    case 'outro':
      return 'Outro';
    default:
      return 'Pix';
  }
}

export function paymentStatusLabel(status?: string): string {
  switch (status) {
    case 'confirmado':
      return 'Pgto. Confirmado';
    case 'aguardando':
    default:
      return 'Aguardando Pgto.';
  }
}

export function auditActionLabel(action: string): string {
  switch (action) {
    case 'matricula_criada':
      return 'Matrícula criada';
    case 'pagamento_aluno_confirmado':
      return 'Pagamento do aluno confirmado';
    case 'pagamento_aluno_pendente':
      return 'Pagamento do aluno reaberto';
    case 'comissao_aprovada':
      return 'Comissão aprovada';
    case 'comissao_paga':
      return 'Comissão paga';
    case 'comissao_cancelada':
      return 'Comissão cancelada';
    case 'dados_editados':
      return 'Dados atualizados';
    default:
      return action;
  }
}
