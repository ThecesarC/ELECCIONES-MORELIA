/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import {
  ElectionYear,
  ElectoralYearDataset,
  PartyMetadata,
  SectionElectionResult,
} from '../types';

export const ELECTION_YEARS: ElectionYear[] = ['2018', '2021', '2024'];

export function getDatasetTotalCasillas(dataset: ElectoralYearDataset | null | undefined): number {
  if (!dataset) return 0;
  if (typeof dataset.totals?.casillasCount === 'number' && dataset.totals.casillasCount > 0) {
    return dataset.totals.casillasCount;
  }
  return Object.values(dataset.sections || {}).reduce(
    (sum, sec) => sum + (Number(sec?.casillasCount) || 0),
    0
  );
}

const PARTY_COLOR_MAP: Record<string, PartyMetadata> = {
  MORENA: { id: 'MORENA', shortName: 'MORENA', color: '#8B1D3B', borderColor: '#581024' },
  PAN: { id: 'PAN', shortName: 'PAN', color: '#0055A5', borderColor: '#003870' },
  PRI: { id: 'PRI', shortName: 'PRI', color: '#DC2626', borderColor: '#991B1B' },
  PRD: { id: 'PRD', shortName: 'PRD', color: '#EAB308', borderColor: '#A16207' },
  PT: { id: 'PT', shortName: 'PT', color: '#EF4444', borderColor: '#B91C1C' },
  PVEM: { id: 'PVEM', shortName: 'PVEM', color: '#16A34A', borderColor: '#15803D' },
  MC: { id: 'MC', shortName: 'MC', color: '#F97316', borderColor: '#C2410C' },
  PES: { id: 'PES', shortName: 'PES', color: '#7E22CE', borderColor: '#581C87' },
  RSP: { id: 'RSP', shortName: 'RSP', color: '#0EA5E9', borderColor: '#0369A1' },
  FXM: { id: 'FXM', shortName: 'FXM', color: '#EC4899', borderColor: '#BE185D' },
  NA: { id: 'NA', shortName: 'PANAL', color: '#06B6D4', borderColor: '#0E7490' },
  PANAL: { id: 'PANAL', shortName: 'PANAL', color: '#06B6D4', borderColor: '#0E7490' },
  IND: { id: 'IND', shortName: 'IND', color: '#64748B', borderColor: '#334155' },
  INDEPENDIENTE: { id: 'INDEPENDIENTE', shortName: 'IND', color: '#64748B', borderColor: '#334155' },
  MAS: { id: 'MAS', shortName: 'MÁS', color: '#14B8A6', borderColor: '#0F766E' },
  TIEMPO: { id: 'TIEMPO', shortName: 'TIEMPO', color: '#6366F1', borderColor: '#4338CA' },
  MICHOACAN_PRIMERO: { id: 'MICHOACAN_PRIMERO', shortName: 'MP', color: '#0D9488', borderColor: '#115E59' },
};

const FALLBACK_COLORS = [
  { color: '#6366F1', borderColor: '#4338CA' },
  { color: '#14B8A6', borderColor: '#0F766E' },
  { color: '#A855F7', borderColor: '#7E22CE' },
  { color: '#F43F5E', borderColor: '#BE123C' },
  { color: '#0284C7', borderColor: '#0369A1' },
  { color: '#84CC16', borderColor: '#4D7C0F' },
];

export function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSectionId(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  const match = str.match(/(\d+)/);
  if (!match) return '';
  const num = parseInt(match[1], 10);
  return isNaN(num) ? '' : String(num);
}

export function stripPartyOrCoalitionPrefix(rawName: string): {
  kind: 'party' | 'coalition' | 'other';
  cleanName: string;
} {
  const trimmed = String(rawName || '').trim();
  const norm = normalizeHeaderKey(trimmed);

  if (/^PART(?:IDO)?[\s_\-:]/.test(norm)) {
    return {
      kind: 'party',
      cleanName: trimmed.replace(/^part(?:ido)?[\s_\-:]*/i, '').trim() || trimmed,
    };
  }
  if (norm.startsWith('PART') && !norm.startsWith('PARTICIP')) {
    return {
      kind: 'party',
      cleanName: trimmed.replace(/^part/i, '').trim() || trimmed,
    };
  }

  if (/^CO(?:AL(?:ICION)?)?[\s_\-:]/.test(norm)) {
    const rest = trimmed.replace(/^co(?:al(?:icion)?)?[\s_\-:]*/i, '').trim() || trimmed;
    return {
      kind: 'coalition',
      cleanName: `Coal. ${rest}`,
    };
  }
  if (
    norm.startsWith('CO') &&
    !['COLONIA', 'CODIGO', 'CONTIGUA', 'COMENTARIO', 'CORTE', 'CONSECUTIVO', 'COMPLETA'].some((w) =>
      norm.startsWith(w)
    )
  ) {
    const rest = trimmed.replace(/^co/i, '').trim() || trimmed;
    return {
      kind: 'coalition',
      cleanName: `Coal. ${rest}`,
    };
  }

  return { kind: 'other', cleanName: trimmed };
}

