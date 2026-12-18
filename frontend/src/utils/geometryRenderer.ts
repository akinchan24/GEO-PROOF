import { GeometryDiagram, Point2D, LineSegment, AngleData, CircleData } from '../../../shared/types';

export interface RenderOptions {
  theme?: 'dark' | 'light';
  showGrid?: boolean;
  showLabels?: boolean;
  showMeasurements?: boolean;
  highlightedStepNumber?: number;
  activeHighlights?: {
    points?: string[];
    segments?: [string, string][];
    angles?: string[];
    circles?: string[];
    constructions?: [string, string][];
  };
  transform: {
    panX: number;
    panY: number;
    zoom: number;
  };
}

export function renderGeometryCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  diagram: GeometryDiagram,
  options: RenderOptions
) {
  const {
    transform,
    theme = 'dark',
    showGrid = true,
    showLabels = true,
    showMeasurements = true,
    activeHighlights,
  } = options;
  const lightMode = theme === 'light';

  // Clear canvas
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Background
  ctx.fillStyle = lightMode ? '#F8FAFC' : '#111827';
  ctx.fillRect(0, 0, width, height);

  // Apply Pan and Zoom Transform
  ctx.save();
  ctx.translate(width / 2 + transform.panX, height / 2 + transform.panY);
  ctx.scale(transform.zoom, transform.zoom);
  ctx.translate(-width / 2, -height / 2);

  // Grid
  if (showGrid) {
    ctx.strokeStyle = lightMode ? '#E2E8F0' : '#1F2937';
    ctx.lineWidth = 1 / transform.zoom;
    const gridSize = 40;
    const startX = -width * 2;
    const endX = width * 3;
    const startY = -height * 2;
    const endY = height * 3;

    for (let x = startX; x <= endX; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();
    }
  }

  // Calculate auto-center offset if diagram points exist
  const pointMap = new Map<string, Point2D>();
  (diagram?.points || []).forEach((p) => pointMap.set(p.id, p));

  // 1. Draw Circles
  (diagram?.circles || []).forEach((circle) => {
    const center = pointMap.get(circle.centerPointId);
    if (!center) return;

    const isHighlighted = activeHighlights?.circles?.includes(circle.id);

    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, circle.radius, 0, 2 * Math.PI);
    ctx.strokeStyle = isHighlighted ? '#3B82F6' : circle.color || (lightMode ? '#64748B' : '#4B5563');
    ctx.lineWidth = isHighlighted ? 3 / transform.zoom : 2 / transform.zoom;

    if (circle.style === 'dashed') {
      ctx.setLineDash([6 / transform.zoom, 6 / transform.zoom]);
    }

    if (isHighlighted) {
      ctx.shadowColor = '#3B82F6';
      ctx.shadowBlur = 12;
    }
    ctx.stroke();
    ctx.restore();
  });

  // 2. Draw Polygons
  (diagram?.polygons || []).forEach((poly) => {
    if ((poly.points || []).length < 3) return;
    const pts = (poly.points || []).map((id) => pointMap.get(id)).filter(Boolean) as Point2D[];
    if (pts.length < 3) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = poly.color || '#1F2937';
    ctx.globalAlpha = poly.fillOpacity || 0.1;
    ctx.fill();
    ctx.restore();
  });

  // Helper to check segment highlight
  const isSegmentHighlighted = (p1: string, p2: string) => {
    if (!activeHighlights?.segments) return false;
    return activeHighlights.segments.some(
      ([a, b]) => (a === p1 && b === p2) || (a === p2 && b === p1)
    );
  };

  // 3. Draw Line Segments
  (diagram?.segments || []).forEach((seg) => {
    const pt1 = pointMap.get(seg.p1);
    const pt2 = pointMap.get(seg.p2);
    if (!pt1 || !pt2) return;

    const highlighted = isSegmentHighlighted(seg.p1, seg.p2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pt1.x, pt1.y);
    ctx.lineTo(pt2.x, pt2.y);

    ctx.strokeStyle = highlighted
      ? '#22C55E'
      : seg.isConstruction
      ? seg.color || '#3B82F6'
      : seg.color || (lightMode ? '#475569' : '#9CA3AF');

    ctx.lineWidth = highlighted
      ? 3.5 / transform.zoom
      : seg.isConstruction
      ? 2 / transform.zoom
      : 2.2 / transform.zoom;

    if (seg.style === 'dashed' || seg.isConstruction) {
      ctx.setLineDash([6 / transform.zoom, 4 / transform.zoom]);
    }

    if (highlighted) {
      ctx.shadowColor = '#22C55E';
      ctx.shadowBlur = 10;
    }

    ctx.stroke();
    ctx.restore();

    // Segment length label
    if (showMeasurements && seg.lengthLabel) {
      const midX = (pt1.x + pt2.x) / 2;
      const midY = (pt1.y + pt2.y) / 2;
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / (len || 1);
      const ny = dx / (len || 1);

      ctx.save();
      ctx.fillStyle = lightMode ? '#475569' : '#9CA3AF';
      ctx.font = `${11 / transform.zoom}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(seg.lengthLabel, midX + nx * 14, midY + ny * 14);
      ctx.restore();
    }
  });

  // 4. Draw Relationship Indicators (Midpoint Ticks, Perpendicular Right Angle Box, Parallel Arrow)
  const rels = diagram?.relationships;
  if (rels) {
    // Perpendicular Right Angles
    rels.perpendiculars?.forEach((perp) => {
      const p1 = pointMap.get(perp.line1P1);
      const p2 = pointMap.get(perp.line1P2);
      const q1 = pointMap.get(perp.line2P1);
      const interPt = perp.intersectionPointId ? pointMap.get(perp.intersectionPointId) : p2;

      if (interPt && p1 && q1) {
        drawRightAngleSymbol(ctx, interPt, p1, q1, transform.zoom);
      }
    });

    // Midpoint / Congruent Segment Ticks
    rels.congruentSegments?.forEach((cong) => {
      (cong.segments || []).forEach(([a, b]) => {
        const pt1 = pointMap.get(a);
        const pt2 = pointMap.get(b);
        if (pt1 && pt2) {
          drawTickMarks(ctx, pt1, pt2, cong.tickCount || 1, transform.zoom);
        }
      });
    });

    // Parallel Arrow Marks
    rels.parallels?.forEach((par) => {
      const pt1 = pointMap.get(par.line1P1);
      const pt2 = pointMap.get(par.line1P2);
      const q1 = pointMap.get(par.line2P1);
      const q2 = pointMap.get(par.line2P2);
      if (pt1 && pt2) drawParallelArrow(ctx, pt1, pt2, transform.zoom);
      if (q1 && q2) drawParallelArrow(ctx, q1, q2, transform.zoom);
    });
  }

  // 5. Draw Angles
  (diagram?.angles || []).forEach((ang) => {
    const v = pointMap.get(ang.vertex);
    const p1 = pointMap.get(ang.p1);
    const p2 = pointMap.get(ang.p2);
    if (!v || !p1 || !p2) return;

    if (ang.isRightAngle) {
      drawRightAngleSymbol(ctx, v, p1, p2, transform.zoom);
    } else {
      drawAngleArc(ctx, v, p1, p2, ang.label, transform.zoom);
    }
  });

  // 6. Draw Points & Point Labels
  (diagram?.points || []).forEach((p) => {
    const isHighlighted =
      p.highlighted || (activeHighlights?.points && activeHighlights.points.includes(p.id));

    ctx.save();

    // Glowing aura for highlighted point
    if (isHighlighted) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 / transform.zoom, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 6 / transform.zoom, 0, 2 * Math.PI);
      ctx.fillStyle = '#3B82F6';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5 / transform.zoom, 0, 2 * Math.PI);
      ctx.fillStyle = p.color || (lightMode ? '#1E293B' : '#F9FAFB');
      ctx.fill();
    }

    ctx.lineWidth = 1.5 / transform.zoom;
    ctx.strokeStyle = lightMode ? '#F8FAFC' : '#111827';
    ctx.stroke();

    // Point Label
    if (showLabels) {
      ctx.fillStyle = isHighlighted ? '#2563EB' : lightMode ? '#1E293B' : '#F9FAFB';
      ctx.font = `bold ${13 / transform.zoom}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(p.label, p.x, p.y - 8 / transform.zoom);
    }

    ctx.restore();
  });

  ctx.restore(); // Restore pan zoom
  ctx.restore(); // Restore root
}

