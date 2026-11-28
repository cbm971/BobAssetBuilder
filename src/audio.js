/* BOB OKAY'S SOUND — which sound plays for a moment, and the engine that plays it.
 *
 * THIS FILE IS THE GAME'S, NOT THE STUDIO'S. The studio (App.js) is where sounds are uploaded,
 * named, filed and assigned, but the game players get will be its own front end — title, menu,
 * runs, no editor — and it has to play the very same data the very same way. So nothing here
 * knows about React, the editor, or where the bytes are stored: the engine is handed a
 * `loadClip(name)` that returns the file's bytes, and the sound records and the board to read.
 * Swap the storage and everything below still works.
 *
 * THE DATA (all of it saved by the studio as the `sounds` kind, see App.js loadSounds):
 *   a sound   { id, type: "sound", name, category, clip: "<hash>.<ext>", bytes, dur, savedAt }
 *   the board { id: SOUND_BOARD_ID, type: "soundBoard", basic: { jump: soundId, … }, music: soundId }
 *   an asset  asset.sounds = { fire: soundId, hit: soundId, … }   (only the slots it has; see ASSET_SOUND_SLOTS)
 *   a dialogue  dlg.sound = soundId   (looped while a line is said; see talkSeconds)
 * The audio itself is NOT in any record. A clip is a file named by a hash of its bytes, kept
 * beside the records (the reasons, with the measurements, are in CLAUDE-HISTORY.md under Sound).
 *
 * THE RULE (resolveSound): an asset's own sound for the moment, else the basic sound for it,
 * else silence. Nothing has to be filled in; an empty slot simply falls through.
 */

// ── The everyday moments. ONE entry here is one row of "Basic sounds" in the studio and one key
// the play loop can fire — the UI walks this list, so adding a moment is adding a line.
export const SOUND_EVENTS = [
  { key: "jump", label: "Jump", icon: "⤴️" },
  { key: "land", label: "Land", icon: "⤵️" },
  // Swing is the arm going round, Punch is the blow LANDING (Blake, 2026-10-11: "the punch and
  // weapon Audio (Not swing) should only fire when the weapon or punch makes contact"). Every melee
  // stroke — a fist, a bite, a blade with no Swing of its own — plays Swing as it starts, and
  // Punch only if it connects with something.
  { key: "swing", label: "Swing", icon: "💨" },
  { key: "punch", label: "Punch", icon: "👊" },
  // A GUN WITH NO SOUND OF ITS OWN STILL GOES BANG (2026-11-28, Blake: "Ensure basic weapon audio
  // defaults to something so if nothing is set it still makes a swing sound etc."). A gun's Fire and
  // Hit had no basic behind them, so a new gun, or one whose sound was deleted, fired in silence. Left
  // unpicked, these two play the gunshot and the impact most of his guns already use (houseBasics).
  { key: "shoot", label: "Gunshot", icon: "🔫" },
  { key: "shotHit", label: "Shot hit", icon: "🎯" },
  // Hurt and Death are one row per SIDE (Blake, 2026-10-17: "a seperate enemy hurt and death sound
  // and player hurt and death sound"). They were one pair for everybody.
  { key: "playerHurt", label: "Player hurt", icon: "🤕" },
  { key: "playerDeath", label: "Player death", icon: "💀" },
  { key: "enemyHurt", label: "Enemy hurt", icon: "👹" },
  { key: "enemyDeath", label: "Enemy death", icon: "🦴" },
  { key: "pickup", label: "Pickup", icon: "✨" },
  { key: "door", label: "Door", icon: "🚪" },
  { key: "menuClick", label: "Menu click", icon: "🖱️" },
  // 🚗 CARS (2026-10-31, Blake: "We only need 1 generic car audio flag. and one for crashing and one
  // for totaled (Explosion sound)"). Car engine is not a moment but a LOOP (engineLoop below), held
  // while you are at the wheel and pitched by the speed; Car crash is a car running into something
  // hard enough to dent it, or landing hard; Car totaled is the bang when one goes up.
  { key: "car", label: "Car engine", icon: "🚗" },
  { key: "carCrash", label: "Car crash", icon: "💥" },
  { key: "carTotaled", label: "Car totaled", icon: "🔥" },
  // CAR RADIO (2026-11-01, Blake: "vehichles should have a radio sound thats always on"): a second LOOP,
  // held the whole time you are in a car at one steady level, under the engine.
  { key: "carRadio", label: "Car radio", icon: "🎵" },
];
// The engine's level, 0..1, from the pedal and the speed: an idle murmur off the throttle (a little
// more the faster it is still rolling), full on it.
export const CAR_ENGINE_IDLE_GAIN = 0.35;
export const carEngineGain = (gas, speed01 = 0) => (gas ? 1 : CAR_ENGINE_IDLE_GAIN + 0.15 * Math.max(0, Math.min(1, speed01 || 0)));
export const SOUND_EVENT_KEYS = SOUND_EVENTS.map((e) => e.key);

// ── The moments an ASSET can carry its own sound for, by what the asset is. `basic` is the
// SOUND_EVENTS key that plays when the asset leaves the slot empty (null: nothing does, because
// there is no everyday moment it stands in for — a gunshot is not a punch). A melee weapon's
// Swing falls back to the basic Swing and its Hit (the blade connecting) to the Punch, and an
// enemy's attack, hurt and death to the everyday ones, so a new enemy sounds like everyone else
// until it is given its own voice. An enemy's Attack is its blow LANDING (the bite, the thump),
// so it plays on contact like the Punch it stands in for; its stroke starting is the basic Swing.
export const ASSET_SOUND_SLOTS = {
  melee: [{ key: "swing", label: "Swing", basic: "swing" }, { key: "hit", label: "Hit", basic: "punch" }],
  // 🪚 A melee weapon with Automatic never swings: it runs, and its Fire loops while it does.
  automatic: [{ key: "fire", label: "Fire", basic: null }, { key: "hit", label: "Hit", basic: "punch" }],
  // A gun falls back to the basic Gunshot and Shot hit; a throwable's Throw is an arm going round, so
  // the basic Swing (every one of his throwables already picks his Swing for it), and its Land the
  // basic Land, something coming down on the floor (2026-11-28; they were silent).
  ranged: [{ key: "fire", label: "Fire", basic: "shoot" }, { key: "hit", label: "Hit", basic: "shotHit" }],
  throw: [{ key: "throw", label: "Throw", basic: "swing" }, { key: "land", label: "Land", basic: "land" }],
  enemy: [{ key: "attack", label: "Attack", basic: "punch" }, { key: "hurt", label: "Hurt", basic: "enemyHurt" }, { key: "death", label: "Death", basic: "enemyDeath" }],
};
// A board saved before Hurt and Death were split has ONE `hurt` and ONE `death` (and a volume for
// each). Those sounds were playing for both sides, so they become both sides' sounds -- nothing he
// had set goes quiet -- and the old keys are dropped. Idempotent; returns the same object when there
// is nothing to move, so a memo keyed on it does not churn.
export const SPLIT_BASICS = { hurt: ["playerHurt", "enemyHurt"], death: ["playerDeath", "enemyDeath"] };
export const splitHurtDeath = (board) => {
  if (!board || typeof board !== "object") return board;
  const has = (m) => m && typeof m === "object" && Object.keys(SPLIT_BASICS).some((k) => Object.prototype.hasOwnProperty.call(m, k));
  if (!has(board.basic) && !has(board.basicVol)) return board;
  const move = (m) => {
    if (!has(m)) return m;
    const out = { ...m };
    for (const [old, news] of Object.entries(SPLIT_BASICS)) {
      if (!Object.prototype.hasOwnProperty.call(out, old)) continue;
      for (const k of news) if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = out[old];
      delete out[old];
    }
    return out;
  };
  return { ...board, basic: move(board.basic), ...(board.basicVol ? { basicVol: move(board.basicVol) } : {}) };
};
// Which of the above an asset has. A weapon by its kind (wtype), an Enemy-creator enemy as an
// enemy; everything else (props, clothes, bodies…) has no sounds of its own.
export const assetSoundSlots = (asset) => {
  if (!asset) return [];
  if (asset.type === "weapon") return ASSET_SOUND_SLOTS[asset.wtype === "ranged" ? "ranged" : asset.wtype === "throw" ? "throw" : asset.automatic ? "automatic" : "melee"];
  if (asset.type === "enemy") return ASSET_SOUND_SLOTS.enemy;
  return [];
};
// An asset's sounds map with one slot set or cleared. "" clears — an empty slot is the absence of
// the key, never an empty string, so the fallback sees nothing there. Returns a new object.
export const withAssetSound = (sounds, slot, soundId) => {
  const out = { ...(sounds && typeof sounds === "object" ? sounds : {}) };
  if (soundId) out[slot] = soundId; else delete out[slot];
  return out;
};

