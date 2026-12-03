"use client";

import { useCallback, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Check, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { getCroppedImageDataUrl } from "@/lib/collage";
import type { CropAreaPixels } from "@/lib/types";

interface CropModalProps {
  open: boolean;
  imageSrc: string;
  slotLabel: string;
  aspect: number;
  initialRotation?: number;
  onCancel: () => void;
  onConfirm: (result: {
    croppedUrl: string;
    cropArea: CropAreaPixels;
    rotation: number;
  }) => void;
}

export function CropModal({
  open,
  imageSrc,
  slotLabel,
  aspect,
  initialRotation = 0,
  onCancel,
  onConfirm,
}: CropModalProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(initialRotation);
  const [croppedAreaPixels, setCroppedAreaPixels] =
    useState<CropAreaPixels | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedAreaPixels({
      x: areaPixels.x,
      y: areaPixels.y,
      width: areaPixels.width,
      height: areaPixels.height,
    });
  }, []);

  if (!open || !imageSrc) return null;

  const handleConfirm = async () => {
    if (!croppedAreaPixels) return;
    try {
      setIsProcessing(true);
      const croppedUrl = await getCroppedImageDataUrl(
        imageSrc,
        croppedAreaPixels,
        rotation,
        aspect,
      );
      onConfirm({
        croppedUrl,
        cropArea: croppedAreaPixels,
        rotation,
      });
    } catch (error) {
      console.error("Failed to crop image:", error);
      alert("Gagal memotong foto. Silakan coba lagi.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Potong Foto"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Crop Foto Sebelum Dipasang
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-white">{slotLabel}</h2>
            <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[11px] font-medium text-blue-300">
              Rasio otomatis pas slot
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-white/15 bg-white/10 p-2 text-white transition hover:bg-white/20"
          aria-label="Batal crop"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Crop Canvas Area */}
      <div className="relative flex-1 bg-black">
        <Cropper
          image={imageSrc}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={aspect}
          minZoom={1}
          maxZoom={4}
          showGrid
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onRotationChange={setRotation}
          onCropComplete={onCropComplete}
        />
      </div>

      {/* Controls */}
      <div className="space-y-3 border-t border-white/10 bg-zinc-950 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="text-center text-xs text-zinc-400">
          Geser foto untuk atur posisi • Cubit atau geser slider untuk zoom
        </p>

        <div className="mx-auto flex max-w-xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Zoom slider */}
          <div className="flex flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 hover:bg-white/15"
              aria-label="Perkecil zoom"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom"
              className="h-2 flex-1 cursor-pointer accent-blue-500"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))))}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 hover:bg-white/15"
              aria-label="Perbesar zoom"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="w-11 text-right font-mono text-xs text-zinc-300">
              {zoom.toFixed(1)}x
            </span>
          </div>

          {/* Rotation buttons */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              -90°
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/20"
            >
              <RotateCw className="h-3.5 w-3.5" />
              +90°
            </button>
            <button
              type="button"
              onClick={() => {
                setCrop({ x: 0, y: 0 });
                setZoom(1);
                setRotation(0);
              }}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/15"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Action buttons */}
        <div className="mx-auto flex max-w-xl items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-medium text-zinc-200 transition hover:bg-white/10"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isProcessing || !croppedAreaPixels}
            onClick={handleConfirm}
            className="inline-flex flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {isProcessing ? "Memproses..." : "Gunakan Foto Ini"}
          </button>
        </div>
      </div>
    </div>
  );
}
