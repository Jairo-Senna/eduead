import React, { useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import loginStudioImg from '../assets/images/edtech_studio_login_1796516148816.jpg';

interface LoginScreenProps {
  onGoogleLogin: () => Promise<void>;
  authError: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onGoogleLogin, authError }) => {
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await onGoogleLogin();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Coluna visual editorial */}
      <div className="hidden lg:block lg:col-span-6 relative bg-slate-900 overflow-hidden">
        {!imgFailed ? (
          <img
            src={loginStudioImg}
            alt="Ambiente de gestão educacional EAD"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-90"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center p-12">
            <GraduationCap className="w-24 h-24 text-blue-400/50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-12 text-white">
          <p className="text-xs font-medium text-blue-300 tracking-wide mb-3">
            Plataforma Comercial e Acadêmica EAD
          </p>
          <h2 className="text-3xl font-semibold leading-tight max-w-lg text-balance">
            Cadastro de alunos, controle de comissões e desempenho comercial em um único painel.
          </h2>
          <p className="mt-4 text-sm text-slate-300 max-w-md leading-relaxed">
            Estruturado com permissões separadas para vendedores, direção da escola e administração master.
          </p>
        </div>
      </div>

      {/* Coluna de autenticação */}
      <div className="lg:col-span-6 flex flex-col justify-between p-8 sm:p-14 lg:p-20 bg-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <span className="font-display text-lg font-semibold text-slate-900 whitespace-nowrap">
            EduGestão EAD
          </span>
        </div>

        <div className="max-w-md w-full my-auto py-12">
          <h1 className="text-3xl font-semibold text-slate-900 tracking-tight text-balance">
            Acesse o sistema da escola
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            Entre com sua conta Google corporativa ou pessoal autorizada para registrar matrículas, acompanhar comissões e consultar relatórios por período.
          </p>

          <div className="mt-8 space-y-4">
            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="w-full flex items-center justify-between px-5 py-3.5 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {authError && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 leading-relaxed"
              >
                {authError}
              </div>
            )}
          </div>

          <div className="mt-10 pt-8 border-t border-slate-200 space-y-3">
            <p className="text-xs font-medium text-slate-900">Níveis de acesso disponíveis</p>
            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong className="text-slate-800 font-medium">Vendedor:</strong> cadastro de novos alunos, acompanhamento de vendas e relatório individual de comissões.
              </p>
              <p>
                <strong className="text-slate-800 font-medium">Diretor:</strong> visão consolidada de todos os vendedores, aprovação e pagamento de comissões e relatórios por período.
              </p>
              <p>
                <strong className="text-slate-800 font-medium">Administrador Master:</strong> gestão completa da plataforma, permissões de diretores e controle técnico.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          EduGestão EAD · Sistema Integrado de Matrículas e Comissões
        </p>
      </div>
    </div>
  );
};