// The basic sound a weapon slot falls back to, from the table above (null where nothing does).
export const slotBasicOf = (asset, slot) => {
  const sl = assetSoundSlots(asset).find((s) => s.key === slot);
  return sl ? sl.basic : null;
};
// THE HOUSE GUNSHOT. A basic row left empty that has a house pick plays the sound the most weapons
// of that kind use for that slot: an unpicked Gunshot is the Fire most of his guns share, Shot hit
// their most common Hit. Worked out from the library, never written into the board, so it follows
// his guns as he changes them, and a pick on the Sounds screen always wins.
export const HOUSE_BASICS = { shoot: { kind: "ranged", slot: "fire" }, shotHit: { kind: "ranged", slot: "hit" } };
export const houseBasics = (assets, has) => {
  const out = {};
  for (const [basic, { kind, slot }] of Object.entries(HOUSE_BASICS)) {
    const n = new Map();
    for (const a of assets || []) {
      if (!a || a.type !== "weapon" || (a.wtype === "ranged" ? "ranged" : a.wtype) !== kind) continue;
      const id = a.sounds && a.sounds[slot];
      if (id && (typeof has !== "function" || has(id))) n.set(id, (n.get(id) || 0) + 1);
    }
    let best = null, bestN = 0;
    for (const [id, c] of n) if (c > bestN || (c === bestN && String(id) < String(best))) { best = id; bestN = c; }
    if (best) out[basic] = best;
  }
  return out;
};
// The board the PLAYING engine uses: his picks, with a house pick behind each empty one.
export const withHouseBasics = (board, house) => {
  if (!house || !Object.keys(house).length) return board;
  const b = board && typeof board === "object" ? board : newSoundBoard();
  const basic = { ...(b.basic || {}) };
  let changed = false;
  for (const [k, id] of Object.entries(house)) if (!basic[k] && id) { basic[k] = id; changed = true; }
  return changed ? { ...b, basic } : b;
};

export const SOUND_BOARD_ID = "soundboard";
export const newSoundBoard = () => ({ id: SOUND_BOARD_ID, type: "soundBoard", name: "Basic sounds", basic: {}, music: "" });
export const isSoundRecord = (r) => !!r && r.type === "sound" && !!r.id;
export const isSoundBoard = (r) => !!r && r.id === SOUND_BOARD_ID;

// ── A SOUND'S OWN VOLUME (Blake, 2026-10-11: "a volume slider in AUDIO so I can adjust that").
// `vol` lives on the sound record, so one slider on its Library row sets it everywhere the sound
// plays — as a basic sound, in a weapon's or enemy's slot, as a talk loop, as the music. 1 is the
// file as it is; absent (every sound uploaded before this) is 1. Up to 2x, so a clip recorded
// quiet can be brought up to sit with the rest without re-exporting it. Music plays through an
// <audio> element, whose volume stops at 1, so a track turned past 100% plays at 100%.
export const SOUND_VOL_MAX = 2;
export const soundVolume = (s) => {
  const v = s && typeof s.vol === "number" && isFinite(s.vol) ? s.vol : 1;
  return Math.min(SOUND_VOL_MAX, Math.max(0, v));
};

// ── A SLOT'S OWN VOLUME (Blake, 2026-10-11, the third time of asking: "EACH SOUND SHOULD HAVE A
// VOLUME SLIDER NEXT TO IT. THERE ARE 0!"). The slider above lived only on the Library rows, inside
// folders that start shut, so on the screen he works from — Basic sounds, Music, Dialogue, Weapons,
// Enemies — there were none. Each of those pickers now has its own slider, saved NEXT TO THE PICK:
// `board.basicVol[key]`, `board.musicVol`, a dialogue's `soundVol`, an asset's `soundVol[slot]`.
// It multiplies the sound's own Library volume, so the same clip can be loud as a gunshot and
// quiet as the Punch. Absent is 100%, and 100% is stored as absent (withSlotVolume), so a slider
// never touched leaves the record exactly as it was.
export const slotVolume = (map, key) => {
  const v = map && typeof map === "object" && key != null ? map[key] : undefined;
  return typeof v === "number" && isFinite(v) ? Math.min(SOUND_VOL_MAX, Math.max(0, v)) : 1;
};
export const withSlotVolume = (map, key, vol) => {
  const out = { ...(map && typeof map === "object" ? map : {}) };
  const v = Math.min(SOUND_VOL_MAX, Math.max(0, Number(vol)));
  if (!isFinite(v) || Math.abs(v - 1) < 0.001) delete out[key]; else out[key] = v;
  return out;
};
// One number (a dialogue's, the music's) the same way: undefined means 100%.
export const oneVolume = (v) => (typeof v === "number" && isFinite(v) ? Math.min(SOUND_VOL_MAX, Math.max(0, v)) : 1);

// THE FALLBACK RULE. `asset` + `slot`: the asset's own sound for this moment; `basic`: the
// everyday moment it falls back to; `board`: the basic sounds; `has(id)`: does that sound still
// exist? A slot pointing at a sound that was deleted falls through as though it were empty —
// deleting a sound must never silence a moment that has a basic sound to play instead.
export const resolveSound = ({ asset, slot, basic, board, has } = {}) => {
  const ok = (id) => !!id && (typeof has !== "function" || has(id));
  const own = asset && slot && asset.sounds && typeof asset.sounds === "object" ? asset.sounds[slot] : null;
  if (ok(own)) return own;
  const b = basic && board && board.basic ? board.basic[basic] : null;
  if (ok(b)) return b;
  return null;
};
// The slot volume for the SAME choice resolveSound makes: the asset's own slider when its own sound
// plays, the basic sound's slider when the moment falls back to it. A weapon left on "— basic —"
// therefore plays at the basic Punch's volume, which is what its row says it plays.
export const resolveSoundVol = ({ asset, slot, basic, board, has } = {}) => {
  const ok = (id) => !!id && (typeof has !== "function" || has(id));
  const own = asset && slot && asset.sounds && typeof asset.sounds === "object" ? asset.sounds[slot] : null;
  if (ok(own)) return slotVolume(asset.soundVol, slot);
  const b = basic && board && board.basic ? board.basic[basic] : null;
  if (ok(b)) return slotVolume(board.basicVol, basic);
  return 1;
};

// ── A clip's NAME is a hash of its bytes (cyrb53 run with two seeds, 28 hex digits) plus its
// extension. This is the browser's copy of saveKeeperCore.js clipHash — the dev server and the
// keeper are Node and require that one, and the app cannot import it (babel turns a CommonJS file in
// src/ into a module with no exports). A test feeds both the same bytes and requires the same names,
// so the two can never drift; a drift would make every copy reject every file as corrupt.
const cyrb53 = (bytes, seed) => {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
};
export const clipHash = (bytes) => cyrb53(bytes, 0) + cyrb53(bytes, bytes.length + 1);
const CLIP_NAME_RE = /^[0-9a-f]{28}\.(wav|mp3|ogg|flac|m4a|aac|opus)$/;
export const clipNameOk = (name) => typeof name === "string" && CLIP_NAME_RE.test(name);
export const clipMatches = (name, bytes) => clipNameOk(name) && !!bytes && clipHash(bytes) === name.slice(0, 28);

