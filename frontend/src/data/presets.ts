import { GeometrySolution } from '../../../shared/types';

export const PRESET_PROBLEMS: GeometrySolution[] = [
  {
    id: 'apollonius-theorem',
    title: 'Apollonius Theorem (Median in Triangle)',
    rawInput: 'In triangle ABC, D is the midpoint of BC. Prove that AB² + AC² = 2(AD² + BD²).',
    problemSummary: 'Prove Apollonius Theorem relating the lengths of the sides of triangle ABC and its median AD.',
    knownInformation: [
      'Triangle ABC with vertices A, B, C',
      'D is the midpoint of side BC (BD = DC)',
      'AD is the median from vertex A to side BC'
    ],
    unknownGoal: 'Prove AB² + AC² = 2(AD² + BD²)',
    theoremsUsed: ['Law of Cosines', 'Midpoint Relation', 'Supplementary Angle Identity'],
    proofSteps: [
      {
        stepNumber: 1,
        statement: 'Since D is the midpoint of BC, we have BD = DC = a / 2.',
        reason: 'Definition of Midpoint',
        theoremUsed: 'Midpoint Axiom',
        verified: false,
        latex: 'BD = DC = \\frac{1}{2} BC',
        highlights: {
          points: ['B', 'D', 'C'],
          segments: [['B', 'D'], ['D', 'C']]
        }
      },
      {
        stepNumber: 2,
        statement: 'Apply the Law of Cosines in △ABD for angle ∠ADB: AB² = AD² + BD² - 2(AD)(BD) cos(∠ADB).',
        reason: 'Law of Cosines in △ABD',
        theoremUsed: 'Law of Cosines',
        verified: false,
        latex: 'AB^2 = AD^2 + BD^2 - 2 \\cdot AD \\cdot BD \\cos(\\angle ADB)',
        highlights: {
          points: ['A', 'B', 'D'],
          segments: [['A', 'B'], ['A', 'D'], ['B', 'D']],
          angles: ['ADB']
        }
      },
      {
        stepNumber: 3,
        statement: 'Apply the Law of Cosines in △ADC for angle ∠ADC: AC² = AD² + DC² - 2(AD)(DC) cos(∠ADC).',
        reason: 'Law of Cosines in △ADC',
        theoremUsed: 'Law of Cosines',
        verified: false,
        latex: 'AC^2 = AD^2 + DC^2 - 2 \\cdot AD \\cdot DC \\cos(\\angle ADC)',
        highlights: {
          points: ['A', 'D', 'C'],
          segments: [['A', 'C'], ['A', 'D'], ['D', 'C']],
          angles: ['ADC']
        }
      },
      {
        stepNumber: 4,
        statement: 'Since ∠ADB and ∠ADC form a linear pair on line BC, ∠ADC = 180° - ∠ADB, so cos(∠ADC) = -cos(∠ADB). Also DC = BD.',
        reason: 'Supplementary Angles & Midpoint Equality',
        theoremUsed: 'Linear Pair Theorem',
        verified: false,
        latex: '\\cos(\\angle ADC) = -\\cos(\\angle ADB)',
        highlights: {
          points: ['B', 'D', 'C'],
          angles: ['ADB', 'ADC']
        }
      },
      {
        stepNumber: 5,
        statement: 'Substituting DC = BD and cos(∠ADC) = -cos(∠ADB) into AC² gives: AC² = AD² + BD² + 2(AD)(BD) cos(∠ADB).',
        reason: 'Algebraic Substitution',
        theoremUsed: 'Trigonometric Identity',
        verified: false,
        latex: 'AC^2 = AD^2 + BD^2 + 2 \\cdot AD \\cdot BD \\cos(\\angle ADB)',
        highlights: {
          segments: [['A', 'C'], ['A', 'D'], ['B', 'D']]
        }
      },
      {
        stepNumber: 6,
        statement: 'Adding the equations for AB² and AC² cancels out the cross-product terms: AB² + AC² = 2(AD² + BD²).',
        reason: 'Summing Equations',
        theoremUsed: 'Symbolic Algebraic Elimination',
        verified: false,
        latex: 'AB^2 + AC^2 = 2(AD^2 + BD^2)',
        highlights: {
          points: ['A', 'B', 'C', 'D'],
          segments: [['A', 'B'], ['A', 'C'], ['A', 'D'], ['B', 'D'], ['D', 'C']]
        }
      }
    ],
    finalAnswer: 'The median identity is proven.',
    finalAnswerLatex: 'AB^2 + AC^2 = 2(AD^2 + BD^2)',
    qed: true,
    metrics: {
      executionTimeMs: null,
      confidenceScore: null,
      iterations: null,
      verifierGuarantee: 'Preset proof is AI-authored and pending independent verification.',
      verificationStatus: 'AI_GENERATED',
      source: 'preset'
    },
    diagram: {
      points: [
        { id: 'A', label: 'A', x: 250, y: 80 },
        { id: 'B', label: 'B', x: 100, y: 320 },
        { id: 'C', label: 'C', x: 400, y: 320 },
        { id: 'D', label: 'D', x: 250, y: 320 }
      ],
      segments: [
        { id: 'AB', p1: 'A', p2: 'B', lengthLabel: 'c' },
        { id: 'BC', p1: 'B', p2: 'C', lengthLabel: 'a' },
        { id: 'AC', p1: 'A', p2: 'C', lengthLabel: 'b' },
        { id: 'AD', p1: 'A', p2: 'D', isConstruction: true, style: 'dashed', color: '#3B82F6', lengthLabel: 'm_a' }
      ],
      polygons: [
        { id: 'ABC', points: ['A', 'B', 'C'], color: '#1F2937' }
      ],
      angles: [
        { id: 'ang1', p1: 'A', vertex: 'D', p2: 'B', label: '∠ADB' },
        { id: 'ang2', p1: 'A', vertex: 'D', p2: 'C', label: '∠ADC' }
      ],
      relationships: {
        midpoints: [{ pointId: 'D', segmentP1: 'B', segmentP2: 'C' }],
        congruentSegments: [{ segments: [['B', 'D'], ['D', 'C']], tickCount: 1 }]
      }
    },
    formalGeoJson: {
      problem_id: "apollonius_theorem",
      construction_cd: ["Triangle(A,B,C)", "Midpoint(D,B,C)", "Segment(A,D)"],
      goal: "Equal(Add(Square(Length(A,B)), Square(Length(A,C))), Mul(2, Add(Square(Length(A,D)), Square(Length(B,D)))))",
      verifier_status: "unverified"
    }
  },

  {
    id: 'pythagorean-theorem',
    title: 'Pythagorean Theorem (Right Triangle)',
    rawInput: 'In triangle ABC with right angle ∠C = 90°, prove that AC² + BC² = AB².',
    problemSummary: 'Formal proof of the Pythagorean Theorem using perpendicular altitude construction from C to AB.',
    knownInformation: [
      'Triangle ABC with right angle at vertex C (∠ACB = 90°)',
      'Side AC = b, Side BC = a, Hypotenuse AB = c',
      'Construct altitude CD ⟂ AB'
    ],
    unknownGoal: 'Prove AC² + BC² = AB²',
    theoremsUsed: ['Right Angle Altitude Theorem', 'Triangle Similarity (AA)', 'Geometric Means'],
    proofSteps: [
      {
        stepNumber: 1,
        statement: 'Construct perpendicular segment CD from right-angle vertex C to hypotenuse AB at D.',
        reason: 'Auxiliary Construction',
        theoremUsed: 'Perpendicular Construction Axiom',
        verified: false,
        latex: 'CD \\perp AB, D \\in AB',
        highlights: {
          points: ['C', 'D'],
          segments: [['C', 'D']],
          constructions: [['C', 'D']]
        }
      },
      {
        stepNumber: 2,
        statement: '△ADC is similar to △ACB by Angle-Angle similarity (∠ADC = ∠ACB = 90°, ∠A is shared).',
        reason: 'AA Similarity Criterion',
        theoremUsed: 'Similar Triangles Theorem',
        verified: false,
        latex: '\\triangle ADC \\sim \\triangle ACB',
        highlights: {
          points: ['A', 'D', 'C', 'B'],
          angles: ['ADC', 'ACB']
        }
      },
      {
        stepNumber: 3,
        statement: 'From △ADC ~ △ACB, the ratio of corresponding sides yields AC / AB = AD / AC ⟹ AC² = AB · AD.',
        reason: 'Corresponding Sides Ratio',
        theoremUsed: 'Geometric Mean Theorem',
        verified: false,
        latex: 'AC^2 = AB \\cdot AD',
        highlights: {
          segments: [['A', 'C'], ['A', 'B'], ['A', 'D']]
        }
      },
      {
        stepNumber: 4,
        statement: 'Similarly, △BDC ~ △BCA (∠BDC = ∠BCA = 90°, ∠B is shared), giving BC / AB = BD / BC ⟹ BC² = AB · BD.',
        reason: 'AA Similarity Criterion in △BDC',
        theoremUsed: 'Geometric Mean Theorem',
        verified: false,
        latex: 'BC^2 = AB \\cdot BD',
        highlights: {
          segments: [['B', 'C'], ['A', 'B'], ['B', 'D']]
        }
      },
      {
        stepNumber: 5,
        statement: 'Adding AC² and BC² gives AC² + BC² = AB · AD + AB · BD = AB · (AD + BD). Since AD + BD = AB, AC² + BC² = AB².',
        reason: 'Segment Addition & Algebraic Factoring',
        theoremUsed: 'Segment Addition Postulate',
        verified: false,
        latex: 'AC^2 + BC^2 = AB \\cdot (AD + BD) = AB^2',
        highlights: {
          points: ['A', 'B', 'C', 'D'],
          segments: [['A', 'C'], ['B', 'C'], ['A', 'B']]
        }
      }
    ],
    finalAnswer: 'The Pythagorean identity is proven.',
    finalAnswerLatex: 'AC^2 + BC^2 = AB^2',
    qed: true,
    metrics: {
      executionTimeMs: null,
      confidenceScore: null,
      iterations: null,
      verifierGuarantee: 'Preset proof is AI-authored and pending independent verification.',
      verificationStatus: 'AI_GENERATED',
      source: 'preset'
    },
    diagram: {
      points: [
        { id: 'C', label: 'C', x: 120, y: 100 },
        { id: 'A', label: 'A', x: 120, y: 320 },
        { id: 'B', label: 'B', x: 420, y: 320 },
        { id: 'D', label: 'D', x: 184, y: 320 }
      ],
      segments: [
        { id: 'AC', p1: 'A', p2: 'C', lengthLabel: 'b' },
        { id: 'BC', p1: 'C', p2: 'B', lengthLabel: 'a' },
        { id: 'AB', p1: 'A', p2: 'B', lengthLabel: 'c' },
        { id: 'CD', p1: 'C', p2: 'D', isConstruction: true, style: 'dashed', color: '#3B82F6', lengthLabel: 'h' }
      ],
      polygons: [
        { id: 'ABC', points: ['A', 'C', 'B'], color: '#1F2937' }
      ],
      angles: [
        { id: 'angC', p1: 'A', vertex: 'C', p2: 'B', isRightAngle: true, label: '90°' },
        { id: 'angD', p1: 'C', vertex: 'D', p2: 'B', isRightAngle: true, label: '90°' }
      ],
      relationships: {
        perpendiculars: [
          { line1P1: 'A', line1P2: 'C', line2P1: 'C', line2P2: 'B' },
          { line1P1: 'C', line1P2: 'D', line2P1: 'A', line2P2: 'B', intersectionPointId: 'D' }
        ]
      }
    },
    formalGeoJson: {
      problem_id: "pythagorean_theorem",
      construction_cd: ["RightTriangle(C,A,B)", "PerpendicularAltitude(C,D,A,B)"],
      goal: "Equal(Add(Square(Length(A,C)), Square(Length(B,C))), Square(Length(A,B)))",
      verifier_status: "unverified"
    }
  },

  {
    id: 'inscribed-angle-theorem',
    title: 'Inscribed Angle Theorem (Circle Geometry)',
    rawInput: 'In circle with center O, inscribed angle ∠ACB subtends arc AB. Prove that central angle ∠AOB = 2 × ∠ACB.',
    problemSummary: 'Prove that an angle inscribed in a circle is half of the central angle that subtends the same arc.',
    knownInformation: [
      'Circle centered at point O',
      'Points A, B, C lie on the circle (OA = OB = OC = r)',
      '∠ACB is an inscribed angle subtending arc AB',
      '∠AOB is the central angle subtending arc AB'
    ],
    unknownGoal: 'Prove ∠AOB = 2 × ∠ACB',
    theoremsUsed: ['Isosceles Triangle Base Angle Theorem', 'Exterior Angle Theorem', 'Angle Addition Postulate'],
    proofSteps: [
      {
        stepNumber: 1,
        statement: 'Construct diameter line segment CO through center O extending to point D on the opposite arc.',
        reason: 'Auxiliary Construction',
        theoremUsed: 'Circle Diameter Construction',
        verified: false,
        latex: 'Construct \\text{ ray } CO \\text{ intersecting circle at } D',
        highlights: {
          points: ['C', 'O', 'D'],
          segments: [['C', 'O'], ['O', 'D']],
          constructions: [['C', 'D']]
        }
      },
      {
        stepNumber: 2,
        statement: 'In △AOC, OA = OC = radius r, so △AOC is isosceles with base angles ∠OAC = ∠OCA.',
        reason: 'Radii of Same Circle',
        theoremUsed: 'Isosceles Triangle Theorem',
        verified: false,
        latex: 'OA = OC = r \\implies \\angle OAC = \\angle OCA',
        highlights: {
          points: ['A', 'O', 'C'],
          segments: [['O', 'A'], ['O', 'C']]
        }
      },
      {
        stepNumber: 3,
        statement: 'Exterior angle ∠AOD to △AOC equals sum of remote interior angles: ∠AOD = ∠OAC + ∠OCA = 2 × ∠OCA.',
        reason: 'Exterior Angle Theorem',
        theoremUsed: 'Exterior Angle Theorem',
        verified: false,
        latex: '\\angle AOD = 2 \\angle OCA',
        highlights: {
          points: ['A', 'O', 'D'],
          angles: ['AOD', 'OCA']
        }
      },
      {
        stepNumber: 4,
        statement: 'Similarly in isosceles △BOC (OB = OC = r), exterior angle ∠BOD = 2 × ∠OCB.',
        reason: 'Isosceles & Exterior Angle Theorem in △BOC',
        theoremUsed: 'Exterior Angle Theorem',
        verified: false,
        latex: '\\angle BOD = 2 \\angle OCB',
        highlights: {
          points: ['B', 'O', 'D'],
          angles: ['BOD', 'OCB']
        }
      },
      {
        stepNumber: 5,
        statement: 'Adding the two exterior angles: ∠AOB = ∠AOD + ∠BOD = 2(∠OCA + ∠OCB) = 2 × ∠ACB.',
        reason: 'Angle Addition Postulate',
        theoremUsed: 'Angle Addition Postulate',
        verified: false,
        latex: '\\angle AOB = 2 \\cdot \\angle ACB',
        highlights: {
          points: ['A', 'O', 'B', 'C'],
          angles: ['AOB', 'ACB']
        }
      }
    ],
    finalAnswer: 'The central angle is twice the inscribed angle.',
    finalAnswerLatex: '\\angle AOB = 2 \\cdot \\angle ACB',
    qed: true,
    metrics: {
      executionTimeMs: null,
      confidenceScore: null,
      iterations: null,
      verifierGuarantee: 'Preset proof is AI-authored and pending independent verification.',
      verificationStatus: 'AI_GENERATED',
      source: 'preset'
    },
    diagram: {
      points: [
        { id: 'O', label: 'O', x: 250, y: 220, color: '#3B82F6' },
        { id: 'A', label: 'A', x: 130, y: 270 },
        { id: 'B', label: 'B', x: 370, y: 270 },
        { id: 'C', label: 'C', x: 210, y: 80 },
        { id: 'D', label: 'D', x: 280, y: 350 }
      ],
      segments: [
        { id: 'CA', p1: 'C', p2: 'A' },
        { id: 'CB', p1: 'C', p2: 'B' },
        { id: 'OA', p1: 'O', p2: 'A', style: 'solid', color: '#22C55E' },
        { id: 'OB', p1: 'O', p2: 'B', style: 'solid', color: '#22C55E' },
        { id: 'OC', p1: 'O', p2: 'C', isConstruction: true, style: 'dashed', color: '#3B82F6' },
        { id: 'OD', p1: 'O', p2: 'D', isConstruction: true, style: 'dashed', color: '#3B82F6' }
      ],
      circles: [
        { id: 'circle1', centerPointId: 'O', radius: 140, color: '#374151' }
      ],
      angles: [
        { id: 'angACB', p1: 'A', vertex: 'C', p2: 'B', label: '∠ACB' },
        { id: 'angAOB', p1: 'A', vertex: 'O', p2: 'B', label: '∠AOB' }
      ],
      relationships: {
        congruentSegments: [{ segments: [['O', 'A'], ['O', 'B']], tickCount: 1 }]
      }
    },
    formalGeoJson: {
      problem_id: "inscribed_angle_theorem",
      construction_cd: ["Circle(O,r)", "OnCircle(A,B,C)", "InscribedAngle(A,C,B)", "CentralAngle(A,O,B)"],
      goal: "Equal(Angle(A,O,B), Mul(2, Angle(A,C,B)))",
      verifier_status: "unverified"
    }
  },

  {
    id: 'midpoint-theorem',
    title: 'Triangle Midpoint Theorem',
    rawInput: 'In triangle ABC, D is midpoint of AB and E is midpoint of AC. Prove DE ∥ BC and DE = 0.5 × BC.',
    problemSummary: 'Prove that the segment joining midpoints of two sides of a triangle is parallel to third side and half its length.',
    knownInformation: [
      'Triangle ABC',
      'D is midpoint of AB (AD = DB)',
      'E is midpoint of AC (AE = EC)'
    ],
    unknownGoal: 'Prove DE ∥ BC and DE = 0.5 × BC',
    theoremsUsed: ['Side-Angle-Side Similarity (SAS)', 'Ratio of Similar Triangles', 'Corresponding Angles Converse'],
    proofSteps: [
      {
        stepNumber: 1,
        statement: 'Consider △ADE and △ABC. Angle ∠A is common to both triangles.',
        reason: 'Shared Angle Reflexive Property',
        theoremUsed: 'Reflexive Property',
        verified: false,
        latex: '\\angle DAE = \\angle BAC',
        highlights: {
          points: ['A', 'D', 'E'],
          angles: ['DAE']
        }
      },
      {
        stepNumber: 2,
        statement: 'Since D is midpoint of AB, AD / AB = 1/2. Since E is midpoint of AC, AE / AC = 1/2.',
        reason: 'Definition of Midpoints',
        theoremUsed: 'Midpoint Ratio Axiom',
        verified: false,
        latex: '\\frac{AD}{AB} = \\frac{AE}{AC} = \\frac{1}{2}',
        highlights: {
          points: ['A', 'D', 'B', 'E', 'C'],
          segments: [['A', 'D'], ['D', 'B'], ['A', 'E'], ['E', 'C']]
        }
      },
      {
        stepNumber: 3,
        statement: 'By SAS similarity criterion with equal side ratios and included angle ∠A, △ADE ~ △ABC.',
        reason: 'SAS Similarity Theorem',
        theoremUsed: 'SAS Similarity',
        verified: false,
        latex: '\\triangle ADE \\sim \\triangle ABC',
        highlights: {
          points: ['A', 'D', 'E', 'B', 'C']
        }
      },
      {
        stepNumber: 4,
        statement: 'From similarity, ratio of remaining sides is DE / BC = AD / AB = 1/2 ⟹ DE = 0.5 × BC.',
        reason: 'Ratio of Corresponding Sides',
        theoremUsed: 'Similar Triangles Side Property',
        verified: false,
        latex: 'DE = \\frac{1}{2} BC',
        highlights: {
          segments: [['D', 'E'], ['B', 'C']]
        }
      },
      {
        stepNumber: 5,
        statement: 'Also from similarity, ∠ADE = ∠ABC. Since these corresponding angles on transversal AB are equal, DE ∥ BC.',
        reason: 'Corresponding Angles Converse',
        theoremUsed: 'Parallel Lines Postulate',
        verified: false,
        latex: '\\angle ADE = \\angle ABC \\implies DE \\parallel BC',
        highlights: {
          points: ['A', 'D', 'E', 'B', 'C'],
          segments: [['D', 'E'], ['B', 'C']],
          angles: ['ADE', 'ABC']
        }
      }
    ],
    finalAnswer: 'The midsegment is parallel to BC and has half its length.',
    finalAnswerLatex: 'DE \\parallel BC, \\qquad DE = \\frac{1}{2}BC',
    qed: true,
    metrics: {
      executionTimeMs: null,
      confidenceScore: null,
      iterations: null,
      verifierGuarantee: 'Preset proof is AI-authored and pending independent verification.',
      verificationStatus: 'AI_GENERATED',
      source: 'preset'
    },
    diagram: {
      points: [
        { id: 'A', label: 'A', x: 250, y: 70 },
        { id: 'B', label: 'B', x: 80, y: 320 },
        { id: 'C', label: 'C', x: 420, y: 320 },
        { id: 'D', label: 'D', x: 165, y: 195 },
        { id: 'E', label: 'E', x: 335, y: 195 }
      ],
      segments: [
        { id: 'AB', p1: 'A', p2: 'B' },
        { id: 'BC', p1: 'B', p2: 'C' },
        { id: 'AC', p1: 'A', p2: 'C' },
        { id: 'DE', p1: 'D', p2: 'E', style: 'solid', color: '#22C55E', lengthLabel: '0.5a' }
      ],
      polygons: [
        { id: 'ABC', points: ['A', 'B', 'C'], color: '#1F2937' },
        { id: 'ADE', points: ['A', 'D', 'E'], color: '#374151', fillOpacity: 0.15 }
      ],
      relationships: {
        midpoints: [
          { pointId: 'D', segmentP1: 'A', segmentP2: 'B' },
          { pointId: 'E', segmentP1: 'A', segmentP2: 'C' }
        ],
        parallels: [{ line1P1: 'D', line1P2: 'E', line2P1: 'B', line2P2: 'C' }],
        congruentSegments: [
          { segments: [['A', 'D'], ['D', 'B']], tickCount: 1 },
          { segments: [['A', 'E'], ['E', 'C']], tickCount: 2 }
        ]
      }
    },
    formalGeoJson: {
      problem_id: "triangle_midpoint_theorem",
      construction_cd: ["Triangle(A,B,C)", "Midpoint(D,A,B)", "Midpoint(E,A,C)"],
      goal: "And(Parallel(D,E,B,C), Equal(Length(D,E), Mul(0.5, Length(B,C))))",
      verifier_status: "unverified"
    }
  }
];
