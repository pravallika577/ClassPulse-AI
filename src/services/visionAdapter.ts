/**
 * Computer Vision Adapter Placeholder
 *
 * Designed as the clean integration seam for future local-only edge vision models
 * (e.g., ONNX Runtime / WebGPU occupancy or opt-in local verification).
 *
 * IMPORTANT: Facial recognition, emotion detection, and attention inference from
 * faces are NOT implemented in this prototype and are never claimed as active.
 */

export interface VisionPipelineStatus {
  modelLoaded: boolean;
  recognitionEnabled: false;
  cloudUploadEnabled: false;
  mode: 'placeholder-only';
  plannedCapabilities: string[];
  excludedClaims: string[];
}

export function getVisionAdapterStatus(): VisionPipelineStatus {
  return {
    modelLoaded: false,
    recognitionEnabled: false,
    cloudUploadEnabled: false,
    mode: 'placeholder-only',
    plannedCapabilities: [
      'Local-only camera framing check (browser preview, never recorded or uploaded)',
      'Integration seam for future opt-in on-device attendance confirmation models',
      'Anonymous room-level occupancy counts without storing student images',
    ],
    excludedClaims: [
      'No facial recognition is performed in this prototype',
      'No attention, emotion, or learning ability inference from facial expressions',
      'No video frames leave the local device',
    ],
  };
}
