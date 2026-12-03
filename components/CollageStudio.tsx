"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Clock,
  Crop,
  Download,
  ImagePlus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { CameraModal } from "@/components/CameraModal";
import { CropModal } from "@/components/CropModal";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DEFAULT_TAG_PRESETS,
  SLOT_ORDER,
  formatWatermarkTimestamp,
  getDefaultTagForSlot,
  getSlotDefinitions,
  getWatermarkMetrics,
  renderCollageToBlob,
} from "@/lib/collage";
import type {
  CollageSettings,
  CropAreaPixels,
  SlotId,
  SlotPhoto,
} from "@/lib/types";

const CUSTOM_TAGS_STORAGE_KEY = "sugata_oki_custom_tags_v1";
const DEFAULT_TAG_STORAGE_KEY = "sugata_oki_default_tag_v1";
const EMPTY_SUBSCRIBE = () => () => { };

function getInitialSavedTags(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_TAG_PRESETS];
  try {
    const raw = localStorage.getItem(CUSTOM_TAGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((t): t is string => typeof t === "string");
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [...DEFAULT_TAG_PRESETS];
}

function getInitialDefaultTag(): string {
  if (typeof window === "undefined") return DEFAULT_TAG_PRESETS[0];
  try {
    return localStorage.getItem(DEFAULT_TAG_STORAGE_KEY) || DEFAULT_TAG_PRESETS[0];
  } catch {
    return DEFAULT_TAG_PRESETS[0];
  }
}

interface PendingCrop {
  slotId: SlotId;
  imageSrc: string;
  timestampText: string;
  fileName?: string;
  isObjectUrl: boolean;
  initialRotation: number;
}

export function CollageStudio() {
  const [photos, setPhotos] = useState<Partial<Record<SlotId, SlotPhoto>>>({});
  const [activeSlot, setActiveSlot] = useState<SlotId>("top-left");
  const [swapSourceSlot, setSwapSourceSlot] = useState<SlotId | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<SlotId | null>(null);

  const [defaultTagOverride, setDefaultTagOverride] = useState<string | null>(
    null,
  );
  const [savedTagsOverride, setSavedTagsOverride] = useState<string[] | null>(
    null,
  );
  const [settings, setSettings] = useState<Omit<CollageSettings, "defaultTag">>({
    showWatermark: true,
    watermarkShadow: "soft",
    paddingScale: "normal",
  });

  const isClient = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false,
  );
  const canNativeShare = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );

  const defaultTag =
    defaultTagOverride ?? (isClient ? getInitialDefaultTag() : DEFAULT_TAG_PRESETS[0]);
  const savedTags =
    savedTagsOverride ?? (isClient ? getInitialSavedTags() : [...DEFAULT_TAG_PRESETS]);

  const fullSettings: CollageSettings = useMemo(
    () => ({ ...settings, defaultTag }),
    [settings, defaultTag],
  );

  const [cameraSlot, setCameraSlot] = useState<SlotId | null>(null);
  const [pendingCrop, setPendingCrop] = useState<PendingCrop | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetSlotRef = useRef<SlotId>("top-left");

  // Auto-hide toast notification
  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const slots = useMemo(
    () => getSlotDefinitions(settings.paddingScale),
    [settings.paddingScale],
  );

  const filledCount = SLOT_ORDER.filter((id) => Boolean(photos[id])).length;
  const activePhoto = photos[activeSlot];
  const activeSlotDef = slots[activeSlot];

  const updateDefaultTag = (newTag: string) => {
    setDefaultTagOverride(newTag);
    try {
      localStorage.setItem(DEFAULT_TAG_STORAGE_KEY, newTag);
    } catch {
      // Ignore
    }
  };

  const saveTagPreset = (tag: string) => {
    const trimmed = tag.trim();
    if (!trimmed) return;
    if (!savedTags.includes(trimmed)) {
      const next = [trimmed, ...savedTags].slice(0, 8);
      setSavedTagsOverride(next);
      try {
        localStorage.setItem(CUSTOM_TAGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
    setToastMsg("Preset tag disimpan.");
  };

  const openUploadForSlot = (slotId: SlotId) => {
    uploadTargetSlotRef.current = slotId;
    setActiveSlot(slotId);
    uploadInputRef.current?.click();
  };

  const startCropFromFile = (file: File, slotId: SlotId) => {
    if (!file.type.startsWith("image/")) {
      setToastMsg("Pilih file gambar (JPG, PNG, WEBP, HEIC).");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setActiveSlot(slotId);
    setPendingCrop({
      slotId,
      imageSrc: objectUrl,
      timestampText: formatWatermarkTimestamp(new Date()),
      fileName: file.name,
      isObjectUrl: true,
      initialRotation: 0,
    });
  };

  const startCropFromDataUrl = (dataUrl: string, slotId: SlotId) => {
    setActiveSlot(slotId);
    setPendingCrop({
      slotId,
      imageSrc: dataUrl,
      timestampText: formatWatermarkTimestamp(new Date()),
      isObjectUrl: false,
      initialRotation: 0,
    });
  };

  const handleRecropSlot = (slotId: SlotId) => {
    const existing = photos[slotId];
    if (!existing) return;
    setActiveSlot(slotId);
    setPendingCrop({
      slotId,
      imageSrc: existing.sourceUrl,
      timestampText: existing.timestampText,
      fileName: existing.fileName,
      isObjectUrl: false, // Keep existing sourceUrl alive on cancel
      initialRotation: existing.rotation,
    });
  };

  const handleConfirmCrop = ({
    croppedUrl,
    cropArea,
    rotation,
  }: {
    croppedUrl: string;
    cropArea: CropAreaPixels;
    rotation: number;
  }) => {
    if (!pendingCrop) return;
    const { slotId, imageSrc, timestampText, fileName } = pendingCrop;

    setPhotos((prev) => {
      const existing = prev[slotId];
      // Revoke old sourceUrl only if we replaced it with a new source
      if (
        existing &&
        existing.sourceUrl !== imageSrc &&
        existing.sourceUrl.startsWith("blob:")
      ) {
        URL.revokeObjectURL(existing.sourceUrl);
      }

      return {
        ...prev,
        [slotId]: {
          sourceUrl: imageSrc,
          croppedUrl,
          cropArea,
          rotation,
          timestampText: existing?.sourceUrl === imageSrc ? existing.timestampText : timestampText,
          tagText:
            existing?.sourceUrl === imageSrc
              ? existing.tagText
              : getDefaultTagForSlot(slotId, defaultTag),
          fileName: fileName ?? existing?.fileName,
        },
      };
    });

    setPendingCrop(null);
    setToastMsg(`${slots[slotId].shortLabel} berhasil dipasang.`);
  };

  const handleCancelCrop = () => {
    if (pendingCrop?.isObjectUrl && pendingCrop.imageSrc.startsWith("blob:")) {
      URL.revokeObjectURL(pendingCrop.imageSrc);
    }
    setPendingCrop(null);
  };

  const handleRemoveSlot = (slotId: SlotId) => {
    setPhotos((prev) => {
      const target = prev[slotId];
      if (target?.sourceUrl.startsWith("blob:")) {
        URL.revokeObjectURL(target.sourceUrl);
      }
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
    if (swapSourceSlot === slotId) setSwapSourceSlot(null);
  };

  const handleSlotClick = (slotId: SlotId) => {
    if (swapSourceSlot) {
      if (swapSourceSlot === slotId) {
        setSwapSourceSlot(null);
        return;
      }
      setPhotos((prev) => {
        const a = prev[swapSourceSlot];
        const b = prev[slotId];
        const next = { ...prev };
        if (b) next[swapSourceSlot] = b;
        else delete next[swapSourceSlot];
        if (a) next[slotId] = a;
        else delete next[slotId];
        return next;
      });
      setToastMsg(
        `Posisi ${slots[swapSourceSlot].shortLabel} dan ${slots[slotId].shortLabel} ditukar.`,
      );
      setSwapSourceSlot(null);
      setActiveSlot(slotId);
      return;
    }
    setActiveSlot(slotId);
  };

  const handleUpdatePhotoField = (
    slotId: SlotId,
    field: "timestampText" | "tagText",
    value: string,
  ) => {
    setPhotos((prev) => {
      const target = prev[slotId];
      if (!target) return prev;
      return {
        ...prev,
        [slotId]: {
          ...target,
          [field]: value,
        },
      };
    });
  };

  const applyDefaultTagToAll = () => {
    setPhotos((prev) => {
      const next = { ...prev };
      for (const id of SLOT_ORDER) {
        if (next[id]) {
          next[id] = {
            ...next[id],
            tagText: getDefaultTagForSlot(id, defaultTag),
          };
        }
      }
      return next;
    });
    setToastMsg("Tag default diterapkan ke semua foto yang terisi.");
  };

  const handleResetAll = () => {
    if (filledCount === 0) return;
    if (!window.confirm("Hapus semua foto dari kolase saat ini?")) return;
    Object.values(photos).forEach((photo) => {
      if (photo?.sourceUrl.startsWith("blob:")) {
        URL.revokeObjectURL(photo.sourceUrl);
      }
    });
    setPhotos({});
    setSwapSourceSlot(null);
    setToastMsg("Semua slot foto dikosongkan.");
  };

  const buildFileName = (ext: "jpg" | "png") => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    return `kolase-dokumentasi-${y}${m}${d}-${hh}${mm}.${ext}`;
  };

  const handleExport = async (format: "image/jpeg" | "image/png") => {
    if (filledCount === 0) {
      setToastMsg("Tambahkan minimal 1 foto terlebih dahulu.");
      return;
    }
    try {
      setIsExporting(true);
      const blob = await renderCollageToBlob(photos, fullSettings, format);
      const ext = format === "image/jpeg" ? "jpg" : "png";
      const fileName = buildFileName(ext);
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToastMsg(`Kolase berhasil didownload (${ext.toUpperCase()}).`);
    } catch (err) {
      console.error(err);
      setToastMsg("Terjadi kesalahan saat mengekspor kolase.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleShare = async () => {
    if (filledCount === 0) {
      setToastMsg("Tambahkan minimal 1 foto terlebih dahulu.");
      return;
    }
    try {
      setIsExporting(true);
      const blob = await renderCollageToBlob(photos, fullSettings, "image/jpeg");
      const file = new File([blob], buildFileName("jpg"), {
        type: "image/jpeg",
      });

      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        await handleExport("image/jpeg");
        return;
      }

      await navigator.share({
        title: "Kolase Foto Dokumentasi",
        files: [file],
      });
    } catch (err) {
      // User cancelled share or share failed
      if (err instanceof Error && err.name !== "AbortError") {
        await handleExport("image/jpeg");
      }
    } finally {
      setIsExporting(false);
    }
  };

  const getSlotRectPercent = (slotId: SlotId) => {
    const r = slots[slotId].rect;
    return {
      left: `${(r.x / CANVAS_WIDTH) * 100}%`,
      top: `${(r.y / CANVAS_HEIGHT) * 100}%`,
      width: `${(r.width / CANVAS_WIDTH) * 100}%`,
      height: `${(r.height / CANVAS_HEIGHT) * 100}%`,
    };
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Kolase Dokumentasi Foto
              </h1>
              <p className="text-xs text-slate-500">
                Potret / Upload → Crop → Timestamp &amp; Tag → Download Kolase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${filledCount === 3
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-slate-100 text-slate-600"
                }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {filledCount}/3 Foto
            </span>

            {filledCount > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-red-600"
                title="Kosongkan semua foto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-5 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Left/Top: Live WYSIWYG Collage Preview */}
        <section className="space-y-3 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                Preview Kolase (2 Atas + 1 Bawah Lebar)
              </h2>
              <p className="text-xs text-slate-500">
                {swapSourceSlot
                  ? `Pilih slot tujuan untuk menukar posisi dengan ${slots[swapSourceSlot].shortLabel}`
                  : "Ketuk atau seret foto ke salah satu kotak di bawah ini"}
              </p>
            </div>

            {swapSourceSlot && (
              <button
                type="button"
                onClick={() => setSwapSourceSlot(null)}
                className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
              >
                Batal Tukar Posisi
              </button>
            )}
          </div>

          {/* White Paper Collage Canvas Preview */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-3">
            <div
              className="relative w-full bg-white shadow-inner ring-1 ring-slate-200/80"
              style={{
                aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}`,
                containerType: "inline-size",
              }}
            >
              {SLOT_ORDER.map((slotId, index) => {
                const slot = slots[slotId];
                const photo = photos[slotId];
                const isSelected = activeSlot === slotId;
                const isSwapOrigin = swapSourceSlot === slotId;
                const isDragOver = dragOverSlot === slotId;
                const rectStyle = getSlotRectPercent(slotId);

                return (
                  <div
                    key={slotId}
                    style={rectStyle}
                    onClick={() => handleSlotClick(slotId)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSlot(slotId);
                    }}
                    onDragLeave={() => setDragOverSlot(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSlot(null);
                      const file = e.dataTransfer.files?.[0];
                      if (file) startCropFromFile(file, slotId);
                    }}
                    className={`group absolute overflow-hidden transition-all ${photo
                      ? "cursor-pointer bg-slate-900"
                      : "flex flex-col items-center justify-center border-2 border-dashed bg-slate-50/90"
                      } ${isSwapOrigin
                        ? "ring-4 ring-amber-400"
                        : isSelected
                          ? "ring-2 ring-blue-600 ring-offset-1"
                          : "border-slate-300 hover:border-blue-400"
                      } ${isDragOver ? "border-blue-600 bg-blue-50/90" : ""}`}
                  >
                    {photo ? (
                      <>
                        {/* Cropped image */}
                        <Image
                          src={photo.croppedUrl}
                          alt={slot.label}
                          fill
                          unoptimized
                          className="object-cover select-none"
                        />

                        {/* Live Watermark Overlay matching Canvas Export */}
                        {settings.showWatermark && (() => {
                          const wm = getWatermarkMetrics(slot.rect);
                          const fontCqw = (wm.fontSize / CANVAS_WIDTH) * 100;
                          const padXCqw = (wm.padX / CANVAS_WIDTH) * 100;
                          const padYCqw = (wm.padY / CANVAS_WIDTH) * 100;
                          const textShadow =
                            settings.watermarkShadow === "strong"
                              ? "1px 1.5px 6px rgba(0,0,0,0.88)"
                              : "1px 1.5px 4px rgba(0,0,0,0.68)";

                          return (
                            <div
                              className={`pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end ${
                                settings.watermarkShadow === "strong"
                                  ? "bg-gradient-to-t from-black/50 via-black/20 to-transparent pt-6"
                                  : ""
                              }`}
                              style={{
                                paddingLeft: `${padXCqw}cqw`,
                                paddingRight: `${padXCqw}cqw`,
                                paddingBottom: `${padYCqw}cqw`,
                              }}
                            >
                              {photo.timestampText.trim() && (
                                <p
                                  className="truncate font-sans font-normal leading-[1.22] text-white"
                                  style={{
                                    fontSize: `${fontCqw}cqw`,
                                    textShadow,
                                  }}
                                >
                                  {photo.timestampText}
                                </p>
                              )}
                              {photo.tagText.trim() && (
                                <p
                                  className="truncate font-sans font-normal leading-[1.22] text-white"
                                  style={{
                                    fontSize: `${fontCqw}cqw`,
                                    textShadow,
                                  }}
                                >
                                  {photo.tagText}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        {/* Top-left slot number badge */}
                        <span className="absolute left-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                          #{index + 1}
                        </span>

                        {/* Quick Floating Actions on Selected / Hover */}
                        <div
                          className={`absolute right-1.5 top-1.5 flex items-center gap-1 transition-opacity ${isSelected
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                            }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleRecropSlot(slotId)}
                            className="rounded-md bg-black/70 p-1.5 text-white backdrop-blur-sm transition hover:bg-blue-600"
                            title="Crop ulang"
                          >
                            <Crop className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSwapSourceSlot((prev) =>
                                prev === slotId ? null : slotId,
                              )
                            }
                            className={`rounded-md p-1.5 text-white backdrop-blur-sm transition ${isSwapOrigin
                              ? "bg-amber-500"
                              : "bg-black/70 hover:bg-amber-500"
                              }`}
                            title="Tukar posisi dengan slot lain"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(slotId)}
                            className="rounded-md bg-black/70 p-1.5 text-white backdrop-blur-sm transition hover:bg-red-600"
                            title="Hapus foto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div
                        className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center sm:gap-1.5 sm:p-2"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlot(slotId);
                        }}
                      >
                        <span className="max-w-full truncate rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 sm:px-2 sm:text-xs">
                          <span className="sm:hidden">#{index + 1}</span>
                          <span className="hidden sm:inline">
                            #{index + 1} {slot.shortLabel}
                          </span>
                        </span>

                        <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSlot(slotId);
                              setCameraSlot(slotId);
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-1.5 py-1 text-[10px] font-semibold text-white shadow-sm transition hover:bg-blue-500 sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-xs"
                          >
                            <Camera className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            <span>Foto</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openUploadForSlot(slotId);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-xs"
                          >
                            <Upload className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            <span>Upload</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Export / Download Bar */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-500">
              <p className="font-semibold text-slate-800">
                Hasil Resolusi HD ({CANVAS_WIDTH} × {CANVAS_HEIGHT} px)
              </p>
              <p>Latar putih rapi, siap kirim laporan atau WA.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canNativeShare && (
                <button
                  type="button"
                  disabled={isExporting || filledCount === 0}
                  onClick={handleShare}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
                >
                  <Share2 className="h-4 w-4" />
                  Bagikan
                </button>
              )}

              <button
                type="button"
                disabled={isExporting || filledCount === 0}
                onClick={() => handleExport("image/png")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                PNG
              </button>

              <button
                type="button"
                disabled={isExporting || filledCount === 0}
                onClick={() => handleExport("image/jpeg")}
                className="inline-flex flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
              >
                <Download className="h-4 w-4" />
                {isExporting ? "Menyimpan..." : "Download Kolase (JPG)"}
              </button>
            </div>
          </div>
        </section>

        {/* Right/Bottom: Slot Editor & Global Settings */}
        <aside className="space-y-4 lg:col-span-5 xl:col-span-4">
          {/* Active Slot Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Edit Foto &amp; Watermark
              </h2>
              <span className="text-xs font-medium text-blue-600">
                {activeSlotDef.shortLabel}
              </span>
            </div>

            {/* Slot Tabs */}
            <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {SLOT_ORDER.map((slotId, idx) => {
                const isActive = activeSlot === slotId;
                const hasPhoto = Boolean(photos[slotId]);
                return (
                  <button
                    key={slotId}
                    type="button"
                    onClick={() => setActiveSlot(slotId)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${isActive
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${hasPhoto ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                    />
                    <span className="truncate">
                      {idx + 1}. {slots[slotId].shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Slot Actions */}
            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCameraSlot(activeSlot)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
              >
                <Camera className="h-4 w-4" />
                {activePhoto ? "Foto Ulang" : "Ambil Kamera"}
              </button>
              <button
                type="button"
                onClick={() => openUploadForSlot(activeSlot)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ImagePlus className="h-4 w-4" />
                {activePhoto ? "Ganti Upload" : "Upload Foto"}
              </button>
            </div>

            {activePhoto ? (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRecropSlot(activeSlot)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Ulang
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSwapSourceSlot((prev) =>
                        prev === activeSlot ? null : activeSlot,
                      )
                    }
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${swapSourceSlot === activeSlot
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Tukar Posisi
                  </button>
                </div>

                {/* Timestamp Input */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="slot-timestamp"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                    >
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Tanggal &amp; Jam Watermark
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdatePhotoField(
                          activeSlot,
                          "timestampText",
                          formatWatermarkTimestamp(new Date()),
                        )
                      }
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Pakai Waktu Sekarang
                    </button>
                  </div>
                  <input
                    id="slot-timestamp"
                    type="text"
                    autoComplete="off"
                    suppressHydrationWarning
                    value={activePhoto.timestampText}
                    onChange={(e) =>
                      handleUpdatePhotoField(
                        activeSlot,
                        "timestampText",
                        e.target.value,
                      )
                    }
                    placeholder="1 December 2026 at 16.31.39"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Tag Input */}
                <div>
                  <label
                    htmlFor="slot-tag"
                    className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    Tag / Keterangan Foto Ini
                  </label>
                  <input
                    id="slot-tag"
                    type="text"
                    autoComplete="off"
                    suppressHydrationWarning
                    value={activePhoto.tagText}
                    onChange={(e) =>
                      handleUpdatePhotoField(
                        activeSlot,
                        "tagText",
                        e.target.value,
                      )
                    }
                    placeholder="#Dept. Sistem & Standarisasi"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                  {/* Quick tag chips */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {savedTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          handleUpdatePhotoField(activeSlot, "tagText", tag)
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${activePhoto.tagText === tag
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                Belum ada foto di <strong>{activeSlotDef.shortLabel}</strong>.
                Ambil foto pakai kamera atau upload dari galeri untuk mulai crop.
              </div>
            )}
          </div>

          {/* Global Default Tag & Layout Options */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-bold text-slate-900">
                Pengaturan Tag Default &amp; Kolase
              </h2>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="default-tag"
                  className="text-xs font-semibold text-slate-700"
                >
                  Tag Default (Otomatis untuk foto baru)
                </label>
                <button
                  type="button"
                  onClick={() => saveTagPreset(defaultTag)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  Simpan Preset
                </button>
              </div>
              <div className="flex gap-2">
                {isClient ? (
                  <input
                    id="default-tag"
                    type="text"
                    autoComplete="off"
                    suppressHydrationWarning
                    value={defaultTag}
                    onChange={(e) => updateDefaultTag(e.target.value)}
                    placeholder="#Dept. Sistem & Standarisasi"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                ) : (
                  <div className="h-[38px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-400">
                    #Dept. Sistem &amp; Standarisasi
                  </div>
                )}
                {filledCount > 0 && (
                  <button
                    type="button"
                    onClick={applyDefaultTagToAll}
                    className="shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    title="Terapkan tag ini ke semua foto yang sudah terpasang"
                  >
                    Terapkan Semua
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Khusus slot <strong>Bawah Lebar</strong> otomatis ditambahkan{" "}
                <span className="font-medium text-slate-700">#Biro Kalibrasi</span>.
              </p>
            </div>

            {/* Watermark & Spacing Controls */}
            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Tampilkan Watermark Tanggal &amp; Tag
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showWatermark}
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      showWatermark: !prev.showWatermark,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${settings.showWatermark ? "bg-blue-600" : "bg-slate-300"
                    }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.showWatermark ? "translate-x-6" : "translate-x-1"
                      }`}
                  />
                </button>
              </div>

              {settings.showWatermark && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Kontras Watermark
                  </span>
                  <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                    {(["soft", "strong"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            watermarkShadow: mode,
                          }))
                        }
                        className={`rounded-md px-2.5 py-1 transition ${settings.watermarkShadow === mode
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600"
                          }`}
                      >
                        {mode === "soft" ? "Halus" : "Tegas"}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Jarak Bingkai Putih
                </span>
                <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                  {(
                    [
                      { key: "compact", label: "Rapat" },
                      { key: "normal", label: "Normal" },
                      { key: "wide", label: "Lebar" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          paddingScale: item.key,
                        }))
                      }
                      className={`rounded-md px-2.5 py-1 transition ${settings.paddingScale === item.key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600"
                        }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* Hidden File Input for Upload */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            startCropFromFile(file, uploadTargetSlotRef.current);
          }
          e.target.value = "";
        }}
      />

      {/* Camera Modal */}
      {cameraSlot !== null && (
        <CameraModal
          slotLabel={slots[cameraSlot].label}
          onClose={() => setCameraSlot(null)}
          onCapture={(dataUrl) => {
            const targetSlot = cameraSlot;
            setCameraSlot(null);
            startCropFromDataUrl(dataUrl, targetSlot);
          }}
          onFallbackFile={(file) => {
            const targetSlot = cameraSlot;
            setCameraSlot(null);
            startCropFromFile(file, targetSlot);
          }}
        />
      )}

      {/* Crop Modal */}
      {pendingCrop && (
        <CropModal
          open={true}
          imageSrc={pendingCrop.imageSrc}
          slotLabel={slots[pendingCrop.slotId].label}
          aspect={slots[pendingCrop.slotId].aspect}
          initialRotation={pendingCrop.initialRotation}
          onCancel={handleCancelCrop}
          onConfirm={handleConfirmCrop}
        />
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
