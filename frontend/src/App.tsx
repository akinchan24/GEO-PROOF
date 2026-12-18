import React, { useEffect, useRef, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { LeftInputPanel } from './components/LeftInputPanel';
import { GeometryCanvas } from './components/GeometryCanvas';
import { RightAnswerPanel } from './components/RightAnswerPanel';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { NeuroSymbolicArchitectureModal } from './components/NeuroSymbolicArchitectureModal';
import { PRESET_PROBLEMS } from './data/presets';
import { GeometrySolution, VerificationStatus } from '../../shared/types';
import { parseGeometrySolution, parseVerificationResult } from '../../shared/geometryResponse';

const SOLVE_REQUEST_TIMEOUT_MS = 15 * 60 * 1000;
const VERIFY_REQUEST_TIMEOUT_MS = 30_000;
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const apiUrl = (path: string) => `${API_BASE_URL}${path}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readApiResponse = async (response: Response): Promise<unknown> => {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Request failed (HTTP ${response.status}); the server returned an invalid error response.`);
    }
    throw new Error('The server returned invalid JSON. Please try again.');
  }

  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return payload;
};

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export default function App() {
  // Current active solution (defaults to Apollonius Theorem preset)
  const [solution, setSolution] = useState<GeometrySolution | null>(PRESET_PROBLEMS[0]);

  // Input states
  const [textInput, setTextInput] = useState<string>(PRESET_PROBLEMS[0].rawInput);
  const [imageInput, setImageInput] = useState<string | null>(null);

  // Active Proof Step Index for step-by-step canvas highlighting
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  // Solver loading states
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [pipelineStage, setPipelineStage] = useState<string | null>(null);
  const [modelMode, setModelMode] = useState<'auto' | 'gemini' | 'nvidia' | 'ollama'>('auto');
  const [solveError, setSolveError] = useState<string | null>(null);

  // UI Modals
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [isArchitectureOpen, setIsArchitectureOpen] = useState<boolean>(false);

  // Theme Mode
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const preference = window.localStorage.getItem('geoproof-theme');
    if (preference === 'dark') return true;
    if (preference === 'light') return false;
    return true;
  });

  const solveControllerRef = useRef<AbortController | null>(null);
  const verifyControllerRef = useRef<AbortController | null>(null);
  const stageTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isMountedRef = useRef(false);

  const clearStageTimers = () => {
    stageTimersRef.current.forEach(clearTimeout);
    stageTimersRef.current = [];
  };

  const cancelActiveRequests = () => {
    solveControllerRef.current?.abort();
    verifyControllerRef.current?.abort();
    solveControllerRef.current = null;
    verifyControllerRef.current = null;
    clearStageTimers();
    setIsLoading(false);
    setPipelineStage(null);
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearStageTimers();
      solveControllerRef.current?.abort();
      verifyControllerRef.current?.abort();
      solveControllerRef.current = null;
      verifyControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const theme = darkMode ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('geoproof-theme', theme);
  }, [darkMode]);

  // Handle Preset Select
  const handleSelectPreset = (preset: GeometrySolution) => {
    cancelActiveRequests();
    setSolution(preset);
    setTextInput(preset.rawInput);
    setImageInput(null);
    setActiveStepIndex(0);
    setSolveError(null);
  };

  // Handle Solve Submission via the configured AI provider route.
  const handleSolve = async () => {
    if ((!textInput.trim() && !imageInput) || solveControllerRef.current) return;

    const controller = new AbortController();
    solveControllerRef.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, SOLVE_REQUEST_TIMEOUT_MS);
    setIsLoading(true);
    setSolveError(null);
    setPipelineStage('1/3: AI-generated geometry extraction...');

    const schedulePipelineStage = (delay: number, stage: string) => {
      stageTimersRef.current.push(setTimeout(() => {
        if (solveControllerRef.current === controller && !controller.signal.aborted) {
          setPipelineStage(stage);
        }
      }, delay));
    };

    schedulePipelineStage(1000, '2/3: AI-generated proof-step proposal...');
    schedulePipelineStage(2200, '3/3: Pending independent verification...');

    try {
      const res = await fetch(apiUrl('/api/solve-geometry'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textInput,
          ...(imageInput?.trim() ? { imageData: imageInput } : {}),
          modelMode,
        }),
        signal: controller.signal,
      });

      const solvedSolution = parseGeometrySolution(await readApiResponse(res));
      if (controller.signal.aborted || !isMountedRef.current) return;
      setSolution(solvedSolution);
      setActiveStepIndex(0);
    } catch (error: unknown) {
      if (!isMountedRef.current || controller.signal.aborted && !timedOut) return;
      const message = timedOut
        ? 'The geometry solve request timed out. Please try again.'
        : errorMessage(error, 'The geometry problem could not be solved.');
      console.error('[GeoProof] Geometry solve request failed:', error);
      setSolveError(message);
    } finally {
      clearTimeout(timeout);
      if (solveControllerRef.current === controller) {
        solveControllerRef.current = null;
        clearStageTimers();
        if (isMountedRef.current) {
          setIsLoading(false);
          setPipelineStage(null);
        }
      }
    }
  };

  // Handle Clear
  const handleClear = () => {
    cancelActiveRequests();
    setTextInput('');
    setImageInput(null);
    setSolution(null);
    setActiveStepIndex(0);
    setSolveError(null);
  };

  const handleVerify = async () => {
    if (!solution || solution.metrics.verificationStatus === 'VERIFYING' || verifyControllerRef.current) return;
    if (solution.metrics.source === 'deterministic' || solution.proofSteps.length === 0) {
      setSolveError('There are no structured proof steps to verify.');
      return;
    }

    const controller = new AbortController();
    verifyControllerRef.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, VERIFY_REQUEST_TIMEOUT_MS);

    setSolution({
      ...solution,
      metrics: { ...solution.metrics, verificationStatus: 'VERIFYING' },
    });

    try {
      const response = await fetch(apiUrl('/api/verify-proof'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(solution),
        signal: controller.signal,
      });
      const result = parseVerificationResult(await readApiResponse(response));
      if (controller.signal.aborted || !isMountedRef.current) return;
      setSolution({
        ...solution,
        metrics: { ...solution.metrics, verificationStatus: result.status },
        verification: result,
      });
    } catch (error: unknown) {
      if (!isMountedRef.current || controller.signal.aborted && !timedOut) return;
      const message = timedOut
        ? 'Independent verification timed out. Please try again.'
        : errorMessage(error, 'Independent verification could not run.');
      console.error('[GeoProof] Proof verification request failed:', error);
      setSolveError(message);
      setSolution({
        ...solution,
        metrics: { ...solution.metrics, verificationStatus: 'VERIFICATION_UNAVAILABLE' },
      });
    } finally {
      clearTimeout(timeout);
      if (verifyControllerRef.current === controller) {
        verifyControllerRef.current = null;
      }
    }
  };

  // Handle Reset to initial preset
  const handleReset = () => {
    handleSelectPreset(PRESET_PROBLEMS[0]);
  };

  return (
    <div
      data-theme={darkMode ? 'dark' : 'light'}
      className={`geo-app flex flex-col h-screen w-screen overflow-hidden transition-colors duration-200 ${darkMode ? 'bg-[#111827] text-[#F9FAFB]' : 'bg-slate-100 text-slate-900'}`}
    >
      {/* Top Header Navbar */}
      <HeaderBar
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onOpenArchitecture={() => setIsArchitectureOpen(true)}
        onReset={handleReset}
        modelMode={modelMode}
        setModelMode={setModelMode}
        verificationStatus={solution?.metrics.verificationStatus || 'AI_GENERATED'}
      />

      {/* Main Three-Panel Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* LEFT PANEL: Input Controls */}
        <LeftInputPanel
          textInput={textInput}
          setTextInput={setTextInput}
          imageInput={imageInput}
          setImageInput={setImageInput}
          onSolve={handleSolve}
          onClear={handleClear}
          onSelectPreset={handleSelectPreset}
          isLoading={isLoading}
          pipelineStage={pipelineStage}
          solveError={solveError}
          onOpenCamera={() => setIsCameraOpen(true)}
        />

        {/* CENTER PANEL: Geometry Canvas */}
        <GeometryCanvas
          darkMode={darkMode}
          diagram={solution?.diagram || { points: [], segments: [] }}
          proofSteps={(solution?.proofSteps || []).map((step) => ({
            ...step,
            verified: solution?.metrics.verificationStatus === 'VERIFIED'
              && solution.verification?.verifiedSteps?.includes(step.stepNumber) === true,
          }))}
          activeStepIndex={activeStepIndex}
          setActiveStepIndex={setActiveStepIndex}
          title={solution?.title}
        />

        {/* RIGHT PANEL: Answer & Formal Verification Panel */}
        <RightAnswerPanel
          solution={solution}
          activeStepIndex={activeStepIndex}
          setActiveStepIndex={setActiveStepIndex}
          onVerify={handleVerify}
        />
      </div>

      {/* Modals */}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(base64Img) => {
          setImageInput(base64Img);
        }}
      />

      <NeuroSymbolicArchitectureModal
        isOpen={isArchitectureOpen}
        onClose={() => setIsArchitectureOpen(false)}
      />
    </div>
  );
}
