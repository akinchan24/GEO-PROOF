import { GeometrySolution, VerificationResult, VerificationStatus } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isBoundedString = (value: unknown, maximumLength = 20_000) =>
  typeof value === 'string' && value.length <= maximumLength;

const isNumberArray = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => Number.isFinite(item));

const isStringPairArray = (value: unknown) =>
  Array.isArray(value)
  && value.every((pair) =>
    Array.isArray(pair)
    && pair.length === 2
    && pair.every((item) => typeof item === 'string'));

const hasStringFields = (value: unknown, fields: string[]) =>
  isRecord(value) && fields.every((field) => typeof value[field] === 'string');

const isPolygon = (value: unknown) =>
  isRecord(value) && isStringArray(value.points);

const isCircle = (value: unknown) =>
  hasStringFields(value, ['id', 'centerPointId'])
  && isRecord(value)
  && Number.isFinite(value.radius);

const isAngle = (value: unknown) =>
  hasStringFields(value, ['id', 'p1', 'vertex', 'p2']);

const isProvider = (value: unknown) =>
  isRecord(value)
  && ['gemini', 'ollama', 'nvidia'].includes(String(value.name))
  && typeof value.model === 'string'
  && typeof value.label === 'string'
  && typeof value.providerDisplayName === 'string'
  && typeof value.modelDisplayName === 'string'
  && typeof value.fallbackUsed === 'boolean'
  && typeof value.visionSupported === 'boolean'
  && (value.fallbackReason === undefined || typeof value.fallbackReason === 'string');

const isRelationshipMarks = (value: unknown) => {
  if (!isRecord(value)) return false;
  const optionalList = (key: string, predicate: (item: unknown) => boolean) =>
    value[key] === undefined
    || (Array.isArray(value[key]) && value[key].length <= 2000 && value[key].every(predicate));

  return optionalList('midpoints', (midpoint) =>
    hasStringFields(midpoint, ['pointId', 'segmentP1', 'segmentP2']))
    && optionalList('perpendiculars', (perpendicular) =>
      hasStringFields(perpendicular, ['line1P1', 'line1P2', 'line2P1', 'line2P2']))
    && optionalList('parallels', (parallel) =>
      hasStringFields(parallel, ['line1P1', 'line1P2', 'line2P1', 'line2P2']))
    && optionalList('congruentSegments', (congruence) =>
      isRecord(congruence) && isStringPairArray(congruence.segments));
};

const verificationStatuses: VerificationStatus[] = [
  'AI_GENERATED',
  'CALCULATED',
  'VERIFYING',
  'VERIFIED',
  'VERIFICATION_FAILED',
  'VERIFICATION_UNAVAILABLE',
];
const completedVerificationStatuses: VerificationResult['status'][] = [
  'VERIFIED',
  'VERIFICATION_FAILED',
  'VERIFICATION_UNAVAILABLE',
];

const isProofStep = (value: unknown) => {
  if (
    !isRecord(value)
    || !Number.isFinite(value.stepNumber)
    || !isBoundedString(value.statement)
    || !isBoundedString(value.reason)
    || typeof value.verified !== 'boolean'
    || (value.theoremUsed !== undefined && !isBoundedString(value.theoremUsed))
    || (value.latex !== undefined && !isBoundedString(value.latex, 50_000))
    || (value.statementLatex !== undefined && !isBoundedString(value.statementLatex, 50_000))
  ) return false;

  if (value.highlights === undefined) return true;
  if (!isRecord(value.highlights)) return false;
  return ['points', 'angles', 'circles'].every((field) =>
    value.highlights[field] === undefined || isStringArray(value.highlights[field]))
    && ['segments', 'constructions'].every((field) =>
      value.highlights[field] === undefined || isStringPairArray(value.highlights[field]));
};

