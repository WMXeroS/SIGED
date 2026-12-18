import React, { useMemo } from 'react';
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
import type { Activity } from '../../types/siged';
import {
  computePersonMetrics,
  computeStatusDistribution,
  computeTeamHours,
  computeWeeklyTrend,
  type KpiSummary,
} from '../../utils/analytics';
import { GaugeChart } from './GaugeChart';
import { GestorRankingCarousel } from './GestorRankingCarousel';
import { WeeklyTrendChart } from './WeeklyTrendChart';

interface GlobalDashboardBandsProps {
  filtered: Activity[];
  kpi: KpiSummary;
  mode: 'indicadores' | 'desempeno';
}

export const GlobalDashboardBands: React.FC<GlobalDashboardBandsProps> = React.memo(({
  filtered,
  kpi,
  mode,
}) => {
  const weeklyTrend = useMemo(() => computeWeeklyTrend(filtered), [filtered]);
  const people = useMemo(() => computePersonMetrics(filtered), [filtered]);
  const statusData = useMemo(() => computeStatusDistribution(filtered), [filtered]);
  const teamHours = useMemo(() => computeTeamHours(filtered), [filtered]);

  const prodByPerson = useMemo(
    () => [...people].sort((a, b) => b.avgProductivity - a.avgProductivity),
    [people],
  );
  const idByPerson = useMemo(
    () => [...people].sort((a, b) => b.avgId - a.avgId),
    [people],
  );
  const hoursByPerson = useMemo(
    () => [...people].sort((a, b) => b.totalHours - a.totalHours),
    [people],
  );

  // 1 punto por gestor usando sus promedios de Oportuno (X) y Calidad (Y)
  const scatterData = useMemo(() => {
    return people
      .filter((p) => p.gradedCount > 0)
      .map((p) => ({
        name: p.shortName,
        fullName: p.name,
        x: Number(p.avgTimeliness.toFixed(2)), // Eje X = Oportuno
        y: Number(p.avgQuality.toFixed(2)),    // Eje Y = Calidad
        idFinal: p.avgId,
        count: p.gradedCount,
      }));
  }, [people]);

  // Dominio dinámico: [80, 100] por defecto (si algún gestor baja de 80, se ajusta automáticamente)
  const scatterDomain = useMemo<[number, number]>(() => {
    if (scatterData.length === 0) return [80, 100];
    const minVal = Math.min(...scatterData.map((d) => Math.min(d.x, d.y)));
    return [minVal < 80 ? Math.max(0, Math.floor(minVal / 5) * 5) : 80, 100];
  }, [scatterData]);

  const dynamicHeight = (count: number) => Math.max(190, count * 34);

  return (
    <div className="space-y-3">
      {/* Banda 1: Velocímetros ID Actual + ID Global + Tendencia Semanal */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-3">
          <GaugeChart
            title="ID Actual"
            subtitle="Índice de desempeño filtrado"
            value={kpi.idActual}
            hasData={kpi.avgQuality !== null}
          />
        </div>
        <div className="xl:col-span-3">
          <GaugeChart
            title="ID Global"
            subtitle="Referencia total institucional"
            value={kpi.idGlobal}
            hasData={kpi.idGlobal > 0}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-6">
          <WeeklyTrendChart data={weeklyTrend} />
        </div>
      </section>

            {/* Banda 1B: Ranking Completo en carrusel horizontal */}
      <div id="seccion-desempeno" className="scroll-mt-20">
        <GestorRankingCarousel people={people} />
      </div>

      {/* Banda 2 (3 cols): Productividad por Persona, Promedio ID por Persona, Estado Donut */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Productividad Promedio por Persona (#002060 con scroll interno) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Productividad Promedio por Persona
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">Escala 0–100 (Azul Institucional)</p>
          <div className="max-h-56 overflow-y-auto pr-1">
            {prodByPerson.length === 0 ? (
              <EmptyChart />
            ) : (
              <div style={{ height: dynamicHeight(prodByPerson.length) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={prodByPerson}
                    layout="vertical"
                    margin={{ top: 2, right: 36, left: 4, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" domain={[0, 100]} hide />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(v: number) => [Number(v).toFixed(1), 'Productividad']}
                      contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                    />
                    <Bar dataKey="avgProductivity" fill="#002060" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                      <LabelList
                        dataKey="avgProductivity"
                        position="right"
                        formatter={(v: number) => Number(v).toFixed(1)}
                        style={{ fontSize: 10, fill: '#002060', fontFamily: 'JetBrains Mono', fontWeight: 700 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Promedio ID por Persona (#002060 con scroll interno) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Promedio ID por Persona
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">Índice de Desempeño Final (0–100)</p>
          <div className="max-h-56 overflow-y-auto pr-1">
            {idByPerson.length === 0 ? (
              <EmptyChart />
            ) : (
              <div style={{ height: dynamicHeight(idByPerson.length) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={idByPerson}
                    layout="vertical"
                    margin={{ top: 2, right: 36, left: 4, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" domain={[0, 100]} hide />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(v: number) => [Number(v).toFixed(1), 'ID Final']}
                      contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                    />
                    <Bar dataKey="avgId" fill="#002060" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                      <LabelList
                        dataKey="avgId"
                        position="right"
                        formatter={(v: number) => Number(v).toFixed(1)}
                        style={{ fontSize: 10, fill: '#002060', fontFamily: 'JetBrains Mono', fontWeight: 700 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Estado de Actividades (Donut semántico con total al centro) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Estado de Actividades
          </h3>
          <p className="mb-1 text-[11px] text-slate-500">Distribución automática por cumplimiento</p>
          <div className="relative h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={68}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {statusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-num text-2xl font-extrabold text-[#002060]">
                {filtered.length}
              </span>
              <span className="text-[10px] font-semibold uppercase text-slate-400">Total</span>
            </div>
          </div>
          <div className="mt-1 grid grid-cols-3 gap-1 border-t border-[#E2E8F0] pt-2 text-center">
            {statusData.map((st) => (
              <div key={st.name}>
                <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-slate-600">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: st.color }}
                  />
                  <span>{st.name}</span>
                </div>
                <div
                  className="font-num text-xs font-bold"
                  style={{ color: st.textColor }}
                >
                  {st.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Banda 3 (3 cols): Calidad vs Oportuno, Horas por Persona, Horas por Equipo */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Calidad vs Oportuno ScatterChart (por Gestor) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Calidad vs Oportuno
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">
            Promedio por gestor (guías en 85 y 90)
          </p>
          <div className="h-56 w-full">
            {scatterData.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 18, right: 18, left: -10, bottom: 14 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="Oportuno"
                    domain={scatterDomain}
                    tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                    label={{
                      value: 'OPORTUNO',
                      position: 'insideBottom',
                      offset: -8,
                      style: { fontSize: 9, fill: '#002060', fontWeight: 700 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name="Calidad"
                    domain={scatterDomain}
                    tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                    label={{
                      value: 'CALIDAD',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 18,
                      style: { fontSize: 9, fill: '#002060', fontWeight: 700 },
                    }}
                  />
                  <ZAxis range={[55, 55]} />
                  <ReferenceLine x={85} stroke="#A16207" strokeDasharray="3 3" />
                  <ReferenceLine y={85} stroke="#A16207" strokeDasharray="3 3" />
                  <ReferenceLine x={90} stroke="#4D8B1F" strokeDasharray="4 4" />
                  <ReferenceLine y={90} stroke="#4D8B1F" strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      if (!payload || !payload.length) return null;
                      const pt = payload[0].payload as {
                        fullName: string;
                        x: number;
                        y: number;
                        idFinal: number;
                        count: number;
                      };
                      return (
                        <div className="max-w-[220px] rounded-lg border border-[#E2E8F0] bg-white p-2 text-[11px] shadow-md">
                          <div className="font-bold text-[#002060]">{pt.fullName}</div>
                          <div className="text-[10px] text-slate-500">
                            {pt.count} actividades calificadas
                          </div>
                          <div className="font-num mt-1 flex gap-2 text-[10px] font-semibold">
                            <span>Opo: {pt.x.toFixed(1)}</span>
                            <span>Cal: {pt.y.toFixed(1)}</span>
                            <span className="text-[#002060]">ID: {pt.idFinal.toFixed(1)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    data={scatterData}
                    fill="#002060"
                    fillOpacity={0.9}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="name"
                      position="top"
                      offset={6}
                      style={{ fontSize: 10, fill: '#002060', fontWeight: 700 }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Horas por Persona (#002060) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Horas por Persona
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">Carga asignada acumulada (hrs)</p>
          <div className="max-h-52 overflow-y-auto pr-1">
            {hoursByPerson.length === 0 ? (
              <EmptyChart />
            ) : (
              <div style={{ height: dynamicHeight(hoursByPerson.length) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={hoursByPerson}
                    layout="vertical"
                    margin={{ top: 2, right: 42, left: 4, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={96}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(v: number) => [`${Number(v).toFixed(1)} hrs`, 'Horas']}
                      contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                    />
                    <Bar dataKey="totalHours" fill="#002060" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                      <LabelList
                        dataKey="totalHours"
                        position="right"
                        formatter={(v: number) => `${Number(v).toFixed(0)}h`}
                        style={{ fontSize: 10, fill: '#002060', fontFamily: 'JetBrains Mono', fontWeight: 700 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Horas por Equipo (#002060 + %) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Horas por Equipo
          </h3>
          <p className="mb-2 text-[11px] text-slate-500">Distribución y participación porcentual</p>
          <div className="h-36 w-full">
            {teamHours.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamHours} margin={{ top: 14, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v: number) => [`${Number(v).toFixed(1)} hrs`, 'Horas']}
                    contentStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }}
                  />
                  <Bar dataKey="hours" fill="#002060" radius={[5, 5, 0, 0]} barSize={44} isAnimationActive={false}>
                    <LabelList
                      dataKey="pct"
                      position="top"
                      formatter={(v: number) => `${v}%`}
                      style={{ fontSize: 11, fill: '#002060', fontFamily: 'JetBrains Mono', fontWeight: 700 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 space-y-1 border-t border-[#E2E8F0] pt-2">
            {teamHours.map((t) => (
              <div key={t.name} className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{t.name}</span>
                <span className="font-num font-bold text-[#002060]">
                  {t.hours.toFixed(1)}h ({t.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* En la vista Desempeño añadimos resumen comparativo de matriz de gestores */}
      {mode === 'desempeno' && people.length > 0 && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#002060]">
            Resumen Comparativo Detallado por Gestor
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#002060] text-white">
                  <th className="rounded-tl-lg px-3 py-2 font-semibold">#</th>
                  <th className="px-3 py-2 font-semibold">Gestor</th>
                  <th className="px-3 py-2 font-semibold">Rol / Equipo</th>
                  <th className="px-3 py-2 text-right font-semibold">Activ.</th>
                  <th className="px-3 py-2 text-right font-semibold">Horas</th>
                  <th className="px-3 py-2 text-right font-semibold">Prod.</th>
                  <th className="px-3 py-2 text-right font-semibold">Calidad</th>
                  <th className="px-3 py-2 text-right font-semibold">Oportuno</th>
                  <th className="px-3 py-2 text-right font-semibold">Bono / Pen.</th>
                  <th className="rounded-tr-lg px-3 py-2 text-right font-semibold">ID Prom.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {people.map((p, idx) => (
                  <tr key={p.userId} className="hover:bg-slate-50">
                    <td className="font-num px-3 py-2 font-semibold text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2 font-semibold text-[#002060]">{p.name}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {p.role} · {p.team}
                    </td>
                    <td className="font-num px-3 py-2 text-right">{p.activities}</td>
                    <td className="font-num px-3 py-2 text-right">{p.totalHours.toFixed(1)}h</td>
                    <td className="font-num px-3 py-2 text-right">{p.avgProductivity.toFixed(1)}</td>
                    <td className="font-num px-3 py-2 text-right">{p.avgQuality.toFixed(1)}</td>
                    <td className="font-num px-3 py-2 text-right">{p.avgTimeliness.toFixed(1)}</td>
                    <td className="font-num px-3 py-2 text-right">
                      <span className="text-[#4D8B1F]">+{p.bonusPoints}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-[#DC2626]">-{p.penaltyPoints}</span>
                    </td>
                    <td className="font-num px-3 py-2 text-right font-bold text-[#002060]">
                      {p.avgId.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
});

const EmptyChart: React.FC = () => (
  <div className="flex h-full min-h-[120px] items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-xs text-slate-400">
    Sin datos para los filtros seleccionados
  </div>
);
