/** User-supplied illustrations, optimized for 48px circular reader avatar display. */
export const READER_AVATAR_PRESETS=[
 {
  "id": "mango",
  "en": "Mango",
  "es": "Mango"
 },
 {
  "id": "flower",
  "en": "Hibiscus",
  "es": "Hibisco"
 },
 {
  "id": "maraca",
  "en": "Maracas",
  "es": "Maracas"
 },
 {
  "id": "macaw",
  "en": "Macaw",
  "es": "Guacamaya"
 },
 {
  "id": "palm-tree",
  "en": "Palm tree",
  "es": "Palmera"
 },
 {
  "id": "pelican",
  "en": "Pelican",
  "es": "Pelícano"
 },
 {
  "id": "snorkel",
  "en": "Snorkel",
  "es": "Esnórquel"
 },
 {
  "id": "lighthouse",
  "en": "Lighthouse",
  "es": "Faro"
 },
 {
  "id": "tropical",
  "en": "Tropical fish",
  "es": "Pez tropical"
 },
 {
  "id": "kraken",
  "en": "Octopus",
  "es": "Pulpo"
 },
 {
  "id": "fish",
  "en": "Fish",
  "es": "Pez"
 },
 {
  "id": "jellyfish",
  "en": "Jellyfish",
  "es": "Medusa"
 },
 {
  "id": "starfish",
  "en": "Starfish",
  "es": "Estrella de mar"
 },
 {
  "id": "turtle",
  "en": "Sea turtle",
  "es": "Tortuga marina"
 }
] as const;
export type ReaderAvatarPreset=typeof READER_AVATAR_PRESETS[number]['id'];
export function isReaderAvatarPreset(value:unknown):value is ReaderAvatarPreset{return typeof value==='string'&&READER_AVATAR_PRESETS.some(p=>p.id===value);}
export function readerAvatarPresetPath(id:ReaderAvatarPreset){return '/avatars/reader-'+id+'.png';}
export function safeReaderAvatarPresetPath(value:unknown){return typeof value==='string'&&READER_AVATAR_PRESETS.some(p=>readerAvatarPresetPath(p.id)===value)?value:null;}
