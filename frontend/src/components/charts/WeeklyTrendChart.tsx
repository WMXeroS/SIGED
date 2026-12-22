import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeeklyTrendPoint } from '../../utils/analytics';

interface WeeklyTrendChartProps {
  data: WeeklyTrendPoint[];
  title?: string;
}

export const WeeklyTrendChart: React.FC<WeeklyTrendChartProps> = React.memo(({
  data,
  title = 'Tendencia de ID por Semana',
}) => {
  const [yMin, setYMin] = useState<number>(75);

  return (
    <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            {title}
          </h3>
          <p className="text-[11px] text-slate-500">
            Evolución semanal ISO con líneas guía en 90 (óptimo) y 85 (umbral bono)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Barra ajustable de escala Y */}
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10px] font-semibold text-slate-600">
            <span>Eje Y:</span>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={yMin}
              onChange={(e) => setYMin(Number(e.target.value))}
              className="h-1.5 w-20 cursor-pointer accent-[#002060]"
            />
            <span className="font-num min-w-[44px] text-right font-bold text-[#002060]">
              {yMin}–100
            </span>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1 text-[#4D8B1F]">
              <span className="h-0.5 w-3 bg-[#4D8B1F]" /> 90
            </span>
            <span className="inline-flex items-center gap-1 text-[#A16207]">
              <span className="h-0.5 w-3 bg-[#A16207]" /> 85
            </span>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-xs text-slate-400">
          Sin datos semanales para los filtros seleccionados.
        </div>
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="sigedNavyArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#002060" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#002060" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                domain={[yMin, 100]}
                allowDataOverflow
                tick={{ fontSize: 10, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontFamily: 'JetBrains Mono',
                }}
                formatter={(val: number, name: string) => [
                  Number(val).toFixed(1),
                  name === 'avgId' ? 'ID Promedio' : name,
                ]}
              />
              <ReferenceLine y={90} stroke="#4D8B1F" strokeDasharray="4 4" strokeWidth={1.2} />
              <ReferenceLine y={85} stroke="#A16207" strokeDasharray="3 3" strokeWidth={1.2} />
              <Area
                type="monotone"
                dataKey="avgId"
                stroke="#002060"
                strokeWidth={2.2}
                fill="url(#sigedNavyArea)"
                isAnimationActive={false}
                dot={{ r: 3, fill: '#002060', strokeWidth: 1.5, stroke: '#FFFFFF' }}
                activeDot={{ r: 5, fill: '#002060' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});
