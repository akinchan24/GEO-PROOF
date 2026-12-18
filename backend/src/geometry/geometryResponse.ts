import type { GeometrySolution, ProofStep } from '../../../shared/types';

export class GeometryResponseError extends Error {
  status = 502;

  constructor(message: string) {
    super(message);
    this.name = 'GeometryResponseError';
  }
}

export class ProblemInputError extends Error {
  status = 400;

  constructor(message: string) {
    super(message);
    this.name = 'ProblemInputError';
  }
}

type ProviderName = 'gemini' | 'ollama' | 'nvidia';

interface ProviderDetails {
  name: ProviderName;
  model: string;
  label: string;
  providerDisplayName: string;
  modelDisplayName: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  visionSupported: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const boundedString = (value: unknown, maximumLength = 20_000): string | undefined =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= maximumLength
    ? value.trim()
    : undefined;

const stringArray = (value: unknown, maximumItems = 1000): string[] =>
  Array.isArray(value)
    ? value.slice(0, maximumItems).filter((item): item is string =>
        typeof item === 'string' && item.length <= 20_000)
    : [];

const numberFrom = (value: unknown): number | undefined => {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const findJsonObject = (text: string): { candidate?: string; truncated: boolean } => {
  const start = text.indexOf('{');
  if (start < 0) return { truncated: false };

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (escaped) escaped = false;
    else if (character === '\\' && inString) escaped = true;
    else if (character === '"') inString = !inString;
    else if (!inString && character === '{') depth += 1;
    else if (!inString && character === '}') {
      depth -= 1;
      if (depth === 0) return { candidate: text.slice(start, index + 1), truncated: false };
    }
  }
  return { truncated: depth > 0 };
};

export function parseModelResponse(responseText: string): Record<string, unknown> {
  const text = responseText.trim();
  if (!text) throw new GeometryResponseError('The AI provider returned an empty response.');

  const fencedBlocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((match) => match[1].trim());
  const candidates = [...fencedBlocks, text];

  for (const candidate of candidates) {
    let parsedCandidate: unknown;
    try {
      parsedCandidate = JSON.parse(candidate);
    } catch {
      const extracted = findJsonObject(candidate);
      if (extracted.candidate) {
        try {
          parsedCandidate = JSON.parse(extracted.candidate);
        } catch {
          if (candidate.trimStart().startsWith('{') || extracted.truncated) {
            throw new GeometryResponseError('The AI provider response contains truncated or invalid JSON.');
          }
        }
      } else if (candidate.trimStart().startsWith('{') || extracted.truncated) {
        throw new GeometryResponseError('The AI provider response contains truncated or invalid JSON.');
      }
    }
    if (parsedCandidate !== undefined) {
      if (!isRecord(parsedCandidate)) {
        throw new GeometryResponseError('The AI provider response must be a JSON object.');
      }
      return parsedCandidate;
    }
  }

  return { finalAnswer: text.replace(/^```(?:text|markdown)?\s*/i, '').replace(/```$/, '').trim() };
}

const normalizeHighlights = (value: unknown): ProofStep['highlights'] | undefined => {
  if (!isRecord(value)) return undefined;
  const result: NonNullable<ProofStep['highlights']> = {};
  for (const key of ['points', 'angles', 'circles'] as const) {
    if (Array.isArray(value[key])) {
      result[key] = value[key].filter((item): item is string => typeof item === 'string');
    }
  }
  for (const key of ['segments', 'constructions'] as const) {
    if (Array.isArray(value[key])) {
      result[key] = value[key].filter((pair): pair is [string, string] =>
        Array.isArray(pair)
        && pair.length === 2
        && pair.every((item) => typeof item === 'string')) as [string, string][];
    }
  }
  return result;
};

const normalizeProofSteps = (value: unknown): ProofStep[] => {
  if (!Array.isArray(value) || value.length > 500) return [];
  const steps: ProofStep[] = [];
  for (const [index, rawStep] of value.entries()) {
    if (!isRecord(rawStep)) return [];
    const statement = boundedString(rawStep.statement);
    const reason = boundedString(rawStep.reason);
    if (!statement || !reason) return [];

    const stepNumber = numberFrom(rawStep.stepNumber) ?? index + 1;
    const theoremUsed = boundedString(rawStep.theoremUsed);
    const latex = boundedString(rawStep.latex, 50_000);
    const statementLatex = boundedString(rawStep.statementLatex, 50_000);
    const highlights = normalizeHighlights(rawStep.highlights);
    steps.push({
      stepNumber,
      statement,
      reason,
      verified: false,
      ...(theoremUsed ? { theoremUsed } : {}),
      ...(latex ? { latex } : {}),
      ...(statementLatex ? { statementLatex } : {}),
      ...(highlights ? { highlights } : {}),
    });
  }
  return steps;
};

const normalizeDiagram = (value: unknown): GeometrySolution['diagram'] => {
  if (!isRecord(value)) return { points: [], segments: [] };
  const points = Array.isArray(value.points)
    ? value.points.slice(0, 2000).flatMap((point) => {
        if (!isRecord(point)) return [];
        const x = numberFrom(point.x);
        const y = numberFrom(point.y);
        if (typeof point.id !== 'string' || typeof point.label !== 'string' || x === undefined || y === undefined) return [];
        return [{ ...point, id: point.id, label: point.label, x, y }];
      })
    : [];
  const segments = Array.isArray(value.segments)
    ? value.segments.slice(0, 4000).flatMap((segment) => {
        if (!isRecord(segment) || typeof segment.id !== 'string' || typeof segment.p1 !== 'string' || typeof segment.p2 !== 'string') return [];
        return [{ ...segment, id: segment.id, p1: segment.p1, p2: segment.p2 }];
      })
    : [];

  const normalizeList = <T>(items: unknown, predicate: (item: unknown) => item is T): T[] =>
    Array.isArray(items) ? items.slice(0, 2000).filter(predicate) : [];
  const polygons = normalizeList(value.polygons, (item): item is NonNullable<GeometrySolution['diagram']['polygons']>[number] =>
    isRecord(item) && typeof item.id === 'string' && Array.isArray(item.points) && item.points.every((point) => typeof point === 'string'));
  const circles = normalizeList(value.circles, (item): item is NonNullable<GeometrySolution['diagram']['circles']>[number] =>
    isRecord(item) && typeof item.id === 'string' && typeof item.centerPointId === 'string' && Number.isFinite(item.radius))
    .map((circle) => ({ ...circle, radius: Number(circle.radius) }));
  const angles = normalizeList(value.angles, (item): item is NonNullable<GeometrySolution['diagram']['angles']>[number] =>
    isRecord(item) && ['id', 'p1', 'vertex', 'p2'].every((field) => typeof item[field] === 'string'));
  const relationships = isRecord(value.relationships) ? value.relationships : {};
  const normalizeRelationshipList = <T>(
    key: string,
    fields: string[],
  ): T[] =>
    Array.isArray(relationships[key])
      ? (relationships[key] as unknown[]).slice(0, 2000).filter((item): item is T =>
          isRecord(item) && fields.every((field) => typeof item[field] === 'string'))
      : [];
  const midpointFields = ['pointId', 'segmentP1', 'segmentP2'];
  const linePairFields = ['line1P1', 'line1P2', 'line2P1', 'line2P2'];
  const midpointMarks = normalizeRelationshipList<NonNullable<GeometrySolution['diagram']['relationships']>['midpoints'][number]>('midpoints', midpointFields);
  const perpendicularMarks = normalizeRelationshipList<NonNullable<GeometrySolution['diagram']['relationships']>['perpendiculars'][number]>('perpendiculars', linePairFields);
  const parallelMarks = normalizeRelationshipList<NonNullable<GeometrySolution['diagram']['relationships']>['parallels'][number]>('parallels', linePairFields);
  const congruentSegments = normalizeList(relationships.congruentSegments, (item): item is NonNullable<GeometrySolution['diagram']['relationships']>['congruentSegments'][number] =>
    isRecord(item)
    && Array.isArray(item.segments)
    && item.segments.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every((segment) => typeof segment === 'string')));
  const congruentAngles = normalizeList(relationships.congruentAngles, (item): item is NonNullable<GeometrySolution['diagram']['relationships']>['congruentAngles'][number] =>
    isRecord(item)
    && Array.isArray(item.anglePairs)
    && item.anglePairs.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every((angle) => typeof angle === 'string')));
  const normalizedRelationships = {
    ...(midpointMarks.length ? { midpoints: midpointMarks } : {}),
    ...(perpendicularMarks.length ? { perpendiculars: perpendicularMarks } : {}),
    ...(parallelMarks.length ? { parallels: parallelMarks } : {}),
    ...(congruentSegments.length ? { congruentSegments } : {}),
    ...(congruentAngles.length ? { congruentAngles } : {}),
  };

  return {
    points,
    segments,
    ...(polygons.length ? { polygons } : {}),
    ...(circles.length ? { circles } : {}),
    ...(angles.length ? { angles } : {}),
    ...(Object.keys(normalizedRelationships).length ? { relationships: normalizedRelationships } : {}),
  };
};

