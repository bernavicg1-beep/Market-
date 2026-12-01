import { AppwriteException } from 'appwrite';
import { functions } from './config';

/**
 * Storage monitor data, read from the Appwrite Function (`send-push`, which
 * routes `{ action: 'storage-metrics' }` because the plan allows one function).
 * Cloudinary and R2 credentials live in the function environment, never here.
 */

export interface StorageAsset {
  name: string;
  bytes: number;
}

export interface CloudinaryMetrics {
  configured: boolean;
  reason?: string;
  /** `live` = read from the Cloudinary API now, `snapshot` = last synced real usage. */
  source?: 'live' | 'snapshot';
  snapshotAt?: string | null;
  /** Why the live read fell back to the snapshot. */
  notice?: string;
  plan?: string;
  storageBytes?: number;
  storageLimitBytes?: number;
  transformations?: number;
  transformationsLimit?: number;
  credits?: number;
  creditsLimit?: number;
  objects?: number;
  assets?: StorageAsset[];
}

export interface R2Metrics {
  configured: boolean;
  reason?: string;
  /** `live` = listed from R2 just now, `snapshot` = last synced real bucket state. */
  source?: 'live' | 'snapshot';
  snapshotAt?: string | null;
  /** Why the live read fell back to the snapshot. */
  notice?: string;
  bucket?: string;
  storageBytes?: number;
  objectCount?: number;
  storageLimitBytes?: number;
  assets?: StorageAsset[];
}

export interface StorageMetrics {
  generatedAt: string;
  cloudinary: CloudinaryMetrics;
  r2: R2Metrics;
}

const FUNCTION_ID = 'send-push';

export type StorageMetricsResult =
  | { ok: true; data: StorageMetrics }
  | { ok: false; error: string };

export async function fetchStorageMetrics(): Promise<StorageMetricsResult> {
  try {
    const execution = await functions.createExecution({
      functionId: FUNCTION_ID,
      body: JSON.stringify({ action: 'storage-metrics' }),
      async: false,
    });

    if (execution.status !== 'completed') {
      return {
        ok: false,
        error: `The storage-metrics function ended with status "${execution.status}".`,
      };
    }

    if (!execution.responseBody) {
      return { ok: false, error: 'The storage-metrics function returned an empty response.' };
    }

    const payload = JSON.parse(execution.responseBody) as StorageMetrics & { error?: string };
    if (payload.error) return { ok: false, error: payload.error };

    return { ok: true, data: payload };
  } catch (error) {
    if (error instanceof AppwriteException) {
      if (error.code === 404) {
        return {
          ok: false,
          error: `The ${FUNCTION_ID} function is not deployed on this Appwrite project yet.`,
        };
      }
      return { ok: false, error: error.message || 'Could not run the storage metrics function.' };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not load storage metrics.',
    };
  }
}
