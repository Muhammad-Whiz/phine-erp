// ============================================================
// PHINE-ERP — WONDERLAND library
// Kittu api's personal world state. Everything lives in the
// browser's localStorage — the honoured observer can play
// freely without ever touching the vault.
// ============================================================

"use client";

export const WL_PREFIX = "ph-wonder-";

export function wlGet<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(WL_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function wlSet<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WL_PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — play continues */
  }
}

export const pktDay = (): string => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

export const pktHour = (): number => {
  const d = new Date(Date.now() + 5 * 3600_000);
  return d.getUTCHours();
};

// ---------------- quests (main + side) ----------------

export interface Quest {
  id: string;
  label: string;
  kind: "main" | "side";
  done: boolean;
  doneOn: string | null;
}

export const DEFAULT_QUESTS: Quest[] = [
  { id: "q-observe", label: "Morning vault observation — check the net position", kind: "main", done: false, doneOn: null },
  { id: "q-tokens", label: "Review today's fee tokens", kind: "main", done: false, doneOn: null },
  { id: "q-diary", label: "Write one diary page", kind: "main", done: false, doneOn: null },
  { id: "s-coldbrew", label: "Drink something cold and lovely", kind: "side", done: false, doneOn: null },
  { id: "s-stretch", label: "Stretch for 5 minutes", kind: "side", done: false, doneOn: null },
  { id: "s-plants", label: "Water the real plants", kind: "side", done: false, doneOn: null },
];

export function loadQuests(): Quest[] {
  const saved = wlGet<Quest[]>("quests", []);
  if (!saved.length) return DEFAULT_QUESTS.map((q) => ({ ...q }));
  // merge in any new defaults, keep done flags per day
  const day = pktDay();
  return saved.map((q) => ({ ...q, done: q.doneOn === day }));
}

export interface CoinState {
  coins: number;
  earnedOn: string;
  spentTotal: number;
}

export function loadCoins(): CoinState {
  return wlGet<CoinState>("coins", { coins: 0, earnedOn: pktDay(), spentTotal: 0 });
}

// ---------------- gachapon ----------------

export interface GachaItem {
  id: string;
  name: string;
  emoji: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  foundOn: string;
}

export const GACHA_POOL: { name: string; emoji: string; rarity: GachaItem["rarity"]; weight: number }[] = [
  { name: "Star Sticker", emoji: "⭐", rarity: "common", weight: 26 },
  { name: "Cherry Pin", emoji: "🍒", rarity: "common", weight: 22 },
  { name: "Cloud Charm", emoji: "☁️", rarity: "common", weight: 20 },
  { name: "Tiny Bow", emoji: "🎀", rarity: "common", weight: 16 },
  { name: "Moon Badge", emoji: "🌙", rarity: "rare", weight: 8 },
  { name: "Sparkle Cape", emoji: "✨", rarity: "rare", weight: 5 },
  { name: "Crown accessory", emoji: "👑", rarity: "epic", weight: 2 },
  { name: "Golden Paw", emoji: "🐾", rarity: "legendary", weight: 1 },
];

export function rollGacha(): GachaItem {
  const total = GACHA_POOL.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * total;
  for (const item of GACHA_POOL) {
    r -= item.weight;
    if (r <= 0) {
      return { id: `${item.name}-${Date.now()}`, name: item.name, emoji: item.emoji, rarity: item.rarity, foundOn: pktDay() };
    }
  }
  const last = GACHA_POOL[0];
  return { id: `${last.name}-${Date.now()}`, name: last.name, emoji: last.emoji, rarity: last.rarity, foundOn: pktDay() };
}

// ---------------- fortune cookie ----------------

export const FORTUNES: string[] = [
  "Every rupee you watch over is a promise kept. Today, keep smiling — it compounds.",
  "A quiet observer sees what a busy writer misses. Your calm is a superpower.",
  "The books are balanced, the tea is warm, and the day is yours.",
  "Something delightful will arrive before sunset — watch for it.",
  "You make the vault sparkle just by visiting. Never forget that.",
  "Even the smallest kindness is entered in a ledger no one can erase.",
  "Your curiosity is the real treasure in this observatory.",
  "Numbers love attention, and today they have all of yours.",
  "The best part of a perfect record? The person keeping it.",
  "Good news travels slowly on purpose — so it finds you exactly on time.",
  "A wise cat once said: look closely, judge gently, purr often.",
  "Today's forecast: 100% chance of gentle magic with scattered sparkles.",
  "You are exactly where the universe wants you — observant and adored.",
  "Every token is a tiny love letter from the future. Read it kindly.",
  "Your patience today is planting trees you'll nap under someday.",
  "The vault remembers every care you take. So do we.",
  "Software wisdom: reboot your mood, refresh your tea, restore your joy.",
  "There are only two hard things in life: naming things, and stopping at one cookie. Choose joy.",
  "A watched pot never boils — but a watched vault never wobbles.",
  "May your chai be warm, your wifi strong, and your net position positive.",
  "99 little bugs in the code… but none in your kindness.",
  "The moon works nights so the stars can rest. Rest is productive too.",
  "Your smile today could power a small, very cozy power station.",
  "The most beautiful numbers are the ones kept with love.",
];

