// Midnight (12.1.x) class/spec data. Utility entries marked "unverified" in the
// research were carried over from The War Within; adjust here if they changed.

export const ROLES = ["Tank", "Healer", "Melee", "Ranged"];

export const CLASSES = {
  "Death Knight": { color: "#C41E3A", armor: "Plate",   specs: { Blood: { role: "Tank" }, Frost: { role: "Melee" }, Unholy: { role: "Melee" } } },
  "Demon Hunter": { color: "#A330C9", armor: "Leather", specs: { Havoc: { role: "Melee" }, Vengeance: { role: "Tank" }, Devourer: { role: "Ranged" } } },
  "Druid":        { color: "#FF7C0A", armor: "Leather", specs: { Balance: { role: "Ranged" }, Feral: { role: "Melee" }, Guardian: { role: "Tank" }, Restoration: { role: "Healer" } } },
  "Evoker":       { color: "#33937F", armor: "Mail",    specs: { Devastation: { role: "Ranged" }, Augmentation: { role: "Ranged" }, Preservation: { role: "Healer" } } },
  "Hunter":       { color: "#AAD372", armor: "Mail",    specs: { "Beast Mastery": { role: "Ranged" }, Marksmanship: { role: "Ranged" }, Survival: { role: "Melee" } } },
  "Mage":         { color: "#3FC7EB", armor: "Cloth",   specs: { Arcane: { role: "Ranged" }, Fire: { role: "Ranged" }, Frost: { role: "Ranged" } } },
  "Monk":         { color: "#00FF98", armor: "Leather", specs: { Brewmaster: { role: "Tank" }, Mistweaver: { role: "Healer" }, Windwalker: { role: "Melee" } } },
  "Paladin":      { color: "#F48CBA", armor: "Plate",   specs: { Holy: { role: "Healer" }, Protection: { role: "Tank" }, Retribution: { role: "Melee" } } },
  "Priest":       { color: "#FFFFFF", armor: "Cloth",   specs: { Discipline: { role: "Healer" }, Holy: { role: "Healer" }, Shadow: { role: "Ranged" } } },
  "Rogue":        { color: "#FFF468", armor: "Leather", specs: { Assassination: { role: "Melee" }, Outlaw: { role: "Melee" }, Subtlety: { role: "Melee" } } },
  "Shaman":       { color: "#0070DD", armor: "Mail",    specs: { Elemental: { role: "Ranged" }, Enhancement: { role: "Melee" }, Restoration: { role: "Healer" } } },
  "Warlock":      { color: "#8788EE", armor: "Cloth",   specs: { Affliction: { role: "Ranged" }, Demonology: { role: "Ranged" }, Destruction: { role: "Ranged" } } },
  "Warrior":      { color: "#C69B6D", armor: "Plate",   specs: { Arms: { role: "Melee" }, Fury: { role: "Melee" }, Protection: { role: "Tank" } } },
};

// Midnight groups tier tokens by armor type.
export const TOKENS = [
  { name: "Stoff (-woven)",   armor: "Cloth" },
  { name: "Leder (-cured)",   armor: "Leather" },
  { name: "Kette (-cast)",    armor: "Mail" },
  { name: "Platte (-forged)", armor: "Plate" },
].map((t) => ({ ...t, classes: Object.keys(CLASSES).filter((c) => CLASSES[c].armor === t.armor) }));

// provider: [class] = any spec, [class, [specs]] = only these specs.
export const BUFFS = [
  { label: "Power Word: Fortitude", providers: [["Priest"]] },
  { label: "Arcane Intellect",      providers: [["Mage"]] },
  { label: "Battle Shout",          providers: [["Warrior"]] },
  { label: "Mark of the Wild",      providers: [["Druid"]] },
  { label: "Skyfury",               providers: [["Shaman"]] },
  { label: "Blessing of the Bronze", providers: [["Evoker"]] },
  { label: "Hunter's Mark",         providers: [["Hunter"]] },
  { label: "Mystic Touch",          note: "5% physisch", providers: [["Monk"]] },
  { label: "Chaos Brand",           note: "3%", providers: [["Demon Hunter"]] },
  { label: "Atrophic Poison",       providers: [["Rogue"]] },
  { label: "Devotion Aura",         providers: [["Paladin", ["Holy", "Protection"]]] },
  { label: "Ebon Might",            providers: [["Evoker", ["Augmentation"]]] },
];

export const UTILITY = [
  { label: "Bloodlust", note: "MM-Hunter nur mit Pet", providers: [["Shaman"], ["Mage"], ["Evoker"], ["Hunter", ["Beast Mastery", "Survival"]]] },
  { label: "Battle Res",            providers: [["Druid"], ["Death Knight"], ["Warlock"], ["Paladin"]] },
  { label: "Raid-Movement",         providers: [["Druid"], ["Shaman"], ["Evoker"]] },
  { label: "Healthstone & Gateway", providers: [["Warlock"]] },
  { label: "Power Infusion",        providers: [["Priest"]] },
  { label: "Innervate",             providers: [["Druid", ["Restoration"]]] },
  { label: "Mass Dispel",           providers: [["Priest"]] },
  { label: "Death Grip",            providers: [["Death Knight"]] },
  { label: "Gorefiend's Grasp",     providers: [["Death Knight", ["Blood"]]] },
  { label: "Anti-Magic Zone",       providers: [["Death Knight"]] },
  { label: "Blessing of Protection", providers: [["Paladin"]] },
  { label: "Rallying Cry",          providers: [["Warrior"]] },
  { label: "Darkness",              providers: [["Demon Hunter"]] },
  { label: "Immunity", note: "Bubble, Ice Block, Turtle, Cloak", providers: [["Paladin"], ["Mage"], ["Hunter"], ["Rogue"]] },
];

export const RAID_CDS = [
  { label: "Spirit Link Totem",  providers: [["Shaman", ["Restoration"]]] },
  { label: "Aura Mastery",       providers: [["Paladin", ["Holy"]]] },
  { label: "Power Word: Barrier", providers: [["Priest", ["Discipline"]]] },
  { label: "Divine Hymn",        providers: [["Priest", ["Holy"]]] },
  { label: "Tranquility",        providers: [["Druid", ["Restoration"]]] },
  { label: "Revival",            providers: [["Monk", ["Mistweaver"]]] },
  { label: "Rewind",             providers: [["Evoker", ["Preservation"]]] },
  { label: "Vampiric Embrace",   providers: [["Priest", ["Shadow"]]] },
];

export const specRole = (cls, spec) => (cls && spec ? CLASSES[cls]?.specs[spec]?.role ?? null : null);

export function providesAbility(def, cls, spec) {
  if (!cls) return false;
  return def.providers.some(([c, specs]) => c === cls && (!specs || specs.includes(spec)));
}
