import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { sigedApi } from '../api/client';
import { GestorDashboardBands } from '../components/charts/GestorDashboardBands';
import { GlobalDashboardBands } from '../components/charts/GlobalDashboardBands';
import { KpiStrip } from '../components/kpi/KpiStrip';
import { ActionBar } from '../components/layout/ActionBar';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { ActivityModal } from '../components/modals/ActivityModal';
import { EvaluationModal } from '../components/modals/EvaluationModal';
import { ExportCenterModal } from '../components/modals/ExportCenterModal';
import { PointRulesModal } from '../components/modals/PointRulesModal';
import { ActivitiesTable } from '../components/table/ActivitiesTable';
import { useAuth } from '../context/AuthContext';
import {
  EMPTY_FILTERS,
  type ActiveTab,
  type Activity,
  type ActivityCreatePayload,
  type ActivityUpdatePayload,
  type CatalogsMap,
  type DashboardFilters,
  type PointRule,
  type PointRuleUpdate,
  type UserOption,
} from '../types/siged';
import { computeKpiSummary, filterActivities } from '../utils/analytics';
import { AdminPage } from './AdminPage';
import { WorkPlanPage } from './WorkPlanPage';

type RiskDomainFilter = 'Todos' | 'Operativo' | 'Financiero' | 'Continuidad';

const RISK_DOMAIN_OPTIONS: RiskDomainFilter[] = [
  'Todos',
  'Operativo',
  'Financiero',
  'Continuidad',
];

