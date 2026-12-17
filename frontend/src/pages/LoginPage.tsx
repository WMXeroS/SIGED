import React, { useState } from 'react';
import {
  ArrowRight,
  Lock,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ProfileType } from '../types/siged';

interface DemoCard {
  username: string;
  password: string;
  fullName: string;
  profile: ProfileType;
  profileLabel: string;
  role: string;
  team: string;
  accent: string;
}

const DEMO_CARDS: DemoCard[] = [
  {
    username: 'admin',
    password: 'admin123',
    fullName: 'Administrador SIGED',
    profile: 'admin',
    profileLabel: 'Administrador',
    role: 'Administrador',
    team: 'Estratégico',
    accent: 'border-[#002060]/30 bg-blue-50/60 text-[#002060]',
  },
  {
    username: 'subdirectora',
    password: 'siged123',
    fullName: 'Subdirectora RO',
    profile: 'subdirectora',
    profileLabel: 'Subdirectora / Evaluador',
    role: 'Experto',
    team: 'Estratégico',
    accent: 'border-emerald-200 bg-emerald-50/60 text-[#4D8B1F]',
  },
  {
    username: 'director',
    password: 'siged123',
    fullName: 'Director RO',
    profile: 'director',
    profileLabel: 'Director (Solo Lectura)',
    role: 'Especialista',
    team: 'Estratégico',
    accent: 'border-amber-200 bg-amber-50/60 text-[#A16207]',
  },
  {
    username: 'av',
    password: 'siged123',
    fullName: 'Adriana V.',
    profile: 'gestor',
    profileLabel: 'Gestor (Aislado)',
    role: 'Experto',
    team: 'Estratégico',
    accent: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  {
    username: 'pl',
    password: 'siged123',
    fullName: 'Pablo L.',
    profile: 'gestor',
    profileLabel: 'Gestor (Aislado)',
    role: 'Analista 1',
    team: 'Operativo',
    accent: 'border-slate-200 bg-slate-50 text-slate-700',
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (u: string, p: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(u, p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    await performLogin(username.trim(), password);
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-lg lg:grid-cols-12">
        {/* Panel institucional izquierdo */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-[#002060] via-[#062458] to-[#0A2540] p-7 text-white lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 ring-1 ring-white/20">
              <span className="font-num text-sm font-extrabold">SIGED</span>
              <span className="text-xs text-blue-200">Gestión de Desempeño</span>
            </div>

            <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight">
              Sistema Ejecutivo de Seguimiento y Analítica de Equipos
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-blue-100/90">
              Monitoreo en tiempo real de productividad semanal, calidad técnica,
              oportunidad de entregas, bonificaciones, penalizaciones y ranking completo
              de gestores.
            </p>

            <div className="mt-6 space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 rounded-lg bg-white/10 p-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#92D050]" />
                <span>Autenticación institucional JWT sin autorregistro público</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-white/10 p-2.5">
                <Users className="h-4 w-4 shrink-0 text-[#FACC15]" />
                <span>Control granular con 10 permisos y aislamiento estricto por perfil</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg bg-white/10 p-2.5">
                <UserCheck className="h-4 w-4 shrink-0 text-blue-200" />
                <span>Historial inmutable de evaluaciones y exportación Excel multi-hoja</span>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-white/15 pt-4 text-[11px] text-blue-200/80">
            Las cuentas son gestionadas exclusivamente por el Administrador institucional.
          </div>
        </div>

        {/* Panel derecho: formulario + acceso rápido demo */}
        <div className="p-6 sm:p-8 lg:col-span-7">
          <div className="mb-5">
            <h2 className="text-lg font-extrabold text-[#002060]">Iniciar Sesión</h2>
            <p className="text-xs text-slate-500">
              Ingrese su usuario institucional (ej. <code className="font-num">crojas</code>) y contraseña.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Usuario Institucional
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. crojas, cmendoza, avargas"
                  className="font-num w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#002060] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#002060] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#002060] py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#0A2540] disabled:opacity-60"
            >
              <span>{submitting ? 'Verificando credenciales...' : 'Ingresar a SIGED'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Tarjetas de acceso rápido demo por perfil */}
          <div className="mt-6 border-t border-[#E2E8F0] pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#002060]">
                <Shield className="h-3.5 w-3.5" />
                <span>Acceso Rápido Demo por Perfil</span>
              </div>
              <span className="text-[10px] text-slate-400">Clic para entrar</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_CARDS.map((card) => (
                <button
                  key={card.username}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setUsername(card.username);
                    setPassword(card.password);
                    void performLogin(card.username, card.password);
                  }}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left transition hover:border-[#002060] hover:bg-blue-50/30 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#0A2540]">
                      {card.fullName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                      <span className="font-num font-bold text-[#002060]">
                        @{card.username}
                      </span>
                      <span>•</span>
                      <span>{card.role}</span>
                    </div>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${card.accent}`}
                  >
                    {card.profileLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
