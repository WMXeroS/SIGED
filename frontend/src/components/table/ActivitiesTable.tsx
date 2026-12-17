import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Eye,
  Lock,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Activity } from '../../types/siged';
import { getScoreColor } from '../../utils/analytics';

interface ActivitiesTableProps {
  activities: Activity[];
  onEdit: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  onOpenEvaluation: (activity: Activity) => void;
}

const colHelper = createColumnHelper<Activity>();

const CalcHeader: React.FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap">
    <Lock className="h-3 w-3 text-blue-200" />
    <span>{label}</span>
  </span>
);

const ActivitiesTableInner: React.FC<ActivitiesTableProps> = ({
  activities,
  onEdit,
  onDelete,
  onOpenEvaluation,
}) => {
  const { user, hasPermission, isGlobalView } = useAuth();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 50 });

  const canGrade = hasPermission('gradeActivities');
  const canEditOwn = hasPermission('editOwnActivities');
  const canEditDue = hasPermission('editDueDates');
  const canDelete = hasPermission('deleteActivities');

  const sortedData = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter(
      (a) =>
        a.description.toLowerCase().includes(q) ||
        a.user_full_name.toLowerCase().includes(q) ||
        a.macro_activity.toLowerCase().includes(q) ||
        a.origin.toLowerCase().includes(q) ||
        a.week_label.toLowerCase().includes(q),
    );
  }, [activities, deferredSearch]);

  // Reiniciar a la primera página cuando cambia el dataset filtrado o la búsqueda
  useEffect(() => {
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  }, [sortedData.length, deferredSearch]);

  const columns = useMemo(
    () => [
      colHelper.accessor('priority', {
        header: 'Prioridad',
        cell: (info) => {
          const val = info.getValue();
          const cls =
            val === 'Alta'
              ? 'bg-[#FEE2E2] text-[#DC2626] ring-1 ring-red-200'
              : val === 'Media'
                ? 'bg-[#FEF9C3] text-[#A16207] ring-1 ring-amber-200'
                : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';
          return (
            <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}>
              {val}
            </span>
          );
        },
      }),
      colHelper.accessor('record_date', {
        header: 'Registro',
        cell: (info) => (
          <span className="font-num whitespace-nowrap text-[11px] text-slate-700">
            {info.getValue()}
          </span>
        ),
      }),
      colHelper.accessor('week_label', {
        header: () => <CalcHeader label="Sem." />,
        meta: { calculated: true },
        cell: (info) => (
          <span className="font-num font-bold text-[#002060]">{info.getValue()}</span>
        ),
      }),
      colHelper.accessor('user_full_name', {
        header: 'Gestor',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-[125px] leading-tight">
              <div className="font-semibold text-[#0A2540]">{row.user_full_name}</div>
              <div className="text-[10px] text-slate-500">
                {row.role_name} • {row.team_name}
              </div>
            </div>
          );
        },
      }),
      colHelper.accessor('origin', {
        header: 'Origen',
        cell: (info) => (
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#002060]">
            {info.getValue()}
          </span>
        ),
      }),
      colHelper.accessor('macro_activity', {
        header: 'Macro-Actividad / Detalle',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="max-w-[260px] leading-snug">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#002060]">
                {row.macro_activity}
              </div>
              <div className="line-clamp-2 text-[11px] text-slate-700" title={row.description}>
                {row.description}
              </div>
            </div>
          );
        },
      }),
      colHelper.accessor('assigned_hours', {
        header: 'Hrs',
        cell: (info) => (
          <span className="font-num font-semibold text-slate-800">
            {info.getValue().toFixed(1)}
          </span>
        ),
      }),
      colHelper.accessor('weekly_total_hours', {
        header: () => <CalcHeader label="Hrs Sem." />,
        meta: { calculated: true },
        cell: (info) => (
          <span className="font-num text-[11px] font-semibold text-slate-700">
            {info.getValue().toFixed(1)}
          </span>
        ),
      }),
      colHelper.accessor('factor_p', {
        header: () => <CalcHeader label="Factor P" />,
        meta: { calculated: true },
        cell: (info) => (
          <span className="font-num text-[11px] text-slate-700">
            {info.getValue().toFixed(2)}
          </span>
        ),
      }),
      colHelper.accessor('due_date', {
        header: 'Límite / Entrega',
        cell: (info) => {
          const row = info.row.original;
          if (!row.due_date && !row.actual_delivery) {
            return <span className="font-num text-[11px] text-slate-400">—</span>;
          }
          return (
            <div className="font-num whitespace-nowrap text-[10px] leading-tight">
              <div className="text-slate-700">Lím: {row.due_date || '—'}</div>
              <div className={row.actual_delivery ? 'text-[#4D8B1F]' : 'text-slate-400'}>
                Ent: {row.actual_delivery || '—'}
              </div>
            </div>
          );
        },
      }),
      colHelper.accessor('status', {
        header: () => <CalcHeader label="Estado" />,
        meta: { calculated: true },
        cell: (info) => {
          const row = info.row.original;
          const val = info.getValue();
          const cls =
            val === 'Terminado'
              ? 'bg-[#EAF7DC] text-[#4D8B1F]'
              : val === 'En Proceso'
                ? 'bg-[#FEF9C3] text-[#A16207]'
                : 'bg-[#FEE2E2] text-[#DC2626]';
          return (
            <div className="flex flex-col items-start gap-0.5">
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}>
                {val}
              </span>
              {row.delay_days > 0 && (
                <span className="font-num text-[9px] font-bold text-[#DC2626]">
                  +{row.delay_days}d atraso
                </span>
              )}
              {row.early_days > 0 && (
                <span className="font-num text-[9px] font-bold text-[#4D8B1F]">
                  −{row.early_days}d anticip.
                </span>
              )}
            </div>
          );
        },
      }),
      colHelper.accessor('net_points', {
        header: () => <CalcHeader label="Puntos" />,
        meta: { calculated: true },
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="font-num whitespace-nowrap text-[11px] leading-tight">
              {row.bonus_points > 0 && (
                <div className="font-bold text-[#4D8B1F]">+{row.bonus_points.toFixed(0)}</div>
              )}
              {row.penalty_points > 0 && (
                <div className="font-bold text-[#DC2626]">−{row.penalty_points.toFixed(0)}</div>
              )}
              {row.bonus_points === 0 && row.penalty_points === 0 && (
                <span className="text-slate-400">0</span>
              )}
            </div>
          );
        },
      }),
      colHelper.accessor('productivity_score', {
        header: () => <CalcHeader label="Prod." />,
        meta: { calculated: true },
        cell: (info) => (
          <span className="font-num font-bold text-[#002060]">
            {info.getValue().toFixed(1)}
          </span>
        ),
      }),
      colHelper.accessor('quality_score', {
        header: 'Cal. / Opo.',
        cell: (info) => {
          const row = info.row.original;
          if (row.quality_score === null || row.timeliness_score === null) {
            return (
              <span className="rounded bg-[#FEF9C3] px-1.5 py-0.5 text-[10px] font-semibold text-[#A16207]">
                Pendiente
              </span>
            );
          }
          return (
            <div className="font-num whitespace-nowrap text-[11px]">
              <span className="font-semibold text-slate-800">{row.quality_score.toFixed(0)}</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className="font-semibold text-slate-800">{row.timeliness_score.toFixed(0)}</span>
            </div>
          );
        },
      }),
      colHelper.accessor('id_base', {
        header: () => <CalcHeader label="ID Base" />,
        meta: { calculated: true },
        cell: (info) => {
          const val = info.getValue();
          return (
            <span className="font-num text-[11px] font-semibold text-slate-700">
              {val !== null ? val.toFixed(1) : '—'}
            </span>
          );
        },
      }),
      colHelper.accessor('id_final', {
        header: () => <CalcHeader label="ID Final" />,
        meta: { calculated: true },
        cell: (info) => {
          const val = info.getValue();
          const st = getScoreColor(val);
          return (
            <span className={`font-num inline-block rounded px-1.5 py-0.5 text-[11px] font-extrabold ${st.bg} ${st.text}`}>
              {val !== null ? val.toFixed(1) : 'Pend.'}
            </span>
          );
        },
      }),
      colHelper.display({
        id: 'nota',
        header: 'Nota',
        cell: ({ row }) => {
          const act = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenEvaluation(act)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  canGrade
                    ? 'bg-[#002060] text-white hover:bg-[#0A2540]'
                    : 'border border-[#E2E8F0] bg-white text-[#002060] hover:bg-slate-50'
                }`}
              >
                {canGrade ? (
                  <>
                    <ClipboardCheck className="h-3 w-3" />
                    <span>Evaluar</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    <span>Ver</span>
                  </>
                )}
                <span
                  className={`font-num rounded-full px-1 text-[9px] font-bold ${
                    canGrade ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {act.evaluation_count}
                </span>
              </button>
            </div>
          );
        },
      }),
      colHelper.display({
        id: 'acciones',
        header: 'Acciones',
        cell: ({ row }) => {
          const act = row.original;
          const isOwner = user?.id === act.user_id;
          const allowEdit = (canEditOwn || canEditDue) && (isGlobalView || isOwner);
          const allowDelete = canDelete && (isGlobalView || isOwner);

          if (!allowEdit && !allowDelete) {
            return <span className="text-[10px] text-slate-400">Lectura</span>;
          }
          return (
            <div className="flex items-center gap-1">
              {allowEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(act)}
                  className="rounded p-1 text-slate-600 transition hover:bg-blue-50 hover:text-[#002060]"
                  title="Editar actividad"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {allowDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(act)}
                  className="rounded p-1 text-slate-500 transition hover:bg-red-50 hover:text-[#DC2626]"
                  title="Eliminar actividad"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        },
      }),
    ],
    [canGrade, canEditOwn, canEditDue, canDelete, isGlobalView, user?.id, onEdit, onDelete, onOpenEvaluation],
  );

  const table = useReactTable({
    data: sortedData,
    columns,
    state: { pagination },
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const pageCount = Math.max(1, table.getPageCount());
  const currentPage = pagination.pageIndex + 1;
  const totalRows = sortedData.length;
  const startRow = totalRows === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const endRow = Math.min(totalRows, (pagination.pageIndex + 1) * pagination.pageSize);

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-3.5 py-2.5">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
            Bitácora de Actividades ({totalRows.toLocaleString('es-CO')})
          </h3>
          <p className="text-[11px] text-slate-500">
            Orden obligatorio: Prioridad (Alta → Media → Normal) y fecha descendente. Columnas con candado se calculan automáticamente.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar actividad, gestor o macro..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs focus:border-[#002060] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="max-h-[540px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-[#002060] text-white">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    className="whitespace-nowrap border-b border-[#0A2540] px-2.5 py-2.5 text-[11px] font-semibold"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-xs text-slate-400">
                  No se encontraron actividades con los criterios actuales.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-blue-50/35">
                  {row.getVisibleCells().map((cell) => {
                    const isCalc = Boolean(
                      (cell.column.columnDef.meta as { calculated?: boolean } | undefined)
                        ?.calculated,
                    );
                    return (
                      <td
                        key={cell.id}
                        className={`px-2.5 py-2 align-middle ${
                          isCalc ? 'bg-[#F1F5F9]/90 border-x border-slate-200/60' : ''
                        }`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Barra de paginación */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs">
        <div className="flex items-center gap-3 text-slate-600">
          <span className="font-num text-[11px]">
            Mostrando <strong className="text-[#002060]">{startRow}–{endRow}</strong> de{' '}
            <strong className="text-[#002060]">{totalRows.toLocaleString('es-CO')}</strong>
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px]">
            <span>Filas:</span>
            <select
              value={pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="font-num rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#002060] focus:border-[#002060] focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-num mr-1 text-[11px] font-semibold text-slate-600">
            Página <strong className="text-[#002060]">{currentPage}</strong> de{' '}
            <strong className="text-[#002060]">{pageCount}</strong>
          </span>
          <button
            type="button"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            className="rounded-md border border-[#E2E8F0] bg-white p-1.5 text-[#002060] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Primera página"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#002060] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Anterior</span>
          </button>
          <button
            type="button"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#002060] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Siguiente</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!table.getCanNextPage()}
            className="rounded-md border border-[#E2E8F0] bg-white p-1.5 text-[#002060] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Última página"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};

export const ActivitiesTable = React.memo(ActivitiesTableInner);
