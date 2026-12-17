import React, { useEffect, useMemo, useState } from 'react';
import { Award, History, Lock, X } from 'lucide-react';
import { sigedApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { Activity, EvaluationEntry, PointRule } from '../../types/siged';

interface EvaluationModalProps {
  open: boolean;
  activity: Activity | null;
  pointRules: PointRule | null;
  onClose: () => void;
  onGraded: (updatedActivity: Activity) => void;
}

export const EvaluationModal: React.FC<EvaluationModalProps> = ({
  open,
  activity,
  pointRules,
  onClose,
  onGraded,
}) => {
  const { hasPermission } = useAuth();
  const canGrade = hasPermission('gradeActivities');

  const [quality, setQuality] = useState('90');
  const [timeliness, setTimeliness] = useState('90');
  const [justification, setJustification] = useState('');
  const [history, setHistory] = useState<EvaluationEntry[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !activity) return;
    setError(null);
    setQuality(String(activity.quality_score ?? 90));
    setTimeliness(String(activity.timeliness_score ?? 90));
    setJustification(activity.latest_justification || '');
    setLoadingHist(true);
    sigedApi
      .listEvaluations(activity.id)
      .then((rows) => setHistory(rows))
      .catch(() => setHistory([]))
      .finally(() => setLoadingHist(false));
  }, [open, activity]);

  const preview = useMemo(() => {
    if (!activity) return null;
    const q = Math.max(0, Math.min(100, Number(quality) || 0));
    const t = Math.max(0, Math.min(100, Number(timeliness) || 0));
    const p = activity.productivity_score;
    const threshold = pointRules?.umbral_bonificacion ?? 85;
    if (activity.is_historical_import || !activity.due_date) {
      const idBase = Number((0.3 * p + 0.4 * q + 0.3 * t).toFixed(2));
      return { idBase, bonus: 0, idFinal: idBase, threshold };
    }
    const idBase = Number((0.4 * p + 0.3 * q + 0.3 * t).toFixed(2));
    const bonDay = pointRules?.bonificacion_dia_puntos ?? 2;
    const bonMax = pointRules?.bonificacion_max_puntos ?? 10;
    const bonus =
      activity.early_days > 0 && idBase >= threshold
        ? Math.min(activity.early_days * bonDay, bonMax)
        : 0;
    const idFinal = Number(Math.min(100, Math.max(0, idBase + bonus)).toFixed(2));
    return { idBase, bonus, idFinal, threshold };
  }, [activity, quality, timeliness, pointRules]);

  if (!open || !activity) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGrade) return;
    setError(null);
    const q = Number(quality);
    const t = Number(timeliness);
    if (!Number.isFinite(q) || q < 0 || q > 100 || !Number.isFinite(t) || t < 0 || t > 100) {
      setError('Calidad y Oportuno deben estar entre 0 y 100.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await sigedApi.gradeActivity(activity.id, {
        quality_score: q,
        timeliness_score: t,
        justification: justification.trim(),
      });
      setHistory((prev) => [res.evaluation, ...prev]);
      onGraded(res.activity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar la evaluación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-blue-200" />
            <div>
              <h2 className="text-sm font-bold">
                {canGrade ? 'Evaluar Actividad' : 'Historial de Evaluación'} — #{activity.id}
              </h2>
              <p className="text-[11px] text-blue-200">
                {activity.user_full_name} • {activity.macro_activity} ({activity.week_label})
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

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* Contexto de la actividad */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="font-semibold text-[#0A2540]">{activity.description}</p>
            <div className="font-num mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
              <span>
                Productividad (40%): <strong className="text-[#002060]">{activity.productivity_score.toFixed(1)}</strong>
              </span>
              <span>
                Estado: <strong>{activity.status}</strong>
              </span>
              {activity.early_days > 0 && (
                <span className="font-bold text-[#4D8B1F]">
                  Anticipación: {activity.early_days} día(s)
                </span>
              )}
              {activity.delay_days > 0 && (
                <span className="font-bold text-[#DC2626]">
                  Atraso: {activity.delay_days} día(s) (−{activity.penalty_points} pts)
                </span>
              )}
            </div>
          </div>

          {/* Formulario de calificación (solo si tiene permiso gradeActivities) */}
          {canGrade && preview && (
            <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-[#E2E8F0] p-3.5">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Calidad (0–100) • Peso 30%
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-bold text-[#002060] focus:border-[#002060] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Oportuno (0–100) • Peso 30%
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={timeliness}
                    onChange={(e) => setTimeliness(e.target.value)}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-bold text-[#002060] focus:border-[#002060] focus:outline-none"
                  />
                </div>
              </div>

              {/* Vista previa instantánea del cálculo */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-[#F1F5F9] p-2.5 text-center">
                <div>
                  <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-slate-500">
                    <Lock className="h-2.5 w-2.5" /> ID Base
                  </div>
                  <div className="font-num text-base font-extrabold text-[#002060]">
                    {preview.idBase.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    Bono (Umbral ≥{preview.threshold})
                  </div>
                  <div
                    className={`font-num text-base font-extrabold ${
                      preview.bonus > 0 ? 'text-[#4D8B1F]' : 'text-slate-400'
                    }`}
                  >
                    +{preview.bonus.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-slate-500">
                    <Lock className="h-2.5 w-2.5" /> ID Final
                  </div>
                  <div
                    className={`font-num text-base font-extrabold ${
                      preview.idFinal >= 90
                        ? 'text-[#4D8B1F]'
                        : preview.idFinal >= 75
                          ? 'text-[#A16207]'
                          : 'text-[#DC2626]'
                    }`}
                  >
                    {preview.idFinal.toFixed(1)}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Justificación / Retroalimentación
                  </label>
                  <span className="font-num text-[10px] text-slate-400">
                    {justification.length}/600
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Sustente la calificación otorgada (se guardará en el historial inmutable)..."
                  className="w-full rounded-lg border border-[#E2E8F0] p-2.5 focus:border-[#002060] focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
                >
                  {submitting ? 'Guardando...' : 'Guardar Evaluación'}
                </button>
              </div>
            </form>
          )}

          {/* Historial inmutable */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#002060]">
              <History className="h-3.5 w-3.5" />
              <span>Historial Inmutable de Evaluaciones ({history.length})</span>
            </div>
            {loadingHist ? (
              <p className="py-4 text-center text-slate-400">Cargando historial...</p>
            ) : history.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E2E8F0] py-5 text-center text-slate-400">
                Aún no se han registrado evaluaciones para esta actividad.
              </p>
            ) : (
              <div className="space-y-2">
                {history.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0A2540]">{ev.evaluator_name}</span>
                      <span className="font-num text-[10px] text-slate-400">
                        {new Date(ev.created_at).toLocaleString('es-CO')}
                      </span>
                    </div>
                    <div className="font-num mt-1.5 flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5">
                        Prod: <strong>{ev.productivity_score_snapshot.toFixed(1)}</strong>
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5">
                        Cal: <strong>{ev.quality_score.toFixed(1)}</strong>
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5">
                        Opo: <strong>{ev.timeliness_score.toFixed(1)}</strong>
                      </span>
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 font-bold text-[#002060]">
                        ID Base: {ev.id_base_snapshot.toFixed(1)}
                      </span>
                      {ev.bonus_points_snapshot > 0 && (
                        <span className="rounded bg-[#EAF7DC] px-1.5 py-0.5 font-bold text-[#4D8B1F]">
                          +{ev.bonus_points_snapshot.toFixed(1)} bono
                        </span>
                      )}
                      <span className="rounded bg-[#002060] px-1.5 py-0.5 font-bold text-white">
                        ID Final: {ev.id_final_snapshot.toFixed(1)}
                      </span>
                    </div>
                    {ev.justification && (
                      <p className="mt-2 border-l-2 border-[#002060]/30 pl-2.5 text-[11px] italic text-slate-600">
                        “{ev.justification}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