export function createGeometrySolution(
  raw: Record<string, unknown>,
  input: { textInput?: string; imageData?: string },
  provider: ProviderDetails,
  executionTimeMs: number,
): GeometrySolution {
  const proofSteps = normalizeProofSteps(raw.proofSteps);
  const finalAnswerLatex = boundedString(raw.finalAnswerLatex ?? raw.answerLatex, 50_000);
  const answerValue = raw.finalAnswer ?? raw.answer ?? raw.result ?? raw.solution ?? raw.conclusion;
  const finalAnswer = boundedString(answerValue)
    ?? (typeof answerValue === 'number' && Number.isFinite(answerValue) ? String(answerValue) : undefined)
    ?? finalAnswerLatex
    ?? proofSteps.at(-1)?.statement;
  if (!finalAnswer) {
    throw new GeometryResponseError('The AI response did not contain a usable answer or complete proof steps.');
  }

  const title = boundedString(raw.title) ?? 'Mathematical Solution';
  const rawInput = input.textInput?.trim() || 'Solve the problem shown in the uploaded image.';
  const providerName = provider.name;
  const providerDisplayName = provider.providerDisplayName;
  const modelDisplayName = provider.modelDisplayName;

  return {
    id: `sol-${Date.now()}`,
    title,
    rawInput,
    problemSummary: boundedString(raw.problemSummary) ?? rawInput,
    knownInformation: stringArray(raw.knownInformation),
    unknownGoal: boundedString(raw.unknownGoal) ?? 'Solve the requested mathematical problem.',
    theoremsUsed: stringArray(raw.theoremsUsed),
    proofSteps,
    finalAnswer,
    ...(finalAnswerLatex ? { finalAnswerLatex } : {}),
    qed: false,
    metrics: {
      executionTimeMs: Number.isFinite(executionTimeMs) ? executionTimeMs : null,
      confidenceScore: null,
      iterations: null,
      verifierGuarantee: proofSteps.length
        ? 'AI-generated worked steps; independent verification is not claimed.'
        : 'An answer was returned without structured proof steps; no proof is claimed.',
      verificationStatus: 'AI_GENERATED',
      source: 'ai_generated',
    },
    diagram: normalizeDiagram(raw.diagram),
    ...(isRecord(raw.formalGeoJson) ? {
      formalGeoJson: { ...raw.formalGeoJson, verified: false, verifier_status: 'unverified' },
    } : {}),
    provider: {
      name: providerName,
      model: provider.model,
      label: provider.label,
      providerDisplayName,
      modelDisplayName,
      fallbackUsed: provider.fallbackUsed,
      ...(provider.fallbackReason ? { fallbackReason: provider.fallbackReason } : {}),
      visionSupported: provider.visionSupported,
    },
  };
}

