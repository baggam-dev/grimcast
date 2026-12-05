import {
  REWARD_CARD_POOL,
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
} from '../equipment/EquipmentCatalog.ts';
import {
  calculatePlayerStats,
  type ComputedPlayerStats,
} from '../equipment/StatCalculator.ts';
import {
  DEFAULT_BALANCE_CONFIG,
  type BalanceConfig,
} from './BalanceConfig.ts';
import {
  ROOM_MODIFIER_META,
  rollRoomModifier,
  type RoomModifierId,
} from '../enemies/EnemyStateMachine.ts';
import { SeededRng } from './SeededRng.ts';

export type RouteNodeType = 'combat' | 'elite' | 'shop' | 'rest' | 'boss';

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

export type ComboId = 'oil_ignition' | 'fireball_fusion' | 'projectile_reflect';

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
  projectile_reflect: {
    id: 'projectile_reflect',
    titleKo: '투사체 반사',
    ruleKo: '반사 장막 활성화 중 원거리 투사체를 받아내면 발사한 적에게 역추적 피해를 되돌려줍니다.',
  },
});

export const STAGE_C_ROUTE_GRAPH: readonly RouteNode[] = [
  {
    id: 'room_1',
    tier: 1,
    nameKo: '입구 회랑',
    type: 'combat',
    riskLabelKo: '일반 전투',
    rewardGold: 40,
    waveKey: 'room_1',
    nextNodeIds: ['room_2a', 'shop_2b'],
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
    id: 'room_3',
    tier: 3,
    nameKo: '마법사의 회랑',
    type: 'combat',
    riskLabelKo: '위험 · 방패병+마법사',
    rewardGold: 60,
    waveKey: 'room_3',
    nextNodeIds: ['shop_4a', 'rest_4b'],
  },
  {
    id: 'elite_3a',
    tier: 3,
    nameKo: '철벽의 수호대',
    type: 'elite',
    riskLabelKo: '정예 · 아티팩트 보상',
    rewardGold: 85,
    waveKey: 'elite_3a',
    nextNodeIds: ['shop_4a', 'rest_4b'],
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
  public activeShopItems: ShopItem[] = [];
  public activeShopEquipment: ShopEquipmentItem[] = [];
  public activeShopArtifact: ShopArtifactItem | null = null;
  public shopRemoveUsed = false;
  public shopHealUsed = false;

  constructor(options?: { seed?: number; config?: BalanceConfig }) {
    this.seed = options?.seed ?? 2026;
    this.config = options?.config ?? DEFAULT_BALANCE_CONFIG;
    this.rng = new SeededRng(this.seed);
    this.hp = this.config.maxHp;
    this.maxHp = this.config.maxHp;
    this.deckDefinitionIds = [...getStarterDeckDefinitionIds(this.config.starterDeckPreset)];
    this.equipped = createStarterLoadout();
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
    return rollRoomModifier(nodeId, this.seed);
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

    // Pick a duplicable owned card (prefer fireball if owned to test fusion growth)
    const ownedPool = this.deckDefinitionIds.length > 0 ? [...this.deckDefinitionIds] : ['fireball'];
    this.rng.shuffle(ownedPool);
    const dupCardId = ownedPool[0];

    this.activeRewards = [
      {
        id: 'rew-1',
        kind: 'add_card',
        cardDefinitionId: poolCopy[0],
        labelKo: '신규 카드 획득',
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
    }
    return target;
  }

  generateShopInventory(): void {
    const pool = [...REWARD_CARD_POOL];
    this.rng.shuffle(pool);
    this.activeShopItems = pool.slice(0, 3).map((defId, idx) => ({
      id: `shop-${idx + 1}`,
      cardDefinitionId: defId,
      price: SHOP_CARD_PRICE,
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
