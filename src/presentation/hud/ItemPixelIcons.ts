/**
 * Crisp 16x16 pixel-art SVG icons for all 15 Equipment items, 6 Artifacts,
 * and the Apprentice Mage character portrait for the Equipment / Inventory UI.
 */

const EQUIPMENT_ICONS: Readonly<Record<string, string>> = {
  apprentice_staff: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#78350f"/>
    <rect x="4" y="10" width="2" height="2" fill="#92400e"/>
    <rect x="6" y="8" width="2" height="2" fill="#b45309"/>
    <rect x="8" y="6" width="2" height="2" fill="#d97706"/>
    <rect x="10" y="3" width="4" height="4" fill="#38bdf8"/>
    <rect x="11" y="4" width="2" height="2" fill="#e0f2fe"/>
  </svg>`,

  spark_staff: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#78350f"/>
    <rect x="4" y="10" width="2" height="2" fill="#92400e"/>
    <rect x="6" y="8" width="2" height="2" fill="#b45309"/>
    <rect x="8" y="6" width="2" height="2" fill="#ea580c"/>
    <rect x="10" y="2" width="4" height="5" fill="#f97316"/>
    <rect x="11" y="3" width="2" height="3" fill="#fef08a"/>
  </svg>`,

  guard_robe: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#64748b"/>
    <rect x="3" y="4" width="10" height="4" fill="#334155"/>
    <rect x="4" y="8" width="8" height="6" fill="#1e293b"/>
    <rect x="6" y="5" width="4" height="5" fill="#38bdf8"/>
    <rect x="7" y="6" width="2" height="3" fill="#e0f2fe"/>
    <rect x="4" y="8" width="8" height="1" fill="#eab308"/>
  </svg>`,

  quick_grimoire: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="12" fill="#0369a1"/>
    <rect x="4" y="3" width="8" height="10" fill="#0ea5e9"/>
    <rect x="3" y="2" width="2" height="12" fill="#0c4a6e"/>
    <rect x="6" y="5" width="4" height="1" fill="#fef08a"/>
    <rect x="7" y="6" width="3" height="2" fill="#e0f2fe"/>
    <rect x="6" y="8" width="4" height="2" fill="#fef08a"/>
  </svg>`,

  ember_staff: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#5c280a"/>
    <rect x="4" y="10" width="2" height="2" fill="#7c2d12"/>
    <rect x="6" y="8" width="2" height="2" fill="#9a3412"/>
    <rect x="8" y="6" width="2" height="2" fill="#ea580c"/>
    <rect x="9" y="2" width="5" height="5" fill="#ef4444"/>
    <rect x="10" y="3" width="3" height="3" fill="#f97316"/>
    <rect x="11" y="4" width="1" height="1" fill="#fef08a"/>
  </svg>`,

  archmage_staff: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#4c1d95"/>
    <rect x="4" y="10" width="2" height="2" fill="#6d28d9"/>
    <rect x="6" y="8" width="2" height="2" fill="#8b5cf6"/>
    <rect x="8" y="6" width="2" height="2" fill="#fbbf24"/>
    <rect x="9" y="1" width="6" height="6" fill="#c084fc"/>
    <rect x="10" y="2" width="4" height="4" fill="#fde047"/>
    <rect x="11" y="3" width="2" height="2" fill="#ffffff"/>
  </svg>`,

  zealot_staff: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#3f1522"/>
    <rect x="4" y="10" width="2" height="2" fill="#7f1d1d"/>
    <rect x="6" y="8" width="2" height="2" fill="#991b1b"/>
    <rect x="8" y="2" width="2" height="6" fill="#f43f5e"/>
    <rect x="11" y="1" width="2" height="7" fill="#fbbf24"/>
    <rect x="13" y="4" width="2" height="4" fill="#f43f5e"/>
    <rect x="8" y="6" width="7" height="2" fill="#e11d48"/>
  </svg>`,

  cloth_robe: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#3b82f6"/>
    <rect x="3" y="4" width="10" height="4" fill="#1d4ed8"/>
    <rect x="4" y="8" width="8" height="6" fill="#1e40af"/>
    <rect x="7" y="4" width="2" height="10" fill="#60a5fa"/>
    <rect x="5" y="8" width="6" height="1" fill="#d97706"/>
  </svg>`,

  runed_robe: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#38bdf8"/>
    <rect x="2" y="4" width="12" height="4" fill="#1e3a8a"/>
    <rect x="4" y="8" width="8" height="6" fill="#172554"/>
    <rect x="7" y="4" width="2" height="10" fill="#38bdf8"/>
    <rect x="5" y="6" width="1" height="2" fill="#fde047"/>
    <rect x="10" y="6" width="1" height="2" fill="#fde047"/>
    <rect x="5" y="9" width="6" height="1" fill="#fbbf24"/>
  </svg>`,

  aegis_mantle: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="2" width="8" height="2" fill="#fbbf24"/>
    <rect x="2" y="4" width="12" height="5" fill="#0284c7"/>
    <rect x="3" y="9" width="10" height="5" fill="#0369a1"/>
    <rect x="6" y="4" width="4" height="10" fill="#38bdf8"/>
    <rect x="7" y="5" width="2" height="4" fill="#e0f2fe"/>
    <rect x="4" y="9" width="8" height="1" fill="#fde047"/>
  </svg>`,

  worn_grimoire: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="12" fill="#7f1d1d"/>
    <rect x="4" y="3" width="8" height="10" fill="#991b1b"/>
    <rect x="3" y="2" width="2" height="12" fill="#450a0a"/>
    <rect x="6" y="5" width="4" height="4" fill="#fbbf24"/>
    <rect x="7" y="6" width="2" height="2" fill="#fef08a"/>
  </svg>`,

  flow_grimoire: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="12" fill="#1e3a8a"/>
    <rect x="4" y="3" width="8" height="10" fill="#2563eb"/>
    <rect x="3" y="2" width="2" height="12" fill="#172554"/>
    <rect x="6" y="5" width="4" height="5" fill="#38bdf8"/>
    <rect x="7" y="6" width="2" height="3" fill="#e0f2fe"/>
  </svg>`,

  astral_codex: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="12" fill="#4c1d95"/>
    <rect x="4" y="3" width="8" height="10" fill="#7c3aed"/>
    <rect x="3" y="2" width="2" height="12" fill="#2e1065"/>
    <rect x="7" y="4" width="2" height="6" fill="#fde047"/>
    <rect x="5" y="6" width="6" height="2" fill="#fde047"/>
    <rect x="7" y="6" width="2" height="2" fill="#ffffff"/>
  </svg>`,

  rift_grimoire: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="12" fill="#1e1b4b"/>
    <rect x="4" y="3" width="8" height="10" fill="#581c87"/>
    <rect x="3" y="2" width="2" height="12" fill="#090b12"/>
    <rect x="6" y="5" width="4" height="4" fill="#f43f5e"/>
    <rect x="7" y="6" width="2" height="2" fill="#4ade80"/>
    <rect x="5" y="10" width="6" height="1" fill="#c084fc"/>
  </svg>`,

  mana_charm: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="6" y="2" width="4" height="2" fill="#fbbf24"/>
    <rect x="4" y="4" width="8" height="8" fill="#0284c7"/>
    <rect x="5" y="5" width="6" height="6" fill="#38bdf8"/>
    <rect x="6" y="6" width="4" height="4" fill="#e0f2fe"/>
    <rect x="7" y="7" width="2" height="2" fill="#1e3a8a"/>
  </svg>`,

  ignition_signet: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="5" width="8" height="8" fill="#d97706"/>
    <rect x="6" y="7" width="4" height="4" fill="#0f172a"/>
    <rect x="5" y="2" width="6" height="4" fill="#ef4444"/>
    <rect x="6" y="3" width="4" height="2" fill="#f97316"/>
    <rect x="7" y="3" width="2" height="1" fill="#fef08a"/>
  </svg>`,

  bastion_brooch: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="8" fill="#fbbf24"/>
    <rect x="4" y="3" width="8" height="6" fill="#2563eb"/>
    <rect x="5" y="10" width="6" height="3" fill="#fbbf24"/>
    <rect x="6" y="11" width="4" height="2" fill="#38bdf8"/>
    <rect x="7" y="4" width="2" height="4" fill="#e0f2fe"/>
  </svg>`,

  backflow_ring: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="4" width="8" height="8" fill="#7c3aed"/>
    <rect x="6" y="6" width="4" height="4" fill="#0f172a"/>
    <rect x="5" y="2" width="6" height="3" fill="#2dd4bf"/>
    <rect x="7" y="3" width="2" height="1" fill="#ccfbf1"/>
    <rect x="3" y="7" width="2" height="2" fill="#c084fc"/>
    <rect x="11" y="7" width="2" height="2" fill="#c084fc"/>
  </svg>`,
};