const formatNumber = (value: number): string =>
  String(Number(value.toFixed(10)));

const createDeterministicSolution = (
  input: string,
  title: string,
  unknownGoal: string,
  finalAnswer: string,
  finalAnswerLatex: string,
  knownInformation: string[],
  executionTimeMs: number,
  diagram: GeometrySolution['diagram'] = { points: [], segments: [] },
  theoremsUsed: string[] = [],
  proofSteps: GeometrySolution['proofSteps'] = [],
): GeometrySolution => ({
  id: `calc-${Date.now()}`,
  title,
  rawInput: input,
  problemSummary: input,
  knownInformation,
  unknownGoal,
  theoremsUsed,
  proofSteps,
  finalAnswer,
  finalAnswerLatex,
  qed: false,
  metrics: {
    executionTimeMs,
    confidenceScore: null,
    iterations: null,
    verifierGuarantee: 'Deterministic worked calculation; no formal proof is claimed.',
    verificationStatus: 'CALCULATED',
    source: 'deterministic',
  },
  diagram,
});

const namedDimension = (text: string, key: 'length' | 'width' | 'base' | 'height') => {
  const match = text.match(new RegExp(`\\b${key}\\b\\s*(?:is|of|=|:)?\\s*(-?\\d+(?:\\.\\d+)?)\\s*(mm|cm|km|m|inches?|in\\b|feet|ft)?`, 'i'));
  if (!match) return undefined;
  const unit = (match[2] || '').toLowerCase();
  const unitSymbols: Record<string, string> = {
    mm: 'mm', cm: 'cm', m: 'm', km: 'km', in: 'in', inch: 'in', inches: 'in', ft: 'ft', feet: 'ft',
  };
  return { value: Number(match[1]), unit: unitSymbols[unit] || '' };
};

const namedArea = (text: string) => {
  const quantityPattern = '(-?\\d+(?:\\.\\d+)?)\\s*(mm|cm|km|m|inches?|in\\b|feet|ft)?\\s*(?:\\^?2|²)?';
  const match = text.match(new RegExp(
    `\\barea\\b\\s*(?:(?:is|of|=|:)\\s*)?${quantityPattern}`,
    'i',
  )) ?? text.match(new RegExp(
    `\\bA\\s*(?:is|=|:)\\s*${quantityPattern}`,
    'i',
  ));
  if (!match) return undefined;

  const unit = (match[2] || '').toLowerCase();
  const unitSymbols: Record<string, string> = {
    mm: 'mm', cm: 'cm', m: 'm', km: 'km', in: 'in', inch: 'in', inches: 'in', ft: 'ft', feet: 'ft',
  };
  return { value: Number(match[1]), unit: unitSymbols[unit] || '' };
};

