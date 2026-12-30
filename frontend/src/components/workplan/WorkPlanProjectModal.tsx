import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  PLAN_TYPE_TABS,
  type PlanType,
  type WorkPlanCategory,
  type WorkPlanProject,
  type WorkPlanProjectCreatePayload,
  type WorkPlanProjectUpdatePayload,
} from '../../types/workPlan';

interface WorkPlanProjectModalProps {
  open: boolean;
  project: WorkPlanProject | null;
  defaultPlanType: PlanType;
  planYear: number;
  categories: WorkPlanCategory[];
  onClose: () => void;
  onSaveCreate: (payload: WorkPlanProjectCreatePayload) => Promise<void>;
  onSaveUpdate: (id: number, payload: WorkPlanProjectUpdatePayload) => Promise<void>;
}

const optRatioToPctStr = (val: number | undefined | null): string => {
  if (val === undefined || val === null || Number.isNaN(val)) return '';
  return String(Number((val * 100).toFixed(4)));
};

const pctStrToOptRatio = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  return n / 100;
};

const strToOptFloat = (raw: string): number | null => {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export const WorkPlanProjectModal: React.FC<WorkPlanProjectModalProps> = ({
  open,
  project,
  defaultPlanType,
  planYear,
  categories,
  onClose,
  onSaveCreate,
  onSaveUpdate,
}) => {
  const isEditing = Boolean(project);

  const [planType, setPlanType] = useState<PlanType>(defaultPlanType);
  const [itemNumber, setItemNumber] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [weightTotal, setWeightTotal] = useState('');
  const [weight2025, setWeight2025] = useState('');
  const [weight2026, setWeight2026] = useState('');
  const [sheetFactor, setSheetFactor] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (project) {
      setPlanType(project.plan_type);
      setItemNumber(project.item_number !== null ? String(project.item_number) : '');
      setName(project.name);
      setCategoryId(project.category_id !== null ? String(project.category_id) : '');
      setWeightTotal(optRatioToPctStr(project.weight_total));
      setWeight2025(optRatioToPctStr(project.weight_2025));
      setWeight2026(optRatioToPctStr(project.weight_2026));
      setSheetFactor(project.sheet_factor !== null ? String(project.sheet_factor) : '');
    } else {
      setPlanType(defaultPlanType);
      setItemNumber('');
      setName('');
      setCategoryId('');
      setWeightTotal('');
      setWeight2025('');
      setWeight2026('');
      setSheetFactor('');
    }
  }, [open, project, defaultPlanType]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('El nombre del proyecto o iniciativa es obligatorio.');
      return;
    }

    const parsedItem = itemNumber.trim() === '' ? null : Math.round(Number(itemNumber));
    const parsedCat = categoryId ? Number(categoryId) : null;

    setSubmitting(true);
    try {
      if (isEditing && project) {
        const payload: WorkPlanProjectUpdatePayload = {
          plan_year: project.plan_year,
          plan_type: planType,
          item_number: Number.isFinite(parsedItem as number) ? parsedItem : null,
          name: name.trim(),
          weight_total: pctStrToOptRatio(weightTotal),
          weight_2025: pctStrToOptRatio(weight2025),
          weight_2026: pctStrToOptRatio(weight2026),
          sheet_factor: strToOptFloat(sheetFactor),
        };
        if (parsedCat !== null) {
          payload.category_id = parsedCat;
        } else {
          payload.clear_category = true;
        }
        await onSaveUpdate(project.id, payload);
      } else {
        await onSaveCreate({
          plan_year: planYear,
          plan_type: planType,
          item_number: Number.isFinite(parsedItem as number) ? parsedItem : null,
          category_id: parsedCat,
          name: name.trim(),
          weight_total: pctStrToOptRatio(weightTotal),
          weight_2025: pctStrToOptRatio(weight2025),
          weight_2026: pctStrToOptRatio(weight2026),
          sheet_factor: strToOptFloat(sheetFactor),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el proyecto.');
    } finally {
      setSubmitting(false);
    }
  };

  const parentCats = categories.filter((c) => c.parent_id === null);
  const childrenByParent = new Map<number, WorkPlanCategory[]>();
  for (const c of categories) {
    if (c.parent_id !== null) {
      const arr = childrenByParent.get(c.parent_id) || [];
      arr.push(c);
      childrenByParent.set(c.parent_id, arr);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div>
            <h2 className="text-sm font-bold">
              {isEditing ? `Editar Proyecto #${project?.item_number ?? project?.id}` : 'Nuevo Proyecto / Iniciativa'}
            </h2>
            <p className="text-[11px] text-blue-200">
              Plan de Trabajo {planYear} — Los campos vacíos se almacenan como NULL.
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
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Etapa del Plan</label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as PlanType)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              >
                {PLAN_TYPE_TABS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">No. (Ítem)</label>
              <input
                type="number"
                min="1"
                value={itemNumber}
                onChange={(e) => setItemNumber(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 focus:border-[#002060] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Categoría / Subcategoría</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 focus:border-[#002060] focus:outline-none"
            >
              <option value="">Sin categoría</option>
              {parentCats.map((cat) => (
                <React.Fragment key={cat.id}>
                  <option value={String(cat.id)}>{cat.name}</option>
                  {(childrenByParent.get(cat.id) || []).map((sub) => (
                    <option key={sub.id} value={String(sub.id)}>
                      &nbsp;&nbsp;↳ {sub.name}
                    </option>
                  ))}
                </React.Fragment>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Proyecto / Iniciativa *</label>
            <textarea
              required
              rows={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del proyecto o iniciativa..."
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 focus:border-[#002060] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Peso Total (%)</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={weightTotal}
                onChange={(e) => setWeightTotal(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Peso 2025 (%)</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={weight2025}
                onChange={(e) => setWeight2025(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#002060]">Peso 2026 (%)</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={weight2026}
                onChange={(e) => setWeight2026(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border-2 border-[#002060]/30 bg-white px-2 py-1.5 font-bold text-[#002060] focus:border-[#002060] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Factor Hoja</label>
              <input
                type="number"
                step="0.000001"
                value={sheetFactor}
                onChange={(e) => setSheetFactor(e.target.value)}
                placeholder="—"
                className="font-num w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 focus:border-[#002060] focus:outline-none"
              />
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
              disabled={submitting}
              className="rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
            >
              {submitting ? 'Guardando...' : isEditing ? 'Actualizar Proyecto' : 'Crear Proyecto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