const ARTIFACT_ICONS: Readonly<Record<string, string>> = {
  fusion_conduit: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="3" width="8" height="8" fill="#7c3aed"/>
    <rect x="5" y="4" width="6" height="6" fill="#c084fc"/>
    <rect x="6" y="5" width="4" height="4" fill="#fde047"/>
    <rect x="5" y="11" width="6" height="3" fill="#d97706"/>
  </svg>`,

  ember_ward: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="3" width="8" height="10" fill="#475569"/>
    <rect x="5" y="4" width="6" height="8" fill="#334155"/>
    <rect x="6" y="5" width="4" height="5" fill="#f97316"/>
    <rect x="7" y="6" width="2" height="3" fill="#fef08a"/>
  </svg>`,

  quick_satchel: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#fbbf24"/>
    <rect x="3" y="4" width="10" height="10" fill="#92400e"/>
    <rect x="4" y="5" width="8" height="8" fill="#b45309"/>
    <rect x="3" y="7" width="10" height="2" fill="#78350f"/>
    <rect x="7" y="6" width="2" height="4" fill="#38bdf8"/>
  </svg>`,

  parry_ring: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="5" width="8" height="8" fill="#fbbf24"/>
    <rect x="6" y="7" width="4" height="4" fill="#0f172a"/>
    <rect x="6" y="2" width="4" height="4" fill="#38bdf8"/>
    <rect x="7" y="3" width="2" height="2" fill="#ffffff"/>
  </svg>`,

  storm_heart: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="3" width="8" height="10" fill="#0284c7"/>
    <rect x="5" y="4" width="6" height="8" fill="#38bdf8"/>
    <rect x="7" y="4" width="3" height="3" fill="#fde047"/>
    <rect x="6" y="7" width="4" height="2" fill="#ffffff"/>
    <rect x="7" y="9" width="2" height="3" fill="#fde047"/>
  </svg>`,

  blood_chalice: `<svg class="px-icon px-item-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="2" width="8" height="6" fill="#d97706"/>
    <rect x="5" y="3" width="6" height="4" fill="#e11d48"/>
    <rect x="6" y="3" width="4" height="2" fill="#fb7185"/>
    <rect x="7" y="8" width="2" height="4" fill="#fbbf24"/>
    <rect x="4" y="12" width="8" height="2" fill="#d97706"/>
  </svg>`,
};

export function getEquipmentIconSvg(equipmentId: string | null): string {
  if (!equipmentId) return '<span class="px-empty-dot">·</span>';
  return EQUIPMENT_ICONS[equipmentId] ?? EQUIPMENT_ICONS.apprentice_staff;
}

export function getArtifactIconSvg(artifactId: string): string {
  return ARTIFACT_ICONS[artifactId] ?? ARTIFACT_ICONS.fusion_conduit;
}

/**
 * Crisp 24x32 pixel-art Apprentice Mage silhouette for the Equipment screen centerpiece.
 */
export function renderApprenticeSilhouetteSvg(): string {
  return `<svg class="px-mage-avatar" viewBox="0 0 24 32" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Pointed wizard hat -->
    <rect x="10" y="1" width="4" height="2" fill="#1e3a8a"/>
    <rect x="8" y="3" width="8" height="3" fill="#1d4ed8"/>
    <rect x="6" y="6" width="12" height="2" fill="#2563eb"/>
    <rect x="3" y="8" width="18" height="2" fill="#1e3a8a"/>
    <rect x="6" y="7" width="12" height="1" fill="#fbbf24"/>
    <!-- Face -->
    <rect x="7" y="10" width="10" height="6" fill="#fde68a"/>
    <rect x="9" y="12" width="2" height="2" fill="#0f172a"/>
    <rect x="13" y="12" width="2" height="2" fill="#0f172a"/>
    <!-- Robe & cape -->
    <rect x="5" y="16" width="14" height="12" fill="#1e3a8a"/>
    <rect x="7" y="16" width="10" height="12" fill="#2563eb"/>
    <rect x="11" y="16" width="2" height="12" fill="#38bdf8"/>
    <rect x="6" y="21" width="12" height="2" fill="#d97706"/>
    <rect x="11" y="21" width="2" height="2" fill="#fde047"/>
    <!-- Boots -->
    <rect x="7" y="28" width="4" height="3" fill="#451a03"/>
    <rect x="13" y="28" width="4" height="3" fill="#451a03"/>
    <!-- Mini glowing staff in right hand -->
    <rect x="20" y="10" width="2" height="20" fill="#92400e"/>
    <rect x="19" y="7" width="4" height="4" fill="#38bdf8"/>
    <rect x="20" y="8" width="2" height="2" fill="#e0f2fe"/>
  </svg>`;
}
