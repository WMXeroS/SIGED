import React from 'react';

interface GaugeChartProps {
  title: string;
  subtitle?: string;
  value: number;
  hasData?: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const GaugeChart: React.FC<GaugeChartProps> = React.memo(({
  title,
  subtitle,
  value,
  hasData = true,
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  // Semicírculo superior: 180° (izquierda, valor 0) -> 360° (derecha, valor 100)
  const cx = 110;
  const cy = 102;
  const r = 76;

  const angleForValue = (v: number) => 180 + (v / 100) * 180;

  // Franjas semánticas exactas: Rojo <75, Amarillo 75-89.99, Verde >=90
  const redArc = describeArc(cx, cy, r, angleForValue(0), angleForValue(75));
  const yellowArc = describeArc(cx, cy, r, angleForValue(75), angleForValue(90));
  const greenArc = describeArc(cx, cy, r, angleForValue(90), angleForValue(100));

  const needleAngle = angleForValue(hasData ? clamped : 0);
  const needleTip = polarToCartesian(cx, cy, r - 10, needleAngle);
  const needleBaseLeft = polarToCartesian(cx, cy, 5, needleAngle - 90);
  const needleBaseRight = polarToCartesian(cx, cy, 5, needleAngle + 90);

  const badge = !hasData
    ? { label: 'Sin calificar', cls: 'bg-slate-100 text-slate-600' }
    : clamped >= 90
      ? { label: 'Óptimo (≥90)', cls: 'bg-[#EAF7DC] text-[#4D8B1F]' }
      : clamped >= 75
        ? { label: 'Aceptable (75–89)', cls: 'bg-[#FEF9C3] text-[#A16207]' }
        : { label: 'Crítico (<75)', cls: 'bg-[#FEE2E2] text-[#DC2626]' };

  return (
    <div className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            {title}
          </h3>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>

      <div className="mt-1 flex flex-col items-center">
        <svg viewBox="0 0 220 124" className="h-32 w-full max-w-[230px]">
          {/* Fondo de pista */}
          <path
            d={describeArc(cx, cy, r, 180, 360)}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={18}
            strokeLinecap="butt"
          />
          {/* Rojo < 75 */}
          <path d={redArc} fill="none" stroke="#EF1D23" strokeWidth={16} strokeLinecap="butt" />
          {/* Amarillo 75 - 89.99 */}
          <path d={yellowArc} fill="none" stroke="#FACC15" strokeWidth={16} strokeLinecap="butt" />
          {/* Verde >= 90 */}
          <path d={greenArc} fill="none" stroke="#92D050" strokeWidth={16} strokeLinecap="butt" />

          {/* Marcas de referencia 0, 75, 90, 100 */}
          {[0, 75, 90, 100].map((mark) => {
            const p = polarToCartesian(cx, cy, r + 15, angleForValue(mark));
            return (
              <text
                key={mark}
                x={p.x}
                y={p.y + 3}
                textAnchor="middle"
                className="font-num fill-slate-500 text-[9px] font-semibold"
              >
                {mark}
              </text>
            );
          })}

          {/* Aguja negra */}
          <polygon
            points={`${needleTip.x.toFixed(1)},${needleTip.y.toFixed(1)} ${needleBaseLeft.x.toFixed(1)},${needleBaseLeft.y.toFixed(1)} ${needleBaseRight.x.toFixed(1)},${needleBaseRight.y.toFixed(1)}`}
            fill="#0F172A"
          />
          <circle cx={cx} cy={cy} r={6} fill="#0F172A" />
          <circle cx={cx} cy={cy} r={2.5} fill="#FFFFFF" />
        </svg>

        <div className="-mt-2 flex items-baseline gap-1">
          <span className="font-num text-2xl font-extrabold text-[#002060]">
            {hasData ? clamped.toFixed(2) : '—'}
          </span>
          <span className="font-num text-xs font-semibold text-slate-400">/100</span>
        </div>
      </div>
    </div>
  );
});
