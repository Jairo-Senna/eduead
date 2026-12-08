import React, { useMemo, useState } from 'react';
import { Check, Pencil, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import {
  deleteTeamInvite,
  updateUserAccount,
  upsertTeamInvite,
} from '../firebase/services';
import { TeamInvite, UserProfile, UserRole, UserStatus } from '../types/domain';
import {
  formatBRL,
  isValidEmail,
  roleLabel,
  SCHEMA_LIMITS,
} from '../utils/validators';

interface TeamManagementViewProps {
  currentUser: UserProfile;
  isMasterAdmin: boolean;
  users: UserProfile[];
  invites: TeamInvite[];
}

export const TeamManagementView: React.FC<TeamManagementViewProps> = ({
  currentUser,
  isMasterAdmin,
  users,
  invites,
}) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'vendedor' | 'diretor'>('vendedor');
  const [inviteCommission, setInviteCommission] = useState('15');
  const [inviteGoal, setInviteGoal] = useState('10000');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('vendedor');
  const [editStatus, setEditStatus] = useState<UserStatus>('ativo');
  const [editCommission, setEditCommission] = useState('15');
  const [editGoal, setEditGoal] = useState('10000');
  const [savingUser, setSavingUser] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.status === 'pendente'),
    [users],
  );

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setInviteSuccess(null);

    const emailClean = inviteEmail.trim().toLowerCase();
    if (!isValidEmail(emailClean)) {
      setInviteError('Informe um e-mail Google válido.');
      return;
    }
    if (inviteName.trim().length < SCHEMA_LIMITS.NAME_MIN) {
      setInviteError('Informe o nome do membro.');
      return;
    }

    const rate = Number(inviteCommission);
    const goal = Number(inviteGoal);
    if (!Number.isFinite(rate) || rate < 0 || rate > SCHEMA_LIMITS.COMMISSION_MAX) {
      setInviteError('Comissão deve estar entre 0% e 50%.');
      return;
    }

    setInviting(true);
    try {
      await upsertTeamInvite(currentUser.uid, {
        email: emailClean,
        name: inviteName.trim(),
        role: isMasterAdmin ? inviteRole : 'vendedor',
        commissionRate: rate,
        monthlyGoal: Number.isFinite(goal) ? goal : 10000,
      });
      setInviteSuccess(
        `Pré-autorização salva para ${emailClean}. Ao entrar com o Google, o acesso será liberado automaticamente.`,
      );
      setInviteEmail('');
      setInviteName('');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Erro ao criar convite.');
    } finally {
      setInviting(false);
    }
  };

  const handleApprovePending = async (u: UserProfile) => {
    await updateUserAccount(u.uid, {
      status: 'ativo',
      commissionRate: u.commissionRate,
      monthlyGoal: u.monthlyGoal,
    });
  };

  const openEditUser = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditCommission(String(u.commissionRate));
    setEditGoal(String(u.monthlyGoal));
    setEditError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    const rate = Number(editCommission);
    const goal = Number(editGoal);
    if (!Number.isFinite(rate) || rate < 0 || rate > SCHEMA_LIMITS.COMMISSION_MAX) {
      setEditError('Taxa de comissão deve ficar entre 0% e 50%.');
      return;
    }

    setSavingUser(true);
    try {
      await updateUserAccount(editingUser.uid, {
        name: editName.trim(),
        role: isMasterAdmin ? editRole : undefined,
        status: editStatus,
        commissionRate: rate,
        monthlyGoal: Number.isFinite(goal) ? goal : 10000,
      });
      setEditingUser(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    } finally {
      setSavingUser(false);
    }
  };

  const canEditTargetUser = (target: UserProfile): boolean => {
    if (isMasterAdmin) return true;
    return target.role === 'vendedor';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Equipe, Permissões e Comissões</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Pré-autorize contas Google de vendedores{isMasterAdmin ? ' e diretores' : ''} e configure percentuais de comissão e metas individuais
        </p>
      </div>

      {/* Formulário de pré-autorização por e-mail */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Pré-autorizar novo membro por e-mail Google
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            O usuário entrará com o Google usando este e-mail e receberá o cargo configurado imediatamente.
          </p>
        </div>

        <form onSubmit={handleCreateInvite} className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              E-mail Google *
            </label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="vendedor@gmail.com"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nome *</label>
            <input
              type="text"
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Nome completo"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Perfil</label>
            <select
              value={isMasterAdmin ? inviteRole : 'vendedor'}
              onChange={(e) => setInviteRole(e.target.value as 'vendedor' | 'diretor')}
              disabled={!isMasterAdmin}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
            >
              <option value="vendedor">Vendedor</option>
              {isMasterAdmin && <option value="diretor">Diretor</option>}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Comissão (%)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={50}
              value={inviteCommission}
              onChange={(e) => setInviteCommission(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Meta mensal (R$)
            </label>
            <input
              type="number"
              min={0}
              max={1000000}
              value={inviteGoal}
              onChange={(e) => setInviteGoal(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex items-center justify-between gap-4 pt-1">
            <div className="text-xs">
              {inviteError && <span className="text-rose-700">{inviteError}</span>}
              {inviteSuccess && <span className="text-emerald-700">{inviteSuccess}</span>}
            </div>
            <button
              type="submit"
              disabled={inviting}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {inviting ? 'Salvando convite...' : 'Pré-autorizar acesso'}
            </button>
          </div>
        </form>
      </div>

      {/* Solicitações pendentes */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-amber-950">
            Solicitações de acesso aguardando aprovação ({pendingUsers.length})
          </h3>
          <div className="divide-y divide-amber-200/70">
            {pendingUsers.map((u) => (
              <div
                key={u.uid}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{u.name}</p>
                  <p className="text-xs text-slate-600">{u.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApprovePending(u)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-md hover:bg-emerald-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Aprovar vendedor
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditUser(u)}
                    className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 text-xs font-medium rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Configurar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Convites aguardando primeiro login */}
      {invites.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Convites Pré-autorizados ({invites.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Nome</th>
                  <th className="py-2.5 px-4">E-mail</th>
                  <th className="py-2.5 px-4">Perfil</th>
                  <th className="py-2.5 px-4 text-right">Comissão</th>
                  <th className="py-2.5 px-4 text-right">Meta</th>
                  <th className="py-2.5 px-4 text-right">Remover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{inv.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{inv.email}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{roleLabel(inv.role)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {inv.commissionRate}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatBRL(inv.monthlyGoal)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {(isMasterAdmin || inv.role === 'vendedor') && (
                        <button
                          type="button"
                          onClick={() => deleteTeamInvite(inv.email)}
                          aria-label="Excluir convite"
                          className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Usuários cadastrados */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Membros Cadastrados ({users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Nome</th>
                <th className="py-2.5 px-4">E-mail</th>
                <th className="py-2.5 px-4">Perfil</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Comissão</th>
                <th className="py-2.5 px-4 text-right">Meta Mensal</th>
                <th className="py-2.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {u.name}
                    {u.uid === currentUser.uid && (
                      <span className="ml-2 text-xs text-slate-400">(você)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{u.email}</td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                    {roleLabel(u.role)}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        u.status === 'ativo'
                          ? 'text-emerald-700'
                          : u.status === 'pendente'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }
                    >
                      {u.status === 'ativo'
                        ? 'Ativo'
                        : u.status === 'pendente'
                          ? 'Pendente'
                          : 'Inativo'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {u.commissionRate}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatBRL(u.monthlyGoal)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {canEditTargetUser(u) ? (
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-700 px-2.5 py-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Protegido</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Painel exclusivo do Administrador Master */}
      {isMasterAdmin && (
        <div className="bg-slate-900 text-slate-100 rounded-xl p-6 space-y-2">
          <div className="flex items-center gap-2 text-blue-300 text-xs font-medium">
            <ShieldCheck className="w-4 h-4" />
            Administração Master (Desenvolvedor)
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sua conta master ({currentUser.email}) possui permissão total para gerenciar diretores, vendedores, comissões já pagas e exclusões excepcionais protegidas nas regras do Firestore.
          </p>
        </div>
      )}

      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">Editar Acesso</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nome</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Perfil</label>
                  <select
                    value={editRole}
                    disabled={!isMasterAdmin}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                  >
                    <option value="vendedor">Vendedor</option>
                    <option value="diretor">Diretor</option>
                    <option value="admin_master">Administrador Master</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as UserStatus)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="pendente">Pendente</option>
                    <option value="inativo">Inativo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Comissão (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={50}
                    value={editCommission}
                    onChange={(e) => setEditCommission(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Meta Mensal (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={editGoal}
                    onChange={(e) => setEditGoal(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {editError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  {editError}
                </p>
              )}

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:bg-blue-400 cursor-pointer"
                >
                  {savingUser ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
