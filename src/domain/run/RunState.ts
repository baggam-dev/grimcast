import {
  LEGENDARY_CARD_POOL,
  REWARD_CARD_POOL,
  STAGE_B_CARD_CATALOG,
  getStarterDeckDefinitionIds,
} from '../cards/CardCatalog.ts';
import {
  ARTIFACT_CATALOG,
  SHOP_ARTIFACT_POOL,
  type ArtifactId,
} from '../equipment/ArtifactCatalog.ts';
import {
  EQUIPMENT_CATALOG,
  SHOP_EQUIPMENT_POOL,
  createStarterLoadout,
  type EquipmentSlot,
  type EquippedLoadout,
} from '../equipment/EquipmentCatalog.ts';
import {
  calculatePlayerStats,
  type ComputedPlayerStats,
} from '../equipment/StatCalculator.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  getEffectiveMaxHpForConfig,
  type BalanceConfig,
} from './BalanceConfig.ts';
import type { QuestId } from './QuestCatalog.ts';
import {
  ROOM_MODIFIER_META,
  rollRoomModifier,
  type RoomModifierId,
} from '../enemies/EnemyStateMachine.ts';
import { SeededRng } from './SeededRng.ts';

export type RouteNodeType = 'combat' | 'elite' | 'shop' | 'rest' | 'event' | 'boss';

export interface RouteNode {
  readonly id: string;
  readonly tier: number;
  readonly nameKo: string;
  readonly type: RouteNodeType;
  readonly riskLabelKo: string;
  readonly rewardGold: number;
  readonly waveKey?: string;
  readonly nextNodeIds: readonly string[];
}

export type ComboId =
  | 'oil_ignition'
  | 'fireball_fusion'
  | 'frost_fusion'
  | 'lightning_fusion'
  | 'shield_fusion'
  | 'bash_fusion'
  | 'poison_fusion'
  | 'siphon_fusion'
  | 'projectile_reflect';

export interface ComboCodexEntry {
  readonly id: ComboId;
  readonly titleKo: string;
  readonly ruleKo: string;
}

export const COMBO_CODEX_CATALOG: Readonly<Record<ComboId, ComboCodexEntry>> = Object.freeze({
  oil_ignition: {
    id: 'oil_ignition',
    titleKo: '기름 점화',
    ruleKo: '기름 장판 위에 화염구/인페르노를 적중시키면 화염 장판으로 변해 즉발+지속 피해를 줍니다.',
  },
  fireball_fusion: {
    id: 'fireball_fusion',
    titleKo: '화염구 합성 → 인페르노',
    ruleKo: '손패 위치와 무관하게 화염구 2장을 함께 선택하면 광역 화염 주문 인페르노(비용 4)로 시전합니다.',
  },
  frost_fusion: {
    id: 'frost_fusion',
    titleKo: '서리 합성 → 빙하 폭풍',
    ruleKo: '서리 2장을 함께 선택하면 넓은 범위의 적에게 24 피해와 5초 강한 빙결 둔화를 거는 빙하 폭풍(비용 4)을 시전합니다.',
  },
  lightning_fusion: {
    id: 'lightning_fusion',
    titleKo: '연쇄 번개 합성 → 뇌전 폭풍',
    ruleKo: '연쇄 번개 2장을 함께 선택하면 방패를 무시하고 넓은 범위에 30 피해 + 3초 감전 둔화를 거는 뇌전 폭풍(비용 5)을 시전합니다.',
  },
  shield_fusion: {
    id: 'shield_fusion',
    titleKo: '실드 합성 → 성채 결계',
    ruleKo: '실드 충전 2장을 함께 선택하면 실드 +32 회복과 2초 투사체 반사 장막을 전개하는 성채 결계(비용 5)를 시전합니다.',
  },
  bash_fusion: {
    id: 'bash_fusion',
    titleKo: '배쉬 합성 → 대지 분쇄',
    ruleKo: '배쉬 2장을 함께 선택하면 광역 24 피해 + 1.8초 기절 + 범위 내 모든 방패병의 방패를 파괴하는 대지 분쇄(비용 3)를 시전합니다.',
  },
  poison_fusion: {
    id: 'poison_fusion',
    titleKo: '독안개 합성 → 역병 지대',
    ruleKo: '독안개 2장을 함께 선택하면 즉발 14 피해 + 7초간 초당 10 관통 중독 + 둔화 장판을 전개하는 역병 지대(비용 4)를 시전합니다.',
  },
  siphon_fusion: {
    id: 'siphon_fusion',
    titleKo: '마력 흡수 합성 → 영혼 착취',
    ruleKo: '마력 흡수 2장을 함께 선택하면 광역 26 피해와 함께 HP +14 및 실드 +14를 동시에 회복하는 영혼 착취(비용 5)를 시전합니다.',
  },
  projectile_reflect: {
    id: 'projectile_reflect',
    titleKo: '투사체 반사',
    ruleKo: '반사 장막 활성화 중 원거리 투사체를 받아내면 발사한 적에게 역추적 피해를 되돌려줍니다.',
  },
});

export interface MysteryEventChoice {
  readonly id: string;
  readonly labelKo: string;
  readonly descKo: string;
  readonly goldCost?: number;
  readonly hpCost?: number;
}

export interface MysteryEvent {
  readonly id:
    | 'blood_altar'
    | 'arcane_mirror'
    | 'ancient_forge'
    | 'wandering_gambler'
    | 'ancient_vault'
    | 'goblin_smelter'
    | 'crypt_reliquary'
    | 'frost_obelisk'
    | 'demon_pact_throne';
  readonly titleKo: string;
  readonly loreKo: string;
  readonly choices: readonly MysteryEventChoice[];
}

