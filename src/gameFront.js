// THE GAME'S FRONT END — BOB AS PLAYERS GET IT (2026-10-17; the look redone 2026-10-18).
// (The game is called BOB. Earlier notes here said "Bob Okay"; the "Okay" was never his.)
//
// The studio is not the game (Blake, 2026-10-08, emphatic). The game is a title sequence ("BLAKE
// Presents…", then "BOB"), a main menu (New Game, Load Game, Options, Unlocks, Quit Game), and a
// run of floor 1 with none of the editor on screen. It is the SAME app at a second address — the
// page path ends in /game (see isGameAddress) — so it plays his levels, looks and sounds through
// the exact engine the studio's 🏁 Play run uses, and every fix to play reaches both at once. A
// second StackBlitz project or a second codebase would have been a second copy of 28,000 lines to
// keep in step, and the first fix made in one would have been missing from the other.
//
// This file is the rules, with no React and no studio code, the way audio.js and anim.js are: the
// save shape, the options, the unlock record, and the game's own little store. App.js wires them.
//
// WHERE A GAME'S SAVES LIVE: their own IndexedDB database, "bobOkayGame", never the studio's
// `bobAssetStudio` store. Three reasons, each of which has cost this project a day before:
// * The studio's store is his LIBRARY. Its loaders, the orphan scan and the keeper's sweep all walk
//   it by key family, and a record they do not recognise is exactly what a loader that throws looks
//   like from the outside. Nothing of the game's goes near it.
// * localStorage is FULL on every copy of his game (Chrome's 5 MiB cap; see CLAUDE.md "Saving"), so
//   a save written there would fail silently on his machine and work in every test browser.
// * The keeper reads every IndexedDB record of a game address off disk (tools/read-chrome-leveldb.js)
//   but keeps only STRING values under the studio's key families. The game stores plain objects
//   under "game:" keys, so the sweep skips them and they never reach his save folder or `saves`.
// A play-through is the player's, not Blake's library: losing one is a lost checkpoint, not lost
// work, so it gets this simple store rather than the library's five-way wiring.

// ---------- the address ----------
// /bob or /game (with or without a slash or index.html) at the end of the path, or ?game in the
// query for any host where a path cannot be chosen. /bob is the address named after the game
// (2026-10-18, when he said the game is BOB): https://cbm971.github.io/BobAssetBuilder/bob/. The
// older /game/ keeps working so no link he has saved goes dead.
export const GAME_PATH_RE = /\/(bob|game)(\/(index\.html)?)?$/i;
export const isGameAddress = (loc) => {
  if (!loc) return false;
  if (GAME_PATH_RE.test(loc.pathname || "")) return true;
  return /(^|[?&])game(=|&|$)/i.test((loc.search || "").replace(/^\?/, "&"));
};
// The address of the game for whichever copy the studio is running in: the studio's own folder
// plus "bob/" (so the Pages studio at /BobAssetBuilder/ opens /BobAssetBuilder/bob/, and the
// dev server's / opens /bob/).
export const gameAddressFor = (loc) => {
  if (!loc) return "bob/";
  const path = (loc.pathname || "/").replace(/[^/]*$/, "");
  return (loc.origin || "") + path + "bob/";
};

// ---------- the title sequence ----------
// The intro is drawn by public/index.html before a byte of the app has loaded (his words: "before
// anything else even loads"), so these timings are mirrored there in its CSS. They are here for
// the React side, which decides when the intro may hand over to the menu.
// "Blake presents…" fades in, then half a second after it is fully in, "Bob" pops.
export const INTRO_PRESENTS_IN_MS = 250;     // black first, so the fade reads as a fade
export const INTRO_PRESENTS_FADE_MS = 1000;
export const INTRO_BOB_AT_MS = INTRO_PRESENTS_IN_MS + INTRO_PRESENTS_FADE_MS + 500;
export const INTRO_BOB_POP_MS = 520;
// The menu never comes up before "Bob" has been on screen long enough to read.
export const INTRO_MIN_MS = INTRO_BOB_AT_MS + INTRO_BOB_POP_MS + 1300;
export const INTRO_OUT_MS = 700;
// How long the intro still has to run, `elapsed` ms after it started. A skip (any key or click)
// once the game has loaded cuts it to the fade-out.
export const introRemainingMs = (elapsed, skipped) => (skipped ? 0 : Math.max(0, INTRO_MIN_MS - Math.max(0, elapsed || 0)));

// ---------- the main menu ----------
// The menu click plays at this share of its sound board volume — at full it was "too loud" over
// the menus (Blake, 2026-10-18), while the same sound in the studio stays as he set it.
export const GAME_MENU_CLICK_GAIN = 0.45;
// Blake's list, in his order (2026-10-17). Ids, not labels, are what the code switches on.
export const GAME_MENU = [
  { id: "new", label: "New Game" },
  { id: "load", label: "Load Game" },
  { id: "options", label: "Options" },
  { id: "unlocks", label: "Unlocks" },
  { id: "quit", label: "Quit Game" },
];
// THE LEADERBOARD ROW (2026-11-28, src/leaderboard.js): his list with Leaderboard before Quit Game, and
// only while the game has a board to show (LEADERBOARD_URL set); with none it is his list exactly.
export const GAME_MENU_LEADERBOARD = { id: "leaderboard", label: "Leaderboard" };
export const gameMenuRows = (lbOn) => (lbOn ? [...GAME_MENU.slice(0, -1), GAME_MENU_LEADERBOARD, GAME_MENU[GAME_MENU.length - 1]] : GAME_MENU);
// Up/down through a list, wrapping, skipping disabled rows.
export const menuStep = (items, at, dir) => {
  const n = (items || []).length;
  if (!n) return 0;
  let i = at;
  for (let tries = 0; tries < n; tries++) {
    i = (i + dir + n) % n;
    if (!items[i].disabled) return i;
  }
  return at;
};