const isDiagram = (value: unknown) => {
  if (
    !isRecord(value)
    || !Array.isArray(value.points)
    || !value.points.every((point) =>
      isRecord(point)
      && typeof point.id === 'string'
      && typeof point.label === 'string'
      && Number.isFinite(point.x)
      && Number.isFinite(point.y))
    || !Array.isArray(value.segments)
    || value.points.length > 2000
    || value.segments.length > 4000
    || !value.segments.every((segment) =>
      isRecord(segment)
      && typeof segment.id === 'string'
      && typeof segment.p1 === 'string'
      && typeof segment.p2 === 'string')
  ) return false;

  const optionalList = (key: string, predicate: (item: unknown) => boolean) =>
    value[key] === undefined || (Array.isArray(value[key]) && value[key].every(predicate));

  return optionalList('polygons', (polygon) =>
      isPolygon(polygon))
    && optionalList('circles', isCircle)
    && optionalList('angles', isAngle)
    && (value.relationships === undefined || isRelationshipMarks(value.relationships));
};

const isMetrics = (value: unknown) =>
  isRecord(value)
  && (value.executionTimeMs === null || Number.isFinite(value.executionTimeMs))
  && (value.confidenceScore === null || Number.isFinite(value.confidenceScore))
  && (value.iterations === null || Number.isFinite(value.iterations))
  && typeof value.verifierGuarantee === 'string'
  && verificationStatuses.includes(value.verificationStatus as VerificationStatus)
  && ['preset', 'ai_generated', 'evaluation_engine', 'deterministic'].includes(String(value.source));

const isVerificationStepResult = (value: unknown) =>
  isRecord(value)
  && Number.isFinite(value.stepNumber)
  && completedVerificationStatuses.includes(value.status as VerificationResult['status'])
  && typeof value.rule === 'string'
  && typeof value.reason === 'string'
  && typeof value.proofStatement === 'string';

const isVerification = (value: unknown): value is VerificationResult =>
  isRecord(value)
  && completedVerificationStatuses.includes(value.status as VerificationResult['status'])
  && isNumberArray(value.verifiedSteps)
  && isNumberArray(value.failedSteps)
  && Number.isFinite(value.totalSteps)
  && typeof value.finalGoalEstablished === 'boolean'
  && Number.isFinite(value.verificationTimeMs)
  && Array.isArray(value.stepResults)
  && value.stepResults.every(isVerificationStepResult)
  && isStringArray(value.verificationErrors);

const isGeometrySolution = (value: unknown): value is GeometrySolution =>
  isRecord(value)
  && typeof value.id === 'string'
  && typeof value.title === 'string'
  && typeof value.rawInput === 'string'
  && typeof value.problemSummary === 'string'
  && isStringArray(value.knownInformation)
  && value.knownInformation.length <= 1000
  && value.knownInformation.every((item) => item.length <= 20_000)
  && typeof value.unknownGoal === 'string'
  && isStringArray(value.theoremsUsed)
  && value.theoremsUsed.length <= 1000
  && Array.isArray(value.proofSteps)
  && value.proofSteps.length <= 500
  && value.proofSteps.every(isProofStep)
  && typeof value.finalAnswer === 'string'
  && value.finalAnswer.length <= 20_000
  && typeof value.qed === 'boolean'
  && isMetrics(value.metrics)
  && isDiagram(value.diagram)
  && (value.provider === undefined || isProvider(value.provider))
  && (value.verification === undefined || isVerification(value.verification));

export function parseGeometrySolution(value: unknown): GeometrySolution {
  if (!isRecord(value)) {
    throw new Error('The server returned an invalid geometry solution. Please try again.');
  }

  const normalized = { ...value };
  if (
    isRecord(value.metrics)
    && value.metrics.verificationStatus === 'AI_GENERATED'
    && isRecord(value.verification)
    && isNumberArray(value.verification.verifiedSteps)
    && value.verification.verifiedSteps.length === 0
    && isNumberArray(value.verification.failedSteps)
    && value.verification.failedSteps.length === 0
    && isStringArray(value.verification.verificationErrors)
    && value.verification.verificationErrors.length === 0
    && value.verification.stepResults === undefined
  ) {
    normalized.verification = undefined;
  }

  if (!isGeometrySolution(normalized)) {
    throw new Error('The server returned an incomplete geometry solution. Please try again.');
  }

  return normalized;
}

export function parseVerificationResult(value: unknown) {
  if (!isVerification(value)) {
    throw new Error(
      isRecord(value) && typeof value.error === 'string'
        ? value.error
        : 'The server returned an invalid verification result.',
    );
  }
  return value;
}
