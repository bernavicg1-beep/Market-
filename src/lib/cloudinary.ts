const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? 'camiguin_market_products';

const UPLOAD_URL = 'https://api.cloudinary.com/v1_1';

export interface UploadedPhoto {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

interface CloudinaryResponse {
  secure_url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

/**
 * Upload a product photo with the unsigned preset created by
 * `npm run setup:media`, so the browser never holds a Cloudinary secret.
 *
 * The preset fixes the folder (`camiguin-market/products`) and the allowed
 * formats, so neither is sent from here — change them in the preset instead.
 */
export async function uploadProductImage(file: File): Promise<UploadedPhoto> {
  if (!cloudName) throw new Error('VITE_CLOUDINARY_CLOUD_NAME is not set');
  if (!file.type.startsWith('image/')) {
    throw new Error(`Not an image: ${file.type || 'unknown type'}`);
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', uploadPreset);

  const response = await fetch(`${UPLOAD_URL}/${cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    throw new Error(`Cloudinary upload failed (${response.status}): ${await response.text()}`);
  }

  const result = (await response.json()) as CloudinaryResponse;

  return {
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    format: result.format,
    bytes: result.bytes,
  };
}
