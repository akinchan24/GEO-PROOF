import { jsPDF } from 'jspdf';
import type { GeometrySolution, VerificationStatus } from '../../../shared/types';
import { latexToPlainText } from './latexToPlainText';

type PdfColor = [number, number, number];
type PdfTextStyle = 'normal' | 'bold' | 'italic' | 'formula';

interface PdfLine {
  text: string;
  size: number;
  height: number;
  color: PdfColor;
  style: PdfTextStyle;
  indent: number;
  formula?: boolean;
}

interface PdfBlock {
  text: string;
  size?: number;
  color?: PdfColor;
  style?: PdfTextStyle;
  indent?: number;
  formula?: boolean;
}

const colors = {
  navy: [15, 23, 42] as PdfColor,
  ink: [30, 41, 59] as PdfColor,
  muted: [100, 116, 139] as PdfColor,
  border: [226, 232, 240] as PdfColor,
  paper: [248, 250, 252] as PdfColor,
  blue: [37, 99, 235] as PdfColor,
  blueTint: [239, 246, 255] as PdfColor,
  cyan: [8, 145, 178] as PdfColor,
  cyanTint: [236, 254, 255] as PdfColor,
  green: [5, 150, 105] as PdfColor,
  greenTint: [236, 253, 245] as PdfColor,
  purple: [124, 58, 237] as PdfColor,
  purpleTint: [245, 243, 255] as PdfColor,
  amber: [217, 119, 6] as PdfColor,
  amberTint: [255, 251, 235] as PdfColor,
  red: [220, 38, 38] as PdfColor,
  redTint: [254, 242, 242] as PdfColor,
  white: [255, 255, 255] as PdfColor,
};

const latexForPdf = latexToPlainText;

const superscriptToAscii: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
};

