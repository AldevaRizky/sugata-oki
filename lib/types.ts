export type SlotId = "top-left" | "top-right" | "bottom";

export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SlotPhoto {
  /** Original uncropped image URL (ObjectURL or DataURL) for re-cropping */
  sourceUrl: string;
  /** Cropped preview DataURL/ObjectURL ready for display and fast export */
  croppedUrl: string;
  /** Last crop coordinates so user can re-edit crop cleanly */
  cropArea?: CropAreaPixels;
  rotation: number;
  timestampText: string;
  tagText: string;
  fileName?: string;
}

export interface SlotDefinition {
  id: SlotId;
  label: string;
  shortLabel: string;
  description: string;
  /** Exact pixel rect on the 2400x1560 master canvas */
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  aspect: number;
}

export interface CollageSettings {
  defaultTag: string;
  showWatermark: boolean;
  watermarkShadow: "soft" | "strong";
  paddingScale: "normal" | "compact" | "wide";
}
