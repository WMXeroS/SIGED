import React from 'react';
import {
  Download,
  Eye,
  EyeOff,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { PointRule } from '../../types/siged';

interface ActionBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenNewActivity: () => void;
  onOpenPointRules: () => void;
  onOpenExportModal: () => void;
  showInlineData: boolean;
  onToggleInlineData: () => void;
  pointRules: PointRule | null;
  exportHistoryCount: number;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  sidebarOpen,
  onToggleSidebar,
  onOpenNewActivity,
  onOpenPointRules,
  onOpenExportModal,
  showInlineData,
  onToggleInlineData,
  pointRules,
  exportHistoryCount,
}) => {
  const { hasPermission, isGlobalView, user } = useAuth();
  const canCreate = hasPermission('createActivities');
  const canConfigRules = hasPermission('configurePenalties');
  const canExport = hasPermission('exportExcel');

  const penDay = pointRules ? pointRules.penalizacion_dia_puntos : 3;
  const bonDay = pointRules ? pointRules.bonificacion_dia_puntos : 2;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0A2540] transition hover:bg-slate-100"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="h-3.5 w-3.5 text-[#002060]" />
          ) : (
            <PanelLeftOpen className="h-3.5 w-3.5 text-[#002060]" />
          )}
          <span>{sidebarOpen ? 'Ocultar Filtros' : 'Mostrar Filtros'}</span>
        </button>

        {!isGlobalView && user && (
          <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#002060]">
            Vista Personal Aislada — Meta {user.weekly_goal_hours}h/sem
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canCreate && (
          <button
            type="button"
            onClick={onOpenNewActivity}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0A2540]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva Actividad</span>
          </button>
        )}

        {canConfigRules ? (
          <button
            type="button"
            onClick={onOpenPointRules}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A2540] transition hover:border-[#002060] hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#002060]" />
            <span>Puntos</span>
            <span className="font-num rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-bold">
              <span className="text-[#DC2626]">−{penDay}</span>
              <span className="text-slate-400">/</span>
              <span className="text-[#4D8B1F]">+{bonDay}</span>
            </span>
          </button>
        ) : (
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-600"
            title="Reglas institucionales de penalización/bonificación por día"
          >
            <span>Reglas:</span>
            <span className="font-num font-bold">
              <span className="text-[#DC2626]">−{penDay}</span>
              <span className="text-slate-400">/</span>
              <span className="text-[#4D8B1F]">+{bonDay}</span>
            </span>
          </div>
        )}

        {canExport && (
          <button
            type="button"
            onClick={onOpenExportModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#002060] transition hover:border-[#002060] hover:bg-blue-50/40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar / Histórico</span>
            <span className="font-num rounded-full bg-[#002060] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {exportHistoryCount}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleInlineData}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            showInlineData
              ? 'border-[#002060] bg-[#002060] text-white'
              : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {showInlineData ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              <span>Ocultar Data</span>
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              <span>Mostrar Data</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
