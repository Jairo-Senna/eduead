import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  Clock,
  DollarSign,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  UserPlus,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { CommissionsView } from './components/CommissionsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ReportsView } from './components/ReportsView';
import { StudentRegistrationView } from './components/StudentRegistrationView';
import { StudentsTableView } from './components/StudentsTableView';
import { TeamManagementView } from './components/TeamManagementView';
import { auth, googleProvider } from './firebase/config';
import {
  subscribeAllUsers,
  subscribeMyProfile,
  subscribeStudents,
  subscribeTeamInvites,
  syncUserProfileOnSignIn,
} from './firebase/services';
import {
  AppSection,
  PeriodPreset,
  StudentEnrollment,
  TeamInvite,
  UserProfile,
} from './types/domain';
import { getDateRangeForPreset, roleLabel } from './utils/validators';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncingProfile, setSyncingProfile] = useState(false);

  const [section, setSection] = useState<AppSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dados em tempo real
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [students, setStudents] = useState<StudentEnrollment[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Estado compartilhado de período
  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const dateRange = useMemo(
    () => getDateRangeForPreset(preset, customStart, customEnd),
    [preset, customStart, customEnd],
  );

  useEffect(() => {
    let profileUnsub: (() => void) | undefined;

    const authUnsub = onAuthStateChanged(auth, async (user) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = undefined;
      }

      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      setSyncingProfile(true);
      try {
        const synced = await syncUserProfileOnSignIn(user);
        setProfile(synced);
        profileUnsub = subscribeMyProfile(user.uid, (next) => {
          if (next) setProfile(next);
        });
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Falha ao sincronizar perfil de acesso.',
        );
      } finally {
        setSyncingProfile(false);
        setAuthReady(true);
      }
    });

    return () => {
      authUnsub();
      if (profileUnsub) profileUnsub();
    };
  }, []);

  const isMasterAdmin = profile?.role === 'admin_master' && profile?.status === 'ativo';
  const isDirector = profile?.role === 'diretor' && profile?.status === 'ativo';
  const isDirectorOrMaster = isMasterAdmin || isDirector;
  const isActive = profile?.status === 'ativo';

  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || !isActive) {
      setUsers([]);
      setInvites([]);
      setStudents([]);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const unsubs: (() => void)[] = [];

    unsubs.push(
      subscribeStudents(firebaseUser.uid, isDirectorOrMaster, (list) => {
        setStudents(list);
        setLoadingData(false);
      }),
    );

    if (isDirectorOrMaster) {
      unsubs.push(subscribeAllUsers(setUsers));
      unsubs.push(subscribeTeamInvites(setInvites));
    } else {
      setUsers([profile]);
      setInvites([]);
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, firebaseUser, profile, isActive, isDirectorOrMaster]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/unauthorized-domain')) {
        setAuthError(
          `O domínio "${window.location.hostname}" ainda não está autorizado no projeto Firebase (eduea-2fc90). Acesse o Console do Firebase → Authentication → Settings → Domínios autorizados e adicione este domínio.`,
        );
      } else if (msg.includes('auth/popup-blocked')) {
        setAuthError(
          'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site e tente novamente.',
        );
      } else {
        setAuthError(msg || 'Não foi possível concluir o login com Google.');
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setSection('overview');
  };

  if (!authReady || syncingProfile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center mx-auto">
            <GraduationCap className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-700">Carregando sistema...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <LoginScreen onGoogleLogin={handleGoogleLogin} authError={authError} />;
  }

  // Usuário pendente ou inativo
  if (!isActive) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <Clock className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            {profile.status === 'pendente'
              ? 'Cadastro aguardando aprovação'
              : 'Acesso desativado'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {profile.status === 'pendente'
              ? `Sua conta (${profile.email}) foi registrada como vendedor e aguarda liberação do Diretor ou Administrador Master da escola.`
              : `O acesso para ${profile.email} encontra-se inativo no momento. Entre em contato com a diretoria da escola.`}
          </p>
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500 truncate">{profile.name}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: {
    id: AppSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }[] = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard, visible: true },
    { id: 'register_student', label: 'Cadastrar Aluno', icon: UserPlus, visible: true },
    {
      id: 'students',
      label: isDirectorOrMaster ? 'Todos os Alunos' : 'Meus Alunos',
      icon: Users,
      visible: true,
    },
    {
      id: 'commissions',
      label: isDirectorOrMaster ? 'Comissões' : 'Minhas Comissões',
      icon: DollarSign,
      visible: true,
    },
    { id: 'reports', label: 'Relatórios', icon: BarChart3, visible: true },
    {
      id: 'team',
      label: 'Equipe & Acessos',
      icon: UsersRound,
      visible: isDirectorOrMaster,
    },
  ];

  const visibleNavItems = navItems.filter((n) => n.visible);
  const activeNavTitle =
    visibleNavItems.find((n) => n.id === section)?.label || 'Visão Geral';

  const selectSection = (next: AppSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-950 text-slate-200 shrink-0 no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-semibold text-white whitespace-nowrap">
            EduGestão EAD
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Menu principal">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{profile.name}</p>
            <p className="text-xs text-slate-400 truncate">
              {roleLabel(profile.role)} · {profile.commissionRate}%
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-900 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Drawer Mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-slate-950 text-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-base font-semibold text-white">
                EduGestão EAD
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-3">
              <div>
                <p className="text-sm font-medium text-white truncate">{profile.name}</p>
                <p className="text-xs text-slate-400">{roleLabel(profile.role)}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-slate-800 text-slate-300 text-xs font-medium rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Área Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                EduGestão EAD
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {activeNavTitle}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => selectSection('register_student')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Cadastrar aluno
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto print-full">
          {section === 'overview' && (
            <OverviewDashboard
              currentUser={profile}
              isDirectorOrMaster={isDirectorOrMaster}
              students={students}
              users={users}
              loadingData={loadingData}
              preset={preset}
              onPresetChange={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomStartChange={setCustomStart}
              onCustomEndChange={setCustomEnd}
              dateRange={dateRange}
              onNavigateRegister={() => selectSection('register_student')}
              onNavigateStudents={() => selectSection('students')}
              onNavigateReports={() => selectSection('reports')}
            />
          )}

          {section === 'register_student' && (
            <StudentRegistrationView
              currentUser={profile}
              isDirectorOrMaster={isDirectorOrMaster}
              users={users}
              existingStudents={students}
              onNavigateToStudents={() => selectSection('students')}
            />
          )}

          {section === 'students' && (
            <StudentsTableView
              currentUser={profile}
              isDirectorOrMaster={isDirectorOrMaster}
              isMasterAdmin={isMasterAdmin}
              students={students}
              users={users}
              preset={preset}
              onPresetChange={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomStartChange={setCustomStart}
              onCustomEndChange={setCustomEnd}
              dateRange={dateRange}
              onNavigateRegister={() => selectSection('register_student')}
            />
          )}

          {section === 'commissions' && (
            <CommissionsView
              currentUser={profile}
              isDirectorOrMaster={isDirectorOrMaster}
              students={students}
              preset={preset}
              onPresetChange={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomStartChange={setCustomStart}
              onCustomEndChange={setCustomEnd}
              dateRange={dateRange}
            />
          )}

          {section === 'reports' && (
            <ReportsView
              currentUser={profile}
              isDirectorOrMaster={isDirectorOrMaster}
              students={students}
              users={users}
              preset={preset}
              onPresetChange={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomStartChange={setCustomStart}
              onCustomEndChange={setCustomEnd}
              dateRange={dateRange}
            />
          )}

          {section === 'team' && isDirectorOrMaster && (
            <TeamManagementView
              currentUser={profile}
              isMasterAdmin={isMasterAdmin}
              users={users}
              invites={invites}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
