import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin_master' | 'diretor' | 'vendedor';
export type UserStatus = 'ativo' | 'pendente' | 'inativo';
export type CommissionStatus = 'pendente' | 'aprovado' | 'pago' | 'cancelado';
export type EnrollmentStatus = 'ativa' | 'concluida' | 'cancelada';
export type PaymentMethod = 'pix' | 'cartao' | 'boleto' | 'outro';
export type PaymentStatus = 'aguardando' | 'confirmado';
export type AuditAction =
  | 'matricula_criada'
  | 'pagamento_aluno_confirmado'
  | 'pagamento_aluno_pendente'
  | 'comissao_aprovada'
  | 'comissao_paga'
  | 'comissao_cancelada'
  | 'dados_editados';

export type PeriodPreset =
  | 'today'
  | '7d'
  | 'this_month'
  | 'last_month'
  | '90d'
  | 'all'
  | 'custom';

export interface DateRange {
  start: Date | null;
  end: Date | null;
  label: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  status: UserStatus;
  commissionRate: number;
  monthlyGoal: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TeamInvite {
  id: string;
  email: string;
  name: string;
  role: 'diretor' | 'vendedor';
  commissionRate: number;
  monthlyGoal: number;
  invitedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StudentEnrollment {
  id: string;
  fullName: string;
  cpf: string;
  email: string;
  whatsapp: string;
  courseName: string;
  coursePrice: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  commissionRate: number;
  commissionAmount: number;
  commissionStatus: CommissionStatus;
  enrollmentStatus: EnrollmentStatus;
  sellerId: string;
  sellerName: string;
  notes: string;
  paidAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AuditLog {
  id: string;
  action: AuditAction;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt: Timestamp | null;
}

export type AppSection =
  | 'overview'
  | 'register_student'
  | 'students'
  | 'commissions'
  | 'reports'
  | 'team';