export function getPartyMetadata(partyName: string): PartyMetadata {
  const { kind, cleanName } = stripPartyOrCoalitionPrefix(partyName);
  const norm = normalizeHeaderKey(cleanName).replace(/[^A-Z0-9_\-\s]/g, '');

  if (PARTY_COLOR_MAP[norm]) {
    return {
      ...PARTY_COLOR_MAP[norm],
      id: partyName,
      shortName: kind === 'coalition' ? cleanName : PARTY_COLOR_MAP[norm].shortName,
    };
  }

  // Coalition or partial matches
  if (norm.includes('MORENA') && (norm.includes('PT') || norm.includes('PVEM'))) {
    return { id: partyName, shortName: cleanName, color: '#9F1239', borderColor: '#881337' };
  }
  if (norm.includes('PAN') && (norm.includes('PRI') || norm.includes('PRD'))) {
    return { id: partyName, shortName: cleanName, color: '#1D4ED8', borderColor: '#1E3A8A' };
  }
  if (norm.includes('PRI') && norm.includes('PRD')) {
    return { id: partyName, shortName: cleanName, color: '#B91C1C', borderColor: '#7F1D1D' };
  }
  if (norm.includes('PT') && norm.includes('PVEM')) {
    return { id: partyName, shortName: cleanName, color: '#059669', borderColor: '#065F46' };
  }
  if (norm.includes('MORENA')) return { ...PARTY_COLOR_MAP.MORENA, id: partyName, shortName: cleanName };
  if (norm === 'MOVIMIENTO CIUDADANO' || norm.includes('MOVIMIENTO CIUDADANO')) {
    return { ...PARTY_COLOR_MAP.MC, id: partyName, shortName: kind === 'coalition' ? cleanName : 'MC' };
  }
  if (norm.includes('VERDE') || norm === 'PVEM') {
    return { ...PARTY_COLOR_MAP.PVEM, id: partyName, shortName: cleanName };
  }
  if (norm.includes('FUERZA POR MEXICO')) {
    return { ...PARTY_COLOR_MAP.FXM, id: partyName, shortName: kind === 'coalition' ? cleanName : 'FXM' };
  }
  if (norm.includes('ENCUENTRO')) {
    return { ...PARTY_COLOR_MAP.PES, id: partyName, shortName: kind === 'coalition' ? cleanName : 'PES' };
  }
  if (norm.includes('PAN')) return { ...PARTY_COLOR_MAP.PAN, id: partyName, shortName: cleanName };
  if (norm.includes('PRI')) return { ...PARTY_COLOR_MAP.PRI, id: partyName, shortName: cleanName };
  if (norm.includes('PRD')) return { ...PARTY_COLOR_MAP.PRD, id: partyName, shortName: cleanName };
  if (norm.includes('PT')) return { ...PARTY_COLOR_MAP.PT, id: partyName, shortName: cleanName };

  // Deterministic fallback color
  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    hash = (hash * 31 + norm.charCodeAt(i)) | 0;
  }
  const palette = FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
  return {
    id: partyName,
    shortName: cleanName,
    color: palette.color,
    borderColor: palette.borderColor,
  };
}

export interface ExcelColumnMapping {
  sectionCol: string;
  casillaCol: string;
  nominalListCol: string;
  nullVotesCol: string;
  nonRegisteredCol: string;
  totalVotesCol: string;
  partyCols: string[];
}

export interface InspectedExcelWorkbook {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  rawRows: Record<string, unknown>[];
  suggestedMapping: ExcelColumnMapping;
}

const METADATA_EXACT_OR_SUBSTR = [
  'ENTIDAD',
  'ESTADO',
  'CLAVE',
  'ID_',
  'DISTRITO',
  'DTTO',
  'CABECERA',
  'MUNICIPIO',
  'MPIO',
  'LOCALIDAD',
  'COLONIA',
  'CODIGO',
  'CIRCUNSCRIPCION',
  'CASILLA',
  'TIPO_CASILLA',
  'CONTIGUA',
  'ESTATUS',
  'OBSERVACION',
  'COMENTARIO',
  'FECHA',
  'HORA',
  'ACTA',
  'UBICACION',
  'DOMICILIO',
  'BOLETAS',
  'SOBRANTES',
  'PERSONAS',
  'REPRESENTANTES',
  'VOTOS_VALIDOS',
  'VOTOS VALIDOS',
  'VALIDOS',
  'TOTAL_VOTOS_CALCULADOS',
  'PORCENTAJE',
  'PARTICIPACION',
];