const solveRectangle = (text: string, executionTimeMs: number): GeometrySolution | null => {
  const isDimensionedRectangle = /\b(rectangle|length|width|perimeter|area)\b/i.test(text)
    && (/\blength\b/i.test(text) || /\bwidth\b/i.test(text));
  if (!isDimensionedRectangle) return null;

  const length = namedDimension(text, 'length');
  const width = namedDimension(text, 'width');
  if (!length || !width || length.value <= 0 || width.value <= 0) {
    throw new ProblemInputError('For a rectangle calculation, provide positive length and width values.');
  }
  if (length.unit && width.unit && length.unit !== width.unit) {
    throw new ProblemInputError('Use the same unit for the rectangle length and width.');
  }

  const unit = length.unit || width.unit;
  const area = formatNumber(length.value * width.value);
  const perimeter = formatNumber(2 * (length.value + width.value));
  const areaUnit = unit ? ` ${unit}²` : '';
  const perimeterUnit = unit ? ` ${unit}` : '';
  const finalAnswer = `Area = ${area}${areaUnit}; perimeter = ${perimeter}${perimeterUnit}.`;
  const latexUnit = unit ? `\\,\\mathrm{${unit}}` : '';
  const diagram = {
    points: [
      { id: 'A', label: 'A', x: 100, y: 100 },
      { id: 'B', label: 'B', x: 400, y: 100 },
      { id: 'C', label: 'C', x: 400, y: 300 },
      { id: 'D', label: 'D', x: 100, y: 300 },
    ],
    segments: [
      { id: 'AB', p1: 'A', p2: 'B', lengthLabel: formatNumber(length.value) },
      { id: 'BC', p1: 'B', p2: 'C', lengthLabel: formatNumber(width.value) },
      { id: 'CD', p1: 'C', p2: 'D', lengthLabel: formatNumber(length.value) },
      { id: 'DA', p1: 'D', p2: 'A', lengthLabel: formatNumber(width.value) },
    ],
    polygons: [{ id: 'ABCD', points: ['A', 'B', 'C', 'D'], type: 'quadrilateral' as const }],
  };

  return createDeterministicSolution(
    text,
    'Rectangle Area and Perimeter',
    'Find the rectangle area and perimeter.',
    finalAnswer,
    `\\text{Area} = ${area}${latexUnit}^2,\\quad \\text{Perimeter} = ${perimeter}${latexUnit}`,
    [`Length = ${formatNumber(length.value)}${unit ? ` ${unit}` : ''}`, `Width = ${formatNumber(width.value)}${unit ? ` ${unit}` : ''}`],
    executionTimeMs,
    diagram,
    ['Rectangle area and perimeter formulas'],
    [
      {
        stepNumber: 1,
        statement: 'Use area = length x width and perimeter = 2 x (length + width).',
        reason: 'These are the standard formulas for a rectangle.',
        theoremUsed: 'Rectangle formulas',
        verified: false,
        latex: 'A = l \\times w,\\quad P = 2(l + w)',
      },
      {
        stepNumber: 2,
        statement: `Substitute length = ${formatNumber(length.value)}${unit ? ` ${unit}` : ''} and width = ${formatNumber(width.value)}${unit ? ` ${unit}` : ''}.`,
        reason: 'Replace each variable in the formulas with its given measurement.',
        theoremUsed: 'Substitution',
        verified: false,
      },
      {
        stepNumber: 3,
        statement: `Area = ${area}${areaUnit}; perimeter = ${perimeter}${perimeterUnit}.`,
        reason: 'Multiply the dimensions for area and add them before doubling for perimeter.',
        theoremUsed: 'Arithmetic',
        verified: false,
        latex: `A = ${formatNumber(length.value)} \\times ${formatNumber(width.value)} = ${area}${latexUnit}^2,\\quad P = 2(${formatNumber(length.value)} + ${formatNumber(width.value)}) = ${perimeter}${latexUnit}`,
      },
    ],
  );
};

