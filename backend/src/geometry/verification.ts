import type { GeometrySolution, VerificationResult, VerificationStepResult } from '../../../shared/types';

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

const containsAny = (value: string, terms: string[]) =>
  terms.some((term) => value.toLowerCase().includes(term));

const verifyMidpoint = (solution: GeometrySolution, step: GeometrySolution['proofSteps'][number]): VerificationStepResult => {
  const relationship = solution.diagram.relationships?.midpoints?.find((item) =>
    step.statement.toLowerCase().includes(item.pointId.toLowerCase())
    && step.statement.toLowerCase().includes(item.segmentP1.toLowerCase())
    && step.statement.toLowerCase().includes(item.segmentP2.toLowerCase()),
  );
  const statement = normalize(step.statement);
  const equalityPresent = relationship
    ? statement.includes(normalize(`${relationship.segmentP1}${relationship.pointId}`))
      && statement.includes(normalize(`${relationship.pointId}${relationship.segmentP2}`))
    : false;

  if (!relationship || !equalityPresent) {
    return {
      stepNumber: step.stepNumber,
      status: 'VERIFICATION_FAILED',
      rule: 'Definition of Midpoint',
      proofStatement: step.statement,
      reason: 'The midpoint relationship in the diagram does not support the stated segment equality.',
      error: 'The required midpoint relation could not be established from the structured diagram.',
    };
  }

  return {
    stepNumber: step.stepNumber,
    status: 'VERIFIED',
    rule: 'Definition of Midpoint',
    given: `${relationship.pointId} is the midpoint of ${relationship.segmentP1}${relationship.segmentP2}.`,
    requiredConsequence: `${relationship.segmentP1}${relationship.pointId} = ${relationship.pointId}${relationship.segmentP2}.`,
    proofStatement: step.statement,
    reason: 'The structured diagram contains the declared midpoint, and the proof states the required equal subsegments.',
  };
};

const verifyPerpendicular = (solution: GeometrySolution, step: GeometrySolution['proofSteps'][number]): VerificationStepResult => {
  const relationship = solution.diagram.relationships?.perpendiculars?.find((item) =>
    step.statement.toLowerCase().includes(item.line1P1.toLowerCase())
    && step.statement.toLowerCase().includes(item.line1P2.toLowerCase())
    && step.statement.toLowerCase().includes(item.line2P1.toLowerCase())
    && step.statement.toLowerCase().includes(item.line2P2.toLowerCase()),
  );
  if (!relationship) {
    return {
      stepNumber: step.stepNumber,
      status: 'VERIFICATION_FAILED',
      rule: 'Perpendicular Relation',
      proofStatement: step.statement,
      reason: 'The claimed perpendicular relation is not present in the structured diagram.',
      error: 'No matching perpendicular relationship was found.',
    };
  }
  return {
    stepNumber: step.stepNumber,
    status: 'VERIFIED',
    rule: 'Perpendicular Relation',
    requiredConsequence: `${relationship.line1P1}${relationship.line1P2} is perpendicular to ${relationship.line2P1}${relationship.line2P2}.`,
    proofStatement: step.statement,
    reason: 'The structured diagram contains the same perpendicular relationship stated by the proof.',
  };
};

const verifyGiven = (solution: GeometrySolution, step: GeometrySolution['proofSteps'][number]): VerificationStepResult => {
  const matches = solution.knownInformation.some((given) =>
    normalize(step.statement).includes(normalize(given))
    || normalize(given).includes(normalize(step.statement)),
  );
  return {
    stepNumber: step.stepNumber,
    status: matches ? 'VERIFIED' : 'VERIFICATION_FAILED',
    rule: 'Given Information',
    given: matches ? step.statement : undefined,
    proofStatement: step.statement,
    reason: matches ? 'The proof restates supplied problem information.' : 'The statement does not match supplied problem information.',
    error: matches ? undefined : 'No matching given statement was found.',
  };
};

export function verifyGeometrySolution(solution: GeometrySolution): VerificationResult {
  const startedAt = Date.now();
  const stepResults: VerificationStepResult[] = [];

  for (const step of solution.proofSteps) {
    const theorem = `${step.theoremUsed || ''} ${step.reason}`.toLowerCase();
    if (containsAny(theorem, ['midpoint'])) {
      stepResults.push(verifyMidpoint(solution, step));
    } else if (containsAny(theorem, ['perpendicular'])) {
      stepResults.push(verifyPerpendicular(solution, step));
    } else if (containsAny(theorem, ['given', 'definition'])) {
      stepResults.push(verifyGiven(solution, step));
    } else {
      stepResults.push({
        stepNumber: step.stepNumber,
        status: 'VERIFICATION_UNAVAILABLE',
        rule: step.theoremUsed || step.reason || 'Unsupported rule',
        proofStatement: step.statement,
        reason: 'This theorem or rule is not supported by the independent verifier.',
        error: 'Independent verification is not currently supported for this rule.',
      });
    }
  }

  const verifiedSteps = stepResults.filter((step) => step.status === 'VERIFIED').map((step) => step.stepNumber);
  const failedSteps = stepResults.filter((step) => step.status === 'VERIFICATION_FAILED').map((step) => step.stepNumber);
  const unavailable = stepResults.some((step) => step.status === 'VERIFICATION_UNAVAILABLE');
  const finalGoalEstablished = stepResults.length > 0
    && !unavailable
    && failedSteps.length === 0
    && normalize(solution.proofSteps.at(-1)?.statement || '').includes(normalize(solution.unknownGoal));

  const status = unavailable
    ? 'VERIFICATION_UNAVAILABLE'
    : failedSteps.length > 0 || !finalGoalEstablished
      ? 'VERIFICATION_FAILED'
      : 'VERIFIED';

  return {
    status,
    verifiedSteps,
    failedSteps,
    totalSteps: solution.proofSteps.length,
    finalGoalEstablished,
    verificationTimeMs: Date.now() - startedAt,
    stepResults,
    verificationErrors: stepResults.filter((step) => step.error).map((step) => step.error as string),
  };
}
