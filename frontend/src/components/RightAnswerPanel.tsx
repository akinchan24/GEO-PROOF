import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Download,
  Copy,
  Code,
  Zap,
  Check,
  ChevronRight,
  BookOpen,
  Target,
  Clock,
  Sparkles,
  Layers,
  FileCheck,
  LoaderCircle,
  Info,
  AlertTriangle,
  X
} from 'lucide-react';
import { GeometrySolution, VerificationStatus } from '../../../shared/types';
import { MathRenderer, MathText } from './MathRenderer';
import { createSolutionPdfBlob } from '../utils/solutionPdf';

const verificationLabels: Record<VerificationStatus, string> = {
  AI_GENERATED: 'AI-GENERATED',
  CALCULATED: 'CALCULATED · NOT A PROOF',
  VERIFIED: '✓ VERIFIED',
  VERIFICATION_FAILED: '⚠ VERIFICATION FAILED',
  VERIFICATION_UNAVAILABLE: 'VERIFICATION UNAVAILABLE',
  VERIFYING: 'VERIFYING...',
};

const answerStatusLabel = (status: VerificationStatus) =>
  verificationLabels[status];

const proofStepWasVerified = (solution: GeometrySolution, stepNumber: number) =>
  solution.metrics.verificationStatus === 'VERIFIED'
  && solution.verification?.verifiedSteps?.includes(stepNumber) === true;

const proofStepStatus = (solution: GeometrySolution, stepNumber: number): VerificationStatus => {
  const result = solution.verification?.stepResults?.find((item) => item.stepNumber === stepNumber);
  if (result) return result.status;
  if (solution.metrics.source === 'deterministic') return 'CALCULATED';
  if (solution.metrics.verificationStatus === 'VERIFYING') return 'VERIFYING';
  if (proofStepWasVerified(solution, stepNumber)) return 'VERIFIED';
  if (solution.verification?.failedSteps?.includes(stepNumber)) return 'VERIFICATION_FAILED';
  return 'AI_GENERATED';
};

interface RightAnswerPanelProps {
  solution: GeometrySolution | null;
  activeStepIndex: number;
  setActiveStepIndex: (index: number) => void;
  onVerify: () => void;
}

