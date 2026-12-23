// WHO MADE THE SOUNDS (2026-12-23). Blake's sounds come off the free sound sites, and most of those
// licences ask for the maker's name. A Freesound download is named "<id>__<author>__<title>", so the
// credit is read off the sound's own name: a sound he adds tomorrow is credited with no edit here.
// Whether one sound's licence asks for it or not, it is named: a credit too many costs nothing.
// The rest carry their maker inside the file or in the name, and those makers are SOUND_MAKERS.
export const SOUND_MAKERS = [
  ["Music", "\"Ambler\" by Kevin MacLeod (incompetech.com), CC BY 4.0, creativecommons.org/licenses/by/4.0"],
  ["Sound effects", "ZapSplat (zapsplat.com)"],
  ["Sound effects", "Epic Stock Media, David Dumais Audio, 344 Audio, The Noisery, Cinematic Sound Design"],
];
export function freesoundOf(name) {
  const m = /^\s*(\d{2,9})__(.+?)__(.+)$/.exec(String(name || ""));
  if (!m) return null;
  return { id: m[1], author: m[2], title: m[3].replace(/\.(wav|mp3|ogg|flac|aiff?)$/i, "").replace(/[-_]+/g, " ").trim() };
}
export function freesoundCredits(sounds) {
  const seen = new Map();
  for (const s of sounds || []) { const f = s && freesoundOf(s.name); if (f && !seen.has(f.id)) seen.set(f.id, f); }
  return [...seen.values()].sort((a, b) => (a.author.toLowerCase() < b.author.toLowerCase() ? -1 : a.author.toLowerCase() > b.author.toLowerCase() ? 1 : a.id - b.id));
}
