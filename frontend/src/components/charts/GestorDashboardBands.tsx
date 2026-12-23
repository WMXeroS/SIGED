import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Flame, TrendingDown, TrendingUp } from 'lucide-react';
import type { Activity } from '../../types/siged';
import {
  computeMacroMetrics,
  computeOriginHours,
  computeStatusDistribution,
  computeWeeklyTrend,
  type KpiSummary,
} from '../../utils/analytics';
import { GaugeChart } from './GaugeChart';
import { WeeklyTrendChart } from './WeeklyTrendChart';

interface ScaleSliderProps {
  value: number;
  onChange: (min: number) => void;
  label?: string;
}

const ScaleSlider: React.FC<ScaleSliderProps> = ({ value, onChange, label = 'Zoom' }) => (
  <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[9.5px] font-semibold text-slate-600">
    <span>{label}:</span>
    <input
      type="range"
      min={0}
      max={90}
      step={5}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 w-16 cursor-pointer accent-[#002060]"
    />
    <span className="font-num min-w-[38px] text-right font-bold text-[#002060]">
      {value}–100
    </span>
  </div>
);

interface GestorDashboardBandsProps {
  filtered: Activity[];
  kpi: KpiSummary;
  weeklyGoalHours: number;
}

function truncateLabel(text: string, maxLen = 17): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export const GestorDashboardBands: React.FC<GestorDashboardBandsProps> = React.memo(({
  filtered,
  kpi,
  weeklyGoalHours,
}) => {
  const [prodMin, setProdMin] = useState<number>(0);
  const [idMin, setIdMin] = useState<number>(75);
  const [scatterMin, setScatterMin] = useState<number>(75);

  const weeklyTrend = useMemo(() => computeWeeklyTrend(filtered), [filtered]);
  const macroMetrics = useMemo(() => computeMacroMetrics(filtered), [filtered]);
  const statusData = useMemo(() => computeStatusDistribution(filtered), [filtered]);
  const originHours = useMemo(() => computeOriginHours(filtered), [filtered]);

  const prodByMacro = useMemo(
    () =>
      [...macroMetrics]
        .sort((a, b) => b.avgProductivity - a.avgProductivity || b.totalHours - a.totalHours)
        .map((m) => ({
          ...m,
          shortLabel: truncateLabel(m.name, 18),
        })),
    [macroMetrics],
  );

  const idByMacro = useMemo(
    () =>
      [...macroMetrics]
        .sort((a, b) => b.avgId - a.avgId || b.avgProductivity - a.avgProductivity)
        .map((m) => ({
          ...m,
          shortLabel: truncateLabel(m.name, 18),
        })),
    [macroMetrics],
  );

  const { highCount, medCount, normCount } = useMemo(
    () => ({
      highCount: filtered.filter((a) => a.priority === 'Alta').length,
      medCount: filtered.filter((a) => a.priority === 'Media').length,
      normCount: filtered.filter((a) => a.priority === 'Normal').length,
    }),
    [filtered],
  );

  // Eje X = Oportuno, Eje Y = Calidad; color verde #92D050 si ambos >= 90, azul #002060 si no
  const macroScatter = useMemo(
    () =>
      macroMetrics
        .filter((m) => m.gradedCount > 0 && (m.avgQuality > 0 || m.avgTimeliness > 0))
        .map((m) => ({
          x: m.avgTimeliness,
          y: m.avgQuality,
          name: m.name,
          shortName: truncateLabel(m.name, 14),
          idFinal: m.avgId,
          isOptimal: m.avgTimeliness >= 90 && m.avgQuality >= 90,
        })),
    [macroMetrics],
  );

  const totalActivities = filtered.length;
  const statusWithPct = useMemo(
    () =>
      statusData.map((st) => ({
        ...st,
        pct: totalActivities > 0 ? Math.round((st.value / totalActivities) * 100) : 0,
      })),
    [statusData, totalActivities],
  );

  const prodInnerHeight = Math.max(250, prodByMacro.length * 34);
  const idInnerHeight = Math.max(250, idByMacro.length * 34);
  const originInnerHeight = Math.max(120, originHours.length * 38);

  return (
    <div className="space-y-3">
      {/* Banda 1: ID Actual vs ID Global + Tendencia Semanal */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-3">
          <GaugeChart
            title="Mi ID Actual"
            subtitle="Periodo filtrado"
            value={kpi.idActual}
            hasData={kpi.avgQuality !== null}
          />
        </div>
        <div className="xl:col-span-3">
          <GaugeChart
            title="Mi ID Global"
            subtitle="Histórico personal completo"
            value={kpi.idGlobal}
            hasData={kpi.idGlobal > 0}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-6">
          <WeeklyTrendChart data={weeklyTrend} title="Mi Tendencia de ID por Semana" />
        </div>
      </section>

      {/* Banda 1B: Balance Personal de Puntos y Prioridad (Ancla ScrollSpy Desempeño) */}
      <section id="seccion-desempeno" className="scroll-mt-20 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Balance Personal de Puntos
          </h3>
          <p className="mb-3 text-[11px] text-slate-500">
            Bonificaciones por entrega anticipada (ID Base ≥ 85) vs penalizaciones por atraso
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-green-200 bg-[#EAF7DC]/60 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#4D8B1F]">
                <TrendingUp className="h-3.5 w-3.5" /> Bonificaciones
              </div>
              <div className="font-num mt-1 text-xl font-extrabold text-[#4D8B1F]">
                +{kpi.totalBonus.toFixed(0)}
              </div>
            </div>
            <div className="rounded-lg border border-red-200 bg-[#FEE2E2]/60 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#DC2626]">
                <TrendingDown className="h-3.5 w-3.5" /> Penalizaciones
              </div>
              <div className="font-num mt-1 text-xl font-extrabold text-[#DC2626]">
                −{kpi.totalPenalty.toFixed(0)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[10px] font-bold uppercase text-slate-500">Saldo Neto</div>
              <div
                className={`font-num mt-1 text-xl font-extrabold ${
                  kpi.netPoints >= 0 ? 'text-[#4D8B1F]' : 'text-[#DC2626]'
                }`}
              >
                {kpi.netPoints >= 0 ? '+' : ''}
                {kpi.netPoints.toFixed(0)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Distribución por Prioridad
          </h3>
          <p className="mb-3 text-[11px] text-slate-500">
            Atención prioritaria en tu bitácora personal
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#DC2626]">
                <Flame className="h-3.5 w-3.5" /> Alta
              </div>
              <div className="font-num mt-1 text-xl font-extrabold text-[#DC2626]">
                {highCount}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#A16207]">Media</div>
              <div className="font-num mt-1 text-xl font-extrabold text-[#A16207]">
                {medCount}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#002060]">Normal</div>
              <div className="font-num mt-1 text-xl font-extrabold text-[#002060]">
                {normCount}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Banda 2 (3 cols): Productividad por Macro (H-Bar + Scroll), Promedio ID por Macro (H-Bar + Scroll + Ref 90), Estado Donut */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* 1. Productividad por Macro-Actividad (Barras Horizontales con Scroll Vertical) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
                Productividad por Macro-Actividad
              </h3>
              <p className="text-[11px] text-slate-500">
                Ordenado de mayor a menor ({prodByMacro.length} frentes)
              </p>
            </div>
            <ScaleSlider value={prodMin} onChange={setProdMin} />
          </div>
          <div className="h-[270px] overflow-y-auto pr-1">
            {prodByMacro.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Sin registros para los filtros activos.
              </div>
            ) : (
              <div style={{ height: prodInnerHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={prodByMacro}
                    layout="vertical"
                    margin={{ top: 4, right: 42, left: 2, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" domain={[prodMin, 100]} allowDataOverflow hide />
                    <YAxis
                      type="category"
                      dataKey="shortLabel"
                      width={115}
                      tick={{ fontSize: 10.5, fill: '#334155', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ payload }) => {
                        if (!payload?.length) return null;
                        const row = payload[0].payload as {
                          name: string;
                          avgProductivity: number;
                          activities: number;
                        };
                        return (
                          <div className="max-w-[240px] rounded-lg border border-[#E2E8F0] bg-white p-2 text-[11px] shadow-md">
                            <div className="font-bold text-[#002060]">{row.name}</div>
                            <div className="font-num mt-1 text-slate-600">
                              Productividad:{' '}
                              <strong className="text-[#002060]">
                                {row.avgProductivity.toFixed(1)}
                              </strong>{' '}
                              ({row.activities} reg.)
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="avgProductivity"
                      name="Productividad"
                      fill="#002060"
                      radius={[0, 4, 4, 0]}
                      barSize={17}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="avgProductivity"
                        position="right"
                        formatter={(v: number) => Number(v).toFixed(1)}
                        style={{
                          fontSize: 10.5,
                          fill: '#002060',
                          fontFamily: 'JetBrains Mono',
                          fontWeight: 700,
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* 2. Promedio ID por Macro-Actividad (Barras Horizontales + Scroll + Ref Vertical 90) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
                Promedio ID por Macro-Actividad
              </h3>
              <p className="text-[11px] text-slate-500">
                Línea guía en 90 (meta óptima)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ScaleSlider value={idMin} onChange={setIdMin} />
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#4D8B1F]">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-[#4D8B1F]" />
                90
              </span>
            </div>
          </div>
          <div className="h-[270px] overflow-y-auto pr-1">
            {idByMacro.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Sin registros para los filtros activos.
              </div>
            ) : (
              <div style={{ height: idInnerHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={idByMacro}
                    layout="vertical"
                    margin={{ top: 4, right: 42, left: 2, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" domain={[idMin, 100]} allowDataOverflow hide />
                    <YAxis
                      type="category"
                      dataKey="shortLabel"
                      width={115}
                      tick={{ fontSize: 10.5, fill: '#334155', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine
                      x={90}
                      stroke="#4D8B1F"
                      strokeDasharray="4 4"
                      strokeWidth={1.3}
                    />
                    <Tooltip
                      content={({ payload }) => {
                        if (!payload?.length) return null;
                        const row = payload[0].payload as {
                          name: string;
                          avgId: number;
                          activities: number;
                        };
                        return (
                          <div className="max-w-[240px] rounded-lg border border-[#E2E8F0] bg-white p-2 text-[11px] shadow-md">
                            <div className="font-bold text-[#002060]">{row.name}</div>
                            <div className="font-num mt-1 text-slate-600">
                              ID Promedio:{' '}
                              <strong className="text-[#002060]">{row.avgId.toFixed(1)}</strong> (
                              {row.activities} reg.)
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="avgId"
                      name="ID Final"
                      fill="#002060"
                      radius={[0, 4, 4, 0]}
                      barSize={17}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="avgId"
                        position="right"
                        formatter={(v: number) => Number(v).toFixed(1)}
                        style={{
                          fontSize: 10.5,
                          fill: '#002060',
                          fontFamily: 'JetBrains Mono',
                          fontWeight: 700,
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* 3. Estado de Actividades (Donut con total + "actividades" al centro y leyenda horizontal con %) */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
              Estado de Actividades
            </h3>
            <p className="text-[11px] text-slate-500">Cumplimiento del periodo filtrado</p>
          </div>

          <div className="relative my-1 h-[205px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusWithPct}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {statusWithPct.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number, name: string) => [`${v} reg.`, name]}
                  contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-num text-3xl font-extrabold leading-none text-[#002060]">
                {totalActivities}
              </span>
              <span className="mt-1 text-[11px] font-medium text-slate-500">actividades</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 border-t border-[#E2E8F0] pt-2.5 text-[11px]">
            {statusWithPct.map((st) => (
              <div key={st.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: st.color }}
                />
                <span className="font-semibold text-slate-700">{st.name}</span>
                <span className="font-num font-bold" style={{ color: st.textColor }}>
                  {st.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Banda 3 (3 cols): Calidad vs Oportuno (Scatter Semántico), Horas Semanales vs Meta, Horas por Origen (H-Bar + Cards) */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Calidad vs Oportuno: Eje X Oportuno, Eje Y Calidad, Verde >=90 ambos / Azul debajo + LabelList */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
                Calidad vs Oportuno
              </h3>
              <p className="text-[11px] text-slate-500">
                X: Oportuno • Y: Calidad (guías 85 y 90)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ScaleSlider value={scatterMin} onChange={setScatterMin} />
              <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#4D8B1F]">
                  <span className="h-2 w-2 rounded-full bg-[#92D050]" /> ≥90
                </span>
                <span className="inline-flex items-center gap-1 text-[#002060]">
                  <span className="h-2 w-2 rounded-full bg-[#002060]" /> &lt;90
                </span>
              </div>
            </div>
          </div>
          <div className="h-56 w-full">
            {macroScatter.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Sin actividades calificadas aún.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 18, right: 20, left: -14, bottom: 14 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="Oportuno"
                    domain={[scatterMin, 100]}
                    allowDataOverflow
                    tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                    label={{
                      value: 'Oportuno',
                      position: 'insideBottom',
                      offset: -8,
                      fontSize: 10,
                      fill: '#64748B',
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name="Calidad"
                    domain={[scatterMin, 100]}
                    allowDataOverflow
                    tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                  />
                  <ZAxis range={[75, 75]} />
                  <ReferenceLine x={85} stroke="#A16207" strokeDasharray="3 3" strokeWidth={1.1} />
                  <ReferenceLine y={85} stroke="#A16207" strokeDasharray="3 3" strokeWidth={1.1} />
                  <ReferenceLine x={90} stroke="#4D8B1F" strokeDasharray="4 4" strokeWidth={1.2} />
                  <ReferenceLine y={90} stroke="#4D8B1F" strokeDasharray="4 4" strokeWidth={1.2} />
                  <Tooltip
                    content={({ payload }) => {
                      if (!payload?.length) return null;
                      const pt = payload[0].payload as {
                        name: string;
                        x: number;
                        y: number;
                        idFinal: number;
                      };
                      return (
                        <div className="max-w-[230px] rounded-lg border border-[#E2E8F0] bg-white p-2 text-[11px] shadow-md">
                          <div className="font-bold text-[#002060]">{pt.name}</div>
                          <div className="font-num mt-1 flex flex-wrap gap-2 text-[10px]">
                            <span>Oportuno: {pt.x.toFixed(1)}</span>
                            <span>Calidad: {pt.y.toFixed(1)}</span>
                            <span className="font-bold text-[#002060]">
                              ID: {pt.idFinal.toFixed(1)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={macroScatter} isAnimationActive={false}>
                    {macroScatter.map((pt, idx) => (
                      <Cell
                        key={`${pt.name}-${idx}`}
                        fill={pt.isOptimal ? '#92D050' : '#002060'}
                        stroke={pt.isOptimal ? '#4D8B1F' : '#0A2540'}
                        strokeWidth={1.2}
                      />
                    ))}
                    <LabelList
                      dataKey="shortName"
                      position="top"
                      offset={6}
                      style={{ fontSize: 9, fill: '#334155', fontWeight: 600 }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Horas Semanales vs Meta */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
                Horas Semanales vs Meta ({weeklyGoalHours} h)
              </h3>
              <p className="text-[11px] text-slate-500">
                Carga semanal comparada frente a tu meta
              </p>
            </div>
            <span className="font-num inline-flex items-center gap-1 text-[10px] font-bold text-[#4D8B1F]">
              <span className="h-0.5 w-3 border-t-2 border-dashed border-[#4D8B1F]" />
              {weeklyGoalHours}h
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTrend} margin={{ top: 14, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#475569' }}
                />
                <YAxis tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#475569' }} />
                <Tooltip
                  formatter={(v: number) => [`${Number(v).toFixed(1)} hrs`, 'Horas']}
                  contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                />
                <ReferenceLine
                  y={weeklyGoalHours}
                  stroke="#4D8B1F"
                  strokeDasharray="4 4"
                  strokeWidth={1.6}
                />
                <Bar
                  dataKey="totalHours"
                  fill="#002060"
                  radius={[4, 4, 0, 0]}
                  barSize={22}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Horas por Origen (Barras Horizontales + Tarjetas Resumen con %, horas y registros) */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
              Horas por Origen (POA / PAA / Eventual)
            </h3>
            <p className="mb-2 text-[11px] text-slate-500">
              Distribución horizontal y participación porcentual
            </p>
          </div>

          <div style={{ height: originInnerHeight }} className="w-full">
            {originHours.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Sin registros por origen.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={originHours}
                  layout="vertical"
                  margin={{ top: 4, right: 48, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={68}
                    tick={{ fontSize: 11, fill: '#0A2540', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v: number) => [`${Number(v).toFixed(1)} hrs`, 'Horas']}
                    contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                  />
                  <Bar
                    dataKey="hours"
                    fill="#002060"
                    radius={[0, 5, 5, 0]}
                    barSize={20}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="hours"
                      position="right"
                      formatter={(v: number) =>
                        `${Number.isInteger(Number(v)) ? Number(v) : Number(v).toFixed(1)}h`
                      }
                      style={{
                        fontSize: 11,
                        fill: '#002060',
                        fontFamily: 'JetBrains Mono',
                        fontWeight: 700,
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Fila de tarjetas resumen por origen */}
          {originHours.length > 0 && (
            <div
              className="mt-2 grid gap-1.5 border-t border-[#E2E8F0] pt-2.5"
              style={{
                gridTemplateColumns: `repeat(${Math.min(originHours.length, 3)}, minmax(0, 1fr))`,
              }}
            >
              {originHours.map((o) => (
                <div
                  key={o.name}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 text-center"
                >
                  <div className="truncate text-[10px] font-bold uppercase text-slate-600">
                    {o.name}
                  </div>
                  <div className="font-num mt-0.5 text-sm font-extrabold text-[#002060]">
                    {o.pct.toFixed(1).replace('.', ',')}%
                  </div>
                  <div className="font-num text-[10px] text-slate-500">
                    {Number.isInteger(o.hours) ? o.hours : o.hours.toFixed(1)}h • {o.count} reg.
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
