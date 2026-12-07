import { SeededRng } from './SeededRng.ts';

export const STARTER_DRAFT_DECK_SIZE = 10;
export const STARTER_DRAFT_MAX_REROLLS = 3;
export const STARTER_DRAFT_MAX_SWAPS = 3;

const ATTACK_POOL: readonly string[] = [
  'fireball',
  'frost',
  'chain_lightning',
  'siphon',
  'bash',
  'crescendo_wave',
  'poison_cloud',
  'curse_burn',
  'meteor',
];

const UTILITY_DEFENSE_POOL: readonly string[] = [
  'shield_charge',
  'reflect_barrier',
  'heal',
  'oil',
  'tornado',
  'focus',
  'mana_surge',
  'arcane_cycle',
];

const FUSION_BASE_POOL: readonly string[] = [
  'fireball',
  'frost',
  'chain_lightning',
  'shield_charge',
  'bash',
  'poison_cloud',
  'siphon',
];

const FULL_DRAFT_POOL: readonly string[] = [
  'fireball',
  'frost',
  'chain_lightning',
  'siphon',
  'bash',
  'crescendo_wave',
  'poison_cloud',
  'curse_burn',
  'oil',
  'tornado',
  'shield_charge',
  'reflect_barrier',
  'focus',
  'mana_surge',
  'arcane_cycle',
  'heal',
  'meteor',
];

export interface StarterDeckDraftState {
  readonly deckDefinitionIds: readonly string[];
  readonly rerollsRemaining: number;
  readonly swapsRemaining: number;
  readonly selectedSlotIndex: number | null;
  readonly swapCandidates: readonly string[];
}

function pickWeighted(rng: SeededRng, pool: readonly string[]): string {
  const idx = Math.floor(rng.next() * pool.length);
  return pool[Math.max(0, Math.min(pool.length - 1, idx))]!;
}

/**
 * Deterministically rolls a 10-card starter deck with roguelite safety rails:
 * - At least 1 fusion-eligible pair (2 identical copies) for an immediate build hook
 * - At least 4 attack cards (max 1 meteor to prevent mana bricking)
 * - At least 2 defense / sustain / field utility cards
 */
export function rollRandomStarterDeck(rng: SeededRng): string[] {
  const deck: string[] = [];
  let meteorCount = 0;

  // 1) Seed 1 guaranteed fusion pair (2 cards) to give the run an immediate identity
  const anchorFusion = pickWeighted(rng, FUSION_BASE_POOL);
  deck.push(anchorFusion, anchorFusion);

  // 2) Ensure at least 4 attack cards total
  const countAttacks = () => deck.filter((id) => ATTACK_POOL.includes(id)).length;
  while (countAttacks() < 4 && deck.length < STARTER_DRAFT_DECK_SIZE) {
    const candidate = pickWeighted(rng, ATTACK_POOL);
    if (candidate === 'meteor' && meteorCount >= 1) continue;
    if (candidate === 'meteor') meteorCount += 1;
    deck.push(candidate);
  }

  // 3) Ensure at least 2 defense / sustain / utility cards total
  const countUtility = () => deck.filter((id) => UTILITY_DEFENSE_POOL.includes(id)).length;
  while (countUtility() < 2 && deck.length < STARTER_DRAFT_DECK_SIZE) {
    deck.push(pickWeighted(rng, UTILITY_DEFENSE_POOL));
  }

  // 4) Fill remaining slots from the full 11-card pool (still capping meteor at 1)
  while (deck.length < STARTER_DRAFT_DECK_SIZE) {
    const candidate = pickWeighted(rng, FULL_DRAFT_POOL);
    if (candidate === 'meteor' && meteorCount >= 1) continue;
    if (candidate === 'meteor') meteorCount += 1;
    deck.push(candidate);
  }

  // Sort gently by theme/id order so pairs are easy to read at a glance in the 5x2 draft grid
  const order = new Map<string, number>(FULL_DRAFT_POOL.map((id, idx) => [id, idx]));
  deck.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  return deck;
}

export class StarterDeckDraft {
  private readonly rng: SeededRng;
  private deck: string[];
  private rerollsRemaining: number;
  private swapsRemaining: number;
  private selectedSlotIndex: number | null = null;
  private swapCandidates: string[] = [];

  constructor(seed: number) {
    this.rng = new SeededRng((seed ^ 0x51a7e2) >>> 0);
    this.deck = rollRandomStarterDeck(this.rng);
    this.rerollsRemaining = STARTER_DRAFT_MAX_REROLLS;
    this.swapsRemaining = STARTER_DRAFT_MAX_SWAPS;
  }

  getState(): StarterDeckDraftState {
    return {
      deckDefinitionIds: [...this.deck],
      rerollsRemaining: this.rerollsRemaining,
      swapsRemaining: this.swapsRemaining,
      selectedSlotIndex: this.selectedSlotIndex,
      swapCandidates: [...this.swapCandidates],
    };
  }

  rerollAll(): boolean {
    if (this.rerollsRemaining <= 0) return false;
    this.rerollsRemaining -= 1;
    this.deck = rollRandomStarterDeck(this.rng);
    this.selectedSlotIndex = null;
    this.swapCandidates = [];
    return true;
  }

  selectSlotForSwap(slotIndex: number): boolean {
    if (this.swapsRemaining <= 0) return false;
    if (slotIndex < 0 || slotIndex >= this.deck.length) return false;

    if (this.selectedSlotIndex === slotIndex) {
      this.selectedSlotIndex = null;
      this.swapCandidates = [];
      return true;
    }

    const currentId = this.deck[slotIndex]!;
    const shuffled = FULL_DRAFT_POOL.filter((id) => id !== currentId);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      const tmp = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = tmp;
    }
    this.selectedSlotIndex = slotIndex;
    this.swapCandidates = shuffled.slice(0, 3);
    return true;
  }

  cancelSwapSelection(): void {
    this.selectedSlotIndex = null;
    this.swapCandidates = [];
  }

  applySwapChoice(candidateId: string): boolean {
    if (this.swapsRemaining <= 0 || this.selectedSlotIndex === null) return false;
    if (!this.swapCandidates.includes(candidateId)) return false;

    this.deck[this.selectedSlotIndex] = candidateId;
    this.swapsRemaining -= 1;
    this.selectedSlotIndex = null;
    this.swapCandidates = [];
    return true;
  }
}
