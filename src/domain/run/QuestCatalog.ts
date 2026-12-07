import type { RoomModifierId } from '../enemies/EnemyStateMachine.ts';
import type { RouteNode } from './RunState.ts';

export type QuestId =
  | 'goblin_mine'
  | 'undead_crypt'
  | 'frozen_citadel'
  | 'demon_lord_throne';

export type QuestType =
  | 'subjugation' // 마물 소굴 소탕
  | 'bounty' // 특정 우두머리 토벌
  | 'demon_lord' // 최종 의뢰: 마왕 토벌
  | 'rescue' // 추후 확장: 포로 구출
  | 'expedition'; // 추후 확장: 보물 탐험

export interface QuestDefinition {
  readonly id: QuestId;
  readonly rank: 'F' | 'D' | 'C' | 'S';
  readonly type: QuestType;
  readonly typeLabelKo: string;
  readonly titleKo: string;
  readonly regionKo: string;
  readonly targetBossNameKo: string;
  readonly bossWaveKey: 'boss_room' | 'boss_demon_lord';
  /** Seed modulo override for boss_room (0=Frost Queen, 1=Lich Lord, 2=Lava Golem) */
  readonly bossSeedMod3: 0 | 1 | 2 | null;
  readonly rewardGoldBonus: number;
  readonly npcQuoteKo: string;
  readonly recommendedClears: number;
}

export const QUEST_ORDER: readonly QuestId[] = Object.freeze([
  'goblin_mine',
  'undead_crypt',
  'frozen_citadel',
  'demon_lord_throne',
]);

export const QUEST_CATALOG: Readonly<Record<QuestId, QuestDefinition>> = Object.freeze({
  goblin_mine: Object.freeze({
    id: 'goblin_mine',
    rank: 'F',
    type: 'subjugation',
    typeLabelKo: '소탕',
    titleKo: '고블린 용암 광산 소탕',
    regionKo: '붉은 광산 소굴',
    targetBossNameKo: '용암 골렘 군주',
    bossWaveKey: 'boss_room',
    bossSeedMod3: 2,
    rewardGoldBonus: 20,
    npcQuoteKo: '리아: "견습 마법사님! 광산에 폭탄 고블린과 용암 골렘이 들끓고 있어요. 소탕 부탁해요!"',
    recommendedClears: 0,
  }),
  undead_crypt: Object.freeze({
    id: 'undead_crypt',
    rank: 'D',
    type: 'bounty',
    typeLabelKo: '토벌',
    titleKo: '망자의 지하묘지 토벌',
    regionKo: '심연의 지하묘지',
    targetBossNameKo: '심연의 리치 군주',
    bossWaveKey: 'boss_room',
    bossSeedMod3: 1,
    rewardGoldBonus: 35,
    npcQuoteKo: '리아: "지하묘지에서 강령술사와 리치 군주가 깨어났습니다. 해골 소환을 끊어주세요!"',
    recommendedClears: 0,
  }),
  frozen_citadel: Object.freeze({
    id: 'frozen_citadel',
    rank: 'C',
    type: 'bounty',
    typeLabelKo: '토벌',
    titleKo: '빙결 성채 여왕 토벌',
    regionKo: '서리 성채',
    targetBossNameKo: '빙결의 여왕',
    bossWaveKey: 'boss_room',
    bossSeedMod3: 0,
    rewardGoldBonus: 50,
    npcQuoteKo: '리아: "빙결의 여왕은 마나 회복을 얼려버린대요. 마나 쇄도나 집중을 챙겨가면 좋아요!"',
    recommendedClears: 0,
  }),
  demon_lord_throne: Object.freeze({
    id: 'demon_lord_throne',
    rank: 'S',
    type: 'demon_lord',
    typeLabelKo: '최종 의뢰',
    titleKo: '마왕성 심연 — 마왕 토벌',
    regionKo: '마왕성 옥좌',
    targetBossNameKo: '심연의 마왕',
    bossWaveKey: 'boss_demon_lord',
    bossSeedMod3: null,
    rewardGoldBonus: 120,
    npcQuoteKo: '리아: "드디어 마왕성 최종 의뢰예요…! 길드 모두가 견습 마법사님의 무사 귀환을 빌고 있어요!"',
    recommendedClears: 1,
  }),
});

export interface GuildRankInfo {
  readonly rank: 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
  readonly titleKo: string;
}

export function getGuildRank(victories: number): GuildRankInfo {
  if (victories >= 10) return { rank: 'S', titleKo: '마왕 토벌자' };
  if (victories >= 7) return { rank: 'A', titleKo: '대마법사' };
  if (victories >= 5) return { rank: 'B', titleKo: '길드 정예' };
  if (victories >= 3) return { rank: 'C', titleKo: '베테랑 술사' };
  if (victories >= 2) return { rank: 'D', titleKo: '정규 모험가' };
  if (victories >= 1) return { rank: 'E', titleKo: '수습 모험가' };
  return { rank: 'F', titleKo: '견습 마법사' };
}

export interface NodeScoutInfo {
  readonly dangerStars: string;
  readonly threatKo: string;
  readonly lootKo: string;
}

/**
 * EverQuest-inspired dungeon scouting intelligence for each expedition map node.
 */
export function getNodeScoutInfo(
  node: RouteNode,
  modifier: RoomModifierId,
  quest: QuestDefinition,
): NodeScoutInfo {
  if (node.type === 'boss') {
    return {
      dangerStars: '★★★',
      threatKo: `목표: ${quest.targetBossNameKo}`,
      lootKo: `의뢰 완료 · +${quest.rewardGoldBonus}G`,
    };
  }
  if (node.type === 'elite') {
    return {
      dangerStars: '★★★',
      threatKo: '돌격기사 · 강령술사 · 유령 정예',
      lootKo: '전설 카드 45% · 고액 골드',
    };
  }
  if (node.type === 'shop') {
    return {
      dangerStars: '안전',
      threatKo: '떠돌이 상인 바르토의 야영지',
      lootKo: '장비 · 전설 주문 · 덱 정제',
    };
  }
  if (node.type === 'event') {
    return {
      dangerStars: '미지',
      threatKo: '고대 제단 · 유적 사건',
      lootKo: '유물 · 축복 · 숨겨진 보상',
    };
  }
  const modHint =
    modifier === 'oil_spill'
      ? ' · 🛢기름 지대'
      : modifier === 'mana_surge'
        ? ' · ⚡마나 폭주'
        : modifier === 'horde_ambush'
          ? ' · 💀매복 경보'
          : '';
  return {
    dangerStars: node.tier >= 5 ? '★★☆' : '★☆☆',
    threatKo:
      node.tier >= 5
        ? `혼성 마물 부대${modHint}`
        : `소굴 척후 마물${modHint}`,
    lootKo: '카드 3택1 · 전리품 골드',
  };
}