export const QUEST_SIGNATURE_EVENTS: Readonly<Record<QuestId, MysteryEvent>> = Object.freeze({
  goblin_mine: Object.freeze({
    id: 'goblin_smelter',
    titleKo: '🌋 고블린 용광로 잔해 (의뢰 고유 사건)',
    loreKo: '붉은 광산 소굴 깊숙한 곳에서 고블린들이 버리고 간 마력 용광로를 발견했습니다. 아직 뜨거운 불씨가 남아 있습니다.',
    choices: [
      {
        id: 'loot_ore',
        labelKo: '정제된 마광석 회수',
        descKo: '무료 · +45G 획득',
      },
      {
        id: 'temper_spell',
        labelKo: '용광로 불꽃으로 주문 각인',
        descKo: '30G · 화염 주문([메테오] 또는 [화염구]) 1장 습득',
        goldCost: 30,
      },
      {
        id: 'rest_hearth',
        labelKo: '온기 앞에서 숨 고르기',
        descKo: '무료 · HP +22 회복',
      },
    ],
  }),
  undead_crypt: Object.freeze({
    id: 'crypt_reliquary',
    titleKo: '🕯️ 지하묘지 성유물함 (의뢰 고유 사건)',
    loreKo: '심연의 지하묘지 한가운데, 고대 성기사가 봉인해 둔 성유물함이 푸른 빛을 내며 놓여 있습니다.',
    choices: [
      {
        id: 'claim_relic',
        labelKo: '피의 봉인을 풀어 유물 회수',
        descKo: 'HP -14 → 미보유 유물 1종 획득 (전체 보유 시 +70G)',
        hpCost: 14,
      },
      {
        id: 'learn_curse',
        labelKo: '묘지 비석의 금서 해독',
        descKo: '무료 · [부식의 저주] 1장 습득 + 20G',
      },
      {
        id: 'sanctify',
        labelKo: '성수의 가호 받기',
        descKo: '무료 · HP +25 회복',
      },
    ],
  }),
  frozen_citadel: Object.freeze({
    id: 'frost_obelisk',
    titleKo: '❄️ 서리 오벨리스크 (의뢰 고유 사건)',
    loreKo: '서리 성채의 얼음 회랑 중앙에 순수한 마력이 결정화된 오벨리스크가 우뚝 서 있습니다.',
    choices: [
      {
        id: 'channel_frost',
        labelKo: '마력 결정 흡수',
        descKo: '무료 · [마나 쇄도] 1장 습득 (빙결의 여왕 대비)',
      },
      {
        id: 'shatter_crystal',
        labelKo: '결정을 깨뜨려 장비 회수',
        descKo: '25G → 미보유 장비 1종 획득',
        goldCost: 25,
      },
      {
        id: 'warm_focus',
        labelKo: '마력 정화로 체력 회복',
        descKo: '무료 · HP +20 회복 & +20G',
      },
    ],
  }),
  demon_lord_throne: Object.freeze({
    id: 'demon_pact_throne',
    titleKo: '👑 마왕성의 균열 제단 (최종 의뢰 사건)',
    loreKo: '마왕성 옥좌 직전, 금지된 종말의 마력이 소용돌이치는 균열 제단이 당신의 결단을 기다립니다.',
    choices: [
      {
        id: 'seize_apocalypse',
        labelKo: '금지된 종말의 서약 수락',
        descKo: 'HP -20 → 전설 주문 [종말의 심판] 즉시 습득!',
        hpCost: 20,
      },
      {
        id: 'plunder_treasury',
        labelKo: '마왕성 보물고 약탈',
        descKo: '무료 · +85G 획득',
      },
      {
        id: 'steal_blessing',
        labelKo: '포로가 된 성녀의 축복 받기',
        descKo: '무료 · HP +30 회복',
      },
    ],
  }),
});

