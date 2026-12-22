/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import { PlayableCharacter, Weapon, InventoryItem, ElementType, Artifact, ArtifactSlot, ArtifactSet } from '../types';
import { Hammer, Shield, Sparkles, Coins, Star, StarOff, ArrowUpCircle, BookOpen, Smile, User, Flame, Droplet, Snowflake, Zap, Wind, Leaf, Search, Layers, Lock, Unlock, Trash2, Heart, Clock, Sword } from 'lucide-react';
import { AetheriaAudioEngine } from '../utils/audio';
import SlidingTabMarker from './ui/SlidingTabMarker';
import { LanguageType, t } from '../utils/i18n';
import { ARTIFACT_SETS, ARTIFACT_NAMES, getArtifactMainStat } from '../data/artifacts';
import {
  createArtifactFusionRequest,
  getArtifactFusionAvailability,
  getArtifactFusionRule,
  getEligibleFusionArtifacts
} from '../utils/artifactFusion';
import {
  recommendArtifactsForCharacter
} from '../utils/artifactAutoEquip';
import {
  calculateCharacterBuildStats,
  getUpgradedWeaponStats,
  weaponAttackContribution
} from '../utils/characterBuildStats';
import CharacterRoleBadge from './CharacterRoleBadge';
import ForgeFocusStage from './ForgeFocusStage';
import WeaponForgePanel from './WeaponForgePanel';
import PortraitEffectFrame from './PortraitEffectFrame';
import CharacterProgressionPresentation, { type CharacterProgressionStats } from './CharacterProgressionPresentation';
import ArtifactSetProgress from './artifacts/ArtifactSetProgress';
import ArtifactSlotIcon from './artifacts/ArtifactSlotIcon';
import HeroPortrait from './ui/HeroPortrait';
import { useGameOverlay } from './ui/useGameOverlay';
import { useTitleDialog } from './ui/useTitleDialog';
import {
  getArtifactSetProgress,
  getPrimaryIncompleteSet,
  type ArtifactSetVisualTier,
} from '../utils/artifactSetVisuals';
import {
  getForgeAnimationProfile,
  type ForgeOperationEvent,
  type ForgeOperationResult,
  type ForgeVisualItem,
} from '../utils/forgePresentation';
import { createCharacterProgressionEvent, getCharacterLevelUpCost, type CharacterProgressionEvent } from '../utils/characterProgression';

export { getUpgradedWeaponStats };

const ELEMENTS_LIST: ('all' | ElementType)[] = ['all', 'Pyro', 'Hydro', 'Cryo', 'Electro', 'Anemo', 'Geo', 'Dendro'];

const getElementBadgeIcon = (element: ElementType) => {
  switch (element) {
    case 'Pyro': return <Flame className="w-3.5 h-3.5 text-red-400 shrink-0" />;
    case 'Hydro': return <Droplet className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
    case 'Cryo': return <Snowflake className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    case 'Electro': return <Zap className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
    case 'Anemo': return <Wind className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
    case 'Geo': return <Shield className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    case 'Dendro': return <Leaf className="w-3.5 h-3.5 text-green-400 shrink-0" />;
    default: return null;
  }
};

interface InventoryManagerProps {
  mora: number;
  aetherGems?: number;
  inventoryWeapons: Weapon[];
  inventoryItems: InventoryItem[];
  inventoryArtifacts?: Artifact[];
  characterEquippedArtifacts?: Record<string, Record<string, string>>; // characterId -> { slot -> artifactInstanceId }
  characterLevels: Record<string, number>;
  characterEquippedWeapon: Record<string, string>; // characterId -> weaponUid
  ownedCharacterIds: string[];
  onLevelUpCharacter: (id: string) => void;
  onEquipWeapon: (charId: string, weaponUid: string) => void;
  onEquipArtifact?: (charId: string, slot: ArtifactSlot, artifactId: string | null) => void;
  onUnequipAllArtifacts?: (charId: string) => void;
  onLockArtifact?: (artId: string, lockState: boolean) => void;
  onDeleteArtifact?: (artId: string) => boolean;
  onAwardArtifacts?: (artifacts: Artifact[]) => void;
  fusionReservedIds?: ReadonlySet<string>;
  onFuseArtifacts?: (consumeArtifactIds: string[], upgradedArtifact: Artifact, costMora: number, costGems: number) => ForgeOperationResult;
  onModifyCurrencies: (gemsDiff: number, moraDiff: number) => void;
  onUpgradeWeapon?: (weaponUid: string) => ForgeOperationResult;
  onShowAlert: (msg: string, solution?: string, type?: 'success' | 'error' | 'info') => void;
  onAddItems?: (itemType: 'char_xp' | 'ascension', amount: number) => void;
  characterPortraits?: Record<string, number>;
  devCheatsEnabled?: boolean;
  language?: LanguageType;
  lowGraphics?: boolean;
}