// ── Size. Every clip ever uploaded rides the `saves` branch for good and is downloaded once by
// every copy of the game, so one file is capped. 10 MB is any sound effect and any sensibly
// encoded music track (a 3-minute mp3 at 192 kbps is 4.3 MB); it refuses a minutes-long WAV,
// which is 10 MB a minute. The answer to that is an mp3 or ogg, not a bigger cap.
export const CLIP_MAX_BYTES = 10 * 1024 * 1024;
export const CLIP_EXTS = { wav: "audio/wav", mp3: "audio/mpeg", ogg: "audio/ogg", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac", opus: "audio/ogg" };
// The extension a picked file is stored under, from its name first and its type second; null for
// anything the browser could not be asked to play (wav, mp3, ogg, flac, m4a, aac, opus).
export const clipExtOf = (fileName, mime) => {
  const m = /\.([a-z0-9]+)$/i.exec(fileName || "");
  const ext = m ? m[1].toLowerCase() : "";
  if (ext === "wav" || ext === "wave") return "wav";
  if (ext === "mp3") return "mp3";
  if (ext === "ogg" || ext === "oga") return "ogg";
  if (ext === "flac") return "flac";
  if (ext === "m4a" || ext === "mp4") return "m4a";
  if (ext === "aac") return "aac";
  if (ext === "opus") return "opus";
  const t = (mime || "").toLowerCase();
  if (/wav/.test(t)) return "wav";
  if (/mpeg|mp3/.test(t)) return "mp3";
  if (/ogg/.test(t)) return "ogg";
  if (/flac/.test(t)) return "flac";
  if (/mp4|m4a/.test(t)) return "m4a";
  if (/aac/.test(t)) return "aac";
  if (/opus/.test(t)) return "opus";
  return null;
};
export const clipMime = (clip) => CLIP_EXTS[(/\.([a-z0-9]+)$/i.exec(clip || "") || [])[1]] || "application/octet-stream";

// ── Hearing what is on screen, not the whole level. 1 inside the view, fading to 0 by half a
// view's width (or height, whichever is larger) past its edge, so a dog barking two screens away
// is silent and one just off the edge is quiet. No view (the studio's ▶ preview, a menu click) is
// full volume.
// AN EXPLOSION IS HEARD EVERY TIME (Blake, 2026-10-17: "weapons that make explosions use their hit
// sound every time they land"). The Hit was asked for at every landing all along; the fade above
// is what ate it. A Grenade Launcher round lobs past the edge of the screen, so its blast came back
// at half volume or under the 0.02 cut-off and was never played at all. A blast is the one sound
// that carries, so it fades only this far and no further.
export const EXPLOSION_MIN_GAIN = 0.6;
export const soundGainAt = (x, y, view) => {
  if (!view || typeof x !== "number" || typeof y !== "number") return 1;
  const dx = Math.max(view.x0 - x, 0, x - view.x1), dy = Math.max(view.y0 - y, 0, y - view.y1);
  if (dx <= 0 && dy <= 0) return 1;
  const fade = Math.max(view.x1 - view.x0, view.y1 - view.y0, 1) * 0.5;
  return Math.max(0, 1 - Math.hypot(dx, dy) / fade);
};

// ── A room of fifteen units must not become noise. Three copies of one sound at most: a fourth
// CUTS OFF THE OLDEST copy rather than being dropped, so the newest shot is always heard — a machine
// gun with a one-second gunshot fires ten times a second, and dropping instead of cutting silenced
// seven shots in ten (and, in the first drive, the death that came right after a burst). One started
// within RETRIGGER_MS of another copy IS dropped: fifteen units taking the same blast in the same
// frame are one bang, not fifteen phased on top of each other. A ceiling on everything at once behind
// that, which cuts the oldest sound of all. `voices` is [{ id, at }] of what is still playing.
// Returns { play, steal } — steal is the voice to stop first (or null).
// ── HOW LONG A MOMENT MAY RING (Blake, 2026-11-26: "Weapon Fire Audio should stop like a tenth of a
// second or nearly immediately after the weapon is fired. Enemy dying audio can only last 1 second
// after they die."). His gunshot and death files carry long tails — an echo, a scream that trails —
// and a burst of fire stacked them into a wash that outlived the shooting, while a death kept going
// long after the body was down. The file is never edited (the same rule as leadingSilence): each
// play is cut on the audio clock, counted from where the sound STARTS (after the trimmed silence),
// with a short fade so the cut never clicks. A gun's Fire is cut wherever it is fired from — yours, a
// unit's, a cutscene's — because they all ask for the same slot. Every unit's death goes through
// the basic Enemy death (it is that slot's fallback, and the play loop names it on every unit
// death), so allies count as well; the player's own death is Player death, cut at PLAYER_DEATH_SOUND_MAX_S (Blake 11-28).
// 0 = play the whole clip. The studio's ▶ is not a moment and always plays the whole file.
export const FIRE_SOUND_MAX_S = 0.1;
export const ENEMY_DEATH_SOUND_MAX_S = 1;
// Blake 2026-11-28: "Be sure death sounds cut off after a second or so" — your own death as well now
// (it used to play whole, and his Player death file trails on long past the fall).
export const PLAYER_DEATH_SOUND_MAX_S = 1;
export const SOUND_CUT_FADE_S = 0.025;
export const momentMaxSecs = ({ slot, basic } = {}) =>
  slot === "fire" ? FIRE_SOUND_MAX_S : basic === "enemyDeath" ? ENEMY_DEATH_SOUND_MAX_S : basic === "playerDeath" ? PLAYER_DEATH_SOUND_MAX_S : 0;
// When the cut lands on the audio clock: [fade starts, silent and stopped], from `t0` (the moment the
// voice starts), or null when the clip ends on its own first. Pure, so the timing is tested here.
export const soundCutTimes = (t0, remainingS, maxS, fadeS = SOUND_CUT_FADE_S) => {
  if (!(maxS > 0) || !(remainingS > maxS)) return null;
  const fade = Math.min(fadeS, maxS / 2);
  return [t0 + maxS - fade, t0 + maxS];
};
export const MAX_COPIES = 3;
export const MAX_VOICES = 24;
export const RETRIGGER_MS = 50;
export const voicePlan = (voices, id, now) => {
  const list = voices || [];
  let same = 0, oldestSame = null;
  for (const v of list) {
    if (v.id !== id) continue;
    if (now - v.at < RETRIGGER_MS) return { play: false, steal: null };
    same++;
    if (!oldestSame || v.at < oldestSame.at) oldestSame = v;
  }
  if (same >= MAX_COPIES) return { play: true, steal: oldestSame };
  if (list.length >= MAX_VOICES) { let oldest = null; for (const v of list) if (!oldest || v.at < oldest.at) oldest = v; return { play: true, steal: oldest }; }
  return { play: true, steal: null };
};

// ── THE QUIET BEFORE THE SOUND. "All of my audio plays a fraction of a second too late" (Blake,
// 2026-10-10). The play loop fires on the very frame the thing happens, so the late part was IN THE
// FILES: measured on his own clips, the Jump whoosh does not rise above a whisper until 55 ms in,
// the Landing 16 ms — and trimming by ear in Audacity cannot see a run of near-silence that quiet.
// So every clip is trimmed AS IT PLAYS: it starts a hair before the first sample that is really
// sound, whatever the file holds before that. The file is never changed, so nothing is lost and a
// clip trimmed by hand (his Arrow, 0 ms) plays exactly as it did.
//
// "Really sound" is the louder of an absolute floor (about -50 dB, under any room hiss worth
// hearing) and a share of the clip's OWN peak (34 dB under it), so a quiet clip is judged against
// itself and a loud one does not keep its fade-in. The pre-roll keeps the attack whole instead of
// starting mid-wave; the engine also ramps the first 3 ms in, so the cut can never click.
export const ONSET_FLOOR = 0.003;
export const ONSET_OF_PEAK = 0.02;
export const ONSET_PREROLL_S = 0.003;
// channels: the decoded Float32Arrays (an AudioBuffer's getChannelData for each channel). Returns
// the seconds to skip; 0 for a clip that starts loud, is silent throughout, or is not there at all.
export const leadingSilence = (channels, sampleRate) => {
  const chs = (channels || []).filter((d) => d && d.length);
  if (!chs.length || !(sampleRate > 0)) return 0;
  let peak = 0;
  for (const d of chs) for (let i = 0; i < d.length; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > peak) peak = v; }
  const th = Math.max(ONSET_FLOOR, peak * ONSET_OF_PEAK);
  if (peak <= th) return 0; // nothing in it rises above the floor: leave it alone
  let first = Infinity;
  for (const d of chs) for (let i = 0; i < d.length && i < first; i++) if ((d[i] < 0 ? -d[i] : d[i]) > th) { first = i; break; }
  if (first === Infinity) return 0;
  return Math.max(0, first / sampleRate - ONSET_PREROLL_S);
};