export const MYSTERY_EVENT_CATALOG: readonly MysteryEvent[] = Object.freeze([
  {
    id: 'blood_altar',
    titleKo: '🩸 피의 제단',
    loreKo: '어두운 석실 한가운데 붉은 룬이 맥동하는 제단이 놓여 있습니다. 피의 대가를 치르면 강력한 보물이 응답합니다.',
    choices: [
      {
        id: 'sacrifice',
        labelKo: '피의 제물 바치기',
        descKo: 'HP -18 → +95G 및 미보유 장비 1종 획득',
        hpCost: 18,
      },
      {
        id: 'pray',
        labelKo: '조용히 기도하기',
        descKo: '무료 · HP +20 회복',
      },
      {
        id: 'leave',
        labelKo: '제단 주변만 수색',
        descKo: '안전 · +15G 획득',
      },
    ],
  },
  {
    id: 'arcane_mirror',
    titleKo: '🪞 비전의 거울',
    loreKo: '은빛 마력이 일렁이는 고대 거울이 당신의 마도서를 비춥니다. 주문을 복제하거나 불필요한 주문을 지울 수 있습니다.',
    choices: [
      {
        id: 'duplicate',
        labelKo: '거울에 주문 복제',
        descKo: '25G → 보유 카드 1장 복제 (합성 확률↑)',
        goldCost: 25,
      },
      {
        id: 'purge',
        labelKo: '불순한 주문 정화',
        descKo: '무료 · 무작위 카드 1장 영구 제거 (덱 압축)',
      },
      {
        id: 'shatter',
        labelKo: '거울을 깨뜨려 유물 회수',
        descKo: 'HP -10 → 미보유 아티팩트 1개 획득 (보유 시 +80G)',
        hpCost: 10,
      },
    ],
  },
  {
    id: 'ancient_forge',
    titleKo: '⚒️ 고대의 모루',
    loreKo: '식지 않은 청록 불꽃이 타오르는 마법 모루를 발견했습니다. 장비나 고급 주문을 연성할 수 있습니다.',
    choices: [
      {
        id: 'forge_gear',
        labelKo: '장비 단련하기',
        descKo: '35G → 미보유 고급 장비 1종 획득',
        goldCost: 35,
      },
      {
        id: 'transmute_card',
        labelKo: '고급 주문 연성',
        descKo: '무료 · 메테오 / 집중 / 치유의 빛 중 1장 획득',
      },
      {
        id: 'rest_forge',
        labelKo: '모루 곁에서 휴식',
        descKo: '무료 · HP +25 회복',
      },
    ],
  },
  {
    id: 'wandering_gambler',
    titleKo: '🎲 방랑 마법사의 도박판',
    loreKo: '후드를 깊이 눌러쓴 방랑 마법사가 황금 주사위를 흔듭니다. 운에 몸을 맡기면 큰 보상이, 실패하면 감전 함정이 기다립니다.',
    choices: [
      {
        id: 'bet_high',
        labelKo: '과감한 황금 주사위 내기',
        descKo: '40G → 50% 대성공(+110G + 장비) / 50% 꽝(HP -8)',
        goldCost: 40,
      },
      {
        id: 'trade_card',
        labelKo: '수상한 주문 변이 의뢰',
        descKo: '25G → 덱 카드 1장을 연쇄 번개 또는 메테오로 변이',
        goldCost: 25,
      },
      {
        id: 'walk_away',
        labelKo: '정중히 사양하고 지나가기',
        descKo: '안전 · 바닥에서 +10G 줍기',
      },
    ],
  },
  {
    id: 'ancient_vault',
    titleKo: '🗝 고대 유물 보관소',
    loreKo: '봉인된 석관 앞에 마력 자물쇠가 걸려 있습니다. 무리해서 열면 반동을 입지만 강력한 유물을 얻을 수 있습니다.',
    choices: [
      {
        id: 'crack_seal',
        labelKo: '봉인 강제 해제',
        descKo: 'HP -15 → 미보유 아티팩트 1종 획득 (보유 시 +80G)',
        hpCost: 15,
      },
      {
        id: 'absorb_mana',
        labelKo: '봉인 잔류 마력 흡수',
        descKo: '무료 · HP +18 회복 & +20G',
      },
      {
        id: 'take_scroll',
        labelKo: '고대 두루마리 회수',
        descKo: '무료 · 연쇄 번개 또는 마력 흡수 1장 획득',
      },
    ],
  },
]);

export const STAGE_C_ROUTE_GRAPH: readonly RouteNode[] = [
  {
    id: 'room_1',
    tier: 1,
    nameKo: '입구 회랑',
    type: 'combat',
    riskLabelKo: '일반 전투',
    rewardGold: 40,
    waveKey: 'room_1',
    nextNodeIds: ['room_2a', 'shop_2b', 'event_2c'],
  },
  {
    id: 'room_2a',
    tier: 2,
    nameKo: '기름 창고',
    type: 'combat',
    riskLabelKo: '위험 · 골드↑',
    rewardGold: 55,
    waveKey: 'room_2a',
    nextNodeIds: ['room_3', 'elite_3a'],
  },
  {
    id: 'shop_2b',
    tier: 2,
    nameKo: '고블린 행상',
    type: 'shop',
    riskLabelKo: '안전 · 상점',
    rewardGold: 0,
    nextNodeIds: ['room_3', 'elite_3a'],
  },
  {
    id: 'event_2c',
    tier: 2,
    nameKo: '잊혀진 성소',
    type: 'event',
    riskLabelKo: '무작위 이벤트',
    rewardGold: 0,
    nextNodeIds: ['room_3', 'elite_3a'],
  },
  {
    id: 'room_3',
    tier: 3,
    nameKo: '마법사의 회랑',
    type: 'combat',
    riskLabelKo: '위험 · 방패병+마법사',
    rewardGold: 60,
    waveKey: 'room_3',
    nextNodeIds: ['shop_4a', 'rest_4b', 'event_4c'],
  },
  {
    id: 'elite_3a',
    tier: 3,
    nameKo: '철벽의 수호대',
    type: 'elite',
    riskLabelKo: '정예 · 아티팩트 보상',
    rewardGold: 85,
    waveKey: 'elite_3a',
    nextNodeIds: ['shop_4a', 'rest_4b', 'event_4c'],
  },
  {
    id: 'shop_4a',
    tier: 4,
    nameKo: '심연의 상인',
    type: 'shop',
    riskLabelKo: '안전 · 덱 압축',
    rewardGold: 0,
    nextNodeIds: ['room_5a', 'elite_5b'],
  },
  {
    id: 'rest_4b',
    tier: 4,
    nameKo: '모닥불 정비소',
    type: 'rest',
    riskLabelKo: 'HP +30 회복',
    rewardGold: 0,
    nextNodeIds: ['room_5a', 'elite_5b'],
  },
  {
    id: 'event_4c',
    tier: 4,
    nameKo: '미지의 제단',
    type: 'event',
    riskLabelKo: '무작위 이벤트',
    rewardGold: 0,
    nextNodeIds: ['room_5a', 'elite_5b'],
  },
  {
    id: 'room_5a',
    tier: 5,
    nameKo: '화염의 용광로',
    type: 'combat',
    riskLabelKo: '대규모 3웨이브 · 골드↑',
    rewardGold: 75,
    waveKey: 'room_5a',
    nextNodeIds: ['rest_6a', 'shop_6b'],
  },
  {
    id: 'elite_5b',
    tier: 5,
    nameKo: '그림자 습격대',
    type: 'elite',
    riskLabelKo: '정예 · 아티팩트 보상',
    rewardGold: 100,
    waveKey: 'elite_5b',
    nextNodeIds: ['rest_6a', 'shop_6b'],
  },
  {
    id: 'rest_6a',
    tier: 6,
    nameKo: '성소의 모닥불',
    type: 'rest',
    riskLabelKo: '보스 전 HP 회복',
    rewardGold: 0,
    nextNodeIds: ['boss_room'],
  },
  {
    id: 'shop_6b',
    tier: 6,
    nameKo: '대마법사의 비밀상점',
    type: 'shop',
    riskLabelKo: '최종 정비 · 장비',
    rewardGold: 0,
    nextNodeIds: ['boss_room'],
  },
  {
    id: 'boss_room',
    tier: 7,
    nameKo: '심연의 리치 군주',
    type: 'boss',
    riskLabelKo: '최종 보스전',
    rewardGold: 120,
    waveKey: 'boss_room',
    nextNodeIds: [],
  },
];