// ---------- who you play ----------
// New Game opens the CHARACTER SELECT (2026-10-18, Blake: "inboxes like in super smash bros", pulling
// "from the characters inside of the Starter sub category"). The roster is every dressed look filed
// under Starter — Bob, Bobby, Bobert, Bobette, Bobbi, Rob, Roberta on his copy — read live from the
// library, so a look he files under Starter tomorrow is a box on the screen tomorrow. Bob leads (he
// is the hero; the cursor starts on him), the rest by name.
// pickStartLook is the fallback when the folder is empty: "Bob" by NAME (a rename to "Bob" is how
// he would point the game at a new hero), else the first Starter, else any look.
export const START_LOOK_FOLDER = "starter";
const normName = (s) => String(s || "").trim().toLowerCase();
export const starterLooks = (assets) => {
  const looks = (assets || []).filter((a) => a && a.type === "character" && a.id && normName(a.category) === START_LOOK_FOLDER);
  return looks.sort((a, b) => (normName(a.name) === "bob" ? -1 : 0) - (normName(b.name) === "bob" ? -1 : 0) || String(a.name || "").localeCompare(String(b.name || "")) || (a.id < b.id ? -1 : 1));
};
export const pickStartLook = (assets) => {
  const looks = (assets || []).filter((a) => a && a.type === "character" && a.id);
  const starters = looks.filter((a) => normName(a.category) === START_LOOK_FOLDER);
  return starters.find((a) => normName(a.name) === "bob") || looks.find((a) => normName(a.name) === "bob") || starters[0] || looks[0] || null;
};
// The Smash grid: SIX boxes to a row, however long the roster (Blake, 2026-11-07: "It should be 6
// characters per row"; it was 5 from 2026-10-31). A short last row is finished with Coming Soon boxes
// (selectGridFill).
export const SELECT_GRID_COLS = 6;
export const selectGridCols = (n) => (n > 0 ? SELECT_GRID_COLS : 1);
// THE BOXES NEVER CHANGE SIZE WITH THE ROSTER (Blake, 2026-11-07: "whenever I added a starter
// character ... it made the boxes for all of the characters smaller ... The boxes should not change
// size when you add rows"). The box was the screen's height shared out over however many rows there
// were, so Bobena, the 16th Starter, opened a 4th row of 5 and shrank every box by a quarter. Now a
// box is the size three rows give, always (the size he had before her); rows past that scroll.
export const SELECT_GRID_ROWS_SHOWN = 3;
export const selectBoxPx = (vw, vh) => Math.round(Math.max(92, Math.min(176, vw * 0.095, (vh * 0.36) / SELECT_GRID_ROWS_SHOWN)));
// LOOKS THE SELECT SHOWS AS SAVED, never auto-dressed in a random shirt and pants (Blake, 2026-11-07:
// "for the auto dress in the character selection, make an exception for Bobena" — she wears his Pink
// Dress, and the roll put a shirt and pants on over it). By name, any case.
export const SELECT_KEEP_OUTFIT = ["bobena"];
export const keepsSavedOutfit = (look) => !!look && SELECT_KEEP_OUTFIT.includes(normName(look.name));
// How much of a fighter's height fills a Character Select portrait box (`gameArt` `frac`), and how
// much fills a Coming Soon silhouette box (Blake, 2026-10-31: zoomed out a touch from 0.3 so a
// growing roster does not crowd the faces, and Coming Soon zoomed out further so Bob's head-and-
// shoulders silhouette reads clearly inside the box).
export const FIGHTER_PORTRAIT_FRAC = 0.36;
export const SOON_PORTRAIT_FRAC = 0.52;
// Arrow keys over that grid. Left/right wrap along the whole list; up/down keep the column, and a
// step into the short last row lands on its last box rather than on nothing.
export const gridStep = (n, cols, at, dx, dy) => {
  if (n <= 0) return 0;
  if (dx) return (at + dx + n) % n;
  const rows = Math.ceil(n / cols);
  const col = at % cols;
  let row = Math.floor(at / cols) + dy;
  row = (row + rows) % rows;
  return Math.min(n - 1, row * cols + col);
};

// ---------- difficulty ----------
// Blake (2026-10-18): Easy gives 4 lives, Medium 2, Hard 1 (2026-11-01: Easy down to 3), and running out ends the run on the
// Game Over / Retry screen. A life is a whole try: losing one is the ordinary death (back to the
// gate you came in by, full HP). It is counted per RUN in `deaths`, saved with the checkpoint, so
// quitting to the menu and loading cannot buy them back. 🐱 Extra Lives (the item) are separate and
// spent first — they get you up where you fell, as they always have.
// Blake (2026-10-18, second word on it): a life of the run is "how you do in the level editor, with
// full HP, not as if you have a multi lives ability" — and they are DRAWN as the player's own head
// (HUD and the difficulty boxes), never the 🐱 Extra Life symbol. Sharing that symbol is what made
// the run's lives read as the ability. An ability's lives keep the cat, on their own row above.
// `points` multiplies every score payout of the run (Blake, 2026-11-28: "1.5x more points on medium
// and 2x more points on hard"). Never written on a menu; landing on Medium or Hard on the character
// select flashes it once, rising off the top of that box (gameShell.js .gDiffPts). Every landing
// flashes: entering the difficulty step on the box already lit, a step either way, a click on it
// (Blake, 2026-11-28: "the medium one never popped up and the hard one was inconsistent" -- it
// flashed on a step UP only, and Medium is where the step opens).
export const DIFFICULTIES = [
  { id: "easy", label: "Easy", lives: 3, points: 1 },
  { id: "medium", label: "Medium", lives: 2, points: 1.5 },
  { id: "hard", label: "Hard", lives: 1, points: 2 },
];
// The flash's words for landing on a difficulty: "1.5X Points", "2X Points"; null on 1x (Easy).
export const diffPointsFlash = (id) => {
  const d = DIFFICULTIES.find((x) => x.id === id);
  return d && d.points > 1 ? d.points + "X Points" : null;
};
export const DEFAULT_DIFFICULTY = "medium";
export const difficultyOf = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES.find((d) => d.id === DEFAULT_DIFFICULTY);
// Lives still in hand, the one being played included (Hard starts on 1). `oneUps` is how many 🍄 One
// Up items this run has picked up (2026-10-21): each one is one more life of exactly this kind.
const wholeCount = (n) => Math.max(0, Math.round(Number(n) || 0));
export const runLivesLeft = (diffId, deaths, oneUps) => Math.max(0, difficultyOf(diffId).lives + wholeCount(oneUps) - wholeCount(deaths));
// Does this death end the run? `deathsBefore` is the count before it.
export const deathEndsRun = (diffId, deathsBefore, oneUps) => runLivesLeft(diffId, (deathsBefore || 0) + 1, oneUps) <= 0;