export function fortuneOfDay(): string {
  const seed = pktDay().split("-").join("");
  const idx = Number(seed.slice(-3)) % FORTUNES.length;
  return FORTUNES[idx];
}

// ---------------- prompts ----------------

export interface PromptCategory {
  key: string;
  label: string;
  emoji: string;
  items: string[];
}

export const PROMPTS: PromptCategory[] = [
  {
    key: "code",
    label: "Code Challenge",
    emoji: "🧩",
    items: [
      "Write a function that reverses words in place — then do it with only two pointers.",
      "Design a tiny URL shortener on paper in 5 minutes.",
      "Explain recursion to a rubber duck. Award yourself a point if it nods.",
      "Find the bug: works for 10 items, breaks at 1,000,001. Where do you look first?",
      "Sketch a caching strategy for a dashboard that refreshes every 10 seconds.",
    ],
  },
  {
    key: "lyrics",
    label: "Lyrics Starter",
    emoji: "🎵",
    items: [
      "Write a line about a window that shows only good news.",
      "A song where the chorus is just the sound of rain on glass.",
      "Begin with: 'The ledger knew my name before I did…'",
      "A lullaby for a cat who guards gold all night.",
      "Start with: 'Every token whispers, every stamp believes.'",
    ],
  },
  {
    key: "palette",
    label: "Color Palette",
    emoji: "🎨",
    items: [
      "Design a palette called 'Rosewater Study' — 3 colors, no blue allowed.",
      "Matcha, cream, and one surprise. Name the surprise.",
      "A palette for a rainy observatory at 2pm.",
      "Pick 4 colors that feel like a hug. Test: does the combo soften your shoulders?",
      "Strawberry milk meets midnight sky — 3 colors where they shake hands.",
    ],
  },
  {
    key: "sketch",
    label: "Sketch Prompt",
    emoji: "✏️",
    items: [
      "Draw your mascot as a tiny chef. Apron mandatory.",
      "A plant with feelings, in 5 strokes.",
      "Your dream desk, bird's-eye view, with exactly 3 cozy objects.",
      "A jar that catches fireflies made of glitter.",
      "Doodle the vault door — but make it a wardrobe.",
    ],
  },
  {
    key: "kind",
    label: "Kindness Quest",
    emoji: "🤍",
    items: [
      "Send one 'thinking of you' message. Right now. Go.",
      "Write down one thing you admire about someone you love — then tell them.",
      "Give someone a genuine compliment about their work.",
      "Make someone tea without being asked.",
      "Write a two-line thank-you note to your past self.",
    ],
  },
];

// ---------------- time capsule ----------------

export interface CapsuleNote {
  id: string;
  text: string;
  kind: "note" | "wish" | "memory";
  createdAt: string;
  unlockOn: string;
  opened: boolean;
}

// ---------------- gratitude jar ----------------

export interface GratitudeNote {
  id: string;
  text: string;
  day: string;
}

// ---------------- mood constellation ----------------

export interface MoodStar {
  day: string;
  mood: string;
  energy: 1 | 2 | 3 | 4 | 5;
  note: string;
}

export const MOOD_SET = ["🦄", "🥰", "🌸", "😌", "🌞", "😴", "🌧️", "⭐"];

// ---------------- pillbox ----------------

export interface PillDay {
  water: boolean;
  vitamin: boolean;
  eyes: boolean;
  stretch: boolean;
}

export type PillWeek = Record<string, PillDay>; // key = PKT day

export const PILL_META: { key: keyof PillDay; label: string; emoji: string; color: string }[] = [
  { key: "water", label: "Water", emoji: "💧", color: "#bae6fd" },
  { key: "vitamin", label: "Vitamin", emoji: "🍊", color: "#fed7aa" },
  { key: "eyes", label: "Eye break", emoji: "👀", color: "#ddd6fe" },
  { key: "stretch", label: "Stretch", emoji: "🤸", color: "#bbf7d0" },
];

// ---------------- wardrobe themes ----------------

export type WonderTheme = "default" | "strawberry" | "midnight" | "matcha" | "lavender-clinic";

