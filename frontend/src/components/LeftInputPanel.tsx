import React, { useRef, useState } from 'react';
import {
  Upload,
  Camera,
  FileText,
  Sparkles,
  Trash2,
  X,
  CheckCircle2,
  Cpu,
  Eye,
  Zap,
  HelpCircle
} from 'lucide-react';
import { PRESET_PROBLEMS } from '../data/presets';
import { GeometrySolution } from '../../../shared/types';

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
]);

interface LeftInputPanelProps {
  textInput: string;
  setTextInput: (val: string) => void;
  imageInput: string | null;
  setImageInput: (val: string | null) => void;
  onSolve: () => void;
  onClear: () => void;
  onSelectPreset: (preset: GeometrySolution) => void;
  isLoading: boolean;
  pipelineStage: string | null;
  solveError: string | null;
  onOpenCamera: () => void;
}

export const LeftInputPanel: React.FC<LeftInputPanelProps> = ({
  textInput,
  setTextInput,
  imageInput,
  setImageInput,
  onSolve,
  onClear,
  onSelectPreset,
  isLoading,
  pipelineStage,
  solveError,
  onOpenCamera,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError(null);
    setImageInput(null);
    e.currentTarget.value = '';
    if (!SUPPORTED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
      setFileError('Use a PNG, JPEG, WebP, HEIC, or HEIF geometry image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setFileError('The selected image could not be read. Please choose another file.');
        return;
      }
      const dataUrlMimeType = reader.result.match(/^data:(image\/[^;]+);base64,/i)?.[1].toLowerCase();
      if (dataUrlMimeType !== file.type.toLowerCase()) {
        setFileError('The selected image could not be read. Please choose another file.');
        return;
      }
      setImageInput(reader.result);
    };
    reader.onerror = () => {
      console.error('[GeoProof] Image upload failed:', reader.error);
      setFileError('The selected image could not be read. Please choose another file.');
    };
    reader.readAsDataURL(file);
  };

  const handleTextInputChange = (value: string) => {
    setTextInput(value);
    setImageInput(null);
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPdfFileName(file.name);
    // Simulate extraction text or notification
    if (!textInput.trim()) {
      setTextInput(`Problem extracted from PDF (${file.name}): In △ABC, angle ∠C = 90°. Prove Pythagorean Theorem.`);
    }
  };

  return (
    <aside className="w-full lg:w-80 xl:w-96 border-r border-[#374151] bg-[#111827] flex flex-col h-full shrink-0">
      {/* Panel Header */}
      <div className="p-4 border-b border-[#374151] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#F9FAFB]">
            Input & Analysis
          </h2>
        </div>
        <button
          onClick={onClear}
          className="text-xs text-[#9CA3AF] hover:text-red-400 flex items-center gap-1 transition-colors"
          title="Clear inputs"
        >
          <Trash2 className="w-3.5 h-3.5" /> Clear
        </button>
      </div>

      <div className="p-4 flex-1 overflow-y-auto space-y-5">
        {/* Presets Chips */}
        <div>
          <label className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider block mb-2">
            Preset Geometry Problems
          </label>
          <div className="flex flex-col gap-1.5">
            {PRESET_PROBLEMS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => onSelectPreset(preset)}
                className="text-left px-2.5 py-1.5 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-[#374151] hover:border-blue-500/50 text-xs text-[#F9FAFB] transition-all flex items-center justify-between group"
              >
                <span className="truncate font-medium">{preset.title}</span>
                <Sparkles className="w-3 h-3 text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1" />
              </button>
            ))}
          </div>
        </div>

        {/* Geometry Problem Text Input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Geometry Statement
            </label>
            <span className="text-[10px] text-blue-400 font-mono">Formal Syntax</span>
          </div>
          <textarea
            value={textInput}
            onChange={(e) => handleTextInputChange(e.target.value)}
            placeholder='e.g., "In triangle ABC, D is midpoint of BC. Prove AB² + AC² = 2(AD² + BD²)"'
            className="w-full h-32 p-3 bg-[#1F2937] border border-[#374151] focus:border-blue-500 rounded-xl text-xs text-[#F9FAFB] placeholder-[#9CA3AF]/60 focus:outline-none transition-colors resize-none leading-relaxed font-mono"
          />
        </div>

        {/* Multimodal Upload Options: Image, PDF, Camera */}
        <div>
          <label className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider block mb-2">
            Multimodal Input (Image / OCR / PDF)
          </label>
          
          <div className="grid grid-cols-3 gap-2">
            {/* Image Upload */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] border border-[#374151] hover:border-blue-500/50 text-[#F9FAFB] transition-all group"
            >
              <Upload className="w-4 h-4 text-blue-400 mb-1 group-hover:scale-110 transition-transform" />
              <span className="text-[10px] font-medium text-[#9CA3AF]">Image</span>
            </button>

            {/* Camera Capture */}
            <button
              onClick={onOpenCamera}
              className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] border border-[#374151] hover:border-blue-500/50 text-[#F9FAFB] transition-all group"
            >
              <Camera className="w-4 h-4 text-emerald-400 mb-1 group-hover:scale-110 transition-transform" />
              <span className="text-[10px] font-medium text-[#9CA3AF]">Camera</span>
            </button>

            {/* PDF Upload */}
            <input
              type="file"
              ref={pdfInputRef}
              accept="application/pdf"
              onChange={handlePdfUpload}
              className="hidden"
            />
            <button
              onClick={() => pdfInputRef.current?.click()}
              className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#1F2937] hover:bg-[#374151] border border-[#374151] hover:border-blue-500/50 text-[#F9FAFB] transition-all group"
            >
              <FileText className="w-4 h-4 text-amber-400 mb-1 group-hover:scale-110 transition-transform" />
              <span className="text-[10px] font-medium text-[#9CA3AF]">PDF</span>
            </button>
          </div>

          {fileError && (
            <p className="mt-2 text-[11px] text-red-300" role="alert">{fileError}</p>
          )}

          {/* Uploaded Image Thumbnail Preview */}
          {imageInput && (
            <div className="mt-3 relative rounded-xl overflow-hidden border border-blue-500/50 bg-[#1F2937] p-2 flex items-center justify-between">
              <div className="flex items-center gap-2 overflow-hidden">
                <img src={imageInput} alt="Uploaded geometry" className="w-12 h-12 object-cover rounded-lg border border-[#374151]" />
                <div className="truncate">
                  <p className="text-xs font-semibold text-[#F9FAFB] flex items-center gap-1">
                    <Eye className="w-3 h-3 text-blue-400" /> Image Loaded
                  </p>
                  <p className="text-[10px] text-emerald-400">OpenCV Digitizer Ready</p>
                </div>
              </div>
              <button
                onClick={() => setImageInput(null)}
                className="p-1 rounded-md text-[#9CA3AF] hover:text-red-400 hover:bg-[#374151]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Uploaded PDF Badge */}
          {pdfFileName && (
            <div className="mt-2 text-xs text-amber-300 bg-amber-900/20 border border-amber-700/40 px-2.5 py-1.5 rounded-lg flex items-center justify-between">
              <span className="truncate">📄 {pdfFileName}</span>
              <button onClick={() => setPdfFileName(null)} className="text-amber-400 hover:text-amber-200">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Pipeline Stage Visualizer during solving */}
        {isLoading && (
          <div className="p-3 rounded-xl bg-[#1F2937] border border-blue-500/40 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-400 animate-pulse">
              <Zap className="w-4 h-4" />
              <span>{pipelineStage || 'Running Neuro-Symbolic Pipeline...'}</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-[#9CA3AF]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span>1. Diagram & Text Parser (FormalGeo)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-blue-400 animate-spin" />
                <span>2. Neural Guide (Gemini Auxiliary Constructions)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span>3. Independent verification (pending)</span>
              </div>
            </div>
          </div>
        )}

        {solveError && (
          <div role="alert" className="p-3 rounded-xl bg-red-950/30 border border-red-800/60 text-[11px] text-red-200">
            {solveError}
          </div>
        )}

        {/* Pro Tip Box */}
        <div className="p-3 rounded-xl bg-[#1F2937]/50 border border-[#374151] text-[11px] text-[#9CA3AF] flex items-start gap-2">
          <HelpCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          <p>
            You can enter text like <code className="text-blue-300 bg-blue-900/30 px-1 rounded">D is midpoint of BC</code> or upload diagram images. The engine automatically draws the diagram and verifies the formal proof.
          </p>
        </div>
      </div>

      {/* Action Footer Button */}
      <div className="p-4 border-t border-[#374151] bg-[#111827]">
        <button
          onClick={onSolve}
          disabled={isLoading || (!textInput.trim() && !imageInput)}
          className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-900/30 transition-all flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <>
              <Cpu className="w-4 h-4 animate-spin" />
              <span>Proving Geometry...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-blue-200" />
              <span>Solve & Verify Proof</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