const solveTriangleInradius = (text: string, executionTimeMs: number): GeometrySolution | null => {
  const asksForInradius = /\b(?:triangle|triangular)\b/i.test(text)
    && /\b(?:inradius|incircle|inscribed\s+circle|circle\s+inscribed)\b/i.test(text);
  if (!asksForInradius) return null;

  const unitPattern = '(mm|cm|km|m|inches?|in\\b|feet|ft)';
  const areaMatch = text.match(new RegExp(
    `\\barea\\b\\s*(?:(?:is|of|=|:)\\s*)?(-?\\d+(?:\\.\\d+)?)\\s*${unitPattern}?\\s*(?:\\^?2|²)?`,
    'i',
  ));
  const semiperimeterMatch = text.match(new RegExp(
    `\\bsemi[\\s-]*perimeter\\b\\s*(?:(?:is|of|=|:)\\s*)?(-?\\d+(?:\\.\\d+)?)\\s*${unitPattern}?`,
    'i',
  ));
  if (!areaMatch || !semiperimeterMatch) return null;

  const normalizeUnit = (unit?: string) => {
    const normalized = (unit || '').toLowerCase();
    if (normalized === 'inch' || normalized === 'inches') return 'in';
    if (normalized === 'feet') return 'ft';
    return normalized;
  };
  const area = Number(areaMatch[1]);
  const semiperimeter = Number(semiperimeterMatch[1]);
  const areaUnit = normalizeUnit(areaMatch[2]);
  const semiperimeterUnit = normalizeUnit(semiperimeterMatch[2]);
  if (area <= 0 || semiperimeter <= 0) {
    throw new ProblemInputError('For an inradius calculation, provide positive area and semiperimeter values.');
  }
  if (areaUnit && semiperimeterUnit && areaUnit !== semiperimeterUnit) {
    throw new ProblemInputError('Use matching length units for the triangle area and semiperimeter.');
  }

  const unit = areaUnit || semiperimeterUnit;
  const areaText = `${formatNumber(area)}${unit ? ` ${unit}²` : ''}`;
  const semiperimeterText = `${formatNumber(semiperimeter)}${unit ? ` ${unit}` : ''}`;
  const radius = formatNumber(area / semiperimeter);
  const radiusText = `${radius}${unit ? ` ${unit}` : ''}`;
  const maximumArea = (semiperimeter * semiperimeter) / (3 * Math.sqrt(3));
  const inconsistent = area > maximumArea + 1e-9 * Math.max(1, maximumArea);
  const maximumAreaText = `${maximumArea.toFixed(2)}${unit ? ` ${unit}²` : ''}`;
  const consistencyNote = inconsistent
    ? `These measurements cannot describe a real triangle: with semiperimeter ${semiperimeterText}, the maximum possible area is about ${maximumAreaText}.`
    : undefined;
  const latexUnit = unit ? `\\,\\mathrm{${unit}}` : '';
  const baseY = 320;
  const baseWidth = 300;
  const height = 260;
  const sideLength = Math.hypot(baseWidth / 2, height);
  const diagramRadius = (baseWidth * height) / (baseWidth + 2 * sideLength);
  const incenterY = baseY - diagramRadius;

  return createDeterministicSolution(
    text,
    'Incircle Radius (Schematic, Not to Scale)',
    "Find the triangle's inradius.",
    consistencyNote
      ? `Using r = A / s gives r = ${radiusText}. ${consistencyNote}`
      : `The incircle radius is r = ${radiusText}.`,
    `r = \\frac{${formatNumber(area)}${latexUnit}^2}{${formatNumber(semiperimeter)}${latexUnit}} = ${radius}${latexUnit}`,
    [
      `Area = ${areaText}`,
      `Semiperimeter = ${semiperimeterText}`,
      'The diagram is illustrative and not drawn to scale.',
      ...(consistencyNote ? [consistencyNote] : []),
    ],
    executionTimeMs,
    {
      points: [
        { id: 'A', label: 'A', x: 250, y: baseY - height },
        { id: 'B', label: 'B', x: 100, y: baseY },
        { id: 'C', label: 'C', x: 400, y: baseY },
        { id: 'I', label: 'I', x: 250, y: incenterY },
        { id: 'D', label: 'D', x: 250, y: baseY },
      ],
      segments: [
        { id: 'AB', p1: 'A', p2: 'B' },
        { id: 'BC', p1: 'B', p2: 'C' },
        { id: 'CA', p1: 'C', p2: 'A' },
        { id: 'ID', p1: 'I', p2: 'D', isConstruction: true, lengthLabel: `r = ${radiusText}` },
      ],
      polygons: [{ id: 'ABC', points: ['A', 'B', 'C'], type: 'triangle', color: '#3B82F6', fillOpacity: 0.12 }],
      circles: [{ id: 'incircle', centerPointId: 'I', radius: diagramRadius, radiusPointId: 'D', color: '#22C55E' }],
      angles: [{ id: 'radius-perpendicular', p1: 'B', vertex: 'D', p2: 'I', label: '90°', isRightAngle: true }],
    },
    inconsistent
      ? ['Inradius relation', 'Maximum triangle area for fixed semiperimeter']
      : ['Inradius relation'],
    [
      {
        stepNumber: 1,
        statement: "Use the relation between a triangle's area, inradius, and semiperimeter.",
        reason: 'The area of a triangle equals its inradius multiplied by its semiperimeter.',
        theoremUsed: 'A = r × s',
        verified: false,
        latex: 'A = r s,\\quad r = \\frac{A}{s}',
      },
      {
        stepNumber: 2,
        statement: `Substitute A = ${areaText} and s = ${semiperimeterText}.`,
        reason: 'Replace area and semiperimeter with the given values.',
        theoremUsed: 'Substitution',
        verified: false,
        latex: `r = \\frac{${formatNumber(area)}${latexUnit}^2}{${formatNumber(semiperimeter)}${latexUnit}}`,
      },
      {
        stepNumber: 3,
        statement: `Divide ${formatNumber(area)} by ${formatNumber(semiperimeter)} to get r = ${radiusText}.`,
        reason: 'Evaluate the quotient A / s.',
        theoremUsed: 'Arithmetic',
        verified: false,
        latex: `r = \\frac{${formatNumber(area)}}{${formatNumber(semiperimeter)}} = ${radius}${latexUnit}`,
      },
      ...(consistencyNote ? [{
        stepNumber: 4,
        statement: 'Check whether the given area and semiperimeter can belong to a triangle.',
        reason: consistencyNote,
        theoremUsed: 'Maximum area for fixed semiperimeter',
        verified: false,
      }] : []),
    ],
  );
};

