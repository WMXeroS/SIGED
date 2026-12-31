import React, { useEffect, useState } from 'react';
import { Lock, Plus, Trash2, X } from 'lucide-react';
import type { UserOption } from '../../types/siged';
import type {
  AssignmentType,
  PlanType,
  WorkPlanActivity,
  WorkPlanActivityCreatePayload,
  WorkPlanActivityUpdatePayload,
  WorkPlanProject,
} from '../../types/workPlan';

interface WorkPlanActivityModalProps {
  open: boolean;
  planType: PlanType;
  activity: WorkPlanActivity | null;
  defaultProjectId: number | null;
  projects: WorkPlanProject[];
  userOptions: UserOption[];
  canValidate: boolean;
  onClose: () => void;
  onSaveCreate: (payload: WorkPlanActivityCreatePayload) => Promise<void>;
  onSaveUpdate: (id: number, payload: WorkPlanActivityUpdatePayload) => Promise<void>;
}

interface DraftAssignment {
  user_id: number | null;
  person_name: string;
  role_title: string;
  assignment_type: AssignmentType;
}

const optRatioToPct = (ratio: number | undefined | null): string => {
  if (ratio === undefined || ratio === null || Number.isNaN(ratio)) return '';
  return String(Number((ratio * 100).toFixed(4)));
};

const pctToOptRatio = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return n / 100;
};

const strToOptInt = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  const n = Math.round(Number(s));
  return Number.isFinite(n) ? n : null;
};

