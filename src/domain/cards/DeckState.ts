import type { CardInstance } from './types.ts';
import type { SeededRng } from '../run/SeededRng.ts';

export const HAND_CAPACITY = 5;

/**
 * Pure domain deck zone manager.
 * Guarantees every CardInstance lives in exactly one zone:
 * drawPile, hand (fixed 5 slots with optional null holes), limbo, or discardPile.
 */
export class DeckState {
  public readonly drawPile: CardInstance[] = [];
  public readonly handSlots: Array<CardInstance | null> = Array.from(
    { length: HAND_CAPACITY },
    () => null,
  );
  public readonly limbo: CardInstance[] = [];
  public readonly discardPile: CardInstance[] = [];
  public readonly totalCards: number;

  constructor(definitionIds: readonly string[], rng: SeededRng) {
    this.totalCards = definitionIds.length;
    for (let i = 0; i < definitionIds.length; i++) {
      this.drawPile.push({
        instanceId: i + 1,
        definitionId: definitionIds[i],
      });
    }
    rng.shuffle(this.drawPile);
    this.refillEmptyHandSlots(rng);
  }

  getHandCards(): readonly CardInstance[] {
    return this.handSlots.filter((c): c is CardInstance => c !== null);
  }

  findHandSlotIndex(instanceId: number): number {
    return this.handSlots.findIndex((c) => c !== null && c.instanceId === instanceId);
  }

  /**
   * Moves a card from hand into limbo while its effects are queued/resolved,
   * preventing self-reshuffle edge cases.
   */
  moveHandToLimbo(instanceId: number): CardInstance | null {
    const idx = this.findHandSlotIndex(instanceId);
    if (idx === -1) return null;
    const card = this.handSlots[idx]!;
    this.handSlots[idx] = null;
    this.limbo.push(card);
    return card;
  }

  /** Moves a card from limbo into discardPile after resolution completes. */
  moveLimboToDiscard(instanceId: number): boolean {
    const idx = this.limbo.findIndex((c) => c.instanceId === instanceId);
    if (idx === -1) return false;
    const [card] = this.limbo.splice(idx, 1);
    this.discardPile.push(card);
    return true;
  }

  /** Moves a card directly from hand to discardPile (used by Discard action). */
  discardFromHand(instanceId: number): CardInstance | null {
    const idx = this.findHandSlotIndex(instanceId);
    if (idx === -1) return null;
    const card = this.handSlots[idx]!;
    this.handSlots[idx] = null;
    this.discardPile.push(card);
    return card;
  }

  /**
   * Fills any null hand slots from drawPile. Reshuffles discardPile into drawPile
   * via seeded Fisher-Yates if drawPile is empty. Safe when both piles are empty.
   */
  refillEmptyHandSlots(rng: SeededRng): number {
    let drawn = 0;
    for (let i = 0; i < this.handSlots.length; i++) {
      if (this.handSlots[i] !== null) continue;
      const next = this.drawOne(rng);
      if (!next) break;
      this.handSlots[i] = next;
      drawn += 1;
    }
    return drawn;
  }

  private drawOne(rng: SeededRng): CardInstance | null {
    if (this.drawPile.length === 0) {
      if (this.discardPile.length === 0) {
        return null;
      }
      while (this.discardPile.length > 0) {
        this.drawPile.push(this.discardPile.pop()!);
      }
      rng.shuffle(this.drawPile);
    }
    return this.drawPile.pop() ?? null;
  }

  /** Returns all instance IDs across every zone for conservation invariant checks. */
  getAllInstanceIds(): number[] {
    const ids: number[] = [];
    for (const c of this.drawPile) ids.push(c.instanceId);
    for (const c of this.handSlots) {
      if (c) ids.push(c.instanceId);
    }
    for (const c of this.limbo) ids.push(c.instanceId);
    for (const c of this.discardPile) ids.push(c.instanceId);
    return ids;
  }
}
