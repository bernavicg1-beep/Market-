const workerUrl = import.meta.env.VITE_R2_WORKER_URL;
const publicBaseUrl = (import.meta.env.VITE_R2_PUBLIC_BASE_URL ?? '').replace(/\/$/, '');

/** Keep in sync with MAX_BYTES in cloudflare/r2-worker.ts. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export interface R2Upload {
  key: string;
  /** Empty when the bucket is private — ask the backend for a presigned GET. */
  url: string;
}

/**
 * Two-step upload: the Worker verifies the Appwrite JWT and signs a 5-minute
 * PUT URL for that user, then the browser uploads the file straight to R2.
 * R2 credentials never reach the browser.
 */
export async function uploadToR2(file: File, { jwt }: { jwt: string }): Promise<R2Upload> {
  if (!workerUrl) throw new Error('VITE_R2_WORKER_URL is not set');
  if (!jwt) throw new Error('uploadToR2 needs the Appwrite JWT of the signed-in user');
  if (file.size === 0) throw new Error('File is empty');
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`File is too large (${file.size} bytes, max ${MAX_UPLOAD_BYTES})`);
  }

  const signedResponse = await fetch(workerUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-JWT': jwt,
    },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });

  if (!signedResponse.ok) {
    throw new Error(
      `Upload URL request failed (${signedResponse.status}): ${await signedResponse.text()}`,
    );
  }

  const signed = (await signedResponse.json()) as { uploadUrl: string; key: string };

  const upload = await fetch(signed.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });

  if (!upload.ok) {
    throw new Error(`R2 upload failed (${upload.status})`);
  }

  return {
    key: signed.key,
    url: publicBaseUrl ? `${publicBaseUrl}/${signed.key}` : '',
  };
}
