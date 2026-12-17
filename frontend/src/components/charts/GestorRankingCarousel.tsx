import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { getScoreColor, type PersonMetric } from '../../utils/analytics';

interface GestorRankingCarouselProps {
  people: PersonMetric[];
}

export const GestorRankingCarousel: React.FC<GestorRankingCarouselProps> = React.memo(({ people }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#002060]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
              Rendimiento por Gestor (Ranking Completo)
            </h3>
            <p className="text-[11px] text-slate-500">
              Todos los gestores evaluados en el corte ({people.length} usuarios, sin límite Top 5)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => scrollByAmount(-260)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#002060] transition hover:bg-[#002060] hover:text-white"
            aria-label="Desplazar ranking a la izquierda"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(260)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#002060] transition hover:bg-[#002060] hover:text-white"
            aria-label="Desplazar ranking a la derecha"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {people.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">
          No hay registros de gestores para los filtros seleccionados.
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="flex gap-2.5 overflow-x-auto pb-1.5"
          style={{ scrollSnapType: 'x proximity' }}
        >
          {people.map((p, idx) => {
            const scoreStyle = getScoreColor(p.gradedCount > 0 ? p.avgId : null);
            return (
              <div
                key={p.userId}
                style={{ scrollSnapAlign: 'start' }}
                className="w-56 shrink-0 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition hover:border-[#002060]/40 hover:bg-white"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          idx === 0
                            ? 'bg-[#002060] text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="truncate text-xs font-bold text-[#0A2540]">
                        {p.name}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-500">
                      {p.role} • {p.team}
                    </div>
                  </div>
                  <span
                    className={`font-num shrink-0 rounded-md px-1.5 py-0.5 text-xs font-extrabold ${scoreStyle.bg} ${scoreStyle.text}`}
                  >
                    {p.gradedCount > 0 ? p.avgId.toFixed(1) : '—'}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-1 border-t border-[#E2E8F0] pt-2 text-center">
                  <div>
                    <div className="text-[9px] uppercase text-slate-400">Prod.</div>
                    <div className="font-num text-[11px] font-bold text-[#002060]">
                      {p.avgProductivity.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-slate-400">Horas</div>
                    <div className="font-num text-[11px] font-bold text-[#002060]">
                      {p.totalHours.toFixed(0)}h
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-slate-400">Saldo</div>
                    <div
                      className={`font-num text-[11px] font-bold ${
                        p.netPoints >= 0 ? 'text-[#4D8B1F]' : 'text-[#DC2626]'
                      }`}
                    >
                      {p.netPoints >= 0 ? '+' : ''}
                      {p.netPoints.toFixed(0)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