// ---------- the menu's backdrop: one of his levels, with his people walking it ----------
// Blake's mock-up had the menu over a park scene with made-up figures; he wants "actual characters
// not those made up ones … some Bob stuff going on in the background". So the menu stands over one
// of his own levels, drawn by the game's own tile and prop code (App.js menuSceneFor), with his
// Starter crew and that level's own placed units strolling along its ground. Nobody fights, nothing
// is simulated: a walker follows the level's top surface, turns at a wall, a drop or now and then
// for no reason, and stops to stand a moment. The geometry is here, the drawing is in App.js.
//
// Which levels: the street levels of the floor most of his levels belong to (not rooms, not
// sewers), ranked by what there is to look at. A placed PROP is his drawn art and counts three; an
// emoji object counts one, and only the first 40 (a field of grass emoji is not scenery); the sum
// is capped so a church of 300 objects cannot drown out a street full of people, and each unit
// adds six. He called a low-ranked pick "a pretty boring level", so the order is fixed: the main
// menu always stands over the best of them.
//
// EACH SCREEN HAS ITS OWN LEVEL (Blake, 2026-10-18: "when you went to different sub menus it used
// different menus / level screenshots"). MENU_SCENE_VIEWS gives every screen its slot in that
// ranked lineup — the main menu the best, the character select the next, and so on.
//
// THE MAIN MENU IS PINNED TO THE UFO CRASH SITE (Blake, 2026-11-25: "the title level changed from
// the UFO one to the mansion one, I prefer the UFO one there how it was"). The ranking alone let
// Trailer Park M25 (the Miami mansion, 262) climb over M14 (231) the day it was saved, and the title
// changed under him without anyone touching the menu. So MENU_SCENE_PINNED names the menu's level
// by id (a rename cannot unpin it); only if that level is gone does the menu fall back to the best.
//
// NO TWO SCREENS EVER SHARE A LEVEL (Blake, same day: "make sure no two menus reuse a level").
// menuSceneLevels hands out the pinned levels first and then the lineup in order, skipping every
// level already given out, so a pin can never make the next screen show the same level again (the
// old slot-by-index sceneLevelFor gave the select screen M14 the moment M14 stopped being first,
// and a ?scene pin doubled up the same way). The lineup runs on into the other floors' street levels
// after the main floor's, so a level only repeats if he has fewer street levels than screens in all.
export const MENU_SCENE_PROP_CAP = 160;
export const MENU_SCENE_VIEWS = ["menu", "select", "load", "options", "unlocks", "gameOver", "toBeContinued", "leaderboard"];
export const MENU_SCENE_PINNED = { menu: "eb4dqst" }; // Trailer Park M14, the UFO crash site
export const menuLevelScore = (l) => {
  const objs = Object.values((l && l.fx) || {}).flat().filter(Boolean);
  const props = objs.filter((o) => o.kind === "prop").length;
  return Math.min(MENU_SCENE_PROP_CAP, props * 3 + Math.min(40, objs.length - props)) + 6 * Object.keys((l && l.enemies) || {}).length;
};
export const menuLevelLineup = (levels, full = fullGameOn()) => {
  const all = (levels || []).filter((l) => l && l.cols && l.rows && !floorIsHidden(l.floor, full)); // no backdrop gives away a floor still being built
  const street = all.filter((l) => !l.isRoom && l.cols >= 40 && l.rows >= 20 && !/sewer/i.test((l.floor || "") + " " + (l.name || "")));
  if (!street.length) return all.slice(0, 1);
  const floors = {};
  for (const l of street) floors[l.floor || ""] = (floors[l.floor || ""] || 0) + 1;
  const main = Object.keys(floors).sort((a, b) => floors[b] - floors[a] || (a < b ? -1 : 1))[0];
  const rank = (a, b) => menuLevelScore(b) - menuLevelScore(a) || (a.id < b.id ? -1 : 1);
  return [...street.filter((l) => (l.floor || "") === main).sort(rank), ...street.filter((l) => (l.floor || "") !== main).sort(rank)];
};
export const pickMenuLevel = (levels) => menuLevelLineup(levels)[0] || null;
// Every screen's level, { view: level }. `pins` is { view: level } (a level the caller found, or
// nothing); a pinned level is that screen's and no other screen's.
export const menuSceneLevels = (lineup, pins = {}) => {
  const out = {};
  if (!lineup || !lineup.length) return out;
  const used = new Set();
  for (const v of MENU_SCENE_VIEWS) { const p = pins && pins[v]; if (p && !used.has(p.id)) { out[v] = p; used.add(p.id); } }
  const rest = lineup.filter((l) => !used.has(l.id));
  let i = 0;
  for (const v of MENU_SCENE_VIEWS) {
    if (out[v]) continue;
    // Fewer levels than screens in all: only then does one come round again.
    out[v] = rest.length ? rest[i++ % rest.length] : lineup[i++ % lineup.length];
  }
  return out;
};
export const sceneLevelFor = (lineup, view, pins) => {
  const all = menuSceneLevels(lineup, pins);
  return all[view] || all.menu || null;
};
// The row each column's walkable top surface is on: the first solid cell from the top with a body's
// height of open air over it (so a tree canopy or a roof with no room under the sky is skipped
// past, and so is a ceiling). null where nothing in the column can be stood on.
export const MENU_BODY_ROWS = 7;
export const sceneSurface = (rows, cols, solidAt, bodyRows = MENU_BODY_ROWS) => {
  const out = new Array(cols).fill(null);
  for (let c = 0; c < cols; c++) {
    let open = 0;
    for (let r = 0; r < rows; r++) {
      if (solidAt(r, c)) { if (open >= bodyRows) { out[c] = r; break; } open = 0; }
      else open++;
    }
  }
  return out;
};
// Where the view stands vertically: the ground the walkers are on (the median of the surface) a
// little under three-quarters of the way down, the way the mock-up framed its gravel path.
export const MENU_GROUND_AT = 0.76;
// The level's main ground: the median of the surface. Walkers start only within MENU_GROUND_BAND rows
// of it, so nobody begins on a rooftop or a ledge (and, turning at every step of more than a row,
// nobody climbs onto one either).
export const MENU_GROUND_BAND = 4;
export const sceneGroundRow = (surface, rows) => {
  const s = (surface || []).filter((v) => v != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : rows - 4;
};
export const sceneTopRow = (surface, rows, viewRows) => {
  const ground = sceneGroundRow(surface, rows);
  return Math.max(0, Math.min(Math.max(0, rows - viewRows), Math.round(ground - viewRows * MENU_GROUND_AT)));
};
// One walker, `dt` seconds on. A walker is { x (its centre, px), foot (px, eased), dir (±1), speed
// (px/s), idle (s left standing), phase (the walk cycle, the loop's own 0.03 rad per px) }.
// It turns back at the level's ends, at a step of more than one row, and at a column with no
// surface, and stands for a beat when it does half the time.
export const MENU_WALK_PHASE_PER_PX = 0.03;
export const stepMenuWalker = (w, dt, surface, cell, rnd = Math.random) => {
  const ease = (foot, to) => foot + (to - foot) * Math.min(1, dt * 12);
  if (w.idle > 0) return { ...w, idle: Math.max(0, w.idle - dt), walking: false };
  const n = surface.length;
  const cur = Math.max(0, Math.min(n - 1, Math.floor(w.x / cell)));
  const nx = w.x + w.dir * w.speed * dt;
  const c = Math.floor(nx / cell);
  const here = surface[cur], next = c >= 1 && c < n - 1 ? surface[c] : null;
  if (next == null || (here != null && Math.abs(next - here) > 1)) {
    return { ...w, dir: -w.dir, idle: rnd() < 0.5 ? 0.5 + rnd() * 1.5 : 0, walking: false };
  }
  const out = { ...w, x: nx, foot: ease(w.foot, next * cell), walking: true, phase: (w.phase || 0) + w.speed * dt * MENU_WALK_PHASE_PER_PX };
  // Now and then — about once every twelve seconds of walking — stop and look the other way.
  if (rnd() < dt / 12) { out.dir = -w.dir; out.idle = 0.8 + rnd() * 2; out.walking = false; }
  return out;
};

// ---------- saved games ----------
// A save is a CHECKPOINT: made as each level of the run goes live (the gate you came in by is where
// it puts you back, the same place a death does), and again on Quit to Main Menu. It holds what
// the run needs to be rebuilt — the seed, and the level by its run key AND its level id, because
// buildRun is re-run from the seed over whatever levels exist when it is loaded and he keeps
// editing them — plus what you were carrying.
export const GAME_SAVE_VERSION = 1;
export const GAME_SAVES_MAX = 12;
export const newGameSaveId = (now = Date.now()) => "g" + now.toString(36) + Math.floor(Math.random() * 1296).toString(36);
export const makeGameSave = (prev, s) => ({
  v: GAME_SAVE_VERSION,
  id: (prev && prev.id) || s.id || newGameSaveId(),
  startedAt: (prev && prev.startedAt) || s.startedAt || Date.now(),
  savedAt: s.savedAt || Date.now(),
  seed: String(s.seed || ""),
  nodeKey: s.nodeKey || null,
  levelId: s.levelId || null,
  levelName: s.levelName || "",
  floor: s.floor || "",
  runFloor: s.runFloor || "",   // the floor the RUN is for (buildRun opts.floor), so Load Game rebuilds that floor's run
  gateKey: s.gateKey || null,
  lookId: s.lookId || "",
  lookName: s.lookName || "",
  weaponId: s.weaponId || "",
  throwId: s.throwId || "",
  throwCount: Math.max(0, Math.round(Number(s.throwCount) || 0)),
  // The whole throwable row in pickup order (App.js throwStackToSave / throwStackFromSave), groups
  // { id, n }. null on a save made before the row: the load then reads throwId/throwCount as one group.
  throws: Array.isArray(s.throws) ? s.throws.filter((g) => g && g.id && Number.isFinite(Number(g.n)) && Math.round(Number(g.n)) >= 1).map((g) => ({ id: String(g.id), n: Math.round(Number(g.n)) })) : null,
  equipped: s.equipped && typeof s.equipped === "object" ? { ...s.equipped } : {},
  hp: typeof s.hp === "number" && isFinite(s.hp) ? s.hp : null,
  wallet: Math.max(0, Math.round(Number(s.wallet) || 0)),
  livesUsed: Math.max(0, Math.round(Number(s.livesUsed) || 0)),
  difficulty: difficultyOf(s.difficulty || (prev && prev.difficulty)).id,
  deaths: Math.max(0, Math.round(Number(s.deaths) || 0)),
  oneUps: Math.max(0, Math.round(Number(s.oneUps) || 0)), // 🍄 lives picked up this run, so Load cannot lose them
  score: s.score && typeof s.score === "object" ? JSON.parse(JSON.stringify(s.score)) : null,
  objectives: s.objectives && Array.isArray(s.objectives.list) ? { list: s.objectives.list.map((o) => ({ ...o })), done: [...(s.objectives.done || [])] } : null,
  talkSpent: [...(s.talkSpent || [])],
  playSecs: Math.max(0, Number(s.playSecs) || 0),
  // 🧪 Timed buffs still running (a drink), each with the milliseconds it has LEFT, so a load or the
  // next floor gives back what remained (App.js buffsToSave / buffsFromSave).
  buffs: Array.isArray(s.buffs) ? s.buffs.filter((b) => b && typeof b === "object" && b.left > 0).map((b) => ({ ...b })) : [],
  // 🚪 Your followers (App.js followerToSave / followerFromSave), so they go on to the next floor with
  // you (carryToNextFloor keeps the field) and come back on a load (Blake, 2026-11-26: "be sure
  // followers follow across levels"). A save from before them has none.
  allies: Array.isArray(s.allies) ? s.allies.filter((a) => a && a.spawn && typeof a.spawn === "object").map((a) => JSON.parse(JSON.stringify(a))) : [],
  // 🗺️ What every level of the run has been through — its dead, the ones who left with you, taken
  // pedestals, scenes played, what was said (App.js runWorldToSave / applyRunWorld), so a load is the
  // same run and not the seed laid out fresh (Blake, 2026-11-26). null on an older save, and on a new
  // floor (carryToNextFloor): that is a different run.
  world: s.world && Array.isArray(s.world.nodes) ? JSON.parse(JSON.stringify({ nodes: s.world.nodes.filter((n) => n && n.key) })) : null,
});
// Newest first, at most GAME_SAVES_MAX, one per id (the newest copy of an id wins).
export const sortGameSaves = (saves) => {
  const byId = new Map();
  for (const s of saves || []) if (s && s.id && (!byId.has(s.id) || (s.savedAt || 0) > (byId.get(s.id).savedAt || 0))) byId.set(s.id, s);
  return [...byId.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).slice(0, GAME_SAVES_MAX);
};
export const upsertGameSave = (saves, save) => sortGameSaves([save, ...(saves || []).filter((s) => s && s.id !== save.id)]);
export const dropGameSave = (saves, id) => (saves || []).filter((s) => s && s.id !== id);
// Which run node a loaded save resumes at: its own key when that key still holds the same level,
// else wherever that level now sits in the rebuilt run, else nothing (the caller starts the run
// from its beginning — the levels changed under the save).
export const resumeNodeKey = (run, save) => {
  if (!run || !run.nodes || !save) return null;
  const n = save.nodeKey && run.nodes[save.nodeKey];
  if (n && n.level && (!save.levelId || n.level.id === save.levelId)) return save.nodeKey;
  if (save.levelId) for (const k of Object.keys(run.nodes)) { const m = run.nodes[k]; if (m && m.level && m.level.id === save.levelId) return k; }
  return null;
};
// "12:04" or "1:02:09" — the play time a save row shows.
export const formatPlayTime = (secs) => {
  const t = Math.max(0, Math.floor(Number(secs) || 0));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const two = (n) => (n < 10 ? "0" : "") + n;
  return h ? h + ":" + two(m) + ":" + two(s) : m + ":" + two(s);
};
// The run's seconds are kept per level in the score (sc.secs); the play time is their sum.
export const scorePlaySecs = (score) => Object.values((score && score.secs) || {}).reduce((n, v) => n + (Number(v) || 0), 0);

// ---------- options ----------
// Volumes are 0-100 on screen and multiply everything (the music element, the effects' master
// gain); fullscreen is the browser's own, asked for on the click that turns it on.
// The difficulty last started with rides here too, so the character select opens on it.
export const GAME_OPTIONS_DEFAULT = { music: 80, effects: 100, difficulty: DEFAULT_DIFFICULTY };
export const normalizeGameOptions = (o) => {
  const pct = (v, d) => (typeof v === "number" && isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : d);
  return { music: pct(o && o.music, GAME_OPTIONS_DEFAULT.music), effects: pct(o && o.effects, GAME_OPTIONS_DEFAULT.effects), difficulty: difficultyOf(o && o.difficulty).id };
};

// ---------- unlocks ----------
// What a player has turned up across every game on this copy: each item they have picked up or
// bought, each kind of enemy they have put down, and the floors they have finished. The Unlocks
// screen draws everything that could be found as a silhouette and fills in what has been.
// Ids only — the art comes from his library when the screen is drawn, so a garment he redraws
// shows its new self here too.
// `floorsWith` is who finished each floor: { [floor]: [look names, lower case] } — Roberta unlocks
// on a floor finished AS ROB, so the floor alone is not enough. Names, not ids: a look he saves
// under a new name forks a new id, and "Rob" is what he means.
// `floorsDiff` is the hardest difficulty each fighter finished each floor on: { [floor]: { [look
// name, lower case]: 1 Easy | 2 Medium | 3 Hard } }. Blake (2026-10-18): a yellow outline over the
// medal's T for Medium, red for Hard; and Rob stays locked until the Trailor Park is beaten on Hard.
// `met` is every conversation that has opened in a game, by the DIALOGUE's name (lower case) — Bob
// Li unlocks on meeting Bob Li (Blake, 2026-10-24). The dialogue's name, not the speaker's or the
// look's: the Tree Tops 2 NPC who says it wears the Bob Li starter look itself (2026-10-31).
// `picked` is every pickup (a record from before it was counted starts at the items already found), repeats and all (no lock reads it: Super Bob is 500 UNIQUE items, `found`); `kills` is every hostile
// defeated and `rangedKills` the ones whose last blow was a shot or a throw (Agent Bob 1,000, Bob The Alien 500).
// `meleeKills` are the kills whose last blow was YOUR swing with a melee weapon in hand (Bobb, 250; Blake 2026-11-26):
// not a shot, a throw, a stomp, a car, bare fists, or an ally's blow. Counted from 2026-11-26 on; nothing before it can be known.
export const newGameRecord = () => ({ found: [], defeated: [], floors: [], floorsWith: {}, floorsDiff: {}, met: [], bestScore: 0, kills: 0, rangedKills: 0, meleeKills: 0, floorKills: {}, picked: 0, games: 0 });
export const diffRank = (id) => Math.max(1, DIFFICULTIES.findIndex((d) => d.id === difficultyOf(id).id) + 1);
export const normalizeGameRecord = (r) => {
  const b = newGameRecord();
  if (!r || typeof r !== "object") return b;
  const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && x))] : []);
  const n = (v) => Math.max(0, Math.round(Number(v) || 0));
  const fw = {};
  if (r.floorsWith && typeof r.floorsWith === "object") for (const k of Object.keys(r.floorsWith)) { const v = ids(r.floorsWith[k]); if (k && v.length) fw[k] = v; }
  const fd = {};
  if (r.floorsDiff && typeof r.floorsDiff === "object") for (const f of Object.keys(r.floorsDiff)) {
    const v = r.floorsDiff[f], o = {};
    if (f && v && typeof v === "object") for (const who of Object.keys(v)) { const k = Math.round(Number(v[who])); if (who && k >= 1 && k <= DIFFICULTIES.length) o[who] = k; }
    if (Object.keys(o).length) fd[f] = o;
  }
  // floorKills: enemies defeated on each floor, by floorKey (so either spelling of a floor is one count).
  const fk = {};
  if (r.floorKills && typeof r.floorKills === "object") for (const f of Object.keys(r.floorKills)) { const k = floorKey(f), v = n(r.floorKills[f]); if (k && v) fk[k] = (fk[k] || 0) + v; }
  return { found: ids(r.found), defeated: ids(r.defeated), floors: ids(r.floors), floorsWith: fw, floorsDiff: fd, met: ids(r.met), bestScore: n(r.bestScore), kills: n(r.kills), rangedKills: n(r.rangedKills), meleeKills: n(r.meleeKills), floorKills: fk, picked: r.picked === undefined ? ids(r.found).length : n(r.picked), games: n(r.games) };
};
// Returns the SAME object when nothing changed, so a caller can skip the write. A pickup of something
// already found changes nothing but the count of pickups.
export const recordFound = (rec, id) => (!id ? rec : { ...rec, picked: (rec.picked || 0) + 1, found: rec.found.includes(id) ? rec.found : [...rec.found, id] });
export const recordMet = (rec, dialogueName) => {
  const k = normName(dialogueName), had = rec.met || [];
  return !k || had.includes(k) ? rec : { ...rec, met: [...had, k] };
};
// `floor`: the floor the kill happened on (the level's Floor, or the run's inside a room) — floorKills.
// `melee`: the last blow was your melee-weapon swing (meleeKills). A shot or throw (`ranged`) never counts as melee.
export const recordDefeated = (rec, id, ranged, floor, melee) => (!id ? rec : { ...rec, kills: rec.kills + 1, ...(floorKey(floor) ? { floorKills: { ...(rec.floorKills || {}), [floorKey(floor)]: ((rec.floorKills || {})[floorKey(floor)] || 0) + 1 } } : {}), rangedKills: (rec.rangedKills || 0) + (ranged ? 1 : 0), meleeKills: (rec.meleeKills || 0) + (melee && !ranged ? 1 : 0), defeated: rec.defeated.includes(id) ? rec.defeated : [...rec.defeated, id] });
export const recordFloorDone = (rec, floor, score, lookName, diffId) => {
  const who = normName(lookName), had = (rec.floorsWith && rec.floorsWith[floor]) || [];
  const floorsWith = !floor || !who || had.includes(who) ? rec.floorsWith || {} : { ...(rec.floorsWith || {}), [floor]: [...had, who] };
  // Only the hardest finish counts, and only when a difficulty is given (older callers and saves have none).
  const hadDiff = (rec.floorsDiff && rec.floorsDiff[floor]) || {}, rank = diffId ? diffRank(diffId) : 0;
  const floorsDiff = !floor || !rank || (hadDiff[who || ""] || 0) >= rank ? rec.floorsDiff || {} : { ...(rec.floorsDiff || {}), [floor]: { ...hadDiff, [who || ""]: rank } };
  return { ...rec, floors: !floor || rec.floors.includes(floor) ? rec.floors : [...rec.floors, floor], floorsWith, floorsDiff, bestScore: Math.max(rec.bestScore, Math.round(Number(score) || 0)) };
};

