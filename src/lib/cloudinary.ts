// Cloudinary SDK for Camiguin Market
// Uses the owner's Cloudinary credentials from environment variables.
// Set these in Freebuff → Settings → Project secrets (or .env for local dev):
//   VITE_CLOUDINARY_CLOUD_NAME
//   VITE_CLOUDINARY_UPLOAD_PRESET  (must be configured as "unsigned" in Cloudinary dashboard)
//
// SECURITY: The API secret is NEVER sent to the client. Unsigned uploads
// use a Cloudinary upload preset configured in the Cloudinary dashboard.
// Set VITE_CLOUDINARY_UPLOAD_PRESET to an unsigned preset name.

const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? '';
const CLOUDINARY_UPLOAD_PRESET =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? 'camiguin_market_products';

type CloudinaryTransformOptions = {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'auto' | 'webp' | 'jpeg' | 'png';
};

type CloudinaryPublicUrlOptions = {
  width?: number;
  radius?: number; // for round images
};

// --- Unsigned upload URL ---
// Uses Cloudinary unsigned uploads. The upload preset must be configured as
// "unsigned" in the Cloudinary dashboard. No API secret is needed on the client.
// See: https://cloudinary.com/documentation/upload_images#unsigned_upload

export function getSignedUploadUrl(options?: {
  folder?: string;
  uploadPreset?: string;
}) {
  if (!CLOUDINARY_CLOUD_NAME) {
    throw new Error(
      'Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME'
    );
  }

  const preset = options?.uploadPreset ?? CLOUDINARY_UPLOAD_PRESET;
  const folder = options?.folder;

  const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

  return { uploadUrl, uploadPreset: preset, folder };
}

// --- Transformation helpers ---
// Build a Cloudinary URL with transformations (resize, crop, quality, format)

export function getOptimizedUrl(
  publicId: string,
  options: CloudinaryTransformOptions = {}
) {
  const { width, height, quality, format = 'auto' } = options;
  const params = [
    `fetch_format=${format}`,
    `quality=${quality ?? 80}`,
    `c_limit${width ? ',w_' + width : ''}${height ? ',h_' + height : ''}`,
  ];
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/${params.join(
    ','
  )}/${publicId}`;
}

// --- Public CDN URL (no signature needed) ---
// Fetch mode can apply further transformations on-the-fly

export function getPublicUrl(
  publicId: string,
  options: CloudinaryPublicUrlOptions = {}
) {
  const { width, radius } = options;
  const params: string[] = [];
  if (width) params.push(`w_${width}`);
  if (radius) params.push(`r_${radius}`);
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/fetch/${params.join(
    '/'
  )}/${publicId}`;
}

// --- Delete image from Cloudinary ---
// Requires server-side credentials; call from a Cloudflare Worker or Appwrite function.
// Not available client-side for security reasons.

export async function deleteImage(_publicId: string): Promise<{
  result: string;
  error?: string;
}> {
  return { result: 'error', error: 'Delete requires server-side API secret. Use a Cloudflare Worker or Appwrite function.' };
}
