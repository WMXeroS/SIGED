import React, { useEffect, useState } from 'react';
import { Calculator, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import type { PointRule, PointRuleUpdate } from '../../types/siged';

interface PointRulesModalProps {
  open: boolean;
  rules: PointRule | null;
  onClose: () => void;
  onSave: (payload: PointRuleUpdate) => Promise<void>;
}

export const PointRulesModal: React.FC<PointRulesModalProps> = ({
  open,
  rules,
  onClose,
  onSave,
}) => {
  const [penDay, setPenDay] = useState(3);
  const [penMax, setPenMax] = useState(30);
  const [bonDay, setBonDay] = useState(2);
  const [bonMax, setBonMax] = useState(10);
  const [threshold, setThreshold] = useState(85);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !rules) return;
    setError(null);
    setPenDay(rules.penalizacion_dia_puntos);
    setPenMax(rules.penalizacion_max_puntos);
    setBonDay(rules.bonificacion_dia_puntos);
    setBonMax(rules.bonificacion_max_puntos);
    setThreshold(rules.umbral_bonificacion);
  }, [open, rules]);

  if (!open) return null;

  // Simulador en vivo de 3 escenarios
  const sc1Eligible = 88 >= threshold;
  const sc1Bonus = sc1Eligible ? Math.min(2 * bonDay, bonMax) : 0;
  const sc1Final = Math.min(100, 88 + sc1Bonus);

  const sc2Eligible = 82 >= threshold;
  const sc2Bonus = sc2Eligible ? Math.min(2 * bonDay, bonMax) : 0;
  const sc2Final = Math.min(100, 82 + sc2Bonus);

  const sc3Penalty = Math.min(2 * penDay, penMax);
  const sc3Prod = Math.max(0, 100 - sc3Penalty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({
        penalizacion_dia_puntos: penDay,
        penalizacion_max_puntos: penMax,
        bonificacion_dia_puntos: bonDay,
        bonificacion_max_puntos: bonMax,
        umbral_bonificacion: threshold,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar las reglas.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-blue-200" />
            <div>
              <h2 className="text-sm font-bold">Reglas de Puntos y Umbral de Bonificación</h2>
              <p className="text-[11px] text-blue-200">
                Al guardar, el servidor recalculará automáticamente todo el histórico en PostgreSQL.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-red-200/80 bg-red-50/40 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-[#DC2626]">
                Penalización por Atraso
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Pts / día atraso
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={penDay}
                    onChange={(e) => setPenDay(Number(e.target.value))}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#DC2626]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Tope máximo pts
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={penMax}
                    onChange={(e) => setPenMax(Number(e.target.value))}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#DC2626]"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-green-200/80 bg-[#EAF7DC]/40 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-[#4D8B1F]">
                Bonificación por Entrega Anticipada
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Pts / día anticip.
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={bonDay}
                    onChange={(e) => setBonDay(Number(e.target.value))}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#4D8B1F]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Tope máximo pts
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={bonMax}
                    onChange={(e) => setBonMax(Number(e.target.value))}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#4D8B1F]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="font-bold text-[#002060]">
                  Umbral Mínimo de ID Base para Bonificar
                </label>
                <p className="text-[11px] text-slate-500">
                  La bonificación solo aplica si <code className="font-num">id_base ≥ umbral</code>.
                </p>
              </div>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="font-num w-24 rounded-lg border border-[#002060]/40 bg-white px-3 py-1.5 text-center text-sm font-extrabold text-[#002060]"
              />
            </div>
          </div>

          {/* Simulador en vivo de 3 escenarios */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#002060]">
              <Calculator className="h-3.5 w-3.5" />
              <span>Simulador en Vivo (3 Escenarios)</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {/* Escenario 1 */}
              <div className="rounded-lg border border-green-200 bg-[#EAF7DC]/50 p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#4D8B1F]">
                  Escenario 1 • Base 88 + 2d antes
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {sc1Eligible
                    ? `Cumple umbral (88 ≥ ${threshold}) → gana bono`
                    : `No alcanza umbral (88 < ${threshold})`}
                </p>
                <div className="font-num mt-1.5 text-sm font-extrabold text-[#4D8B1F]">
                  +{sc1Bonus.toFixed(1)} pts → ID {sc1Final.toFixed(1)}
                </div>
              </div>

              {/* Escenario 2 */}
              <div className="rounded-lg border border-amber-200 bg-[#FEF9C3]/50 p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#A16207]">
                  Escenario 2 • Base 82 + 2d antes
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {sc2Eligible
                    ? `Cumple umbral (82 ≥ ${threshold}) → gana bono`
                    : `Bajo umbral (82 < ${threshold}) → sin bono`}
                </p>
                <div className="font-num mt-1.5 text-sm font-extrabold text-[#A16207]">
                  +{sc2Bonus.toFixed(1)} pts → ID {sc2Final.toFixed(1)}
                </div>
              </div>

              {/* Escenario 3 */}
              <div className="rounded-lg border border-red-200 bg-[#FEE2E2]/50 p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#DC2626]">
                  Escenario 3 • Atraso de 2 días
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Descuento directo sobre productividad semanal
                </p>
                <div className="font-num mt-1.5 text-sm font-extrabold text-[#DC2626]">
                  −{sc3Penalty.toFixed(1)} pts → Prod. {sc3Prod.toFixed(1)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
              <span>{saving ? 'Recalculando histórico...' : 'Guardar y Recalcular Todo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
