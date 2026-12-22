/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { useGameOverlay } from './ui/useGameOverlay';
import ElementSigil from './ElementSigil';
import './gacha/SummonReveal.css';
import { getCharacterBg } from '../data/heroArtwork';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import { WEAPONS_DATABASE } from '../data/weapons';
import { ElementType, Weapon } from '../types';
import { Sparkles, User, Gem, History, RefreshCw, Star, X, Info, Sword, Check, Axe, BowArrow, WandSparkles, MoveUpRight, Coins, BookOpen } from 'lucide-react';
import { AetheriaAudioEngine } from '../utils/audio';
import type { LanguageType } from '../utils/i18n';
import { DAY_MS, getLimitedCharacterBannerForTime, getStandardFiveStarCharacters } from '../utils/limitedBanners';
import CharacterRoleBadge from './CharacterRoleBadge';
import GachaCanvasAnimation from './gacha/GachaCanvasAnimation';
import GachaRadarScanner from './gacha/GachaRadarScanner';
import {
  BASE_BANNERS,
  getBannerArtworkLayout,
  getBannerGradient,
  getBannerImage
} from './gacha/bannerCatalog';
import {
  FIVE_STAR_BASE_RATE, FIVE_STAR_HARD_PITY, FOUR_STAR_HARD_PITY,
  FOUR_STAR_BASE_RATE,
  getDuplicateWeaponMoraRefund,
  getWishCost,
  isFiveStarRoll,
  isFourStarRoll, summarizeWishResults
} from '../utils/gachaEconomy';

type PullResult = {
  id: string;
  name: string;
  rarity: 3 | 4 | 5;
  isCharacter: boolean;
  element?: ElementType;
  isNew: boolean;
  nextPortrait: number | null;
};

const weaponIcons = { Sword, Claymore: Axe, Bow: BowArrow, Catalyst: WandSparkles, Polearm: MoveUpRight };