// ── STRETCH. A sound held longer WITHOUT dropping its pitch (a plain slow-down would take a bright
// pickup chime down two octaves). channels: Float32Arrays; returns new Float32Arrays about `factor`
// times as long. A factor at or under 1 returns copies untouched. Pure, so it is tested.
//
// A PHASE VOCODER, NOT GRAINS (2026-11-14). Blake: "The legendary item pick up slow down audio is
// choppy". This used to be WSOLA: 50 ms grains of the clip laid down at three times their spacing,
// each nudged to line its waveform up with the one before. Held 3x, every grain of the source is
// laid about three times over, 25 ms apart: the chime's attack is heard three times in a row, and
// a ringing tone whose partials are not multiples of one pitch has no offset that lines them all
// up, so each join cancels a little and the level flutters 40 times a second. That stutter and
// flutter is the chop. Here the clip is taken apart into its frequencies frame by frame (short
// overlapping FFTs), the frames are laid at the longer spacing, and each frequency's phase is
// carried forward at its own measured rate, so every partial runs on unbroken through the frames
// and nothing is repeated. The bins around each spectral peak keep their phase relation to the
// peak (identity phase locking), which is what keeps it from sounding hollow, and every channel
// is turned by the same angles (taken from the mono mix), so a stereo clip keeps its image.
export const PICKUP_LEGENDARY_STRETCH = 3; // a gold (Legendary) pickup holds the standard sound this much longer
export const STRETCH_FRAME_S = 0.046;      // the length of one analysis frame (2,048 samples at 44.1 kHz)
const FFT_TABLES = new Map();
const fftTable = (n) => {
  let t = FFT_TABLES.get(n);
  if (!t) {
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
    let bits = 0; while ((1 << bits) < n) bits++;
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    t = { cos, sin, rev }; FFT_TABLES.set(n, t);
  }
  return t;
};
// In-place radix-2 FFT of re/im (length a power of two); `inverse` also divides by the length.
const fft = (re, im, inverse) => {
  const n = re.length, { cos, sin, rev } = fftTable(n);
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const wr = cos[k], wi = inverse ? sin[k] : -sin[k];
        const xr = re[i + j + half] * wr - im[i + j + half] * wi, xi = re[i + j + half] * wi + im[i + j + half] * wr;
        re[i + j + half] = re[i + j] - xr; im[i + j + half] = im[i + j] - xi;
        re[i + j] += xr; im[i + j] += xi;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
};
export const stretchChannels = (channels, sampleRate, factor) => {
  const chs = (channels || []).filter((d) => d && d.length);
  if (!chs.length) return [];
  const n = chs[0].length;
  if (!(factor > 1.001) || !(sampleRate > 0) || n < 64) return chs.map((d) => Float32Array.from(d));
  let N = 256; while (N < sampleRate * STRETCH_FRAME_S && N < 4096) N *= 2;
  while (N > 64 && N > 2 * n) N /= 2;                 // a very short clip: shorter frames
  const Ha = Math.max(1, Math.round(N / 4 / factor)); // how far the source moves on per frame
  const Hs = Math.max(1, Math.round(Ha * factor));    // how far the output does
  const half = N / 2, outLen = Math.ceil(n * factor), TAU = 2 * Math.PI;
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((TAU * i) / N);
  const mono = chs.length === 1 ? chs[0] : new Float32Array(n);
  if (chs.length > 1) for (const d of chs) for (let i = 0; i < n; i++) mono[i] += d[i] / chs.length;
  const out = chs.map(() => new Float32Array(outLen));
  const norm = new Float32Array(outLen);
  const re = new Float64Array(N), im = new Float64Array(N), mRe = new Float64Array(N), mIm = new Float64Array(N);
  const mag = new Float64Array(half + 1), ph = new Float64Array(half + 1), prevPh = new Float64Array(half + 1);
  const synth = new Float64Array(half + 1), rot = new Float64Array(half + 1);
  const peaks = [];
  const load = (src, at, r, i) => { for (let j = 0; j < N; j++) { const q = at + j; r[j] = q >= 0 && q < n ? src[q] * win[j] : 0; i[j] = 0; } };
  const frames = Math.ceil((n + half) / Ha) + 1;
  for (let k = 0; k < frames; k++) {
    const at = k * Ha - half, o = k * Hs - half;       // frame k is centred on source k*Ha and on output k*Hs
    if (o >= outLen) break;
    load(mono, at, mRe, mIm); fft(mRe, mIm, false);
    for (let b = 0; b <= half; b++) { mag[b] = Math.hypot(mRe[b], mIm[b]); ph[b] = Math.atan2(mIm[b], mRe[b]); }
    if (k === 0) { for (let b = 0; b <= half; b++) { synth[b] = ph[b]; rot[b] = 0; } }   // the first frame goes down as it is
    else {
      peaks.length = 0;
      for (let b = 1; b < half; b++) if (mag[b] > mag[b - 1] && mag[b] >= mag[b + 1] && (b < 2 || mag[b] > mag[b - 2]) && (b + 2 > half || mag[b] >= mag[b + 2])) peaks.push(b);
      if (!peaks.length) peaks.push(1);
      for (let pi = 0; pi < peaks.length; pi++) {
        const p = peaks[pi], om = (TAU * p) / N;
        let d = ph[p] - prevPh[p] - om * Ha; d -= TAU * Math.round(d / TAU);   // how far this partial runs off its bin's own rate
        let th = synth[p] + Hs * (om + d / Ha) - ph[p]; th -= TAU * Math.round(th / TAU);
        const lo = pi === 0 ? 0 : ((peaks[pi - 1] + p) >> 1) + 1, hi = pi === peaks.length - 1 ? half : (p + peaks[pi + 1]) >> 1;
        for (let b = lo; b <= hi; b++) rot[b] = th;      // the bins round a peak turn with it
      }
      // every bin's own running phase, kept within a turn so a long clip never loses precision
      for (let b = 0; b <= half; b++) { const t = ph[b] + rot[b]; synth[b] = t - TAU * Math.round(t / TAU); }
    }
    for (let b = 0; b <= half; b++) prevPh[b] = ph[b];
    for (let ch = 0; ch < chs.length; ch++) {
      if (chs.length === 1) { re.set(mRe); im.set(mIm); } else { load(chs[ch], at, re, im); fft(re, im, false); }
      for (let b = 0; b <= half; b++) {
        const c = Math.cos(rot[b]), s = Math.sin(rot[b]), xr = re[b], xi = im[b];
        re[b] = xr * c - xi * s; im[b] = xr * s + xi * c;
        if (b > 0 && b < half) { re[N - b] = re[b]; im[N - b] = -im[b]; }
      }
      im[0] = 0; im[half] = 0;
      fft(re, im, true);
      const dst = out[ch];
      for (let j = Math.max(0, -o); j < N && o + j < outLen; j++) dst[o + j] += re[j] * win[j];
    }
    for (let j = Math.max(0, -o); j < N && o + j < outLen; j++) norm[o + j] += win[j] * win[j];
  }
  let peakIn = 0, peakOut = 0;
  for (const d of chs) for (let i = 0; i < n; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > peakIn) peakIn = v; }
  for (const dst of out) for (let i = 0; i < outLen; i++) { if (norm[i] > 1e-3) dst[i] /= norm[i]; const v = dst[i] < 0 ? -dst[i] : dst[i]; if (v > peakOut) peakOut = v; }
  // Never louder than it went in (partials that drift into step can stack a little higher).
  if (peakOut > peakIn && peakOut > 0) { const g = peakIn / peakOut; for (const dst of out) for (let i = 0; i < outLen; i++) dst[i] *= g; }
  return out;
};