export const DashboardPage: React.FC = () => {
  const { user, isGlobalView } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('indicadores');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedDomain, setSelectedDomain] = useState<RiskDomainFilter>('Operativo');
  const isManualScrolling = useRef(false);

  const [activities, setActivities] = useState<Activity[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [catalogs, setCatalogs] = useState<CatalogsMap | null>(null);
  const [pointRules, setPointRules] = useState<PointRule | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Modales
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [evalActivity, setEvalActivity] = useState<Activity | null>(null);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [acts, opts, cats, rules] = await Promise.all([
        sigedApi.listActivities(),
        sigedApi.getUserOptions(),
        sigedApi.getCatalogs(),
        sigedApi.getPointRules(),
      ]);
      setActivities(acts);
      setUserOptions(opts);
      setCatalogs(cats);
      setPointRules(rules);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error cargando datos del servidor.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  // 1. Al hacer clic en "Indicadores" o "Desempeño" en el Header
  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);

    if (tab === 'desempeno') {
      isManualScrolling.current = true;
      setTimeout(() => {
        document.getElementById('seccion-desempeno')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
        setTimeout(() => {
          isManualScrolling.current = false;
        }, 700);
      }, 60);
    } else if (tab === 'indicadores') {
      isManualScrolling.current = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        isManualScrolling.current = false;
      }, 700);
    }
  }, []);

  // 2. ScrollSpy: al bajar o subir con el mouse, actualiza el Header automáticamente
  useEffect(() => {
    if (activeTab === 'tabla' || activeTab === 'admin' || activeTab === 'plan_trabajo') return;

    const handleScroll = () => {
      if (isManualScrolling.current) return;
      const el = document.getElementById('seccion-desempeno');
      if (!el) return;

      const rect = el.getBoundingClientRect();
      // 140px = altura aproximada del Header fijo + margen superior
      const nextTab: ActiveTab = rect.top <= 140 ? 'desempeno' : 'indicadores';
      setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab]);

  // Actividades filtradas por rol y dominio de riesgo
  const scopedActivities = useMemo(() => {
    if (!user) return [];
    if (!isGlobalView) {
      return activities.filter((a) => a.user_id === user.id);
    }
    if (selectedDomain === 'Todos') return activities;
    return activities.filter((a) => (a.risk_domain || 'Operativo') === selectedDomain);
  }, [activities, isGlobalView, user, selectedDomain]);

  // Usuarios filtrados por el dominio de riesgo activo (para Sidebar y ActivityModal)
  const domainUserOptions = useMemo(() => {
    if (!isGlobalView || selectedDomain === 'Todos') return userOptions;
    return userOptions.filter((u) => (u.risk_domain || 'Operativo') === selectedDomain);
  }, [userOptions, isGlobalView, selectedDomain]);

  const filteredActivities = useMemo(() => {
    if (!user) return [];
    return filterActivities(scopedActivities, filters, isGlobalView, user.id);
  }, [scopedActivities, filters, isGlobalView, user]);

  const kpi = useMemo(
    () => computeKpiSummary(filteredActivities, scopedActivities),
    [filteredActivities, scopedActivities],
  );

  // CRUD de actividades
  const handleCreateActivity = async (payload: ActivityCreatePayload) => {
    await sigedApi.createActivity(payload);
    const updated = await sigedApi.listActivities();
    setActivities(updated);
    notify('Actividad creada y métricas semanales recalculadas.');
  };

  const handleUpdateActivity = async (id: number, payload: ActivityUpdatePayload) => {
    await sigedApi.updateActivity(id, payload);
    const updated = await sigedApi.listActivities();
    setActivities(updated);
    notify(`Actividad #${id} actualizada y recalculada.`);
  };

  const handleEditActivity = useCallback((act: Activity) => {
    setEditingActivity(act);
    setActivityModalOpen(true);
  }, []);

  const handleOpenEvaluation = useCallback((act: Activity) => {
    setEvalActivity(act);
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
  }, []);

  const handleCloseMobileSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const handleSelectDomain = useCallback((domain: RiskDomainFilter) => {
    setSelectedDomain(domain);
    setFilters(EMPTY_FILTERS);
  }, []);

  const handleDeleteActivity = useCallback(
    async (act: Activity) => {
      if (!window.confirm(`¿Eliminar la actividad #${act.id} ("${act.description.slice(0, 60)}")?`)) {
        return;
      }
      try {
        await sigedApi.deleteActivity(act.id);
        const updated = await sigedApi.listActivities();
        setActivities(updated);
        notify(`Actividad #${act.id} eliminada.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'No se pudo eliminar la actividad.');
      }
    },
    [notify],
  );

  const handleSaveRules = async (payload: PointRuleUpdate) => {
    const res = await sigedApi.updatePointRules(payload);
    setPointRules(res.rules);
    const updated = await sigedApi.listActivities();
    setActivities(updated);
    notify(`Reglas actualizadas. ${res.recalculated_activities} actividades recalculadas.`);
  };

  const handleGradedActivity = async (updatedAct: Activity) => {
    setActivities((prev) => prev.map((a) => (a.id === updatedAct.id ? updatedAct : a)));
    setEvalActivity(updatedAct);
    notify(`Evaluación registrada para actividad #${updatedAct.id}.`);
  };

  const handleExported = useCallback(() => {
    notify('Reporte Excel generado correctamente.');
  }, [notify]);

  if (!user) return null;

  const isAdminTab = activeTab === 'admin';
  const isWorkPlanTab = activeTab === 'plan_trabajo';

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        filteredCount={filteredActivities.length}
      />

      {/* Toast flotante */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-green-200 bg-[#002060] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-[#92D050]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1680px]">
        {!isAdminTab && !isWorkPlanTab && (
          <Sidebar
            open={sidebarOpen}
            onCloseMobile={handleCloseMobileSidebar}
            filters={filters}
            onChangeFilters={setFilters}
            onClearFilters={handleClearFilters}
            filteredCount={filteredActivities.length}
            totalCount={scopedActivities.length}
            userOptions={domainUserOptions}
            catalogs={catalogs}
          />
        )}

        <main className="min-w-0 flex-1 space-y-3 p-3 sm:p-4">
          {isWorkPlanTab ? (
            <WorkPlanPage userOptions={userOptions} onNotify={notify} />
          ) : loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm font-semibold text-[#002060]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Cargando indicadores SIGED...</span>
            </div>
          ) : isAdminTab ? (
            <AdminPage
              catalogs={catalogs}
              onRefreshGlobalData={fetchAllData}
              onNotify={notify}
            />
          ) : (
            <>
              <ActionBar
                sidebarOpen={sidebarOpen}
                onToggleSidebar={() => setSidebarOpen((v) => !v)}
                onOpenNewActivity={() => {
                  setEditingActivity(null);
                  setActivityModalOpen(true);
                }}
                onOpenPointRules={() => setRulesModalOpen(true)}
                onOpenExportModal={() => setExportModalOpen(true)}
                pointRules={pointRules}
              />

              {/* Selector de Dashboard por Dominio de Riesgo (solo vista global) */}
              {isGlobalView && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-2xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#002060]">
                    Dashboard de Riesgo
                  </span>
                  <div className="inline-flex flex-wrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs font-semibold">
                    {RISK_DOMAIN_OPTIONS.map((dom) => (
                      <button
                        key={dom}
                        type="button"
                        onClick={() => handleSelectDomain(dom)}
                        className={`rounded-md px-3 py-1 transition ${
                          selectedDomain === dom
                            ? 'bg-[#002060] text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {dom}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <KpiStrip kpi={kpi} />

              {activeTab === 'tabla' ? (
                <ActivitiesTable
                  activities={filteredActivities}
                  onEdit={handleEditActivity}
                  onDelete={handleDeleteActivity}
                  onOpenEvaluation={handleOpenEvaluation}
                />
              ) : isGlobalView ? (
                <GlobalDashboardBands
                  filtered={filteredActivities}
                  kpi={kpi}
                  mode={activeTab}
                />
              ) : (
                <GestorDashboardBands
                  filtered={filteredActivities}
                  kpi={kpi}
                  weeklyGoalHours={user.weekly_goal_hours}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modales ejecutivos */}
      <ActivityModal
        open={activityModalOpen}
        activity={editingActivity}
        userOptions={domainUserOptions}
        catalogs={catalogs}
        onClose={() => {
          setActivityModalOpen(false);
          setEditingActivity(null);
        }}
        onSaveCreate={handleCreateActivity}
        onSaveUpdate={handleUpdateActivity}
      />

      <EvaluationModal
        open={Boolean(evalActivity)}
        activity={evalActivity}
        pointRules={pointRules}
        onClose={() => setEvalActivity(null)}
        onGraded={handleGradedActivity}
      />

      <PointRulesModal
        open={rulesModalOpen}
        rules={pointRules}
        onClose={() => setRulesModalOpen(false)}
        onSave={handleSaveRules}
      />

      <ExportCenterModal
        open={exportModalOpen}
        filters={filters}
        filteredCount={filteredActivities.length}
        onClose={() => setExportModalOpen(false)}
        onExported={handleExported}
      />
    </div>
  );
};