const solveTriangleArea = (text: string, executionTimeMs: number): GeometrySolution | null => {
  const requestsTriangleArea = /\b(triangle|triangular)\b/i.test(text) && /\barea\b/i.test(text);
  if (!requestsTriangleArea) return null;

  const base = namedDimension(text, 'base');
  const height = namedDimension(text, 'height');
  if (!base || !height) return null;
  if (base.value <= 0 || height.value <= 0) {
    throw new ProblemInputError('For a triangle area calculation, provide positive base and height values.');
  }
  if (base.unit && height.unit && base.unit !== height.unit) {
    throw new ProblemInputError('Use the same unit for the triangle base and height.');
  }

  const unit = base.unit || height.unit;
  const area = formatNumber((base.value * height.value) / 2);
  const areaUnit = unit ? ` ${unit}²` : '';
  const latexUnit = unit ? `\\,\\mathrm{${unit}}` : '';
  const latexAreaUnit = unit ? `${latexUnit}^2` : '';
  const baseText = `${formatNumber(base.value)}${unit ? ` ${unit}` : ''}`;
  const heightText = `${formatNumber(height.value)}${unit ? ` ${unit}` : ''}`;
  const points = [
    { id: 'A', label: 'A', x: 250, y: 55 },
    { id: 'B', label: 'B', x: 90, y: 335 },
    { id: 'C', label: 'C', x: 410, y: 335 },
    { id: 'D', label: 'D', x: 250, y: 335 },
  ];

  return createDeterministicSolution(
    text,
    'Triangle Area Calculation',
    'Find the area of the triangle.',
    `Area = ${area}${areaUnit}.`,
    `\\text{Area} = \\frac{${formatNumber(base.value)} \\times ${formatNumber(height.value)}}{2}${latexAreaUnit} = ${area}${latexAreaUnit}`,
    [`Base = ${baseText}`, `Height = ${heightText}`],
    executionTimeMs,
    {
      points,
      segments: [
        { id: 'AB', p1: 'A', p2: 'B' },
        { id: 'AC', p1: 'A', p2: 'C' },
        { id: 'BC', p1: 'B', p2: 'C', lengthLabel: baseText },
        { id: 'AD', p1: 'A', p2: 'D', isConstruction: true, style: 'dashed', lengthLabel: heightText },
      ],
      polygons: [{ id: 'ABC', points: ['A', 'B', 'C'], type: 'triangle', color: '#3B82F6', fillOpacity: 0.15 }],
      angles: [{ id: 'right-angle', p1: 'B', vertex: 'D', p2: 'A', label: '90 deg', isRightAngle: true }],
    },
    ['Triangle area formula'],
    [
      {
        stepNumber: 1,
        statement: 'Use the triangle area formula: area = (base x perpendicular height) / 2.',
        reason: 'A triangle has half the area of a rectangle with the same base and perpendicular height.',
        theoremUsed: 'Triangle area formula',
        verified: false,
        latex: 'A = \\frac{b \\times h}{2}',
      },
      {
        stepNumber: 2,
        statement: `Substitute base = ${baseText} and height = ${heightText}: area = (${formatNumber(base.value)} x ${formatNumber(height.value)}) / 2.`,
        reason: 'Replace the formula variables with the measurements given in the problem.',
        theoremUsed: 'Substitution',
        verified: false,
        latex: `A = \\frac{${formatNumber(base.value)} \\times ${formatNumber(height.value)}}{2}`,
      },
      {
        stepNumber: 3,
        statement: `Calculate: ${formatNumber(base.value)} x ${formatNumber(height.value)} = ${formatNumber(base.value * height.value)}; divide by 2 to get ${area}${areaUnit}.`,
        reason: 'Multiply the base and height, then take half of the product.',
        theoremUsed: 'Arithmetic',
        verified: false,
        latex: `A = \\frac{${formatNumber(base.value * height.value)}}{2} = ${area}${latexAreaUnit}`,
      },
    ],
  );
};