export interface RewardOption {
  readonly id: string;
  readonly kind: 'add_card' | 'duplicate_owned';
  readonly cardDefinitionId: string;
  readonly labelKo: string;
}

export interface ShopItem {
  readonly id: string;
  readonly cardDefinitionId: string;
  readonly price: number;
  purchased: boolean;
}

export interface ShopEquipmentItem {
  readonly id: string;
  readonly equipmentId: string;
  readonly price: number;
  purchased: boolean;
}

export interface ShopArtifactItem {
  readonly id: string;
  readonly artifactId: ArtifactId;
  readonly price: number;
  purchased: boolean;
}

export interface RunTelemetryTotals {
  roomsCleared: number;
  cardsCast: number;
  fusionsCast: number;
  ignitionsTriggered: number;
  reflectionsTriggered: number;
  totalDamageDealt: number;
  totalHpLost: number;
}

export const SHOP_CARD_PRICE = 45;
export const SHOP_REMOVE_PRICE = 40;
export const SHOP_HEAL_PRICE = 35;
export const SHOP_HEAL_AMOUNT = 25;
export const REST_HEAL_AMOUNT = 30;

/**
 * Pure domain RunState managing the run loop:
 * Route selection -> Combat -> Card Reward -> Shop/Rest (incl. 4-slot Equipment & Artifacts) -> Boss -> Result.
 */
export class RunState {
  public readonly seed: number;
  public readonly config: BalanceConfig;
  public readonly rng: SeededRng;
  public questId: QuestId;

  public hp: number;
  public readonly maxHp: number;
  public gold = 50;
  public deckDefinitionIds: string[];
  public equipped: Record<EquipmentSlot, string | null>;
  public inventoryEquipmentIds: string[] = [];
  public ownedArtifactIds: ArtifactId[] = [];

  public currentNodeId: string = 'room_1';
  public readonly clearedNodeIds: string[] = [];
  public readonly discoveredCombos = new Set<ComboId>();
  public readonly totals: RunTelemetryTotals = {
    roomsCleared: 0,
    cardsCast: 0,
    fusionsCast: 0,
    ignitionsTriggered: 0,
    reflectionsTriggered: 0,
    totalDamageDealt: 0,
    totalHpLost: 0,
  };

  public activeRewards: RewardOption[] = [];
  public activeEvent: MysteryEvent | null = null;
  private questEventTriggered = false;
  public activeShopItems: ShopItem[] = [];
  public activeShopEquipment: ShopEquipmentItem[] = [];
  public activeShopArtifact: ShopArtifactItem | null = null;
  public shopRemoveUsed = false;
  public shopHealUsed = false;

  constructor(options?: {
    seed?: number;
    config?: BalanceConfig;
    deckDefinitionIds?: readonly string[];
    questId?: QuestId;
    initialEquipped?: EquippedLoadout;
    initialInventoryEquipmentIds?: readonly string[];
  }) {
    this.seed = options?.seed ?? 2026;
    this.config = options?.config ?? DEFAULT_BALANCE_CONFIG;
    this.rng = new SeededRng(this.seed);
    this.questId = options?.questId ?? 'goblin_mine';
    const effectiveMaxHp = getEffectiveMaxHpForConfig(this.config);
    this.hp = effectiveMaxHp;
    this.maxHp = effectiveMaxHp;
    this.deckDefinitionIds = options?.deckDefinitionIds
      ? [...options.deckDefinitionIds]
      : [...getStarterDeckDefinitionIds(this.config.starterDeckPreset)];
    this.equipped = options?.initialEquipped
      ? { ...options.initialEquipped }
      : createStarterLoadout();
    this.inventoryEquipmentIds = options?.initialInventoryEquipmentIds
      ? [...options.initialInventoryEquipmentIds]
      : [];
  }

  getComputedStats(): ComputedPlayerStats {
    return calculatePlayerStats(this.config, this.equipped);
  }

