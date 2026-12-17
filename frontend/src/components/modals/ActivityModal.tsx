import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type {
  Activity,
  ActivityCreatePayload,
  ActivityUpdatePayload,
  CatalogsMap,
  PriorityType,
  UserOption,
} from '../../types/siged';

interface ActivityModalProps {
  open: boolean;
  activity: Activity | null;
  userOptions: UserOption[];
  catalogs: CatalogsMap | null;
  onClose: () => void;
  onSaveCreate: (payload: ActivityCreatePayload) => Promise<void>;
  onSaveUpdate: (id: number, payload: ActivityUpdatePayload) => Promise<void>;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const ActivityModal: React.FC<ActivityModalProps> = ({
  open,
  activity,
  userOptions,
  catalogs,
  onClose,
  onSaveCreate,
  onSaveUpdate,
}) => {
  const { user, isGlobalView, hasPermission } = useAuth();
  const isEditing = Boolean(activity);
  const canEditDue = hasPermission('editDueDates');

  const origins = catalogs?.ORIGINS?.filter((c) => c.active).map((c) => c.name) || ['POA', 'PAA', 'Eventual'];
  const macros = catalogs?.MACRO_ACTIVITIES?.filter((c) => c.active).map((c) => c.name) || [
    'Esquema de AIR',
    'Matriz Raci',
  ];

  const [userId, setUserId] = useState<number>(user?.id || 0);
  const [recordDate, setRecordDate] = useState(todayIso());
  const [origin, setOrigin] = useState(origins[0] || 'POA');
  const [macroActivity, setMacroActivity] = useState(macros[0] || 'Esquema de AIR');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<PriorityType>('Normal');
  const [assignedHours, setAssignedHours] = useState('8');
  const [dueDate, setDueDate] = useState(todayIso());
  const [actualDelivery, setActualDelivery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (activity) {
      setUserId(activity.user_id);
      setRecordDate(activity.record_date);
      setOrigin(activity.origin);
      setMacroActivity(activity.macro_activity);
      setDescription(activity.description);
      setPriority(activity.priority);
      setAssignedHours(String(activity.assigned_hours));
      setDueDate(activity.due_date || '');
      setActualDelivery(activity.actual_delivery || '');
    } else {
      setUserId(user?.id || userOptions[0]?.id || 0);
      setRecordDate(todayIso());
      setOrigin(origins[0] || 'POA');
      setMacroActivity(macros[0] || 'Esquema de AIR');
      setDescription('');
      setPriority('Normal');
      setAssignedHours('8');
      setDueDate(todayIso());
      setActualDelivery('');
    }
  }, [open, activity, user]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const hrs = Number(assignedHours);
    if (!Number.isFinite(hrs) || hrs <= 0) {
      setError('Ingrese un número válido de horas asignadas mayor a 0.');
      return;
    }
    setSubmitting(true);
    try {
      if (isEditing && activity) {
        const payload: ActivityUpdatePayload = {
          record_date: recordDate,
          origin,
          macro_activity: macroActivity,
          description: description.trim(),
          priority,
          assigned_hours: hrs,
        };
        if (isGlobalView) payload.user_id = userId;
        if (canEditDue && dueDate) payload.due_date = dueDate;
        if (actualDelivery) {
          payload.actual_delivery = actualDelivery;
        } else {
          payload.clear_actual_delivery = true;
        }
        await onSaveUpdate(activity.id, payload);
      } else {
        const payload: ActivityCreatePayload = {
          user_id: isGlobalView ? userId : undefined,
          record_date: recordDate,
          origin,
          macro_activity: macroActivity,
          description: description.trim(),
          priority,
          assigned_hours: hrs,
          due_date: dueDate,
          actual_delivery: actualDelivery || null,
        };
        await onSaveCreate(payload);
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
      <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white rounded-t-xl">
          <div>
            <h2 className="text-sm font-bold">
              {isEditing ? `Editar Actividad #${activity?.id}` : 'Registrar Nueva Actividad'}
            </h2>
            <p className="text-[11px] text-blue-200">
              Las métricas de semana ISO, Factor P, estado y productividad se recalculan en el servidor.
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

        <form onSubmit={handleSubmit} className="space-y-3 p-4 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Responsable</label>
              {isGlobalView ? (
                <select
                  value={userId}
                  onChange={(e) => setUserId(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
                >
                  {userOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.role_name})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-[#F1F5F9] px-2.5 py-2 font-semibold text-slate-700">
                  <span>{user?.full_name}</span>
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Fecha de Registro</label>
              <input
                type="date"
                required
                value={recordDate}
                onChange={(e) => setRecordDate(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Origen</label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              >
                {origins.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Macro-Actividad</label>
              <select
                value={macroActivity}
                onChange={(e) => setMacroActivity(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              >
                {macros.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Prioridad</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              >
                <option value="Alta">Alta</option>
                <option value="Media">Media</option>
                <option value="Normal">Normal</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Horas Asignadas</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="168"
                required
                value={assignedHours}
                onChange={(e) => setAssignedHours(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <span>Fecha Compromiso (Límite)</span>
                {isEditing && !canEditDue && <Lock className="h-3 w-3 text-slate-400" />}
              </label>
              <input
                type="date"
                required
                disabled={isEditing && !canEditDue}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 disabled:bg-[#F1F5F9] disabled:text-slate-500 focus:border-[#002060] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Fecha Entrega Real (Opcional)
              </label>
              <input
                type="date"
                value={actualDelivery}
                onChange={(e) => setActualDelivery(e.target.value)}
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Descripción de la Actividad
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describa el entregable o gestión técnica..."
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 focus:border-[#002060] focus:outline-none"
            />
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
              {submitting ? 'Guardando...' : isEditing ? 'Actualizar Actividad' : 'Crear Actividad'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
