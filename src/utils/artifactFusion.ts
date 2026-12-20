import type { Artifact, SavedTeamBuild } from '../types';

export function getSavedBuildArtifactIds(builds: readonly SavedTeamBuild[] = []): Set<string> {
  const ids = new Set<string>();
  for (const build of builds) {
    for (const member of build.members) {
      for (const item of Object.values(member.artifacts)) {
        if (item) ids.add(item.id);
      }
    }
  }
  return ids;
}

export const isAvailableFusionMaterial = (artifact: Artifact, reservedIds?: ReadonlySet<string>) =>
  !artifact.isLocked && !artifact.equippedTo && !reservedIds?.has(artifact.id);

export type ArtifactFusionInputRarity = 3 | 4;

export interface ArtifactFusionRule {
  inputRarity: ArtifactFusionInputRarity;
  resultRarity: 4 | 5;
  moraCost: number;
  gemCost: number;
  inputLabel: string;
  outputLabel: string;
}

export const ARTIFACT_FUSION_RULES: Record<ArtifactFusionInputRarity, ArtifactFusionRule> = {
  3: {
    inputRarity: 3,
    resultRarity: 4,
    moraCost: 10000,
    gemCost: 1000,
    inputLabel: '3 Blue',
    outputLabel: '1 Purple'
  },
  4: {
    inputRarity: 4,
    resultRarity: 5,
    moraCost: 25000,
    gemCost: 2500,
    inputLabel: '3 Purple',
    outputLabel: '1 Gold'
  }
};

export const getArtifactFusionRule = (rarity: Artifact['rarity']): ArtifactFusionRule | null => {
  if (rarity === 3 || rarity === 4) {
    return ARTIFACT_FUSION_RULES[rarity];
  }
  return null;
};

export interface ArtifactFusionAvailabilityInput {
  artifact: Pick<Artifact, 'id' | 'name' | 'rarity' | 'isLocked' | 'equippedTo'>;
  reservedIds?: ReadonlySet<string>;
  matchingArtifactCount: number;
  mora: number;
  aetherGems: number;
  hasFuseHandler: boolean;
}

export interface ArtifactFusionAvailability {
  canFuse: boolean;
  blockReason: string;
}

export interface ArtifactFusionRequestInput {
  artifact: Artifact;
  reservedIds?: ReadonlySet<string>;
  fusionArtifacts: Artifact[];
  mora: number;
  aetherGems: number;
  hasFuseHandler: boolean;
  fusedArtifactId: string;
}

export interface ArtifactFusionRequest {
  consumeArtifactIds: string[];
  upgradedArtifact: Artifact;
  costMora: number;
  costGems: number;
}

export const getArtifactFusionAvailability = ({
  artifact,
  reservedIds,
  matchingArtifactCount,
  mora,
  aetherGems,
  hasFuseHandler
}: ArtifactFusionAvailabilityInput): ArtifactFusionAvailability => {
  const rule = getArtifactFusionRule(artifact.rarity);
  if (!rule) {
    return { canFuse: false, blockReason: 'Gold artifacts are already at maximum tier.' };
  }
  if (reservedIds?.has(artifact.id)) {
    return { canFuse: false, blockReason: 'Used in a saved team build. Select another copy.' };
  }
  if (artifact.isLocked) {
    return { canFuse: false, blockReason: 'Unlock this artifact before fusion.' };
  }
  if (artifact.equippedTo) {
    return { canFuse: false, blockReason: 'Unequip this artifact before fusion.' };
  }
  if (matchingArtifactCount < 3) {
    return {
      canFuse: false,
      blockReason: `Need 3 unlocked, unequipped copies of ${artifact.name}.`
    };
  }
  if (mora < rule.moraCost || aetherGems < rule.gemCost) {
    return {
      canFuse: false,
      blockReason: `Requires ${rule.moraCost.toLocaleString()} Mora and ${rule.gemCost.toLocaleString()} Gems.`
    };
  }
  if (!hasFuseHandler) {
    return { canFuse: false, blockReason: 'Artifact fusion is unavailable right now.' };
  }
  return { canFuse: true, blockReason: 'Ready to fuse this artifact part.' };
};

export const isSameArtifactPart = (a: Artifact, b: Artifact) => (
  a.name === b.name &&
  a.set === b.set &&
  a.slot === b.slot &&
  a.rarity === b.rarity
);

export const getEligibleFusionArtifacts = (
  artifacts: Artifact[], baseArtifact: Artifact, reservedIds?: ReadonlySet<string>
) => {
  if (!getArtifactFusionRule(baseArtifact.rarity) || !isAvailableFusionMaterial(baseArtifact, reservedIds)) return [];

  const eligible = artifacts.filter(art =>
    isSameArtifactPart(art, baseArtifact) && isAvailableFusionMaterial(art, reservedIds));
  const selected = eligible.find(art => art.id === baseArtifact.id);
  return selected
    ? [selected, ...eligible.filter(art => art.id !== selected.id).slice(0, 2)]
    : eligible.slice(0, 3);
};

export const createArtifactFusionRequest = ({
  artifact,
  reservedIds,
  fusionArtifacts,
  mora,
  aetherGems,
  hasFuseHandler,
  fusedArtifactId
}: ArtifactFusionRequestInput): ArtifactFusionRequest | null => {
  const rule = getArtifactFusionRule(artifact.rarity);
  const availability = getArtifactFusionAvailability({
    artifact,
    reservedIds,
    matchingArtifactCount: fusionArtifacts.length,
    mora,
    aetherGems,
    hasFuseHandler
  });

  if (!rule || !availability.canFuse || fusionArtifacts.some(art => !isAvailableFusionMaterial(art, reservedIds))) return null;

  return {
    consumeArtifactIds: fusionArtifacts.map(artifactToConsume => artifactToConsume.id),
    upgradedArtifact: createFusedArtifact(artifact, fusedArtifactId),
    costMora: rule.moraCost,
    costGems: rule.gemCost
  };
};

export const createFusedArtifact = (baseArtifact: Artifact, id = `art_fuse_${Date.now()}_${Math.floor(Math.random() * 100000)}`): Artifact => {
  const rule = getArtifactFusionRule(baseArtifact.rarity);
  if (!rule) {
    return {
      ...baseArtifact,
      id,
      isLocked: false,
      equippedTo: undefined
    };
  }

  return {
    id,
    name: baseArtifact.name,
    slot: baseArtifact.slot,
    set: baseArtifact.set,
    rarity: rule.resultRarity,
    isLocked: false,
    equippedTo: undefined
  };
};