export const RightAnswerPanel: React.FC<RightAnswerPanelProps> = ({
  solution,
  activeStepIndex,
  setActiveStepIndex,
  onVerify,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [pdfState, setPdfState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [pdfMessage, setPdfMessage] = useState('');
  const [expandedTrace, setExpandedTrace] = useState<number | null>(null);
  const [showVerifierInfo, setShowVerifierInfo] = useState(false);
  const pdfObjectUrlsRef = useRef<Set<string>>(new Set());
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      pdfObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      pdfObjectUrlsRef.current.clear();
    };
  }, []);

  if (!solution) {
    return (
      <aside className="w-full lg:w-96 xl:w-[28rem] border-l border-[#374151] bg-[#111827] flex flex-col items-center justify-center p-6 text-center text-[#9CA3AF]">
        <Sparkles className="w-12 h-12 text-blue-500/40 mb-3 animate-pulse" />
        <h3 className="text-sm font-semibold text-[#F9FAFB] mb-1">No Proof Generated Yet</h3>
        <p className="text-xs max-w-xs leading-relaxed">
          Select a preset geometry problem or enter a problem statement on the left panel to trigger the Neuro-Symbolic Engine.
        </p>
      </aside>
    );
  }

  // Copy Markdown / LaTeX solution to clipboard
  const handleCopySolution = async () => {
    let text = `# ${solution.title}\n\n`;
    text += `**Problem Summary:** ${solution.problemSummary}\n\n`;
    text += `**Known Information:**\n${(solution.knownInformation || []).map((k) => `- ${k}`).join('\n')}\n\n`;
    text += `**Goal:** ${solution.unknownGoal}\n\n`;
    text += `**Theorems Used:** ${(solution.theoremsUsed || []).join(', ')}\n\n`;
    text += `## Step-by-Step Proof\n\n`;
    (solution.proofSteps || []).forEach((step) => {
      text += `### Step ${step.stepNumber}\n`;
      text += `${step.statement}\n`;
      if (step.latex) text += `$$ ${step.latex} $$\n`;
      text += `*Reason:* ${step.reason} (${step.theoremUsed || 'Provided by AI; independently unverified'})\n\n`;
    });
    text += `**Final Answer:** ${solution.finalAnswer}\n`;
    if (solution.finalAnswerLatex) text += `$$ ${solution.finalAnswerLatex} $$\n`;
    text += `**Status:** ${verificationLabels[solution.metrics.verificationStatus]}\n`;

    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('[GeoProof] Could not copy the solution:', error);
      setCopied(false);
      setCopyError('Clipboard access is unavailable in this browser.');
    }
  };

  // Export JSON
  const handleExportJSON = () => {
    const jsonString = JSON.stringify(solution, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${solution.id || 'geoproof-solution'}.json`;
    a.click();
  };

  // Download PDF Report using a validated Blob and a temporary object URL.
  const handleDownloadPDF = async () => {
    if (pdfState === 'loading') return;

    setPdfState('loading');
    setPdfMessage('');
    let objectUrl: string | null = null;

    try {
      const blob = createSolutionPdfBlob(solution);
      if (!(blob instanceof Blob) || blob.size === 0 || blob.type !== 'application/pdf') {
        throw new Error('The generated PDF was empty or invalid.');
      }
      const signature = new TextDecoder().decode(await blob.slice(0, 5).arrayBuffer());
      if (signature !== '%PDF-') {
        throw new Error('The generated file did not contain a valid PDF signature.');
      }

      objectUrl = URL.createObjectURL(blob);
      pdfObjectUrlsRef.current.add(objectUrl);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      const filename = `${(solution.id || 'geoproof-solution').replace(/[^a-z0-9._-]/gi, '_')}.pdf`;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      // The browser owns the actual download; keep the object URL alive until unmount.
      setPdfState('idle');
      setPdfMessage('');
    } catch (error) {
      console.error('PDF download failed:', error);
      setPdfState('error');
      setPdfMessage('PDF could not be generated. Please try again.');
      window.setTimeout(() => setPdfState('idle'), 4000);
    } finally {
      objectUrl = null;
    }
  };

  return (
    <aside className="w-full lg:w-96 xl:w-[28rem] border-l border-[#374151] bg-[#111827] flex flex-col h-full shrink-0">
      {/* Panel Header & Action Bar */}
      <div className="p-4 border-b border-[#374151] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#F9FAFB]">
            Answer Panel
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopySolution}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151] flex items-center gap-1"
            title="Copy Solution (Markdown/LaTeX)"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={handleExportJSON}
            className="p-1.5 rounded-lg text-xs font-medium bg-[#1F2937] hover:bg-[#374151] text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151] flex items-center gap-1"
            title="Export FormalGeo JSON"
          >
            <Code className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleDownloadPDF}
            disabled={pdfState === 'loading'}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white shadow-sm flex items-center gap-1"
            title="Download PDF Report"
          >
            {pdfState === 'loading' ? (
              <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{pdfState === 'loading' ? 'Preparing…' : 'PDF'}</span>
          </button>
        </div>
        {copyError && <p className="text-[10px] text-red-300" role="alert">{copyError}</p>}
      </div>
      {pdfMessage && (
        <div
          role="status"
          className={`px-4 py-2 text-[11px] border-b ${
            pdfState === 'error'
              ? 'text-red-300 bg-red-950/30 border-red-800/50'
              : 'text-emerald-300 bg-emerald-950/30 border-emerald-800/50'
          }`}
        >
          {pdfMessage}
        </div>
      )}

      {/* Main Solution Scroll Content */}
      <div className="p-4 flex-1 overflow-y-auto space-y-5">
        {/* Title & Summary */}
        <div className="bg-[#1F2937] border border-[#374151] p-3.5 rounded-xl space-y-2">
          <h3 className="text-sm font-bold text-[#F9FAFB] flex items-start justify-between gap-2">
            <span>{solution.title}</span>
            <span className={`text-[10px] ${solution.metrics.verificationStatus === 'VERIFIED' ? 'text-emerald-300 bg-emerald-950/60 border-emerald-700/60' : solution.metrics.verificationStatus === 'VERIFICATION_FAILED' ? 'text-amber-300 bg-amber-950/60 border-amber-700/60' : 'text-slate-300 bg-slate-800/80 border-slate-600/60'} border px-2 py-0.5 rounded-full uppercase tracking-wider font-mono shrink-0`}>
              {answerStatusLabel(solution.metrics.verificationStatus)}
            </span>
          </h3>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            <MathText>{solution.problemSummary}</MathText>
          </p>
          <p className="text-[10px] text-slate-400">
            Source: {({
              ai_generated: 'AI-generated',
              preset: 'preset example',
              evaluation_engine: 'evaluation engine',
              deterministic: 'deterministic calculation',
            })[solution.metrics.source]}
          </p>
          <p className="text-[10px] text-slate-500">
            {solution.metrics.verificationStatus === 'CALCULATED'
              ? 'Calculated deterministically; no formal proof is claimed.'
              : solution.metrics.verificationStatus === 'AI_GENERATED'
                ? solution.proofSteps.length === 0
                  ? 'Answer only: no structured proof steps were returned. No proof is claimed.'
                  : 'Independent verification has not been performed.'
              : solution.metrics.verificationStatus === 'VERIFICATION_UNAVAILABLE'
                ? 'Independent verification is currently unavailable.'
                : 'Independent mathematical verification is separate from AI generation.'}
          </p>
          {(solution.metrics.verificationStatus === 'AI_GENERATED' || solution.metrics.verificationStatus === 'VERIFICATION_UNAVAILABLE')
            && solution.proofSteps.length > 0 && (
            <button
              onClick={onVerify}
              className="mt-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Verify Proof
            </button>
          )}
          {solution.metrics.verificationStatus === 'VERIFYING' && (
            <div className="mt-1 text-[11px] text-blue-300 flex items-center gap-1.5">
              <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> Verifying proof...
            </div>
          )}
        </div>

        {solution.verification && solution.metrics.verificationStatus !== 'AI_GENERATED' && solution.metrics.verificationStatus !== 'VERIFYING' && (
          <div className="bg-[#1F2937] border border-[#374151] p-3 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-blue-300 uppercase tracking-wider">Verification Results</span>
              <button onClick={() => setShowVerifierInfo(true)} className="text-[10px] text-blue-300 hover:text-blue-200 underline">
                How is this verified?
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div><p className="text-[10px] text-slate-400">Proof Steps</p><p className="font-mono font-bold">{solution.verification.totalSteps}</p></div>
              <div><p className="text-[10px] text-slate-400">Verified Steps</p><p className="font-mono font-bold text-emerald-400">{solution.verification.verifiedSteps.length}</p></div>
              <div><p className="text-[10px] text-slate-400">Failed Steps</p><p className="font-mono font-bold text-amber-300">{solution.verification.failedSteps.length}</p></div>
              <div><p className="text-[10px] text-slate-400">Verification Time</p><p className="font-mono font-bold">{solution.verification.verificationTimeMs}ms</p></div>
            </div>
            <p className="text-[11px] text-slate-300">
              Final goal: {solution.verification.finalGoalEstablished ? '✓ Established' : 'Not established'}
            </p>
            {solution.verification.verificationErrors.length > 0 && (
              <p className="text-[11px] text-amber-300">{solution.verification.verificationErrors[0]}</p>
            )}
          </div>
        )}

        {/* Known Information & Goal */}
        <div className="grid grid-cols-1 gap-3">
          {/* Knowns */}
          <div className="bg-[#1F2937] border border-[#374151] p-3 rounded-xl space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Known Information</span>
            </div>
            <ul className="space-y-1">
              {(solution.knownInformation || []).map((info, idx) => (
                <li key={idx} className="text-xs text-[#F9FAFB] flex items-start gap-1.5">
                  <span className="text-blue-400 font-bold">•</span>
                  <MathText>{info}</MathText>
                </li>
              ))}
            </ul>
          </div>

          {/* Goal */}
          <div className="bg-[#1F2937] border border-[#374151] p-3 rounded-xl space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
              <Target className="w-3.5 h-3.5" />
              <span>Unknown / Goal</span>
            </div>
            <p className="text-xs font-semibold text-[#F9FAFB]">
              <MathText>{solution.unknownGoal}</MathText>
            </p>
          </div>
        </div>

        {/* Theorems Used Badges */}
        {(solution.theoremsUsed || []).length > 0 && (
          <div>
            <label className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider block mb-1.5">
              Theorems Used
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(solution.theoremsUsed || []).map((thm, i) => (
                <span
                  key={i}
                  className="text-[11px] font-medium bg-blue-950/70 text-blue-300 border border-blue-800/60 px-2.5 py-1 rounded-lg flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-blue-400" />
                  {thm}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Step-by-Step Proof Cards */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-400" />
              <span>Step-by-Step Solution</span>
            </label>
            <span className="text-[10px] text-emerald-400 font-mono">
              {`${(solution.proofSteps || []).length} Steps`}
            </span>
          </div>

          <div className="space-y-2.5">
            {solution.proofSteps.length === 0 && (
              <p className="rounded-lg border border-slate-700 bg-slate-800/50 p-3 text-xs leading-relaxed text-slate-300">
                No worked steps were returned for this answer. Try asking for the formula, substitution, and calculation.
              </p>
            )}
            {(solution.proofSteps || []).map((step, idx) => {
              const isActive = idx === activeStepIndex;
              return (
                <div
                  key={step.stepNumber}
                  onClick={() => setActiveStepIndex(idx)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                    isActive
                      ? 'bg-[#1F2937] border-blue-500 shadow-md ring-1 ring-blue-500/30'
                      : 'bg-[#1F2937]/70 border-[#374151] hover:border-slate-500'
                  }`}
                >
                  {/* Step Card Header */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-md font-mono ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#111827] text-[#9CA3AF] border border-[#374151]'
                      }`}
                    >
                      Step {step.stepNumber}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {step.theoremUsed && (
                        <span className="text-[10px] text-blue-300 bg-blue-950/60 border border-blue-800/50 px-1.5 py-0.5 rounded">
                          {step.theoremUsed}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-semibold ${proofStepStatus(solution, step.stepNumber) === 'VERIFIED' ? 'text-emerald-400 bg-emerald-950/60 border-emerald-700/50' : proofStepStatus(solution, step.stepNumber) === 'VERIFICATION_FAILED' ? 'text-amber-300 bg-amber-950/60 border-amber-700/50' : 'text-slate-300 bg-slate-800/80 border-slate-600/60'} border px-1.5 py-0.5 rounded flex items-center gap-0.5`}
                        title={proofStepStatus(solution, step.stepNumber) === 'VERIFIED'
                          ? 'This proof step was checked by the independent verifier.'
                          : proofStepStatus(solution, step.stepNumber) === 'VERIFICATION_FAILED'
                            ? 'The independent verifier could not validate this proof step.'
                            : proofStepStatus(solution, step.stepNumber) === 'CALCULATED'
                              ? 'This is a deterministic calculation step, not a formally verified proof.'
                          : 'This proof step was generated by the selected AI model. Independent mathematical verification is not currently available.'}
                      >
                        {proofStepStatus(solution, step.stepNumber) === 'VERIFIED' ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : proofStepStatus(solution, step.stepNumber) === 'VERIFICATION_FAILED' ? <AlertTriangle className="w-3 h-3 text-amber-300" /> : <Info className="w-3 h-3 text-slate-400" />} {proofStepStatus(solution, step.stepNumber) === 'VERIFICATION_FAILED' ? '✕ FAILED' : answerStatusLabel(proofStepStatus(solution, step.stepNumber))}
                      </span>
                    </div>
                  </div>

                  {/* Statement */}
                  <p className="text-xs text-[#F9FAFB] leading-relaxed mb-1 font-medium">
                    <MathText>{step.statement}</MathText>
                  </p>

                  {/* Formula LaTeX if available */}
                  {step.latex && (
                    <div className="my-2 p-2 rounded-lg bg-[#111827] border border-[#374151] font-mono text-xs text-blue-300 overflow-x-auto">
                      <MathRenderer latex={step.latex} displayMode />
                    </div>
                  )}

                  {/* Reason Justification */}
                  <p className="text-[11px] text-[#9CA3AF] italic flex items-center gap-1">
                    <ChevronRight className="w-3 h-3 text-blue-400 shrink-0" />
                    <span>Reason: <MathText>{step.reason}</MathText></span>
                  </p>
                  {solution.verification?.stepResults?.find((result) => result.stepNumber === step.stepNumber) && (
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        setExpandedTrace(expandedTrace === step.stepNumber ? null : step.stepNumber);
                      }}
                      className="mt-2 text-[10px] text-blue-300 hover:text-blue-200"
                    >
                      {expandedTrace === step.stepNumber
                        ? 'Hide verification detail'
                        : proofStepStatus(solution, step.stepNumber) === 'VERIFIED'
                          ? 'Why is this valid?'
                          : 'View verification detail'}
                    </button>
                  )}
                  {expandedTrace === step.stepNumber && (
                    <div className="mt-2 p-2 rounded-lg bg-[#111827] border border-[#374151] text-[10px] text-slate-300 space-y-1">
                      <p className="font-semibold text-blue-300 uppercase">Verification trace</p>
                      <p>Rule: {solution.verification?.stepResults?.find((result) => result.stepNumber === step.stepNumber)?.rule}</p>
                      <p>Reason: {solution.verification?.stepResults?.find((result) => result.stepNumber === step.stepNumber)?.reason}</p>
                      {solution.verification?.stepResults?.find((result) => result.stepNumber === step.stepNumber)?.error && (
                        <p className="text-amber-300">Error: {solution.verification?.stepResults?.find((result) => result.stepNumber === step.stepNumber)?.error}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {showVerifierInfo && (
            <div className="absolute inset-0 z-20 bg-black/60 flex items-center justify-center p-5">
              <div className="bg-[#1F2937] border border-[#4B5563] rounded-xl p-5 max-w-sm shadow-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">How is this verified?</h3>
                  <button onClick={() => setShowVerifierInfo(false)} aria-label="Close"><X className="w-4 h-4 text-slate-400" /></button>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  The AI generates a candidate proof. GEO-PROOF then converts it into structured steps and independently checks supported definitions and relationships. Unsupported rules are reported as unavailable.
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  The AI does not decide whether its own proof is correct. Only the independent verifier can produce a verified or failed result.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Final Result Card & Q.E.D. */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-blue-950/80 to-indigo-950/80 border border-blue-500/50 space-y-2 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-300 uppercase tracking-wider">
              Final Result
            </span>
            <span className={`text-xs font-extrabold ${solution.metrics.verificationStatus === 'VERIFIED' ? 'text-emerald-400 bg-emerald-950/80 border-emerald-600' : solution.metrics.verificationStatus === 'VERIFICATION_FAILED' ? 'text-amber-300 bg-amber-950/60 border-amber-700' : 'text-slate-300 bg-slate-800/80 border-slate-600'} border px-2.5 py-0.5 rounded-full font-mono`}>
              {answerStatusLabel(solution.metrics.verificationStatus)}
            </span>
          </div>
          <p className="text-sm font-bold text-white font-mono leading-snug">
            {solution.finalAnswerLatex ? (
              <MathRenderer latex={solution.finalAnswerLatex} displayMode />
            ) : (
              <MathText>{solution.finalAnswer}</MathText>
            )}
          </p>
        </div>

        {/* Generation and Verification Measurements */}
        <div className="bg-[#1F2937] border border-[#374151] p-3 rounded-xl space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold text-[11px] uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Verification status</span>
          </div>

          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            {answerStatusLabel(solution.metrics.verificationStatus)}
          </p>

          {solution.provider && (
            <div className="border-t border-[#374151] pt-2 text-[11px] text-blue-300">
              Powered by <span className="font-semibold">{solution.provider.providerDisplayName}</span>
              {' · '}
              <span className="font-semibold">{solution.provider.modelDisplayName}</span>
              {solution.provider.fallbackUsed ? ' · Fallback' : ''}
              {solution.provider.fallbackReason && (
                <p className="mt-1 text-[10px] text-slate-400">{solution.provider.fallbackReason}</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#374151] text-center">
            <div>
              <p className="text-[10px] text-[#9CA3AF]">Generation Time</p>
              <p className="font-mono font-bold text-blue-400 text-xs flex items-center justify-center gap-0.5">
                <Clock className="w-3 h-3" /> {solution.metrics.executionTimeMs === null ? 'Not measured' : `${solution.metrics.executionTimeMs}ms`}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#9CA3AF]">Verification Time</p>
              <p className="font-mono font-bold text-emerald-400 text-xs">
                {solution.verification?.verificationTimeMs === undefined ? 'Not measured' : `${solution.verification.verificationTimeMs}ms`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
