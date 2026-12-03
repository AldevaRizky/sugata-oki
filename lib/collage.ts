import type {
  CollageSettings,
  CropAreaPixels,
  SlotDefinition,
  SlotId,
  SlotPhoto,
} from "./types";

export const CANVAS_WIDTH = 2400;
export const CANVAS_HEIGHT = 1560;

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const DEFAULT_TAG_PRESETS = [
  "#Dept. Sistem & Standarisasi",
  "#Dept. Sistem & Standarisasi #Biro Kalibrasi",
  "#5R #Area Kerja",
  "#Audit Internal",
] as const;

export const BOTTOM_EXTRA_TAG = "#Biro Kalibrasi";

/**
 * Returns the default tag for a given collage slot.
 * The bottom wide slot automatically appends "#Biro Kalibrasi" unless already present.
 */
export function getDefaultTagForSlot(
  slotId: SlotId,
  baseDefaultTag: string,
): string {
  const base = baseDefaultTag.trim();
  if (slotId !== "bottom") return base;
  if (!base) return BOTTOM_EXTRA_TAG;
  if (base.toLowerCase().includes(BOTTOM_EXTRA_TAG.toLowerCase())) {
    return base;
  }
  return `${base} ${BOTTOM_EXTRA_TAG}`;
}

/**
 * Formats a Date into "D MMMM YYYY at HH.mm.ss" (e.g. "1 December 2026 at 16.31.39")
 * matching the reference documentation photo watermark style.
 */