  getNode(nodeId: string): RouteNode {
    const node = STAGE_C_ROUTE_GRAPH.find((n) => n.id === nodeId);
    if (!node) throw new Error(`Unknown route node: ${nodeId}`);
    return node;
  }

  getCurrentNode(): RouteNode {
    return this.getNode(this.currentNodeId);
  }

  getAvailableNextNodes(): readonly RouteNode[] {
    const cur = this.getCurrentNode();
    return cur.nextNodeIds.map((id) => this.getNode(id));
  }

  discoverCombo(id: ComboId): boolean {
    if (this.discoveredCombos.has(id)) return false;
    this.discoveredCombos.add(id);
    return true;
  }

  getModifierForNode(nodeId: string): RoomModifierId {
    const node = this.getNode(nodeId);
    if (node.type !== 'combat' && node.type !== 'elite') return 'none';
    return rollRoomModifier(nodeId, this.seed, this.config.ascensionLevel ?? 0);
  }

  completeCurrentCombatRoom(remainingHp: number): {
    isRunVictory: boolean;
    goldAwarded: number;
    artifactAwarded: ArtifactId | null;
  } {
    this.hp = Math.max(1, Math.min(this.maxHp, remainingHp));
    const node = this.getCurrentNode();
    if (!this.clearedNodeIds.includes(node.id)) {
      this.clearedNodeIds.push(node.id);
      this.totals.roomsCleared += 1;
    }

    const modifier = this.getModifierForNode(node.id);
    let goldAwarded = node.rewardGold + ROOM_MODIFIER_META[modifier].bonusGold;
    if ((this.config.ascensionLevel ?? 0) >= 1 && (node.type === 'elite' || node.type === 'boss')) {
      goldAwarded = Math.round(goldAwarded * 1.2);
    }
    let artifactAwarded: ArtifactId | null = null;
    if (node.type === 'elite') {
      const unowned = SHOP_ARTIFACT_POOL.filter((id) => !this.ownedArtifactIds.includes(id));
      if (unowned.length > 0) {
        this.rng.shuffle(unowned);
        artifactAwarded = unowned[0];
        this.ownedArtifactIds.push(artifactAwarded);
      } else {
        goldAwarded += 40;
      }
    }
    this.gold += goldAwarded;

    if (node.type === 'boss') {
      return { isRunVictory: true, goldAwarded, artifactAwarded };
    }

    this.generateRewardOptions();
    return { isRunVictory: false, goldAwarded, artifactAwarded };
  }

  /**
   * Generates 3 reward choices: 2 pool cards + 1 "Duplicate Owned Card" slot
   * (supports R1 experiment: keeping fusion viable as deck grows).
   */
  generateRewardOptions(): readonly RewardOption[] {
    const poolCopy = [...REWARD_CARD_POOL];
    this.rng.shuffle(poolCopy);

    const currentNode = this.getCurrentNode();
    const legendaryChance = currentNode.type === 'elite' ? 0.45 : 0.18;
    const offerLegendary =
      LEGENDARY_CARD_POOL.length > 0 && this.rng.next() < legendaryChance;
    const firstCardId = offerLegendary ? LEGENDARY_CARD_POOL[0] : poolCopy[0];
    const firstLabel = offerLegendary ? '★ 전설 카드 획득' : '신규 카드 획득';

    // Pick a duplicable owned card (prefer fireball if owned to test fusion growth)
    const ownedPool = this.deckDefinitionIds.length > 0 ? [...this.deckDefinitionIds] : ['fireball'];
    this.rng.shuffle(ownedPool);
    const dupCardId = ownedPool[0];

    this.activeRewards = [
      {
        id: 'rew-1',
        kind: 'add_card',
        cardDefinitionId: firstCardId,
        labelKo: firstLabel,
      },
      {
        id: 'rew-2',
        kind: 'add_card',
        cardDefinitionId: poolCopy[1],
        labelKo: '신규 카드 획득',
      },
      {
        id: 'rew-3',
        kind: 'duplicate_owned',
        cardDefinitionId: dupCardId,
        labelKo: '보유 카드 복제 (합성 보강)',
      },
    ];
    return this.activeRewards;
  }

  pickReward(optionId: string): boolean {
    const opt = this.activeRewards.find((r) => r.id === optionId);
    if (!opt) return false;
    this.deckDefinitionIds.push(opt.cardDefinitionId);
    this.activeRewards = [];
    return true;
  }

  skipReward(): void {
    this.activeRewards = [];
  }

  moveToNode(nextNodeId: string): RouteNode | null {
    const cur = this.getCurrentNode();
    if (!cur.nextNodeIds.includes(nextNodeId)) return null;
    this.currentNodeId = nextNodeId;
    const target = this.getNode(nextNodeId);

    if (target.type === 'shop') {
      this.generateShopInventory();
    } else if (target.type === 'rest') {
      this.hp = Math.min(this.maxHp, this.hp + REST_HEAL_AMOUNT);
      if (!this.clearedNodeIds.includes(target.id)) {
        this.clearedNodeIds.push(target.id);
      }
    } else if (target.type === 'event') {
      if (!this.questEventTriggered) {
        this.questEventTriggered = true;
        this.activeEvent = QUEST_SIGNATURE_EVENTS[this.questId];
      } else {
        const idx = Math.floor(this.rng.next() * MYSTERY_EVENT_CATALOG.length);
        this.activeEvent = MYSTERY_EVENT_CATALOG[idx] ?? MYSTERY_EVENT_CATALOG[0];
      }
      if (!this.clearedNodeIds.includes(target.id)) {
        this.clearedNodeIds.push(target.id);
      }
    }
    return target;
  }