function drawRightAngleSymbol(
  ctx: CanvasRenderingContext2D,
  vertex: Point2D,
  p1: Point2D,
  p2: Point2D,
  zoom: number
) {
  const size = 12 / zoom;
  const v1x = p1.x - vertex.x;
  const v1y = p1.y - vertex.y;
  const len1 = Math.hypot(v1x, v1y) || 1;
  const u1x = (v1x / len1) * size;
  const u1y = (v1y / len1) * size;

  const v2x = p2.x - vertex.x;
  const v2y = p2.y - vertex.y;
  const len2 = Math.hypot(v2x, v2y) || 1;
  const u2x = (v2x / len2) * size;
  const u2y = (v2y / len2) * size;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(vertex.x + u1x, vertex.y + u1y);
  ctx.lineTo(vertex.x + u1x + u2x, vertex.y + u1y + u2y);
  ctx.lineTo(vertex.x + u2x, vertex.y + u2y);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.8 / zoom;
  ctx.stroke();
  ctx.restore();
}

function drawTickMarks(
  ctx: CanvasRenderingContext2D,
  p1: Point2D,
  p2: Point2D,
  count: number,
  zoom: number
) {
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const tickLen = 6 / zoom;
  const spacing = 4 / zoom;

  ctx.save();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.8 / zoom;

  const startOffset = -((count - 1) * spacing) / 2;
  const ux = dx / len;
  const uy = dy / len;

  for (let i = 0; i < count; i++) {
    const offset = startOffset + i * spacing;
    const cx = midX + ux * offset;
    const cy = midY + uy * offset;

    ctx.beginPath();
    ctx.moveTo(cx - nx * tickLen, cy - ny * tickLen);
    ctx.lineTo(cx + nx * tickLen, cy + ny * tickLen);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParallelArrow(
  ctx: CanvasRenderingContext2D,
  p1: Point2D,
  p2: Point2D,
  zoom: number
) {
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const arrowSize = 6 / zoom;

  ctx.save();
  ctx.strokeStyle = '#3B82F6';
  ctx.fillStyle = '#3B82F6';
  ctx.lineWidth = 1.8 / zoom;

  ctx.beginPath();
  ctx.moveTo(midX + ux * arrowSize, midY + uy * arrowSize);
  ctx.lineTo(midX - ux * arrowSize + nx * arrowSize, midY - uy * arrowSize + ny * arrowSize);
  ctx.lineTo(midX - ux * arrowSize - nx * arrowSize, midY - uy * arrowSize - ny * arrowSize);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAngleArc(
  ctx: CanvasRenderingContext2D,
  v: Point2D,
  p1: Point2D,
  p2: Point2D,
  label: string | undefined,
  zoom: number
) {
  const radius = 22 / zoom;
  const a1 = Math.atan2(p1.y - v.y, p1.x - v.x);
  const a2 = Math.atan2(p2.y - v.y, p2.x - v.x);

  ctx.save();
  ctx.beginPath();
  ctx.arc(v.x, v.y, radius, a1, a2, false);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5 / zoom;
  ctx.stroke();

  if (label) {
    const midAngle = (a1 + a2) / 2;
    const labelR = radius + 14 / zoom;
    ctx.fillStyle = '#F59E0B';
    ctx.font = `${11 / zoom}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, v.x + Math.cos(midAngle) * labelR, v.y + Math.sin(midAngle) * labelR);
  }
  ctx.restore();
}
