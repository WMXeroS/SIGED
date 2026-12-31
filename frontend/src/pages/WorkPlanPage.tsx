import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  FolderKanban,
  GanttChart,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Table2,
  Target,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { sigedApi } from '../api/client';
import { WorkPlanActivityModal } from '../components/workplan/WorkPlanActivityModal';
import { WorkPlanGantt } from '../components/workplan/WorkPlanGantt';
import { WorkPlanProjectModal } from '../components/workplan/WorkPlanProjectModal';
import { WorkPlanSnapshotsModal } from '../components/workplan/WorkPlanSnapshotsModal';
import type { UserOption } from '../types/siged';
import {
  EMPTY_FILTER_TOKEN,
  PLAN_TYPE_TABS,
  type PlanType,
  type WorkPlanActivity,
  type WorkPlanActivityCreatePayload,
  type WorkPlanActivityUpdatePayload,
  type WorkPlanCategory,
  type WorkPlanPermissions,
  type WorkPlanProject,
  type WorkPlanProjectCreatePayload,
  type WorkPlanProjectUpdatePayload,
  type WorkPlanResponsibleOption,
  type WorkPlanSubdirectionOption,
  type WorkPlanSummary,
  type WorkPlanViewMode,
} from '../types/workPlan';

interface WorkPlanPageProps {
  userOptions: UserOption[];
  onNotify: (msg: string) => void;
}

const PLAN_YEAR = 2026;

function fmtPctOpt(ratio: number | null | undefined, decimals = 2): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `${(ratio * 100).toFixed(decimals)}%`;
}

function fmtIntOpt(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val}${suffix}`;
}

function fmtDateOpt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y.slice(2)}`;
}

function fmtTextOpt(val: string | null | undefined): string {
  if (!val || !val.trim()) return '—';
  return val;
}

interface SubcategoryGroup {
  name: string | null;
  projects: WorkPlanProject[];
}

interface CategoryGroup {
  name: string;
  subcategories: SubcategoryGroup[];
  totalProjects: number;
  totalActivities: number;
}

