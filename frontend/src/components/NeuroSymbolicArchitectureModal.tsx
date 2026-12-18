import React from 'react';
import { X, Cpu, ShieldCheck, FileCheck, Layers, GitBranch, ArrowDown, Sparkles } from 'lucide-react';

interface NeuroSymbolicArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NeuroSymbolicArchitectureModal: React.FC<NeuroSymbolicArchitectureModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-[#1F2937] border border-[#374151] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#374151] bg-[#111827]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F9FAFB]">
                GeoProof Neuro-Symbolic Architecture
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Neural Intuition + Symbolic Rigor Pipeline Overview
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#F9FAFB] hover:bg-[#374151]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pipeline Diagram Body */}
        <div className="p-6 space-y-4 bg-[#111827] overflow-y-auto max-h-[75vh]">
          {/* Step 1: Input */}
          <div className="bg-[#1F2937] border border-[#374151] p-4 rounded-xl text-center space-y-1">
            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">
              Stage 0
            </span>
            <h4 className="text-xs font-bold text-[#F9FAFB]">INPUT: Geometry Problem</h4>
            <p className="text-xs text-[#9CA3AF]">
              Natural Language Text + Diagram (e.g. "In △ABC, D is midpoint of BC. Prove AD² = ...") or Image OCR
            </p>
          </div>

          <div className="flex justify-center text-[#374151]">
            <ArrowDown className="w-5 h-5 text-blue-400 animate-bounce" />
          </div>

          {/* Stage 1: Diagram & Text Parser */}
          <div className="bg-[#1F2937] border border-blue-500/40 p-4 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                1
              </span>
              <span className="text-[10px] font-mono text-blue-300 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800">
                FormalGeo Format (JSON)
              </span>
            </div>
            <h4 className="text-xs font-bold text-[#F9FAFB]">Diagram & Text Parser</h4>
            <div className="grid grid-cols-2 gap-2 text-xs text-[#9CA3AF]">
              <div className="bg-[#111827] p-2 rounded-lg border border-[#374151]">
                <span className="font-semibold text-[#F9FAFB]">Tech:</span> OpenCV + Custom Heuristics
              </div>
              <div className="bg-[#111827] p-2 rounded-lg border border-[#374151]">
                <span className="font-semibold text-[#F9FAFB]">Output:</span> Extracted Points, Segments, Relations
              </div>
            </div>
          </div>

          <div className="flex justify-center text-[#374151]">
            <ArrowDown className="w-5 h-5 text-blue-400" />
          </div>

          {/* Stage 2: Neural Guide (Intuition) */}
          <div className="bg-[#1F2937] border border-indigo-500/40 p-4 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                2
              </span>
              <span className="text-[10px] font-mono text-indigo-300 bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-800">
                The "Intuition" Engine
              </span>
            </div>
            <h4 className="text-xs font-bold text-[#F9FAFB]">Neural Guide (Gemini 3.6 Flash)</h4>
            <div className="bg-[#111827] p-2.5 rounded-lg border border-[#374151] text-xs space-y-1">
              <p className="text-[#F9FAFB]">
                <span className="font-semibold text-indigo-400">Task:</span> Predict auxiliary constructions & proof theorem strategy
              </p>
              <p className="text-amber-300 font-mono text-[11px] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400" /> Example AI-generated prediction: "Construct perpendicular line CD from C to AB" (not evaluated)
              </p>
            </div>
          </div>

          <div className="flex justify-center text-[#374151]">
            <ArrowDown className="w-5 h-5 text-emerald-400" />
          </div>

          {/* Stage 3: Symbolic Verifier (Rigor) */}
          <div className="bg-[#1F2937] border border-emerald-500/40 p-4 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                3
              </span>
              <span className="text-[10px] font-mono text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                The "Rigor" Engine
              </span>
            </div>
            <h4 className="text-xs font-bold text-[#F9FAFB]">Symbolic Verifier (SymPy + Euclidean Axioms)</h4>
            <p className="text-xs text-[#9CA3AF]">
              Status: <span className="text-amber-300 font-semibold">Pending independent verifier — no accuracy guarantee</span>
            </p>
            <div className="grid grid-cols-4 gap-1.5 text-[10px] text-center font-mono">
              <div className="bg-[#111827] p-1.5 rounded border border-[#374151] text-slate-300">Euclidean Axioms</div>
              <div className="bg-[#111827] p-1.5 rounded border border-[#374151] text-slate-300">Triangle Theorems</div>
              <div className="bg-[#111827] p-1.5 rounded border border-[#374151] text-slate-300">Circle Properties</div>
              <div className="bg-[#111827] p-1.5 rounded border border-[#374151] text-slate-300">Congruence Rules</div>
            </div>
          </div>

          <div className="flex justify-center text-[#374151]">
            <ArrowDown className="w-5 h-5 text-emerald-400" />
          </div>

          {/* Stage 4: Verifiable Output */}
          <div className="bg-gradient-to-r from-blue-950/90 to-emerald-950/90 border border-emerald-500/60 p-4 rounded-xl text-center space-y-1 shadow-lg">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">
              Stage 4
            </span>
            <h4 className="text-sm font-bold text-white">            OUTPUT: AI-generated proof candidate</h4>
            <p className="text-xs text-blue-200">
              Step-by-step formal proof + Interactive 2D diagram visualization canvas
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-[#374151] bg-[#1F2937] text-right">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
          >
            Close Pipeline Diagram
          </button>
        </div>
      </div>
    </div>
  );
};
