import React, { useState } from 'react';
import { Download, FileSpreadsheet, History, Lock, X } from 'lucide-react';
import { sigedApi } from '../../api/client';
import type { DashboardFilters, ExportHistoryEntry } from '../../types/siged';

interface ExportCenterModalProps {
  open: boolean;
  filters: DashboardFilters;
  filteredCount: number;
  history: ExportHistoryEntry[];
  onClose: () => void;
  onExported: () => Promise<void>;
}

export const ExportCenterModal: React.FC<ExportCenterModalProps> = ({
  open,
  filters,
  filteredCount,
  history,
  onClose,
  onExported,
}) => {
  const [tab, setTab] = useState<'generate' | 'history'>('generate');
  const [cutoffNote, setCutoffNote] = useState('');
  const [includeEvalSheet, setIncludeEvalSheet] = useState(true);
  const [includeRankSheet, setIncludeRankSheet] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDownloading(true);
    try {
      const { blob, filename } = await sigedApi.exportExcel({
        cutoff_note: cutoffNote.trim(),
        include_evaluations_sheet: includeEvalSheet,
        include_ranking_sheet: includeRankSheet,
        filters,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setCutoffNote('');
      await onExported();
      setTab('history');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el archivo Excel.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-xl border-b border-[#E2E8F0] bg-[#002060] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-blue-200" />
            <div>
              <h2 className="text-sm font-bold">Centro de Exportación Excel (.xlsx)</h2>
              <p className="text-[11px] text-blue-200">
                Generación en memoria (sin binarios en BD) y registro auditable de cortes.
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

        {/* Pestañas */}
        <div className="flex border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 pt-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('generate')}
            className={`mr-2 inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 transition ${
              tab === 'generate'
                ? 'border-[#002060] bg-white text-[#002060]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Generar Reporte</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 transition ${
              tab === 'history'
                ? 'border-[#002060] bg-white text-[#002060]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Histórico de Exportaciones ({history.length})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {tab === 'generate' ? (
            <form onSubmit={handleGenerate} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
                  {error}
                </div>
              )}

              <div className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2.5 text-slate-700">
                Se exportarán{' '}
                <strong className="font-num text-[#002060]">{filteredCount} registros</strong>{' '}
                correspondientes a los filtros activos actuales.
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nota de Corte / Observación Institucional
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={cutoffNote}
                  onChange={(e) => setCutoffNote(e.target.value)}
                  placeholder="Ej. Corte ejecutivo comité directivo Q4 2026..."
                  className="w-full rounded-lg border border-[#E2E8F0] p-2.5 focus:border-[#002060] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="font-bold uppercase tracking-wide text-[#002060]">
                  Hojas del Libro Excel (.xlsx)
                </div>

                {/* Hoja 1 obligatoria */}
                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F1F5F9] p-3">
                  <input type="checkbox" checked readOnly className="mt-0.5 accent-[#002060]" />
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5 font-bold text-[#0A2540]">
                      <span>Hoja 1: Bitácora de Actividades</span>
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#002060] px-1.5 py-0.5 text-[9px] text-white">
                        <Lock className="h-2.5 w-2.5" /> Obligatoria
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Todas las filas ordenadas por prioridad y fecha, con columnas calculadas sombreadas en gris institucional (#F1F5F9).
                    </p>
                  </div>
                </label>

                {/* Hoja 2 opcional */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E2E8F0] p-3 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={includeEvalSheet}
                    onChange={(e) => setIncludeEvalSheet(e.target.checked)}
                    className="mt-0.5 accent-[#002060]"
                  />
                  <div>
                    <div className="font-bold text-[#0A2540]">
                      Hoja 2: Notas y Retroalimentación
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Historial completo de evaluaciones, puntajes snapshot y justificaciones registradas.
                    </p>
                  </div>
                </label>

                {/* Hoja 3 opcional */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E2E8F0] p-3 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={includeRankSheet}
                    onChange={(e) => setIncludeRankSheet(e.target.checked)}
                    className="mt-0.5 accent-[#002060]"
                  />
                  <div>
                    <div className="font-bold text-[#0A2540]">Hoja 3: Mejores Gestores</div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Ranking consolidado por gestor con horas, promedios, bonificaciones, penalizaciones y nivel de desempeño.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={downloading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white transition hover:bg-[#0A2540] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{downloading ? 'Generando .xlsx...' : 'Descargar Reporte Excel'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-2.5">
              {history.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] py-8 text-center text-slate-400">
                  Aún no hay exportaciones registradas en el histórico.
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-num font-bold text-[#002060]">{item.filename}</span>
                      <span className="font-num text-[10px] text-slate-500">
                        {new Date(item.created_at).toLocaleString('es-CO')}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span>
                        Generado por: <strong>{item.exported_by_name}</strong>
                      </span>
                      <span>•</span>
                      <span className="font-num font-semibold text-[#002060]">
                        {item.record_count} registros
                      </span>
                    </div>
                    {item.cutoff_note && (
                      <p className="mt-1 text-[11px] italic text-slate-600">
                        Nota: “{item.cutoff_note}”
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.sheets_included.map((sh) => (
                        <span
                          key={sh}
                          className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#002060] ring-1 ring-[#E2E8F0]"
                        >
                          {sh}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