export const WorkPlanPage: React.FC<WorkPlanPageProps> = ({ userOptions, onNotify }) => {
  // Filtros y estado de vista
  const [planType, setPlanType] = useState<PlanType>('plan_trabajo');
  const [subdirection, setSubdirection] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [validationStatus, setValidationStatus] = useState('');
  const [responsible, setResponsible] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [viewMode, setViewMode] = useState<WorkPlanViewMode>('split');
  const [showPlanTrabajoResponsibles, setShowPlanTrabajoResponsibles] = useState(false);

  // Datos reales desde la API
  const [permissions, setPermissions] = useState<WorkPlanPermissions>({
    can_edit: false,
    can_validate: false,
    can_delete: false,
    can_manage_categories: false,
    can_snapshot: false,
    scope: 'readonly',
  });
  const [categories, setCategories] = useState<WorkPlanCategory[]>([]);
  const [subdirections, setSubdirections] = useState<WorkPlanSubdirectionOption[]>([]);
  const [validationValues, setValidationValues] = useState<string[]>([]);
  const [responsibles, setResponsibles] = useState<WorkPlanResponsibleOption[]>([]);
  const [projects, setProjects] = useState<WorkPlanProject[]>([]);
  const [summary, setSummary] = useState<WorkPlanSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Acordeón de proyectos
  const [collapsedProjects, setCollapsedProjects] = useState<Record<number, boolean>>({});

  // Modales
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<WorkPlanProject | null>(null);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<WorkPlanActivity | null>(null);
  const [activityDefaultProjectId, setActivityDefaultProjectId] = useState<number | null>(null);
  const [snapshotsModalOpen, setSnapshotsModalOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 240);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    void sigedApi
      .getWorkPlanPermissions()
      .then(setPermissions)
      .catch(() => {
        // conserva defaults
      });
  }, []);

  const fetchMeta = useCallback(async () => {
    try {
      const [cats, subs, vals, resps] = await Promise.all([
        sigedApi.listWorkPlanCategories({ plan_year: PLAN_YEAR, plan_type: planType }),
        sigedApi.listWorkPlanSubdirections({ plan_year: PLAN_YEAR, plan_type: planType }),
        sigedApi.listWorkPlanValidations({ plan_year: PLAN_YEAR, plan_type: planType }),
        sigedApi.listWorkPlanResponsibles({ plan_year: PLAN_YEAR, plan_type: planType }),
      ]);
      setCategories(cats);
      setSubdirections(subs);
      setValidationValues(vals);
      setResponsibles(resps);
    } catch {
      // fetchPlanData reporta errores de red
    }
  }, [planType]);

  useEffect(() => {
    void fetchMeta();
  }, [fetchMeta]);

  const fetchPlanData = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      try {
        const params = {
          plan_year: PLAN_YEAR,
          plan_type: planType,
          subdirection,
          category_id: categoryId,
          validation_status: validationStatus,
          responsible,
          search: debouncedSearch,
        };
        const [projList, sumData] = await Promise.all([
          sigedApi.listWorkPlanProjects(params),
          sigedApi.getWorkPlanSummary(params),
        ]);
        setProjects(projList);
        setSummary(sumData);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Error cargando el Plan de Trabajo.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [planType, subdirection, categoryId, validationStatus, responsible, debouncedSearch, onNotify],
  );

  useEffect(() => {
    void fetchPlanData(summary === null);
  }, [fetchPlanData]);

  const handleChangePlanType = (nextType: PlanType) => {
    setPlanType(nextType);
    setSubdirection('');
    setCategoryId(null);
    setValidationStatus('');
    setResponsible('');
    setCollapsedProjects({});
  };

  const handleClearFilters = () => {
    setSubdirection('');
    setCategoryId(null);
    setValidationStatus('');
    setResponsible('');
    setSearchInput('');
    setDebouncedSearch('');
  };

  const hasActiveFilters =
    subdirection !== '' ||
    categoryId !== null ||
    validationStatus !== '' ||
    responsible !== '' ||
    debouncedSearch !== '';

  // Agrupación jerárquica Categoría -> Subcategoría -> Proyectos
  const hierarchy = useMemo<CategoryGroup[]>(() => {
    const l1Map = new Map<string, Map<string | null, WorkPlanProject[]>>();
    for (const p of projects) {
      const l1Name = p.parent_category_name || p.category_name || 'Sin Categoría';
      const l2Name = p.parent_category_name ? p.category_name : null;
      let subMap = l1Map.get(l1Name);
      if (!subMap) {
        subMap = new Map<string | null, WorkPlanProject[]>();
        l1Map.set(l1Name, subMap);
      }
      const list = subMap.get(l2Name) || [];
      list.push(p);
      subMap.set(l2Name, list);
    }

    const groups: CategoryGroup[] = [];
    for (const [l1Name, subMap] of l1Map.entries()) {
      const subcategories: SubcategoryGroup[] = [];
      let totalProjects = 0;
      let totalActivities = 0;
      for (const [subName, projList] of subMap.entries()) {
        subcategories.push({ name: subName, projects: projList });
        totalProjects += projList.length;
        totalActivities += projList.reduce((acc, p) => acc + p.activities.length, 0);
      }
      groups.push({ name: l1Name, subcategories, totalProjects, totalActivities });
    }
    return groups;
  }, [projects]);

  const toggleProject = (projectId: number) => {
    setCollapsedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const allCollapsed = useMemo(
    () => projects.length > 0 && projects.every((p) => collapsedProjects[p.id]),
    [projects, collapsedProjects],
  );

  const toggleExpandAll = () => {
    if (allCollapsed) {
      setCollapsedProjects({});
    } else {
      const next: Record<number, boolean> = {};
      for (const p of projects) next[p.id] = true;
      setCollapsedProjects(next);
    }
  };

  // CRUD
  const handleCreateProject = async (payload: WorkPlanProjectCreatePayload) => {
    await sigedApi.createWorkPlanProject(payload);
    await Promise.all([fetchPlanData(false), fetchMeta()]);
    onNotify('Proyecto creado en el Plan de Trabajo.');
  };

  const handleUpdateProject = async (id: number, payload: WorkPlanProjectUpdatePayload) => {
    await sigedApi.updateWorkPlanProject(id, payload);
    await Promise.all([fetchPlanData(false), fetchMeta()]);
    onNotify('Proyecto actualizado correctamente.');
  };

  const handleDeleteProject = async (project: WorkPlanProject) => {
    if (
      !window.confirm(
        `¿Eliminar el proyecto "${project.name.slice(0, 70)}" y sus ${project.activity_count} actividades?`,
      )
    ) {
      return;
    }
    try {
      await sigedApi.deleteWorkPlanProject(project.id);
      await Promise.all([fetchPlanData(false), fetchMeta()]);
      onNotify('Proyecto eliminado.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo eliminar el proyecto.');
    }
  };

  const handleCreateActivity = async (payload: WorkPlanActivityCreatePayload) => {
    await sigedApi.createWorkPlanActivity(payload);
    await Promise.all([fetchPlanData(false), fetchMeta()]);
    onNotify('Actividad creada.');
  };

  const handleUpdateActivity = async (id: number, payload: WorkPlanActivityUpdatePayload) => {
    await sigedApi.updateWorkPlanActivity(id, payload);
    await Promise.all([fetchPlanData(false), fetchMeta()]);
    onNotify('Actividad actualizada.');
  };

  const handleDeleteActivity = async (act: WorkPlanActivity) => {
    if (!window.confirm(`¿Eliminar la actividad "${act.description.slice(0, 70)}"?`)) {
      return;
    }
    try {
      await sigedApi.deleteWorkPlanActivity(act.id);
      await Promise.all([fetchPlanData(false), fetchMeta()]);
      onNotify('Actividad eliminada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo eliminar la actividad.');
    }
  };

  const openNewActivityForProject = (projectId: number) => {
    setEditingActivity(null);
    setActivityDefaultProjectId(projectId);
    setActivityModalOpen(true);
  };

  const openEditActivity = (project: WorkPlanProject, act: WorkPlanActivity) => {
    setActivityDefaultProjectId(project.id);
    setEditingActivity(act);
    setActivityModalOpen(true);
  };

  const renderDaysLimit = (act: WorkPlanActivity) => {
    const val = act.days_remaining;
    if (val === null) return <span className="text-[11px] text-slate-400">—</span>;
    if (act.is_overdue || val < 0) {
      return (
        <span className="font-num inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-[#DC2626] ring-1 ring-red-200">
          {val}d
        </span>
      );
    }
    if (val <= 15) {
      return (
        <span className="font-num inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-[#A16207] ring-1 ring-amber-200">
          +{val}d
        </span>
      );
    }
    return (
      <span className="font-num inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
        +{val}d
      </span>
    );
  };

  const renderValidation = (val: string | null) => {
    if (!val || !val.trim()) {
      return <span className="text-[11px] text-slate-400">—</span>;
    }
    const low = val.trim().toLowerCase();
    const cls = low.includes('validad') || low.includes('aprobad')
      ? 'bg-[#92D050]/20 text-[#3F7318] ring-[#92D050]/60'
      : low.includes('observ') || low.includes('rechaz')
        ? 'bg-red-50 text-[#DC2626] ring-red-200'
        : 'bg-slate-100 text-slate-700 ring-slate-300';
    return (
      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${cls}`}>
        {val}
      </span>
    );
  };

  const renderAssignments = (
    act: WorkPlanActivity,
    types: ('responsable' | 'coordinador' | 'responsable_corte')[],
  ) => {
    const items = act.assignments.filter((a) =>
      types.includes(a.assignment_type as 'responsable' | 'coordinador' | 'responsable_corte'),
    );
    if (items.length === 0) {
      return <span className="text-[11px] text-slate-400">—</span>;
    }
    return (
      <div className="flex flex-wrap gap-1">
        {items.map((a, i) => {
          const isCoord = a.assignment_type === 'coordinador';
          const labelType =
            a.assignment_type === 'responsable_corte'
              ? 'Responsable corte (AJ)'
              : isCoord
                ? 'Coordinador'
                : 'Responsable';
          return (
            <span
              key={`${a.assignment_type}-${a.id ?? i}`}
              title={a.role_title ? `${labelType} — ${a.role_title}` : labelType}
              className={
                !isCoord
                  ? 'inline-flex items-center rounded-md bg-[#EEF2F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#002060] ring-1 ring-blue-200/70'
                  : 'inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200'
              }
            >
              {isCoord ? `Coord: ${a.person_name}` : a.person_name}
            </span>
          );
        })}
      </div>
    );
  };

  const parentCategories = useMemo(
    () => categories.filter((c) => c.parent_id === null),
    [categories],
  );
  const childCategoriesByParent = useMemo(() => {
    const map = new Map<number, WorkPlanCategory[]>();
    for (const c of categories) {
      if (c.parent_id !== null) {
        const arr = map.get(c.parent_id) || [];
        arr.push(c);
        map.set(c.parent_id, arr);
      }
    }
    return map;
  }, [categories]);

  const hasGantt = planType !== 'levantamiento';
  const showMatrix = !hasGantt || viewMode === 'split' || viewMode === 'matrix';
  const showGantt = hasGantt && (viewMode === 'split' || viewMode === 'gantt');
  const showActionsCol = permissions.can_edit || permissions.can_delete;

  const projVal = summary?.projected_progress ?? null;
  const effVal = summary?.effective_progress ?? null;
  const totalW26 = summary?.total_weight_2026 ?? null;
  const totalWeightedExec = summary?.total_weighted_executed ?? null;
  const weightedRatio = summary?.weighted_progress_ratio ?? null;

  return (
    <div className="space-y-3">
      {/* Cabecera + Tabs de etapa + Filtros */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#002060] text-white">
              <FolderKanban className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-[#002060]">
                Plan de Trabajo {PLAN_YEAR}
              </h1>
              <p className="text-[11px] text-slate-500">
                Seguimiento matricial y cronograma Gantt con datos reales por etapa
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSnapshotsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#002060]/40 hover:bg-[#F8FAFC] hover:text-[#002060]"
            >
              <Camera className="h-3.5 w-3.5 text-[#002060]" />
              <span>Cierres Mensuales</span>
            </button>

            {permissions.can_edit && (
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0A2540]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo Proyecto</span>
              </button>
            )}
          </div>
        </div>

        {/* Selector de etapa + Toggle de vista */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
          <div className="inline-flex flex-wrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs font-semibold">
            {PLAN_TYPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleChangePlanType(tab.id)}
                className={`rounded-md px-3 py-1.5 transition ${
                  planType === tab.id
                    ? 'bg-[#002060] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasGantt && (
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs font-semibold">
              {(
                [
                  { id: 'split', label: 'Tabla + Gantt', icon: <Columns2 className="h-3.5 w-3.5" /> },
                  { id: 'matrix', label: 'Solo Matriz', icon: <Table2 className="h-3.5 w-3.5" /> },
                  { id: 'gantt', label: 'Solo Cronograma', icon: <GanttChart className="h-3.5 w-3.5" /> },
                ] as { id: WorkPlanViewMode; label: string; icon: React.ReactNode }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setViewMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                    viewMode === opt.id
                      ? 'bg-white text-[#002060] shadow-2xs ring-1 ring-[#E2E8F0]'
                      : 'text-slate-600 hover:text-[#002060]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filtros compactos basados únicamente en valores reales */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
          {/* Subdirección (valores reales distintos de BD) */}
          <select
            value={subdirection}
            onChange={(e) => setSubdirection(e.target.value)}
            className="max-w-[260px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#002060] focus:outline-none"
            aria-label="Filtrar por subdirección"
          >
            <option value="">Subdirección: Todas</option>
            {subdirections.map((s) => (
              <option key={s.value} value={s.value}>
                {s.value.replace(/\n/g, ' / ')} ({s.activity_count})
              </option>
            ))}
            <option value={EMPTY_FILTER_TOKEN}>Sin subdirección (—)</option>
          </select>

          {/* Categoría */}
          <select
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
            className="max-w-[220px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#002060] focus:outline-none"
            aria-label="Filtrar por categoría"
          >
            <option value="">Categoría: Todas</option>
            {parentCategories.map((c) => (
              <React.Fragment key={c.id}>
                <option value={String(c.id)}>{c.name}</option>
                {(childCategoriesByParent.get(c.id) || []).map((sub) => (
                  <option key={sub.id} value={String(sub.id)}>
                    &nbsp;&nbsp;↳ {sub.name}
                  </option>
                ))}
              </React.Fragment>
            ))}
          </select>

          {/* Validación (solo valores reales existentes en BD + vacío) */}
          <select
            value={validationStatus}
            onChange={(e) => setValidationStatus(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#002060] focus:outline-none"
            aria-label="Filtrar por validación"
          >
            <option value="">Validación: Todas</option>
            {validationValues.map((val) => (
              <option key={val} value={val}>
                {val}
              </option>
            ))}
            <option value={EMPTY_FILTER_TOKEN}>Sin validación (—)</option>
          </select>

          {/* Responsable (Y/Z en Plan de Trabajo, AJ/Y/Z en Levantamiento, R/S en Plan de Acción) */}
          <select
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
            className="max-w-[210px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#002060] focus:outline-none"
            aria-label="Filtrar por responsable"
          >
            <option value="">Responsable: Todos</option>
            {responsibles.map((r) => (
              <option key={r.person_name} value={r.person_name}>
                {r.person_name} ({r.activity_count})
              </option>
            ))}
          </select>

          {/* Buscador */}
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar proyecto, actividad, producto, rol o responsable..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:border-[#002060] focus:outline-none"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70"
            >
              <RotateCcw className="h-3 w-3" />
              Limpiar
            </button>
          )}
        </div>
      </section>

      {/* KPIs compactos fieles a cada hoja visible */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {planType === 'levantamiento' ? (
          <>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Peso 2026</span>
                <Target className="h-3.5 w-3.5 text-[#002060]" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="font-num text-2xl font-bold text-[#002060]">
                  {totalW26 !== null ? `${(totalW26 * 100).toFixed(2)}%` : '—'}
                </span>
                <span className="font-num text-[10px] text-slate-400">
                  Pond.Ej: {totalWeightedExec !== null ? `${(totalWeightedExec * 100).toFixed(2)}%` : '—'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Avance Pond.</span>
                <TrendingUp className="h-3.5 w-3.5 text-[#4D8B1F]" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="font-num text-2xl font-bold text-[#4D8B1F]">
                  {weightedRatio !== null ? `${(weightedRatio * 100).toFixed(2)}%` : '—'}
                </span>
              </div>
              {weightedRatio !== null && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, weightedRatio * 100))}%` }}
                    className="h-full rounded-full bg-[#92D050] transition-all"
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Avance Proyectado</span>
                <Target className="h-3.5 w-3.5 text-[#002060]" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="font-num text-2xl font-bold text-[#002060]">
                  {projVal !== null ? `${(projVal * 100).toFixed(2)}%` : '—'}
                </span>
              </div>
              {projVal !== null && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, projVal * 100))}%` }}
                    className="h-full rounded-full bg-[#002060]/75 transition-all"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Avance Efectivo</span>
                <TrendingUp className="h-3.5 w-3.5 text-[#4D8B1F]" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="font-num text-2xl font-bold text-[#4D8B1F]">
                  {effVal !== null ? `${(effVal * 100).toFixed(2)}%` : '—'}
                </span>
                {planType === 'plan_accion' && totalWeightedExec !== null && (
                  <span className="font-num text-[10px] text-slate-500">
                    Col. Pond.Ej: {(totalWeightedExec * 100).toFixed(2)}%
                  </span>
                )}
              </div>
              {effVal !== null && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, effVal * 100))}%` }}
                    className="h-full rounded-full bg-[#92D050] transition-all"
                  />
                </div>
              )}
            </div>
          </>
        )}

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Proyectos</span>
            <Layers className="h-3.5 w-3.5 text-[#002060]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-1">
            <span className="font-num text-2xl font-bold text-[#002060]">
              {summary?.total_projects ?? 0}
            </span>
            <span className="font-num text-[10px] text-slate-400">
              {summary?.total_activities ?? 0} activ.
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Actividades Vencidas</span>
            <CalendarClock className="h-3.5 w-3.5 text-[#DC2626]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-1">
            <span
              className={`font-num text-2xl font-bold ${
                (summary?.overdue_activities ?? 0) > 0 ? 'text-[#DC2626]' : 'text-[#002060]'
              }`}
            >
              {summary?.overdue_activities ?? 0}
            </span>
            <span className="font-num text-[10px] text-slate-400">
              de {summary?.total_activities ?? 0}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Sin Validación</span>
            <Clock className="h-3.5 w-3.5 text-slate-500" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-1">
            <span className="font-num text-2xl font-bold text-slate-700">
              {summary?.without_validation ?? 0}
            </span>
            <span className="font-num text-[10px] text-slate-500">
              <strong className="text-[#4D8B1F]">{summary?.with_validation ?? 0}</strong> con texto
            </span>
          </div>
        </div>
      </section>

      {/* Contenido principal */}
      {loading ? (
        <div className="flex h-64 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#002060]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Cargando Plan de Trabajo {PLAN_YEAR}...</span>
        </div>
      ) : (
        <div className="space-y-3">
          {showMatrix && (
            <section className="rounded-xl border border-[#E2E8F0] bg-white shadow-2xs overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="flex items-center gap-2">
                  <Table2 className="h-4 w-4 text-[#002060]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#002060]">
                    Matriz Jerárquica —{' '}
                    {PLAN_TYPE_TABS.find((t) => t.id === planType)?.label}
                  </span>
                  {refreshing && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#002060]" />}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-num">
                    {projects.length} proyectos ·{' '}
                    {projects.reduce((s, p) => s + p.activities.length, 0)} actividades
                  </span>
                  {planType === 'plan_trabajo' && (
                    <button
                      type="button"
                      onClick={() => setShowPlanTrabajoResponsibles((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                        showPlanTrabajoResponsibles
                          ? 'border-[#002060] bg-[#EEF2F9] text-[#002060]'
                          : 'border-[#E2E8F0] bg-white text-slate-600 hover:text-[#002060]'
                      }`}
                      title="Mostrar u ocultar columnas Y/Z de responsables y coordinadores"
                    >
                      <Users className="h-3 w-3" />
                      <span>Mostrar responsables</span>
                    </button>
                  )}
                  {projects.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleExpandAll}
                      className="rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#002060]"
                    >
                      {allCollapsed ? 'Expandir todo' : 'Contraer todo'}
                    </button>
                  )}
                </div>
              </div>

              {hierarchy.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center gap-1 text-xs text-slate-500">
                  <span>No se encontraron proyectos con los filtros aplicados.</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="font-semibold text-[#002060] underline"
                    >
                      Restablecer filtros
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-20 bg-[#002060] text-[10px] font-semibold uppercase tracking-wider text-white">
                      <tr>
                        <th className="w-12 px-2.5 py-2.5 text-center">No.</th>
                        <th className="min-w-[260px] px-2.5 py-2.5">
                          Proyecto / Actividad &amp; Producto Esperado
                        </th>
                        <th className="min-w-[165px] px-2.5 py-2.5">
                          Subdirección / Áreas / Recurso
                        </th>
                        <th className="w-32 px-2.5 py-2.5">Fechas / Días / Meses</th>
                        <th className="w-36 px-2.5 py-2.5 text-right">
                          {planType === 'plan_accion'
                            ? 'Pond. / Meta 26 / Ejec. 26'
                            : 'Pond. / 2025 / 2026 / Ejec.'}
                        </th>

                        {planType === 'plan_accion' && (
                          <>
                            <th className="min-w-[160px] px-2.5 py-2.5">Rol Resp. / Rol Coord.</th>
                            <th className="min-w-[150px] px-2.5 py-2.5">Responsables / Coord.</th>
                            <th className="w-24 px-2.5 py-2.5 text-center">Validación / Mes</th>
                            <th className="w-28 px-2.5 py-2.5 text-right">Av. Proy. / Efec.</th>
                          </>
                        )}

                        {planType === 'levantamiento' && (
                          <th className="min-w-[160px] px-2.5 py-2.5">Responsables</th>
                        )}

                        {planType === 'plan_trabajo' && (
                          <>
                            {showPlanTrabajoResponsibles && (
                              <th className="min-w-[155px] px-2.5 py-2.5">Responsables / Coord.</th>
                            )}
                            <th className="w-24 px-2.5 py-2.5 text-center">Validación / Mes</th>
                            <th className="w-28 px-2.5 py-2.5 text-right">Av. Proy. / Efec.</th>
                          </>
                        )}

                        <th className="w-24 px-2.5 py-2.5 text-center">Días Límite</th>
                        {showActionsCol && (
                          <th className="w-24 px-2.5 py-2.5 text-right">Acciones</th>
                        )}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#E2E8F0]">
                      {hierarchy.map((catGroup) => {
                        const baseCols =
                          planType === 'plan_accion'
                            ? 10
                            : planType === 'levantamiento'
                              ? 7
                              : showPlanTrabajoResponsibles
                                ? 9
                                : 8;
                        const colSpan = baseCols + (showActionsCol ? 1 : 0);

                        return (
                          <React.Fragment key={catGroup.name}>
                            {/* Categoría nivel 1 */}
                            <tr className="bg-[#EEF2F9] text-[#002060]">
                              <td
                                colSpan={colSpan}
                                className="px-3 py-2 font-bold text-[11px] uppercase tracking-wide"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span>{catGroup.name}</span>
                                  <span className="font-num text-[10px] font-semibold text-slate-600 normal-case">
                                    {catGroup.totalProjects} proyectos · {catGroup.totalActivities} actividades
                                  </span>
                                </div>
                              </td>
                            </tr>

                            {catGroup.subcategories.map((subGroup) => (
                              <React.Fragment key={`${catGroup.name}-${subGroup.name ?? 'root'}`}>
                                {subGroup.name && (
                                  <tr className="bg-slate-100/80 text-slate-700">
                                    <td colSpan={colSpan} className="px-5 py-1.5 text-[11px] font-semibold">
                                      ↳ {subGroup.name}
                                    </td>
                                  </tr>
                                )}

                                {subGroup.projects.map((project) => {
                                  const collapsed = Boolean(collapsedProjects[project.id]);
                                  return (
                                    <React.Fragment key={project.id}>
                                      {/* Fila de Proyecto */}
                                      <tr className="bg-[#F8FAFC] hover:bg-blue-50/40 border-t border-[#E2E8F0]">
                                        <td className="font-num px-2.5 py-2 text-center font-bold text-[#002060] align-top">
                                          {project.item_number ?? '—'}
                                        </td>
                                        <td colSpan={baseCols - 2} className="px-2.5 py-2 align-top">
                                          <div className="flex items-start gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => toggleProject(project.id)}
                                              className="mt-0.5 rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-[#002060]"
                                              aria-label="Expandir o contraer proyecto"
                                            >
                                              {collapsed ? (
                                                <ChevronRight className="h-3.5 w-3.5" />
                                              ) : (
                                                <ChevronDown className="h-3.5 w-3.5" />
                                              )}
                                            </button>
                                            <div className="min-w-0 flex-1">
                                              <div className="font-bold text-slate-900 leading-snug">
                                                {project.name}
                                              </div>
                                              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[10px] text-slate-500 font-num">
                                                <span>{project.activity_count} actividades</span>
                                                {planType !== 'plan_accion' && (
                                                  <>
                                                    <span>Peso Total: {fmtPctOpt(project.weight_total, 4)}</span>
                                                    <span>Peso 2025: {fmtPctOpt(project.weight_2025, 4)}</span>
                                                    <span>Peso 2026: {fmtPctOpt(project.weight_2026, 4)}</span>
                                                  </>
                                                )}
                                                {project.weighted_executed_pct !== null && (
                                                  <span className="font-semibold text-[#002060]">
                                                    Pond.Ej: {fmtPctOpt(project.weighted_executed_pct, 2)}
                                                  </span>
                                                )}
                                                {project.projected_progress !== null && (
                                                  <span>Proy.: {fmtPctOpt(project.projected_progress, 2)}</span>
                                                )}
                                                {project.effective_progress !== null && (
                                                  <span className="font-semibold text-[#4D8B1F]">
                                                    Efec.: {fmtPctOpt(project.effective_progress, 2)}
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        </td>

                                        <td className="px-2.5 py-2 text-center align-top">
                                          {project.overdue_count > 0 ? (
                                            <span className="font-num inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-[#DC2626] ring-1 ring-red-200">
                                              {project.overdue_count} venc.
                                            </span>
                                          ) : (
                                            <span className="text-[11px] text-slate-400">—</span>
                                          )}
                                        </td>

                                        {showActionsCol && (
                                          <td className="px-2.5 py-2 text-right align-top">
                                            <div className="inline-flex items-center gap-1">
                                              {permissions.can_edit && (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() => openNewActivityForProject(project.id)}
                                                    className="rounded p-1 text-[#002060] hover:bg-blue-100"
                                                    title="Agregar actividad"
                                                  >
                                                    <Plus className="h-3.5 w-3.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setEditingProject(project);
                                                      setProjectModalOpen(true);
                                                    }}
                                                    className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-[#002060]"
                                                    title="Editar proyecto"
                                                  >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                  </button>
                                                </>
                                              )}
                                              {permissions.can_delete && (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleDeleteProject(project)}
                                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                                  title="Eliminar proyecto"
                                                >
                                                  <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        )}
                                      </tr>

                                      {/* Actividades hijas */}
                                      {!collapsed &&
                                        project.activities.map((act, idx) => (
                                          <tr
                                            key={act.id}
                                            className={`bg-white hover:bg-slate-50/90 text-[11px] ${
                                              act.is_overdue ? 'border-l-2 border-l-[#DC2626]' : ''
                                            }`}
                                          >
                                            <td className="font-num px-2.5 py-2 text-center text-[10px] text-slate-400 align-top">
                                              {project.item_number ?? '•'}.{idx + 1}
                                            </td>

                                            {/* Actividad y Producto Esperado */}
                                            <td className="px-2.5 py-2 align-top">
                                              <div className="font-medium text-slate-800 leading-snug">
                                                {act.description}
                                              </div>
                                              <div className="mt-0.5 text-[10px] text-slate-500">
                                                <span className="font-semibold text-slate-600">Producto:</span>{' '}
                                                {fmtTextOpt(act.expected_product)}
                                              </div>
                                            </td>

                                            {/* Subdirección / Áreas / Recurso */}
                                            <td className="px-2.5 py-2 align-top text-[10px] text-slate-600 space-y-0.5">
                                              <div className="whitespace-pre-line font-medium text-slate-700 leading-snug">
                                                {fmtTextOpt(act.dnri_subdirection)}
                                              </div>
                                              <div>
                                                <span className="text-slate-400">Área:</span>{' '}
                                                {fmtTextOpt(act.responsible_area)}
                                                {planType !== 'plan_accion' && (
                                                  <>
                                                    {' · '}
                                                    <span className="text-slate-400">Interac.:</span>{' '}
                                                    {fmtTextOpt(act.interacting_area)}
                                                  </>
                                                )}
                                              </div>
                                              <div>
                                                <span className="text-slate-400">Rec.:</span>{' '}
                                                {fmtTextOpt(act.required_resource)}
                                              </div>
                                            </td>

                                            {/* Fechas / Días / Meses */}
                                            <td className="font-num px-2.5 py-2 align-top text-[10px] text-slate-600 whitespace-nowrap space-y-0.5">
                                              <div>Ini: {fmtDateOpt(act.start_date)}</div>
                                              <div>Fin: {fmtDateOpt(act.end_date)}</div>
                                              <div className="text-slate-400">
                                                Lab: {fmtIntOpt(act.working_days)} · Días:{' '}
                                                {fmtIntOpt(act.nro_dias)} · Meses:{' '}
                                                {fmtIntOpt(act.nro_meses)}
                                              </div>
                                            </td>

                                            {/* Porcentajes literales */}
                                            <td className="font-num px-2.5 py-2 text-right align-top text-[10px] space-y-0.5 whitespace-nowrap">
                                              <div className="text-slate-500">
                                                Pond: {fmtPctOpt(act.project_weight_pct, 1)}
                                              </div>
                                              {planType !== 'plan_accion' && (
                                                <div className="text-slate-500">
                                                  2025: {fmtPctOpt(act.target_pct_2025, 1)}
                                                  {act.total_target_pct_2025 !== null && (
                                                    <span className="text-slate-400">
                                                      {' '}
                                                      (Tot {fmtPctOpt(act.total_target_pct_2025, 0)})
                                                    </span>
                                                  )}
                                                </div>
                                              )}
                                              <div className="text-slate-600">
                                                Meta 26: {fmtPctOpt(act.target_pct_2026, 1)}
                                              </div>
                                              <div className="font-bold text-[#002060]">
                                                Ejec 26: {fmtPctOpt(act.executed_pct_2026, 1)}
                                              </div>
                                            </td>

                                            {/* Columnas específicas Plan de Acción */}
                                            {planType === 'plan_accion' && (
                                              <>
                                                <td className="px-2.5 py-2 align-top text-[10px] text-slate-600 space-y-1">
                                                  <div>
                                                    <span className="font-semibold text-slate-500">Resp.: </span>
                                                    <span className="whitespace-pre-line">
                                                      {fmtTextOpt(act.responsible_role)}
                                                    </span>
                                                  </div>
                                                  <div>
                                                    <span className="font-semibold text-slate-500">Coord.: </span>
                                                    <span className="whitespace-pre-line">
                                                      {fmtTextOpt(act.coordinator_role)}
                                                    </span>
                                                  </div>
                                                </td>
                                                <td className="px-2.5 py-2 align-top">
                                                  {renderAssignments(act, ['responsable', 'coordinador'])}
                                                </td>
                                                <td className="px-2.5 py-2 text-center align-top space-y-1">
                                                  <div>{renderValidation(act.validation_status)}</div>
                                                  <div className="font-num text-[10px] text-slate-400">
                                                    Mes: {fmtIntOpt(act.mes)}
                                                  </div>
                                                </td>
                                                <td className="font-num px-2.5 py-2 text-right align-top text-[10px] whitespace-nowrap">
                                                  <div className="text-slate-500">
                                                    P: {fmtPctOpt(act.avance_proyectado, 2)}
                                                  </div>
                                                  <div className="font-bold text-[#4D8B1F]">
                                                    E: {fmtPctOpt(act.avance_efectivo, 2)}
                                                  </div>
                                                </td>
                                              </>
                                            )}

                                            {/* Columnas específicas Levantamiento (responsable Y en tabla; fecha corte oculta por ahora) */}
                                            {planType === 'levantamiento' && (
                                              <td className="px-2.5 py-2 align-top">
                                                {renderAssignments(act, ['responsable'])}
                                              </td>
                                            )}

                                            {/* Columnas específicas Plan de Trabajo */}
                                            {planType === 'plan_trabajo' && (
                                              <>
                                                {showPlanTrabajoResponsibles && (
                                                  <td className="px-2.5 py-2 align-top">
                                                    {renderAssignments(act, ['responsable', 'coordinador'])}
                                                  </td>
                                                )}
                                                <td className="px-2.5 py-2 text-center align-top space-y-1">
                                                  <div>{renderValidation(act.validation_status)}</div>
                                                  <div className="font-num text-[10px] text-slate-400">
                                                    Mes: {fmtIntOpt(act.mes)}
                                                  </div>
                                                </td>
                                                <td className="font-num px-2.5 py-2 text-right align-top text-[10px] whitespace-nowrap">
                                                  <div className="text-slate-500">
                                                    P: {fmtPctOpt(act.avance_proyectado, 2)}
                                                  </div>
                                                  <div className="font-bold text-[#4D8B1F]">
                                                    E: {fmtPctOpt(act.avance_efectivo, 2)}
                                                  </div>
                                                </td>
                                              </>
                                            )}

                                            {/* Días para la fecha límite */}
                                            <td className="px-2.5 py-2 text-center align-top whitespace-nowrap">
                                              {renderDaysLimit(act)}
                                            </td>

                                            {/* Acciones */}
                                            {showActionsCol && (
                                              <td className="px-2.5 py-2 text-right align-top">
                                                <div className="inline-flex items-center gap-1">
                                                  {permissions.can_edit && (
                                                    <button
                                                      type="button"
                                                      onClick={() => openEditActivity(project, act)}
                                                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-[#002060]"
                                                      title="Editar actividad"
                                                    >
                                                      <Pencil className="h-3.5 w-3.5" />
                                                    </button>
                                                  )}
                                                  {permissions.can_delete && (
                                                    <button
                                                      type="button"
                                                      onClick={() => void handleDeleteActivity(act)}
                                                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                                      title="Eliminar actividad"
                                                    >
                                                      <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                  )}
                                                </div>
                                              </td>
                                            )}
                                          </tr>
                                        ))}
                                    </React.Fragment>
                                  );
                                })}
                              </React.Fragment>
                            ))}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {showGantt && (
            <WorkPlanGantt
              projects={projects}
              planYear={PLAN_YEAR}
              canEdit={permissions.can_edit}
              onEditActivity={openEditActivity}
            />
          )}
        </div>
      )}

      {/* Modales */}
      <WorkPlanProjectModal
        open={projectModalOpen}
        project={editingProject}
        defaultPlanType={planType}
        planYear={PLAN_YEAR}
        categories={categories}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSaveCreate={handleCreateProject}
        onSaveUpdate={handleUpdateProject}
      />

      <WorkPlanActivityModal
        open={activityModalOpen}
        planType={planType}
        activity={editingActivity}
        defaultProjectId={activityDefaultProjectId}
        projects={projects}
        userOptions={userOptions}
        canValidate={permissions.can_validate}
        onClose={() => {
          setActivityModalOpen(false);
          setEditingActivity(null);
          setActivityDefaultProjectId(null);
        }}
        onSaveCreate={handleCreateActivity}
        onSaveUpdate={handleUpdateActivity}
      />

      <WorkPlanSnapshotsModal
        open={snapshotsModalOpen}
        planYear={PLAN_YEAR}
        currentPlanType={planType}
        canSnapshot={permissions.can_snapshot}
        onClose={() => setSnapshotsModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