const printableText = (value: string) =>
  value
    .replace(/\u00b0/g, ' deg')
    .replace(/\u00d7/g, ' x ')
    .replace(/\u2212/g, '-')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2220/g, 'angle ')
    .replace(/\u2225/g, 'parallel')
    .replace(/\u2248/g, '~')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u221a/g, 'sqrt ')
    .replace(/\u25b3|\u0394/g, 'triangle ')
    .replace(/\u2022/g, '-')
    .replace(/\u2713/g, 'OK')
    .replace(/[⁰¹⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (exponent) =>
      `^${Array.from(exponent, (character) => superscriptToAscii[character] ?? character).join('')}`)
    .replace(/[^\x20-\x7e\u00b2\u00b3]/g, '?');

const statusLabel = (status: VerificationStatus) => {
  switch (status) {
    case 'VERIFIED':
      return 'VERIFIED';
    case 'VERIFICATION_FAILED':
      return 'VERIFICATION FAILED';
    case 'VERIFICATION_UNAVAILABLE':
      return 'VERIFICATION UNAVAILABLE';
    case 'CALCULATED':
      return 'CALCULATED - NOT A PROOF';
    case 'VERIFYING':
      return 'VERIFICATION IN PROGRESS';
    default:
      return 'AI GENERATED - UNVERIFIED';
  }
};

const colorFromHex = (value?: string): PdfColor | undefined => {
  const match = value?.match(/^#?([0-9a-f]{6})$/i);
  if (!match) return undefined;
  const hex = match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
};

const tint = (color: PdfColor, amount = 0.86): PdfColor =>
  color.map((channel) => Math.round(channel + (255 - channel) * amount)) as PdfColor;

const proofStepIsVerified = (solution: GeometrySolution, stepNumber: number) =>
  solution.metrics.verificationStatus === 'VERIFIED'
  && solution.verification?.verifiedSteps.includes(stepNumber) === true;

export function createSolutionPdfBlob(solution: GeometrySolution): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const footerY = pageHeight - 14;
  let y = 0;

  const setFont = (style: PdfTextStyle, size: number) => {
    doc.setFont(style === 'formula' ? 'courier' : 'helvetica', style === 'formula' ? 'normal' : style);
    doc.setFontSize(size);
  };

  const drawRunningHeader = () => {
    doc.setFillColor(...colors.navy);
    doc.rect(0, 0, pageWidth, 16, 'F');
    doc.setFillColor(...colors.cyan);
    doc.rect(0, 0, 3, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...colors.white);
    doc.text('GEOPROOF', margin, 10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(printableText(solution.title || 'Geometry solution'), margin + 25, 10, {
      maxWidth: contentWidth - 25,
    });
    y = 23;
  };

  const addPage = () => {
    doc.addPage();
    drawRunningHeader();
  };

  const ensureSpace = (height: number) => {
    if (y + height > footerY) addPage();
  };

  const wrapBlock = (block: PdfBlock): PdfLine[] => {
    const size = block.size ?? 9.5;
    const style = block.style ?? 'normal';
    const indent = block.indent ?? 0;
    const font = style === 'formula' ? 'courier' : 'helvetica';
    const fontStyle = style === 'formula' ? 'normal' : style;
    doc.setFont(font, fontStyle);
    doc.setFontSize(size);
    const text = printableText(block.text || '-');
    const lines = doc.splitTextToSize(text, contentWidth - 14 - indent) as string[];
    return lines.map((line) => ({
      text: line,
      size,
      height: Math.max(4, size * 0.48),
      color: block.color ?? colors.ink,
      style,
      indent,
      formula: block.formula,
    }));
  };

  const drawCard = (title: string, blocks: PdfBlock[], accent: PdfColor, background: PdfColor) => {
    const lines = blocks.flatMap(wrapBlock);
    if (!lines.length) lines.push({
      text: 'No details were provided.',
      size: 9.5,
      height: 4.6,
      color: colors.muted,
      style: 'italic',
      indent: 0,
    });

    let offset = 0;
    while (offset < lines.length) {
      const headerHeight = 7;
      const paddingTop = 2.5;
      const paddingBottom = 3;
      const minimumHeight = headerHeight + paddingTop + lines[offset].height + paddingBottom;
      if (footerY - y < minimumHeight) addPage();

      const availableForLines = footerY - y - headerHeight - paddingTop - paddingBottom;
      const pageLines: PdfLine[] = [];
      let pageTextHeight = 0;
      while (offset < lines.length && pageTextHeight + lines[offset].height <= availableForLines) {
        pageLines.push(lines[offset]);
        pageTextHeight += lines[offset].height;
        offset += 1;
      }

      if (!pageLines.length) {
        addPage();
        continue;
      }

      const cardHeight = headerHeight + paddingTop + pageTextHeight + paddingBottom;
      doc.setDrawColor(...colors.border);
      doc.setFillColor(...background);
      doc.roundedRect(margin, y, contentWidth, cardHeight, 3, 3, 'FD');
      doc.setFillColor(...accent);
      doc.roundedRect(margin, y, 2.2, cardHeight, 1, 1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...accent);
      doc.text(printableText(offset > pageLines.length ? `${title} (continued)` : title), margin + 7, y + 5);

      let lineY = y + headerHeight + 1.5;
      for (const line of pageLines) {
        const lineX = margin + 7 + line.indent;
        if (line.formula) {
          doc.setFillColor(...colors.white);
          doc.roundedRect(lineX - 1.5, lineY - 0.8, contentWidth - 16 - line.indent, line.height, 1.5, 1.5, 'F');
        }
        setFont(line.style, line.size);
        doc.setTextColor(...line.color);
        doc.text(line.text, lineX, lineY + line.height * 0.72);
        lineY += line.height;
      }

      y += cardHeight + 3.5;
      if (offset < lines.length) addPage();
    }
  };

  const drawPill = (text: string, x: number, top: number, background: PdfColor, foreground: PdfColor) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const width = doc.getTextWidth(text) + 8;
    doc.setFillColor(...background);
    doc.roundedRect(x, top, width, 7, 3.5, 3.5, 'F');
    doc.setTextColor(...foreground);
    doc.text(text, x + 4, top + 4.7);
    return width;
  };

  const drawHero = () => {
    doc.setFillColor(...colors.navy);
    doc.rect(0, 0, pageWidth, 49, 'F');
    doc.setFillColor(...colors.cyan);
    doc.rect(0, 0, pageWidth, 2.5, 'F');
    doc.setFillColor(30, 64, 175);
    doc.circle(pageWidth - 8, 12, 24, 'F');
    doc.setFillColor(8, 145, 178);
    doc.circle(pageWidth - 10, 48, 18, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(165, 243, 252);
    doc.text('GEOPROOF  /  SOLUTION REPORT', margin, 13);

    const title = printableText(solution.title || 'Geometry solution');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.setTextColor(...colors.white);
    const titleLines = doc.splitTextToSize(title, contentWidth - 14) as string[];
    const visibleTitleLines = titleLines.slice(0, 2);
    doc.text(visibleTitleLines, margin, 25);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text('A step-by-step geometry learning report', margin, 43);
    y = 56;
  };

  const drawFlow = () => {
    const height = 20;
    ensureSpace(height + 3);
    const labels = [
      { number: '01', text: 'UNDERSTAND', color: colors.blue, fill: colors.blueTint },
      { number: '02', text: 'REASON', color: colors.purple, fill: colors.purpleTint },
      { number: '03', text: 'VERIFY', color: colors.cyan, fill: colors.cyanTint },
      { number: '04', text: 'CONCLUDE', color: colors.green, fill: colors.greenTint },
    ];
    const gap = 2.2;
    const itemWidth = (contentWidth - gap * (labels.length - 1)) / labels.length;
    labels.forEach((item, index) => {
      const x = margin + index * (itemWidth + gap);
      doc.setFillColor(...item.fill);
      doc.roundedRect(x, y, itemWidth, height, 2.5, 2.5, 'F');
      doc.setFillColor(...item.color);
      doc.circle(x + 6, y + 10, 3.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(...colors.white);
      doc.text(item.number, x + 6, y + 11.8, { align: 'center' });
      doc.setFontSize(6.6);
      doc.setTextColor(...colors.ink);
      doc.text(item.text, x + 11, y + 11);
    });
    y += height + 5;
  };

  const drawDiagram = () => {
    const cardHeight = 78;
    ensureSpace(cardHeight + 4);
    const top = y;
    doc.setFillColor(...colors.white);
    doc.setDrawColor(...colors.border);
    doc.roundedRect(margin, top, contentWidth, cardHeight, 3, 3, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...colors.ink);
    doc.text('PROBLEM DIAGRAM', margin + 7, top + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...colors.muted);
    doc.text('Illustrative geometry - not to scale', pageWidth - margin - 7, top + 7, { align: 'right' });

    const plotX = margin + 7;
    const plotY = top + 12;
    const plotWidth = contentWidth - 14;
    const plotHeight = cardHeight - 18;
    doc.setFillColor(...colors.paper);
    doc.roundedRect(plotX, plotY, plotWidth, plotHeight, 2, 2, 'F');
    doc.setDrawColor(235, 241, 248);
    doc.setLineWidth(0.15);
    for (let index = 1; index < 8; index += 1) {
      const x = plotX + (plotWidth * index) / 8;
      doc.line(x, plotY + 1, x, plotY + plotHeight - 1);
    }
    for (let index = 1; index < 4; index += 1) {
      const lineY = plotY + (plotHeight * index) / 4;
      doc.line(plotX + 1, lineY, plotX + plotWidth - 1, lineY);
    }

    const points = solution.diagram?.points ?? [];
    if (points.length < 2) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(...colors.muted);
      doc.text('No diagram was supplied for this solution.', pageWidth / 2, plotY + plotHeight / 2 + 1, {
        align: 'center',
      });
      y = top + cardHeight + 4;
      return;
    }

    const minX = Math.min(...points.map((point) => point.x));
    const maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxY = Math.max(...points.map((point) => point.y));
    const rangeX = Math.max(maxX - minX, 1);
    const rangeY = Math.max(maxY - minY, 1);
    const innerWidth = plotWidth - 24;
    const innerHeight = plotHeight - 14;
    const scale = Math.min(innerWidth / rangeX, innerHeight / rangeY);
    const drawnWidth = rangeX * scale;
    const drawnHeight = rangeY * scale;
    const offsetX = plotX + (plotWidth - drawnWidth) / 2;
    const offsetY = plotY + (plotHeight - drawnHeight) / 2;
    const project = (point: { x: number; y: number }) => ({
      x: offsetX + (point.x - minX) * scale,
      y: offsetY + (point.y - minY) * scale,
    });
    const pointById = new Map(points.map((point) => [point.id, point]));

    for (const polygon of solution.diagram.polygons ?? []) {
      const vertices = polygon.points.map((id) => pointById.get(id)).filter((point) => point !== undefined);
      if (vertices.length === 3) {
        const projected = vertices.map(project);
        const polygonColor = colorFromHex(polygon.color) ?? colors.blue;
        doc.setFillColor(...tint(polygonColor, 0.82));
        doc.setDrawColor(...tint(polygonColor, 0.35));
        doc.triangle(
          projected[0].x, projected[0].y,
          projected[1].x, projected[1].y,
          projected[2].x, projected[2].y,
          'FD',
        );
      }
    }

    for (const circle of solution.diagram.circles ?? []) {
      const center = pointById.get(circle.centerPointId);
      if (!center) continue;
      const position = project(center);
      const radius = Math.max(1.5, Math.min(22, circle.radius * scale));
      doc.setDrawColor(...(colorFromHex(circle.color) ?? colors.purple));
      doc.setLineWidth(0.55);
      doc.circle(position.x, position.y, radius, 'S');
    }

    const segments = [...(solution.diagram.segments ?? [])];
    for (const polygon of solution.diagram.polygons ?? []) {
      if (polygon.points.length < 3) continue;
      for (let index = 0; index < polygon.points.length; index += 1) {
        const p1 = polygon.points[index];
        const p2 = polygon.points[(index + 1) % polygon.points.length];
        if (!segments.some((segment) => segment.p1 === p1 && segment.p2 === p2 || segment.p1 === p2 && segment.p2 === p1)) {
          segments.push({ id: `${p1}-${p2}`, p1, p2 });
        }
      }
    }

    segments.forEach((segment, index) => {
      const from = pointById.get(segment.p1);
      const to = pointById.get(segment.p2);
      if (!from || !to) return;
      const start = project(from);
      const end = project(to);
      const lineColor = colorFromHex(segment.color) ?? (segment.isConstruction ? colors.cyan : colors.blue);
      doc.setDrawColor(...lineColor);
      doc.setLineWidth(segment.isConstruction ? 0.45 : 0.75);
      doc.line(start.x, start.y, end.x, end.y);
      if (segment.lengthLabel) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(...colors.muted);
        doc.text(printableText(segment.lengthLabel), (start.x + end.x) / 2, (start.y + end.y) / 2 - 1.5);
      }
    });

    points.forEach((point) => {
      const position = project(point);
      doc.setFillColor(...(colorFromHex(point.color) ?? colors.navy));
      doc.circle(position.x, position.y, 1.45, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...colors.navy);
      doc.text(printableText(point.label), position.x + 2.1, position.y - 1.5);
    });

    for (const angle of solution.diagram.angles ?? []) {
      const vertex = pointById.get(angle.vertex);
      if (!vertex || !angle.label) continue;
      const position = project(vertex);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...colors.amber);
      doc.text(printableText(angle.label), position.x + 4, position.y + 4);
    }
    y = top + cardHeight + 4;
  };

  const drawFooter = () => {
    const totalPages = doc.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(...colors.border);
      doc.setLineWidth(0.3);
      doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...colors.muted);
      doc.text('GeoProof  |  Geometry learning report', margin, pageHeight - 6);
      doc.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
    }
  };

  drawHero();

  const currentStatus = statusLabel(solution.metrics.verificationStatus);
  let statusColor = colors.blue;
  let statusTint = colors.blueTint;
  if (solution.metrics.verificationStatus === 'VERIFIED') {
    statusColor = colors.green;
    statusTint = colors.greenTint;
  } else if (solution.metrics.verificationStatus === 'VERIFICATION_FAILED') {
    statusColor = colors.red;
    statusTint = colors.redTint;
  } else if (solution.metrics.verificationStatus === 'VERIFICATION_UNAVAILABLE') {
    statusColor = colors.amber;
    statusTint = colors.amberTint;
  }

  const statusWidth = drawPill(currentStatus, margin, y, statusTint, statusColor);
  const reportDate = new Date().toLocaleDateString();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...colors.muted);
  doc.text(`Prepared ${reportDate}`, margin + statusWidth + 4, y + 4.8);
  y += 12;

  drawFlow();
  drawDiagram();

  drawCard('PROBLEM OVERVIEW', [
    { text: solution.problemSummary || solution.rawInput, size: 10 },
  ], colors.cyan, colors.cyanTint);

  drawCard('GIVEN INFORMATION', (solution.knownInformation ?? []).length
    ? solution.knownInformation.map((item) => ({ text: `- ${item}`, indent: 2 }))
    : [{ text: 'No explicit givens were listed in the response.', style: 'italic', color: colors.muted }], colors.blue, colors.blueTint);

  drawCard('GOAL', [
    { text: solution.unknownGoal || 'Solve the requested geometry problem.', size: 10, style: 'bold' },
  ], colors.purple, colors.purpleTint);

  if (solution.theoremsUsed?.length) {
    drawCard('THEOREMS AND IDEAS', solution.theoremsUsed.map((theorem) => ({
      text: `- ${theorem}`,
      indent: 2,
    })), colors.amber, colors.amberTint);
  }

  drawCard('STEP-BY-STEP REASONING', [
    { text: solution.proofSteps?.length ? 'Each step lists the claim and its mathematical reason.' : 'No formal proof steps were returned for this solution.', style: 'italic', color: colors.muted },
  ], colors.blue, colors.blueTint);

  (solution.proofSteps ?? []).forEach((step, index) => {
    const verified = proofStepIsVerified(solution, step.stepNumber);
    const accent = verified ? colors.green : [index % 2 ? colors.purple[0] : colors.blue[0], index % 2 ? colors.purple[1] : colors.blue[1], index % 2 ? colors.purple[2] : colors.blue[2]] as PdfColor;
    const background = verified ? colors.greenTint : index % 2 ? colors.purpleTint : colors.blueTint;
    const stepStatus = verified
      ? 'INDEPENDENTLY VERIFIED'
      : solution.verification?.failedSteps.includes(step.stepNumber)
        ? 'VERIFICATION FAILED'
        : solution.metrics.verificationStatus === 'CALCULATED'
          ? 'CALCULATED - NOT A FORMAL PROOF'
        : 'AI GENERATED - UNVERIFIED';
    const blocks: PdfBlock[] = [
      { text: step.statement, size: 10, style: 'bold' },
    ];
    if (step.statementLatex) {
      blocks.push({ text: latexForPdf(step.statementLatex), size: 9, style: 'formula', formula: true });
    }
    if (step.latex) {
      blocks.push({ text: `Formula: ${latexForPdf(step.latex)}`, size: 9, style: 'formula', formula: true });
    }
    blocks.push({ text: `Reason: ${step.reason}`, size: 9, indent: 2 });
    if (step.theoremUsed) blocks.push({ text: `Theorem: ${step.theoremUsed}`, size: 8.5, color: colors.muted, indent: 2 });
    blocks.push({ text: `Status: ${stepStatus}`, size: 7.5, style: 'bold', color: accent, indent: 2 });
    drawCard(`STEP ${String(step.stepNumber).padStart(2, '0')}`, blocks, accent, background);
  });

  drawCard('FINAL ANSWER', [
    { text: solution.finalAnswer, size: 12, style: 'bold', color: colors.ink },
    ...(solution.finalAnswerLatex
      ? [{ text: latexForPdf(solution.finalAnswerLatex), size: 10, style: 'formula' as const, formula: true }]
      : []),
    { text: `Overall status: ${currentStatus}`, size: 8, style: 'bold', color: statusColor },
  ], statusColor, statusTint);

  if (solution.verification) {
    const result = solution.verification;
    drawCard('INDEPENDENT VERIFICATION', [
      { text: `Final goal established: ${result.finalGoalEstablished ? 'Yes' : 'No'}`, style: 'bold' },
      { text: `Verified steps: ${result.verifiedSteps.length ? result.verifiedSteps.join(', ') : 'None'}` },
      { text: `Failed steps: ${result.failedSteps.length ? result.failedSteps.join(', ') : 'None'}` },
      { text: `Verification time: ${result.verificationTimeMs} ms`, color: colors.muted },
      ...(result.verificationErrors ?? []).slice(0, 5).map((error) => ({ text: `Note: ${error}`, color: colors.red })),
    ], result.status === 'VERIFIED' ? colors.green : colors.amber, result.status === 'VERIFIED' ? colors.greenTint : colors.amberTint);
  } else {
    drawCard('VERIFICATION NOTE', [
      { text: solution.metrics.verificationStatus === 'CALCULATED'
        ? 'This is a deterministic calculation, not a formal geometry proof.'
        : 'AI-generated proof steps are candidates. They are not independently verified until the verifier reports a VERIFIED result.' },
    ], colors.amber, colors.amberTint);
  }

  const metadata = [
    solution.provider?.label ? `Provider: ${solution.provider.label}` : undefined,
    Number.isFinite(solution.metrics.executionTimeMs) ? `Solve time: ${solution.metrics.executionTimeMs} ms` : undefined,
    solution.metrics.source ? `Source: ${solution.metrics.source.replace(/_/g, ' ')}` : undefined,
  ].filter((item): item is string => Boolean(item));
  if (metadata.length) {
    drawCard('REPORT DETAILS', metadata.map((text) => ({ text, size: 8, color: colors.muted })), colors.cyan, colors.paper);
  }

  drawFooter();
  return doc.output('blob');
}
