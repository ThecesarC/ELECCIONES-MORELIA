/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  ChevronDown,
  Search,
  Upload,
  X,
  TrendingUp,
  Trophy,
  Users,
  CheckCircle2,
  Filter,
  Layers,
  MapPin,
} from 'lucide-react';
import {
  ElectionYear,
  ElectoralStore,
  ElectoralViewTab,
  KmlFeature,
} from '../types';
import { ELECTION_YEARS, getDatasetTotalCasillas, getPartyMetadata } from '../utils/electoralParser';

interface ElectoralPanelProps {
  electoralStore: ElectoralStore;
  activeTab: ElectoralViewTab;
  onChangeTab: (tab: ElectoralViewTab) => void;
  selectedPartyFilter: string | null;
  onSelectPartyFilter: (party: string | null) => void;
  selectedFeature: KmlFeature | null;
  selectedSectionId: string | null;
  onCloseSelectedSection: () => void;
  onSearchSection: (sectionNumber: string) => void;
  allAvailableSections: { section: string; feature: KmlFeature }[];
  isAdmin: boolean;
  hasDistrito17Kml: boolean;
  onOpenImportModal: () => void;
  onTriggerKmlD17Upload: () => void;
}

export const ElectoralPanel: React.FC<ElectoralPanelProps> = ({
  electoralStore,
  activeTab,
  onChangeTab,
  selectedPartyFilter,
  onSelectPartyFilter,
  selectedFeature,
  selectedSectionId,
  onCloseSelectedSection,
  onSearchSection,
  allAvailableSections,
  isAdmin,
  hasDistrito17Kml,
  onOpenImportModal,
  onTriggerKmlD17Upload,
}) => {
  const [isSummaryCollapsed, setIsSummaryCollapsed] = useState(false);
  const [sectionSearch, setSectionSearch] = useState('');

  const loadedYearsCount = ELECTION_YEARS.filter((y) => Boolean(electoralStore[y])).length;
  const activeDataset = activeTab !== 'comparativa' ? electoralStore[activeTab] : undefined;

  // Ranked party totals for the active year
  const rankedGlobalParties = useMemo(() => {
    if (!activeDataset) return [];
    const totalValid = activeDataset.totals.validVotes || 1;

    return (Object.entries(activeDataset.totals.partyVotes) as [string, number][])
      .map(([party, votes]) => ({
        party,
        votes,
        pct: (votes / totalValid) * 100,
        meta: getPartyMetadata(party),
      }))
      .filter((item) => item.votes > 0)
      .sort((a, b) => b.votes - a.votes);
  }, [activeDataset]);

  // Comparative 2018-2021-2024 summary across all loaded years
  const comparativeSummary = useMemo(() => {
    return ELECTION_YEARS.map((y) => {
      const ds = electoralStore[y];
      if (!ds) return { year: y, dataset: null, top3: [] };
      const valid = ds.totals.validVotes || 1;
      const top3 = (Object.entries(ds.totals.partyVotes) as [string, number][])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([party, votes]) => ({
          party,
          votes,
          pct: (votes / valid) * 100,
          meta: getPartyMetadata(party),
        }));
      return { year: y, dataset: ds, top3 };
    });
  }, [electoralStore]);

  // Matching sections for quick jump search
  const filteredSearchSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return [];
    return allAvailableSections
      .filter((s) => s.section.toLowerCase().includes(q))
      .slice(0, 8);
  }, [sectionSearch, allAvailableSections]);

  // Selected section data across all 3 years
  const selectedSectionResults = useMemo(() => {
    if (!selectedSectionId) return null;
    return {
      '2018': electoralStore['2018']?.sections[selectedSectionId] || null,
      '2021': electoralStore['2021']?.sections[selectedSectionId] || null,
      '2024': electoralStore['2024']?.sections[selectedSectionId] || null,
    };
  }, [selectedSectionId, electoralStore]);

  const activeSectionDetail =
    selectedSectionResults && activeTab !== 'comparativa'
      ? selectedSectionResults[activeTab]
      : selectedSectionResults?.['2024'] ||
        selectedSectionResults?.['2021'] ||
        selectedSectionResults?.['2018'] ||
        null;

  const stopMapEvents = (e: React.MouseEvent | React.WheelEvent) => {
    e.stopPropagation();
  };

  return (
    <>
      {/* TOP-LEFT FLOATING DISTRICT 17 ELECTORAL CONTROLS & SUMMARY */}
      <div
        className="absolute top-4 left-4 z-[999] w-[calc(100vw-2rem)] max-w-[340px] sm:max-w-[370px] flex flex-col space-y-2 pointer-events-auto"
        onMouseDown={stopMapEvents}
        onDoubleClick={stopMapEvents}
        onWheel={stopMapEvents}
      >
        <div className="bg-[#0f172a]/95 border border-[#1e293b] rounded-2xl shadow-2xl backdrop-blur-md p-3 text-slate-100">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setIsSummaryCollapsed(!isSummaryCollapsed)}
              className="flex items-center space-x-2 text-left min-w-0 cursor-pointer select-none"
            >
              <div className="p-1.5 bg-indigo-500/15 border border-indigo-500/30 rounded-lg text-indigo-400 flex-shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                    Distrito 17 Local · Morelia
                  </h3>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      isSummaryCollapsed ? '' : 'rotate-180'
                    }`}
                  />
                </div>
                <p className="text-[10px] text-slate-400 truncate">
                  Diputaciones Locales · {loadedYearsCount}/3 procesos cargados
                </p>
              </div>
            </button>

            {isAdmin && (
              <button
                onClick={onOpenImportModal}
                className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[10px] font-bold flex items-center space-x-1 transition cursor-pointer flex-shrink-0 shadow"
                title="Cargar archivos Excel (2018, 2021, 2024) y KML del Distrito 17"
              >
                <Upload className="w-3 h-3" />
                <span>Cargar Datos</span>
              </button>
            )}
          </div>

          {/* Year Switcher Tabs */}
          <div className="grid grid-cols-4 gap-1 mt-2.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            {(['2018', '2021', '2024', 'comparativa'] as ElectoralViewTab[]).map((tab) => {
              const isSelected = activeTab === tab;
              const hasData = tab === 'comparativa' ? loadedYearsCount > 0 : Boolean(electoralStore[tab]);
              return (
                <button
                  key={tab}
                  onClick={() => {
                    onChangeTab(tab);
                    onSelectPartyFilter(null);
                  }}
                  className={`py-1.5 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold transition cursor-pointer flex items-center justify-center space-x-1 ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow'
                      : hasData
                      ? 'text-slate-300 hover:bg-slate-900'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <span>{tab === 'comparativa' ? '18-21-24' : tab}</span>
                  {tab !== 'comparativa' && hasData && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Collapsible Content */}
          {!isSummaryCollapsed && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 space-y-2.5 max-h-[60vh] overflow-y-auto custom-scrollbar pr-0.5">
              {/* Quick Section Jump Search */}
              {allAvailableSections.length > 0 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Buscar sección del Distrito 17..."
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-200 outline-none"
                  />
                  {sectionSearch && (
                    <button
                      onClick={() => setSectionSearch('')}
                      className="absolute right-2.5 top-1.5 text-slate-500 hover:text-slate-300 text-xs"
                    >
                      ✕
                    </button>
                  )}
                  {filteredSearchSections.length > 0 && (
                    <div className="mt-1 bg-slate-950 border border-slate-800 rounded-xl divide-y divide-slate-800/60 max-h-36 overflow-y-auto">
                      {filteredSearchSections.map((item) => {
                        const secRes =
                          activeTab !== 'comparativa'
                            ? electoralStore[activeTab]?.sections[item.section]
                            : electoralStore['2024']?.sections[item.section];
                        const wMeta = secRes?.winnerParty
                          ? getPartyMetadata(secRes.winnerParty)
                          : null;
                        return (
                          <button
                            key={item.section}
                            onClick={() => {
                              onSearchSection(item.section);
                              setSectionSearch('');
                            }}
                            className="w-full px-2.5 py-1.5 text-left hover:bg-slate-900 flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="font-mono font-bold text-slate-200 flex items-center space-x-1.5">
                              <MapPin className="w-3 h-3 text-blue-400" />
                              <span>Sección {item.section}</span>
                            </span>
                            {wMeta && (
                              <span
                                className="text-[9px] font-bold px-1.5 py-0.5 rounded text-white"
                                style={{ backgroundColor: wMeta.color }}
                              >
                                {wMeta.shortName}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Prompt if KML D17 or Excel files aren't loaded yet */}
              {(!hasDistrito17Kml || !activeDataset) && activeTab !== 'comparativa' && (
                <div className="p-3 bg-slate-950/80 border border-dashed border-slate-700 rounded-xl space-y-2 text-center">
                  <p className="text-xs font-bold text-slate-200">
                    {!hasDistrito17Kml && !activeDataset
                      ? 'Estructura lista para Distrito 17 (2018, 2021, 2024)'
                      : !hasDistrito17Kml
                      ? 'Falta el KML del Distrito 17'
                      : `Aún no hay resultados Excel para ${activeTab}`}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {isAdmin
                      ? 'Usa los botones para cargar el KML del Distrito 17 y los 3 archivos de Excel de Diputaciones.'
                      : 'Un administrador debe cargar el KML del Distrito 17 y los Excel electorales.'}
                  </p>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                      {!hasDistrito17Kml && (
                        <button
                          onClick={onTriggerKmlD17Upload}
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>Subir KML D17</span>
                        </button>
                      )}
                      {!activeDataset && (
                        <button
                          onClick={onOpenImportModal}
                          className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Importar Excel {activeTab}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Active Year Stats */}
              {activeTab !== 'comparativa' && activeDataset && (
                <div className="space-y-2.5">
                  {/* KPI Strip */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-2">
                      <span className="text-[9px] text-slate-400 uppercase block">Total Votos</span>
                      <span className="text-xs font-extrabold font-mono text-white">
                        {activeDataset.totals.totalVotes.toLocaleString('es-MX')}
                      </span>
                    </div>
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-2">
                      <span className="text-[9px] text-slate-400 uppercase block">Casillas</span>
                      <span className="text-xs font-extrabold font-mono text-white">
                        {getDatasetTotalCasillas(activeDataset).toLocaleString('es-MX')}
                      </span>
                    </div>
                    <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-2">
                      <span className="text-[9px] text-slate-400 uppercase block">Participación</span>
                      <span className="text-xs font-extrabold font-mono text-emerald-400">
                        {activeDataset.totals.nominalList > 0
                          ? `${((activeDataset.totals.totalVotes / activeDataset.totals.nominalList) * 100).toFixed(1)}%`
                          : 'N/D'}
                      </span>
                    </div>
                  </div>

                  {/* Party Filter Hint */}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
                      <Filter className="w-3 h-3" />
                      <span>Resultados por Partido (clic para filtrar)</span>
                    </span>
                    {selectedPartyFilter && (
                      <button
                        onClick={() => onSelectPartyFilter(null)}
                        className="text-[10px] font-bold text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Ver todos
                      </button>
                    )}
                  </div>

                  {/* Party Breakdown Bars */}
                  <div className="space-y-1.5">
                    {rankedGlobalParties.map((item) => {
                      const isFiltered = selectedPartyFilter === item.party;
                      return (
                        <button
                          key={item.party}
                          onClick={() =>
                            onSelectPartyFilter(isFiltered ? null : item.party)
                          }
                          className={`w-full p-2 rounded-xl border text-left transition cursor-pointer ${
                            isFiltered
                              ? 'bg-slate-800/90 border-blue-500 shadow'
                              : selectedPartyFilter
                              ? 'bg-slate-950/50 border-slate-800/60 opacity-55 hover:opacity-100'
                              : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <div className="flex items-center space-x-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.meta.color }}
                              />
                              <span className="font-bold text-slate-100 truncate">
                                {item.meta.shortName}
                              </span>
                            </div>
                            <div className="flex items-center space-x-2 flex-shrink-0 font-mono">
                              <span className="text-slate-300 font-semibold">
                                {item.votes.toLocaleString('es-MX')}
                              </span>
                              <span className="text-slate-400 text-[10px]">
                                {item.pct.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, item.pct)}%`,
                                backgroundColor: item.meta.color,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Comparative 2018-2021-2024 Summary */}
              {activeTab === 'comparativa' && (
                <div className="space-y-2">
                  <div className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-300">
                    <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Evolución Histórica Distrito 17 (2018 · 2021 · 2024)</span>
                  </div>

                  {comparativeSummary.map(({ year, dataset, top3 }) => (
                    <div
                      key={year}
                      className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white">Elección {year}</span>
                        {dataset ? (
                          <span className="text-[10px] font-mono text-slate-400">
                            {dataset.totals.totalVotes.toLocaleString('es-MX')} votos ·{' '}
                            {getDatasetTotalCasillas(dataset).toLocaleString('es-MX')} casillas
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">Sin datos</span>
                        )}
                      </div>

                      {top3.length > 0 && (
                        <div className="space-y-1">
                          {top3.map((t, idx) => (
                            <div
                              key={t.party}
                              className="flex items-center justify-between text-[10px]"
                            >
                              <div className="flex items-center space-x-1.5">
                                <span className="text-slate-500 font-mono">{idx + 1}.</span>
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: t.meta.color }}
                                />
                                <span className="font-bold text-slate-200">
                                  {t.meta.shortName}
                                </span>
                              </div>
                              <span className="font-mono text-slate-300">
                                {t.votes.toLocaleString('es-MX')} ({t.pct.toFixed(1)}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SECTION DETAIL DRAWER (Bottom-Right / Responsive) WHEN A SECTION IS SELECTED */}
      {selectedFeature && selectedSectionId && (
        <div
          className="fixed md:absolute bottom-3 left-3 right-3 md:left-auto md:right-4 md:bottom-4 z-[1000] md:w-[400px] bg-[#0f172a]/95 border border-[#1e293b] rounded-2xl shadow-2xl backdrop-blur-md text-slate-100 overflow-hidden pointer-events-auto animate-slideUp"
          onMouseDown={stopMapEvents}
          onDoubleClick={stopMapEvents}
          onWheel={stopMapEvents}
        >
          {/* Section Header */}
          <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 bg-blue-600/20 text-blue-300 border border-blue-500/30 rounded-lg text-xs font-mono font-extrabold">
                  Sección {selectedSectionId}
                </span>
                {activeSectionDetail && (
                  <span className="text-[10px] font-mono text-slate-400">
                    {activeSectionDetail.casillasCount}{' '}
                    {activeSectionDetail.casillasCount === 1 ? 'casilla' : 'casillas'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {selectedFeature.name && selectedFeature.name !== selectedSectionId
                  ? selectedFeature.name
                  : 'Distrito 17 Local · Morelia'}
              </p>
            </div>

            <button
              onClick={onCloseSelectedSection}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
              title="Cerrar detalle de sección"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Section Body */}
          <div className="p-3.5 max-h-[48vh] overflow-y-auto custom-scrollbar space-y-3">
            {activeSectionDetail ? (
              <>
                {/* Winner Banner */}
                {activeSectionDetail.winnerParty && (() => {
                  const wMeta = getPartyMetadata(activeSectionDetail.winnerParty);
                  const wPct =
                    activeSectionDetail.validVotes > 0
                      ? (activeSectionDetail.winnerVotes / activeSectionDetail.validVotes) * 100
                      : 0;
                  return (
                    <div
                      className="p-2.5 rounded-xl border flex items-center justify-between"
                      style={{
                        backgroundColor: `${wMeta.color}22`,
                        borderColor: `${wMeta.color}66`,
                      }}
                    >
                      <div className="flex items-center space-x-2">
                        <Trophy className="w-4 h-4 text-amber-400 flex-shrink-0" />
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-300">
                            Ganador {activeSectionDetail.year}
                          </p>
                          <p className="text-sm font-black text-white">
                            {wMeta.shortName} · {activeSectionDetail.winnerVotes.toLocaleString('es-MX')} votos ({wPct.toFixed(1)}%)
                          </p>
                        </div>
                      </div>
                      {activeSectionDetail.marginPct !== null && (
                        <span className="text-[10px] font-mono bg-slate-950/70 px-2 py-0.5 rounded border border-slate-700 text-slate-200">
                          +{activeSectionDetail.marginPct}% dif.
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Summary KPIs */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">Total Votos</span>
                    <span className="text-xs font-mono font-bold text-white">
                      {activeSectionDetail.totalVotes.toLocaleString('es-MX')}
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">Lista Nominal</span>
                    <span className="text-xs font-mono font-bold text-slate-200">
                      {activeSectionDetail.nominalList > 0
                        ? activeSectionDetail.nominalList.toLocaleString('es-MX')
                        : 'N/D'}
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">Participación</span>
                    <span className="text-xs font-mono font-bold text-emerald-400 flex items-center justify-center space-x-1">
                      <Users className="w-3 h-3" />
                      <span>
                        {activeSectionDetail.turnoutPct !== null
                          ? `${activeSectionDetail.turnoutPct}%`
                          : 'N/D'}
                      </span>
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">Votos Válidos</span>
                    <span className="text-xs font-mono font-bold text-slate-200">
                      {activeSectionDetail.validVotes.toLocaleString('es-MX')}
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">Nulos</span>
                    <span className="text-xs font-mono font-bold text-slate-300">
                      {activeSectionDetail.nullVotes.toLocaleString('es-MX')}
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-1.5">
                    <span className="text-[9px] text-slate-400 block">No Registrados</span>
                    <span className="text-xs font-mono font-bold text-slate-300">
                      {activeSectionDetail.nonRegisteredVotes.toLocaleString('es-MX')}
                    </span>
                  </div>
                </div>

                {/* Party Bars for Active Year */}
                <div className="space-y-1.5">
                  {activeSectionDetail.validVotes > 0 ? (
                    (Object.entries(activeSectionDetail.partyVotes) as [string, number][])
                      .filter(([, votes]) => votes > 0)
                      .sort((a, b) => b[1] - a[1])
                      .map(([party, votes]) => {
                        const meta = getPartyMetadata(party);
                        const pct =
                          activeSectionDetail.validVotes > 0
                            ? (votes / activeSectionDetail.validVotes) * 100
                            : 0;
                        return (
                          <div key={party} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-200 flex items-center space-x-1.5">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <span>{meta.shortName}</span>
                              </span>
                              <span className="font-mono text-slate-300">
                                {votes.toLocaleString('es-MX')} ({pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, pct)}%`,
                                  backgroundColor: meta.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })
                  ) : (
                    <p className="text-[11px] text-slate-400 text-center py-2">
                      Sin votos válidos registrados en esta sección (0).
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                Sin resultados de votación cargados para la sección {selectedSectionId} en el año seleccionado.
              </div>
            )}

            {/* Historical 2018 - 2021 - 2024 Comparison Strip */}
            {selectedSectionResults && (
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                  <span>Histórico 2018 · 2021 · 2024</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {ELECTION_YEARS.map((y) => {
                    const res = selectedSectionResults[y];
                    const wMeta = res?.winnerParty ? getPartyMetadata(res.winnerParty) : null;
                    return (
                      <button
                        key={y}
                        onClick={() => onChangeTab(y)}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                          activeTab === y
                            ? 'bg-slate-900 border-blue-500/60'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <span className="text-[10px] font-mono text-slate-400 block">{y}</span>
                        {res && wMeta ? (
                          <>
                            <span
                              className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold text-white"
                              style={{ backgroundColor: wMeta.color }}
                            >
                              {wMeta.shortName}
                            </span>
                            <span className="block text-[10px] font-mono text-slate-300 mt-0.5">
                              {res.winnerVotes.toLocaleString('es-MX')} v.
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-600 block mt-1">Sin datos</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