function SummonReceipt({ results, count }: { results: PullResult[]; count: 1 | 10 }) {
  const total = summarizeWishResults(results);
  return (
    <div className="summon-receipt" aria-label="Summon reward summary">
      <span><Gem aria-hidden="true" /> <strong>{getWishCost(count).toLocaleString()}</strong> Gems spent</span>
      {total.heroes > 0 && <span><User aria-hidden="true" /> <strong>{total.heroes}</strong> New {total.heroes === 1 ? 'hero' : 'heroes'}</span>}
      {total.weapons > 0 && <span><Sword aria-hidden="true" /> <strong>{total.weapons}</strong> New {total.weapons === 1 ? 'weapon' : 'weapons'}</span>}
      {total.mora > 0 && <span><Coins aria-hidden="true" /> <strong>+{total.mora.toLocaleString()}</strong> Mora</span>}
      {total.wit > 0 && <span><BookOpen aria-hidden="true" /> <strong>+{total.wit}</strong> Hero's Wit</span>}
    </div>
  );
}

interface GachaSimulatorProps {
  aetherGems: number;
  mora: number;
  onModifyCurrencies: (gemsDiff: number, moraDiff: number) => void;
  ownedCharacterIds: string[];
  onUnlockCharacter: (id: string) => void;
  onAddWeapon?: (weapon: Weapon) => void;
  inventoryWeapons?: Weapon[];
  characterPortraits?: Record<string, number>;
  bannerPity5Star: Record<string, number>;
  bannerPity4Star: Record<string, number>;
  bannerGuaranteed5Star: Record<string, boolean>;
  onUpdatePity: (bannerId: string, pity5: number, pity4: number, guaranteed5?: boolean) => void;
  onLogPulls: (items: { name: string; rarity: number }[]) => void;
  pullHistoryList: { name: string; rarity: number; time: string }[];
  onShowAlert: (msg: string, solution?: string, type?: 'success' | 'error' | 'info') => void;
  devCheatsEnabled?: boolean;
  language?: LanguageType;
  onNavigateToWikiChar?: (charId: string) => void;
  onNavigateToWikiWeapon?: (weaponName: string) => void;
  onRewardSourceReady?: (sourceAnchor: string) => void;
}

export default function GachaSimulator({
  aetherGems,
  onModifyCurrencies,
  ownedCharacterIds,
  onUnlockCharacter,
  onAddWeapon,
  inventoryWeapons = [],
  characterPortraits = {},
  bannerPity5Star,
  bannerPity4Star,
  bannerGuaranteed5Star = {},
  onUpdatePity,
  onLogPulls,
  pullHistoryList,
  onShowAlert,
  devCheatsEnabled = false,
  onNavigateToWikiChar,
  onNavigateToWikiWeapon,
  onRewardSourceReady,
}: GachaSimulatorProps) {
  const [selectedBannerIdx, setSelectedBannerIdx] = useState(0);
  const [pulling, setPulling] = useState(false);
  const pullingRef = useRef(false);
  const [lastPullCount, setLastPullCount] = useState<1 | 10>(10);
  const [currentPullResults, setCurrentPullResults] = useState<PullResult[]>([]);
  const reducedMotion = useReducedMotion();
  const [showHistory, setShowHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [showRatesInfo, setShowRatesInfo] = useState(false);
  const [showBannerDetails, setShowBannerDetails] = useState(false);
  const [animationPhase, setAnimationPhase] = useState<'none' | 'radar' | 'meteor' | 'showcase'>('none');
  const [maxRarityInPull, setMaxRarityInPull] = useState(3);
  const [selectedWeaponName, setSelectedWeaponName] = useState<string>('Solar Searing Blade');
  const [devFeaturedOffset, setDevFeaturedOffset] = useState(0);

  const [msRemaining, setMsRemaining] = useState(DAY_MS - (Date.now() % DAY_MS));
  const returnTo = useRef<HTMLButtonElement>(null);
  useGameOverlay(showRatesInfo || showHistory || animationPhase === 'showcase' || animationPhase === 'meteor', returnTo);
  
  useEffect(() => {
    const timer = setInterval(() => {
      setMsRemaining(DAY_MS - (Date.now() % DAY_MS));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (animationPhase !== 'showcase' || currentPullResults.length === 0) return;
    onRewardSourceReady?.('summon-results');
  }, [animationPhase, currentPullResults.length, onRewardSourceReady]);

  const activeLimitedBanner = getLimitedCharacterBannerForTime(Date.now(), devFeaturedOffset);

  const limitedRotationBanners = BASE_BANNERS.map(banner => {
    if (banner.id === 'char_banner_1') {
      return { ...banner, ...activeLimitedBanner };
    }
    return banner;
  });

  const rawActiveBanner = limitedRotationBanners[selectedBannerIdx] || limitedRotationBanners[0];
  const activeBanner = rawActiveBanner.type === 'weapon' ? {
    ...rawActiveBanner,
    featured5Star: selectedWeaponName,
    tag: `5★ ${selectedWeaponName}`,
    details: `GUARANTEED target: 5★ ${selectedWeaponName}. No 50/50. Select your target below.`
  } : rawActiveBanner;

  const featuredCharacter = activeBanner.type === 'character'
    ? PLAYABLE_CHARACTERS.find(character => character.id === activeBanner.featured5StarId)
    : undefined;
  const artworkLayout = getBannerArtworkLayout(activeBanner.featured5StarId, activeBanner.type);

  const hours = Math.floor(msRemaining / 3600000);
  const minutes = Math.floor((msRemaining % 3600000) / 60000);
  const seconds = Math.floor((msRemaining % 60000) / 1000);
  const timerString = `${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;

  const activePity5 = bannerPity5Star[activeBanner.id] ?? 0;
  const activePity4 = bannerPity4Star[activeBanner.id] ?? 0;



  const createWeaponFromPull = (name: string, rarity: 3 | 4 | 5): Weapon => {
    // Attempt to lookup exact template properties from our complete 30-weapons database
    const template = WEAPONS_DATABASE.find(w => w.name.toLowerCase().replace(/\s*\(.*\)/, '') === name.toLowerCase().replace(/\s*\(.*\)/, '')) 
      || WEAPONS_DATABASE.find(w => w.rarity === rarity) 
      || WEAPONS_DATABASE[0];

    return {
      id: 'w_' + Date.now() + '_' + Math.floor(Math.random() * 1000000),
      name: template.name,
      rarity: template.rarity,
      weaponType: template.weaponType,
      baseAtk: template.baseAtk,
      statBonus: template.statBonus,
      level: 1
    };
  };

  const executeWishPulls = (pullCount: 1 | 10) => {
    if (pullingRef.current) return;
    const cost = getWishCost(pullCount);
    if (aetherGems < cost) {
      onShowAlert(
        "Insufficient Aether Gems to perform celestial wishes.",
        devCheatsEnabled
          ? "Claim free developer rewards using '+20,000 Gems Tool' in the upper summon header, or clear campaign waves to claim massive quest tokens!"
          : "Clear campaign waves, complete quests, or advance in story mode to claim massive quest tokens!",
        "error"
      );
      return;
    }

    pullingRef.current = true;
    setLastPullCount(pullCount);
    onModifyCurrencies(-cost, 0);
    setPulling(true);
    if (!reducedMotion) setAnimationPhase('radar');
    AetheriaAudioEngine.playClick();
    
    let localPity5 = activePity5;
    let localPity4 = activePity4;
    let localGuaranteed5 = bannerGuaranteed5Star[activeBanner.id] ?? false;
    let maxRarity = 3;

    const initialOwnedChars = new Set(ownedCharacterIds);
    const initialOwnedWeapons = new Set(inventoryWeapons.map(w => w.name));
    const tempPortraits = { ...characterPortraits };

    const results: PullResult[] = [];
    const pullsToLog: { name: string; rarity: number }[] = [];
    let duplicateWeaponRefundTotal = 0;
    for (let i = 0; i < pullCount; i++) {
      localPity5++;
      localPity4++;

      let rolledRarity: PullResult['rarity'] = 3;
      let isChar = false;
      let rolledId = '';
      let rolledName = '';
      let element: ElementType | undefined = undefined;

      const rand = Math.random();

      // check 5-star threshold (Hard pity at 90)
      const isFiveStar = isFiveStarRoll(rand, localPity5);
      
      if (isFiveStar) {
        rolledRarity = 5;
        localPity5 = 0;

        if (activeBanner.type === 'character') {
          isChar = true;
          
          if (activeBanner.id === 'char_banner_2') {
            const standardFiveStars = getStandardFiveStarCharacters(PLAYABLE_CHARACTERS);
            const chosen = standardFiveStars.length > 0 
              ? standardFiveStars[Math.floor(Math.random() * standardFiveStars.length)]
              : PLAYABLE_CHARACTERS.find(c => c.id === 'lyra')!;
            rolledId = chosen.id;
            rolledName = chosen.name;
            element = chosen.element;
            localGuaranteed5 = false;
          } else {
            // LIMITED BANNER: 50/50 chance to get featured current character
            const isGuaranteed = localGuaranteed5;
            if (isGuaranteed || Math.random() < 0.5) {
              const chosen = PLAYABLE_CHARACTERS.find(c => c.id === activeBanner.featured5StarId);
              if (chosen) {
                rolledId = chosen.id;
                rolledName = chosen.name;
                element = chosen.element;
              }
              localGuaranteed5 = false;
            } else {
              // Losing 50/50 always rolls from standard 5-stars only.
              const standardFiveStars = getStandardFiveStarCharacters(PLAYABLE_CHARACTERS);
              const chosen = standardFiveStars.length > 0 
                ? standardFiveStars[Math.floor(Math.random() * standardFiveStars.length)]
                : PLAYABLE_CHARACTERS.find(c => c.id === activeBanner.featured5StarId)!;
              rolledId = chosen.id;
              rolledName = chosen.name;
              element = chosen.element;
              
              localGuaranteed5 = true;
            }
          }
        } else {
          // WEAPON CUSTOM BANNER: 100% Guaranteed self-selected 5★ Weapon drop!
          isChar = false;
          rolledId = 'weapon_5star';
          rolledName = selectedWeaponName;
        }
      } 
      // check 4-star threshold (Hard pity at 10)
      else if (isFourStarRoll(rand, localPity4)) {
        rolledRarity = 4;
        localPity4 = 0;

        if (activeBanner.type === 'character') {
          isChar = true;
          const fourStars = PLAYABLE_CHARACTERS.filter(c => c.rarity === 4);
          const chosen = fourStars[Math.floor(Math.random() * fourStars.length)];
          rolledId = chosen.id;
          rolledName = chosen.name;
          element = chosen.element;
        } else {
          // Weapon banner four star: 100% Weapon
          isChar = false;
          const fourStarWeapons = WEAPONS_DATABASE.filter(w => w.rarity === 4);
          const chosen = fourStarWeapons[Math.floor(Math.random() * fourStarWeapons.length)];
          rolledName = chosen.name;
          rolledId = 'weapon_4star';
        }
      } 
      // 3-star standard roll (Hero on hero banner, Weapon on weapon banner)
      else {
        rolledRarity = 3;
        if (activeBanner.type === 'character') {
          isChar = true;
          const threeStars = PLAYABLE_CHARACTERS.filter(c => c.rarity === 3);
          const chosen = threeStars[Math.floor(Math.random() * threeStars.length)] || PLAYABLE_CHARACTERS[0];
          rolledId = chosen.id;
          rolledName = chosen.name;
          element = chosen.element;
        } else {
          isChar = false;
          const threeStarWeapons = WEAPONS_DATABASE.filter(w => w.rarity === 3);
          const chosen = threeStarWeapons[Math.floor(Math.random() * threeStarWeapons.length)];
          rolledName = chosen.name;
          rolledId = 'weapon_3star';
        }
      }

      if (rolledRarity > maxRarity) {
        maxRarity = rolledRarity;
      }

      let isNew = false;
      let nextPortrait: number | null = null;
      let duplicateWeaponRefund = 0;

      if (isChar && rolledId) {
        if (!initialOwnedChars.has(rolledId)) {
          isNew = true;
          initialOwnedChars.add(rolledId);
        } else {
          const currentLvl = tempPortraits[rolledId] || 0;
          const nextLvl = Math.min(6, currentLvl + 1);
          tempPortraits[rolledId] = nextLvl;
          nextPortrait = nextLvl > currentLvl ? nextLvl : null;
        }
      } else {
        // Weapon
        if (!initialOwnedWeapons.has(rolledName)) {
          isNew = true;
          initialOwnedWeapons.add(rolledName);
        } else {
          duplicateWeaponRefund = getDuplicateWeaponMoraRefund(rolledRarity);
          duplicateWeaponRefundTotal += duplicateWeaponRefund;
        }
      }

      results.push({
        id: rolledId,
        name: rolledName,
        rarity: rolledRarity,
        isCharacter: isChar,
        element,
        isNew,
        nextPortrait
      });
      
      if (isChar && rolledId) {
        onUnlockCharacter(rolledId);
      } else if (!isChar && !duplicateWeaponRefund) {
        onAddWeapon?.(createWeaponFromPull(rolledName, rolledRarity));
      }

      pullsToLog.push({ name: rolledName, rarity: rolledRarity });
    }

    onLogPulls(pullsToLog);
    if (duplicateWeaponRefundTotal > 0) onModifyCurrencies(0, duplicateWeaponRefundTotal);
    setMaxRarityInPull(maxRarity);
    onUpdatePity(activeBanner.id, localPity5, localPity4, localGuaranteed5);
    setCurrentPullResults(results);

    if (reducedMotion) {
      finishReveal(maxRarity);
    } else {
      AetheriaAudioEngine.playSummonSwoop(maxRarity);
    }

  };

  const finishReveal = React.useCallback((rarity: number) => {
    if (!pullingRef.current) return;
    setAnimationPhase('showcase');
    if (rarity >= 4) {
      AetheriaAudioEngine.playUltimate();
    } else {
      AetheriaAudioEngine.playWaveClear();
    }
    setPulling(false);
    pullingRef.current = false;
  }, []);
  const handleAnimationComplete = () => finishReveal(maxRarityInPull);

  // A device without canvas support must still receive and see the committed pull.
  useEffect(() => {
    if (animationPhase !== 'radar' && animationPhase !== 'meteor') return;
    const timer = window.setTimeout(() => {
      if (animationPhase === 'radar') setAnimationPhase('meteor');
      else finishReveal(maxRarityInPull);
    }, animationPhase === 'radar' ? 3200 : 8500);
    return () => window.clearTimeout(timer);
  }, [animationPhase, maxRarityInPull, finishReveal]);

  // Prefer a new hero on equal rarity without rearranging the actual pulls.
  const featured = animationPhase === 'showcase'
    ? currentPullResults.reduce<PullResult | undefined>((best, item) => {
        const rank = (r: PullResult) => r.rarity * 4 + Number(r.isCharacter) * 2 + Number(r.isNew);
        return !best || rank(item) > rank(best) ? item : best;
      }, undefined)
    : undefined;
  const featuredHero = featured?.isCharacter ? PLAYABLE_CHARACTERS.find(c => c.id === featured.id) : undefined;
  return (
    <div className="menu-sheet summon-sheet bg-[#0b0f19]/85 border border-white/10 rounded-xl overflow-hidden p-5 relative flex flex-col h-full shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-md min-h-[600px]" id="gacha_main_container">
      
      {animationPhase === 'meteor' && createPortal(
        <GachaCanvasAnimation pullResults={currentPullResults} onComplete={handleAnimationComplete} />,
        document.body
      )}

      {animationPhase === 'showcase' && currentPullResults.length > 0 && createPortal(
        <section role="dialog" aria-modal="true" aria-labelledby="summon-heading" className="summon-reveal"
          data-reward-source="summon-results" data-rarity={maxRarityInPull}
          onKeyDown={event => { if (event.key === 'Escape') setAnimationPhase('none'); }}>
          <div className="summon-reveal__content">
            <header className="summon-intro">
              {featuredHero && <img alt="" src={getCharacterBg(featuredHero.id, featuredHero.element)} />}
              <div>
                <h3 id="summon-heading">Summon Results</h3>
                <strong>{featured?.name}</strong>
                <small>{maxRarityInPull} Star / {featuredHero ? featuredHero.title : 'Armament'}</small>
              </div>
              <span><Gem aria-hidden="true" /> {aetherGems.toLocaleString()} Gems</span>
            </header>
            <div className="summon-reveal__grid" data-single={currentPullResults.length === 1}>
              {currentPullResults.map((item, i) => {
                const hero = item.isCharacter ? PLAYABLE_CHARACTERS.find(c => c.id === item.id) : undefined;
                const weapon = item.isCharacter ? undefined : WEAPONS_DATABASE.find(w => w.name === item.name);
                const Icon = weapon ? weaponIcons[weapon.weaponType] : Sword;
                const canInspect = Boolean(item.isCharacter ? onNavigateToWikiChar : onNavigateToWikiWeapon);
                const outcome = item.isNew ? 'New' : item.isCharacter
                  ? item.nextPortrait === null ? 'Max portrait' : `P${item.nextPortrait}`
                  : `+${getDuplicateWeaponMoraRefund(item.rarity).toLocaleString()} Mora`;
                return (
                  <motion.button type="button" key={i} className="summon-card" data-rarity={item.rarity}
                      data-featured={item === featured || undefined}
                    disabled={!canInspect} title={canInspect ? `View ${item.name} in the Wiki` : item.name}
                    aria-label={`${item.name}, ${item.rarity} stars, ${outcome}${canInspect ? '. View in Wiki' : ''}`}
                    initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: reducedMotion ? 0 : i * 0.035 }}
                    onClick={() => {
                      setAnimationPhase('none');
                      if (item.isCharacter) onNavigateToWikiChar?.(item.id);
                      else onNavigateToWikiWeapon?.(item.name);
                    }}>
                      {hero && <img className="summon-portrait" alt="" src={getCharacterBg(hero.id, hero.element)} />}
                    <span className="summon-card__stars" aria-hidden="true">
                      {Array.from({ length: item.rarity }, (_, s) => <Star key={s} fill="currentColor" />)}
                    </span>
                    <span className="summon-card__icon">
                      {hero ? <ElementSigil element={hero.element} /> : <Icon aria-hidden="true" />}
                      {hero?.role && <CharacterRoleBadge role={hero.role} compact />}
                    </span>
                    <strong>{item.name}</strong>
                    <span className="summon-card__outcome" data-new={item.isNew}>{outcome}</span>
                  </motion.button>
                );
              })}
            </div>
            <SummonReceipt results={currentPullResults} count={lastPullCount} />
            <footer>
              <button type="button" className="summon-again" onClick={() => executeWishPulls(lastPullCount)}
                disabled={pulling || aetherGems < getWishCost(lastPullCount)}>
                <RefreshCw aria-hidden="true" /> Summon x{lastPullCount} <span>{getWishCost(lastPullCount).toLocaleString()} Gems</span>
              </button>
              <button type="button" autoFocus aria-label="Confirm acquisitions" className="summon-confirm" data-feedback-cue="confirm"
                onClick={() => setAnimationPhase('none')}>
                <Check aria-hidden="true" /> Confirm
              </button>
            </footer>
          </div>
        </section>, document.body
      )}

      <div className="section-mast">
        <h2><Sparkles /> Celestial Summons</h2>
        <div className="flex flex-wrap gap-2 items-center">
          {devCheatsEnabled && (
            <button
              type="button"
              onClick={() => {
                const nextFeaturedOffset = devFeaturedOffset + 1;
                setDevFeaturedOffset(nextFeaturedOffset);
                const nextBanner = getLimitedCharacterBannerForTime(Date.now(), nextFeaturedOffset);
                setSelectedBannerIdx(0);
                AetheriaAudioEngine.playClick();
                onShowAlert(
                  'Featured Character Switched',
                  `${nextBanner.featured5Star} is now featured on the limited banner for testing.`,
                  'info'
                );
              }}
              disabled={pulling}
              className="bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-300 text-[8.5px] font-black uppercase tracking-wider px-3 py-2 rounded-lg border border-emerald-500/25 active:scale-95 transition-all cursor-pointer font-sans disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <RefreshCw className="w-3 h-3" />
              Switch Featured Characters
            </button>
          )}
          <div className="bg-black/30 border border-white/10 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <Gem size={15} className="text-sky-300" />
            <span className="font-mono text-xs text-sky-200" title="Gems">{aetherGems.toLocaleString()}</span>
          </div>

          {devCheatsEnabled && (
            <button 
              type="button"
              onClick={() => onModifyCurrencies(20000, 0)}
              className="bg-[#0e1628] hover:bg-indigo-950/80 text-indigo-400 text-[9px] font-black uppercase tracking-wider px-3.5 py-2 rounded-lg border border-indigo-500/20 active:scale-95 transition-all cursor-pointer font-sans"
            >
              +20,000 Gems Tool
            </button>
          )}
        </div>
      </div>

      {/* Banner selection tabs */}
      <div className="banner-switcher">
        {limitedRotationBanners.map((b, idx) => (
          <button
            key={b.id}
            aria-pressed={selectedBannerIdx === idx}
            onClick={() => {
              if (!pulling) setSelectedBannerIdx(idx);
            }}
            disabled={pulling}
            className={`px-3 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg border transition-all cursor-pointer ${
              selectedBannerIdx === idx
                ? 'bg-slate-900 border-[#6366f1]/60 text-slate-100 shadow-[0_0_15px_rgba(99,102,241,0.15)] font-display'
                : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/10 hover:text-slate-300'
            }`}
          >
            {b.type === 'character' ? <User size={16} /> : <Sword size={16} />}
            <span className="sr-only">{b.type === 'character' ? 'Hero: ' : 'Armament: '}</span>{b.tag}
          </button>
        ))}
      </div>

      {/* Main Gacha panel grids */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 my-4 flex-1">
        
        {/* Active Selected Banner details view */}
        <div 
          className={`gacha-banner-art lg:col-span-2 border rounded-xl p-5 relative overflow-hidden flex flex-col justify-between ${activeBanner.themeColor}`}
          style={{
            backgroundImage: `${getBannerGradient(activeBanner.featured5StarId, activeBanner.type)}, url(${getBannerImage(activeBanner.featured5StarId, activeBanner.type)})`,
            backgroundSize: 'cover',
            backgroundRepeat: 'no-repeat',
            '--banner-position-mobile': artworkLayout.mobilePosition,
            '--banner-position-desktop': artworkLayout.desktopPosition,
          } as React.CSSProperties}
        >
          
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-black px-2 py-0.5 rounded uppercase tracking-widest">
                {activeBanner.subtitle}
              </span>
              {activeBanner.id === 'char_banner_1' && (
                <span className="text-[8.5px] bg-amber-400/10 text-amber-400 border border-amber-400/30 font-mono font-black px-2 py-0.5 rounded uppercase tracking-wider flex items-center gap-1 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.1)]">
                  ⏱️ Rotation Switch: {timerString}
                </span>
              )}
              {featuredCharacter?.role && <CharacterRoleBadge role={featuredCharacter.role} compact />}
            </div>
            
            <h3 className="text-xl font-black tracking-widest text-[#f8fafc] uppercase leading-none font-display">
              {activeBanner.title}
            </h3>
            
            <p className="text-[11px] text-slate-400 max-w-xl leading-relaxed font-sans mt-2">
              {activeBanner.desc}
            </p>

            <button
              type="button"
              aria-label="Banner Details"
              aria-expanded={showBannerDetails}
              aria-controls="banner-details-panel"
              onClick={() => setShowBannerDetails((visible) => !visible)}
              className="text-[9.5px] bg-black/40 border border-white/5 px-3 py-2 rounded-lg text-slate-300 font-mono uppercase font-black tracking-wider hover:border-white/15 transition-colors cursor-pointer"
            >
              Banner Details
            </button>

            {showBannerDetails && (
              <div id="banner-details-panel" className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-black/45 border border-white/5 p-4 rounded-xl text-[10px] font-mono uppercase w-full">
                {/* 5-Star details */}
                <div className="bg-slate-900/60 p-3 rounded-lg border border-amber-400/20 flex flex-col justify-between gap-1 shadow-inner relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-8 h-8 bg-amber-400/5 rotate-45 transform translate-x-4 -translate-y-4"></div>
                  <span className="text-[9px] text-amber-400 font-black tracking-wider block">5★ GUARANTEE & RATES</span>
                  <div className="space-y-1 mt-1 text-slate-300">
                    <p className="flex justify-between">
                      <span className="text-slate-500">BASE RATE:</span>
                      <span className="font-extrabold text-amber-300">{(FIVE_STAR_BASE_RATE * 100).toFixed(2)}%</span>
                    </p>
                    <p className="flex flex-wrap justify-between gap-1">
                      <span className="text-slate-400">Hard pity:</span>
                      <span className="font-extrabold text-amber-400">{FIVE_STAR_HARD_PITY} pulls</span>
                    </p>
                  </div>
                </div>

                {/* 4-Star details */}
                <div className="bg-slate-900/60 p-3 rounded-lg border border-purple-400/20 flex flex-col justify-between gap-1 shadow-inner relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-8 h-8 bg-purple-400/5 rotate-45 transform translate-x-4 -translate-y-4"></div>
                  <span className="text-[9px] text-purple-400 font-black tracking-wider block">4★ GUARANTEE & RATES</span>
                  <div className="space-y-1 mt-1 text-slate-300">
                    <p className="flex justify-between">
                      <span className="text-slate-500">BASE RATE:</span>
                      <span className="font-extrabold text-purple-300">{(FOUR_STAR_BASE_RATE * 100).toFixed(2)}%</span>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-slate-500">HARD PITY:</span>
                      <span className="font-extrabold text-purple-400">{FOUR_STAR_HARD_PITY} pulls</span>
                    </p>
                  </div>
                </div>

                {/* Event Drop Rule */}
                <div className="bg-slate-900/60 p-3 rounded-lg border border-indigo-400/20 flex flex-col justify-between gap-1 shadow-inner relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-8 h-8 bg-indigo-500/5 rotate-45 transform translate-x-4 -translate-y-4"></div>
                  <span className="text-[9px] text-indigo-400 font-black tracking-wider block">BANNER SYNERGY RULE</span>
                  <div className="space-y-1 mt-1 text-slate-300">
                    <p className="text-[9px] text-slate-300 leading-relaxed uppercase">
                      {activeBanner.id === 'char_banner_1' && bannerGuaranteed5Star[activeBanner.id]
                        ? `Your next 5-star is guaranteed to be ${activeBanner.featured5Star}.`
                        : activeBanner.details}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeBanner.type === 'weapon' && (
              <div className="mt-4 space-y-2 border-t border-white/5 pt-4">
                <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest block font-display flex items-center gap-1">
                  🎯 Epitome Selection: Pick your target 5★ Weapon
                </span>
                <p className="text-[8.5px] text-slate-400 font-mono uppercase tracking-tight">
                  No 50/50 block. The next 5★ weapon you roll is guaranteed to be your selected target below.
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
                  {WEAPONS_DATABASE.filter(w => w.rarity === 5).map(weap => {
                    const isTarget = selectedWeaponName === weap.name;
                    return (
                      <button
                        key={weap.name}
                        onClick={() => {
                          setSelectedWeaponName(weap.name);
                          AetheriaAudioEngine.playClick();
                        }}
                        className={`p-2 rounded-lg border text-left transition-all relative overflow-hidden cursor-pointer flex flex-col justify-between min-h-[56px] select-none ${
                          isTarget
                            ? 'bg-amber-400/10 border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.2)] text-white'
                            : 'bg-black/35 border-white/5 text-slate-400 hover:border-white/10 hover:text-slate-300'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black uppercase tracking-tight line-clamp-1">{weap.name}</span>
                          <span className="text-[8px] opacity-70 uppercase font-mono">{weap.weaponType} • ATK {weap.baseAtk}</span>
                        </div>
                        {isTarget && (
                          <span className="absolute top-1 right-1 text-[7.5px] bg-amber-400 text-slate-950 font-black px-1 rounded uppercase tracking-tighter scale-90 leading-none py-0.5">
                            Target
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-white/5 pt-4 mt-6 flex flex-col xl:flex-row justify-between items-start xl:items-center text-xs text-slate-500 gap-4 w-full">
            <div className="flex flex-wrap gap-4">
              {/* 5★ Pity Ring Widget */}
              <div className="flex items-center gap-3 bg-black/45 border border-white/10 p-2.5 rounded-xl shadow-inner backdrop-blur-sm">
                <div className="relative w-14 h-14 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      className="stroke-slate-800"
                      strokeWidth="3.5"
                      fill="transparent"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      className={`transition-all duration-500 ${
                        activePity5 >= 75
                          ? 'stroke-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]'
                          : 'stroke-cyan-400 drop-shadow-[0_0_6px_rgba(34,211,238,0.5)]'
                      }`}
                      strokeWidth="3.5"
                      fill="transparent"
                      strokeDasharray={2 * Math.PI * 22}
                      strokeDashoffset={2 * Math.PI * 22 * (1 - Math.min(activePity5 / FIVE_STAR_HARD_PITY, 1))}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className={`absolute font-mono font-black text-xs ${activePity5 >= 75 ? 'text-amber-400' : 'text-cyan-400'}`}>
                    {activePity5}
                  </span>
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">5★ Pity Status</span>
                  <span className="text-[10.5px] font-black font-mono text-slate-100">{activePity5} <span className="text-slate-400">/ {FIVE_STAR_HARD_PITY}</span></span>
                  <span className={`text-[8.5px] font-bold tracking-tight font-mono uppercase ${activePity5 >= 75 ? 'text-amber-400 animate-pulse' : 'text-slate-400'}`}>
                    {Math.max(1, FIVE_STAR_HARD_PITY - activePity5)} to guaranteed
                  </span>
                  {activeBanner.type === 'character' && (
                    <span className={`text-[8.5px] font-bold tracking-tight font-mono uppercase mt-0.5 ${
                      activeBanner.id === 'char_banner_2'
                        ? 'text-indigo-400 font-extrabold'
                        : bannerGuaranteed5Star[activeBanner.id] 
                          ? 'text-emerald-400 font-extrabold' 
                          : 'text-slate-500'
                    }`}>
                      {activeBanner.id === 'char_banner_2'
                        ? '✨ RANDOM STANDARD 5★ DROP'
                        : bannerGuaranteed5Star[activeBanner.id] 
                          ? '✨ NEXT 5★ GUARANTEED FEATURED' 
                          : '⚖️ 50/50 FEATURED CHANCE'}
                    </span>
                  )}
                </div>
              </div>

              {/* 4★ Pity Ring Widget */}
              <div className="flex items-center gap-3 bg-black/45 border border-white/10 p-2.5 rounded-xl shadow-inner backdrop-blur-sm">
                <div className="relative w-14 h-14 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      className="stroke-slate-800"
                      strokeWidth="3.5"
                      fill="transparent"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r="22"
                      className="stroke-purple-400 drop-shadow-[0_0_6px_rgba(168,85,247,0.5)] transition-all duration-500"
                      strokeWidth="3.5"
                      fill="transparent"
                      strokeDasharray={2 * Math.PI * 22}
                      strokeDashoffset={2 * Math.PI * 22 * (1 - Math.min(activePity4 / FOUR_STAR_HARD_PITY, 1))}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-mono font-black text-xs text-purple-400">
                    {activePity4}
                  </span>
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">4★ Pity Status</span>
                  <span className="text-[10.5px] font-black font-mono text-slate-100">{activePity4} <span className="text-slate-400">/ {FOUR_STAR_HARD_PITY}</span></span>
                  <span className="text-[8.5px] font-bold tracking-tight font-mono uppercase text-slate-400">
                    {Math.max(1, FOUR_STAR_HARD_PITY - activePity4)} to guaranteed
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button 
                disabled={pulling}
                onClick={event => {
                  returnTo.current = event.currentTarget;
                  setShowRatesInfo(true);
                }}
                className="p-1.5 px-3 bg-[#0a0f1d] border border-white/10 hover:border-white/20 rounded-md flex items-center gap-1.5 hover:text-slate-200 transition-colors uppercase text-[9px] font-black tracking-wider cursor-pointer font-mono"
              >
                <Info className="w-3.5 h-3.5 text-slate-400" />
                <span>Summon rates</span>
              </button>
              <button 
                disabled={pulling}
                onClick={event => {
                  returnTo.current = event.currentTarget;
                  setHistoryPage(1);
                  setShowHistory(true);
                }}
                className="p-1.5 px-3 bg-[#0a0f1d] border border-white/10 hover:border-white/20 rounded-md flex items-center gap-1.5 hover:text-slate-200 transition-colors uppercase text-[9px] font-black tracking-wider cursor-pointer font-mono"
              >
                <History className="w-3.5 h-3.5 text-slate-400" />
                <span> Summons history</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right side live actions and results */}
        <div className="bg-[#060811]/65 p-5 border border-white/10 rounded-xl flex flex-col justify-between">
          <div className="space-y-4 flex-1">
            <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-white/10 pb-2 font-display">
              Celestial signal
            </h4>

            <div className="relative w-full h-[180px] bg-black/20 border border-white/5 rounded-lg overflow-hidden flex flex-col items-center justify-center">
              <GachaRadarScanner
                pullResults={currentPullResults}
                isScanning={animationPhase === 'radar'}
                onScanComplete={() => setAnimationPhase(phase => phase === 'radar' ? 'meteor' : phase)}
              />
              {animationPhase === 'radar' && (
                <button type="button" onClick={handleAnimationComplete}
                  className="absolute bottom-2 right-2 rounded-md border border-white/20 bg-slate-950/90 px-4 text-xs font-bold">
                  Skip Sequence
                </button>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
            <button
              onClick={event => {
                returnTo.current = event.currentTarget;
                executeWishPulls(1);
              }}
              disabled={pulling}
              className="bg-black/55 hover:bg-black/85 text-slate-200 border border-white/10 p-3 rounded-lg font-black text-[10px] uppercase tracking-widest flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <span>Single wish</span>
              <span className="text-[8.5px] text-slate-500 font-mono">160 GEMS</span>
            </button>

            <button
              onClick={event => {
                returnTo.current = event.currentTarget;
                executeWishPulls(10);
              }}
              disabled={pulling}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 p-3 rounded-lg font-black text-[11px] uppercase tracking-widest flex flex-col items-center justify-center gap-0.5 shadow-lg shadow-amber-400/10 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-1">
                <span>Summon x10</span>
                <span className="text-[8px] bg-red-500 text-white font-mono px-1 rounded-sm tracking-tight scale-90">-10%</span>
              </div>
              <div className="flex gap-1 text-[8.5px] font-mono font-black items-center">
                <span className="line-through text-slate-950/40">1600</span>
                <span className="text-red-700 font-bold">1440 GEMS</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Probability Modal info */}
      {showRatesInfo && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="summon-rates-title"
          className="summon-info fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/95 p-3"
          onClick={() => setShowRatesInfo(false)}
          onKeyDown={event => { if (event.key === 'Escape') setShowRatesInfo(false); }}>
          <div className="w-full max-w-md overflow-auto rounded-lg border border-white/15 bg-[#0c0f1b] px-5 pb-5 text-sm text-slate-300"
            onClick={event => event.stopPropagation()}>
            <div className="sticky top-0 flex items-center justify-between bg-[#0c0f1b] py-1">
              <h3 id="summon-rates-title" className="font-display font-black uppercase text-slate-100">Summon rates</h3>
              <button type="button" autoFocus aria-label="Close rates" onClick={() => setShowRatesInfo(false)}
                className="grid size-11 place-items-center"><X size={18} /></button>
            </div>
            {([5, 4, 3] as const).map(rarity => {
              const rate = rarity === 5 ? FIVE_STAR_BASE_RATE : rarity === 4 ? FOUR_STAR_BASE_RATE : 1 - FIVE_STAR_BASE_RATE - FOUR_STAR_BASE_RATE;
              return <div key={rarity} className="flex items-center justify-between border-t border-white/10 py-2">
                <b className={rarity === 5 ? 'text-amber-300' : rarity === 4 ? 'text-purple-300' : 'text-cyan-300'}>
                  {rarity}-star {activeBanner.type === 'character' ? 'hero' : 'weapon'}
                </b>
                <span>{(rate * 100).toFixed(1)}% base</span>
              </div>;
            })}
            <p className="mt-2">Each banner tracks its own pulls. A 5-star is guaranteed by pull {FIVE_STAR_HARD_PITY}.
              A 4-star is due at {FOUR_STAR_HARD_PITY} pulls. If both are due, the 5-star takes priority and the 4-star stays due.</p>
            <p className="mt-2 text-amber-200">{activeBanner.type === 'weapon'
              ? `Every 5-star is your selected weapon: ${selectedWeaponName}.`
              : activeBanner.id === 'char_banner_1'
                ? 'The featured hero has a 50% chance on a 5-star. If you miss, the next 5-star is guaranteed to be featured.'
                : 'Only standard heroes are included in this banner.'}</p>
          </div>
        </div>, document.body
      )}

      {/* Wish History Log */}
      {showHistory && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Summons history"
          onKeyDown={event => { if (event.key === 'Escape') setShowHistory(false); }}
          className="summon-info fixed inset-0 bg-slate-950/95 z-[80] flex items-center justify-center overflow-y-auto p-3" onClick={() => setShowHistory(false)}>
          <div className="bg-[#0c0f1b] max-w-md w-full border border-white/15 rounded-xl p-5 space-y-4 flex flex-col max-h-[calc(100vh-2rem)] shadow-[0_0_50px_rgba(0,0,0,0.8)] animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center border-b border-white/10 pb-2">
              <h3 className="text-xs font-black text-slate-100 uppercase tracking-widest flex items-center gap-2 font-display">
                <History className="w-4 h-4 text-emerald-400" />
                Summons history
              </h3>
              <button type="button" autoFocus aria-label="Close history" onClick={() => setShowHistory(false)} className="grid size-11 place-items-center text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[300px]">
              {pullHistoryList.length > 0 ? (
                (() => {
                  const itemsPerPage = 10;
                  const totalPages = Math.ceil(pullHistoryList.length / itemsPerPage) || 1;
                  const startIndex = (historyPage - 1) * itemsPerPage;
                  const paginatedHistory = pullHistoryList.slice(startIndex, startIndex + itemsPerPage);
                  return (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        {paginatedHistory.map((log, idx) => (
                          <div key={idx} className="p-2 bg-black/45 rounded border border-white/5 flex justify-between items-center text-xs">
                            <div>
                              <span className="text-slate-200 font-extrabold uppercase text-[11px] tracking-tight">{log.name}</span>
                              <span className="text-[9px] text-slate-500 ml-2 font-mono">{log.time}</span>
                            </div>
                            <span className={`text-[9.5px] font-black px-2 py-0.5 rounded uppercase font-mono ${
                              log.rarity === 5 ? 'bg-amber-400/20 text-amber-400' : log.rarity === 4 ? 'bg-purple-400/20 text-purple-400' : 'bg-slate-800 text-slate-400'
                            }`}>
                              {log.rarity} Star
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Pagination Controls */}
                      <div className="flex justify-between items-center pt-3 border-t border-white/10 text-xs">
                        <button
                          disabled={historyPage === 1}
                          onClick={() => setHistoryPage(prev => Math.max(prev - 1, 1))}
                          className="px-3 py-1 bg-slate-900 border border-white/10 hover:border-white/20 hover:text-white rounded disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors uppercase font-mono text-[10px]"
                        >
                          Prev
                        </button>
                        <span className="text-slate-400 font-mono text-[10.5px]">
                          PAGE {historyPage} OF {totalPages}
                        </span>
                        <button
                          disabled={historyPage === totalPages}
                          onClick={() => setHistoryPage(prev => Math.min(prev + 1, totalPages))}
                          className="px-3 py-1 bg-slate-900 border border-white/10 hover:border-white/20 hover:text-white rounded disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors uppercase font-mono text-[10px]"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-16 text-slate-500 text-xs italic font-mono uppercase">
                  No summons yet.
                </div>
              )}
            </div>
          </div>
        </div>, document.body
      )}
    </div>
  );
}