export const WARDROBE: { key: WonderTheme; label: string; emoji: string; desc: string; swatch: string[] }[] = [
  { key: "default", label: "Lavender Clinic", emoji: "💜", desc: "The signature observatory — pink and violet calm", swatch: ["#fbcfe8", "#c4b5fd", "#fda4af"] },
  { key: "strawberry", label: "Strawberry Milkshake", emoji: "🍓", desc: "Warm rosy cream everywhere you look", swatch: ["#fecdd3", "#fda4af", "#ffe4e6"] },
  { key: "midnight", label: "Midnight Starlight", emoji: "🌌", desc: "A dreamy night sky for late observation", swatch: ["#312e81", "#7c3aed", "#c4b5fd"] },
  { key: "matcha", label: "Matcha Greenhouse", emoji: "🍵", desc: "Soft green garden air and warm sun", swatch: ["#bbf7d0", "#a7f3d0", "#fde68a"] },
];

// ---------------- clock cities ----------------

export const CLOCK_CITIES: { name: string; tz: string; flag: string; who?: string }[] = [
  { name: "Abbottabad", tz: "Asia/Karachi", flag: "🏔️", who: "Home — the campus" },
  { name: "Islamabad", tz: "Asia/Karachi", flag: "🕌", who: "The capital" },
  { name: "Beijing", tz: "Asia/Shanghai", flag: "🏮", who: "Friend abroad" },
  { name: "Dubai", tz: "Asia/Dubai", flag: "🏙️", who: "The sunny aunties" },
];

// ---------------- vibes (sky window) ----------------

export type SkyVibe = "none" | "rain" | "sunset" | "night" | "snow";

export const SKY_VIBES: { key: SkyVibe; label: string; emoji: string; desc: string }[] = [
  { key: "none", label: "Clear Day", emoji: "🌤️", desc: "Bright and simple" },
  { key: "rain", label: "Cozy Rain", emoji: "🌧️", desc: "Soft rain on the window" },
  { key: "sunset", label: "Golden Hour", emoji: "🌇", desc: "Warm sunset light" },
  { key: "night", label: "Starry Night", emoji: "🌠", desc: "Twinkling stars" },
  { key: "snow", label: "Soft Snowfall", emoji: "❄️", desc: "Gentle snow drifting" },
];

// ---------------- time capsule + misc defaults ----------------

export function addCoins(n: number): void {
  const c = loadCoins();
  wlSet("coins", { ...c, coins: c.coins + n });
}

export function spendCoins(n: number): boolean {
  const c = loadCoins();
  if (c.coins < n) return false;
  wlSet("coins", { ...c, coins: c.coins - n, spentTotal: c.spentTotal + n });
  return true;
}

// ---------------- prescriptions ----------------

export const RX_MENU = {
  drink: ["1x Iced Caramel Coffee", "1x Warm Chai with extra love", "1x Strawberry Milkshake (extra cream)", "1x Matcha Latte, soft foam", "1x Cold Brew, 3 ice cubes"],
  music: ["15 mins of lo-fi music", "One full qawwali, volume up", "A gentle piano playlist for 20 mins", "Your favourite nasheed, eyes closed"],
  rest: ["Zero coding for 10 minutes", "A 20-minute nap under a soft blanket", "Watch the clouds for 5 minutes", "Water the plants and breathe slowly", "Stretch your shoulders — 10 slow rolls"],
  treat: ["One chocolate, eaten very slowly", "A walk to the sunniest window", "A tiny dessert with your name on it", "Five minutes of bubble wrap (prescribed)"],
};

// ---------------- fridge treats ----------------

export const FRIDGE_TREATS: { emoji: string; name: string }[] = [
  { emoji: "🍵", name: "Matcha Latte" },
  { emoji: "🧋", name: "Bubble Tea" },
  { emoji: "🍫", name: "Brownie" },
  { emoji: "🍓", name: "Strawberries" },
  { emoji: "🥛", name: "Milk Carton" },
  { emoji: "🍰", name: "Strawberry Cake" },
  { emoji: "🍪", name: "Cookies" },
  { emoji: "🍯", name: "Honey Jar" },
];

// ---------------- bandage patterns ----------------

export const BANDAGES: { emoji: string; name: string; tint: string }[] = [
  { emoji: "⭐", name: "Star plaster", tint: "#fef3c7" },
  { emoji: "🐱", name: "Kitten plaster", tint: "#fce7f3" },
  { emoji: "☁️", name: "Cloud plaster", tint: "#e0f2fe" },
  { emoji: "🌸", name: "Blossom plaster", tint: "#fae8ff" },
];

// ---------------- herbarium ----------------

export interface HerbariumEntry {
  id: string;
  kind: "quote" | "photo" | "milestone";
  text?: string;
  dataUrl?: string;
  title: string;
  createdAt: string;
}

// ---------------- moodboard pins ----------------

export interface PinNote {
  id: string;
  text: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  rot: number;
  dataUrl?: string;
}

export const PIN_COLORS = ["#fef3c7", "#fce7f3", "#ddd6fe", "#bbf7d0", "#bae6fd", "#fed7aa"];