const solveTriangleDimensionFromArea = (text: string, executionTimeMs: number): GeometrySolution | null => {
  if (!/\b(triangle|triangular)\b/i.test(text) || !/\barea\b/i.test(text)) return null;

  const requestedDimension = text.match(
    /\b(?:find|calculate|compute|determine|solve(?:\s+for)?|work\s+out|what\s+is)\b[\s\S]{0,80}\b(height|altitude|base)\b/i,
  )?.[1]?.toLowerCase();
  if (requestedDimension !== 'height' && requestedDimension !== 'altitude' && requestedDimension !== 'base') {
    return null;
  }

  const area = namedArea(text);
  const base = namedDimension(text, 'base');
  const height = namedDimension(text, 'height');
  const missingDimension = requestedDimension === 'altitude' ? 'height' : requestedDimension;
  if (!area) return null;

  const knownDimension = missingDimension === 'height' ? base : height;
  if (!knownDimension || (missingDimension === 'height' ? height : base)) return null;
  if (area.value <= 0 || knownDimension.value <= 0) {
    throw new ProblemInputError('For a triangle area calculation, provide positive area and base or height values.');
  }
  if (area.unit && knownDimension.unit && area.unit !== knownDimension.unit) {
    throw new ProblemInputError('Use matching length units for the triangle area and its known base or height.');
  }

  const unit = knownDimension.unit || area.unit;
  const latexUnit = unit ? `\\,\\mathrm{${unit}}` : '';
  const areaText = `${formatNumber(area.value)}${unit ? ` ${unit}²` : ''}`;
  const knownText = `${formatNumber(knownDimension.value)}${unit ? ` ${unit}` : ''}`;
  const resultValue = formatNumber((2 * area.value) / knownDimension.value);
  const resultText = `${resultValue}${unit ? ` ${unit}` : ''}`;
  const variable = missingDimension === 'height' ? 'h' : 'b';
  const knownVariable = missingDimension === 'height' ? 'b' : 'h';
  const targetName = missingDimension === 'height' ? 'height' : 'base';
  const substitutionLatex = `${variable} = \\frac{2(${formatNumber(area.value)}${latexUnit}^2)}{${formatNumber(knownDimension.value)}${latexUnit}} = ${resultValue}${latexUnit}`;
  const baseValue = missingDimension === 'base' ? resultValue : formatNumber(knownDimension.value);
  const heightValue = missingDimension === 'height' ? resultValue : formatNumber(knownDimension.value);
  const baseText = `${baseValue}${unit ? ` ${unit}` : ''}`;
  const heightText = `${heightValue}${unit ? ` ${unit}` : ''}`;
  const diagramPoints = [
    { id: 'A', label: 'A', x: 250, y: 55 },
    { id: 'B', label: 'B', x: 90, y: 335 },
    { id: 'C', label: 'C', x: 410, y: 335 },
    { id: 'D', label: 'D', x: 250, y: 335 },
  ];
  const stepHighlights = { segments: [['B', 'C'], ['A', 'D']] as [string, string][] };

  return createDeterministicSolution(
    text,
    `Triangle ${targetName.charAt(0).toUpperCase()}${targetName.slice(1)} from Area`,
    `Find the triangle's ${targetName}.`,
    `${targetName.charAt(0).toUpperCase()}${targetName.slice(1)} = ${resultText}.`,
    `${variable} = ${resultValue}${latexUnit}`,
    [
      `Area = ${areaText}`,
      `${missingDimension === 'height' ? 'Base' : 'Height'} = ${knownText}`,
      'The diagram is illustrative and not drawn to scale.',
    ],
    executionTimeMs,
    {
      points: diagramPoints,
      segments: [
        { id: 'AB', p1: 'A', p2: 'B' },
        { id: 'AC', p1: 'A', p2: 'C' },
        { id: 'BC', p1: 'B', p2: 'C', lengthLabel: `base = ${baseText}` },
        { id: 'AD', p1: 'A', p2: 'D', isConstruction: true, style: 'dashed', lengthLabel: `height = ${heightText}` },
      ],
      polygons: [{ id: 'ABC', points: ['A', 'B', 'C'], type: 'triangle', color: '#3B82F6', fillOpacity: 0.15 }],
      angles: [{ id: 'right-angle', p1: 'B', vertex: 'D', p2: 'A', label: '90 deg', isRightAngle: true }],
    },
    ['Triangle area formula', 'Algebraic rearrangement'],
    [
      {
        stepNumber: 1,
        statement: 'Start with the triangle area formula.',
        reason: 'The area is half the product of the base and perpendicular height.',
        theoremUsed: 'Triangle area formula',
        verified: false,
        latex: 'A = \\frac{1}{2} b h',
        highlights: stepHighlights,
      },
      {
        stepNumber: 2,
        statement: `Rearrange the formula to isolate the ${targetName}: ${variable} = 2A / ${knownVariable}.`,
        reason: 'Multiply both sides by 2, then divide by the known dimension.',
        theoremUsed: 'Algebraic rearrangement',
        verified: false,
        latex: `${variable} = \\frac{2A}{${knownVariable}}`,
      },
      {
        stepNumber: 3,
        statement: `Substitute A = ${areaText} and ${knownVariable} = ${knownText}: ${targetName} = ${resultText}.`,
        reason: 'Use the given area and known triangle dimension in the rearranged formula.',
        theoremUsed: 'Substitution',
        verified: false,
        latex: substitutionLatex,
        highlights: stepHighlights,
      },
      {
        stepNumber: 4,
        statement: `Check the result in the original formula: (1/2) x ${baseText} x ${heightText} = ${areaText}.`,
        reason: 'Substituting the result back reproduces the given area.',
        theoremUsed: 'Substitution check',
        verified: false,
        latex: `A = \\frac{1}{2}(${baseValue}${latexUnit})(${heightValue}${latexUnit}) = ${formatNumber(area.value)}${latexUnit}^2`,
        highlights: stepHighlights,
      },
    ],
  );
};