  resolveEventChoice(choiceId: string): { ok: boolean; messageKo: string } {
    const evt = this.activeEvent;
    if (!evt) return { ok: false, messageKo: '진행 중인 이벤트가 없습니다' };
    const choice = evt.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, messageKo: '알 수 없는 선택지입니다' };

    if (choice.goldCost && this.gold < choice.goldCost) {
      return { ok: false, messageKo: `골드가 부족합니다 (필요 ${choice.goldCost}G)` };
    }
    if (choice.hpCost && this.hp <= choice.hpCost) {
      return { ok: false, messageKo: `HP가 부족합니다 (필요 HP ${choice.hpCost + 1}+)` };
    }

    if (choice.goldCost) this.gold -= choice.goldCost;
    if (choice.hpCost) this.hp = Math.max(1, this.hp - choice.hpCost);

    const grantRandomEquipment = (): string | null => {
      const owned = new Set<string>([
        ...this.inventoryEquipmentIds,
        ...Object.values(this.equipped).filter((id): id is string => id !== null),
      ]);
      const pool = SHOP_EQUIPMENT_POOL.filter((id) => !owned.has(id));
      if (pool.length === 0) return null;
      this.rng.shuffle(pool);
      const picked = pool[0];
      this.inventoryEquipmentIds.push(picked);
      return EQUIPMENT_CATALOG[picked]?.nameKo ?? picked;
    };

