import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const FORBIDDEN_MEDIA_KEYS = [
  'image',
  'frame',
  'video',
  'audio',
  'pcm',
  'rawAudio',
  'raw_audio',
  'rawVideo',
  'raw_video',
  'faceImage',
  'face_image',
  'screenshot',
  'blob',
  'base64',
  'photo',
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SALT_FILE = path.join(DATA_DIR, '.device_salt');

function ensureDeviceSalt(): string {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(SALT_FILE)) {
    const existing = fs.readFileSync(SALT_FILE, 'utf-8').trim();
    if (existing.length >= 16) {
      return existing;
    }
  }
  const generated = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(SALT_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
  return generated;
}

const DEVICE_SALT = ensureDeviceSalt();

export function hashAnonymousToken(seedInput: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${DEVICE_SALT}:${seedInput}`)
    .digest('hex');
  return `cp_hash_${digest.slice(0, 12)}`;
}

export function getSaltPreview(): string {
  return `${DEVICE_SALT.slice(0, 6)}••••${DEVICE_SALT.slice(-4)}`;
}

export function redactMediaPayload(payload: Record<string, unknown>): {
  cleaned: Record<string, unknown>;
  strippedKeys: string[];
} {
  const cleaned: Record<string, unknown> = {};
  const strippedKeys: string[] = [];

  for (const [key, value] of Object.entries(payload)) {
    const normalized = key.toLowerCase();
    const isForbidden = FORBIDDEN_MEDIA_KEYS.some(
      (forbidden) => normalized === forbidden.toLowerCase() || normalized.includes('raw_') || normalized.includes('base64')
    );

    if (isForbidden) {
      strippedKeys.push(key);
    } else if (typeof value === 'string' && value.startsWith('data:image/')) {
      strippedKeys.push(key);
    } else if (typeof value === 'string' && value.startsWith('data:audio/')) {
      strippedKeys.push(key);
    } else {
      cleaned[key] = value;
    }
  }

  return { cleaned, strippedKeys };
}

export function smoothKAnonymity(
  zones: { front: number; middle: number; back: number },
  minGroup: number
): { front: number; middle: number; back: number } {
  const clamp = (val: number) => Math.max(0, Math.min(100, Math.round(val)));
  const front = clamp(zones.front);
  const middle = clamp(zones.middle);
  const back = clamp(zones.back);

  if (minGroup <= 1) {
    return { front, middle, back };
  }

  // Smooth sparse zone readings toward classroom average to preserve k-anonymity
  const avg = (front + middle + back) / 3;
  const blend = minGroup >= 5 ? 0.25 : 0.12;
  return {
    front: clamp(front * (1 - blend) + avg * blend),
    middle: clamp(middle * (1 - blend) + avg * blend),
    back: clamp(back * (1 - blend) + avg * blend),
  };
}