const solveArithmetic = (text: string, executionTimeMs: number): GeometrySolution | null => {
  const expression = text
    .trim()
    .replace(/^(?:calculate|compute|evaluate|what\s+is|what's|find)\s+/i, '')
    .replace(/[?.!=]\s*$/, '')
    .replace(/[×]/g, '*')
    .replace(/[÷]/g, '/')
    .trim();
  const tokenMatches = expression.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/^]/g) || [];
  if (!tokenMatches.length || tokenMatches.join('').replace(/\s/g, '') !== expression.replace(/\s/g, '')) return null;

  const tokens = tokenMatches;
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const parseAdditive = (): number => {
    let value = parseMultiplicative();
    while (peek() === '+' || peek() === '-') {
      const operator = take();
      const right = parseMultiplicative();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };
  const parseMultiplicative = (): number => {
    let value = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const operator = take();
      const right = parseUnary();
      if (operator === '/' && right === 0) throw new ProblemInputError('Division by zero is undefined.');
      value = operator === '*' ? value * right : value / right;
    }
    return value;
  };
  const parseUnary = (): number => {
    if (peek() === '+') {
      take();
      return parseUnary();
    }
    if (peek() === '-') {
      take();
      return -parseUnary();
    }
    return parsePower();
  };
  const parsePower = (): number => {
    const left = parsePrimary();
    if (peek() === '^') {
      take();
      return left ** parseUnary();
    }
    return left;
  };
  const parsePrimary = (): number => {
    if (peek() === '(') {
      take();
      const value = parseAdditive();
      if (take() !== ')') throw new ProblemInputError('The calculation has unmatched parentheses.');
      return value;
    }
    const token = take();
    if (token === undefined || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
      throw new ProblemInputError('Enter a valid arithmetic expression.');
    }
    return Number(token);
  };

  let result: number;
  try {
    result = parseAdditive();
  } catch (error) {
    if (error instanceof ProblemInputError) throw error;
    return null;
  }
  if (index !== tokens.length) throw new ProblemInputError('Enter a valid arithmetic expression.');
  if (!Number.isFinite(result)) throw new ProblemInputError('The calculation result is outside the supported numeric range.');

  const formatted = formatNumber(result);
  return createDeterministicSolution(
    text,
    'Arithmetic Calculation',
    'Evaluate the arithmetic expression.',
    `Result = ${formatted}`,
    formatted,
    [],
    executionTimeMs,
    undefined,
    [],
    [{
      stepNumber: 1,
      statement: `Evaluate ${text.trim()} to get ${formatted}.`,
      reason: 'Apply the order of operations and simplify the expression.',
      theoremUsed: 'Arithmetic evaluation',
      verified: false,
      latex: `${text.trim()} = ${formatted}`,
    }],
  );
};

export function solveDeterministically(text: string, executionTimeMs: number): GeometrySolution | null {
  return solveTriangleInradius(text, executionTimeMs)
    ?? solveTriangleDimensionFromArea(text, executionTimeMs)
    ?? solveTriangleArea(text, executionTimeMs)
    ?? solveRectangle(text, executionTimeMs)
    ?? solveArithmetic(text, executionTimeMs);
}