// ---------- the player card: what a fighter starts with, and the floors they have beaten ----------
// Blake (2026-10-18): the character select shows each fighter's STARTING stats, and "which levels
// each character has beaten like a sort of player card" — a medal per floor, "a sort of T symbol"
// for the Trailor Park. The medal's mark is the floor name's first letter, so a floor he adds later
// gets its own medal with no code. Stats are the look's saved ones (the run starts as it is saved),
// read the way the HUD reads them: a stat left unset is 5, DEF is the look's own defense.
export const STARTER_STATS = [
  { k: "stat.hp", l: "HP", stat: "hp" },
  { k: "stat.str", l: "STR", stat: "strength" },
  { k: "stat.def", l: "DEF", def: true },
  { k: "stat.spd", l: "SPD", stat: "speed" },
  { k: "stat.agi", l: "AGI", stat: "agility" },
  { k: "stat.int", l: "INT", stat: "intelligence" },
];
export const starterStats = (look) => {
  const st = (look && look.stats) || {};
  return STARTER_STATS.map((s) => ({ k: s.k, l: s.l, v: s.def ? Math.max(0, Math.round((look && look.defense) || 0)) : Math.round(Number(st[s.stat] ?? 5)) || 0 }));
};
export const floorMark = (floor) => { const m = String(floor || "").trim().match(/[A-Za-z0-9]/); return m ? m[0].toUpperCase() : "?"; };
// A floor with a DRAWN picture instead of its letter (gameShell.js FloorMedal): the Trailor Park is a
// little trailer and Vietnam an army helmet (Blake, 2026-10-25: "an outline of a small simple
// identifyable Trailor", "That will be an outline of a helmet"). Either spelling of Trailor counts.
export const FLOOR_ICONS = { trailerpark: "trailer", vietnam: "helmet", fantasy: "castle" };
export const floorIcon = (floor) => FLOOR_ICONS[floorKey(floor)] || null;
// Floors the card shows a medal for even before a run can start on them (Blake, 2026-10-25: make the
// Vietnam medal "even though there isn't enough to route to vietnam yet"). App.js gameFloors adds
// each one after the intro floors when no intro level names it.
export const PLANNED_FLOORS = ["Vietnam"];
// THE ORDER THE FLOORS ARE PLAYED IN. Floor 1 is the Trailer Park, then Vietnam. Until Vietnam S1
// (2026-11-10) the Trailer Park held the ONLY Intro level, so a run built with no floor named (New
// Game, and a save rebuilt by Load Game) always started there. buildRun's "no floor" picks among
// every Intro, so with Vietnam's own Intro a New Game would have started in Vietnam on some seeds.
// The game names its floor now: a save's own `runFloor`, else floor 1. A save made before this has
// no runFloor and rebuilds exactly as it was made (floor 1's Intro and Exit were the only ones then).
export const GAME_FLOORS = ["Trailer Park", "Vietnam", "Fantasy"];
// A FLOOR STILL BEING BUILT goes here instead (2026-12-21, how Fantasy was made while the game was a
// two-floor demo): what players get never shows it. No run reaches it, no menu backdrop, medal, Unlocks
// tile or enemy names it, and its items (asset.homeFloor, App.js floorAssets) roll nowhere else.
// Empty since 2026-12-23: "make sure it also activates the main game since we are no longer going with
// the 2 floor beta." A switch with no button, like god mode, shows an unfinished floor to whoever builds
// it: ?full in the address, localStorage bobFull = "1", or window.__bobFull = true.
export const LATER_FLOORS = [];
// Levels that play on one floor only, whatever their gates say: the Fantasy floor's, and the Dungeon
// under it (its sub-floor, as the sewers are Trailer Park's and the tree tops Vietnam's).
export const SEALED_FLOORS = { fantasy: "Fantasy", dungeon: "Fantasy" };
export const sealedFloorOf = (floor) => SEALED_FLOORS[floorKey(floor)] || "";
// Never dealt, never shown: a blank to load, rename and build on.
export const TEMPLATE_FLOOR = "Template";
export const fullGameOn = () => {
  try {
    if (typeof window === "undefined") return false;
    if (window.__bobFull) return true;
    if (/[?&]full(?:=1|=true)?(?:&|$)/.test(window.location.search || "")) return true;
    return window.localStorage.getItem("bobFull") === "1";
  } catch (e) { return false; }
};
// A level sealed to another floor, or a template, has no place in a run of `floor`.
export const levelOffRun = (l, floor) => { const own = sealedFloorOf(l && l.floor); return floorIsHidden(l && l.floor, true) || (!!own && !!floorKey(floor) && floorKey(own) !== floorKey(floor)); };
export const playFloors = (full = fullGameOn(), later = LATER_FLOORS) => (full ? [...GAME_FLOORS, ...later] : GAME_FLOORS);
export const floorIsHidden = (floor, full = fullGameOn(), later = LATER_FLOORS) => {
  const k = floorKey(floor);
  return !!k && (k === floorKey(TEMPLATE_FLOOR) || (!full && later.some((f) => floorKey(f) === k)));
};
export const gameRunFloor = (save) => String((save && save.runFloor) || "").trim() || GAME_FLOORS[0];
// Floors in play order (GAME_FLOORS), any other floor after them in the order given.
export const orderGameFloors = (floors) => {
  const order = playFloors(true);
  const rank = (f) => { const i = order.findIndex((g) => floorKey(g) === floorKey(f)); return i < 0 ? order.length : i; };
  return (floors || []).map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i).map((x) => x.f);
};
// THE FLOORS ARE CHAINED (Blake, 2026-11-10: "Yes, chain floors"). A floor's end — the Trailer Park's
// helicopter rope and the General's briefing — no longer ends the game: play goes straight on into
// the next floor in GAME_FLOORS. gameNextFloor is that floor: "" after the last one, and "" for a
// floor that is not in the list.
export const gameNextFloor = (floor, full = fullGameOn()) => {
  const list = playFloors(full), i = list.findIndex((g) => floorKey(g) === floorKey(floor));
  return i < 0 || i + 1 >= list.length ? "" : list[i + 1];
};
// NO FLOOR COMPLETE CARD (Blake, 2026-11-14: "No need for the floor complete pop up after a level.
// Maybe a 'To be continued' after beating Vietnam"). What the game shows when a floor ends, given
// the floor that comes next ("" when there is none a run can be laid on): "nextFloor" is a black
// hold while the next floor's run starts by itself (what the card's Continue used to do), and
// "toBeContinued" is the one screen after the last floor (it reads THE END since the game is all
// three of its floors, 2026-12-23), which leads to the main menu.
export const floorEndView = (nextFloor) => (nextFloor ? "nextFloor" : "toBeContinued");
// The save a finished floor leaves for the next: the SAME game (its id, seed, fighter, difficulty,
// lives, money, score, HP, what is worn and held) at the START of the next floor's run. No level to
// resume at, so resumeNodeKey finds none and the run begins at the floor's Intro, arrival scene and
// all; none of the old floor's objectives or spent signs come along. The SCORE's total carries, but
// its per-level books (seconds and clears, App.js scoreLevelClear) are kept by run slot — "run1",
// "run2" — and every floor's run starts again at run1, so the finished floor's entries are filed
// under its name: the play time still sums them all, and the new floor's levels pay their clears.
export const fileScoreUnderFloor = (score, floor) => {
  if (!score || typeof score !== "object") return score;
  const tag = (book) => { const o = {}; for (const k of Object.keys(book || {})) o[k.includes("|") ? k : floor + "|" + k] = book[k]; return o; };
  return { ...score, secs: tag(score.secs), cleared: tag(score.cleared) };
};
export const carryToNextFloor = (save, nextFloor, now = Date.now()) => makeGameSave(save, {
  ...save, savedAt: now, runFloor: nextFloor, floor: nextFloor,
  score: fileScoreUnderFloor(save.score, gameRunFloor(save)),
  nodeKey: null, levelId: null, levelName: "", gateKey: null,
  objectives: { list: [], done: [] }, talkSpent: [],
  // A new floor is a new run: nothing of this one's levels goes with you, and a follower's home (the
  // cell it was placed in, App.js unitHomeAt) names a level of THIS run, so it is left behind too.
  world: null,
  allies: (save.allies || []).map((a) => ({ ...a, home: null })),
});
export const withPlannedFloors = (floors) => {
  const out = [...(floors || [])];
  for (const f of PLANNED_FLOORS) if (!out.some((g) => floorKey(g) === floorKey(f))) out.push(f);
  return out;
};
// The medals one fighter's card shows: every floor a run can start on (`floors`, App.js — the floors
// of his intro levels), in that order, then any other floor this look has finished. `done` is
// finished AS THIS LOOK (record.floorsWith, by name), not by anyone.
export const lookFloorMedals = (rec, lookName, floors) => {
  const r = normalizeGameRecord(rec), who = normName(lookName);
  const list = [];
  const seen = new Set();
  const add = (f) => { const k = floorKey(f); if (!f || !k || seen.has(k)) return; seen.add(k); list.push(f); };
  for (const f of floors || []) add(f);
  for (const f of Object.keys(r.floorsWith)) if (r.floorsWith[f].includes(who)) add(f);
  // `diff` is the hardest difficulty this look beat the floor on ("easy" | "medium" | "hard"), null
  // when it has not — the medal's picture fills white for Easy, and gets a yellow outline for Medium
  // and a red one for Hard.
  return list.map((f) => {
    const done = !!who && floorWasDone(r, f, who), rank = done ? floorDiffRank(r, f, who) : 0;
    return { floor: f, mark: floorMark(f), icon: floorIcon(f), done, diff: done ? DIFFICULTIES[Math.max(1, rank) - 1].id : null };
  });
};

