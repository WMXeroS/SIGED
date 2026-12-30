import React, { useCallback, useEffect, useState } from 'react';
import { Camera, History, Loader2, X } from 'lucide-react';
import { sigedApi } from '../../api/client';
import {
  PLAN_TYPE_TABS,
  type PlanType,
  type WorkPlanSnapshotPeriod,
} from '../../types/workPlan';

interface WorkPlanSnapshotsModalProps {
  open: boolean;
  planYear: number;
  currentPlanType: PlanType;
  canSnapshot: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const PLAN_TYPE_LABELS: Record<string, string> = {
  plan_trabajo: 'Plan de Trabajo',
  levantamiento: 'Levantamiento',
  plan_accion: 'Plan de Acción',
};

export const WorkPlanSnapshotsModal: React.FC<WorkPlanSnapshotsModalProps> = ({
  open,
  planYear,
  currentPlanType,
  canSnapshot,
  onClose,
  onNotify,
}) => {
  const [snapshots, setSnapshots] = useState<WorkPlanSnapshotPeriod[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [scopePlanType, setScopePlanType] = useState<PlanType | 'all'>(currentPlanType);

  const fetchSnapshots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await sigedApi.listWorkPlanSnapshots({ plan_year: planYear });
      setSnapshots(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el histórico de cierres.');
    } finally {
      setLoading(false);
    }
  }, [planYear]);

  useEffect(() => {
    if (!open) return;
    setScopePlanType(currentPlanType);
    void fetchSnapshots();
  }, [open, currentPlanType, fetchSnapshots]);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await sigedApi.createWorkPlanSnapshot({
        plan_year: planYear,
        plan_month: selectedMonth,
        plan_type: scopePlanType === 'all' ? null : scopePlanType,
      });
      onNotify(
        `Cierre ${MONTH_NAMES[selectedMonth - 1]} ${planYear} guardado (${res.inserted} nuevos, ${res.updated} actualizados).`,
      );
      await fetchSnapshots();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el cierre mensual.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#92D050]" />
            <div>
              <h2 className="text-sm font-bold">Cierres Mensuales (Snapshots {planYear})</h2>
              <p className="text-[11px] text-blue-200">
                Registra una fotografía mensual del avance proyectado, efectivo y validación por actividad.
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

        <div className="overflow-y-auto space-y-4 p-4 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          {canSnapshot && (
            <form
              onSubmit={handleGenerate}
              className="flex flex-wrap items-end gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              <div className="min-w-[140px] flex-1">
                <label className="mb-1 block font-semibold text-slate-700">Mes de Cierre</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
                >
                  {MONTH_NAMES.map((label, idx) => (
                    <option key={label} value={idx + 1}>
                      {String(idx + 1).padStart(2, '0')} — {label} {planYear}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[170px] flex-1">
                <label className="mb-1 block font-semibold text-slate-700">Alcance</label>
                <select
                  value={scopePlanType}
                  onChange={(e) => setScopePlanType(e.target.value as PlanType | 'all')}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
                >
                  {PLAN_TYPE_TABS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                  <option value="all">Las 3 etapas juntas</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-3.5 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>{saving ? 'Guardando...' : 'Generar Cierre'}</span>
              </button>
            </form>
          )}

          {/* Histórico */}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Histórico de Cortes Registrados
            </h3>
            {loading ? (
              <div className="flex h-28 items-center justify-center gap-2 text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#002060]" />
                <span>Cargando cierres...</span>
              </div>
            ) : snapshots.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E2E8F0] py-8 text-center text-slate-400">
                Aún no se han generado cierres mensuales para {planYear}.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="bg-[#F8FAFC] text-[10px] uppercase tracking-wider text-slate-500">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="px-3 py-2">Periodo</th>
                      <th className="px-3 py-2">Etapa</th>
                      <th className="px-3 py-2 text-right">Actividades</th>
                      <th className="px-3 py-2 text-right">Proyectado</th>
                      <th className="px-3 py-2 text-right">Efectivo</th>
                      <th className="px-3 py-2 text-center">Con / Sin Validación</th>
                      <th className="px-3 py-2 text-right">Fecha Registro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {snapshots.map((s) => (
                      <tr
                        key={`${s.snapshot_year}-${s.snapshot_month}-${s.plan_type}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-3 py-2 font-semibold text-[#002060]">
                          {MONTH_NAMES[s.snapshot_month - 1]} {s.snapshot_year}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {s.plan_type ? PLAN_TYPE_LABELS[s.plan_type] || s.plan_type : 'Todas'}
                        </td>
                        <td className="font-num px-3 py-2 text-right text-slate-700">
                          {s.activities}
                        </td>
                        <td className="font-num px-3 py-2 text-right font-semibold text-slate-700">
                          {(s.projected_progress * 100).toFixed(2)}%
                        </td>
                        <td className="font-num px-3 py-2 text-right font-bold text-[#4D8B1F]">
                          {(s.effective_progress * 100).toFixed(2)}%
                        </td>
                        <td className="font-num px-3 py-2 text-center text-[10px]">
                          <span className="text-[#4D8B1F] font-bold">{s.with_validation}</span>
                          {' / '}
                          <span className="text-slate-500 font-bold">{s.without_validation}</span>
                        </td>
                        <td className="font-num px-3 py-2 text-right text-slate-400">
                          {s.created_at ? s.created_at.slice(0, 16).replace('T', ' ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