// ── DIALOGUE. A conversation can carry a sound (`dlg.sound`, set per dialogue on the 🔊 Sounds
// screen) — a meow for the cat, gibberish for most people — that LOOPS while the line is being
// said. Lines appear whole, there is no typing-out, so "while they are talking" is how long the
// line takes to say: about 18 characters a second (a brisk speaking pace), never under 0.6 s
// ("Hi." is still somebody saying something) and never over 10 s (a paragraph is read, not
// listened to). It also stops the moment the line changes or the conversation ends.
export const TALK_CHARS_PER_S = 18;
export const TALK_MIN_S = 0.6;
export const TALK_MAX_S = 10;
export const talkSeconds = (text) => {
  const n = typeof text === "string" ? text.trim().length : 0;
  if (!n) return 0;
  return Math.min(TALK_MAX_S, Math.max(TALK_MIN_S, n / TALK_CHARS_PER_S));
};
// The sound a conversation talks with: its own, when that sound still exists. There is no
// fallback — a dialogue nobody gave a sound to is silent, the way it always was.
export const dialogueSoundId = (dlg, has) => {
  const id = dlg && typeof dlg.sound === "string" ? dlg.sound : "";
  return id && (typeof has !== "function" || has(id)) ? id : null;
};

// Seconds and bytes the way the library shows them.
export const fmtClipSize = (bytes) => (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((bytes || 0) / 1024)) + " KB");
export const fmtClipDur = (s) => (typeof s === "number" && s > 0 ? (s < 10 ? s.toFixed(1) : String(Math.round(s))) + " s" : "");

/* ── THE ENGINE ──────────────────────────────────────────────────────────────────────────────
 * One per page. Sound effects are decoded ONCE into Web Audio buffers and kept; playing one is a
 * buffer source and a gain node, which is what Web Audio is built for (they are one-shot by design
 * and cost next to nothing). Nothing here runs per frame: the play loop calls `moment` / `event`
 * when something HAPPENS, and `setView` once a frame with four numbers.
 *
 * Music streams through ONE <audio> element instead. Decoding a three-minute track into a buffer
 * is ~70 MB of memory for the sake of a loop the element does natively.
 *
 * Browsers keep audio locked until the first click or key. The engine listens for that itself, once,
 * and unlocks silently — there is no prompt, and a sound fired before it is simply not heard.
 */
