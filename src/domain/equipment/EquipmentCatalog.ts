export type EquipmentSlot = 'staff' | 'robe' | 'grimoire' | 'trinket';

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = Object.freeze([
  'staff',
  'robe',
  'grimoire',
  'trinket',
]);

export const EQUIPMENT_SLOT_LABELS_KO: Readonly<Record<EquipmentSlot, string>> = Object.freeze({
  staff: '지팡이',
  robe: '로브',
  grimoire: '마도서',
  trinket: '장신구',
});

export interface EquipmentDefinition {
  readonly id: string;
  readonly nameKo: string;
  readonly slot: EquipmentSlot;
  readonly icon: string;
  readonly price: number;
  readonly isStarter?: boolean;
  readonly isCursed?: boolean;
  readonly spellPowerBonus: number;
  readonly maxShieldBonus: number;
  readonly manaRegenBonus: number;
  readonly areaRadiusBonus: number;
  readonly shieldRestoreBonus: number;
  readonly fusionDamageBonus?: number;
  readonly fusionRadiusBonus?: number;
  readonly reflectShieldRestore?: number;
  readonly shortDescKo: string;
}

export type EquippedLoadout = Readonly<Record<EquipmentSlot, string | null>>;

export const EQUIPMENT_CATALOG: Readonly<Record<string, EquipmentDefinition>> = Object.freeze({
  // ---- Starter Gear (Default Loadout) ----
  apprentice_staff: Object.freeze({
    id: 'apprentice_staff',
    nameKo: '수습생의 지팡이',
    slot: 'staff',
    icon: '🪄',
    price: 0,
    isStarter: true,
    spellPowerBonus: 0,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '기본 지급 지팡이',
  }),
  cloth_robe: Object.freeze({
    id: 'cloth_robe',
    nameKo: '견습 로브',
    slot: 'robe',
    icon: '🧥',
    price: 0,
    isStarter: true,
    spellPowerBonus: 0,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '기본 지급 로브',
  }),
  worn_grimoire: Object.freeze({
    id: 'worn_grimoire',
    nameKo: '낡은 마도서',
    slot: 'grimoire',
    icon: '📕',
    price: 0,
    isStarter: true,
    spellPowerBonus: 0,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '기본 지급 마도서',
  }),
  spark_staff: Object.freeze({
    id: 'spark_staff',
    nameKo: '불꽃 수습 지팡이',
    slot: 'staff',
    icon: '🔥',
    price: 0,
    isStarter: true,
    spellPowerBonus: 2,
    maxShieldBonus: -5,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '출발 선택: 주문 위력 +2 / 최대 실드 -5',
  }),
  guard_robe: Object.freeze({
    id: 'guard_robe',
    nameKo: '견습 수호 로브',
    slot: 'robe',
    icon: '🛡',
    price: 0,
    isStarter: true,
    spellPowerBonus: 0,
    maxShieldBonus: 8,
    manaRegenBonus: -0.08,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '출발 선택: 최대 실드 +8 / 마나 재생 -0.08/s',
  }),
  quick_grimoire: Object.freeze({
    id: 'quick_grimoire',
    nameKo: '속독의 마도서',
    slot: 'grimoire',
    icon: '📘',
    price: 0,
    isStarter: true,
    spellPowerBonus: -1,
    maxShieldBonus: 0,
    manaRegenBonus: 0.15,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '출발 선택: 마나 재생 +0.15/s / 주문 위력 -1',
  }),

  // ---- Staffs (Spell Power) ----
  ember_staff: Object.freeze({
    id: 'ember_staff',
    nameKo: '잉걸불 지팡이',
    slot: 'staff',
    icon: '🔥',
    price: 60,
    spellPowerBonus: 4,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '주문 공격력 +4',
  }),
  archmage_staff: Object.freeze({
    id: 'archmage_staff',
    nameKo: '대마법사의 지팡이',
    slot: 'staff',
    icon: '⚡',
    price: 85,
    spellPowerBonus: 7,
    maxShieldBonus: 0,
    manaRegenBonus: 0.1,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '주문 공격력 +7 · 마나 재생 +0.1/s',
  }),

  // ---- Robes (Max Shield & Defense) ----
  runed_robe: Object.freeze({
    id: 'runed_robe',
    nameKo: '룬 수호 로브',
    slot: 'robe',
    icon: '🛡',
    price: 55,
    spellPowerBonus: 0,
    maxShieldBonus: 12,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '최대 실드 +12 (방 시작 반영)',
  }),
  aegis_mantle: Object.freeze({
    id: 'aegis_mantle',
    nameKo: '아이기스 외투',
    slot: 'robe',
    icon: '💠',
    price: 80,
    spellPowerBonus: 0,
    maxShieldBonus: 20,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 3,
    shortDescKo: '최대 실드 +20 · 실드 회복 +3',
  }),

  // ---- Grimoires (Mana Regen) ----
  flow_grimoire: Object.freeze({
    id: 'flow_grimoire',
    nameKo: '흐름의 마도서',
    slot: 'grimoire',
    icon: '📘',
    price: 60,
    spellPowerBonus: 0,
    maxShieldBonus: 0,
    manaRegenBonus: 0.25,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '마나 재생 +0.25/s',
  }),
  astral_codex: Object.freeze({
    id: 'astral_codex',
    nameKo: '성좌의 마도서',
    slot: 'grimoire',
    icon: '✨',
    price: 85,
    spellPowerBonus: 2,
    maxShieldBonus: 0,
    manaRegenBonus: 0.4,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '마나 재생 +0.4/s · 주문 공격력 +2',
  }),

  // ---- Trinkets (Build Specialization) ----
  mana_charm: Object.freeze({
    id: 'mana_charm',
    nameKo: '마력 부적',
    slot: 'trinket',
    icon: '🧿',
    price: 50,
    spellPowerBonus: 0,
    maxShieldBonus: 6,
    manaRegenBonus: 0.15,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '마나 재생 +0.15/s · 최대 실드 +6',
  }),
  ignition_signet: Object.freeze({
    id: 'ignition_signet',
    nameKo: '점화의 인장',
    slot: 'trinket',
    icon: '💍',
    price: 70,
    spellPowerBonus: 3,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0.05,
    shieldRestoreBonus: 0,
    shortDescKo: '주문 공격력 +3 · 주문 범위 +0.05',
  }),
  bastion_brooch: Object.freeze({
    id: 'bastion_brooch',
    nameKo: '성채의 브로치',
    slot: 'trinket',
    icon: '🏅',
    price: 65,
    spellPowerBonus: 0,
    maxShieldBonus: 10,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 4,
    shortDescKo: '최대 실드 +10 · 실드 회복 +4',
  }),

  // ---- Cursed Equipment (Stage D-M2: Boon + Penalty disclosed pre-equip) ----
  rift_grimoire: Object.freeze({
    id: 'rift_grimoire',
    nameKo: '균열의 마도서',
    slot: 'grimoire',
    icon: '☠️',
    price: 55,
    isCursed: true,
    spellPowerBonus: 0,
    maxShieldBonus: -12,
    manaRegenBonus: 0.55,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    shortDescKo: '저주: 마나 재생 +0.55/s / 최대 실드 -12',
  }),
  zealot_staff: Object.freeze({
    id: 'zealot_staff',
    nameKo: '광신도의 지팡이',
    slot: 'staff',
    icon: '🔱',
    price: 60,
    isCursed: true,
    spellPowerBonus: -3,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: 0,
    fusionDamageBonus: 10,
    fusionRadiusBonus: 0.16,
    shortDescKo: '저주: 합성 범위 +0.16·피해 +10 / 단독 위력 -3',
  }),
  backflow_ring: Object.freeze({
    id: 'backflow_ring',
    nameKo: '역류의 반지',
    slot: 'trinket',
    icon: '🌀',
    price: 55,
    isCursed: true,
    spellPowerBonus: 0,
    maxShieldBonus: 0,
    manaRegenBonus: 0,
    areaRadiusBonus: 0,
    shieldRestoreBonus: -5,
    reflectShieldRestore: 12,
    shortDescKo: '저주: 반사 성공 시 실드 +12 / 실드 충전 -5',
  }),
});

export const SHOP_EQUIPMENT_POOL: readonly string[] = Object.freeze([
  'ember_staff',
  'archmage_staff',
  'runed_robe',
  'aegis_mantle',
  'flow_grimoire',
  'astral_codex',
  'mana_charm',
  'ignition_signet',
  'bastion_brooch',
  'rift_grimoire',
  'zealot_staff',
  'backflow_ring',
]);

export const STARTER_RESERVE_EQUIPMENT_IDS: readonly string[] = Object.freeze([
  'spark_staff',
  'guard_robe',
  'quick_grimoire',
]);

export function createStarterLoadout(): Record<EquipmentSlot, string | null> {
  return {
    staff: 'apprentice_staff',
    robe: 'cloth_robe',
    grimoire: 'worn_grimoire',
    trinket: null,
  };
}