    let messageKo = '이벤트를 마쳤습니다.';
    if (evt.id === 'blood_altar') {
      if (choiceId === 'sacrifice') {
        this.gold += 95;
        const eqName = grantRandomEquipment();
        messageKo = eqName
          ? `🩸 제단의 축복! +95G & 장비 [${eqName}] 획득`
          : '🩸 제단의 축복! +95G 획득';
      } else if (choiceId === 'pray') {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 20);
        messageKo = `✨ 기도로 HP +${this.hp - before} 회복`;
      } else {
        this.gold += 15;
        messageKo = '🪙 제단 주변에서 15G를 발견했습니다';
      }
    } else if (evt.id === 'arcane_mirror') {
      if (choiceId === 'duplicate') {
        const pool = this.deckDefinitionIds.length > 0 ? [...this.deckDefinitionIds] : ['fireball'];
        this.rng.shuffle(pool);
        const dup = pool[0];
        this.deckDefinitionIds.push(dup);
        messageKo = `🪞 비전의 거울이 [${dup}] 주문 1장을 복제했습니다!`;
      } else if (choiceId === 'purge') {
        if (this.deckDefinitionIds.length > 5) {
          const idx = Math.floor(this.rng.next() * this.deckDefinitionIds.length);
          this.deckDefinitionIds.splice(idx, 1);
          messageKo = '🪞 불순한 주문 1장을 영구 제거해 덱을 압축했습니다';
        } else {
          this.gold += 20;
          messageKo = '🪞 덱이 이미 최소 크기(5장)라 대신 +20G를 얻었습니다';
        }
      } else {
        const unowned = SHOP_ARTIFACT_POOL.filter((id) => !this.ownedArtifactIds.includes(id));
        if (unowned.length > 0) {
          this.rng.shuffle(unowned);
          const artId = unowned[0];
          this.ownedArtifactIds.push(artId);
          messageKo = `✨ 유물 [${ARTIFACT_CATALOG[artId].nameKo}] 획득!`;
        } else {
          this.gold += 80;
          messageKo = '🪙 거울 파편 속에서 +80G를 회수했습니다';
        }
      }
    } else if (evt.id === 'ancient_forge') {
      if (choiceId === 'forge_gear') {
        const eqName = grantRandomEquipment();
        if (eqName) {
          messageKo = `⚒️ 모루에서 장비 [${eqName}] 단련 완료!`;
        } else {
          this.gold += 55;
          messageKo = '⚒️ 모든 장비를 보유 중이라 대신 +55G를 얻었습니다';
        }
      } else if (choiceId === 'transmute_card') {
        const rarePool = ['meteor', 'focus', 'heal'];
        this.rng.shuffle(rarePool);
        const cardId = rarePool[0];
        this.deckDefinitionIds.push(cardId);
        const nameMap: Record<string, string> = {
          meteor: '메테오',
          focus: '집중',
          heal: '치유의 빛',
        };
        messageKo = `⚒️ 고급 주문 [${nameMap[cardId] ?? cardId}] 연성 완료!`;
      } else {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 25);
        messageKo = `🔥 모루 곁에서 HP +${this.hp - before} 회복`;
      }
    } else if (evt.id === 'wandering_gambler') {
      if (choiceId === 'bet_high') {
        if (this.rng.next() < 0.5) {
          this.gold += 110;
          const eqName = grantRandomEquipment();
          messageKo = eqName
            ? `🎲 대성공! +110G & 장비 [${eqName}] 획득!`
            : '🎲 대성공! +110G 획득!';
        } else {
          this.hp = Math.max(1, this.hp - 8);
          messageKo = '⚡ 꽝! 감전 함정에 걸려 HP -8 피해를 입었습니다';
        }
      } else if (choiceId === 'trade_card') {
        const targetCard = this.rng.next() < 0.5 ? 'chain_lightning' : 'meteor';
        if (this.deckDefinitionIds.length > 0) {
          const idx = Math.floor(this.rng.next() * this.deckDefinitionIds.length);
          this.deckDefinitionIds[idx] = targetCard;
        } else {
          this.deckDefinitionIds.push(targetCard);
        }
        messageKo =
          targetCard === 'chain_lightning'
            ? '🎲 주문 변이 성공! [연쇄 번개] 획득'
            : '🎲 주문 변이 성공! [메테오] 획득';
      } else {
        this.gold += 10;
        messageKo = '🪙 도박판 옆에서 +10G를 주웠습니다';
      }
    } else if (evt.id === 'ancient_vault') {
      if (choiceId === 'crack_seal') {
        const unowned = SHOP_ARTIFACT_POOL.filter((id) => !this.ownedArtifactIds.includes(id));
        if (unowned.length > 0) {
          this.rng.shuffle(unowned);
          const artId = unowned[0];
          this.ownedArtifactIds.push(artId);
          messageKo = `🗝 봉인 해제 성공! 유물 [${ARTIFACT_CATALOG[artId].nameKo}] 획득!`;
        } else {
          this.gold += 80;
          messageKo = '🗝 모든 유물을 보유 중이라 금화 +80G를 회수했습니다';
        }
      } else if (choiceId === 'absorb_mana') {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 18);
        this.gold += 20;
        messageKo = `✨ 봉인 마력 흡수! HP +${this.hp - before} 회복 & +20G`;
      } else {
        const scrollCard = this.rng.next() < 0.5 ? 'chain_lightning' : 'siphon';
        this.deckDefinitionIds.push(scrollCard);
        messageKo =
          scrollCard === 'chain_lightning'
            ? '📜 고대 두루마리에서 [연쇄 번개]를 습득했습니다!'
            : '📜 고대 두루마리에서 [마력 흡수]를 습득했습니다!';
      }
    } else if (evt.id === 'goblin_smelter') {
      if (choiceId === 'loot_ore') {
        this.gold += 45;
        messageKo = '🌋 정제된 마광석 회수! +45G 획득';
      } else if (choiceId === 'temper_spell') {
        const card = this.rng.next() < 0.55 ? 'meteor' : 'fireball';
        this.deckDefinitionIds.push(card);
        messageKo =
          card === 'meteor'
            ? '🔥 용광로 화염 각인 성공! [메테오] 1장 획득!'
            : '🔥 용광로 화염 각인 성공! [화염구] 1장 획득!';
      } else {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 22);
        messageKo = `🔥 용광로 온기에서 회복! HP +${this.hp - before}`;
      }
    } else if (evt.id === 'crypt_reliquary') {
      if (choiceId === 'claim_relic') {
        const unowned = SHOP_ARTIFACT_POOL.filter((id) => !this.ownedArtifactIds.includes(id));
        if (unowned.length > 0) {
          this.rng.shuffle(unowned);
          const artId = unowned[0];
          this.ownedArtifactIds.push(artId);
          messageKo = `🕯️ 성유물함 개봉! 유물 [${ARTIFACT_CATALOG[artId].nameKo}] 획득!`;
        } else {
          this.gold += 70;
          messageKo = '🕯️ 성유물함에서 금화 +70G를 회수했습니다';
        }
      } else if (choiceId === 'learn_curse') {
        this.deckDefinitionIds.push('curse_burn');
        this.gold += 20;
        messageKo = '🕯️ 금서 해독 완료! [부식의 저주] 습득 + 20G';
      } else {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 25);
        messageKo = `✨ 성수의 가호! HP +${this.hp - before} 회복`;
      }
    } else if (evt.id === 'frost_obelisk') {
      if (choiceId === 'channel_frost') {
        this.deckDefinitionIds.push('mana_surge');
        messageKo = '❄️ 오벨리스크 마력 동조! [마나 쇄도] 1장 습득!';
      } else if (choiceId === 'shatter_crystal') {
        const eqName = grantRandomEquipment();
        if (eqName) {
          messageKo = `❄️ 얼음 결정에서 장비 [${eqName}] 회수!`;
        } else {
          this.gold += 55;
          messageKo = '❄️ 결정 파편을 팔아 +55G 획득!';
        }
      } else {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 20);
        this.gold += 20;
        messageKo = `❄️ 마력 정화 완료! HP +${this.hp - before} & +20G`;
      }
    } else if (evt.id === 'demon_pact_throne') {
      if (choiceId === 'seize_apocalypse') {
        this.deckDefinitionIds.push('apocalypse');
        messageKo = '👑 금지된 서약 성립! 전설 주문 [종말의 심판] 덱에 추가!';
      } else if (choiceId === 'plunder_treasury') {
        this.gold += 85;
        messageKo = '👑 마왕성 보물고 약탈 성공! +85G 획득';
      } else {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + 30);
        messageKo = `✨ 성녀의 축복! HP +${this.hp - before} 회복`;
      }
    }

    this.activeEvent = null;
    return { ok: true, messageKo };
  }

  generateShopInventory(): void {
    const pool = [...REWARD_CARD_POOL];
    this.rng.shuffle(pool);
    const shopDefs = pool.slice(0, 3);
    if (LEGENDARY_CARD_POOL.length > 0 && this.rng.next() < 0.35) {
      shopDefs[2] = LEGENDARY_CARD_POOL[0];
    }
    this.activeShopItems = shopDefs.map((defId, idx) => ({
      id: `shop-${idx + 1}`,
      cardDefinitionId: defId,
      price: STAGE_B_CARD_CATALOG[defId]?.rarity === 'legendary' ? 90 : SHOP_CARD_PRICE,
      purchased: false,
    }));

    const ownedSet = new Set<string>([
      ...this.inventoryEquipmentIds,
      ...Object.values(this.equipped).filter((id): id is string => id !== null),
    ]);
    const unownedNormal = SHOP_EQUIPMENT_POOL.filter(
      (id) => !ownedSet.has(id) && !EQUIPMENT_CATALOG[id]?.isCursed,
    );
    const unownedCursed = SHOP_EQUIPMENT_POOL.filter(
      (id) => !ownedSet.has(id) && EQUIPMENT_CATALOG[id]?.isCursed,
    );
    this.rng.shuffle(unownedNormal);
    this.rng.shuffle(unownedCursed);

    const chosenEquip: string[] = [];
    if (unownedNormal.length > 0) chosenEquip.push(unownedNormal[0]);
    if (unownedCursed.length > 0) chosenEquip.push(unownedCursed[0]);
    for (const fallback of SHOP_EQUIPMENT_POOL) {
      if (chosenEquip.length >= 2) break;
      if (!chosenEquip.includes(fallback)) chosenEquip.push(fallback);
    }

    this.activeShopEquipment = chosenEquip.slice(0, 2).map((equipmentId, idx) => ({
      id: `shop-eq-${idx + 1}`,
      equipmentId,
      price: EQUIPMENT_CATALOG[equipmentId]?.price ?? 60,
      purchased: false,
    }));

    const unownedArtifacts = SHOP_ARTIFACT_POOL.filter(
      (id) => !this.ownedArtifactIds.includes(id),
    );
    if (unownedArtifacts.length > 0) {
      this.rng.shuffle(unownedArtifacts);
      const artId = unownedArtifacts[0];
      this.activeShopArtifact = {
        id: 'shop-art-1',
        artifactId: artId,
        price: ARTIFACT_CATALOG[artId].price,
        purchased: false,
      };
    } else {
      this.activeShopArtifact = null;
    }

    this.shopRemoveUsed = false;
    this.shopHealUsed = false;
  }

  buyShopCard(itemId: string): boolean {
    const item = this.activeShopItems.find((i) => i.id === itemId && !i.purchased);
    if (!item || this.gold < item.price) return false;
    this.gold -= item.price;
    item.purchased = true;
    this.deckDefinitionIds.push(item.cardDefinitionId);
    return true;
  }

  buyShopEquipment(shopEquipId: string): boolean {
    const item = this.activeShopEquipment.find((i) => i.id === shopEquipId && !i.purchased);
    if (!item || this.gold < item.price) return false;
    const def = EQUIPMENT_CATALOG[item.equipmentId];
    if (!def) return false;

    this.gold -= item.price;
    item.purchased = true;

    const currentInSlot = this.equipped[def.slot];
    const currentDef = currentInSlot ? EQUIPMENT_CATALOG[currentInSlot] : null;
    // Auto-equip when slot is empty or holds starter gear; otherwise place in bag
    if (!currentInSlot || currentDef?.isStarter) {
      if (currentInSlot) {
        this.inventoryEquipmentIds.push(currentInSlot);
      }
      this.equipped[def.slot] = def.id;
    } else {
      this.inventoryEquipmentIds.push(def.id);
    }
    return true;
  }

  buyShopArtifact(shopArtifactId: string): boolean {
    const item = this.activeShopArtifact;
    if (!item || item.id !== shopArtifactId || item.purchased) return false;
    if (this.gold < item.price) return false;
    if (this.ownedArtifactIds.includes(item.artifactId)) return false;

    this.gold -= item.price;
    item.purchased = true;
    this.ownedArtifactIds.push(item.artifactId);
    return true;
  }

  /**
   * Swaps an owned equipment item from the bag into its matching slot.
   * Strictly permitted ONLY between rooms (safe transition / shop / route).
   */
  equipItem(equipmentId: string, isSafeBetweenRooms: boolean): boolean {
    if (!isSafeBetweenRooms) return false;
    const bagIdx = this.inventoryEquipmentIds.indexOf(equipmentId);
    if (bagIdx === -1) return false;
    const def = EQUIPMENT_CATALOG[equipmentId];
    if (!def) return false;

    this.inventoryEquipmentIds.splice(bagIdx, 1);
    const prevId = this.equipped[def.slot];
    if (prevId) {
      this.inventoryEquipmentIds.push(prevId);
    }
    this.equipped[def.slot] = def.id;
    return true;
  }

  removeCardAtShop(deckIndex: number): boolean {
    if (this.shopRemoveUsed) return false;
    if (this.deckDefinitionIds.length <= 5) return false; // preserve minimum 5-card hand
    if (deckIndex < 0 || deckIndex >= this.deckDefinitionIds.length) return false;
    if (this.gold < SHOP_REMOVE_PRICE) return false;
    this.gold -= SHOP_REMOVE_PRICE;
    this.deckDefinitionIds.splice(deckIndex, 1);
    this.shopRemoveUsed = true;
    return true;
  }

  buyShopHeal(): boolean {
    if (this.shopHealUsed || this.gold < SHOP_HEAL_PRICE || this.hp >= this.maxHp) return false;
    this.gold -= SHOP_HEAL_PRICE;
    this.hp = Math.min(this.maxHp, this.hp + SHOP_HEAL_AMOUNT);
    this.shopHealUsed = true;
    return true;
  }

  leaveShop(): void {
    const node = this.getCurrentNode();
    if (!this.clearedNodeIds.includes(node.id)) {
      this.clearedNodeIds.push(node.id);
    }
  }
}
