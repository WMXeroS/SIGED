import React from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  Gauge,
  Hourglass,
} from 'lucide-react';
import type { KpiSummary } from '../../utils/analytics';

interface KpiStripProps {
  kpi: KpiSummary;
}

export const KpiStrip: React.FC<KpiStripProps> = React.memo(({ kpi }) => {
  return (
    <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
      {/* 1. Actividades */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Actividades</span>
          <ClipboardList className="h-3.5 w-3.5 text-[#002060]" />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-1">
          <span className="font-num text-2xl font-bold text-[#002060]">
            {kpi.totalActivities}
          </span>
          <span className="font-num inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626] ring-1 ring-red-200">
            <Flame className="h-2.5 w-2.5" />
            {kpi.highPriorityCount} Alta
          </span>
        </div>
      </div>

      {/* 2. Horas Totales */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Horas Totales</span>
          <Clock className="h-3.5 w-3.5 text-[#002060]" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1">
          <span className="font-num text-2xl font-bold text-[#002060]">
            {kpi.totalHours.toFixed(1)}
          </span>
          <span className="text-xs font-semibold text-slate-400">hrs</span>
        </div>
      </div>

      {/* 3. Productividad */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Productividad</span>
          <Gauge className="h-3.5 w-3.5 text-[#002060]" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1">
          <span className="font-num text-2xl font-bold text-[#002060]">
            {kpi.avgProductivity.toFixed(1)}
          </span>
          <span className="font-num text-[11px] text-slate-400">/100</span>
        </div>
      </div>

      {/* 4. Calidad */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Calidad</span>
          <Award className="h-3.5 w-3.5 text-[#002060]" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1">
          <span className="font-num text-2xl font-bold text-[#002060]">
            {kpi.avgQuality !== null ? kpi.avgQuality.toFixed(1) : '—'}
          </span>
          <span className="font-num text-[11px] text-slate-400">
            {kpi.avgQuality !== null ? '/100' : 'sin notas'}
          </span>
        </div>
      </div>

      {/* 5. Oportuno */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Oportuno</span>
          <CheckCircle2 className="h-3.5 w-3.5 text-[#002060]" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1">
          <span className="font-num text-2xl font-bold text-[#002060]">
            {kpi.avgTimeliness !== null ? kpi.avgTimeliness.toFixed(1) : '—'}
          </span>
          <span className="font-num text-[11px] text-slate-400">
            {kpi.avgTimeliness !== null ? '/100' : 'sin notas'}
          </span>
        </div>
      </div>

      {/* 6. Puntos (Bono / Penalización + Saldo) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Puntos</span>
          <span
            className={`font-num text-[11px] font-bold ${
              kpi.netPoints >= 0 ? 'text-[#4D8B1F]' : 'text-[#DC2626]'
            }`}
          >
            Saldo {kpi.netPoints >= 0 ? '+' : ''}
            {kpi.netPoints.toFixed(0)}
          </span>
        </div>
        <div className="font-num mt-1.5 flex items-baseline gap-2 text-lg font-bold">
          <span className="text-[#4D8B1F]">+{kpi.totalBonus.toFixed(0)}</span>
          <span className="text-slate-300">/</span>
          <span className="text-[#DC2626]">−{kpi.totalPenalty.toFixed(0)}</span>
        </div>
      </div>

      {/* 7. Pend. Calificar */}
      <div
        className={`rounded-xl border p-3 shadow-xs ${
          kpi.pendingGradeCount > 0
            ? 'border-amber-200 bg-amber-50/50'
            : 'border-[#E2E8F0] bg-white'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Pend. Calificar</span>
          <Hourglass
            className={`h-3.5 w-3.5 ${
              kpi.pendingGradeCount > 0 ? 'text-[#A16207]' : 'text-[#002060]'
            }`}
          />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span
            className={`font-num text-2xl font-bold ${
              kpi.pendingGradeCount > 0 ? 'text-[#A16207]' : 'text-[#002060]'
            }`}
          >
            {kpi.pendingGradeCount}
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {kpi.pendingGradeCount > 0 ? 'por evaluar' : 'al día'}
          </span>
        </div>
      </div>
    </section>
  );
});
