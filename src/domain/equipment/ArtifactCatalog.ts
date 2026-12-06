export type ArtifactId =
  | 'fusion_conduit'
  | 'ember_ward'
  | 'quick_satchel'
  | 'parry_ring'
  | 'storm_heart'
  | 'blood_chalice';

export interface ArtifactDefinition {
  readonly id: ArtifactId;
  readonly nameKo: string;
  readonly icon: string;
  readonly price: number;
  readonly shortDescKo: string;
  readonly ruleKo: string;
}

/**
 * Immutable conditional artifact catalog (Stage D-M2 + Track 1 expansion).
 * Hand size remains strictly capped at 5 per MVP rules.
 */
export const ARTIFACT_CATALOG: Readonly<Record<ArtifactId, ArtifactDefinition>> = Object.freeze({
  fusion_conduit: Object.freeze({
    id: 'fusion_conduit',
    nameKo: '합성의 도관',
    icon: '🔮',
    price: 65,
    shortDescKo: '합성 시전 시 마나 +1 환급',
    ruleKo: '동일 카드 합성 시전 시 즉시 마나 1을 돌려받습니다. (손패 상한 5장 유지)',
  }),
  ember_ward: Object.freeze({
    id: 'ember_ward',
    nameKo: '잿불 수호석',
    icon: '🪨',
    price: 60,
    shortDescKo: '기름 점화 성공 시 실드 +6',
    ruleKo: '기름 장판 점화에 성공할 때마다 실드를 6 회복합니다. (최대 실드 상한 적용)',
  }),
  quick_satchel: Object.freeze({
    id: 'quick_satchel',
    nameKo: '민첩한 마도 주머니',
    icon: '👜',
    price: 55,
    shortDescKo: '방 첫 버리기 쿨타임 50% 단축',
    ruleKo: '각 전투방의 첫 번째 카드 버리기 재사용 대기시간이 절반(1.5초)으로 줄어듭니다.',
  }),
  parry_ring: Object.freeze({
    id: 'parry_ring',
    nameKo: '패링의 반지',
    icon: '💍',
    price: 60,
    shortDescKo: '저스트 패링 시 마나 +1.5 · 쿨 -0.6초',
    ruleKo: '황금 경고 타이밍에 저스트 패링 성공 시 마나를 1.5 회복하고 패링 재사용 대기시간이 0.6초 줄어듭니다.',
  }),
  storm_heart: Object.freeze({
    id: 'storm_heart',
    nameKo: '폭풍의 심장',
    icon: '⚡',
    price: 65,
    shortDescKo: '투사체 반사/쳐내기 시 적 전체 6 피해',
    ruleKo: '반사 장막 또는 직접 쳐내기로 적 투사체를 튕겨낼 때마다 모든 적에게 방패 무시 6 전기 충격파를 줍니다.',
  }),
  blood_chalice: Object.freeze({
    id: 'blood_chalice',
    nameKo: '수호의 성배',
    icon: '🏆',
    price: 55,
    shortDescKo: '적 처치 시 실드 +3 회복',
    ruleKo: '적을 처치할 때마다 즉시 실드를 3 회복합니다. (최대 실드 상한 적용)',
  }),
});

export const SHOP_ARTIFACT_POOL: readonly ArtifactId[] = Object.freeze([
  'fusion_conduit',
  'ember_ward',
  'quick_satchel',
  'parry_ring',
  'storm_heart',
  'blood_chalice',
]);