function isMetadataHeader(norm: string): boolean {
  if (!norm || norm.startsWith('__EMPTY')) return true;
  return METADATA_EXACT_OR_SUBSTR.some((m) => norm === m || norm.includes(m));
}

function parseNumericCell(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }
  if (val === null || val === undefined || typeof val === 'boolean') return 0;
  const cleaned = String(val).replace(/,/g, '').replace(/\s+/g, '').trim();
  if (!cleaned) return 0;
  const upper = cleaned.toUpperCase();
  if (
    upper === '-' ||
    upper === '--' ||
    upper === 'N/A' ||
    upper === 'NA' ||
    upper === 'N/D' ||
    upper === 'S/D' ||
    upper === 'NULL' ||
    upper.startsWith('#')
  ) {
    return 0;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

export function detectColumnMapping(
  headers: string[],
  rawRows: Record<string, unknown>[]
): ExcelColumnMapping {
  let sectionCol = '';
  let casillaCol = '';
  let nominalListCol = '';
  let nullVotesCol = '';
  let nonRegisteredCol = '';
  let totalVotesCol = '';

  headers.forEach((h) => {
    const norm = normalizeHeaderKey(h);
    if (!sectionCol && (norm === 'SECCION' || norm === 'SEC' || norm === 'SECC' || norm.includes('SECCION'))) {
      sectionCol = h;
    } else if (!casillaCol && (norm === 'CASILLA' || norm.includes('CASILLA'))) {
      casillaCol = h;
    } else if (
      !nominalListCol &&
      (norm.includes('LISTA_NOMINAL') ||
        norm.includes('LISTA NOMINAL') ||
        norm === 'LISTANOMINAL' ||
        norm === 'LN' ||
        norm === 'L_N')
    ) {
      nominalListCol = h;
    } else if (!nullVotesCol && (norm.includes('NULO') || norm === 'VN' || norm === 'NUM_VOTOS_NULOS')) {
      nullVotesCol = h;
    } else if (
      !nonRegisteredCol &&
      (norm === 'NOREGISTRADOS' ||
        norm.includes('NOREGISTRADO') ||
        norm.includes('NO_REG') ||
        norm.includes('NO REG') ||
        norm === 'CNR')
    ) {
      nonRegisteredCol = h;
    } else if (!totalVotesCol && (norm === 'TOTAL_VOTOS' || norm === 'TOTAL VOTOS' || norm === 'TOTAL' || norm === 'TOTAL_VOTACION')) {
      totalVotesCol = h;
    }
  });

  // Fallback for section column if not matched by name
  if (!sectionCol && headers.length > 0) {
    const candidate = headers.find((h) => {
      const sample = rawRows.slice(0, 10).map((r) => normalizeSectionId(r[h])).filter(Boolean);
      return sample.length >= Math.min(3, rawRows.length);
    });
    if (candidate) sectionCol = candidate;
  }

  const excluded = new Set([
    sectionCol,
    casillaCol,
    nominalListCol,
    nullVotesCol,
    nonRegisteredCol,
    totalVotesCol,
  ]);

  // Prioritize explicit PART* (Partidos) and CO* (Coaliciones) convention
  const prefixedPartyOrCoalitionCols = headers.filter((h) => {
    if (excluded.has(h)) return false;
    const norm = normalizeHeaderKey(h);
    if (isMetadataHeader(norm)) return false;
    const { kind } = stripPartyOrCoalitionPrefix(h);
    return kind === 'party' || kind === 'coalition';
  });

  const partyCols =
    prefixedPartyOrCoalitionCols.length > 0
      ? prefixedPartyOrCoalitionCols
      : headers.filter((h) => {
          if (excluded.has(h)) return false;
          const norm = normalizeHeaderKey(h);
          if (isMetadataHeader(norm)) return false;
          // Ensure at least one row has a numeric-looking value
          return rawRows.slice(0, 200).some((r) => {
            const v = r[h];
            if (typeof v === 'number' && Number.isFinite(v)) return true;
            if (typeof v === 'string' && /^\s*[\d,]+\s*$/.test(v)) return true;
            return false;
          });
        });

  return {
    sectionCol,
    casillaCol,
    nominalListCol,
    nullVotesCol,
    nonRegisteredCol,
    totalVotesCol,
    partyCols,
  };
}

/**
 * Inspects an Excel workbook buffer and finds the actual header row (skipping title banners if present).
 */
export function inspectExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  preferredSheet?: string
): InspectedExcelWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetNames = wb.SheetNames || [];
  const selectedSheet =
    preferredSheet && sheetNames.includes(preferredSheet)
      ? preferredSheet
      : sheetNames[0] || '';

  if (!selectedSheet) {
    throw new Error('El archivo Excel no contiene hojas válidas.');
  }

  const ws = wb.Sheets[selectedSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  // Locate header row: prefer the first row within top 15 rows containing SECCION or >= 4 non-empty string headers
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(15, matrix.length); i++) {
    const row = matrix[i] || [];
    const normalizedCells = row.map((c) => normalizeHeaderKey(String(c || '')));
    if (normalizedCells.some((c) => c === 'SECCION' || c.includes('SECCION'))) {
      headerRowIdx = i;
      break;
    }
    const nonEmptyStrings = row.filter((c) => typeof c === 'string' && c.trim().length > 0).length;
    if (nonEmptyStrings >= 4 && headerRowIdx === 0) {
      headerRowIdx = i;
    }
  }

  const headerSourceRow = matrix[headerRowIdx] || [];
  const maxCols = Math.max(
    headerSourceRow.length,
    ...matrix.slice(headerRowIdx + 1, headerRowIdx + 50).map((r) => (r ? r.length : 0))
  );

  // Keep every column that either has an explicit header label OR contains at least one non-empty data cell
  const activeCols: { label: string; colIndex: number }[] = [];
  for (let idx = 0; idx < maxCols; idx++) {
    const rawLabel = String(headerSourceRow[idx] ?? '').trim();
    const hasData = matrix.slice(headerRowIdx + 1).some((row) => {
      const cell = row?.[idx];
      return cell !== '' && cell !== null && cell !== undefined && String(cell).trim() !== '';
    });
    if (!rawLabel && !hasData) continue;
    activeCols.push({ label: rawLabel || `COL_${idx + 1}`, colIndex: idx });
  }

  // Deduplicate headers cleanly
  const seenCounts: Record<string, number> = {};
  const mappedHeaders = activeCols.map(({ label, colIndex }) => {
    let uniqueLabel = label;
    if (!seenCounts[label]) {
      seenCounts[label] = 1;
    } else {
      seenCounts[label] += 1;
      uniqueLabel = `${label}_${seenCounts[label]}`;
    }
    return { header: uniqueLabel, colIndex };
  });

  const headers = mappedHeaders.map((m) => m.header);

  const rawRows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const arr = matrix[r] || [];
    const hasContent = arr.some((c) => c !== '' && c !== null && c !== undefined && String(c).trim() !== '');
    if (!hasContent) continue;

    const rowObj: Record<string, unknown> = {};
    mappedHeaders.forEach(({ header, colIndex }) => {
      const val = arr[colIndex];
      rowObj[header] = val === undefined || val === null ? '' : val;
    });
    rawRows.push(rowObj);
  }

  const suggestedMapping = detectColumnMapping(headers, rawRows);

  return {
    fileName,
    sheetNames,
    selectedSheet,
    headers,
    rawRows,
    suggestedMapping,
  };
}