// ---------- locked starters ----------
// Blake (2026-10-18): Bobby unlocks once the Trailor Park floor is done, Bobert at 50 items unlocked (found),
// Roberta once Trailor Park is done AS ROB — and all three show on the select screen, locked.
// Matched by look NAME (lower case), like Bob is. A floor matches by its letters only, and his
// "Trailor" spelling and the usual one are the same floor, so a rename either way keeps the lock.
// A lock's name is matched with its spaces taken out, so "VietBob" (how he wrote it) and the look's
// saved "Viet Bob" are one fighter, and a rename either way keeps the lock.
export const STARTER_LOCKS = [
  { name: "bobby", floor: "Trailer Park" },
  { name: "bobert", items: 50 },
  { name: "roberta", floor: "Trailer Park", as: "rob" },
  { name: "rob", floor: "Trailer Park", diff: "hard" }, // Blake (2026-10-18): Rob is locked until the Trailor Park is beaten on Hard, by anyone
  { name: "viet bob", floor: "Vietnam", diff: "hard" }, // Blake (2026-10-24): "lock the VietBob Character behind beating the vietnam level on Hard"
  { name: "bob li", met: "Bob Li" }, // Blake (2026-10-24): open once the "Bob Li" conversation has been met in a game (record.met)
  { name: "robbie", items: 100 }, // Blake (2026-10-25): lock Robbie behind 100 items found (same rule as Bobert's 50)
  { name: "robert", items: 200 }, // Blake (2026-10-31): lock Robert behind 200 items found
  { name: "super bob", items: 500 }, // Blake (2026-11-06): "It should require picking up 500 unique items" — distinct items found, like Robert's 200; repeats never count
  { name: "bob the alien", ranged: 500 }, // Blake (2026-10-31): "until you have defeated 500 enemies with Ranged weapons"
  { name: "agent bob", kills: 1000 }, // Blake (2026-10-31): "until you have defeated 1,000 enemies"
  { name: "the general", kills: 500, on: "Vietnam" }, // Blake (2026-11-07): "the general should be unlocked by defeating 500 enemies in Vietnam" (was 1,000 ranged kills, earlier the same day)
  { name: "bob the builder", floor: "Vietnam", diff: "medium", characters: 5 }, // Blake (2026-11-26): "it is unique wins like filling player cards for the unlock with medium wins" — five DIFFERENT fighters, each having beaten Vietnam on Medium or Hard (record.floorsDiff); repeats by one fighter never count. It was Hard earlier that day.
  { name: "bobb", melee: 250 }, // Blake (2026-11-26): "Bobb should be locked until you defeat X enemies with melee weapons" (there was no melee lock, so 100), then "Actually make it 250 Meelee kills." (record.meleeKills, counted from that day)
  { name: "bobena", enemies: 50 }, // Blake (2026-11-07): "50 unique enemies. Like the stats show how many enemies you have met"
];
const lockKey = (s) => normName(s).replace(/\s+/g, "");
const floorKey = (s) => normName(s).replace(/[^a-z]/g, "").replace(/trailor/g, "trailer");
const floorWasDone = (rec, floor, as) => {
  const k = floorKey(floor);
  if (!as) return (rec.floors || []).some((f) => floorKey(f) === k);
  return Object.keys(rec.floorsWith || {}).some((f) => floorKey(f) === k && rec.floorsWith[f].includes(as));
};
// The hardest difficulty rank a floor was beaten on: by `as` (a look name), or by anyone when
// omitted. 0 when never, or when it was beaten before difficulties were recorded (that reads as Easy).
const floorDiffRank = (rec, floor, as) => {
  const k = floorKey(floor);
  let best = 0;
  for (const f of Object.keys(rec.floorsDiff || {})) if (floorKey(f) === k) for (const who of Object.keys(rec.floorsDiff[f])) if (!as || who === as) best = Math.max(best, rec.floorsDiff[f][who]);
  return best;
};
// How many DIFFERENT fighters beat a floor on `minRank` or harder ("VietBob" and "Viet Bob" are one).
const floorDiffCharacters = (rec, floor, minRank) => {
  const k = floorKey(floor), who = new Set();
  for (const f of Object.keys(rec.floorsDiff || {})) if (floorKey(f) === k) for (const n of Object.keys(rec.floorsDiff[f])) if (rec.floorsDiff[f][n] >= minRank) who.add(lockKey(n));
  return who.size;
};
// Items found that are items (the Unlocks screen's Items tab), not every id in `found`.
export const itemsFoundCount = (rec, assets) => {
  const items = new Set(unlockPool(assets, "items").map((a) => a.id));
  return (rec.found || []).filter((id) => items.has(id)).length;
};
// Enemies defeated that are enemies (the Unlocks screen's Enemies tab), not every id in `defeated`.
export const enemiesDefeatedCount = (rec, assets) => {
  const pool = unlockPool(assets, "enemies");
  const enemies = new Set(pool.map((a) => a.id));
  return (rec.defeated || []).filter((id) => (enemies.size ? enemies.has(id) : true)).length;
};
// null when the look is open; otherwise { need, have, of } — `need` is the line its card shows.
export const starterLock = (look, rec, assets) => {
  const lock = look && STARTER_LOCKS.find((l) => lockKey(l.name) === lockKey(look.name));
  if (!lock) return null;
  const r = normalizeGameRecord(rec);
  if (lock.met) return r.met.some((m) => lockKey(m) === lockKey(lock.met)) ? null : { need: "Meet " + lock.met };
  if (lock.picks) return r.picked >= lock.picks ? null : { need: "Collect " + lock.picks + " Items", have: r.picked, of: lock.picks };
  if (lock.melee) return r.meleeKills >= lock.melee ? null : { need: "Defeat " + lock.melee.toLocaleString("en-US") + " Enemies With Melee Weapons", have: r.meleeKills, of: lock.melee };
  if (lock.ranged) return r.rangedKills >= lock.ranged ? null : { need: "Defeat " + lock.ranged.toLocaleString("en-US") + " Enemies With Ranged Weapons", have: r.rangedKills, of: lock.ranged };
  if (lock.kills && lock.on) { const have = r.floorKills[floorKey(lock.on)] || 0; return have >= lock.kills ? null : { need: "Defeat " + lock.kills.toLocaleString("en-US") + " Enemies in " + lock.on, have, of: lock.kills }; }
  if (lock.kills) return r.kills >= lock.kills ? null : { need: "Defeat " + lock.kills.toLocaleString("en-US") + " Enemies", have: r.kills, of: lock.kills };
  if (lock.enemies || lock.uniqueEnemies) {
    const needCount = lock.enemies || lock.uniqueEnemies;
    const have = enemiesDefeatedCount(r, assets);
    return have >= needCount ? null : { need: "Defeat " + needCount + " Unique Enemies", have, of: needCount };
  }
  if (lock.items) {
    const have = itemsFoundCount(r, assets);
    return have >= lock.items ? null : { need: "Unlock " + lock.items + " Items", have, of: lock.items };
  }
  if (lock.diff && lock.characters) {
    const have = floorDiffCharacters(r, lock.floor, diffRank(lock.diff));
    return have >= lock.characters ? null : { need: "Beat " + lock.floor + " on " + difficultyOf(lock.diff).label + (diffRank(lock.diff) < DIFFICULTIES.length ? " or Harder" : "") + " With " + lock.characters + " Unique Characters", have, of: lock.characters };
  }
  if (lock.diff) {
    const rank = diffRank(lock.diff);
    return floorDiffRank(r, lock.floor, lock.as) >= rank ? null : { need: "Complete " + lock.floor + " on " + difficultyOf(lock.diff).label };
  }
  if (floorWasDone(r, lock.floor, lock.as)) return null;
  return { need: "Complete " + lock.floor + (lock.as ? " as " + lock.as.charAt(0).toUpperCase() + lock.as.slice(1) : "") };
};
// The character select's order (Blake, 2026-10-24): "put locked characters beneath unlocked
// characters but they become ABC order when unlocked". Every open fighter first, Bob leading and the
// rest A to Z (starterLooks' order), then every locked one, A to Z among themselves. Unlocking one
// moves it up into the open run, in its alphabetical place.
export const starterRoster = (assets, rec) => {
  const open = [], shut = [];
  for (const a of starterLooks(assets)) (starterLock(a, rec, assets) ? shut : open).push(a);
  return [...open, ...shut];
};
// The fighters a record change just opened (Blake, 2026-10-25: when you unlock a character it says
// "Unlocked", then their box, then their name). Locked under `before`, open under `after`.
// App.js putGameRecord calls it on every record change and queues one banner per fighter.
export const newlyUnlocked = (assets, before, after) => starterLooks(assets).filter((a) => starterLock(a, before, assets) && !starterLock(a, after, assets));
// How long that banner stays up, ms (the ubLife animation in App.js's CSS runs the same 4.2 s).
export const UNLOCK_BANNER_MS = 4200;
// How many "Coming Soon" boxes finish the grid's last row (Blake, 2026-10-24: "whenever a row of
// characters is incomplete ... an outline of Bob with enough character to complete the row").
export const selectGridFill = (n, cols) => (n > 0 && cols > 0 ? (cols - (n % cols)) % cols : 0);
// What each Unlocks tab lists, in a stable order (by name). Items are what can be carried or worn —
// weapons (not their projectiles), clothing and consumables; enemies are every animal and every
// dressed look, since any look can be placed as a unit. `only` (a Set of ids) narrows a tab further:
// the Enemies tab passes who a run can actually deal (App.js gameKillableIds) plus who was defeated.
export const UNLOCK_TABS = [
  { id: "items", label: "Items", match: (a) => a.type === "weapon" || a.type === "equipment" || a.type === "item" },
  { id: "enemies", label: "Enemies", match: (a) => a.type === "enemy" || a.type === "character" },
];
export const unlockPool = (assets, tabId, only) => {
  const tab = UNLOCK_TABS.find((t) => t.id === tabId) || UNLOCK_TABS[0];
  // An item of a floor the demo does not have (homeFloor) is not on its list, or a tile could never be filled.
  return (assets || []).filter((a) => a && a.id && tab.match(a) && !floorIsHidden(a.homeFloor) && (!only || only.has(a.id))).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")) || (a.id < b.id ? -1 : 1));
};

