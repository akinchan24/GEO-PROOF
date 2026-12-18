/**
 * GeoProof Type Definitions
 */

export interface Point2D {
  id: string; // e.g. "A", "B", "C", "D", "O"
  label: string;
  x: number; // Normalized coordinate or canvas coord
  y: number;
  color?: string;
  highlighted?: boolean;
}

export interface LineSegment {
  id: string;
  p1: string; // Point ID
  p2: string; // Point ID
  isConstruction?: boolean;
  style?: 'solid' | 'dashed' | 'dotted';
  color?: string;
  lengthLabel?: string;
  highlighted?: boolean;
}

export interface PolygonData {
  id: string;
  points: string[]; // e.g. ["A", "B", "C"]
  type?: 'triangle' | 'quadrilateral' | 'polygon';
  color?: string;
  fillOpacity?: number;
}

export interface CircleData {
  id: string;
  centerPointId: string;
  radius: number;
  radiusPointId?: string;
  color?: string;
  style?: 'solid' | 'dashed';
  highlighted?: boolean;
}

export interface AngleData {
  id: string;
  p1: string; // Point on ray 1
  vertex: string; // Vertex point
  p2: string; // Point on ray 2
  valueDegree?: number;
  label?: string;
  isRightAngle?: boolean;
  color?: string;
  highlighted?: boolean;
}

export interface RelationshipMarks {
  midpoints?: { pointId: string; segmentP1: string; segmentP2: string }[];
  perpendiculars?: { line1P1: string; line1P2: string; line2P1: string; line2P2: string; intersectionPointId?: string }[];
  parallels?: { line1P1: string; line1P2: string; line2P1: string; line2P2: string }[];
  congruentSegments?: { segments: [string, string][]; tickCount?: number }[];
  congruentAngles?: { anglePairs: [string, string][]; arcCount?: number }[];
}

export interface GeometryDiagram {
  points: Point2D[];
  segments: LineSegment[];
  polygons?: PolygonData[];
  circles?: CircleData[];
  angles?: AngleData[];
  relationships?: RelationshipMarks;
  bounds?: { xMin: number; xMax: number; yMin: number; yMax: number };
}

export interface ProofStep {
  stepNumber: number;
  statement: string;
  reason: string;
  theoremUsed?: string;
  verified: boolean;
  latex?: string;
  statementLatex?: string;
  highlights?: {
    points?: string[];
    segments?: [string, string][];
    angles?: string[]; // e.g. "ABC"
    circles?: string[];
    constructions?: [string, string][];
  };
}

export type VerificationStatus =
  | 'AI_GENERATED'
  | 'CALCULATED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'VERIFICATION_FAILED'
  | 'VERIFICATION_UNAVAILABLE'
;

export interface VerificationStepResult {
  stepNumber: number;
  status: Exclude<VerificationStatus, 'AI_GENERATED' | 'VERIFYING'>;
  rule: string;
  reason: string;
  given?: string;
  requiredConsequence?: string;
  proofStatement: string;
  error?: string;
}

export interface VerificationResult {
  status: Exclude<VerificationStatus, 'AI_GENERATED' | 'CALCULATED' | 'VERIFYING'>;
  verifiedSteps: number[];
  failedSteps: number[];
  totalSteps: number;
  finalGoalEstablished: boolean;
  verificationTimeMs: number;
  stepResults: VerificationStepResult[];
  verificationErrors: string[];
}

export interface GeometrySolution {
  id: string;
  title: string;
  rawInput: string;
  problemSummary: string;
  knownInformation: string[];
  unknownGoal: string;
  theoremsUsed: string[];
  proofSteps: ProofStep[];
  finalAnswer: string;
  finalAnswerLatex?: string;
  qed: boolean;
  metrics: {
    executionTimeMs: number | null;
    confidenceScore: number | null; // Only populated by a measured evaluation engine.
    iterations: number | null; // Only populated by a measured evaluation engine.
    verifierGuarantee: string;
    verificationStatus: VerificationStatus;
    source: 'preset' | 'ai_generated' | 'evaluation_engine' | 'deterministic';
  };
  verification?: VerificationResult;
  diagram: GeometryDiagram;
  formalGeoJson?: Record<string, any>;
  provider?: {
    name: 'gemini' | 'ollama' | 'nvidia';
    model: string;
    label: string;
    providerDisplayName: string;
    modelDisplayName: string;
    fallbackUsed: boolean;
    fallbackReason?: string;
    visionSupported: boolean;
  };
}