/**
 * Builds an ElectoralYearDataset aggregated by Sección from inspected Excel rows and mapping.
 */
export function buildElectoralDatasetFromRows(
  year: ElectionYear,
  rawRows: Record<string, unknown>[],
  mapping: ExcelColumnMapping,
  options: {
    fileName?: string;
    districtLabel?: string;
    electionType?: string;
  } = {}
): ElectoralYearDataset {
  if (!mapping.sectionCol) {
    throw new Error('Debes seleccionar la columna correspondiente a la Sección Electoral.');
  }
  if (mapping.partyCols.length === 0) {
    throw new Error('Debes seleccionar al menos una columna de partido político o coalición.');
  }

  const sectionsAcc: Record<
    string,
    {
      casillasCount: number;
      partyVotes: Record<string, number>;
      nullVotes: number;
      nonRegisteredVotes: number;
      nominalList: number;
      explicitTotalVotes: number;
    }
  > = {};

  rawRows.forEach((row) => {
    const secId = normalizeSectionId(row[mapping.sectionCol]);
    if (!secId) return;

    if (!sectionsAcc[secId]) {
      sectionsAcc[secId] = {
        casillasCount: 0,
        partyVotes: {},
        nullVotes: 0,
        nonRegisteredVotes: 0,
        nominalList: 0,
        explicitTotalVotes: 0,
      };
      mapping.partyCols.forEach((p) => {
        sectionsAcc[secId].partyVotes[p] = 0;
      });
    }

    const target = sectionsAcc[secId];
    target.casillasCount += 1;

    mapping.partyCols.forEach((p) => {
      target.partyVotes[p] = (target.partyVotes[p] || 0) + parseNumericCell(row[p]);
    });

    if (mapping.nullVotesCol) {
      target.nullVotes += parseNumericCell(row[mapping.nullVotesCol]);
    }
    if (mapping.nonRegisteredCol) {
      target.nonRegisteredVotes += parseNumericCell(row[mapping.nonRegisteredCol]);
    }
    if (mapping.nominalListCol) {
      target.nominalList += parseNumericCell(row[mapping.nominalListCol]);
    }
    if (mapping.totalVotesCol) {
      target.explicitTotalVotes += parseNumericCell(row[mapping.totalVotesCol]);
    }
  });

  const sections: Record<string, SectionElectionResult> = {};
  const globalPartyTotals: Record<string, number> = {};
  mapping.partyCols.forEach((p) => {
    globalPartyTotals[p] = 0;
  });

  let globalTotalVotes = 0;
  let globalValidVotes = 0;
  let globalNullVotes = 0;
  let globalNonRegisteredVotes = 0;
  let globalNominalList = 0;
  let globalCasillasCount = 0;

  const electionType = options.electionType || 'Diputaciones Locales';

  Object.entries(sectionsAcc).forEach(([secId, acc]) => {
    const validVotes = Object.values(acc.partyVotes).reduce((sum, v) => sum + v, 0);
    const computedTotal = validVotes + acc.nullVotes + acc.nonRegisteredVotes;
    const totalVotes = acc.explicitTotalVotes > 0 ? acc.explicitTotalVotes : computedTotal;

    const sortedParties = Object.entries(acc.partyVotes).sort((a, b) => b[1] - a[1]);
    const winner = sortedParties[0] && sortedParties[0][1] > 0 ? sortedParties[0] : null;
    const runnerUp = sortedParties[1] && sortedParties[1][1] > 0 ? sortedParties[1] : null;

    const winnerVotes = winner ? winner[1] : 0;
    const runnerUpVotes = runnerUp ? runnerUp[1] : 0;
    const marginVotes = Math.max(0, winnerVotes - runnerUpVotes);
    const marginPct = validVotes > 0 ? Number(((marginVotes / validVotes) * 100).toFixed(2)) : null;
    const turnoutPct =
      acc.nominalList > 0 ? Number(((totalVotes / acc.nominalList) * 100).toFixed(2)) : null;

    sections[secId] = {
      section: secId,
      year,
      electionType,
      casillasCount: acc.casillasCount,
      partyVotes: acc.partyVotes,
      validVotes,
      nullVotes: acc.nullVotes,
      nonRegisteredVotes: acc.nonRegisteredVotes,
      totalVotes,
      nominalList: acc.nominalList,
      turnoutPct,
      winnerParty: winner ? winner[0] : null,
      winnerVotes,
      runnerUpParty: runnerUp ? runnerUp[0] : null,
      runnerUpVotes,
      marginVotes,
      marginPct,
    };

    mapping.partyCols.forEach((p) => {
      globalPartyTotals[p] += acc.partyVotes[p] || 0;
    });
    globalTotalVotes += totalVotes;
    globalValidVotes += validVotes;
    globalNullVotes += acc.nullVotes;
    globalNonRegisteredVotes += acc.nonRegisteredVotes;
    globalNominalList += acc.nominalList;
    globalCasillasCount += acc.casillasCount;
  });

  const sortedGlobal = Object.entries(globalPartyTotals).sort((a, b) => b[1] - a[1]);
  const globalWinner = sortedGlobal[0] && sortedGlobal[0][1] > 0 ? sortedGlobal[0][0] : null;

  return {
    year,
    districtLabel: options.districtLabel || 'Distrito 17 Local - Morelia',
    electionType,
    fileName: options.fileName,
    uploadedAt: new Date().toLocaleDateString('es-MX'),
    parties: mapping.partyCols,
    sections,
    totals: {
      totalVotes: globalTotalVotes,
      validVotes: globalValidVotes,
      nullVotes: globalNullVotes,
      nonRegisteredVotes: globalNonRegisteredVotes,
      nominalList: globalNominalList,
      partyVotes: globalPartyTotals,
      winnerParty: globalWinner,
      sectionsCount: Object.keys(sections).length,
      casillasCount: globalCasillasCount,
    },
  };
}