// Roll a 0..999999 seed string that never deals the immediately preceding run's seed twice in a row.
export const freshRunSeed = (prevSeed = "", rng = Math.random) => {
  const prev = String(prevSeed ?? "").trim();
  const n = Math.max(0, Math.min(999999, Math.floor(rng() * 1000000)));
  let s = String(n);
  if (prev && s === prev) s = String((n + 1) % 1000000);
  return s;
};

// ---------- the game's own store ----------
// One small IndexedDB database. Values are plain objects (structured clone), never strings — see
// the header for why that keeps them out of the keeper's sweep. When IndexedDB cannot be opened (a
// private window that refuses it) the game still plays; it just forgets on reload.
export const GAME_DB_NAME = "bobOkayGame", GAME_DB_STORE = "kv";
// `leaderboard` is the last name typed and the player's best post per board (src/leaderboard.js normalizeLbMemory).
export const GAME_KEYS = { saves: "game:saves", options: "game:options", record: "game:record", leaderboard: "game:leaderboard", slot: "game:slot" };
// SAVE FILES (Blake, 2026-11-29: "add multiple save files to the main game ... nest it under options").
// Each file is its own player: its own Unlocks record and its own Load Game list. Options (volumes,
// difficulty) and the leaderboard name are the copy's, shared by every file. File 1 keeps the keys the
// game always used, so the progress made before files existed IS File 1; files 2+ add "@n".
export const GAME_SLOTS = 3;
export const normalizeGameSlot = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= GAME_SLOTS ? n : 1; };
export const slotKey = (key, slot) => (normalizeGameSlot(slot) === 1 ? key : key + "@" + normalizeGameSlot(slot));
export const stepGameSlot = (slot, dir) => ((normalizeGameSlot(slot) - 1 + (dir < 0 ? GAME_SLOTS - 1 : 1)) % GAME_SLOTS) + 1;
export const createGameStore = (idb = (typeof indexedDB !== "undefined" ? indexedDB : null)) => {
  const mem = new Map();
  let conn = null;
  const open = () => {
    if (conn) return conn;
    conn = new Promise((resolve) => {
      try {
        if (!idb) return resolve(null);
        const req = idb.open(GAME_DB_NAME, 1);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(GAME_DB_STORE)) db.createObjectStore(GAME_DB_STORE); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
        setTimeout(() => resolve(null), 6000); // an open that never answers must not hang the menu (see idbOpen in App.js)
      } catch { resolve(null); }
    });
    return conn;
  };
  const run = async (mode, fn) => {
    const db = await open();
    if (!db) return { ok: false };
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(GAME_DB_STORE, mode);
        const req = fn(tx.objectStore(GAME_DB_STORE));
        tx.onabort = tx.onerror = () => resolve({ ok: false });
        req.onsuccess = () => resolve({ ok: true, value: req.result });
        req.onerror = () => resolve({ ok: false });
      } catch { resolve({ ok: false }); }
    });
  };
  return {
    get: async (k) => { const r = await run("readonly", (st) => st.get(k)); if (r.ok && r.value !== undefined) return r.value; return mem.has(k) ? mem.get(k) : null; },
    set: async (k, v) => { mem.set(k, v); const r = await run("readwrite", (st) => st.put(v, k)); return r.ok; },
  };
};
