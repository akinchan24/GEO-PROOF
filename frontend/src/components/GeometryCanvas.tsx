import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Download,
  Grid,
  Tag,
  Ruler,
  Maximize2,
  Sparkles,
  Info
} from 'lucide-react';
import { GeometryDiagram, ProofStep } from '../../../shared/types';
import { renderGeometryCanvas } from '../utils/geometryRenderer';
import { MathRenderer, MathText } from './MathRenderer';

interface GeometryCanvasProps {
  darkMode: boolean;
  diagram: GeometryDiagram;
  proofSteps: ProofStep[];
  activeStepIndex: number;
  setActiveStepIndex: React.Dispatch<React.SetStateAction<number>>;
  title?: string;
}

export const GeometryCanvas: React.FC<GeometryCanvasProps> = ({
  darkMode,
  diagram,
  proofSteps,
  activeStepIndex,
  setActiveStepIndex,
  title,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Transform (Pan and Zoom)
  const [transform, setTransform] = useState({ panX: 0, panY: 0, zoom: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Toggles
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showMeasurements, setShowMeasurements] = useState(true);

  // Step Animation Tour Player
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(2500); // ms per step

  // Step Tour Interval
  const steps = proofSteps || [];
  useEffect(() => {
    let interval: any;
    if (isPlaying && steps.length > 0) {
      interval = setInterval(() => {
        setActiveStepIndex((prevIndex) => {
          if (prevIndex >= steps.length - 1) {
            setIsPlaying(false);
            return prevIndex;
          }
          return prevIndex + 1;
        });
      }, playbackSpeed);
    }
    return () => clearInterval(interval);
  }, [isPlaying, steps.length, playbackSpeed, setActiveStepIndex]);

  // Current active step
  const activeStep = steps[activeStepIndex];

  // Canvas Redraw
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    renderGeometryCanvas(ctx, width, height, diagram, {
      showGrid,
      showLabels,
      showMeasurements,
      highlightedStepNumber: activeStep ? activeStep.stepNumber : undefined,
      activeHighlights: activeStep ? activeStep.highlights : undefined,
      transform,
      theme: darkMode ? 'dark' : 'light',
    });

    ctx.restore();
  }, [diagram, activeStep, darkMode, showGrid, showLabels, showMeasurements, transform]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  // ResizeObserver for canvas container responsiveness
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      redraw();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [redraw]);

  // Mouse Pan & Zoom
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - transform.panX, y: e.clientY - transform.panY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setTransform((prev) => ({
      ...prev,
      panX: e.clientX - dragStart.x,
      panY: e.clientY - dragStart.y,
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    setTransform((prev) => ({
      ...prev,
      zoom: Math.min(Math.max(0.3, prev.zoom * zoomFactor), 4),
    }));
  };

  const handleResetView = () => {
    setTransform({ panX: 0, panY: 0, zoom: 1 });
  };

  // Export Canvas Image
  const handleExportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const image = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `${title || 'geometry-proof'}-diagram.png`;
    link.href = image;
    link.click();
  };

  return (
    <main className="flex-1 bg-[#111827] flex flex-col h-full overflow-hidden relative select-none">
      {/* Canvas Top Bar Controls */}
      <div className="h-12 border-b border-[#374151] bg-[#1F2937]/80 backdrop-blur-sm px-4 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#F9FAFB] tracking-wide truncate">
            {title || 'Interactive Geometry Diagram'}
          </span>
          {(diagram?.points || []).length > 0 && (
            <span className="text-[10px] bg-blue-900/40 text-blue-300 border border-blue-700/50 px-2 py-0.5 rounded-full font-mono">
              {(diagram?.points || []).length} Points • {(diagram?.segments || []).length} Segments
            </span>
          )}
        </div>

        {/* View Toggles & Zoom Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`p-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showGrid
                ? 'bg-blue-900/50 text-blue-300 border-blue-700/50'
                : 'bg-[#1F2937] text-[#9CA3AF] border-[#374151] hover:text-[#F9FAFB]'
            }`}
            title="Toggle Grid"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setShowLabels(!showLabels)}
            className={`p-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showLabels
                ? 'bg-blue-900/50 text-blue-300 border-blue-700/50'
                : 'bg-[#1F2937] text-[#9CA3AF] border-[#374151] hover:text-[#F9FAFB]'
            }`}
            title="Toggle Point Labels"
          >
            <Tag className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setShowMeasurements(!showMeasurements)}
            className={`p-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showMeasurements
                ? 'bg-blue-900/50 text-blue-300 border-blue-700/50'
                : 'bg-[#1F2937] text-[#9CA3AF] border-[#374151] hover:text-[#F9FAFB]'
            }`}
            title="Toggle Measurements & Lengths"
          >
            <Ruler className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-[#374151] mx-1" />

          <button
            onClick={() => setTransform((prev) => ({ ...prev, zoom: Math.min(4, prev.zoom * 1.2) }))}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151]"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setTransform((prev) => ({ ...prev, zoom: Math.max(0.3, prev.zoom / 1.2) }))}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151]"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleResetView}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151]"
            title="Reset View"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleExportPNG}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151]"
            title="Export PNG Diagram"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Interactive Canvas Area */}
      <div
        ref={containerRef}
        className="flex-1 w-full h-full relative cursor-grab active:cursor-grabbing overflow-hidden"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Floating Active Step Overlay Banner */}
        {activeStep && (
          <div className="absolute top-4 left-4 right-4 max-w-xl mx-auto bg-[#1F2937]/90 backdrop-blur-md border border-blue-500/50 p-3 rounded-xl shadow-2xl flex items-start gap-3 pointer-events-none transition-all">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-md">
              {activeStep.stepNumber}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
                  Active Proof Step Highlight
                </span>
                {activeStep.verified && (
                  <span className="text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-700/50 px-1.5 py-0.2 rounded font-mono">
                    ✓ Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-[#F9FAFB] font-medium leading-relaxed">
                <MathText>{activeStep.statement}</MathText>
              </p>
              {activeStep.latex && (
                <p className="text-xs font-mono text-blue-300 mt-1 bg-black/40 px-2 py-1 rounded inline-block">
                  <MathRenderer latex={activeStep.latex} />
                </p>
              )}
            </div>
          </div>
        )}

        {/* Legend / Canvas Instructions */}
        <div className="absolute bottom-16 left-4 bg-[#1F2937]/80 backdrop-blur-md border border-[#374151] px-3 py-1.5 rounded-lg text-[10px] text-[#9CA3AF] flex items-center gap-3 pointer-events-none hidden sm:flex">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Construction Line
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Highlighted Step
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Right Angle / Arc
          </span>
        </div>
      </div>

      {/* Interactive Step Animation Tour Player */}
      {steps.length > 0 && (
        <div className="h-16 border-t border-[#374151] bg-[#1F2937] px-4 flex items-center justify-between shrink-0 z-10 gap-4">
          {/* Play/Pause & Prev/Next Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setActiveStepIndex(Math.max(0, activeStepIndex - 1))}
              disabled={activeStepIndex === 0}
              className="p-1.5 rounded-lg text-xs font-medium bg-[#111827] hover:bg-[#374151] disabled:opacity-40 text-[#F9FAFB] border border-[#374151]"
              title="Previous Proof Step"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-1.5"
              title={isPlaying ? 'Pause Proof Tour' : 'Play Proof Step Tour'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Animate Tour'}</span>
            </button>

            <button
              onClick={() => setActiveStepIndex(Math.min(steps.length - 1, activeStepIndex + 1))}
              disabled={activeStepIndex === steps.length - 1}
              className="p-1.5 rounded-lg text-xs font-medium bg-[#111827] hover:bg-[#374151] disabled:opacity-40 text-[#F9FAFB] border border-[#374151]"
              title="Next Proof Step"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Proof Step Timeline Slider */}
          <div className="flex-1 flex items-center gap-3 max-w-xl">
            <span className="text-xs font-mono font-semibold text-blue-400 shrink-0">
              Step {activeStepIndex + 1} / {steps.length}
            </span>
            <input
              type="range"
              min={0}
              max={steps.length - 1}
              value={activeStepIndex}
              onChange={(e) => setActiveStepIndex(parseInt(e.target.value, 10))}
              className="w-full accent-blue-500 bg-[#111827] h-1.5 rounded-lg cursor-pointer"
            />
          </div>

          {/* Speed Selector */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-[#9CA3AF]">Tour Speed:</span>
            <select
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(parseInt(e.target.value, 10))}
              className="bg-[#111827] border border-[#374151] rounded-md text-xs text-[#F9FAFB] px-2 py-1 focus:outline-none"
            >
              <option value={4000}>0.5x (Slow)</option>
              <option value={2500}>1.0x (Normal)</option>
              <option value={1200}>2.0x (Fast)</option>
            </select>
          </div>
        </div>
      )}
    </main>
  );
};
