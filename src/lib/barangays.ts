/**
 * Camiguin island barangays and municipalities.
 *
 * Camiguin has 5 municipalities (Mambajao, Mahinog, Catarman, Sagay, Guinsiliban)
 * and 11 barangays total. This list is used for geo-location filtering on the
 * Home and Search pages so buyers can "shop local" by area.
 */

export const CAMIGUIN_MUNICIPALITIES = [
  'Mambajao',
  'Mahinog',
  'Catarman',
  'Sagay',
  'Guinsiliban',
] as const;

export type CamiguinMunicipality = (typeof CAMIGUIN_MUNICIPALITIES)[number];

export const CAMIGUIN_BARANGAYS: Record<CamiguinMunicipality, string[]> = {
  Mambajao: ['Alba', 'Camachile', 'Mahayahay', 'Mambajao Poblacion', 'Yumbing'],
  Mahinog: ['Barangay', 'Cabul-an', 'Ligaya'],
  Catarman: ['Busa', 'Magsaysay', 'New Viscaya'],
  Sagay: ['Balite', 'Binalalan', 'Sagay Poblacion'],
  Guinsiliban: ['Barangay', 'Biyabas', 'San Juan'],
};