export default function InventoryManager({
  mora,
  aetherGems = 0,
  inventoryWeapons,
  inventoryItems,
  inventoryArtifacts = [],
  characterEquippedArtifacts = {},
  characterLevels,
  characterEquippedWeapon,
  ownedCharacterIds,
  onLevelUpCharacter,
  onEquipWeapon,
  onEquipArtifact,
  onUnequipAllArtifacts,
  onLockArtifact,
  onDeleteArtifact,
  onAwardArtifacts,
  fusionReservedIds,
  onFuseArtifacts,
  onModifyCurrencies,
  onUpgradeWeapon,
  onShowAlert,
  onAddItems,
  characterPortraits = {},
  devCheatsEnabled = false,
  language = 'en',
  lowGraphics = false,
}: InventoryManagerProps) {
  const [selectedCharId, setSelectedCharId] = useState<string>(ownedCharacterIds[0] || 'aurelia');
  const [activeTab, setActiveTab] = useState<'weapons' | 'items' | 'characters' | 'artifacts'>('characters');
  const [salvageConfirmArtifactId, setSalvageConfirmArtifactId] = useState<string | null>(null);
  const [forgeOperation, setForgeOperation] = useState<ForgeOperationEvent | undefined>();
  const [forgeOperationVersion, setForgeOperationVersion] = useState(0);
  const [artifactResonanceActivation, setArtifactResonanceActivation] = useState<2 | 4 | null>(null);
  const artifactResonanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousArtifactTierRef = useRef<Record<string, ArtifactSetVisualTier>>({});

  const [rarityFilter, setRarityFilter] = useState<'all' | 5 | 4 | 3>('all');
  const [elementFilter, setElementFilter] = useState<'all' | ElementType>('all');
  const [showInventoryFilters, setShowInventoryFilters] = useState(false);
  const [showForgeNotes, setShowForgeNotes] = useState(false);
  const [showStatBreakdown, setShowStatBreakdown] = useState(false);
  const [showArtifactFusion, setShowArtifactFusion] = useState(false);
  const [progressionPresentation, setProgressionPresentation] = useState<{
    event: CharacterProgressionEvent;
    before: CharacterProgressionStats;
    after: CharacterProgressionStats;
  } | null>(null);
  
  // Artifact filter states
  const [artSlotFilter, setArtSlotFilter] = useState<'all' | ArtifactSlot>('all');
  const [artSetFilter, setArtSetFilter] = useState<'all' | ArtifactSet>('all');
  const [artRarityFilter, setArtRarityFilter] = useState<'all' | 3 | 4 | 5>('all');
  const [artLockFilter, setArtLockFilter] = useState<'all' | 'locked' | 'unlocked'>('all');
  const [artSearchQuery, setArtSearchQuery] = useState('');
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [selectedWeaponId, setSelectedWeaponId] = useState<string | null>(() => inventoryWeapons[0]?.id || null);
  const [armamentSearchQuery, setArmamentSearchQuery] = useState('');

  const activeForgeFilterCount = (() => {
    switch (activeTab) {
      case 'artifacts':
        return [artSlotFilter, artSetFilter, artRarityFilter].filter(filter => filter !== 'all').length;
      case 'characters':
        return [rarityFilter, elementFilter].filter(filter => filter !== 'all').length;
      case 'weapons':
        return rarityFilter === 'all' ? 0 : 1;
      case 'items':
        return 0;
    }
  })();
  
  // Equipping state on character detail page
  const [activeEquipSlot, setActiveEquipSlot] = useState<ArtifactSlot | null>(null);
  const [artifactEquipSearch, setArtifactEquipSearch] = useState('');

  const [weaponSearchQuery, setWeaponSearchQuery] = useState('');
  const [selectedItemName, setSelectedItemName] = useState<string | null>(() => inventoryItems[0]?.name || null);

  const selectedChar = PLAYABLE_CHARACTERS.find(c => c.id === selectedCharId) || PLAYABLE_CHARACTERS[0];
  const charLevel = characterLevels[selectedChar.id] || 1;

  // Level Up requirement calculation
  // Level 1-50: uses Hero's Wit (char_xp); Level 50-80: uses Myconid Spore Catalyst (ascension)
  const costSpecs = getCharacterLevelUpCost(charLevel);
  const usesWit = charLevel < 50; // true = Hero's Wit, false = Myconid Spore Catalyst
  const xpBooksItem = inventoryItems.find(i => i.type === 'char_xp');
  const catalystItem = inventoryItems.find(i => i.type === 'ascension');
  const availableBooks = xpBooksItem ? xpBooksItem.count : 0;
  const availableCatalyst = catalystItem ? catalystItem.count : 0;
  const availableMaterial = usesWit ? availableBooks : availableCatalyst;
  const materialName = usesWit ? "Hero's Wit" : 'Myconid Spore Catalyst';
  const canLevelUp = charLevel < 80 && mora >= costSpecs.mora && availableMaterial >= costSpecs.materials;

  const handleLevelUpClick = () => {
    if (charLevel >= 80) {
      onShowAlert(
        "Character has reached the absolute maximum level cap of 80!",
        "Level up weapons to match core parameters, deploy separate elemental cohorts, and perfect dodge / block in the Active Arena to defeat high tier slimes!",
        "error"
      );
      return;
    }
    if (mora < costSpecs.mora) {
      onShowAlert(
        "Insufficient Mora! Gold is required to complete Forge activities.",
        devCheatsEnabled
          ? "Defeat more standard monsters / world bosses in the Active Combat Arena to gather Mora, or tap client-side '+100,000 Mora' fast developer helper button!"
          : "Defeat more standard monsters / world bosses in the Active Combat Arena to gather Mora!",
        "error"
      );
      return;
    }
    if (availableMaterial < costSpecs.materials) {
      if (usesWit) {
        onShowAlert(
          "Insufficient Hero's Wit (Character XP Books) materials.",
          "Kill enemies and clear waves in Combat Arena, or complete kill/boss/parry/reaction quests to earn Hero's Wit books!",
          "error"
        );
      } else {
        onShowAlert(
          "Insufficient Myconid Spore Catalyst materials.",
          "Clear rooms in Rogue Ruins to earn Myconid Spore Catalysts! Higher rooms drop more — rooms 7-9 give 4-6, and the Boss room gives 8-12!",
          "error"
        );
      }
      return;
    }

    const nextBuildStats = calculateCharacterBuildStats({
      character: selectedChar,
      level: charLevel + 1,
      equippedWeapon: activeEquippedWeapon,
      equippedArtifacts: equippedArts,
      portraitLevel: pLvl,
    });
    setProgressionPresentation({
      event: createCharacterProgressionEvent(charLevel, charLevel + 1),
      before: {
        hp: buildStats.roleStats.hp,
        atk: buildStats.roleStats.atk,
        def: buildStats.roleStats.def,
      },
      after: {
        hp: nextBuildStats.roleStats.hp,
        atk: nextBuildStats.roleStats.atk,
        def: nextBuildStats.roleStats.def,
      },
    });
    onLevelUpCharacter(selectedChar.id);
    AetheriaAudioEngine.playSkill();
  };

  // Filter weapons compatible with selected characters
  const activeCompatibleWeapons = inventoryWeapons.filter(
    w => w.weaponType === selectedChar.weaponType &&
    (weaponSearchQuery.trim() === '' || w.name.toLowerCase().includes(weaponSearchQuery.toLowerCase()))
  );

  const visibleArmaments = inventoryWeapons.filter(weapon => {
    const matchesRarity = rarityFilter === 'all' || weapon.rarity === rarityFilter;
    const query = armamentSearchQuery.trim().toLowerCase();
    const matchesSearch = query === ''
      || weapon.name.toLowerCase().includes(query)
      || weapon.weaponType.toLowerCase().includes(query);
    return matchesRarity && matchesSearch;
  }).sort((a, b) => {
    if (a.level !== b.level) return b.level - a.level;
    if (a.rarity !== b.rarity) return b.rarity - a.rarity;
    return inventoryWeapons.findIndex(item => item.id === a.id)
      - inventoryWeapons.findIndex(item => item.id === b.id);
  });
  const selectedArmamentWeapon = inventoryWeapons.find(weapon => weapon.id === selectedWeaponId)
    || visibleArmaments[0]
    || inventoryWeapons[0]
    || null;

  const equippedWeaponId = characterEquippedWeapon[selectedChar.id];
  const activeEquippedWeapon = inventoryWeapons.find(w => w.id === equippedWeaponId);
  const pLvl = characterPortraits?.[selectedChar.id] || 0;

  // --- ARTIFACT STATS CALCULATION ---
  const equippedArtifactIds = characterEquippedArtifacts?.[selectedChar.id] || {};
  const equippedArts = Object.entries(equippedArtifactIds)
    .map(([slot, artId]) => inventoryArtifacts.find(a => a.id === artId))
    .filter((a): a is Artifact => !!a);
  const artifactSetProgress = getArtifactSetProgress(equippedArts);
  const suggestedArtifactSet = getPrimaryIncompleteSet(artifactSetProgress);
  const artifactSetTierSignature = artifactSetProgress.map(progress => `${progress.set}:${progress.tier}`).join('|');
  const artifactResonanceAnnouncement = artifactResonanceActivation === 4
    ? '4-Piece Resonance Active'
    : artifactResonanceActivation === 2
      ? '2-Piece Resonance Active'
      : '';

  const buildStats = calculateCharacterBuildStats({
    character: selectedChar,
    level: charLevel,
    equippedWeapon: activeEquippedWeapon,
    equippedArtifacts: equippedArts,
    portraitLevel: pLvl
  });
  const {
    charMultiplier: charMult,
    portraitBuffs: pBuffs,
    setCounts,
    weaponCritRate: bonusCritRate,
    weaponCritDmg: bonusCritDmg,
    weaponAtkPercent,
    weaponHpPercent,
    weaponPhysicalDamagePercent,
    artifactHpPercent: totalArtHpPercent,
    artifactDmgPercent: totalArtDmgPercent,
    artifactCritRate: totalArtCritRate,
    artifactCritDmg: totalArtCritDmg,
    finalWeaponBaseAtk,
    finalHp,
    finalDef,
    finalAtk,
    finalCritRate,
    finalCritDmg,
    finalEnergyRecharge,
    finalElementalMastery,
    finalElementalDamageBonus,
    weaponEnergyRecharge,
    weaponElementalMastery,
    finalCooldownReduction: finalCdReduction,
  } = buildStats;

  const closeProgressionPresentation = useCallback(() => setProgressionPresentation(null), []);

  useEffect(() => {
    if (selectedWeaponId && inventoryWeapons.some(weapon => weapon.id === selectedWeaponId)) return;
    setSelectedWeaponId(inventoryWeapons[0]?.id || null);
  }, [inventoryWeapons, selectedWeaponId]);

  useEffect(() => {
    let activatedTier: 2 | 4 | null = null;
    artifactSetProgress.forEach(progress => {
      const key = `${selectedChar.id}:${progress.set}`;
      const previousTier = previousArtifactTierRef.current[key];
      previousArtifactTierRef.current[key] = progress.tier;
      if (
        previousTier !== undefined
        && (progress.tier === 2 || progress.tier === 4)
        && progress.tier > previousTier
        && progress.tier > (activatedTier || 0)
      ) {
        activatedTier = progress.tier;
      }
    });
    if (!activatedTier) return;

    setArtifactResonanceActivation(activatedTier);
    AetheriaAudioEngine.playArtifactResonance(activatedTier);
    if (artifactResonanceTimerRef.current) clearTimeout(artifactResonanceTimerRef.current);
    artifactResonanceTimerRef.current = setTimeout(() => {
      setArtifactResonanceActivation(null);
      artifactResonanceTimerRef.current = null;
    }, 850);
  }, [artifactSetTierSignature, selectedChar.id]);

  useEffect(() => () => {
    if (artifactResonanceTimerRef.current) clearTimeout(artifactResonanceTimerRef.current);
  }, []);

  useEffect(() => {
    if (!forgeOperation) return undefined;
    const duration = getForgeAnimationProfile(forgeOperation.operation).durationMs;
    const timer = window.setTimeout(() => setForgeOperation(undefined), duration + 180);
    return () => window.clearTimeout(timer);
  }, [forgeOperation]);

  useEffect(() => {
    setForgeOperation(current => {
      if (!current) return current;
      if (activeTab === 'artifacts') {
        return !selectedArtifactId || current.item.id === selectedArtifactId ? current : undefined;
      }
      if (activeTab === 'characters') {
        return activeEquippedWeapon?.id === current.item.id ? current : undefined;
      }
      if (activeTab === 'weapons') {
        return selectedArmamentWeapon?.id === current.item.id ? current : undefined;
      }
      return undefined;
    });
  }, [activeEquippedWeapon?.id, activeTab, selectedArtifactId, selectedArmamentWeapon?.id]);

  const presentForgeResult = (result: ForgeOperationResult | undefined) => {
    if (!result || !result.success) return false;
    setForgeOperation(result.event);
    setForgeOperationVersion(version => version + 1);
    return true;
  };

  const handleAutoEquip = () => {
    if (!onEquipArtifact) return;

    const recommendations = recommendArtifactsForCharacter({
      artifacts: inventoryArtifacts,
      characterId: selectedChar.id,
      role: selectedChar.role
    });
    const changedSets = new Set<string>();
    let equippedCount = 0;

    (['helmet', 'hands', 'leg', 'shoe'] as ArtifactSlot[]).forEach(slot => {
      const bestArt = recommendations[slot];
      if (!bestArt) return;
      const currentArtId = equippedArtifactIds[slot];

      if (bestArt.id !== currentArtId) {
        onEquipArtifact(selectedChar.id, slot, bestArt.id);
        changedSets.add(bestArt.set);
        equippedCount++;
      }
    });

    AetheriaAudioEngine.playClick();

    if (equippedCount > 0) {
      onShowAlert(
        `${selectedChar.name} · ${equippedCount} ${equippedCount === 1 ? 'slot' : 'slots'} updated`,
        Array.from(changedSets).join(' / '),
        "success"
      );
    } else {
      onShowAlert(
        Object.keys(recommendations).length ? "No upgrades available" : "No available artifacts",
        "Auto-Equip leaves other heroes' gear in place.",
        "info"
      );
    }
  };

  const handleUnequipAllArtifacts = () => {
    if (!onUnequipAllArtifacts || equippedArts.length === 0) return;
    onUnequipAllArtifacts(selectedChar.id);
    setActiveEquipSlot(null);
    setArtifactEquipSearch('');
  };

  // Quick sandbox grant
  const handleCheatResources = () => {
    onModifyCurrencies(0, 100000); // Grand Mora topup!
    onShowAlert(
      "Developer Cheat Bypass Activated!",
      "Successfully loaded +100,000 Mora gold into your local save registry.",
      "success"
    );
    AetheriaAudioEngine.playWaveClear();
  };

  const handleCheatHeroWit = () => {
    onAddItems?.('char_xp', 100000);
    onShowAlert(
      "Developer Cheat: Hero's Wit Loaded!",
      "Successfully added +100,000 Hero's Wit (Character XP Boost) books to your inventory.",
      "success"
    );
    AetheriaAudioEngine.playWaveClear();
  };

  const handleCheatMyconid = () => {
    onAddItems?.('ascension', 100000);
    onShowAlert(
      "Developer Cheat: Myconid Spore Catalyst Loaded!",
      "Successfully added +100,000 Myconid Spore Catalyst to your inventory.",
      "success"
    );
    AetheriaAudioEngine.playWaveClear();
  };

  const createRandomLegendaryArtifacts = (count: number): Artifact[] => {
    const slots: ArtifactSlot[] = ['helmet', 'hands', 'leg', 'shoe'];
    const sets: ArtifactSet[] = ['Vanguard', 'Guardian', 'Celestial', 'Chrono'];
    const stamp = Date.now();

    return Array.from({ length: count }, (_, idx) => {
      const set = sets[Math.floor(Math.random() * sets.length)];
      const slot = slots[Math.floor(Math.random() * slots.length)];

      return {
        id: `art_dev_legendary_${stamp}_${idx}_${Math.floor(Math.random() * 100000)}`,
        name: ARTIFACT_NAMES[set][slot],
        slot,
        set,
        rarity: 5,
        isLocked: false
      };
    });
  };

  const handleCheatLegendaryArtifacts = () => {
    const artifacts = createRandomLegendaryArtifacts(10);
    onAwardArtifacts?.(artifacts);
    onShowAlert(
      "Developer Cheat: Legendary Artifacts Loaded!",
      "Added +10 random Gold / Legendary artifacts to the artifact ledger.",
      "success"
    );
    AetheriaAudioEngine.playWaveClear();
  };

  const salvageConfirmArtifact = salvageConfirmArtifactId
    ? inventoryArtifacts.find(a => a.id === salvageConfirmArtifactId)
    : null;
  useGameOverlay(Boolean(salvageConfirmArtifact));
  const salvageDialog = useTitleDialog(Boolean(salvageConfirmArtifact), () => setSalvageConfirmArtifactId(null));

  const salvageConfirmModal = salvageConfirmArtifact ? (
    <div
      ref={salvageDialog}
      className="fixed left-0 top-0 z-[9999] flex h-[100dvh] w-[100dvw] items-center justify-center overflow-y-auto bg-slate-950/85 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artifact-salvage-confirm-title"
      style={{
        minHeight: '100dvh',
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        overscrollBehavior: 'contain',
        touchAction: 'pan-y'
      }}
    >
      <div className="relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-red-500/40 bg-[#0b0f19] p-4 text-center shadow-[0_10px_45px_rgba(239,68,68,0.35)] sm:p-6">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 sm:h-12 sm:w-12">
          <Trash2 className="h-5 w-5 text-red-400 sm:h-6 sm:w-6" />
        </div>
        <div className="mt-3 space-y-2 sm:mt-4">
          <h3 id="artifact-salvage-confirm-title" className="font-display text-sm font-black uppercase tracking-wider text-slate-100 sm:text-md">
            Salvage Artifact?
          </h3>
          <p className="font-mono text-[11px] font-bold uppercase leading-snug text-slate-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] sm:text-xs">
            Permanently remove <span className="font-black text-red-300">{salvageConfirmArtifact.name}</span> from your inventory? This cannot be undone.
          </p>
        </div>

        <div className="mt-4 flex gap-3 sm:mt-5">
          <button
            data-feedback-cue="confirm"
            onClick={() => {
              AetheriaAudioEngine.playClick();
              onDeleteArtifact?.(salvageConfirmArtifact.id);
              setSalvageConfirmArtifactId(null);
            }}
            className="min-h-11 flex-1 cursor-pointer rounded-lg bg-red-700 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-transform hover:bg-red-600 active:scale-95"
          >
            Confirm
          </button>
          <button
            data-dialog-initial-focus
            data-feedback-cue="cancel"
            onClick={() => {
              AetheriaAudioEngine.playClick();
              setSalvageConfirmArtifactId(null);
            }}
            className="min-h-11 flex-1 cursor-pointer rounded-lg border border-white/15 bg-slate-800 py-2.5 text-xs font-black uppercase tracking-wider text-slate-200 transition-transform hover:bg-slate-700 active:scale-95"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="menu-sheet forge-sheet bg-[#0b0f19]/85 border border-white/10 rounded-xl overflow-hidden h-full flex flex-col min-h-[600px] shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-md" id="inv_main_frame">
      <div className="section-mast">
        <h2><Hammer /> Forge</h2>
        {/* Currency summary & triggers */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="bg-black/30 border border-white/10 px-4 py-2 rounded-lg flex items-center gap-2.5">
            <Coins className="w-4 h-4 text-[#fbbf24]" />
            <span className="text-xs text-slate-400 font-mono uppercase">Mora</span>
            <span className="text-sm font-black text-amber-400 font-mono">{mora.toLocaleString()}</span>
          </div>

          {devCheatsEnabled && (
            <button
              type="button"
              onClick={handleCheatResources}
              className="bg-black/55 hover:bg-black/85 text-slate-200 border border-white/10 text-xs font-black uppercase tracking-wider px-4 py-2.5 rounded-lg transition-all active:scale-95 cursor-pointer shadow-sm hover:border-amber-500/30"
            >
              +100,000 Mora
            </button>
          )}
        </div>
      </div>

      {/* Main split dashboard pane */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-3 lg:gap-5 p-3 lg:p-5">
        
        {/* Left column selection list (Roster and Filters) */}
        <div className="bg-[#060811]/45 border border-white/10 rounded-xl p-2 lg:p-4 space-y-3 flex flex-col justify-between min-w-0">
          <div className="space-y-3">
            <div className="menu-tab-rail w-full grid grid-cols-2 min-[500px]:grid-cols-4 lg:grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/45 p-1">
              <SlidingTabMarker selection={activeTab} />
              <button
                aria-pressed={activeTab === 'characters'}
                onClick={() => {
                  setActiveTab('characters');
                  AetheriaAudioEngine.playClick();
                }}
                className={`w-full rounded-md px-2 py-2.5 text-center text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer sm:text-[10px] ${
                  activeTab === 'characters' ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Roster
              </button>
              <button
                aria-pressed={activeTab === 'weapons'}
                onClick={() => {
                  setActiveTab('weapons');
                  AetheriaAudioEngine.playClick();
                }}
                className={`w-full rounded-md px-2 py-2.5 text-center text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer sm:text-[10px] ${
                  activeTab === 'weapons' ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Armaments
              </button>
              <button
                aria-pressed={activeTab === 'artifacts'}
                onClick={() => {
                  setActiveTab('artifacts');
                  AetheriaAudioEngine.playClick();
                }}
                className={`w-full rounded-md px-2 py-2.5 text-center text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer sm:text-[10px] ${
                  activeTab === 'artifacts' ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Artifacts
              </button>
              <button
                aria-pressed={activeTab === 'items'}
                onClick={() => {
                  setActiveTab('items');
                  AetheriaAudioEngine.playClick();
                }}
                className={`w-full rounded-md px-2 py-2.5 text-center text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer sm:text-[10px] ${
                  activeTab === 'items' ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Augments
              </button>
            </div>

            {activeTab !== 'items' && (
              <>
                <button
                  type="button"
                  aria-label="Filters"
                  aria-expanded={showInventoryFilters}
                  aria-controls="forge-filter-panel"
                  aria-describedby="forge-filter-status"
                  onClick={() => setShowInventoryFilters((visible) => !visible)}
                  className="w-full bg-black/35 border border-white/5 hover:border-white/15 text-slate-300 px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer"
                >
                  <span>Filters</span>
                  {activeForgeFilterCount > 0 && (
                    <span className="ml-2 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-amber-300">{activeForgeFilterCount}</span>
                  )}
                </button>
                <span id="forge-filter-status" className="sr-only">
                  {activeForgeFilterCount === 0 ? 'No active filters' : `${activeForgeFilterCount} active filters`}
                </span>

            {/* Artifact search and developer actions remain immediately available. */}
            {activeTab === 'artifacts' && (
              <div className="space-y-3 bg-black/35 p-3 rounded-lg border border-white/5">
                {devCheatsEnabled && (
                  <button
                    type="button"
                    onClick={handleCheatLegendaryArtifacts}
                    className="w-full bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase tracking-wider px-3 py-2 rounded-lg transition-all active:scale-95 cursor-pointer shadow-sm flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    +10 Random Legendary Artifacts
                  </button>
                )}

                {/* Search box */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={artSearchQuery}
                    onChange={(e) => setArtSearchQuery(e.target.value)}
                    placeholder="Search artifact name..."
                    className="w-full bg-slate-900/60 border border-white/10 hover:border-white/20 focus:border-amber-400 rounded-lg pl-8 pr-2 py-1 text-[10px] text-slate-200 placeholder-slate-500 focus:outline-none transition-all uppercase tracking-wide font-mono font-bold"
                  />
                </div>

              </div>
            )}

            {activeTab === 'weapons' && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={armamentSearchQuery}
                  onChange={(event) => setArmamentSearchQuery(event.target.value)}
                  placeholder="Search all armaments..."
                  className="w-full rounded-lg border border-white/10 bg-slate-900/60 py-2 pl-9 pr-10 text-[10px] font-bold uppercase tracking-wide text-slate-200 placeholder-slate-500 transition-all hover:border-white/20 focus:border-indigo-400 focus:outline-none"
                />
                {armamentSearchQuery && (
                  <button
                    type="button"
                    aria-label="Clear armament search"
                    onClick={() => setArmamentSearchQuery('')}
                    className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-white"
                  >
                    X
                  </button>
                )}
              </div>
            )}

                {showInventoryFilters && (
                  <div id="forge-filter-panel" className="space-y-3">
                {activeTab === 'artifacts' && (
                  <div className="space-y-3 bg-black/35 p-3 rounded-lg border border-white/5">
                    {/* Slot Filter */}
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">Slot:</span>
                  <div className="flex flex-wrap gap-1">
                    {(['all', 'helmet', 'hands', 'leg', 'shoe'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          setArtSlotFilter(s);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`px-2 py-1 text-[9px] font-bold rounded uppercase tracking-wider transition-all ${
                          artSlotFilter === s ? 'bg-amber-400 text-slate-950 font-black' : 'bg-black/40 text-slate-400 hover:text-slate-200 border border-white/5'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Set Filter */}
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">Set:</span>
                  <div className="flex flex-wrap gap-1">
                    {(['all', 'Vanguard', 'Guardian', 'Celestial', 'Chrono'] as const).map((setOpt) => (
                      <button
                        key={setOpt}
                        onClick={() => {
                          setArtSetFilter(setOpt);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`px-2 py-1 text-[9px] font-bold rounded uppercase tracking-wider transition-all ${
                          artSetFilter === setOpt ? 'bg-amber-400 text-slate-950 font-black' : 'bg-black/40 text-slate-400 hover:text-slate-200 border border-white/5'
                        }`}
                      >
                        {setOpt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rarity Filter */}
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">Rarity:</span>
                  <div className="flex gap-1.5">
                    {(['all', 5, 4, 3] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          setArtRarityFilter(r);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`flex-1 text-center py-1 text-[9px] font-black rounded uppercase tracking-wider transition-all ${
                          artRarityFilter === r ? 'bg-amber-400 text-slate-950 font-black' : 'bg-black/40 text-slate-400 hover:text-slate-200 border border-white/5'
                        }`}
                      >
                        {r === 'all' ? 'All' : r === 5 ? 'Legendary' : r === 4 ? 'Rare' : 'Common'}
                      </button>
                    ))}
                  </div>
                </div>
                  </div>
                )}

            {/* Premium Rarity Filter Controls Row */}
            {showInventoryFilters && (activeTab === 'characters' || activeTab === 'weapons') && (
              <div className="flex flex-col gap-2 bg-black/35 p-3 rounded-lg border border-white/5">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest pl-1">Rarity Rating:</span>
                <div className="flex gap-1.5">
                  {(['all', 5, 4, 3] as const).map((r) => {
                    const isSelected = rarityFilter === r;
                    return (
                      <button
                        key={r}
                        onClick={() => {
                          setRarityFilter(r);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`flex-1 text-center py-2 text-xs font-black rounded uppercase tracking-wider cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950 font-black'
                            : 'bg-black/40 text-slate-400 hover:text-slate-200 border border-white/5'
                        }`}
                      >
                        {r === 'all' ? 'ALL' : `${r}★`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Element Filter Controls Block */}
            {showInventoryFilters && (activeTab === 'characters') && (
              <div className="flex flex-col gap-2 bg-black/35 p-3 rounded-lg border border-white/5">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest pl-1">Element Attunement:</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {ELEMENTS_LIST.map((el) => {
                    const isSelected = elementFilter === el;
                    const colorClass = isSelected
                      ? 'bg-indigo-500 text-slate-950 font-black border-indigo-400/30'
                      : 'bg-black/40 text-slate-300 hover:bg-black/70 border-white/5';
                    
                    return (
                      <button
                        key={el}
                        onClick={() => {
                          setElementFilter(el);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`px-2.5 py-2 rounded text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all border ${colorClass}`}
                      >
                        {el === 'all' ? (
                          <span className={`${isSelected ? 'text-slate-950 font-black' : 'text-slate-300 font-bold'}`}>ALL ELEMENTS</span>
                        ) : (
                          <>
                            {getElementBadgeIcon(el)}
                            <span className={isSelected ? 'text-slate-950 font-black' : 'text-slate-200'}>{el}</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
                  </div>
                )}
                  </div>
                )}
              </>
            )}

            {activeTab === 'characters' && (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {(() => {
                  const visibleChars = PLAYABLE_CHARACTERS.filter(c => {
                    const isOwned = ownedCharacterIds.includes(c.id);
                    const matchesFilter = rarityFilter === 'all' || c.rarity === rarityFilter;
                    const matchesElement = elementFilter === 'all' || c.element === elementFilter;
                    return isOwned && matchesFilter && matchesElement;
                  }).sort((a, b) => {
                    const levelA = characterLevels[a.id] || 1;
                    const levelB = characterLevels[b.id] || 1;
                    if (levelA !== levelB) {
                      return levelB - levelA; // Leveled up characters first
                    }
                    if (a.rarity !== b.rarity) {
                      return b.rarity - a.rarity; // Higher rarity next
                    }
                    // Maintain original database order
                    const idxA = PLAYABLE_CHARACTERS.findIndex(c => c.id === a.id);
                    const idxB = PLAYABLE_CHARACTERS.findIndex(c => c.id === b.id);
                    return idxA - idxB;
                  });

                  if (visibleChars.length === 0) {
                    return (
                      <div className="text-center py-16 text-slate-500 text-sm italic font-mono uppercase">
                        {ownedCharacterIds.length === 0 
                          ? 'No heroes summoned yet. Visit Celestial Summons!' 
                          : `No matching ${rarityFilter === 'all' ? '' : rarityFilter + '★'} ${elementFilter === 'all' ? '' : elementFilter} heroes found.`}
                      </div>
                    );
                  }

                  return visibleChars.map(c => {
                    const level = characterLevels[c.id] || 1;
                    const isSelected = selectedCharId === c.id;

                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCharId(c.id);
                          setActiveEquipSlot(null);
                          setArtifactEquipSearch('');
                          AetheriaAudioEngine.playClick();
                          setWeaponSearchQuery(''); // Reset search for smoothness
                        }}
                        aria-pressed={isSelected}
                        className={`forge-hero w-full text-left p-4 rounded-xl border flex items-center justify-between transition-all cursor-pointer relative overflow-hidden ${
                          isSelected
                            ? 'bg-[#0e1628] border-indigo-500/50 text-slate-100 shadow-[0_0_15px_rgba(99,102,241,0.15)]'
                            : 'bg-black/25 border-white/5 text-slate-400 hover:border-white/10'
                        }`}
                      >
                        {/* Left highlights glow bar for active profile selection */}
                        {isSelected && (
                          <div className="absolute top-0 bottom-0 left-0 w-1 bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
                        )}

                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <PortraitEffectFrame
                            characterId={c.id}
                            element={c.element}
                            unlockedPortraits={characterPortraits}
                            className={`w-11 h-11 rounded-lg flex items-center justify-center text-slate-950 font-black text-base shrink-0 ${c.avatarPlaceholder}`}
                          >
                            <HeroPortrait hero={c} />
                          </PortraitEffectFrame>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-sm uppercase tracking-tight text-white break-words font-display">
                                {c.name}
                              </span>
                              <CharacterRoleBadge role={c.role} compact />
                              <div className="flex shrink-0 gap-0.5">
                                {Array.from({ length: c.rarity }).map((_, i) => (
                                  <Star key={i} className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                                ))}
                              </div>
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono uppercase mt-1 flex items-center gap-1 truncate">
                              {getElementBadgeIcon(c.element)}
                              <span className="truncate">{c.element} • {c.weaponType} Specialist</span>
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-black font-mono text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded uppercase border border-amber-400/20 shrink-0">LV.{level}</span>
                      </button>
                    );
                  });
                })()}
              </div>
            )}

            {activeTab === 'weapons' && (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {visibleArmaments.length === 0 ? (
                  <div className="py-16 text-center font-mono text-sm uppercase text-slate-500">
                    {inventoryWeapons.length === 0 ? 'No forged weapons available.' : 'No armaments match these filters.'}
                  </div>
                ) : visibleArmaments.map((w) => {
                  const isSelected = selectedArmamentWeapon?.id === w.id;
                  const ownerEntry = Object.entries(characterEquippedWeapon).find(([, weaponId]) => weaponId === w.id);
                  const ownerName = ownerEntry
                    ? PLAYABLE_CHARACTERS.find(character => character.id === ownerEntry[0])?.name
                    : null;

                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWeaponId(w.id)}
                      data-armament-selected={isSelected ? 'true' : undefined}
                      className={`w-full min-w-0 rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? 'border-indigo-400/70 bg-indigo-500/10 shadow-[0_0_18px_rgba(99,102,241,0.12)]'
                          : 'border-white/5 bg-black/20 hover:border-white/15 hover:bg-black/35'
                      }`}
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-black uppercase text-slate-100" title={w.name}>{w.name}</span>
                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            <span className="inline-flex shrink-0 gap-0.5 text-amber-400">
                              {Array.from({ length: w.rarity }).map((_, index) => (
                                <Star key={index} className="h-2.5 w-2.5 fill-current" />
                              ))}
                            </span>
                            <span>{w.weaponType}</span>
                            {ownerName && <span className="truncate text-cyan-300">Used by {ownerName}</span>}
                          </div>
                        </div>
                        <span className={`shrink-0 rounded border px-2 py-1 font-mono text-[9px] font-black uppercase ${
                          isSelected
                            ? 'border-indigo-400/30 bg-indigo-400/15 text-indigo-200'
                            : 'border-white/10 bg-black/30 text-amber-300'
                        }`}>Lv. {w.level}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'items' && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 max-h-[500px] overflow-y-auto pr-1">
                {inventoryItems.map((item, idx) => {
                  const isSelected = selectedItemName === item.name;
                  // Display icon based on item
                  let itemEmoji = '📦';
                  if (item.id === 'wit_exp') itemEmoji = '🧪';
                  if (item.id === 'ore_exp') itemEmoji = '💎';
                  
                  // Rarity color borders
                  const rarityBorders = [
                    'border-white/5',
                    'border-white/10',
                    'border-emerald-500/20',
                    'border-blue-500/20',
                    'border-purple-500/30 bg-purple-950/10',
                    'border-amber-500/30 bg-amber-950/10'
                  ];
                  const rarityClass = rarityBorders[item.rarity] || 'border-white/5';
                  
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedItemName(item.name);
                        AetheriaAudioEngine.playClick();
                      }}
                      className={`aspect-square rounded-xl border flex flex-col items-center justify-center relative cursor-pointer group transition-all duration-155 ${rarityClass} ${
                        isSelected 
                          ? 'ring-2 ring-indigo-400 bg-slate-900 border-indigo-400 shadow-md shadow-indigo-500/10' 
                          : 'bg-black/20 hover:bg-black/35 hover:border-white/10'
                      }`}
                    >
                      <span className="text-2xl filter drop-shadow group-hover:scale-110 transition-transform">{itemEmoji}</span>
                      <span className="absolute bottom-1 right-1.5 bg-black/80 px-1 py-0.5 rounded text-[8px] font-mono font-black text-slate-300">
                        x{item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'artifacts' && (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {(() => {
                  const filteredArtifacts = inventoryArtifacts.filter(art => {
                    const matchesSearch = art.name.toLowerCase().includes(artSearchQuery.toLowerCase()) ||
                      art.set.toLowerCase().includes(artSearchQuery.toLowerCase());
                    const matchesSlot = artSlotFilter === 'all' || art.slot === artSlotFilter;
                    const matchesSet = artSetFilter === 'all' || art.set === artSetFilter;
                    const matchesRarity = artRarityFilter === 'all' || art.rarity === artRarityFilter;
                    return matchesSearch && matchesSlot && matchesSet && matchesRarity;
                  }).sort((a, b) => {
                    if (a.rarity !== b.rarity) {
                      return b.rarity - a.rarity; // Gold first, then purple, then blue
                    }
                    const slotOrder = { helmet: 0, hands: 1, leg: 2, shoe: 3 };
                    if (slotOrder[a.slot] !== slotOrder[b.slot]) {
                      return slotOrder[a.slot] - slotOrder[b.slot];
                    }
                    return a.name.localeCompare(b.name);
                  });

                  if (filteredArtifacts.length === 0) {
                    return (
                      <div className="text-center py-16 text-slate-500 text-sm italic font-mono uppercase">
                        No artifacts matching criteria found.
                      </div>
                    );
                  }

                  return filteredArtifacts.map((art) => {
                    const isSelected = selectedArtifactId === art.id;
                    const mainStat = getArtifactMainStat(art.slot, art.rarity);
                    
                    return (
                      <button
                        key={art.id}
                        onClick={() => {
                          setSelectedArtifactId(art.id);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex items-center justify-between ${
                          isSelected
                            ? 'bg-[#0e1628] border-indigo-500/50 text-slate-100 shadow-[0_0_15px_rgba(99,102,241,0.15)]'
                            : 'bg-black/25 border-white/5 text-slate-400 hover:border-white/10'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-0 bottom-0 left-0 w-1 bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
                        )}

                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Rarity box */}
                          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 font-black text-xs ${
                            art.rarity === 5 ? 'bg-gradient-to-tr from-amber-600 to-amber-300 text-slate-950 font-black' :
                            art.rarity === 4 ? 'bg-gradient-to-tr from-purple-600 to-purple-400 text-white' :
                            'bg-gradient-to-tr from-blue-600 to-blue-400 text-white'
                          }`}>
                            <ArtifactSlotIcon slot={art.slot} className="h-5 w-5" strokeWidth={1.9} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-xs uppercase tracking-tight text-white truncate max-w-[150px] font-display">
                                {art.name}
                              </span>
                              {art.isLocked && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                            </div>
                            <div className="text-[9px] text-slate-400 font-mono uppercase mt-0.5 flex items-center gap-1 truncate">
                              <span>{art.set} • {mainStat.display}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                          {art.equippedTo ? (
                            <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded font-black uppercase font-mono">
                              Equipped
                            </span>
                          ) : (
                            <span className="text-[8px] bg-slate-800 text-slate-500 border border-slate-900 px-1.5 py-0.5 rounded font-black uppercase font-mono">
                              Inventory
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            )}
          </div>
        </div>

        {/* Right Columns (2 columns) display detail of selected character */}
        <div className="forge-detail-container lg:col-span-2 bg-[#060811]/60 border border-white/10 p-6 rounded-xl flex flex-col justify-between shadow-[0_0_25px_rgba(99,102,241,0.06)]">
          {activeTab === 'items' ? (
            // AUGMENT DETAIL AND DESCRIPTION CONTENT
            <div className="space-y-6 flex-1 flex flex-col justify-start">
              {(() => {
                const selectedItem = inventoryItems.find(item => item.name === selectedItemName) || inventoryItems[0];
                if (!selectedItem) {
                  return (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
                      <span className="text-5xl">📦</span>
                      <h3 className="text-base font-black text-slate-400 uppercase tracking-widest font-mono">No Items Available</h3>
                    </div>
                  );
                }
                
                let itemEmoji = '📦';
                if (selectedItem.id === 'wit_exp') itemEmoji = '🧪';
                if (selectedItem.id === 'ore_exp') itemEmoji = '💎';
                
                // Rarity text color
                const rarityColors = [
                  'text-slate-400',
                  'text-slate-300',
                  'text-emerald-400',
                  'text-blue-400',
                  'text-purple-400',
                  'text-amber-400'
                ];
                const rarityText = rarityColors[selectedItem.rarity] || 'text-slate-400';
                
                const rarityLabel = 
                  selectedItem.rarity === 5 ? 'Legendary' :
                  selectedItem.rarity === 4 ? 'Epic' :
                  selectedItem.rarity === 3 ? 'Rare' : 'Common';
                
                return (
                  <div className="space-y-6 animate-fade-in">
                    <div className="flex items-center gap-4 border-b border-white/15 pb-4">
                      <div className="w-16 h-16 rounded-xl bg-black/40 border border-white/15 flex items-center justify-center text-4xl shadow-md shrink-0">
                        {itemEmoji}
                      </div>
                      <div>
                        <h3 className="text-xl font-black text-slate-100 uppercase tracking-wide font-display">{selectedItem.name}</h3>
                        <div className="text-xs text-slate-300 flex items-center gap-2.5 mt-1 font-mono uppercase">
                          <span className={`font-extrabold ${rarityText}`}>{rarityLabel} Augment</span>
                          <span>•</span>
                          <span className="text-indigo-400 font-black">Quantity: x{selectedItem.count}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="bg-black/30 border border-white/10 p-5 rounded-xl space-y-3">
                      <h4 className="text-xs font-black text-slate-300 uppercase tracking-widest font-mono">Augment Description & Effect</h4>
                      <p className="text-sm text-slate-300 leading-relaxed font-sans select-text">
                        {selectedItem.desc}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white/5 border border-white/10 p-4 rounded-lg space-y-1">
                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block font-mono">Acquisition Source</span>
                        <span className="text-xs text-slate-300 font-bold block">Obtained from Combat Arena waves and quest milestones.</span>
                      </div>
                      <div className="bg-white/5 border border-white/10 p-4 rounded-lg space-y-1">
                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block font-mono">Utility Guide</span>
                        <span className="text-xs text-slate-300 font-bold block">Apply under the Roster panel to upgrade active heroes.</span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : activeTab === 'artifacts' ? (
            // ARTIFACT DETAIL AND MANAGEMENT CONTENT
            <div className="space-y-4 flex-1 flex flex-col">
              {(() => {
                const activeArt = inventoryArtifacts.find(a => a.id === selectedArtifactId) || (inventoryArtifacts.length > 0 ? inventoryArtifacts[0] : null);
                if (!activeArt) {
                  return (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
                      <Layers className="w-12 h-12 text-slate-400 animate-pulse" />
                      <h3 className="text-base font-black text-slate-400 uppercase tracking-widest font-mono">No Artifacts Available</h3>
                      <p className="text-xs text-slate-500 max-w-xs font-mono lowercase">
                        grind waves in **artifact grind** mode inside the combat arena to secure random helmet, hands, leg, and shoe artifact drops!
                      </p>
                    </div>
                  );
                }

                const mainStat = getArtifactMainStat(activeArt.slot, activeArt.rarity);
                const setInfo = ARTIFACT_SETS[activeArt.set];
                const equippedCharName = activeArt.equippedTo 
                  ? PLAYABLE_CHARACTERS.find(c => c.id === activeArt.equippedTo)?.name || activeArt.equippedTo 
                  : null;
                const fusionRule = getArtifactFusionRule(activeArt.rarity);
                const fusionArtifacts = getEligibleFusionArtifacts(inventoryArtifacts, activeArt, fusionReservedIds);
                const fusionAvailability = getArtifactFusionAvailability({
                  artifact: activeArt,
                  reservedIds: fusionReservedIds,
                  matchingArtifactCount: fusionArtifacts.length,
                  mora,
                  aetherGems,
                  hasFuseHandler: !!onFuseArtifacts
                });
                const canFuseArtifact = fusionAvailability.canFuse;
                const fusionBlockReason = fusionAvailability.blockReason;
                const activeArtifactVisual: ForgeVisualItem = {
                  kind: 'artifact',
                  id: activeArt.id,
                  name: activeArt.name,
                  rarity: activeArt.rarity,
                  level: 1,
                  primaryStat: mainStat.display,
                  slot: activeArt.slot,
                };

                return (
                  <div className="forge-presentation-layout flex-1" data-forge-layout="artifact">
                    <div className="forge-focus-shell" key={`artifact-${activeArt.id}-${forgeOperationVersion}`}>
                      <ForgeFocusStage
                        item={activeArtifactVisual}
                        operation={forgeOperation?.item.kind === 'artifact' && forgeOperation.item.id === activeArt.id ? forgeOperation : undefined}
                        lowGraphics={lowGraphics}
                      />
                    </div>
                    <div className="forge-action-shell artifact-detail-panel space-y-3" data-artifact-detail-panel>
                      <div className="space-y-3">
                      {/* Header: Artifact detail profile */}
                      <div className="artifact-detail-header flex min-w-0 items-center gap-3 border-b border-white/10 pb-3">
                        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg shadow-[0_0_18px_rgba(0,0,0,0.55)] ring-1 ring-white/15 ${
                          activeArt.rarity === 5 ? 'bg-gradient-to-tr from-amber-600 to-amber-300 text-slate-950 font-black' :
                          activeArt.rarity === 4 ? 'bg-gradient-to-tr from-purple-600 to-purple-400 text-white' :
                          'bg-gradient-to-tr from-blue-600 to-blue-400 text-white'
                        }`}>
                          <ArtifactSlotIcon slot={activeArt.slot} className="h-7 w-7" strokeWidth={1.9} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">Artifact Profile</span>
                          <h3 className="mt-0.5 break-words text-sm font-black uppercase leading-tight tracking-wide text-slate-100 sm:text-base">{activeArt.name}</h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            <span className={`font-extrabold px-2.5 py-0.5 border rounded ${
                              activeArt.rarity === 5 ? 'text-amber-400 bg-amber-400/10 border-amber-400/20' :
                              activeArt.rarity === 4 ? 'text-purple-400 bg-purple-400/10 border-purple-400/20' :
                              'text-blue-400 bg-blue-400/10 border-blue-400/20'
                            }`}>
                              {activeArt.rarity === 5 ? 'Gold (Legendary)' : activeArt.rarity === 4 ? 'Purple (Rare)' : 'Blue (Common)'}
                            </span>
                            <span className="text-slate-400 font-bold uppercase tracking-wider">{activeArt.slot} slot</span>
                          </div>
                        </div>
                      </div>

                      {/* Stats card */}
                      <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {/* Main Stat Card */}
                        <div className="relative min-w-0 overflow-hidden rounded-lg border border-white/10 bg-black/45 p-3 pl-4">
                          <div className="absolute inset-y-0 left-0 w-1 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]" />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest font-mono">Main Stat</span>
                          <div className="mt-2 flex min-w-0 items-end justify-between gap-2">
                            <span className="min-w-0 truncate text-[11px] font-extrabold uppercase text-slate-200">{mainStat.name}</span>
                            <span className="shrink-0 whitespace-nowrap font-mono text-base font-black text-amber-400">{mainStat.display}</span>
                          </div>
                        </div>

                        {/* Equipment Status Card */}
                        <div className="relative min-w-0 overflow-hidden rounded-lg border border-white/10 bg-black/45 p-3 pl-4" data-artifact-status>
                          <div className="absolute inset-y-0 left-0 w-1 bg-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.7)]" />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest font-mono">Equipment</span>
                          <div className="mt-2 min-w-0">
                            <span className={`block break-words text-[11px] font-black uppercase leading-4 ${equippedCharName ? 'text-indigo-300' : 'text-slate-400'}`}>
                              {equippedCharName ? `Equipped by ${equippedCharName}` : 'In Inventory'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Set bonuses details */}
                      <div className="rounded-lg border border-white/10 bg-black/30 p-3 space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-amber-400" />
                          <span>Set Bonus</span>
                          <span className="text-slate-500">{setInfo.name}</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="bg-white/5 border border-white/10 p-3 rounded-lg">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block font-mono">2-Piece Effect</span>
                            <span className="text-xs text-slate-200 font-bold block mt-1">{setInfo.desc2pc}</span>
                          </div>
                          <div className="bg-white/5 border border-white/10 p-3 rounded-lg">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block font-mono">4-Piece Effect</span>
                            <span className="text-xs text-amber-300 font-extrabold block mt-1">{setInfo.desc4pc}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions (Lock/Unlock and Delete/Salvage) */}
                    <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2" data-artifact-actions>
                      {/* Lock Button */}
                      <button
                        onClick={() => {
                          onLockArtifact && onLockArtifact(activeArt.id, !activeArt.isLocked);
                          AetheriaAudioEngine.playClick();
                        }}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/45 px-3 py-3 text-center text-xs font-black uppercase tracking-wider text-slate-200 transition-all hover:bg-black/75 active:scale-[0.98] cursor-pointer"
                      >
                        {activeArt.isLocked ? (
                          <>
                            <Unlock className="w-4 h-4 text-amber-400" />
                            <span>Unlock Artifact</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4 text-slate-400" />
                            <span>Lock Artifact</span>
                          </>
                        )}
                      </button>

                      {/* Delete Button */}
                      <button
                        onClick={() => {
                          if (activeArt.isLocked) {
                            onShowAlert("Artifact is Locked!", "Please unlock the artifact first in order to delete or salvage it.", "error");
                            return;
                          }
                          if (activeArt.equippedTo) {
                            onShowAlert("Artifact is Equipped!", "Please unequip this artifact from " + equippedCharName + " before deleting it.", "error");
                            return;
                          }
                          if (fusionReservedIds?.has(activeArt.id)) {
                            onShowAlert('Saved team artifact', 'Remove this artifact from your saved team builds before salvaging it.', 'error');
                            return;
                          }
                          setSalvageConfirmArtifactId(activeArt.id);
                        }}
                        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border px-3 py-3 text-center text-xs font-black uppercase tracking-wider transition-all active:scale-[0.98] cursor-pointer ${
                          activeArt.isLocked || activeArt.equippedTo || fusionReservedIds?.has(activeArt.id)
                            ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed'
                            : 'bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Salvage / Delete</span>
                      </button>
                    </div>

                    {/* Artifact Fusion */}
                    <div className="rounded-lg border border-amber-400/15 bg-black/30 p-3.5 space-y-2.5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h4 className="text-xs font-black text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4" />
                            Artifact Fusion
                          </h4>
                          <p className="text-[10px] text-slate-400 font-mono uppercase mt-1">
                            {canFuseArtifact ? 'Ready to fuse.' : fusionBlockReason}
                          </p>
                        </div>
                        {fusionRule && (
                          <div className="text-[10px] font-black font-mono uppercase text-right">
                            <span className="text-blue-300">{fusionRule.inputLabel}</span>
                            <span className="text-slate-500 px-1.5">→</span>
                            <span className={fusionRule.resultRarity === 5 ? 'text-amber-300' : 'text-purple-300'}>
                              {fusionRule.outputLabel}
                            </span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-label="Fusion Details"
                        aria-expanded={showArtifactFusion}
                        aria-controls="artifact-fusion-panel"
                        onClick={() => setShowArtifactFusion((visible) => !visible)}
                        className="inline-flex min-h-10 items-center px-3 py-2 text-xs font-black uppercase tracking-wider text-amber-300 transition-colors hover:text-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                      >
                        {showArtifactFusion ? 'Hide Fusion Details' : 'Fusion Details'}
                      </button>

                      {showArtifactFusion && (
                        <section id="artifact-fusion-panel" aria-label="Artifact Fusion Details" className="space-y-3 border-t border-amber-400/15 pt-3">
                          <p className="text-[10px] text-slate-400 font-mono uppercase">Match name, set, slot, and tier. Saved team gear is excluded.</p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="bg-white/5 border border-white/10 rounded-lg p-2">
                              <span className="block text-[8px] text-slate-500 font-black uppercase tracking-wider">Matching Copies</span>
                              <span className={`block text-sm font-black font-mono ${fusionArtifacts.length >= 3 ? 'text-emerald-300' : 'text-rose-300'}`}>
                                {fusionArtifacts.length}/3
                              </span>
                            </div>
                            <div className="bg-white/5 border border-white/10 rounded-lg p-2">
                              <span className="block text-[8px] text-slate-500 font-black uppercase tracking-wider">Mora Cost</span>
                              <span className={`block text-sm font-black font-mono ${fusionRule && mora >= fusionRule.moraCost ? 'text-amber-300' : 'text-rose-300'}`}>
                                {fusionRule ? fusionRule.moraCost.toLocaleString() : 'MAX'}
                              </span>
                            </div>
                            <div className="bg-white/5 border border-white/10 rounded-lg p-2">
                              <span className="block text-[8px] text-slate-500 font-black uppercase tracking-wider">Gem Cost</span>
                              <span className={`block text-sm font-black font-mono ${fusionRule && aetherGems >= fusionRule.gemCost ? 'text-sky-300' : 'text-rose-300'}`}>
                                {fusionRule ? fusionRule.gemCost.toLocaleString() : 'MAX'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canFuseArtifact}
                            onClick={() => {
                              if (!fusionRule || !canFuseArtifact) {
                                onShowAlert("Artifact Fusion Not Ready!", fusionBlockReason, "error");
                                return;
                              }
                              const fusionRequest = createArtifactFusionRequest({
                                artifact: activeArt,
                                reservedIds: fusionReservedIds,
                                fusionArtifacts,
                                mora,
                                aetherGems,
                                hasFuseHandler: !!onFuseArtifacts,
                                fusedArtifactId: `art_fuse_${Date.now()}_${Math.floor(Math.random() * 100000)}`
                              });
                              if (!fusionRequest) {
                                onShowAlert("Artifact Fusion Not Ready!", fusionBlockReason, "error");
                                return;
                              }
                              const result = onFuseArtifacts?.(
                                fusionRequest.consumeArtifactIds,
                                fusionRequest.upgradedArtifact,
                                fusionRequest.costMora,
                                fusionRequest.costGems
                              );
                              if (presentForgeResult(result)) {
                                setSelectedArtifactId(fusionRequest.upgradedArtifact.id);
                              }
                            }}
                            className={`w-full font-black text-xs uppercase tracking-widest px-6 py-3 rounded-lg flex items-center justify-center gap-2 transition-all active:scale-95 border ${
                              canFuseArtifact
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300/40 cursor-pointer shadow-[0_0_18px_rgba(251,191,36,0.22)]'
                                : 'bg-slate-900/80 text-slate-500 border-white/5 cursor-not-allowed'
                            }`}
                          >
                            <Sparkles className="w-4 h-4" />
                            {fusionRule ? `Fuse to ${fusionRule.resultRarity === 5 ? 'Gold' : 'Purple'}` : 'Max Fusion Tier'}
                          </button>

                          <p className={`text-[9px] font-mono uppercase leading-relaxed ${canFuseArtifact ? 'text-emerald-300' : 'text-slate-500'}`}>
                            {fusionBlockReason}
                          </p>
                        </section>
                      )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : activeTab === 'weapons' ? (
            selectedArmamentWeapon ? (
              <div className="flex flex-1 flex-col justify-start">
                <WeaponForgePanel
                  weapon={selectedArmamentWeapon}
                  mora={mora}
                  operation={forgeOperation?.item.kind === 'weapon' && forgeOperation.item.id === selectedArmamentWeapon.id ? forgeOperation : undefined}
                  operationVersion={forgeOperationVersion}
                  lowGraphics={lowGraphics}
                  onUpgrade={(weaponId) => presentForgeResult(onUpgradeWeapon?.(weaponId))}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <Shield className="h-12 w-12 text-slate-600" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-400">No Armaments Available</h3>
                <p className="max-w-sm text-xs leading-5 text-slate-500">Weapons acquired from summons and rewards will appear here for inspection and upgrades.</p>
              </div>
            )
          ) : (
            <div className="space-y-6">
            
            {/* Header character profile details */}
            <div className="flex items-center gap-5 border-b border-white/15 pb-4">
              <PortraitEffectFrame
                characterId={selectedChar.id}
                element={selectedChar.element}
                unlockedPortraits={characterPortraits}
                showTier
                className={`w-16 h-16 rounded-xl flex items-center justify-center text-3xl font-black text-slate-950 shadow-[0_0_20px_rgba(0,0,0,0.6)] ring-2 ring-white/10 ${selectedChar.avatarPlaceholder}`}
              >
                <HeroPortrait hero={selectedChar} />
              </PortraitEffectFrame>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-black text-slate-100 uppercase tracking-widest font-display">{selectedChar.name}</h3>
                  <CharacterRoleBadge role={selectedChar.role} />
                </div>
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3 mt-1.5 uppercase font-[#95a5a6] font-mono">
                  <span className="font-extrabold text-amber-400 bg-amber-400/10 px-2 py-0.5 border border-amber-400/20 rounded">{selectedChar.rarity}★</span>
                  <span>•</span>
                  <span className="font-extrabold text-amber-400 bg-amber-400/10 px-2 py-0.5 border border-amber-400/20 rounded">LEVEL {charLevel} / 80</span>
                  <span>•</span>
                  <span className="text-cyan-400 font-bold">{selectedChar.element}</span>
                  <span>•</span>
                  <span className="font-bold text-purple-300">{selectedChar.weaponType}</span>
                  <span>•</span>
                  <span className="text-amber-400 font-extrabold bg-amber-400/10 px-2.5 py-0.5 border border-amber-400/20 rounded">PORTRAIT P{pLvl}</span>
                </div>
              </div>
            </div>
            
            {/* Split layout: dynamic stats left, weapon selectors right */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Stats column with weapon bonus updates shown */}
              <div className="space-y-5 p-6 bg-black/40 border border-white/10 rounded-xl relative">
                <div className="absolute top-0 bottom-0 left-0 w-1.5 bg-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.7)]" />
                <section aria-labelledby="forge-stats-title" className="rounded-xl border border-white/10 bg-black/40 p-4">
                  <h4 id="forge-stats-title" className="text-sm font-black text-indigo-400 uppercase tracking-widest flex items-center gap-2"><Sparkles className="w-5 h-5 text-indigo-400" />Build Stats</h4>
                  <div className="grid grid-cols-1 gap-2 mt-4">
                    {[
                      ['ATK', buildStats.roleStats.atk, Sword, 'text-rose-400', 'hover:border-rose-500/40'],
                      ['HP', buildStats.roleStats.hp, Heart, 'text-emerald-400', 'hover:border-emerald-500/40'],
                      ['DEF', buildStats.roleStats.def, Shield, 'text-blue-400', 'hover:border-blue-500/40'],
                      ['CRIT', `${finalCritRate.toFixed(1)}%`, Zap, 'text-amber-400', 'hover:border-amber-500/40'],
                      ['CRIT DMG', `${finalCritDmg.toFixed(1)}%`, Sparkles, 'text-purple-400', 'hover:border-purple-500/40'],
                      ['Cooldown', `-${finalCdReduction.toFixed(0)}%`, Clock, 'text-cyan-400', 'hover:border-cyan-500/40'],
                    ].map(([label, value, Icon, colorClass, hoverClass]) => (
                      <div key={label as string} className={`bg-black/35 border border-white/20 rounded-lg px-4 py-2.5 flex items-center justify-between hover:bg-slate-900/40 transition-all shadow-sm ${hoverClass}`}>
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 shrink-0 ${colorClass}`} />
                          <span className={`text-[10px] font-black uppercase tracking-wider ${colorClass}`}>{label as string}</span>
                        </div>
                        <strong className="font-mono text-sm sm:text-base text-slate-100">{value as string | number}</strong>
                      </div>
                    ))}
                  </div>
                </section>

                <button
                  type="button"
                  aria-label="Stat Breakdown"
                  aria-expanded={showStatBreakdown}
                  aria-controls="forge-stat-breakdown-panel"
                  onClick={() => setShowStatBreakdown((visible) => !visible)}
                  className="inline-flex min-h-10 items-center px-3 py-2 text-left text-xs font-black uppercase tracking-wider text-slate-400 transition-colors cursor-pointer hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
                >
                  Stat Breakdown
                </button>

                {showStatBreakdown && (
                  <div id="forge-stat-breakdown-panel" className="space-y-3 text-xs text-slate-400 font-mono">
                    <p className="text-slate-200">Includes role modifiers. Party resonance and temporary combat buffs apply in battle.</p>
                    <p>ATK: base {Math.round(selectedChar.baseStats.atk * charMult)} + growth {Math.round(charLevel * 3.8 * charMult)} + weapon {finalWeaponBaseAtk}{weaponAtkPercent > 0 ? ` (+${(weaponAtkPercent * 100).toFixed(1)}% weapon)` : ''}{totalArtDmgPercent > 0 ? ` (+${Math.round(totalArtDmgPercent * 100)}% artifact)` : ''}{pBuffs.atk > 0 ? ` (+${Math.round(pBuffs.atk * 100)}% portrait)` : ''} = {finalAtk}</p>
                    <p>HP: base {Math.round(selectedChar.baseStats.hp * charMult)} + growth {Math.round(charLevel * 14 * charMult)}{weaponHpPercent > 0 ? ` (+${(weaponHpPercent * 100).toFixed(1)}% weapon)` : ''}{totalArtHpPercent > 0 ? ` (+${Math.round(totalArtHpPercent * 100)}% artifact)` : ''}{pBuffs.hp > 0 ? ` (+${Math.round(pBuffs.hp * 100)}% portrait)` : ''} = {finalHp}</p>
                    <p>DEF: base {Math.round(selectedChar.baseStats.def * charMult)} + growth {Math.round(charLevel * 2.4 * charMult)}{pBuffs.def > 0 ? ` (+${Math.round(pBuffs.def * 100)}% portrait)` : ''}</p>
                    <p>CRIT: base {(selectedChar.baseStats.critRate * 100).toFixed(1)}% + weapon {(bonusCritRate * 100).toFixed(1)}%{totalArtCritRate > 0 ? ` + artifact +${(totalArtCritRate * 100).toFixed(1)}%` : ''}{pBuffs.critRate > 0 ? ` + portrait +${(pBuffs.critRate * 100).toFixed(1)}%` : ''}</p>
                    <p>CRIT DMG: base {(selectedChar.baseStats.critDmg * 100).toFixed(1)}% + weapon {(bonusCritDmg * 100).toFixed(1)}%{totalArtCritDmg > 0 ? ` + artifact +${(totalArtCritDmg * 100).toFixed(1)}%` : ''}{pBuffs.critDmg > 0 ? ` + portrait +${(pBuffs.critDmg * 100).toFixed(1)}%` : ''}</p>
                    {finalElementalDamageBonus > 0 && <p>ELEMENTAL DMG: portrait +{(pBuffs.elementalDamage * 100).toFixed(1)}% = {(finalElementalDamageBonus * 100).toFixed(1)}%</p>}
                    {weaponPhysicalDamagePercent > 0 && <p>PHYSICAL DMG: weapon +{(weaponPhysicalDamagePercent * 100).toFixed(1)}%</p>}
                    {finalEnergyRecharge > 0 && <p>ENERGY RECHARGE: weapon +{(weaponEnergyRecharge * 100).toFixed(1)}%{pBuffs.energyRecharge > 0 ? ` + portrait +${(pBuffs.energyRecharge * 100).toFixed(1)}%` : ''} = {(finalEnergyRecharge * 100).toFixed(1)}%</p>}
                    {finalElementalMastery > 0 && <p>ELEMENTAL MASTERY: weapon +{weaponElementalMastery.toFixed(0)}{pBuffs.elementalMastery > 0 ? ` + portrait +${pBuffs.elementalMastery.toFixed(0)}` : ''} = {finalElementalMastery.toFixed(0)}</p>}
                    <p>Cooldown: artifact chrono set bonus -{finalCdReduction.toFixed(0)}% skill cooldown duration</p>
                    <p>Role: ATK x{buildStats.roleModifiers.atk}, HP x{buildStats.roleModifiers.hp}, DEF x{buildStats.roleModifiers.def}. Skill cooldown x{buildStats.roleModifiers.cooldown}.</p>
                    <p>Final build: ATK {buildStats.roleStats.atk} · HP {buildStats.roleStats.hp} · DEF {buildStats.roleStats.def}</p>
                    <p>{pLvl > 0 ? `Portrait: P0-P${pLvl} active (cumulative)` : 'Portrait: P0 base'}</p>
                  </div>
                )}

              </div>

              {/* Weapon Equipment Selection and Active Weapon Forging */}
              <div className="space-y-6 md:contents">
                <div className="bg-black/35 border border-white/10 rounded-xl p-5">
                  <h4 className="text-sm font-black text-pink-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-pink-400" />
                    Weapon
                  </h4>

                  {/* Searching Input Form Box */}
                  <div className="relative mb-3.5">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search compatible weapons..."
                      value={weaponSearchQuery}
                      onChange={(e) => setWeaponSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-12 py-2 bg-black/45 border border-white/10 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/50"
                    />
                    {weaponSearchQuery && (
                      <button
                        type="button"
                        aria-label="Clear weapon search"
                        title="Clear weapon search"
                        onClick={() => setWeaponSearchQuery('')}
                        className="absolute right-1 top-1/2 inline-flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded text-sm font-extrabold text-slate-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                    {activeCompatibleWeapons.map((w) => {
                      const ownerEntry = Object.entries(characterEquippedWeapon).find(([, weaponId]) => weaponId === w.id);
                      const ownerId = ownerEntry?.[0];
                      const ownerName = ownerId ? PLAYABLE_CHARACTERS.find(c => c.id === ownerId)?.name : null;
                      const ownedByOther = Boolean(ownerId && ownerId !== selectedChar.id);

                      return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          onEquipWeapon(selectedChar.id, w.id);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`w-full text-left p-3 rounded-lg border text-sm flex justify-between items-center transition-all cursor-pointer ${
                          equippedWeaponId === w.id
                            ? 'bg-[#0f172a] border-indigo-500/75 text-indigo-200 font-extrabold shadow-[0_0_10px_rgba(99,102,241,0.2)]'
                            : ownedByOther
                              ? 'bg-amber-950/15 border-amber-500/20 text-amber-200 hover:border-amber-400/40'
                              : 'bg-black/25 border-white/5 text-slate-400 hover:border-white/10'
                        }`}
                      >
                        <div>
                          <span className="truncate max-w-[140px] block font-black uppercase text-xs text-slate-100">{w.name}</span>
                          <span className="text-[11px] text-slate-400 block font-mono mt-1">ATK +{weaponAttackContribution(w)} • LV.{w.level}/50</span>
                        </div>
                        <span className={`text-[10px] uppercase font-black tracking-widest px-2.5 py-1 rounded-md ${
                          equippedWeaponId === w.id
                            ? 'bg-indigo-500/25 border border-indigo-500/40 text-indigo-300'
                            : ownedByOther
                              ? 'bg-amber-400/10 border border-amber-400/25 text-amber-300'
                              : 'bg-white/5 border border-white/15 text-slate-400'
                        }`}>
                          {equippedWeaponId === w.id ? 'Equipped' : ownedByOther ? `Used by ${ownerName || 'Hero'}` : 'Equip'}
                        </span>
                      </button>
                      );
                    })}

                    {activeCompatibleWeapons.length === 0 && (
                      <div className="text-xs text-slate-500 italic py-8 text-center font-mono uppercase tracking-wider">
                        NO COMPATIBLE {selectedChar.weaponType.toUpperCase()} WEAPONS FOUND
                      </div>
                    )}
                  </div>
                </div>

                {activeEquippedWeapon && (
                  <div className="md:col-span-2">
                    <WeaponForgePanel
                      weapon={activeEquippedWeapon}
                      mora={mora}
                      operation={forgeOperation?.item.kind === 'weapon' && forgeOperation.item.id === activeEquippedWeapon.id ? forgeOperation : undefined}
                      operationVersion={forgeOperationVersion}
                      lowGraphics={lowGraphics}
                      onUpgrade={(weaponId) => presentForgeResult(onUpgradeWeapon?.(weaponId))}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 bg-black/45 border border-white/10 rounded-xl flex flex-col md:flex-row justify-between items-center gap-4 relative overflow-hidden">
              <div className="space-y-1 text-center md:text-left">
                <h5 className="text-xs font-black text-slate-300 uppercase tracking-widest">{charLevel === 50 ? 'Ascend' : 'Level Up'}</h5>
                {charLevel >= 80 ? (
                  <p className="text-xs text-emerald-400 font-mono uppercase font-black">
                    Lv. {charLevel} maxed
                  </p>
                ) : (
                  <div className="flex flex-wrap justify-center gap-2 text-[10px] font-black uppercase font-mono md:justify-start">
                    <span className="rounded border border-white/10 bg-black/30 px-2 py-1 text-slate-300">Lv. {charLevel} {'->'} Lv. {charLevel + 1}</span>
                    <span className={`rounded border px-2 py-1 ${mora >= costSpecs.mora ? 'border-amber-400/20 bg-amber-400/10 text-amber-300' : 'border-rose-400/30 bg-rose-950/40 text-rose-300'}`}>{costSpecs.mora.toLocaleString()} Mora</span>
                    <span className={`rounded border px-2 py-1 ${usesWit ? 'border-indigo-400/20 bg-indigo-400/10 text-indigo-300' : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'}`}>
                      {costSpecs.materials} {materialName}
                    </span>
                    <span className={`rounded border border-white/10 bg-black/30 px-2 py-1 ${availableMaterial >= costSpecs.materials ? 'text-slate-300' : 'text-rose-300'}`}>{availableMaterial} left</span>
                  </div>
                )}
              </div>

              <button
                onClick={handleLevelUpClick}
                disabled={!canLevelUp}
                className={`${
                  !canLevelUp
                    ? 'bg-slate-800 text-slate-500 border-slate-700 shadow-none cursor-not-allowed border-slate-700 shadow-none'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_0_15px_rgba(251,191,36,0.30)] border-amber-300/30'
                } font-black text-xs uppercase tracking-widest px-6 py-3 rounded-lg flex items-center gap-2 transition-all active:scale-95 cursor-pointer border`}
              >
                <ArrowUpCircle className="w-5 h-5 text-current" />
                {charLevel < 80 && !canLevelUp ? <span>Insufficient resources</span> : charLevel === 50 ? <span>Ascend</span> : <span>Level Up</span>}
                <span className="text-[10px] opacity-75">{charLevel >= 80 ? 'Maxed' : `Lv. ${charLevel + 1}`}</span>
              </button>
            </div>

            {/* Developer cheat buttons for materials */}
            {devCheatsEnabled && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCheatHeroWit}
                  className="bg-indigo-950/60 hover:bg-indigo-900/80 text-indigo-300 border border-indigo-500/20 text-xs font-black uppercase tracking-wider px-4 py-2 rounded-lg transition-all active:scale-95 cursor-pointer shadow-sm hover:border-indigo-400/40"
                >
                  +100,000 Hero's Wit
                </button>
                <button
                  type="button"
                  onClick={handleCheatMyconid}
                  className="bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-500/20 text-xs font-black uppercase tracking-wider px-4 py-2 rounded-lg transition-all active:scale-95 cursor-pointer shadow-sm hover:border-emerald-400/40"
                >
                  +100,000 Myconid Catalyst
                </button>
              </div>
            )}

            {/* --- EQUIPPED ARTIFACTS SLOT INTERFACE --- */}
            <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
                  <h4 className="text-sm font-black text-white uppercase tracking-widest font-display">
                    Equipped Artifacts
                  </h4>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-start sm:justify-end">
                  {/* Auto-Equip button */}
                  <button
                    type="button"
                    onClick={handleAutoEquip}
                    title="Auto-equip from this hero's current gear and unequipped artifacts"
                    className="bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-lg transition-all shadow-[0_0_12px_rgba(251,191,36,0.25)] cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <span>⚡</span>
                    <span>Auto-Equip</span>
                    <span className="text-[8px] opacity-70 font-mono normal-case capitalize hidden sm:inline">({selectedChar.role})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUnequipAllArtifacts}
                    disabled={equippedArts.length === 0 || !onUnequipAllArtifacts}
                    title={`Unequip every artifact from ${selectedChar.name}`}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/25 bg-rose-950/35 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-rose-200 transition-all hover:border-rose-300/45 hover:bg-rose-950/55 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Unequip All Artifacts</span>
                  </button>
                  {/* Active Set Bonuses Display */}
                  {equippedArts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      {Object.entries(setCounts).map(([setName, count]) => {
                        if (count >= 2) {
                          const countText = count >= 4 ? "4-PC" : "2-PC";
                          return (
                            <span key={setName} className="text-[8px] font-black uppercase text-amber-300 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 rounded font-mono">
                              {setName} {countText}
                            </span>
                          );
                        }
                        return null;
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div aria-live="polite">
                <span className="sr-only">{artifactResonanceAnnouncement}</span>
                <ArtifactSetProgress
                  progress={artifactSetProgress}
                  suggestedSet={suggestedArtifactSet}
                  activationTier={artifactResonanceActivation}
                />
              </div>

              {/* Slots Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(['helmet', 'hands', 'leg', 'shoe'] as ArtifactSlot[]).map((slot) => {
                  const artId = equippedArtifactIds[slot];
                  const art = artId ? inventoryArtifacts.find(a => a.id === artId) : null;
                  const isSelecting = activeEquipSlot === slot;
                  const mainStatLabel = slot === 'helmet' ? 'HP%' :
                                        slot === 'hands' ? 'DMG%' :
                                        slot === 'leg' ? 'CRIT Rate%' : 'CRIT DMG%';

                  return (
                    <div key={slot} data-roster-artifact-slot={slot} className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2 relative overflow-hidden flex flex-col">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center font-black text-xs ${
                            art ? (
                              art.rarity === 5 ? 'bg-gradient-to-tr from-amber-600 to-amber-300 text-slate-950 font-black' :
                              art.rarity === 4 ? 'bg-gradient-to-tr from-purple-600 to-purple-400 text-white' :
                              'bg-gradient-to-tr from-blue-600 to-blue-400 text-white'
                            ) : 'bg-white/5 text-slate-500 border border-white/5'
                          }`}>
                            <ArtifactSlotIcon slot={slot} className="h-5 w-5" strokeWidth={1.9} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-black uppercase text-amber-400 font-mono">
                              {slot} slot ({mainStatLabel})
                            </span>
                            <h5 className="text-xs font-bold text-slate-200 break-words">
                              {art ? art.name : 'Empty Slot'}
                            </h5>
                          </div>
                        </div>

                        {art && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                onLockArtifact && onLockArtifact(art.id, !art.isLocked);
                                AetheriaAudioEngine.playClick();
                              }}
                              className="size-11 grid place-items-center hover:bg-white/5 rounded text-slate-400 hover:text-white"
                              title={art.isLocked ? "Unlock" : "Lock"}
                              aria-label={art.isLocked ? "Unlock artifact" : "Lock artifact"}
                            >
                              {art.isLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 text-slate-500" />}
                            </button>
                            <button
                              onClick={() => {
                                onEquipArtifact && onEquipArtifact(selectedChar.id, slot, null);
                                AetheriaAudioEngine.playClick();
                              }}
                              className="min-h-11 text-[11px] bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/20 px-2 py-1 rounded font-black uppercase font-mono transition-all"
                            >
                              Remove
                            </button>
                          </div>
                        )}

                        {!isSelecting && (
                          <button
                            type="button"
                            aria-expanded={isSelecting}
                            aria-label={art ? `Replace ${slot} artifact` : `Equip ${slot} artifact`}
                            onClick={() => {
                              setActiveEquipSlot(slot);
                              setArtifactEquipSearch('');
                              AetheriaAudioEngine.playClick();
                            }}
                            className="min-h-11 text-[11px] bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-1 rounded font-black uppercase font-mono transition-all"
                          >
                            {art ? 'Replace' : 'Equip'}
                          </button>
                        )}
                      </div>

                      {art && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          <span>Set: {art.set} • Stats: {getArtifactMainStat(slot, art.rarity).display}</span>
                        </div>
                      )}

                      {/* Inline Equip Selector dropdown */}
                      {isSelecting && (
                        <div className="mt-1 pt-3 border-t border-white/10 space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="text-[9px] font-black text-amber-400 uppercase tracking-widest">Select {slot} Artifact:</span>
                            <button
                              onClick={() => {
                                setActiveEquipSlot(null);
                                AetheriaAudioEngine.playClick();
                              }}
                              className="min-h-11 px-2 text-xs text-slate-300 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                          
                          {/* Search bar inside equip */}
                          <input
                            type="text"
                            aria-label={`Search ${slot} artifacts`}
                            value={artifactEquipSearch}
                            onChange={(e) => setArtifactEquipSearch(e.target.value)}
                            placeholder="Search compatible artifacts..."
                            className="w-full min-h-11 bg-slate-900/60 border border-white/10 hover:border-white/20 focus:border-amber-400 rounded px-3 text-xs text-slate-200 focus:outline-none"
                          />

                          <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                            {(() => {
                              const compatibleArts = inventoryArtifacts.filter(a => {
                                if (a.slot !== slot || a.id === artId) return false;
                                return a.name.toLowerCase().includes(artifactEquipSearch.toLowerCase()) || 
                                  a.set.toLowerCase().includes(artifactEquipSearch.toLowerCase());
                              });

                              if (compatibleArts.length === 0) {
                                return (
                                  <div className="text-xs text-slate-400 py-2 text-center">
                                    {art ? 'No matching replacements' : 'No compatible artifacts'}
                                  </div>
                                );
                              }

                              return compatibleArts.map(a => {
                                const stats = getArtifactMainStat(a.slot, a.rarity);
                                const ownerName = a.equippedTo ? (PLAYABLE_CHARACTERS.find(c => c.id === a.equippedTo)?.name || a.equippedTo) : null;
                                
                                return (
                                  <button
                                    key={a.id}
                                    onClick={() => {
                                      onEquipArtifact && onEquipArtifact(selectedChar.id, slot, a.id);
                                      setActiveEquipSlot(null);
                                      AetheriaAudioEngine.playClick();
                                    }}
                                    type="button"
                                    className="w-full min-h-11 text-left p-2 rounded bg-black/40 hover:bg-[#0e1628] border border-white/10 hover:border-indigo-500/30 flex gap-2 justify-between items-center text-xs transition-all"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-extrabold break-words text-white">{a.name}</div>
                                      <div className="text-[10px] text-slate-300 font-mono">
                                        {a.set} • {stats.display} {ownerName ? `[${ownerName}]` : ''}
                                      </div>
                                    </div>
                                    <span className="text-[10px] bg-indigo-500/10 text-indigo-300 px-1 py-0.5 rounded font-black uppercase shrink-0 font-mono">
                                      {ownerName ? 'Transfer' : 'Equip'}
                                    </span>
                                  </button>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>


          </div>
          )}

          <div className="text-[10px] text-slate-500 text-center mt-6 border-t border-white/5 pt-4 uppercase font-mono">
            <button
              type="button"
              aria-label="Forge Notes"
              aria-expanded={showForgeNotes}
              aria-controls="forge-notes-panel"
              onClick={() => setShowForgeNotes((visible) => !visible)}
              className="font-black text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              Forge Notes
            </button>
            {showForgeNotes && (
              <p id="forge-notes-panel" className="mt-3">
                *Ascension uses Hero's Wit from Lv. 1-50 and Myconid Spore Catalyst from Lv. 50-80. Armament upgrades increase ATK each level and the secondary stat every 5 levels.
              </p>
            )}
          </div>

        </div>
      </div>

      {salvageConfirmModal && typeof document !== 'undefined' ? createPortal(salvageConfirmModal, document.body) : null}

      <CharacterProgressionPresentation
        event={progressionPresentation?.event || null}
        character={selectedChar}
        before={progressionPresentation?.before || { hp: 0, atk: 0, def: 0 }}
        after={progressionPresentation?.after || { hp: 0, atk: 0, def: 0 }}
        lowGraphics={lowGraphics}
        onClose={closeProgressionPresentation}
      />

    </div>
  );
}
