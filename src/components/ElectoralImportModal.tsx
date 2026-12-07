/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  X,
  Upload,
  Check,
  FileSpreadsheet,
  AlertCircle,
  Trash2,
  BarChart3,
  Map as MapIcon,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  ElectionYear,
  ElectoralStore,
  ElectoralYearDataset,
} from '../types';
import {
  ELECTION_YEARS,
  ExcelColumnMapping,
  InspectedExcelWorkbook,
  buildElectoralDatasetFromRows,
  getDatasetTotalCasillas,
  getPartyMetadata,
  inspectExcelBuffer,
  stripPartyOrCoalitionPrefix,
} from '../utils/electoralParser';

interface ElectoralImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  electoralStore: ElectoralStore;
  hasDistrito17Kml: boolean;
  distrito17SectionsCount: number;
  onSaveYearDataset: (year: ElectionYear, dataset: ElectoralYearDataset) => Promise<void> | void;
  onDeleteYearDataset: (year: ElectionYear) => Promise<void> | void;
  onTriggerKmlD17Upload: () => void;
}

export const ElectoralImportModal: React.FC<ElectoralImportModalProps> = ({
  isOpen,
  onClose,
  electoralStore,
  hasDistrito17Kml,
  distrito17SectionsCount,
  onSaveYearDataset,
  onDeleteYearDataset,
  onTriggerKmlD17Upload,
}) => {
  const [activeYear, setActiveYear] = useState<ElectionYear>('2024');
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [inspected, setInspected] = useState<InspectedExcelWorkbook | null>(null);
  const [mapping, setMapping] = useState<ExcelColumnMapping | null>(null);
  const [electionType, setElectionType] = useState<string>('Diputaciones Locales');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const previewDataset = useMemo(() => {
    if (!inspected || !mapping || !mapping.sectionCol || mapping.partyCols.length === 0) {
      return null;
    }
    try {
      return buildElectoralDatasetFromRows(activeYear, inspected.rawRows, mapping, {
        fileName: inspected.fileName,
        districtLabel: 'Distrito 17 Local - Morelia',
        electionType,
      });
    } catch {
      return null;
    }
  }, [inspected, mapping, activeYear, electionType]);

  if (!isOpen) return null;

  const handleFileChange = async (year: ElectionYear, file: File) => {
    setParseError(null);
    setActiveYear(year);
    try {
      const buffer = await file.arrayBuffer();
      const result = inspectExcelBuffer(buffer, file.name);
      setRawBuffer(buffer);
      setInspected(result);
      setMapping(result.suggestedMapping);
    } catch (err: any) {
      setParseError(err?.message || 'No se pudo leer el archivo Excel.');
      setInspected(null);
      setMapping(null);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!rawBuffer || !inspected) return;
    try {
      const result = inspectExcelBuffer(rawBuffer, inspected.fileName, sheetName);
      setInspected(result);
      setMapping(result.suggestedMapping);
      setParseError(null);
    } catch (err: any) {
      setParseError(err?.message || 'Error al cambiar de hoja.');
    }
  };

  const togglePartyColumn = (col: string) => {
    if (!mapping) return;
    const exists = mapping.partyCols.includes(col);
    setMapping({
      ...mapping,
      partyCols: exists
        ? mapping.partyCols.filter((c) => c !== col)
        : [...mapping.partyCols, col],
    });
  };

  const handleConfirmImport = async () => {
    if (!inspected || !mapping) return;
    setParseError(null);
    setIsImporting(true);
    try {
      const dataset = buildElectoralDatasetFromRows(activeYear, inspected.rawRows, mapping, {
        fileName: inspected.fileName,
        districtLabel: 'Distrito 17 Local - Morelia',
        electionType,
      });
      if (dataset.totals.sectionsCount === 0) {
        throw new Error('No se encontraron secciones válidas con la columna seleccionada.');
      }
      await onSaveYearDataset(activeYear, dataset);
      setInspected(null);
      setMapping(null);
      setRawBuffer(null);
    } catch (err: any) {
      setParseError(err?.message || 'Error al procesar los resultados electorales.');
    } finally {
      setIsImporting(false);
    }
  };

  const previewSections = previewDataset
    ? (Object.values(previewDataset.sections) as import('../types').SectionElectionResult[])
        .sort((a, b) => (parseInt(a.section, 10) || 0) - (parseInt(b.section, 10) || 0))
        .slice(0, 5)
    : [];

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5">
      <div
        className="bg-[#0f172a] border border-[#1e293b] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2.5 bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 rounded-xl flex-shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold text-sm sm:text-base text-white truncate">
                Gestor de Datos Electorales · Distrito 17 Local Morelia
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Importa los archivos de Excel de Diputaciones (2018, 2021, 2024) y el KML del Distrito 17
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
          {/* KML D17 Status Banner */}
          <div
            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              hasDistrito17Kml
                ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-200'
                : 'bg-amber-950/30 border-amber-800/50 text-amber-200'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              <MapIcon className="w-4 h-4 flex-shrink-0" />
              <div className="text-xs">
                <p className="font-bold">
                  {hasDistrito17Kml
                    ? `Mapa KML del Distrito 17 cargado (${distrito17SectionsCount} secciones geométricas)`
                    : 'Falta cargar el archivo KML completo del Distrito 17 Local de Morelia'}
                </p>
                <p className="text-[11px] opacity-80">
                  {hasDistrito17Kml
                    ? 'Las secciones del KML se vincularán automáticamente por número de sección con tus Excel.'
                    : 'Sube el KML del Distrito 17 para dibujar sus polígonos y colorearlos por partido ganador.'}
                </p>
              </div>
            </div>
            <button
              onClick={onTriggerKmlD17Upload}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer flex-shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{hasDistrito17Kml ? 'Actualizar KML D17' : 'Subir KML Distrito 17'}</span>
            </button>
          </div>

          {/* 3 Election Years Status Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ELECTION_YEARS.map((year) => {
              const ds = electoralStore[year];
              const isSelected = activeYear === year;
              const winnerMeta = ds?.totals.winnerParty ? getPartyMetadata(ds.totals.winnerParty) : null;

              return (
                <div
                  key={year}
                  onClick={() => setActiveYear(year)}
                  className={`p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between space-y-3 ${
                    isSelected
                      ? 'bg-slate-900 border-blue-500/70 shadow-lg'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        Proceso Electoral
                      </span>
                      <h3 className="text-lg font-black text-white leading-tight">{year}</h3>
                      <p className="text-[11px] text-slate-400">
                        {ds?.electionType || 'Diputaciones Locales'}
                      </p>
                    </div>
                    {ds ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                        <Check className="w-3 h-3" />
                        <span>Cargado</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                        Pendiente
                      </span>
                    )}
                  </div>

                  {ds ? (
                    <div className="space-y-1.5 text-[11px] bg-slate-950/70 rounded-lg p-2.5 border border-slate-800/80">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Casillas:</span>
                        <span className="font-mono font-bold text-slate-200">
                          {getDatasetTotalCasillas(ds).toLocaleString('es-MX')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Total Votos:</span>
                        <span className="font-mono font-bold text-slate-200">
                          {ds.totals.totalVotes.toLocaleString('es-MX')}
                        </span>
                      </div>
                      {winnerMeta && (
                        <div className="flex justify-between items-center pt-1 border-t border-slate-800/60">
                          <span className="text-slate-400">1er Lugar:</span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-extrabold text-white"
                            style={{ backgroundColor: winnerMeta.color }}
                          >
                            {winnerMeta.shortName}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 bg-slate-950/40 rounded-lg p-2.5 border border-dashed border-slate-800 text-center">
                      Sube el Excel de {year} (.xlsx, .xls, .csv)
                    </div>
                  )}

                  <div className="flex items-center space-x-2">
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 py-1.5 px-2.5 bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{ds ? `Reemplazar ${year}` : `Subir Excel ${year}`}</span>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileChange(year, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {ds && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteYearDataset(year);
                        }}
                        className="p-1.5 bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-700/50 rounded-lg transition cursor-pointer"
                        title={`Eliminar datos de ${year}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {parseError && (
            <div className="p-3 bg-rose-950/70 border border-rose-700/60 rounded-xl text-xs text-rose-200 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Column Mapping & Preview Panel when an Excel file is inspected */}
          {inspected && mapping && (
            <div className="p-4 bg-slate-950 border border-blue-800/50 rounded-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center space-x-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <div>
                    <h4 className="text-xs font-extrabold text-white">
                      Mapeo de Columnas · Proceso {activeYear} ({inspected.fileName})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {inspected.rawRows.length} filas detectadas · Se agrupa por sección y cualquier celda vacía se toma como 0.
                    </p>
                  </div>
                </div>

                {inspected.sheetNames.length > 1 && (
                  <div className="flex items-center space-x-2">
                    <span className="text-[11px] text-slate-400">Hoja:</span>
                    <select
                      value={inspected.selectedSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 outline-none"
                    >
                      {inspected.sheetNames.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Core Field Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Columna de Sección *
                  </label>
                  <select
                    value={mapping.sectionCol}
                    onChange={(e) => setMapping({ ...mapping, sectionCol: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="">-- Seleccionar --</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Lista Nominal (opcional)
                  </label>
                  <select
                    value={mapping.nominalListCol}
                    onChange={(e) => setMapping({ ...mapping, nominalListCol: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="">-- No incluir --</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Votos Nulos (opcional)
                  </label>
                  <select
                    value={mapping.nullVotesCol}
                    onChange={(e) => setMapping({ ...mapping, nullVotesCol: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="">-- No incluir --</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    No Registrados (opcional)
                  </label>
                  <select
                    value={mapping.nonRegisteredCol}
                    onChange={(e) => setMapping({ ...mapping, nonRegisteredCol: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="">-- No incluir --</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Total de Votos (opcional)
                  </label>
                  <select
                    value={mapping.totalVotesCol}
                    onChange={(e) => setMapping({ ...mapping, totalVotesCol: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="">-- Calcular automáticamente --</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Tipo de Elección
                  </label>
                  <input
                    type="text"
                    value={electionType}
                    onChange={(e) => setElectionType(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Party / Coalition Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      Columnas de Partidos / Coaliciones ({mapping.partyCols.length} seleccionadas):
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 bg-slate-900/70 rounded-xl border border-slate-800 custom-scrollbar">
                  {inspected.headers
                    .filter(
                      (h) =>
                        h !== mapping.sectionCol &&
                        h !== mapping.casillaCol &&
                        h !== mapping.nominalListCol &&
                        h !== mapping.nullVotesCol &&
                        h !== mapping.nonRegisteredCol &&
                        h !== mapping.totalVotesCol
                    )
                    .map((col) => {
                      const active = mapping.partyCols.includes(col);
                      const meta = getPartyMetadata(col);
                      const { kind } = stripPartyOrCoalitionPrefix(col);
                      const tag = kind === 'coalition' ? 'CO' : kind === 'party' ? 'PART' : null;
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => togglePartyColumn(col)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition flex items-center space-x-1.5 cursor-pointer ${
                            active
                              ? 'bg-slate-800 text-white border-blue-500/60'
                              : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: active ? meta.color : '#334155' }}
                          />
                          <span>{col}</span>
                          {tag && (
                            <span className="text-[9px] font-mono px-1 rounded bg-slate-900 text-slate-400">
                              {tag}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Live Aggregated Preview */}
              {previewDataset && previewSections.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-300">
                    Vista previa agrupada por Sección ({previewDataset.totals.sectionsCount} secciones ·{' '}
                    {previewDataset.totals.totalVotes.toLocaleString('es-MX')} votos totales):
                  </p>
                  <div className="overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-900 text-slate-400 uppercase font-mono text-[10px]">
                        <tr>
                          <th className="px-3 py-2">Sección</th>
                          <th className="px-3 py-2">Filas/Casillas</th>
                          <th className="px-3 py-2">Votos Válidos</th>
                          <th className="px-3 py-2">Total Votos</th>
                          <th className="px-3 py-2">Ganador</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {previewSections.map((sec) => {
                          const wMeta = sec.winnerParty ? getPartyMetadata(sec.winnerParty) : null;
                          return (
                            <tr key={sec.section} className="bg-slate-950/60">
                              <td className="px-3 py-1.5 font-mono font-bold text-white">
                                {sec.section}
                              </td>
                              <td className="px-3 py-1.5 text-slate-400">{sec.casillasCount}</td>
                              <td className="px-3 py-1.5 font-mono text-slate-200">
                                {sec.validVotes.toLocaleString('es-MX')}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-slate-200">
                                {sec.totalVotes.toLocaleString('es-MX')}
                              </td>
                              <td className="px-3 py-1.5">
                                {wMeta ? (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                                    style={{ backgroundColor: wMeta.color }}
                                  >
                                    {wMeta.shortName} ({sec.winnerVotes.toLocaleString('es-MX')})
                                  </span>
                                ) : (
                                  <span className="text-slate-500">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-800">
                <button
                  onClick={() => {
                    setInspected(null);
                    setMapping(null);
                    setRawBuffer(null);
                  }}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancelar archivo
                </button>
                <button
                  onClick={handleConfirmImport}
                  disabled={!previewDataset || previewDataset.totals.sectionsCount === 0 || isImporting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {isImporting ? 'Guardando...' : `Confirmar e Importar ${activeYear}`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between flex-shrink-0">
          <span className="text-[11px] text-slate-400">
            Los datos importados se guardan en Firestore y servidor automáticamente.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
