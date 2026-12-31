import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import type {
  GanttZoomLevel,
  WorkPlanActivity,
  WorkPlanProject,
} from '../../types/workPlan';

interface WorkPlanGanttProps {
  projects: WorkPlanProject[];
  planYear: number;
  canEdit: boolean;
  onEditActivity: (project: WorkPlanProject, activity: WorkPlanActivity) => void;
}

const MONTH_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

const MS_PER_DAY = 86_400_000;

function parseIsoDate(iso: string | null): Date | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y.slice(2)}`;
}

function activityFillPct(act: WorkPlanActivity): number {
  if (act.executed_pct_2026 === null) return 0;
  const target =
    act.target_pct_2026 !== null && act.target_pct_2026 > 0
      ? act.target_pct_2026
      : act.project_weight_pct !== null && act.project_weight_pct > 0
        ? act.project_weight_pct
        : null;
  const ratio = target ? act.executed_pct_2026 / target : act.executed_pct_2026;
  return Math.max(0, Math.min(100, ratio * 100));
}

export const WorkPlanGantt: React.FC<WorkPlanGanttProps> = ({
  projects,
  planYear,
  canEdit,
  onEditActivity,
}) => {
  const [zoom, setZoom] = useState<GanttZoomLevel>('month');
  const [collapsedProjects, setCollapsedProjects] = useState<Record<number, boolean>>({});

  const toggleProject = (projectId: number) => {
    setCollapsedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const timeline = useMemo(() => {
    let minDate = new Date(Date.UTC(planYear, 0, 1));
    let maxDate = new Date(Date.UTC(planYear, 11, 31));

    for (const p of projects) {
      for (const a of p.activities) {
        const s = parseIsoDate(a.start_date);
        const e = parseIsoDate(a.end_date);
        if (s && s < minDate) minDate = s;
        if (e && e > maxDate) maxDate = e;
      }
    }

    const rangeStart = new Date(Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1));
    const rangeEnd = new Date(Date.UTC(maxDate.getUTCFullYear(), maxDate.getUTCMonth() + 1, 0));
    const totalDays = Math.max(1, Math.round((rangeEnd.getTime() - rangeStart.getTime()) / MS_PER_DAY) + 1);

    const months: { key: string; label: string; leftPct: number; widthPct: number }[] = [];
    let cursor = new Date(rangeStart.getTime());
    while (cursor <= rangeEnd) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth();
      const mStart = new Date(Date.UTC(y, m, 1));
      const mEnd = new Date(Date.UTC(y, m + 1, 0));
      const daysInMonth = Math.round((mEnd.getTime() - mStart.getTime()) / MS_PER_DAY) + 1;
      const offsetDays = Math.round((mStart.getTime() - rangeStart.getTime()) / MS_PER_DAY);
      months.push({
        key: `${y}-${m + 1}`,
        label: `${MONTH_SHORT[m]} ${String(y).slice(2)}`,
        leftPct: (offsetDays / totalDays) * 100,
        widthPct: (daysInMonth / totalDays) * 100,
      });
      cursor = new Date(Date.UTC(y, m + 1, 1));
    }

    const weeks: { key: string; label: string; leftPct: number; widthPct: number }[] = [];
    if (zoom === 'week') {
      let wIdx = 1;
      let wStart = new Date(rangeStart.getTime());
      while (wStart <= rangeEnd) {
        const wEndMs = Math.min(wStart.getTime() + 6 * MS_PER_DAY, rangeEnd.getTime());
        const wDays = Math.round((wEndMs - wStart.getTime()) / MS_PER_DAY) + 1;
        const offset = Math.round((wStart.getTime() - rangeStart.getTime()) / MS_PER_DAY);
        weeks.push({
          key: `w-${wIdx}`,
          label: `S${wIdx}`,
          leftPct: (offset / totalDays) * 100,
          widthPct: (wDays / totalDays) * 100,
        });
        wIdx += 1;
        wStart = new Date(wEndMs + MS_PER_DAY);
      }
    }

    const days: { key: string; dayNum: number; isWeekend: boolean; leftPct: number; widthPct: number }[] = [];
    if (zoom === 'day') {
      const unitPct = (1 / totalDays) * 100;
      for (let i = 0; i < totalDays; i++) {
        const d = new Date(rangeStart.getTime() + i * MS_PER_DAY);
        const wd = d.getUTCDay();
        days.push({
          key: d.toISOString().slice(0, 10),
          dayNum: d.getUTCDate(),
          isWeekend: wd === 0 || wd === 6,
          leftPct: (i / totalDays) * 100,
          widthPct: unitPct,
        });
      }
    }

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    let todayPct: number | null = null;
    if (todayUtc >= rangeStart && todayUtc <= rangeEnd) {
      const diff = (todayUtc.getTime() - rangeStart.getTime()) / MS_PER_DAY;
      todayPct = ((diff + 0.5) / totalDays) * 100;
    }

    const canvasWidthPx =
      zoom === 'month'
        ? Math.max(920, months.length * 96)
        : zoom === 'week'
          ? Math.max(1400, Math.ceil(totalDays / 7) * 38)
          : Math.max(2400, totalDays * 20);

    return {
      rangeStart,
      rangeEnd,
      totalDays,
      months,
      weeks,
      days,
      todayPct,
      canvasWidthPx,
    };
  }, [projects, planYear, zoom]);

  const computeBar = (startIso: string | null, endIso: string | null) => {
    const s = parseIsoDate(startIso);
    const e = parseIsoDate(endIso);
    if (!s || !e) return null;
    const clampedStart = s < timeline.rangeStart ? timeline.rangeStart : s;
    const clampedEnd = e > timeline.rangeEnd ? timeline.rangeEnd : e;
    if (clampedEnd < clampedStart) return null;
    const offsetDays = Math.round((clampedStart.getTime() - timeline.rangeStart.getTime()) / MS_PER_DAY);
    const spanDays = Math.max(1, Math.round((clampedEnd.getTime() - clampedStart.getTime()) / MS_PER_DAY) + 1);
    return {
      leftPct: (offsetDays / timeline.totalDays) * 100,
      widthPct: Math.max((spanDays / timeline.totalDays) * 100, 0.45),
    };
  };

  const grouped = useMemo(() => {
    const map = new Map<string, WorkPlanProject[]>();
    for (const p of projects) {
      const catLabel = p.parent_category_name
        ? `${p.parent_category_name} › ${p.category_name || ''}`
        : p.category_name || 'Sin Categoría';
      const arr = map.get(catLabel) || [];
      arr.push(p);
      map.set(catLabel, arr);
    }
    return Array.from(map.entries());
  }, [projects]);

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-2xs overflow-hidden">
      {/* Barra superior del Gantt */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-[#002060]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#002060]">
            Cronograma Gantt {planYear}
          </span>
          <span className="hidden items-center gap-3 pl-3 text-[11px] text-slate-500 sm:inline-flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 rounded-xs bg-[#002060]/15 border border-[#002060]/30" />
              Planificado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 rounded-xs bg-[#92D050]" />
              Ejecutado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3 rounded-xs border-2 border-[#DC2626] bg-white" />
              Vencida
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-0.5 bg-[#DC2626]" />
              Hoy
            </span>
          </span>
        </div>

        <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs font-semibold">
          {(
            [
              { id: 'month', label: 'Mes' },
              { id: 'week', label: 'Semana' },
              { id: 'day', label: 'Día' },
            ] as { id: GanttZoomLevel; label: string }[]
          ).map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setZoom(z.id)}
              className={`rounded-md px-2.5 py-1 transition ${
                zoom === z.id
                  ? 'bg-[#002060] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-xs text-slate-500">
          No hay proyectos ni actividades con los filtros actuales.
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
          <div
            className="min-w-full"
            style={{ width: `${380 + timeline.canvasWidthPx}px` }}
          >
            {/* Cabecera sticky */}
            <div className="sticky top-0 z-30 flex border-b border-[#E2E8F0] bg-[#002060] text-white text-[11px] font-semibold">
              <div className="sticky left-0 z-40 flex w-[380px] shrink-0 items-center border-r border-white/20 bg-[#002060]">
                <div className="w-11 shrink-0 px-2 py-2 text-center border-r border-white/15">No.</div>
                <div className="min-w-0 flex-1 px-2.5 py-2 border-r border-white/15">
                  Proyecto / Actividad
                </div>
                <div className="w-16 shrink-0 px-1.5 py-2 text-right border-r border-white/15">
                  % Ejec.
                </div>
                <div className="w-14 shrink-0 px-1.5 py-2 text-right">Días</div>
              </div>

              <div
                className="relative shrink-0"
                style={{ width: `${timeline.canvasWidthPx}px` }}
              >
                <div className="relative h-7 border-b border-white/15">
                  {timeline.months.map((m) => (
                    <div
                      key={m.key}
                      style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                      className="absolute top-0 bottom-0 flex items-center justify-center border-r border-white/15 text-[10px] font-bold tracking-wide uppercase"
                    >
                      {m.label}
                    </div>
                  ))}
                  {timeline.todayPct !== null && (
                    <div
                      style={{ left: `${timeline.todayPct}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 z-20 border-l-2 border-[#FACC15]"
                      title="Día actual"
                    />
                  )}
                </div>

                {zoom === 'week' && (
                  <div className="relative h-5 bg-[#0A2540]">
                    {timeline.weeks.map((w) => (
                      <div
                        key={w.key}
                        style={{ left: `${w.leftPct}%`, width: `${w.widthPct}%` }}
                        className="font-num absolute top-0 bottom-0 flex items-center justify-center border-r border-white/10 text-[9px] text-blue-100"
                      >
                        {w.label}
                      </div>
                    ))}
                  </div>
                )}
                {zoom === 'day' && (
                  <div className="relative h-5 bg-[#0A2540]">
                    {timeline.days.map((d) => (
                      <div
                        key={d.key}
                        style={{ left: `${d.leftPct}%`, width: `${d.widthPct}%` }}
                        className={`font-num absolute top-0 bottom-0 flex items-center justify-center border-r border-white/10 text-[9px] ${
                          d.isWeekend ? 'bg-white/10 text-blue-200/70' : 'text-blue-100'
                        }`}
                      >
                        {d.dayNum}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Filas */}
            <div>
              {grouped.map(([catLabel, catProjects]) => (
                <React.Fragment key={catLabel}>
                  <div className="flex border-b border-[#E2E8F0] bg-slate-100/90 text-[11px] font-bold text-[#002060]">
                    <div className="sticky left-0 z-20 flex w-[380px] shrink-0 items-center gap-1.5 border-r border-[#E2E8F0] bg-slate-100 px-3 py-1.5 uppercase tracking-wide">
                      <span className="truncate" title={catLabel}>
                        {catLabel}
                      </span>
                      <span className="font-num ml-auto shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] text-slate-600 ring-1 ring-slate-200">
                        {catProjects.length}
                      </span>
                    </div>
                    <div
                      className="relative shrink-0"
                      style={{ width: `${timeline.canvasWidthPx}px` }}
                    >
                      {timeline.todayPct !== null && (
                        <div
                          style={{ left: `${timeline.todayPct}%` }}
                          className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-[#DC2626]/50"
                        />
                      )}
                    </div>
                  </div>

                  {catProjects.map((project) => {
                    const collapsed = Boolean(collapsedProjects[project.id]);
                    const projBar = computeBar(project.start_date, project.end_date);
                    const projFillPct =
                      project.executed_ratio !== null
                        ? Math.max(0, Math.min(100, project.executed_ratio * 100))
                        : null;

                    return (
                      <React.Fragment key={project.id}>
                        <div className="flex border-b border-[#E2E8F0] bg-[#F8FAFC] hover:bg-blue-50/40 text-xs">
                          <div className="sticky left-0 z-20 flex w-[380px] shrink-0 items-center border-r border-[#E2E8F0] bg-[#F8FAFC]">
                            <div className="font-num w-11 shrink-0 px-1.5 py-1.5 text-center font-bold text-[#002060]">
                              {project.item_number ?? '—'}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleProject(project.id)}
                              className="flex min-w-0 flex-1 items-center gap-1 px-2 py-1.5 text-left font-semibold text-slate-800 hover:text-[#002060]"
                            >
                              {collapsed ? (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span className="truncate" title={project.name}>
                                {project.name}
                              </span>
                            </button>
                            <div className="font-num w-16 shrink-0 px-1.5 py-1.5 text-right text-[11px] font-bold text-[#002060]">
                              {projFillPct !== null ? `${projFillPct.toFixed(0)}%` : '—'}
                            </div>
                            <div className="font-num w-14 shrink-0 px-1.5 py-1.5 text-right text-[10px] text-slate-500">
                              {project.activity_count} act
                            </div>
                          </div>

                          <div
                            className="relative shrink-0 py-1.5"
                            style={{ width: `${timeline.canvasWidthPx}px` }}
                          >
                            {timeline.months.map((m) => (
                              <div
                                key={m.key}
                                style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                                className="pointer-events-none absolute top-0 bottom-0 border-r border-slate-200/70"
                              />
                            ))}
                            {timeline.todayPct !== null && (
                              <div
                                style={{ left: `${timeline.todayPct}%` }}
                                className="pointer-events-none absolute top-0 bottom-0 z-10 border-l border-dashed border-[#DC2626]/70"
                              />
                            )}
                            {projBar && (
                              <div
                                style={{
                                  left: `${projBar.leftPct}%`,
                                  width: `${projBar.widthPct}%`,
                                }}
                                title={`${project.name}\nInicio: ${formatShortDate(project.start_date)} — Fin: ${formatShortDate(project.end_date)}`}
                                className="relative h-4 overflow-hidden rounded-sm border border-[#002060]/40 bg-[#002060]/12"
                              >
                                {projFillPct !== null && (
                                  <div
                                    style={{ width: `${projFillPct}%` }}
                                    className="h-full bg-[#002060]/75 transition-all"
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {!collapsed &&
                          project.activities.map((act, idx) => {
                            const bar = computeBar(act.start_date, act.end_date);
                            const fillPct = activityFillPct(act);
                            const execLabel =
                              act.executed_pct_2026 !== null
                                ? `${(act.executed_pct_2026 * 100).toFixed(1)}%`
                                : '—';
                            const daysVal = act.nro_dias ?? act.total_days;

                            return (
                              <div
                                key={act.id}
                                className="group flex border-b border-[#E2E8F0]/80 bg-white hover:bg-slate-50/90 text-[11px]"
                              >
                                <div className="sticky left-0 z-20 flex w-[380px] shrink-0 items-center border-r border-[#E2E8F0] bg-white group-hover:bg-slate-50">
                                  <div className="font-num w-11 shrink-0 px-1.5 py-1.5 text-center text-[10px] text-slate-400">
                                    {project.item_number ?? '•'}.{idx + 1}
                                  </div>
                                  <div className="flex min-w-0 flex-1 items-center justify-between gap-1 px-2 py-1.5">
                                    <span className="truncate text-slate-700" title={act.description}>
                                      {act.description}
                                    </span>
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() => onEditActivity(project, act)}
                                        className="shrink-0 rounded p-0.5 text-slate-400 opacity-0 transition hover:bg-slate-200 hover:text-[#002060] group-hover:opacity-100"
                                        title="Editar actividad"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                  <div className="font-num w-16 shrink-0 px-1.5 py-1.5 text-right text-[11px] font-semibold text-slate-700">
                                    {execLabel}
                                  </div>
                                  <div
                                    className={`font-num w-14 shrink-0 px-1.5 py-1.5 text-right text-[10px] font-semibold ${
                                      act.is_overdue ? 'text-[#DC2626]' : 'text-slate-500'
                                    }`}
                                  >
                                    {daysVal !== null ? `${daysVal}d` : '—'}
                                  </div>
                                </div>

                                <div
                                  className="relative shrink-0 py-1.5"
                                  style={{ width: `${timeline.canvasWidthPx}px` }}
                                >
                                  {timeline.months.map((m) => (
                                    <div
                                      key={m.key}
                                      style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                                      className="pointer-events-none absolute top-0 bottom-0 border-r border-slate-100"
                                    />
                                  ))}
                                  {timeline.todayPct !== null && (
                                    <div
                                      style={{ left: `${timeline.todayPct}%` }}
                                      className="pointer-events-none absolute top-0 bottom-0 z-10 border-l border-dashed border-[#DC2626]/70"
                                    />
                                  )}
                                  {bar ? (
                                    <button
                                      type="button"
                                      disabled={!canEdit}
                                      onClick={() => canEdit && onEditActivity(project, act)}
                                      style={{
                                        left: `${bar.leftPct}%`,
                                        width: `${bar.widthPct}%`,
                                      }}
                                      title={`${act.description}\nInicio: ${formatShortDate(act.start_date)} → Fin: ${formatShortDate(act.end_date)}\nEjecutado 2026: ${execLabel}${act.validation_status ? `\nValidación: ${act.validation_status}` : ''}`}
                                      className={`relative block h-4 overflow-hidden rounded-sm bg-slate-200/80 text-left transition ${
                                        act.is_overdue
                                          ? 'border-2 border-[#DC2626]'
                                          : 'border border-slate-300'
                                      } ${canEdit ? 'cursor-pointer hover:brightness-95' : 'cursor-default'}`}
                                    >
                                      {fillPct > 0 && (
                                        <div
                                          style={{ width: `${fillPct}%` }}
                                          className="h-full bg-[#92D050] transition-all"
                                        />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="pl-2 text-[10px] italic text-slate-400">
                                      Sin fechas
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
