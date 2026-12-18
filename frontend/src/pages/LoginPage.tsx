import React, { useState } from 'react';
import { BarChart3, Eye, EyeOff, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF]">
      {/* Barra superior institucional */}
      <header className="flex h-12 w-full items-center justify-between bg-[#0A2540] px-5 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 ring-1 ring-white/15">
            <BarChart3 className="h-4 w-4 text-[#92D050]" />
          </div>
          <span className="font-num text-sm font-extrabold tracking-wide">SIGED</span>
          <span className="h-4 w-px bg-white/25" />
          <span className="text-xs font-medium text-blue-100/90">
            Gestión de Desempeño
          </span>
        </div>
        <span className="text-xs font-medium text-blue-100/90">
          Acceso institucional
        </span>
      </header>

      {/* Contenido central: tarjeta limpia */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[380px] rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-xs">
          <div className="border-b border-[#F1F5F9] pb-4">
            <h1 className="text-lg font-extrabold tracking-tight text-[#002060]">
              Iniciar sesión
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Ingresa tus credenciales asignadas para acceder al tablero.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-bold text-[#0A2540]"
              >
                Usuario
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ej. cmendoza"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#002060] focus:outline-none focus:ring-2 focus:ring-[#002060]/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-bold text-[#0A2540]"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2.5 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#002060] focus:outline-none focus:ring-2 focus:ring-[#002060]/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-[#002060]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#002060] py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0A2540] disabled:opacity-60"
            >
              {submitting ? 'Verificando...' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      </main>

      {/* Pie de página institucional */}
      <footer className="flex h-10 w-full items-center justify-between border-t border-[#E2E8F0] px-5 text-[11px] text-slate-400">
        <span>SIGED — Sistema Integral de Gestión del Desempeño</span>
        <span>Acceso corporativo restringido</span>
      </footer>
    </div>
  );
};
