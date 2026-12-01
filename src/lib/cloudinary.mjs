/**
 * Cloudinary helpers for product photos.
 *
 * Photos are uploaded straight from the app with an *unsigned* upload preset
 * (see scripts/setup-media.mjs), so the API secret never ships in the app.
 * The preset fixes the folder and the allowed image formats.
 */
import { loadEnv, optional, required } from './env.mjs';

loadEnv();

const API_URL = 'https://api.cloudinary.com';

export function cloudinaryConfig() {
  required(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']);

  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    uploadPreset: optional('CLOUDINARY_UPLOAD_PRESET', 'camiguin_market_products'),
    folder: optional('CLOUDINARY_FOLDER', 'camiguin-market/products'),
  };
}

/**
 * Everything the app needs to upload a photo: POST multipart/form-data to
 * `uploadUrl` with `file` plus `upload_preset` and `folder`.
 */
export function photoUploadConfig() {
  const { cloudName, uploadPreset, folder } = cloudinaryConfig();
  return {
    cloudName,
    uploadUrl: `${API_URL}/v1_1/${cloudName}/image/upload`,
    uploadPreset,
    folder,
  };
}