// WHICH TRACK PLAYS. A run (or a Playtest) plays the board's `music`. The GAME'S MENUS play too
// (2026-10-18: Blake heard nothing but menu clicks there and took it for "the game audio didn't
// work"): the board's `menuMusic` when he has picked one, else the run's own track. Each track
// keeps its own slider (`musicVol` / `menuMusicVol`). null = silence.
export const musicTrackFor = (board, playing, menu) => {
  if (!board) return null;
  if (playing) return board.music ? { id: board.music, vol: board.musicVol } : null;
  if (!menu) return null;
  if (board.menuMusic) return { id: board.menuMusic, vol: board.menuMusicVol };
  return board.music ? { id: board.music, vol: board.musicVol } : null;
};
// 🔇 TEST MUTE — a TESTING switch for agents driving the game, the twin of 🛡 god mode (godModeOn in
// App.js): no button, nothing on screen. Blake, 2026-10-25, after an agent's hidden test tab played
// the Playtest music out of his speakers: "turn off the music in testing in general". The in-page
// mute agents used to inject only silenced Web Audio, and the music is an <audio> element.
// On while ANY of: `window.__bobMute = true`, `?mute` in the page address, or localStorage
// `bobMute` = "1". Read at every start, so only the sound changes: every moment still starts,
// traces and loops exactly as before, through an output of gain 0, and the music and long-preview
// elements play muted.
export const testMuteOn = () => {
  try {
    if (typeof window === "undefined") return false;
    if (window.__bobMute) return true;
    if (/[?&]mute(?:=1|=true)?(?:&|$)/.test(window.location.search || "")) return true;
    return window.localStorage.getItem("bobMute") === "1";
  } catch (e) { return false; }
};
export const createAudioEngine = ({ loadClip } = {}) => {
  const W = typeof window !== "undefined" ? window : null;
  let ctx = null, master = null, gate = null;    // gate: between master and the speakers, 0 under testMuteOn
  const sounds = new Map();      // id -> sound record
  let board = null;              // the board as played: his picks, the house gunshot behind an empty Gunshot / Shot hit
  let rawBoard = null, house = null; // his board as saved, and houseBasics (setHouse)
  const buffers = new Map();     // clip -> AudioBuffer, decoded once
  const starts = new Map();      // clip -> seconds of quiet to skip (leadingSilence), measured once at decode
  const pending = new Map();     // clip -> Promise<AudioBuffer|null>
  const failed = new Set();      // clips that would not load or decode — not asked for again this session
  let voices = [];               // [{ id, at, src }]
  let view = null;
  const trace = [];              // the last plays, for anyone checking what fired (see `trace` below)
  const music = { el: null, url: null, clip: null, on: false, playing: false, menu: false };
  // THE PLAYER'S VOLUMES (the game's Options screen, 2026-10-17): 0-1 each, multiplying everything
  // underneath them — `effects` is the master gain every moment and talk loop goes through, `music`
  // multiplies the track's own volume. The studio never sets them, so there they stay at 1.
  const vol = { music: 1, effects: 1 };
  const prev = { el: null, url: null, id: null };   // the studio's ▶ for a long sound (see preview)
  const LONG_PREVIEW_S = 20;
  const now = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
  // testMuteOn, applied before anything starts: the effects' gate shut and both elements muted.
  const applyMute = () => {
    const m = testMuteOn();
    if (gate) { try { gate.gain.value = m ? 0 : 1; } catch { /* a closed context */ } }
    for (const el of [music.el, prev.el]) if (el) { try { el.muted = m; } catch { /* gone */ } }
    return m;
  };

  // latencyHint "interactive" is the default, written out so nobody "tunes" it: it is the smallest
  // output buffer the device allows (measured on Blake's PC: 10 ms base + 40 ms out). "playback"
  // or "balanced" would trade that away for battery.
  const ensureCtx = () => {
    if (ctx || !W) return ctx;
    const AC = W.AudioContext || W.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: "interactive" }); master = ctx.createGain(); master.gain.value = vol.effects;
      gate = ctx.createGain(); master.connect(gate); gate.connect(ctx.destination);
    } catch { ctx = null; }
    if (ctx) { applyMute(); syncAwake(); }
    return ctx;
  };
  // KEEP THE SOUND CARD AWAKE WHILE A RUN IS GOING. Chrome parks a Web Audio context's output after
  // about half a minute of pure silence (to save power), and the first sound after that has to wait
  // for the output to be opened again — so a jump after a quiet stretch of walking is the one heard
  // late. During play the context is fed a constant one part in a million (-120 dB: below anything
  // a speaker can reproduce, and DC besides), which is not silence as far as Chrome is concerned.
  // ONLY during play: an open audio stream also keeps Windows from sleeping, which is exactly what
  // the parking is for when nobody is playing.
  let awake = null;
  const AWAKE_LEVEL = 1e-6;
  const syncAwake = () => {
    const want = !!(ctx && music.playing);
    if (want && !awake) {
      try {
        if (typeof ctx.createConstantSource !== "function") return;
        const src = ctx.createConstantSource();
        src.offset.value = AWAKE_LEVEL;
        src.connect(ctx.destination); // not through `master`: nothing should ever turn this up
        src.start();
        awake = src;
      } catch { awake = null; }
    } else if (!want && awake) {
      try { awake.stop(); awake.disconnect(); } catch { /* already gone */ }
      awake = null;
    }
  };
  const unlock = () => {
    const c = ensureCtx();
    if (c && c.state === "suspended") { try { c.resume().catch(() => {}); } catch { /* not allowed yet */ } }
    applyMute();
    if ((music.playing || music.menu) && music.el && music.el.paused) { try { const p = music.el.play(); if (p && p.catch) p.catch(() => {}); } catch { /* still locked */ } }
  };
  if (W && W.addEventListener) {
    for (const ev of ["pointerdown", "keydown", "touchstart"]) W.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  const decode = (clip) => {
    if (!clip || buffers.has(clip) || failed.has(clip)) return Promise.resolve(buffers.get(clip) || null);
    if (pending.has(clip)) return pending.get(clip);
    const p = (async () => {
      try {
        const bytes = loadClip ? await loadClip(clip) : null;
        const c = ensureCtx();
        if (!bytes || !c) { failed.add(clip); return null; }
        // decodeAudioData takes ownership of (detaches) the buffer it is given — hand it a copy so
        // the caller's bytes stay usable.
        const ab = bytes instanceof ArrayBuffer ? bytes.slice(0) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const buf = await new Promise((res, rej) => { const r = c.decodeAudioData(ab, res, rej); if (r && r.then) r.then(res, rej); });
        let skip = 0;
        try { const chs = []; for (let i = 0; i < buf.numberOfChannels; i++) chs.push(buf.getChannelData(i)); skip = leadingSilence(chs, buf.sampleRate); } catch { skip = 0; }
        starts.set(clip, skip);
        buffers.set(clip, buf);
        // The gold pickup's held copy is built now, off the moment: built at the pickup itself it
        // held the frame the sound started on for the tens of ms the stretch takes.
        try {
          const pid = resolveSound({ basic: "pickup", board, has: (id) => sounds.has(id) }), ps = pid ? sounds.get(pid) : null;
          if (ps && ps.clip === clip && typeof setTimeout === "function") setTimeout(() => { if (buffers.get(clip) === buf) stretchedBuffer(clip, buf, PICKUP_LEGENDARY_STRETCH); }, 0);
        } catch { /* built at the first gold pickup instead */ }
        return buf;
      } catch (e) {
        failed.add(clip);
        if (typeof console !== "undefined") console.warn("[Bob] sound file " + clip + " could not be played: " + (e && e.message));
        return null;
      } finally { pending.delete(clip); }
    })();
    pending.set(clip, p);
    return p;
  };

  const note = (row) => { trace.push(row); if (trace.length > 200) trace.shift(); };
  // The clip held `by` times as long, cached (stretchChannels). A context that cannot build one plays the plain clip.
  const stretchedBufs = new Map();
  const stretchedBuffer = (clip, base, by) => {
    const key = clip + "@x" + by;
    if (stretchedBufs.has(key)) return stretchedBufs.get(key);
    let out = base;
    try {
      const c = ensureCtx();
      const chs = []; for (let i = 0; i < base.numberOfChannels; i++) chs.push(base.getChannelData(i));
      const st = stretchChannels(chs, base.sampleRate, by);
      const nb = c.createBuffer(st.length, st[0].length, base.sampleRate);
      st.forEach((d, i) => nb.copyToChannel(d, i));
      out = nb;
    } catch { out = base; }
    stretchedBufs.set(key, out);
    return out;
  };
  const startVoice = (id, gain0, info) => {
    const s = sounds.get(id);
    if (!s || !s.clip) return false;
    const t = now();
    // The sound's own volume (soundVolume) on top of where it is (soundGainAt). Turned all the way
    // down it takes no voice at all, rather than holding a copy slot with silence.
    const gain = gain0 * soundVolume(s);
    if (gain <= 0) { note({ at: t, id, clip: s.clip, gain, heard: false, why: "volume 0", ...info }); return false; }
    // A voice is over when its buffer has run out, read off the clock as well as onended: a
    // source that never reports back (a context that stalled) must not hold its slot for ever,
    // or the copy cap would silence that sound for the rest of the session.
    voices = voices.filter((v) => !v.done && t < v.until);
    const plan = voicePlan(voices, id, t);
    if (!plan.play) { note({ at: t, id, clip: s.clip, gain, heard: false, why: "retrigger", ...info }); return false; }
    const base = buffers.get(s.clip);
    const stretchBy = info && info.stretch > 1 ? info.stretch : 1;
    const buf = base && stretchBy > 1 ? stretchedBuffer(s.clip, base, stretchBy) : base;
    // Not decoded yet: start the decode and skip THIS play. A sound that arrives late is worse
    // than one that does not play — a jump heard a quarter-second after the jump.
    if (!buf) { decode(s.clip); note({ at: t, id, clip: s.clip, gain, heard: false, why: "decoding", ...info }); return false; }
    const c = ensureCtx();
    if (!c) return false;
    // STILL LOCKED (no click or key yet): nothing is started. A source started on a suspended
    // context is not dropped, it is QUEUED, and every one of them would go off together the moment
    // the first click unlocks it.
    if (c.state !== "running") { note({ at: t, id, clip: s.clip, gain, heard: false, why: "locked", ...info }); return false; }
    applyMute();
    if (plan.steal) {
      try { plan.steal.src.stop(); } catch { /* already ended */ }
      plan.steal.done = true;
      voices = voices.filter((v) => v !== plan.steal);
    }
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain();
      // Start where the sound starts (leadingSilence), with a 3 ms ramp in so the cut is never a click.
      const skip = Math.min((starts.get(s.clip) || 0) * stretchBy, Math.max(0, buf.duration - 0.01));
      if (skip > 0) { g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(gain, c.currentTime + 0.003); }
      else g.gain.value = gain;
      src.connect(g); g.connect(master);
      // A moment with a length limit (momentMaxSecs) fades out and stops on the audio clock, so nothing
      // has to come back for it; the voice's slot is freed at the cut, not when the file would have ended.
      const cutAt = soundCutTimes(c.currentTime, buf.duration - skip, info && info.maxSecs);
      if (cutAt) {
        if (!(skip > 0)) g.gain.setValueAtTime(gain, c.currentTime); // anchor the level the fade starts from
        g.gain.setValueAtTime(gain, cutAt[0]); g.gain.linearRampToValueAtTime(0, cutAt[1]);
      }
      const playS = cutAt ? cutAt[1] - c.currentTime : buf.duration - skip;
      const v = { id, at: t, until: t + playS * 1000 + 30, done: false, src, g, asset: info ? info.asset || null : null, slot: info ? info.slot || null : null };
      src.onended = () => { v.done = true; try { g.disconnect(); } catch { /* gone */ } };
      src.start(0, skip);
      if (cutAt) src.stop(cutAt[1] + 0.005); // after start(): a source stopped before it starts throws
      voices.push(v);
      note({ at: t, id, clip: s.clip, gain, heard: true, cut: !!plan.steal, skip, ...(cutAt ? { endsAfter: playS } : null), ...info });
      return true;
    } catch { return false; }
  };
  // THE TALK LOOP (see talkSeconds): one voice of its own, outside the copy cap — it is a single
  // line being said, not a moment that can stack. It loops the clip from where the sound starts,
  // and its end is scheduled on the audio clock with an 80 ms fade, so nothing has to come back
  // and stop it; a new line or the end of the conversation stops it early (talk(null)).
  const talkVoice = { src: null, g: null, token: 0 };
  const stopTalk = () => {
    talkVoice.token++;
    const { src, g } = talkVoice;
    talkVoice.src = null; talkVoice.g = null;
    if (!src) return;
    try {
      const t0 = ctx.currentTime;
      g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(g.gain.value, t0); g.gain.linearRampToValueAtTime(0, t0 + 0.04);
      src.stop(t0 + 0.05);
    } catch { try { src.stop(); } catch { /* already stopped */ } }
  };
  const startTalk = (id, secs, token, slotVol = 1) => {
    const s = sounds.get(id);
    const buf = s && buffers.get(s.clip);
    const c = ctx;
    if (!buf || !c || c.state !== "running" || token !== talkVoice.token || !(secs > 0)) return false;
    const skip = Math.min(starts.get(s.clip) || 0, Math.max(0, buf.duration - 0.01));
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true; src.loopStart = skip; src.loopEnd = buf.duration;
    const g = c.createGain();
    const t0 = c.currentTime, end = t0 + secs, fade = Math.min(0.08, secs / 4), vol = soundVolume(s) * oneVolume(slotVol);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.003);
    g.gain.setValueAtTime(vol, end - fade); g.gain.linearRampToValueAtTime(0, end);
    src.connect(g); g.connect(master);
    applyMute();
    src.onended = () => { try { g.disconnect(); } catch { /* gone */ } if (talkVoice.src === src) { talkVoice.src = null; talkVoice.g = null; } };
    src.start(0, skip); src.stop(end);
    talkVoice.src = src; talkVoice.g = g;
    note({ at: now(), id, clip: s.clip, gain: vol, heard: true, talk: true, secs, skip });
    return true;
  };

  // A HELD LOOP (the car's engine, its radio): one voice of its own like the talk loop, outside the
  // copy cap — it is one thing running, not a moment that stacks. `hold(basic, gainMul, rate, x, y)`
  // once a frame keeps the board's sound for `basic` looping, gliding to the new level and pitch;
  // `stop()` lets it go with a short fade, so it never clicks off.
  const heldLoop = (tag) => {
    const v = { src: null, g: null, id: null };
    const stop = () => {
      const { src, g } = v;
      v.src = null; v.g = null; v.id = null;
      if (!src) return;
      try {
        const t0 = ctx.currentTime;
        g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(g.gain.value, t0); g.gain.linearRampToValueAtTime(0, t0 + 0.08);
        src.stop(t0 + 0.1);
      } catch { try { src.stop(); } catch { /* already stopped */ } }
    };
    // `basic` is a basic sound's key, or { asset, slot } for an asset's own slot (🪚 a chainsaw's Fire,
    // looped while it runs). resolveSound / resolveSoundVol take either the same way.
    const hold = (basic, gainMul, rate, x, y, glide = 0.05) => {
      const spec = basic && typeof basic === "object" ? { asset: basic.asset, slot: basic.slot } : { basic };
      const id = resolveSound({ ...spec, board, has: engine.has });
      if (!id) { if (v.src) stop(); return false; }
      const s = sounds.get(id), c = ctx;
      if (!s || !s.clip || !c || c.state !== "running") return false;
      const buf = buffers.get(s.clip);
      if (!buf) { decode(s.clip); return false; }
      const gain = soundGainAt(x, y, view) * soundVolume(s) * resolveSoundVol({ ...spec, board, has: engine.has }) * gainMul;
      if (v.src && v.id !== id) stop();
      if (!v.src) {
        try {
          const skip = Math.min(starts.get(s.clip) || 0, Math.max(0, buf.duration - 0.01));
          const src = c.createBufferSource();
          src.buffer = buf; src.loop = true; src.loopStart = skip; src.loopEnd = buf.duration;
          const g = c.createGain();
          g.gain.setValueAtTime(0, c.currentTime);
          src.connect(g); g.connect(master);
          applyMute();
          src.onended = () => { try { g.disconnect(); } catch { /* gone */ } };
          src.start(0, skip);
          v.src = src; v.g = g; v.id = id;
          note({ at: now(), id, clip: s.clip, gain, heard: true, [tag]: true, skip });
        } catch { return false; }
      }
      try { const t0 = c.currentTime; v.g.gain.setTargetAtTime(gain, t0, glide); v.src.playbackRate.setTargetAtTime(rate, t0, 0.08); } catch { /* gone */ }
      return true;
    };
    return { v, stop, hold };
  };
  const engineVoice = heldLoop("engine"), radioVoice = heldLoop("radio");
  // 🪚 One held loop per running chainsaw (WEAPON_ABILITIES.automatic), keyed by who holds it: "player"
  // or a unit's "r,c". A loop nobody renewed this frame is let go by sawLoopsEnd, so a unit that died,
  // walked off the level or was left behind by a door stops buzzing without anyone remembering it.
  const sawVoices = new Map(), sawSeen = new Set();
  const stopSaws = () => { for (const v of sawVoices.values()) v.stop(); sawVoices.clear(); sawSeen.clear(); };
  const stopEngine = () => { engineVoice.stop(); radioVoice.stop(); stopSaws(); };

  const engine = {
    // 🚗 THE CAR ENGINE: the board's Car engine sound looped while `on`, placed at x/y like a moment
    // for the off-screen fade. Called once a frame from the play loop; engineLoop(false) lets it go.
    // LOUDER ON THE THROTTLE (2026-11-01, Blake: "engine sounds should get louder when on throttle"):
    // `gas` is the pedal held, and the engine swells to full with it and falls back to an idle
    // murmur off it (carEngineGain), whatever the speed; the pitch still climbs with the speed
    // (`speed01`, 0 at rest to 1 at the engine's top speed).
    // THE CAR RADIO plays beside it the whole time you are in the car, at its own steady level —
    // no pedal or speed in it (Blake: "a radio sound thats always on").
    engineLoop: (on, speed01 = 0, x, y, gas = false) => {
      if (!on) { if (engineVoice.v.src || radioVoice.v.src) stopEngine(); return false; }
      const sp = Math.max(0, Math.min(1, speed01 || 0));
      radioVoice.hold("carRadio", 1, 1, x, y);
      return engineVoice.hold("car", carEngineGain(gas, sp), 0.8 + 0.8 * sp, x, y, gas ? 0.06 : 0.18);
    },
    // 🪚 A RUNNING CHAINSAW: its weapon's own Fire sound, looped for as long as it is called each frame
    // with `on` (Blake: "When they press F ... the Fire sound starts"). Off, or not called this frame,
    // it fades out like the car engine. Call sawLoopsEnd() once a frame after every holder's call.
    sawLoop: (key, on, asset, x, y) => {
      if (!key) return false;
      if (!on || !asset) { const v = sawVoices.get(key); if (v) { v.stop(); sawVoices.delete(key); } return false; }
      let v = sawVoices.get(key);
      if (!v) { v = heldLoop("saw"); sawVoices.set(key, v); }
      sawSeen.add(key);
      return v.hold({ asset, slot: "fire" }, 1, 1, x, y);
    },
    sawLoopsEnd: () => {
      for (const [k, v] of sawVoices) if (!sawSeen.has(k)) { v.stop(); sawVoices.delete(k); }
      sawSeen.clear();
    },
    stopSaws: () => stopSaws(),
    // The library: every sound record (the board is picked out of the same list).
    setLibrary: (records, boardRec) => {
      sounds.clear();
      for (const r of records || []) if (isSoundRecord(r)) sounds.set(r.id, r);
      rawBoard = splitHurtDeath(boardRec || (records || []).find(isSoundBoard) || null);
      board = withHouseBasics(rawBoard, house);
      engine.syncMusic();
    },
    // The house picks behind an empty basic row (houseBasics, worked out from the weapons by the app).
    setHouse: (h) => { house = h && typeof h === "object" ? h : null; board = withHouseBasics(rawBoard, house); },
    has: (id) => sounds.has(id),
    board: () => board,
    // Decode ahead of need, so the first jump of a run is heard. Takes sound ids.
    preload: (ids) => { for (const id of ids || []) { const s = sounds.get(id); if (s && s.clip) decode(s.clip); } },
    // The camera's rectangle in level pixels, once a frame during play; null outside play.
    setView: (v) => { view = v; },
    // ONE MOMENT: the asset's own sound for `slot`, else the basic one, else nothing (resolveSound).
    // x/y place it in the level for the off-screen fade; leave them out for full volume.
    // `minGain` is the floor that fade stops at, for a moment that must be heard wherever it
    // happens (an explosion, see EXPLOSION_MIN_GAIN).
    // `scale` turns one call down (the game's menu click, which on its own over a quiet menu was
    // "too loud"); 1 everywhere else.
    // A call that names no basic gets the slot's own from ASSET_SOUND_SLOTS (a gun's Fire → Gunshot,
    // a throwable's Throw → Swing), so no weapon slot is silent just because a caller passed null.
    moment: ({ asset, slot, basic: basicIn, x, y, minGain = 0, scale = 1, stretch = 1, maxSecs } = {}) => {
      const basic = basicIn != null ? basicIn : (asset && slot ? slotBasicOf(asset, slot) : null);
      const id = resolveSound({ asset, slot, basic, board, has: engine.has });
      if (!id) return false;
      const gain = Math.max(soundGainAt(x, y, view), Math.min(1, minGain));
      if (gain <= 0.02) return false;
      // Times the slider beside the pick that chose this sound (resolveSoundVol).
      const sv = resolveSoundVol({ asset, slot, basic, board, has: engine.has });
      return startVoice(id, gain * sv * scale, { slot: slot || null, basic: basic || null, asset: asset ? asset.id || null : null, stretch, maxSecs: maxSecs !== undefined ? maxSecs : momentMaxSecs({ slot, basic }) });
    },
    // Fade out and stop any still-playing moment started for this asset + slot (e.g. a charge laser's
    // Fire sound when the trigger is released early or hands over to the Hit blast).
    stopAssetSlot: (asset, slot) => {
      const aid = asset && asset.id;
      if (!aid || !slot) return false;
      let stopped = false;
      for (const v of voices.slice()) {
        if (v.done || v.asset !== aid || v.slot !== slot) continue;
        v.done = true;
        stopped = true;
        try {
          if (ctx && v.g && v.g.gain && typeof v.g.gain.linearRampToValueAtTime === "function") {
            const t0 = ctx.currentTime;
            if (typeof v.g.gain.cancelScheduledValues === "function") v.g.gain.cancelScheduledValues(t0);
            if (typeof v.g.gain.setValueAtTime === "function") v.g.gain.setValueAtTime(v.g.gain.value ?? 0, t0);
            v.g.gain.linearRampToValueAtTime(0, t0 + 0.03);
            v.src.stop(t0 + 0.035);
          } else v.src.stop();
        } catch { /* already ended */ }
      }
      if (stopped) voices = voices.filter((v) => !v.done);
      return stopped;
    },
    // An everyday moment with no asset behind it (a door, a pickup, a menu click).
    // `opts.stretch`: hold the sound that many times as long (stretchChannels).
    event: (key, x, y, scale = 1, opts) => engine.moment({ basic: key, x, y, scale, stretch: opts && opts.stretch > 1 ? opts.stretch : 1 }),
    // The studio's ▶: one sound, full volume, decoded first if it has to be. A LONG one (a music
    // track) is streamed through its own element instead — decoding it would keep tens of MB in
    // memory for the rest of the session just to hear it once — and pressing ▶ on it again stops it.
    // `vol`: the slider beside the ▶ (a slot's volume), so ▶ sounds the way the game will play it.
    preview: async (id, vol = 1) => {
      const s = sounds.get(id);
      if (!s) return false;
      unlock();
      if (prev.el && !prev.el.paused) { try { prev.el.pause(); } catch { /* gone */ } if (prev.id === id) { prev.id = null; return false; } }
      if ((s.dur || 0) > LONG_PREVIEW_S && W && typeof W.Audio === "function") {
        const bytes = loadClip ? await loadClip(s.clip) : null;
        if (!bytes) return false;
        if (!prev.el) prev.el = new W.Audio();
        if (prev.url) { try { URL.revokeObjectURL(prev.url); } catch { /* gone */ } }
        prev.url = URL.createObjectURL(new Blob([bytes], { type: clipMime(s.clip) }));
        prev.el.src = prev.url; prev.id = id;
        prev.el.volume = Math.min(1, soundVolume(s) * oneVolume(vol)); // an element stops at 1 (see SOUND_VOL_MAX)
        applyMute();
        try { await prev.el.play(); } catch { return false; }
        note({ at: now(), id, clip: s.clip, gain: 1, heard: true, preview: true, streamed: true });
        return true;
      }
      await decode(s.clip);
      if (ctx && ctx.state === "suspended") { try { await ctx.resume(); } catch { /* still locked */ } }
      return startVoice(id, oneVolume(vol), { preview: true });
    },
    // Play raw bytes once (the uploader's check that a file is really audio), without keeping them.
    decodeBytes: async (bytes) => {
      const c = ensureCtx();
      if (!c) return null;
      const ab = bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes.slice(0);
      return new Promise((res) => { try { const r = c.decodeAudioData(ab, res, () => res(null)); if (r && r.then) r.then(res, () => res(null)); } catch { res(null); } });
    },
    // MUSIC. `on` is the player's toggle, `playing` is "a run or Playtest is going". The track is
    // the board's `music`. Any change to the three goes through syncMusic, which is the only thing
    // that starts, swaps or stops the element.
    setMusicOn: (on) => { music.on = !!on; engine.syncMusic(); },
    // The game's menus are up (title over, no run going): their music plays (see musicTrackFor).
    setMenuMusic: (on) => { music.menu = !!on; engine.syncMusic(); },
    setPlaying: (playing) => { music.playing = !!playing; if (!playing) { stopTalk(); stopEngine(); } syncAwake(); engine.syncMusic(); },
    // A LINE OF DIALOGUE BEING SAID: loop sound `id` for `secs` (talkSeconds), replacing whatever
    // line was talking. talk(null) stops it. A sound not decoded yet starts when it is, provided
    // the same line is still up — a talk loop a beat late is fine, unlike a jump.
    talk: (id, secs, vol = 1) => {
      stopTalk();
      if (!id || !(secs > 0) || !sounds.has(id)) return false;
      const token = talkVoice.token;
      const s = sounds.get(id);
      if (buffers.has(s.clip)) return startTalk(id, secs, token, vol);
      decode(s.clip).then(() => startTalk(id, secs, token, vol));
      return false;
    },
    syncMusic: async () => {
      const tr = musicTrackFor(board, music.playing, music.menu);
      const s = tr ? sounds.get(tr.id) : null;
      const want = music.on && s && s.clip ? s.clip : null;
      if (!want) { if (music.el && !music.el.paused) { try { music.el.pause(); } catch { /* gone */ } } return; }
      if (!W || typeof W.Audio !== "function") return;
      if (!music.el) { music.el = new W.Audio(); music.el.loop = true; music.el.preload = "auto"; }
      // Every sync, not only on a new track: setLibrary calls this when the slider saves, so the
      // track playing now follows the slider without restarting.
      music.el.volume = Math.min(1, soundVolume(s) * oneVolume(tr.vol)) * vol.music;
      applyMute();
      if (music.clip !== want) {
        const bytes = loadClip ? await loadClip(want) : null;
        if (!bytes) return;
        // The toggle or the track may have changed while the file was being fetched.
        const tr2 = musicTrackFor(board, music.playing, music.menu);
        const s2 = tr2 ? sounds.get(tr2.id) : null;
        if (!(music.on && s2 && s2.clip === want)) return;
        if (music.url) { try { URL.revokeObjectURL(music.url); } catch { /* gone */ } }
        music.url = URL.createObjectURL(new Blob([bytes], { type: clipMime(want) }));
        music.clip = want;
        music.el.src = music.url;
      }
      if (music.el.paused) { try { const p = music.el.play(); if (p && p.catch) p.catch(() => {}); } catch { /* locked until the first input */ } }
    },
    musicState: () => ({ on: music.on, playing: music.playing, menu: music.menu, clip: music.clip, paused: music.el ? music.el.paused : true }),
    // The game's Options sliders (see `vol`). Applied at once: the master gain for what is sounding
    // now and everything after, and the music element through syncMusic without a restart.
    setVolumes: ({ music: m, effects: e } = {}) => {
      const unit = (v, d) => (typeof v === "number" && isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
      vol.music = unit(m, vol.music); vol.effects = unit(e, vol.effects);
      if (master) { try { master.gain.value = vol.effects; } catch { /* a closed context */ } }
      engine.syncMusic();
    },
    volumes: () => ({ ...vol }),
    stopAll: () => { voices = []; },
    unlock,
    // What has played, newest last: [{ at, id, clip, gain, slot, basic, asset }]. Read by tests and
    // by anyone checking that a moment fired the clip it should.
    trace: () => trace.slice(),
    state: () => ({ context: ctx ? ctx.state : "none", decoded: [...buffers.keys()], voices: voices.filter((v) => !v.done).length, skips: Object.fromEntries(starts), awake: !!awake, talking: !!talkVoice.src, muted: testMuteOn() }),
  };
  return engine;
};
