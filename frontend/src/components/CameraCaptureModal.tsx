import React, { useRef, useState, useEffect } from 'react';
import { Camera, X, RefreshCw, CheckCircle } from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (base64Image: string) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const startCamera = async () => {
    setError(null);
    setCapturedImage(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setError('Unable to access camera. Please check browser permissions or upload an image file.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  };

  const takeSnapshot = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      setCapturedImage(dataUrl);
    }
  };

  const handleConfirm = () => {
    if (capturedImage) {
      onCapture(capturedImage);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-[#1F2937] border border-[#374151] rounded-xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#374151]">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-[#F9FAFB]">Camera Capture</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[#9CA3AF] hover:text-[#F9FAFB] hover:bg-[#374151]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 flex flex-col items-center justify-center min-h-[300px] bg-[#111827] relative">
          {error ? (
            <div className="text-center p-6 text-red-400 text-xs">
              <p className="font-semibold mb-2">Camera Error</p>
              <p>{error}</p>
            </div>
          ) : capturedImage ? (
            <div className="relative w-full rounded-lg overflow-hidden border border-[#374151]">
              <img src={capturedImage} alt="Captured Geometry" className="w-full h-auto object-contain max-h-[360px]" />
              <div className="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle className="w-3 h-3" /> Captured
              </div>
            </div>
          ) : (
            <div className="relative w-full rounded-lg overflow-hidden bg-black flex items-center justify-center border border-[#374151]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full h-auto max-h-[360px] object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              {/* Target reticle */}
              <div className="absolute inset-8 border-2 border-dashed border-blue-400/50 rounded-lg pointer-events-none flex items-center justify-center">
                <span className="text-[10px] text-blue-300 bg-black/60 px-2 py-1 rounded">
                  Align Geometry Diagram in Frame
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-[#374151] flex items-center justify-between bg-[#1F2937]">
          {capturedImage ? (
            <>
              <button
                onClick={() => setCapturedImage(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9CA3AF] hover:text-[#F9FAFB] border border-[#374151] rounded-lg hover:bg-[#374151]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retake
              </button>
              <button
                onClick={handleConfirm}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg shadow-sm"
              >
                Use Photo
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium text-[#9CA3AF] hover:text-[#F9FAFB]"
              >
                Cancel
              </button>
              <button
                onClick={takeSnapshot}
                disabled={!!error}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg shadow-sm"
              >
                <Camera className="w-3.5 h-3.5" /> Snap Photo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
