import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Filter,
  Lock,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type {
  CatalogsMap,
  DashboardFilters,
  PriorityType,
  UserOption,
} from '../../types/siged';
import { MONTHS_2026 } from '../../utils/analytics';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  filters: DashboardFilters;
  onChangeFilters: (next: DashboardFilters) => void;
  onClearFilters: () => void;
  filteredCount: number;
  totalCount: number;
  userOptions: UserOption[];
  catalogs: CatalogsMap | null;
}

const WEEKS_1_52 = Array.from({ length: 52 }, (_, i) => i + 1);
const PRIORITIES: PriorityType[] = ['Alta', 'Media', 'Normal'];

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  open,
  onCloseMobile,
  filters,
  onChangeFilters,
  onClearFilters,
  filteredCount,
  totalCount,
  userOptions,
  catalogs,
}) => {
  const { user, isGlobalView } = useAuth();
  const [nameSearch, setNameSearch] = useState('');
  const deferredNameSearch = useDeferredValue(nameSearch);
  const [sections, setSections] = useState({
    months: true,
    priority: true,
    week: false,
    name: true,
    role: true,
    team: true,
    origin: true,
  });

  const toggleSection = (key: keyof typeof sections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleArrayValue = <T,>(arr: T[], value: T): T[] =>
    arr.includes(value) ? arr.filter((item) => item !== value) : [...arr, value];

  const hasActiveFilters =
    filters.months.length > 0 ||
    filters.priorities.length > 0 ||
    filters.weeks.length > 0 ||
    filters.userIds.length > 0 ||
    filters.roles.length > 0 ||
    filters.teams.length > 0 ||
    filters.origins.length > 0;

  const filteredUsers = useMemo(() => {
    const q = deferredNameSearch.trim().toLowerCase();
    if (!q) return userOptions;
    return userOptions.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q),
    );
  }, [userOptions, deferredNameSearch]);

  const rolesList = useMemo(() => {
    if (catalogs?.ROLES?.length) return catalogs.ROLES.map((c) => c.name);
    return Array.from(new Set(userOptions.map((u) => u.role_name))).sort();
  }, [catalogs, userOptions]);

  const teamsList = useMemo(() => {
    if (catalogs?.TEAMS?.length) return catalogs.TEAMS.map((c) => c.name);
    return Array.from(new Set(userOptions.map((u) => u.team_name))).sort();
  }, [catalogs, userOptions]);

  const originsList = useMemo(() => {
    if (catalogs?.ORIGINS?.length) return catalogs.ORIGINS.map((c) => c.name);
    return ['POA', 'PAA', 'Eventual'];
  }, [catalogs]);

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      {/* Encabezado de filtros */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3.5 py-2.5 bg-[#F8FAFC]">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#002060]" />
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-[#002060]">
              Filtros Activos
            </div>
            <div className="font-num text-[11px] font-semibold text-slate-600">
              {filteredCount} de {totalCount} reg.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClearFilters}
            disabled={!hasActiveFilters}
            className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3 w-3" />
            Limpiar
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-200 lg:hidden"
            aria-label="Cerrar filtros"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lista de 7 filtros colapsables */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
        {/* 1. Meses 2026 (4x3) */}
        <FilterSection
          title="Meses 2026"
          count={filters.months.length}
          open={sections.months}
          onToggle={() => toggleSection('months')}
        >
          <div className="grid grid-cols-4 gap-1">
            {MONTHS_2026.map((m) => {
              const active = filters.months.includes(m.num);
              return (
                <button
                  key={m.num}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      months: toggleArrayValue(filters.months, m.num),
                    })
                  }
                  className={`rounded-md py-1 text-center text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#002060] text-white shadow-sm'
                      : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </FilterSection>

        {/* 2. Prioridad */}
        <FilterSection
          title="Prioridad"
          count={filters.priorities.length}
          open={sections.priority}
          onToggle={() => toggleSection('priority')}
        >
          <div className="grid grid-cols-3 gap-1">
            {PRIORITIES.map((prio) => {
              const active = filters.priorities.includes(prio);
              const isAlta = prio === 'Alta';
              return (
                <button
                  key={prio}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      priorities: toggleArrayValue(filters.priorities, prio),
                    })
                  }
                  className={`rounded-md py-1 text-center text-[11px] font-semibold transition ${
                    active
                      ? isAlta
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#002060] text-white'
                      : isAlta
                        ? 'border border-red-200 bg-red-50/70 text-[#DC2626] hover:bg-red-100/70'
                        : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {prio}
                </button>
              );
            })}
          </div>
        </FilterSection>

        {/* 3. Semana (S1-S52 scrollable) */}
        <FilterSection
          title="Semana ISO (S1–S52)"
          count={filters.weeks.length}
          open={sections.week}
          onToggle={() => toggleSection('week')}
        >
          <div className="grid max-h-32 grid-cols-5 gap-1 overflow-y-auto pr-1">
            {WEEKS_1_52.map((w) => {
              const active = filters.weeks.includes(w);
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      weeks: toggleArrayValue(filters.weeks, w),
                    })
                  }
                  className={`font-num rounded py-0.5 text-center text-[10px] font-semibold transition ${
                    active
                      ? 'bg-[#002060] text-white'
                      : 'border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  S{w}
                </button>
              );
            })}
          </div>
        </FilterSection>

        {/* 4. Nombre (con buscador o bloqueado para Gestor) */}
        <FilterSection
          title="Nombre"
          count={isGlobalView ? filters.userIds.length : 0}
          locked={!isGlobalView}
          open={sections.name}
          onToggle={() => toggleSection('name')}
        >
          {!isGlobalView && user ? (
            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
              <span className="truncate">{user.full_name}</span>
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={nameSearch}
                  onChange={(e) => setNameSearch(e.target.value)}
                  placeholder="Buscar gestor..."
                  className="w-full rounded-md border border-[#E2E8F0] bg-white py-1 pl-7 pr-2 text-[11px] focus:border-[#002060] focus:outline-none"
                />
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {filteredUsers.map((u) => {
                  const active = filters.userIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          userIds: toggleArrayValue(filters.userIds, u.id),
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] font-medium transition ${
                        active
                          ? 'bg-[#002060] text-white'
                          : 'border border-transparent bg-slate-50 text-slate-700 hover:border-[#E2E8F0] hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{u.full_name}</span>
                      <span
                        className={`font-num ml-1 text-[10px] ${
                          active ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        @{u.username}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </FilterSection>

        {/* 5. Rol Técnico (bloqueado para Gestor) */}
        <FilterSection
          title="Rol Técnico"
          count={isGlobalView ? filters.roles.length : 0}
          locked={!isGlobalView}
          open={sections.role}
          onToggle={() => toggleSection('role')}
        >
          {!isGlobalView && user ? (
            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
              <span>{user.role_name}</span>
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {rolesList.map((role) => {
                const active = filters.roles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        roles: toggleArrayValue(filters.roles, role),
                      })
                    }
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#002060] text-white'
                        : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          )}
        </FilterSection>

        {/* 6. Equipo (bloqueado para Gestor) */}
        <FilterSection
          title="Equipo"
          count={isGlobalView ? filters.teams.length : 0}
          locked={!isGlobalView}
          open={sections.team}
          onToggle={() => toggleSection('team')}
        >
          {!isGlobalView && user ? (
            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
              <span>{user.team_name}</span>
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {teamsList.map((team) => {
                const active = filters.teams.includes(team);
                return (
                  <button
                    key={team}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        teams: toggleArrayValue(filters.teams, team),
                      })
                    }
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#002060] text-white'
                        : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {team}
                  </button>
                );
              })}
            </div>
          )}
        </FilterSection>

        {/* 7. Origen */}
        <FilterSection
          title="Origen"
          count={filters.origins.length}
          open={sections.origin}
          onToggle={() => toggleSection('origin')}
        >
          <div className="flex flex-wrap gap-1">
            {originsList.map((orig) => {
              const active = filters.origins.includes(orig);
              return (
                <button
                  key={orig}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      origins: toggleArrayValue(filters.origins, orig),
                    })
                  }
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#002060] text-white'
                      : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {orig}
                </button>
              );
            })}
          </div>
        </FilterSection>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          open ? 'w-64' : 'w-0 overflow-hidden'
        }`}
      >
        <div className="sticky top-14 h-[calc(100vh-3.5rem)] w-64">{content}</div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl">{content}</div>
        </div>
      )}
    </>
  );
});

interface FilterSectionProps {
  title: string;
  count: number;
  locked?: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const FilterSection: React.FC<FilterSectionProps> = ({
  title,
  count,
  locked,
  open,
  onToggle,
  children,
}) => (
  <div className="rounded-lg border border-[#E2E8F0] bg-white">
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[11px] font-bold text-[#0A2540] hover:bg-slate-50"
    >
      <span className="flex items-center gap-1.5">
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        )}
        <span>{title}</span>
        {locked && <Lock className="h-3 w-3 text-slate-400" />}
      </span>
      {count > 0 && (
        <span className="font-num rounded-full bg-[#002060] px-1.5 py-0.5 text-[10px] font-bold text-white">
          {count}
        </span>
      )}
    </button>
    {open && <div className="border-t border-[#E2E8F0] p-2">{children}</div>}
  </div>
);
