"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Upload, X } from "lucide-react";

interface CameraModalProps {
  slotLabel: string;
  onClose: () => void;
  onCapture: (imageDataUrl: string) => void;
  onFallbackFile: (file: File) => void;
}

export function CameraModal({
  slotLabel,
  onClose,
  onCapture,
  onFallbackFile,
}: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment",
  );
  const [status, setStatus] = useState<"starting" | "ready" | "error">(
    "starting",
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const initCamera = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setStatus("error");
          setErrorMsg(
            "Kamera browser langsung tidak tersedia (biasanya karena akses bukan HTTPS/localhost). Gunakan tombol Kamera HP / Galeri di bawah.",
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (!cancelled) {
            setStatus("ready");
            setErrorMsg(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Tidak dapat mengakses kamera.";
          setStatus("error");
          setErrorMsg(
            `Akses kamera gagal (${message}). Pastikan izin kamera diizinkan, atau gunakan kamera bawaan perangkat.`,
          );
        }
      }
    };

    void initCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode]);

  const handleToggleCamera = () => {
    stopStream();
    setStatus("starting");
    setErrorMsg(null);
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
    stopStream();
    onCapture(dataUrl);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Kamera"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Ambil Foto
          </p>
          <p className="text-sm font-semibold text-white">{slotLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleCamera}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/20"
            title="Ganti kamera depan/belakang"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{facingMode === "environment" ? "Belakang" : "Depan"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="rounded-lg border border-white/15 bg-white/10 p-2 text-white transition hover:bg-white/20"
            aria-label="Tutup kamera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-contain ${
            facingMode === "user" ? "-scale-x-100" : ""
          }`}
        />

        {status === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            <p className="text-sm text-zinc-200">Menyalakan kamera...</p>
          </div>
        )}

        {status === "error" && errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-zinc-950/95 px-6 text-center">
            <div className="rounded-full bg-amber-500/15 p-3 text-amber-400">
              <Camera className="h-8 w-8" />
            </div>
            <p className="max-w-md text-sm leading-relaxed text-zinc-200">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-500"
            >
              <Upload className="h-4 w-4" />
              Buka Kamera HP / Pilih Foto
            </button>
          </div>
        )}
      </div>

      {/* Bottom Shutter Bar */}
      <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-zinc-950 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => fallbackInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-medium text-zinc-100 transition hover:bg-white/20"
        >
          <Upload className="h-4 w-4" />
          <span className="hidden sm:inline">Kamera Native / File</span>
          <span className="sm:hidden">Kamera HP</span>
        </button>

        <button
          type="button"
          disabled={status !== "ready"}
          onClick={handleSnap}
          aria-label="Jepret foto"
          className="group relative flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-white/20 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="h-12 w-12 rounded-full bg-white transition group-hover:bg-zinc-100" />
        </button>

        <div className="w-[88px] text-right text-xs text-zinc-400">
          {status === "ready" ? "Siap jepret" : ""}
        </div>
      </div>

      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            stopStream();
            onFallbackFile(file);
          }
          e.target.value = "";
        }}
      />
    </div>
  );
}
