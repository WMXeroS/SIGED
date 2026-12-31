import React from 'react';
import {
  BarChart3,
  FolderKanban,
  Gauge,
  LogOut,
  ShieldCheck,
  Table2,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PROFILE_LABELS, type ActiveTab } from '../../types/siged';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  filteredCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  filteredCount,
}) => {
  const { user, logout, hasPermission } = useAuth();
  const canAccessAdmin = hasPermission('manageUsers') || hasPermission('manageCatalogs');

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    visible: boolean;
  }[] = [
    {
      id: 'indicadores',
      label: 'Indicadores',
      icon: <Gauge className="h-4 w-4" />,
      visible: true,
    },
    {
      id: 'desempeno',
      label: 'Desempeño',
      icon: <BarChart3 className="h-4 w-4" />,
      visible: true,
    },
    {
      id: 'tabla',
      label: 'Tabla de Datos',
      icon: <Table2 className="h-4 w-4" />,
      badge: filteredCount,
      visible: true,
    },
    {
      id: 'plan_trabajo',
      label: 'Plan de Trabajo',
      icon: <FolderKanban className="h-4 w-4" />,
      visible: true,
    },
    {
      id: 'admin',
      label: 'Administración',
      icon: <ShieldCheck className="h-4 w-4" />,
      visible: canAccessAdmin,
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#0A2540] bg-gradient-to-r from-[#002060] via-[#062458] to-[#0A2540] text-white shadow-sm">
      <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-3 sm:px-5">
        {/* Marca clickeable */}
        <button
          type="button"
          onClick={() => onSelectTab('indicadores')}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
            <span className="font-num text-sm font-bold tracking-tight text-white">SG</span>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white sm:text-base">
                SIGED
              </span>
              <span className="hidden text-xs font-medium text-blue-200 sm:inline">
                — Gestión de Desempeño
              </span>
            </div>
            <p className="hidden text-[10px] tracking-wide text-blue-200/80 md:block">
              Sistema Ejecutivo de Seguimiento y Analítica
            </p>
          </div>
        </button>

        {/* Navegación principal */}
        <nav className="flex items-center gap-1 overflow-x-auto py-1">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all sm:px-3 ${
                    active
                      ? 'bg-white text-[#002060] shadow-sm'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-num rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        active
                          ? 'bg-[#002060] text-white'
                          : 'bg-white/20 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        {/* Usuario actual + Cambiar Perfil */}
        {user && (
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1 ring-1 ring-white/15 lg:flex">
              <UserCircle2 className="h-4 w-4 text-blue-200" />
              <div className="leading-tight">
                <div className="text-xs font-semibold text-white">{user.full_name}</div>
                <div className="flex items-center gap-1.5 text-[10px] text-blue-200">
                  <span className="font-num">@{user.username}</span>
                  <span>•</span>
                  <span>{PROFILE_LABELS[user.profile]}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              title="Cerrar sesión y cambiar de perfil"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cambiar Perfil</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