export function formatWatermarkTimestamp(date: Date = new Date()): string {
  const day = date.getDate();
  const month = MONTHS_EN[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${day} ${month} ${year} at ${hours}.${minutes}.${seconds}`;
}

/**
 * Computes the 3-slot collage geometry (2 top side-by-side + 1 wide bottom)
 * on the 2400x1560 master canvas according to the chosen spacing preset.
 */
export function getSlotDefinitions(
  paddingScale: CollageSettings["paddingScale"] = "normal",
): Record<SlotId, SlotDefinition> {
  const spacingMap = {
    compact: { margin: 20, gap: 14 },
    normal: { margin: 36, gap: 24 },
    wide: { margin: 52, gap: 34 },
  };
  const { margin, gap } = spacingMap[paddingScale];

  const innerWidth = CANVAS_WIDTH - margin * 2;
  const innerHeight = CANVAS_HEIGHT - margin * 2;

  const topRowHeight = Math.round((innerHeight - gap) * 0.45);
  const bottomRowHeight = innerHeight - gap - topRowHeight;

  const topLeftWidth = Math.round((innerWidth - gap) * 0.706);
  const topRightWidth = innerWidth - gap - topLeftWidth;

  const topLeftRect = {
    x: margin,
    y: margin,
    width: topLeftWidth,
    height: topRowHeight,
  };

  const topRightRect = {
    x: margin + topLeftWidth + gap,
    y: margin,
    width: topRightWidth,
    height: topRowHeight,
  };

  const bottomRect = {
    x: margin,
    y: margin + topRowHeight + gap,
    width: innerWidth,
    height: bottomRowHeight,
  };

  return {
    "top-left": {
      id: "top-left",
      label: "Foto 1 — Kiri Atas",
      shortLabel: "Kiri Atas",
      description: "Foto lebar bagian kiri atas",
      rect: topLeftRect,
      aspect: topLeftRect.width / topLeftRect.height,
    },
    "top-right": {
      id: "top-right",
      label: "Foto 2 — Kanan Atas",
      shortLabel: "Kanan Atas",
      description: "Foto kotak/potret bagian kanan atas",
      rect: topRightRect,
      aspect: topRightRect.width / topRightRect.height,
    },
    bottom: {
      id: "bottom",
      label: "Foto 3 — Bawah Lebar",
      shortLabel: "Bawah Lebar",
      description: "Foto utama lebar di bagian bawah",
      rect: bottomRect,
      aspect: bottomRect.width / bottomRect.height,
    },
  };
}

export const SLOT_ORDER: SlotId[] = ["top-left", "top-right", "bottom"];

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function getRotatedSize(width: number, height: number, rotationDeg: number) {
  const rad = (rotationDeg * Math.PI) / 180;
  return {
    width: Math.abs(Math.cos(rad) * width) + Math.abs(Math.sin(rad) * height),
    height: Math.abs(Math.sin(rad) * width) + Math.abs(Math.cos(rad) * height),
  };
}

/**
 * Generates a cropped JPEG DataURL from the source image and pixel crop area,
 * respecting rotation and scaling down overly huge mobile camera files smoothly.
 */
export async function getCroppedImageDataUrl(
  imageSrc: string,
  cropArea: CropAreaPixels,
  rotation = 0,
  targetAspect?: number,
): Promise<string> {
  const image = await loadImage(imageSrc);

  const safeWidth = Math.max(1, Math.round(cropArea.width));
  const safeHeight = Math.max(1, Math.round(cropArea.height));

  // First draw rotated source onto an offscreen canvas if rotated
  let sourceCanvas: HTMLCanvasElement | HTMLImageElement = image;
  if (rotation % 360 !== 0) {
    const rotCanvas = document.createElement("canvas");
    const rotSize = getRotatedSize(image.naturalWidth, image.naturalHeight, rotation);
    rotCanvas.width = Math.round(rotSize.width);
    rotCanvas.height = Math.round(rotSize.height);
    const rCtx = rotCanvas.getContext("2d");
    if (!rCtx) throw new Error("Canvas context unavailable");

    rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
    rCtx.rotate((rotation * Math.PI) / 180);
    rCtx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    sourceCanvas = rotCanvas;
  }

  // Cap output resolution to keep memory low on Android while preserving HD sharpness
  const maxDim = 2400;
  let outWidth = safeWidth;
  let outHeight = safeHeight;
  if (outWidth > maxDim || outHeight > maxDim) {
    const scale = maxDim / Math.max(outWidth, outHeight);
    outWidth = Math.round(outWidth * scale);
    outHeight = Math.round(outHeight * scale);
  }

  if (targetAspect && Math.abs(outWidth / outHeight - targetAspect) < 0.02) {
    outHeight = Math.round(outWidth / targetAspect);
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, outWidth);
  canvas.height = Math.max(1, outHeight);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    sourceCanvas,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return canvas.toDataURL("image/jpeg", 0.94);
}

/**
 * Draws an image with "object-fit: cover" semantics into the given rect.
 */
function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = width / height;

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, width, height);
}

export function getWatermarkMetrics(rect: SlotDefinition["rect"]) {
  const padX = Math.max(20, Math.round(rect.width * 0.024));
  const padY = Math.max(14, Math.round(rect.height * 0.022));
  const fontSize = Math.round(
    Math.min(50, Math.max(22, rect.width * 0.0125 + rect.height * 0.028)),
  );
  return { fontSize, padX, padY };
}

/**
 * Draws bottom-left timestamp & tag lines inside a slot rect, matching the
 * reference style (crisp white sans-serif text with subtle readability shadow).
 */
function drawWatermarkText(
  ctx: CanvasRenderingContext2D,
  rect: SlotDefinition["rect"],
  timestampText: string,
  tagText: string,
  shadowMode: CollageSettings["watermarkShadow"],
) {
  const lines = [timestampText.trim(), tagText.trim()].filter(Boolean);
  if (lines.length === 0) return;

  const { padX, padY, fontSize: baseFontSize } = getWatermarkMetrics(rect);
  const maxTextWidth = rect.width - padX * 2;
  let fontSize = baseFontSize;

  const fontFamily = '"Helvetica Neue", Arial, sans-serif';
  ctx.save();
  ctx.textBaseline = "bottom";
  ctx.textAlign = "left";

  // Shrink font if any line exceeds slot width
  while (fontSize > 12) {
    ctx.font = `400 ${fontSize}px ${fontFamily}`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxTextWidth) break;
    fontSize -= 1;
  }

  const lineHeight = Math.round(fontSize * 1.22);

  if (shadowMode === "strong") {
    const gradHeight = lineHeight * lines.length + padY * 2.4;
    const gradient = ctx.createLinearGradient(
      rect.x,
      rect.y + rect.height,
      rect.x,
      rect.y + rect.height - gradHeight,
    );
    gradient.addColorStop(0, "rgba(0, 0, 0, 0.45)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(
      rect.x,
      rect.y + rect.height - gradHeight,
      rect.width,
      gradHeight,
    );
  }

  ctx.font = `400 ${fontSize}px ${fontFamily}`;
  ctx.fillStyle = "#FFFFFF";
  ctx.shadowColor =
    shadowMode === "strong" ? "rgba(0, 0, 0, 0.85)" : "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = shadowMode === "strong" ? 8 : 5;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1.5;

  lines.forEach((line, index) => {
    const reverseIndex = lines.length - 1 - index;
    const yPos = rect.y + rect.height - padY - reverseIndex * lineHeight;
    ctx.fillText(line, rect.x + padX, yPos);
  });

  ctx.restore();
}

/**
 * Renders the full 2400x1560 white-bordered collage canvas and returns a Blob.
 */
export async function renderCollageToBlob(
  photos: Partial<Record<SlotId, SlotPhoto>>,
  settings: CollageSettings,
  format: "image/jpeg" | "image/png" = "image/jpeg",
): Promise<Blob> {
  const slots = getSlotDefinitions(settings.paddingScale);
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // White background sheet
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  for (const slotId of SLOT_ORDER) {
    const slot = slots[slotId];
    const photo = photos[slotId];

    if (!photo) {
      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(slot.rect.x, slot.rect.y, slot.rect.width, slot.rect.height);
      continue;
    }

    const img = await loadImage(photo.croppedUrl);
    ctx.save();
    ctx.beginPath();
    ctx.rect(slot.rect.x, slot.rect.y, slot.rect.width, slot.rect.height);
    ctx.clip();

    drawCoverImage(
      ctx,
      img,
      slot.rect.x,
      slot.rect.y,
      slot.rect.width,
      slot.rect.height,
    );

    if (settings.showWatermark) {
      drawWatermarkText(
        ctx,
        slot.rect,
        photo.timestampText,
        photo.tagText,
        settings.watermarkShadow,
      );
    }

    ctx.restore();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal membuat file gambar kolase."));
          return;
        }
        resolve(blob);
      },
      format,
      format === "image/jpeg" ? 0.94 : undefined,
    );
  });
}
