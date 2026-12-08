import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  AuditAction,
  AuditLog,
  CommissionStatus,
  EnrollmentStatus,
  PaymentMethod,
  PaymentStatus,
  StudentEnrollment,
  TeamInvite,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types/domain';
import {
  commissionStatusLabel,
  formatBRL,
  MASTER_ADMIN_EMAIL,
  paymentMethodLabel,
  paymentStatusLabel,
  SCHEMA_LIMITS,
} from '../utils/validators';
import { db, handleFirestoreError, OperationType } from './config';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function safeActorName(actor: UserProfile): string {
  const cleaned = clampString(actor.name || 'Usuário', SCHEMA_LIMITS.NAME_MAX);
  return cleaned.length >= 2 ? cleaned : 'Usuário';
}

function safeSummary(text: string): string {
  const cleaned = clampString(text, 240);
  return cleaned.length >= 3 ? cleaned : 'Atualização de registro';
}

export async function syncUserProfileOnSignIn(firebaseUser: User): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const emailLower = (firebaseUser.email || '').trim().toLowerCase();
  const userRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      return existingSnap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const isMaster = emailLower === MASTER_ADMIN_EMAIL;
  let invitedData: Partial<TeamInvite> | null = null;

  if (!isMaster && emailLower) {
    try {
      const inviteSnap = await getDoc(doc(db, 'team_invites', emailLower));
      if (inviteSnap.exists()) {
        invitedData = inviteSnap.data() as TeamInvite;
      }
    } catch {
      // Sem convite prévio ou leitura bloqueada — segue fluxo padrão de vendedor pendente
    }
  }

  const displayName = clampString(
    invitedData?.name || firebaseUser.displayName || emailLower.split('@')[0] || 'Usuário',
    SCHEMA_LIMITS.NAME_MAX,
  );
  const safeName = displayName.length >= 2 ? displayName : `${displayName} EAD`;

  const role: UserRole = isMaster
    ? 'admin_master'
    : invitedData?.role === 'diretor'
      ? 'diretor'
      : 'vendedor';

  const status: UserStatus = isMaster || invitedData ? 'ativo' : 'pendente';
  const commissionRate = clampNumber(
    invitedData?.commissionRate ?? 15,
    SCHEMA_LIMITS.COMMISSION_MIN,
    SCHEMA_LIMITS.COMMISSION_MAX,
  );
  const monthlyGoal = clampNumber(invitedData?.monthlyGoal ?? 10000, 0, SCHEMA_LIMITS.GOAL_MAX);

  const payload: Record<string, unknown> = {
    uid,
    name: safeName,
    email: emailLower,
    role,
    status,
    commissionRate,
    monthlyGoal,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (firebaseUser.photoURL) {
    payload.photoUrl = clampString(firebaseUser.photoURL, 500);
  }

  try {
    await setDoc(userRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  if (invitedData && emailLower) {
    try {
      await deleteDoc(doc(db, 'team_invites', emailLower));
    } catch {
      // Convite pode ser limpo posteriormente pelo diretor/admin
    }
  }

  try {
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export function subscribeMyProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeAllUsers(onData: (users: UserProfile[]) => void): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as UserProfile)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeTeamInvites(onData: (invites: TeamInvite[]) => void): () => void {
  const path = 'team_invites';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TeamInvite, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

function getCreatedMs(ts: Timestamp | null | undefined): number {
  if (!ts || typeof ts.toMillis !== 'function') return 0;
  return ts.toMillis();
}

export function subscribeStudents(
  uid: string,
  isDirectorOrMaster: boolean,
  onData: (students: StudentEnrollment[]) => void,
): () => void {
  const path = 'students';
  const q = isDirectorOrMaster
    ? query(collection(db, path), limit(500))
    : query(collection(db, path), where('sellerId', '==', uid), limit(500));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentEnrollment, 'id'>),
        }))
        .sort((a, b) => getCreatedMs(b.createdAt) - getCreatedMs(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export interface CreateStudentInput {
  fullName: string;
  cpf: string;
  email: string;
  whatsapp: string;
  courseName: string;
  coursePrice: number;
  paymentMethod: PaymentMethod;
  seller: UserProfile;
  actor: UserProfile;
  notes: string;
}

export async function createStudentEnrollment(input: CreateStudentInput): Promise<string> {
  const newRef = doc(collection(db, 'students'));
  const auditRef = doc(collection(db, 'students', newRef.id, 'audit_logs'));
  const path = `students/${newRef.id}`;
  const coursePrice =
    Math.round(clampNumber(input.coursePrice, 0, SCHEMA_LIMITS.PRICE_MAX) * 100) / 100;
  const commissionRate = clampNumber(
    input.seller.commissionRate,
    SCHEMA_LIMITS.COMMISSION_MIN,
    SCHEMA_LIMITS.COMMISSION_MAX,
  );
  const commissionAmount = Math.round(coursePrice * (commissionRate / 100) * 100) / 100;
  const trimmedCourse = clampString(input.courseName, SCHEMA_LIMITS.COURSE_TITLE_MAX);

  try {
    const batch = writeBatch(db);
    batch.set(newRef, {
      fullName: clampString(input.fullName, SCHEMA_LIMITS.FULL_NAME_MAX),
      cpf: clampString(input.cpf, 14),
      email: clampString(input.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      whatsapp: clampString(input.whatsapp, 15),
      courseName: trimmedCourse,
      coursePrice,
      paymentMethod: input.paymentMethod,
      paymentStatus: 'aguardando' as PaymentStatus,
      commissionRate,
      commissionAmount,
      commissionStatus: 'pendente' as CommissionStatus,
      enrollmentStatus: 'ativa' as EnrollmentStatus,
      sellerId: input.seller.uid,
      sellerName: clampString(input.seller.name, SCHEMA_LIMITS.NAME_MAX),
      notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(auditRef, {
      action: 'matricula_criada' as AuditAction,
      summary: safeSummary(
        `Curso "${trimmedCourse}" (${formatBRL(coursePrice)} · ${paymentMethodLabel(input.paymentMethod)}), vendedor ${input.seller.name}.`,
      ),
      actorUid: input.actor.uid,
      actorName: safeActorName(input.actor),
      actorRole: input.actor.role,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return newRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStudentBySeller(
  studentId: string,
  actor: UserProfile,
  updates: {
    fullName: string;
    cpf: string;
    email: string;
    whatsapp: string;
    courseName: string;
    paymentMethod: PaymentMethod;
    notes: string;
  },
): Promise<void> {
  const path = `students/${studentId}`;
  const auditRef = doc(collection(db, 'students', studentId, 'audit_logs'));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'students', studentId), {
      fullName: clampString(updates.fullName, SCHEMA_LIMITS.FULL_NAME_MAX),
      cpf: clampString(updates.cpf, 14),
      email: clampString(updates.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      whatsapp: clampString(updates.whatsapp, 15),
      courseName: clampString(updates.courseName, SCHEMA_LIMITS.COURSE_TITLE_MAX),
      paymentMethod: updates.paymentMethod,
      notes: clampString(updates.notes, SCHEMA_LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });

    batch.set(auditRef, {
      action: 'dados_editados' as AuditAction,
      summary: safeSummary(
        `Dados cadastrais atualizados pelo vendedor (${updates.courseName.trim()} · ${paymentMethodLabel(updates.paymentMethod)}).`,
      ),
      actorUid: actor.uid,
      actorName: safeActorName(actor),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateStudentByManager(
  studentId: string,
  currentStudent: Pick<
    StudentEnrollment,
    'commissionStatus' | 'paymentStatus' | 'enrollmentStatus'
  >,
  actor: UserProfile,
  updates: {
    fullName?: string;
    cpf?: string;
    email?: string;
    whatsapp?: string;
    courseName?: string;
    paymentMethod?: PaymentMethod;
    paymentStatus?: PaymentStatus;
    notes?: string;
    commissionStatus: CommissionStatus;
    enrollmentStatus: EnrollmentStatus;
  },
): Promise<void> {
  const path = `students/${studentId}`;
  const auditRef = doc(collection(db, 'students', studentId, 'audit_logs'));
  const payload: Record<string, unknown> = {
    commissionStatus: updates.commissionStatus,
    enrollmentStatus: updates.enrollmentStatus,
    updatedAt: serverTimestamp(),
  };

  if (updates.fullName !== undefined) {
    payload.fullName = clampString(updates.fullName, SCHEMA_LIMITS.FULL_NAME_MAX);
  }
  if (updates.cpf !== undefined) {
    payload.cpf = clampString(updates.cpf, 14);
  }
  if (updates.email !== undefined) {
    payload.email = clampString(updates.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
  }
  if (updates.whatsapp !== undefined) {
    payload.whatsapp = clampString(updates.whatsapp, 15);
  }
  if (updates.courseName !== undefined) {
    payload.courseName = clampString(updates.courseName, SCHEMA_LIMITS.COURSE_TITLE_MAX);
  }
  if (updates.paymentMethod !== undefined) {
    payload.paymentMethod = updates.paymentMethod;
  }
  if (updates.paymentStatus !== undefined) {
    payload.paymentStatus = updates.paymentStatus;
  }
  if (updates.notes !== undefined) {
    payload.notes = clampString(updates.notes, SCHEMA_LIMITS.NOTES_MAX);
  }

  if (updates.commissionStatus === 'pago') {
    if (currentStudent.commissionStatus !== 'pago') {
      payload.paidAt = serverTimestamp();
    }
  } else {
    payload.paidAt = deleteField();
  }

  const prevPaymentStatus: PaymentStatus = currentStudent.paymentStatus || 'aguardando';
  const nextPaymentStatus: PaymentStatus = updates.paymentStatus || prevPaymentStatus;
  const commChanged = updates.commissionStatus !== currentStudent.commissionStatus;
  const payChanged = updates.paymentStatus !== undefined && nextPaymentStatus !== prevPaymentStatus;

  let action: AuditAction = 'dados_editados';
  const parts: string[] = [];

  if (commChanged) {
    if (updates.commissionStatus === 'aprovado') action = 'comissao_aprovada';
    else if (updates.commissionStatus === 'pago') action = 'comissao_paga';
    else if (updates.commissionStatus === 'cancelado') action = 'comissao_cancelada';
    parts.push(`Comissão: ${commissionStatusLabel(updates.commissionStatus)}`);
  }

  if (payChanged) {
    if (!commChanged) {
      action =
        nextPaymentStatus === 'confirmado'
          ? 'pagamento_aluno_confirmado'
          : 'pagamento_aluno_pendente';
    }
    parts.push(`Aluno: ${paymentStatusLabel(nextPaymentStatus)}`);
  }

  if (updates.enrollmentStatus !== currentStudent.enrollmentStatus) {
    parts.push(`Matrícula: ${updates.enrollmentStatus}`);
  }

  if (parts.length === 0) {
    parts.push('Dados da matrícula revisados pela gestão');
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'students', studentId), payload);
    batch.set(auditRef, {
      action,
      summary: safeSummary(parts.join(' · ')),
      actorUid: actor.uid,
      actorName: safeActorName(actor),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchMarkCommissionsPaid(
  students: StudentEnrollment[],
  actor: UserProfile,
): Promise<number> {
  const eligible = students.filter(
    (s) => s.commissionStatus !== 'pago' && s.commissionStatus !== 'cancelado',
  );
  if (eligible.length === 0) return 0;

  // 2 operações por aluno (update + audit_log), mantendo o lote abaixo do limite de 500
  const chunkSize = 200;
  for (let i = 0; i < eligible.length; i += chunkSize) {
    const chunk = eligible.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const st of chunk) {
      batch.update(doc(db, 'students', st.id), {
        commissionStatus: 'pago',
        paidAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const auditRef = doc(collection(db, 'students', st.id, 'audit_logs'));
      batch.set(auditRef, {
        action: 'comissao_paga' as AuditAction,
        summary: safeSummary(
          `Quitação em lote para ${st.sellerName} (${formatBRL(st.commissionAmount)}).`,
        ),
        actorUid: actor.uid,
        actorName: safeActorName(actor),
        actorRole: actor.role,
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }
  return eligible.length;
}

export async function getStudentAuditLogs(studentId: string): Promise<AuditLog[]> {
  const path = `students/${studentId}/audit_logs`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AuditLog, 'id'>),
      }))
      .sort((a, b) => getCreatedMs(b.createdAt) - getCreatedMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertTeamInvite(
  invitedBy: string,
  data: {
    email: string;
    name: string;
    role: 'diretor' | 'vendedor';
    commissionRate: number;
    monthlyGoal: number;
  },
): Promise<void> {
  const emailLower = data.email.trim().toLowerCase();
  const path = `team_invites/${emailLower}`;
  try {
    await setDoc(doc(db, 'team_invites', emailLower), {
      email: emailLower,
      name: clampString(data.name, SCHEMA_LIMITS.NAME_MAX),
      role: data.role,
      commissionRate: clampNumber(
        data.commissionRate,
        SCHEMA_LIMITS.COMMISSION_MIN,
        SCHEMA_LIMITS.COMMISSION_MAX,
      ),
      monthlyGoal: clampNumber(data.monthlyGoal, 0, SCHEMA_LIMITS.GOAL_MAX),
      invitedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTeamInvite(email: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const path = `team_invites/${emailLower}`;
  try {
    await deleteDoc(doc(db, 'team_invites', emailLower));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateUserAccount(
  targetUid: string,
  data: {
    name?: string;
    role?: UserRole;
    status: UserStatus;
    commissionRate: number;
    monthlyGoal: number;
  },
): Promise<void> {
  const path = `users/${targetUid}`;
  const payload: Record<string, unknown> = {
    status: data.status,
    commissionRate: clampNumber(
      data.commissionRate,
      SCHEMA_LIMITS.COMMISSION_MIN,
      SCHEMA_LIMITS.COMMISSION_MAX,
    ),
    monthlyGoal: clampNumber(data.monthlyGoal, 0, SCHEMA_LIMITS.GOAL_MAX),
    updatedAt: serverTimestamp(),
  };
  if (data.name !== undefined) {
    payload.name = clampString(data.name, SCHEMA_LIMITS.NAME_MAX);
  }
  if (data.role !== undefined) {
    payload.role = data.role;
  }

  try {
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