export const WorkPlanActivityModal: React.FC<WorkPlanActivityModalProps> = ({
  open,
  planType,
  activity,
  defaultProjectId,
  projects,
  userOptions,
  canValidate,
  onClose,
  onSaveCreate,
  onSaveUpdate,
}) => {
  const isEditing = Boolean(activity);

  const [projectId, setProjectId] = useState<number>(defaultProjectId || projects[0]?.id || 0);
  const [description, setDescription] = useState('');
  const [expectedProduct, setExpectedProduct] = useState('');
  const [workingDays, setWorkingDays] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [nroDias, setNroDias] = useState('');
  const [nroMeses, setNroMeses] = useState('');
  const [diasFechaLimite, setDiasFechaLimite] = useState('');
  const [dnriSubdirection, setDnriSubdirection] = useState('');
  const [responsibleArea, setResponsibleArea] = useState('');
  const [interactingArea, setInteractingArea] = useState('');
  const [requiredResource, setRequiredResource] = useState('');
  const [projectWeightPct, setProjectWeightPct] = useState('');
  const [targetPct2025, setTargetPct2025] = useState('');
  const [totalTargetPct2025, setTotalTargetPct2025] = useState('');
  const [targetPct2026, setTargetPct2026] = useState('');
  const [executedPct2026, setExecutedPct2026] = useState('');
  const [weightedExecutedPct, setWeightedExecutedPct] = useState('');
  const [validationStatus, setValidationStatus] = useState('');
  const [mes, setMes] = useState('');
  const [avanceProyectado, setAvanceProyectado] = useState('');
  const [avanceEfectivo, setAvanceEfectivo] = useState('');
  const [responsibleRole, setResponsibleRole] = useState('');
  const [coordinatorRole, setCoordinatorRole] = useState('');
  const [cutoffDate, setCutoffDate] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [assignments, setAssignments] = useState<DraftAssignment[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (activity) {
      setProjectId(activity.project_id);
      setDescription(activity.description);
      setExpectedProduct(activity.expected_product || '');
      setWorkingDays(activity.working_days !== null ? String(activity.working_days) : '');
      setStartDate(activity.start_date || '');
      setEndDate(activity.end_date || '');
      setNroDias(activity.nro_dias !== null ? String(activity.nro_dias) : '');
      setNroMeses(activity.nro_meses !== null ? String(activity.nro_meses) : '');
      setDiasFechaLimite(activity.dias_fecha_limite !== null ? String(activity.dias_fecha_limite) : '');
      setDnriSubdirection(activity.dnri_subdirection || '');
      setResponsibleArea(activity.responsible_area || '');
      setInteractingArea(activity.interacting_area || '');
      setRequiredResource(activity.required_resource || '');
      setProjectWeightPct(optRatioToPct(activity.project_weight_pct));
      setTargetPct2025(optRatioToPct(activity.target_pct_2025));
      setTotalTargetPct2025(optRatioToPct(activity.total_target_pct_2025));
      setTargetPct2026(optRatioToPct(activity.target_pct_2026));
      setExecutedPct2026(optRatioToPct(activity.executed_pct_2026));
      setWeightedExecutedPct(optRatioToPct(activity.weighted_executed_pct));
      setValidationStatus(activity.validation_status || '');
      setMes(activity.mes !== null ? String(activity.mes) : '');
      setAvanceProyectado(optRatioToPct(activity.avance_proyectado));
      setAvanceEfectivo(optRatioToPct(activity.avance_efectivo));
      setResponsibleRole(activity.responsible_role || '');
      setCoordinatorRole(activity.coordinator_role || '');
      setCutoffDate(activity.cutoff_date || '');
      setSortOrder(String(activity.sort_order ?? 0));
      setAssignments(
        (activity.assignments || []).map((a) => ({
          user_id: a.user_id ?? null,
          person_name: a.person_name,
          role_title: a.role_title || '',
          assignment_type: a.assignment_type,
        })),
      );
    } else {
      setProjectId(defaultProjectId || projects[0]?.id || 0);
      setDescription('');
      setExpectedProduct('');
      setWorkingDays('');
      setStartDate('');
      setEndDate('');
      setNroDias('');
      setNroMeses('');
      setDiasFechaLimite('');
      setDnriSubdirection('');
      setResponsibleArea('');
      setInteractingArea('');
      setRequiredResource('');
      setProjectWeightPct('');
      setTargetPct2025('');
      setTotalTargetPct2025('');
      setTargetPct2026('');
      setExecutedPct2026('');
      setWeightedExecutedPct('');
      setValidationStatus('');
      setMes('');
      setAvanceProyectado('');
      setAvanceEfectivo('');
      setResponsibleRole('');
      setCoordinatorRole('');
      setCutoffDate('');
      setSortOrder('0');
      setAssignments([]);
    }
  }, [open, activity, defaultProjectId, projects]);

  if (!open) return null;

  const addAssignmentRow = () => {
    setAssignments((prev) => [
      ...prev,
      { user_id: null, person_name: '', role_title: '', assignment_type: 'responsable' },
    ]);
  };

  const updateAssignmentRow = (idx: number, patch: Partial<DraftAssignment>) => {
    setAssignments((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeAssignmentRow = (idx: number) => {
    setAssignments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!projectId) {
      setError('Seleccione un proyecto para asociar la actividad.');
      return;
    }
    if (!description.trim()) {
      setError('La descripción de la actividad es obligatoria.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError('La fecha fin no puede ser anterior a la fecha de inicio.');
      return;
    }

    const cleanAssignments = assignments
      .filter((a) => a.person_name.trim().length > 0)
      .map((a) => ({
        user_id: a.user_id,
        person_name: a.person_name.trim(),
        role_title: a.role_title.trim() || null,
        assignment_type: a.assignment_type,
      }));

    const baseFields = {
      project_id: projectId,
      description: description.trim(),
      expected_product: expectedProduct.trim() || null,
      working_days: strToOptInt(workingDays),
      start_date: startDate || null,
      end_date: endDate || null,
      nro_dias: strToOptInt(nroDias),
      nro_meses: strToOptInt(nroMeses),
      dias_fecha_limite: strToOptInt(diasFechaLimite),
      dnri_subdirection: dnriSubdirection.trim() || null,
      responsible_area: responsibleArea.trim() || null,
      interacting_area: interactingArea.trim() || null,
      required_resource: requiredResource.trim() || null,
      project_weight_pct: pctToOptRatio(projectWeightPct),
      target_pct_2025: pctToOptRatio(targetPct2025),
      total_target_pct_2025: pctToOptRatio(totalTargetPct2025),
      target_pct_2026: pctToOptRatio(targetPct2026),
      executed_pct_2026: pctToOptRatio(executedPct2026),
      weighted_executed_pct: pctToOptRatio(weightedExecutedPct),
      validation_status: validationStatus.trim() || null,
      mes: strToOptInt(mes),
      avance_proyectado: pctToOptRatio(avanceProyectado),
      avance_efectivo: pctToOptRatio(avanceEfectivo),
      responsible_role: responsibleRole.trim() || null,
      coordinator_role: coordinatorRole.trim() || null,
      cutoff_date: cutoffDate || null,
      sort_order: strToOptInt(sortOrder) ?? 0,
      assignments: cleanAssignments,
    };

    setSubmitting(true);
    try {
      if (isEditing && activity) {
        const updatePayload: WorkPlanActivityUpdatePayload = { ...baseFields };
        if (!canValidate) {
          delete updatePayload.validation_status;
        }
        await onSaveUpdate(activity.id, updatePayload);
      } else {
        await onSaveCreate({
          ...baseFields,
          validation_status: canValidate ? baseFields.validation_status : null,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la actividad.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div>
            <h2 className="text-sm font-bold">
              {isEditing ? `Editar Actividad #${activity?.id}` : 'Nueva Actividad — Plan de Trabajo'}
            </h2>
            <p className="text-[11px] text-blue-200">
              Los campos vacíos se guardan como NULL (sin valores predeterminados ficticios).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-3 p-4 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Proyecto / Iniciativa</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(Number(e.target.value))}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.item_number !== null ? `${p.item_number}. ` : ''}
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Actividad *</label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] p-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Producto Esperado / Medio de Verificación
              </label>
              <textarea
                rows={2}
                value={expectedProduct}
                onChange={(e) => setExpectedProduct(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] p-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          {/* Fechas y duraciones */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Fecha Inicio</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Fecha Fin</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Días Lab.</label>
              <input
                type="number"
                min="0"
                value={workingDays}
                onChange={(e) => setWorkingDays(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Nro. Días</label>
              <input
                type="number"
                value={nroDias}
                onChange={(e) => setNroDias(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Nro. Meses</label>
              <input
                type="number"
                value={nroMeses}
                onChange={(e) => setNroMeses(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            {/* Fecha de corte oculta temporalmente en Levantamiento */}
            {planType !== 'levantamiento' && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Fecha Corte</label>
                <input
                  type="date"
                  value={cutoffDate}
                  onChange={(e) => setCutoffDate(e.target.value)}
                  className="font-num w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 focus:border-[#002060] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Porcentajes y avances reales */}
          <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-4 lg:grid-cols-8">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Pond. (%)</label>
              <input
                type="number"
                step="0.0001"
                value={projectWeightPct}
                onChange={(e) => setProjectWeightPct(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Meta 25 (%)</label>
              <input
                type="number"
                step="0.0001"
                value={targetPct2025}
                onChange={(e) => setTargetPct2025(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Tot. 25 (%)</label>
              <input
                type="number"
                step="0.0001"
                value={totalTargetPct2025}
                onChange={(e) => setTotalTargetPct2025(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Meta 26 (%)</label>
              <input
                type="number"
                step="0.0001"
                value={targetPct2026}
                onChange={(e) => setTargetPct2026(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#002060]">Ejec. 26 (%)</label>
              <input
                type="number"
                step="0.0001"
                value={executedPct2026}
                onChange={(e) => setExecutedPct2026(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border-2 border-[#002060]/30 bg-white px-2 py-1.5 font-bold text-[#002060] focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">% Pond. Ej.</label>
              <input
                type="number"
                step="0.0001"
                value={weightedExecutedPct}
                onChange={(e) => setWeightedExecutedPct(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Av. Proy (%)</label>
              <input
                type="number"
                step="0.0001"
                value={avanceProyectado}
                onChange={(e) => setAvanceProyectado(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#4D8B1F]">Av. Efec (%)</label>
              <input
                type="number"
                step="0.0001"
                value={avanceEfectivo}
                onChange={(e) => setAvanceEfectivo(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 font-semibold text-[#4D8B1F] focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          {/* Validación, Mes, Días Límite, Orden */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <span>Validación (literal)</span>
                {!canValidate && <Lock className="h-3 w-3 text-slate-400" />}
              </label>
              <input
                type="text"
                disabled={!canValidate}
                value={validationStatus}
                onChange={(e) => setValidationStatus(e.target.value)}
                placeholder="Vacío = NULL"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Mes (1-12)</label>
              <input
                type="number"
                min="1"
                max="12"
                value={mes}
                onChange={(e) => setMes(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Días Fecha Límite</label>
              <input
                type="number"
                value={diasFechaLimite}
                onChange={(e) => setDiasFechaLimite(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Orden</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          {/* Subdirección, Áreas y Roles */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Subdirección DNRI</label>
              <textarea
                rows={2}
                value={dnriSubdirection}
                onChange={(e) => setDnriSubdirection(e.target.value)}
                placeholder="Valor exacto de subdirección"
                className="w-full rounded-lg border border-[#E2E8F0] p-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Área Responsable</label>
              <input
                type="text"
                maxLength={100}
                value={responsibleArea}
                onChange={(e) => setResponsibleArea(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
              <label className="mt-2 mb-1 block font-semibold text-slate-700">Recurso Necesario</label>
              <input
                type="text"
                maxLength={100}
                value={requiredResource}
                onChange={(e) => setRequiredResource(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Área con la que Interactúa</label>
              <input
                type="text"
                maxLength={150}
                value={interactingArea}
                onChange={(e) => setInteractingArea(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Cargo Responsable de la Ejecución (literal)
              </label>
              <textarea
                rows={2}
                value={responsibleRole}
                onChange={(e) => setResponsibleRole(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] p-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Cargo Coordinador (literal)
              </label>
              <textarea
                rows={2}
                value={coordinatorRole}
                onChange={(e) => setCoordinatorRole(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] p-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          {/* Asignaciones múltiples */}
          <div className="rounded-lg border border-[#E2E8F0] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#002060]">
                Asignaciones ({assignments.length})
              </span>
              <button
                type="button"
                onClick={addAssignmentRow}
                className="inline-flex items-center gap-1 rounded-md border border-[#002060]/30 bg-[#EEF2F9] px-2.5 py-1 text-[11px] font-semibold text-[#002060] hover:bg-[#002060] hover:text-white transition"
              >
                <Plus className="h-3 w-3" />
                Agregar asignación
              </button>
            </div>

            {assignments.length === 0 ? (
              <p className="text-[11px] text-slate-400">Sin asignaciones registradas.</p>
            ) : (
              <div className="space-y-2">
                {assignments.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] p-2 sm:grid-cols-12 items-center"
                  >
                    <select
                      value={row.assignment_type}
                      onChange={(e) =>
                        updateAssignmentRow(idx, {
                          assignment_type: e.target.value as AssignmentType,
                        })
                      }
                      className="sm:col-span-3 rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
                    >
                      <option value="responsable">Responsable</option>
                      <option value="coordinador">Coordinador</option>
                      {/* responsable_corte (AJ) deshabilitado temporalmente en Levantamiento;
                          se muestra solo si un registro previo ya lo tuviera asignado */}
                      {row.assignment_type === 'responsable_corte' && (
                        <option value="responsable_corte">Responsable Corte (AJ)</option>
                      )}
                      <option value="subdireccion">Subdirección</option>
                    </select>

                    <select
                      value={row.user_id ?? ''}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        const found = userOptions.find((u) => u.id === val);
                        updateAssignmentRow(idx, {
                          user_id: val,
                          person_name:
                            found && !row.person_name.trim() ? found.full_name : row.person_name,
                        });
                      }}
                      className="sm:col-span-3 rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
                    >
                      <option value="">Sin usuario SIGED</option>
                      {userOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      placeholder="Nombre *"
                      value={row.person_name}
                      onChange={(e) => updateAssignmentRow(idx, { person_name: e.target.value })}
                      className="sm:col-span-3 rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
                    />

                    <input
                      type="text"
                      placeholder="Rol"
                      value={row.role_title}
                      onChange={(e) => updateAssignmentRow(idx, { role_title: e.target.value })}
                      className="sm:col-span-2 rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
                    />

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeAssignmentRow(idx)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                        title="Quitar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
              disabled={submitting}
              className="rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
            >
              {submitting ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear Actividad'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
