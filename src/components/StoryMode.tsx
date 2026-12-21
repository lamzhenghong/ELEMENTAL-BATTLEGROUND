import React, { useEffect, useRef, useState } from 'react';
import { STORY_CHAPTERS, STORY_STAGES, getStageSpec, getStageDialogue, getCharacterStoryScript, getStoryChoice, getStoryScene } from '../data/storyStages';
import { STORY_MEMORIES } from '../data/story';
import type { StoryChoiceDefinition, StoryChoiceSelections, StoryScene } from '../data/story';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import { ElementType, SaveState } from '../types';
import { Star, Swords, BookOpen, User, ArrowRight, Lock, Archive, SlidersHorizontal, ChevronLeft, ChevronRight, X, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import StoryMap from './StoryMap';
import StoryStage from './StoryStage';
import StoryCutscene from './StoryCutscene';
import { AetheriaAudioEngine } from '../utils/audio';
import { normalizeStoryProgress } from '../data/story/progress';
import { applyStoryChoice } from '../storyChoiceRules';
import { campaignBlocker, getStoryPayout, storyRecordKey } from '../utils/storySettlement';
import { formatCombatDuration } from '../utils/combatSessionPresentation';
import StoryMemoryArchive from './StoryMemoryArchive';
import CharacterRoleBadge from './CharacterRoleBadge';
import PortraitEffectFrame from './PortraitEffectFrame';
import SlidingTabMarker from './ui/SlidingTabMarker';
import HeroPortrait from './ui/HeroPortrait';
import { getCharacterBg } from '../data/heroArtwork';
import './StoryJournal.css';
import { personalizeCampaignScene } from '../utils/storyDialoguePersonalization';
import { getStoryArtwork } from '../data/story/artwork';
import { getArenaLocation } from '../utils/arenaLocation';
import { getCampaignResume } from '../utils/campaignResume';
import type { StoryBackgroundId } from '../data/story/types';

interface StoryModeProps {
  continueCampaign?: boolean;
  saveState: SaveState;
  onModifyCurrencies: (gems: number, mora: number, exp: number) => void;
  onAddItems: (itemType: 'char_xp' | 'ascension', amount: number) => void;
  onUpdateSaveState: (updater: (prev: SaveState) => SaveState) => void;
  onStartStoryBattle: (config: { stageId: string; isHardMode: boolean; isCharStory: boolean; choiceSelections: StoryChoiceSelections; charId?: string; act?: number }) => void;
  devCheatsEnabled: boolean;
  playerUsername?: string | null;
  motionIntensity?: number;
  screenShakeEnabled?: boolean;
  onShowAlert: (msg: string, sol: string, typ: 'error' | 'success' | 'info') => void;
}

export default function StoryMode({
  continueCampaign,
  saveState,
  onModifyCurrencies,
  onAddItems,
  onUpdateSaveState,
  onStartStoryBattle,
  devCheatsEnabled,
  playerUsername,
  motionIntensity,
  screenShakeEnabled,
  onShowAlert
}: StoryModeProps) {
  const [activeTab, setActiveTab] = useState<'campaign' | 'characters' | 'memories'>('campaign');
  const [entry] = useState(() => getCampaignResume(saveState.storyProgress?.completedStages));
  const [selectedChapter, setSelectedChapter] = useState(entry.chapter);
  const [hardSelected, setIsHardMode] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(
    continueCampaign && !entry.complete ? entry.stageId : null
  );
  const chapterStripRef = useRef<HTMLDivElement | null>(null);
  const chapterCardRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Character Stories Sub-state
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);
  const [storySearchQuery, setStorySearchQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [storyRarityFilter, setStoryRarityFilter] = useState<'All' | 3 | 4 | 5>('All');
  const [storyElementFilter, setStoryElementFilter] = useState<'All' | ElementType>('All');

  // Visual Novel Cutscene overlay states
  const [activeCutsceneScene, setActiveCutsceneScene] = useState<StoryScene | null>(null);
  const [activeCutsceneChoice, setActiveCutsceneChoice] = useState<StoryChoiceDefinition | null>(null);
  const [cutsceneCallback, setCutsceneCallback] = useState<((choiceSelections: StoryChoiceSelections) => void) | null>(null);

  const storyProgress = normalizeStoryProgress(saveState.storyProgress);
  const hardBlocker = campaignBlocker(storyProgress, `${selectedChapter}-1`, true, devCheatsEnabled);
  const isHardMode = hardSelected && !hardBlocker;
  const selectedRecord = selectedStageId ? storyRecordKey(selectedStageId, isHardMode) : '';

  useEffect(() => {
    AetheriaAudioEngine.setBgmContext(activeTab === 'campaign'
      ? 'story-map'
      : 'character-stories-memories');
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'campaign') return;
    const chapterStrip = chapterStripRef.current;
    const selectedCard = chapterCardRefs.current.get(selectedChapter);
    if (!chapterStrip || !selectedCard) return;

    const stripRect = chapterStrip.getBoundingClientRect();
    const cardRect = selectedCard.getBoundingClientRect();
    const unclampedLeft = chapterStrip.scrollLeft
      + cardRect.left
      - stripRect.left
      - (chapterStrip.clientWidth - cardRect.width) / 2;
    const targetLeft = Math.max(
      0,
      Math.min(unclampedLeft, chapterStrip.scrollWidth - chapterStrip.clientWidth)
    );

    chapterStrip.scrollTo({
      left: targetLeft,
      behavior: 'smooth'
    });
  }, [activeTab, selectedChapter]);

  // Helper: check if a chapter is unlocked
  const isChapterUnlocked = (chapId: number) => {
    if (devCheatsEnabled || chapId === 1) return true;
    // Chapter N-1 stage 5 must be completed
    const prevChapLastStage = `${chapId - 1}-5`;
    return storyProgress.completedStages.includes(prevChapLastStage);
  };

  const handleSelectStage = (stageId: string) => {
    AetheriaAudioEngine.playClick();
    setSelectedStageId(stageId);
  };

  const handleDeployStage = (stageId: string, hardModeActive: boolean) => {
    setSelectedStageId(null);
    AetheriaAudioEngine.playClick();

    const choiceSelections = { ...storyProgress.storyChoices };
    const authoredScene = getStoryScene(stageId, 'before', choiceSelections);
    const dialogue = getStageDialogue(stageId);
    const sourceScene = authoredScene.slides.length > 0
      ? authoredScene
      : { slides: dialogue?.before ?? [], backgroundId: authoredScene.backgroundId };
    const scene = personalizeCampaignScene(sourceScene, playerUsername);
    const choice = getStoryChoice(stageId);
    const startBattle = (nextChoices: StoryChoiceSelections) => {
      onStartStoryBattle({
        stageId,
        isHardMode: hardModeActive,
        isCharStory: false,
        choiceSelections: nextChoices,
      });
    };

    if (scene.slides.length > 0) {
      // Trigger VN cutscene
      setActiveCutsceneScene(scene);
      setActiveCutsceneChoice(choice ?? null);
      setCutsceneCallback(() => startBattle);
    } else {
      startBattle(choiceSelections);
    }
  };

  // Character Stories logic
  const handlePlayCharStoryAct = (charId: string, act: number) => {
    AetheriaAudioEngine.playClick();
    const completedCount = storyProgress.completedCharacterStoryActs[charId] || 0;
    if (!devCheatsEnabled && completedCount < act - 1) {
      onShowAlert(
        'Character Story Locked',
        `Clear Act ${act - 1} before starting this optional side battle.`,
        'info'
      );
      return;
    }

    const stageId = `char-${charId}-${act}`;
    const choiceSelections = { ...storyProgress.storyChoices };
    const authoredScene = getStoryScene(stageId, 'before', choiceSelections);
    const script = getCharacterStoryScript(charId, act);
    const scene = authoredScene.slides.length > 0
      ? authoredScene
      : { slides: script.before, backgroundId: authoredScene.backgroundId };
    const choice = getStoryChoice(stageId);
    const startBattle = (nextChoices: StoryChoiceSelections) => {
      onStartStoryBattle({
        stageId,
        isHardMode: false,
        isCharStory: true,
        choiceSelections: nextChoices,
        charId,
        act,
      });
    };

    if (scene.slides.length > 0) {
      setActiveCutsceneScene(scene);
      setActiveCutsceneChoice(choice ?? null);
      setCutsceneCallback(() => startBattle);
    } else {
      startBattle(choiceSelections);
    }
  };

  const handleCutsceneChoice = (decisionId: string, optionId: string) => {
    const decision = activeCutsceneChoice;
    if (!decision || decision.id !== decisionId) return;

    const nextChoices = applyStoryChoice(storyProgress.storyChoices, decision.id, optionId);
    onUpdateSaveState(prev => ({
      ...prev,
      storyProgress: {
        ...normalizeStoryProgress(prev.storyProgress),
        storyChoices: nextChoices,
      },
    }));

    const cb = cutsceneCallback;
    setActiveCutsceneScene(null);
    setActiveCutsceneChoice(null);
    setCutsceneCallback(null);
    if (cb) cb(nextChoices);
  };

  const ownedCharacters = [...PLAYABLE_CHARACTERS]
    .filter((c) => saveState.unlockedCharacterIds.includes(c.id))
    .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));

  const filteredStoryCharacters = ownedCharacters.filter((c) => {
    const query = storySearchQuery.trim().toLowerCase();
    const matchesSearch = query === '' ||
      c.name.toLowerCase().includes(query) ||
      c.element.toLowerCase().includes(query) ||
      c.weaponType.toLowerCase().includes(query);
    const matchesRarity = storyRarityFilter === 'All' || c.rarity === storyRarityFilter;
    const matchesElement = storyElementFilter === 'All' || c.element === storyElementFilter;
    return matchesSearch && matchesRarity && matchesElement;
  });

  const selectedHero = filteredStoryCharacters.find(hero => hero.id === selectedCharId) ?? filteredStoryCharacters[0];
  const filterSummary = [
    storyRarityFilter !== 'All' && `${storyRarityFilter} Star`,
    storyElementFilter !== 'All' && storyElementFilter,
  ].filter(Boolean).join(' / ');

  const scrollChapters = (direction: number) => {
    const strip = chapterStripRef.current;
    if (!strip) return;
    strip.scrollBy({
      left: direction * strip.clientWidth * .8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  const handleChapterStripWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    const strip = chapterStripRef.current;
    if (!strip) return;

    const usesHorizontalAxis = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = usesHorizontalAxis ? event.deltaX : event.shiftKey ? event.deltaY : 0;
    if (delta === 0) return;

    const maxScrollLeft = strip.scrollWidth - strip.clientWidth;
    const canMove = delta < 0 ? strip.scrollLeft > 0 : strip.scrollLeft < maxScrollLeft;
    if (!canMove) return;

    event.preventDefault();
    strip.scrollLeft += delta;
  };

  return (
    <div className="story-journal select-none relative">
      {/* Cutscene overlay */}
      <AnimatePresence>
        {activeCutsceneScene && (
          <StoryCutscene
            scene={activeCutsceneScene}
            motionIntensity={motionIntensity}
            screenShakeEnabled={screenShakeEnabled}
            choice={activeCutsceneChoice ?? undefined}
            onChoice={handleCutsceneChoice}
            onComplete={() => {
              const cb = cutsceneCallback;
              const choiceSelections = { ...storyProgress.storyChoices };
              setActiveCutsceneScene(null);
              setActiveCutsceneChoice(null);
              setCutsceneCallback(null);
              if (cb) cb(choiceSelections);
            }}
          />
        )}
      </AnimatePresence>

      {/* Primary campaign tabs */}
      <div className="menu-tab-rail grid grid-cols-3 bg-[#0b0f19]/80 border border-white/10 p-1 rounded-xl w-full md:flex md:w-fit gap-1 shadow-lg backdrop-blur-md">
        <SlidingTabMarker selection={activeTab} />
        <button
          type="button"
          aria-pressed={activeTab === 'campaign'}
          onClick={() => {
            setActiveTab('campaign');
            AetheriaAudioEngine.playClick();
          }}
          className={`min-h-12 flex-1 md:flex-initial py-2.5 px-2 sm:px-4 md:px-6 text-[9px] sm:text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            activeTab === 'campaign'
              ? 'bg-indigo-700 text-white shadow-[0_0_15px_rgba(99,102,241,0.3)]'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-white" />
          <span>Story Campaign</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'characters'}
          onClick={() => {
            setActiveTab('characters');
            AetheriaAudioEngine.playClick();
          }}
          className={`min-h-12 flex-1 md:flex-initial py-2.5 px-2 sm:px-4 md:px-6 text-[9px] sm:text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            activeTab === 'characters'
              ? 'bg-indigo-700 text-white shadow-[0_0_15px_rgba(99,102,241,0.3)]'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <User className="w-3.5 h-3.5 text-white" />
          <span>Character Stories</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'memories'}
          onClick={() => {
            setActiveTab('memories');
            AetheriaAudioEngine.playClick();
          }}
          className={`min-h-12 flex-1 md:flex-initial py-2.5 px-2 sm:px-4 md:px-6 text-[9px] sm:text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            activeTab === 'memories'
              ? 'bg-indigo-700 text-white shadow-[0_0_15px_rgba(99,102,241,0.3)]'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Archive className="w-3.5 h-3.5 text-white" />
          <span>Memory Archive</span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'campaign' && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            key="camp_tab"
            className="story-campaign">
            {/* Chapters Slider Carousel */}
            <section aria-label="Chapter selection">
              <div className="chapter-index">
                <h4>Chapters <span>{String(selectedChapter).padStart(2, '0')} / {STORY_CHAPTERS.length}</span></h4>
                <div>
                  <button type="button" aria-label="Scroll to earlier chapters" onClick={() => scrollChapters(-1)}><ChevronLeft /></button>
                  <button type="button" aria-label="Scroll to later chapters" onClick={() => scrollChapters(1)}><ChevronRight /></button>
                </div>
              </div>
              <div
                ref={chapterStripRef}
                role="region"
                aria-label="Campaign chapters"
                tabIndex={0}
                onWheel={handleChapterStripWheel}
                className="chapter-strip flex gap-3 overflow-x-auto overscroll-x-contain scrollbar-none snap-x snap-mandatory"
              >
                {STORY_CHAPTERS.map((chap) => {
                  const unlocked = isChapterUnlocked(chap.id);
                  const active = selectedChapter === chap.id;
                  // Choosing another chapter always returns to its Normal route.
                  const hard = active && isHardMode;
                  const completed = hard ? storyProgress.hardModeCompletedStages : storyProgress.completedStages;
                  const stages = [1, 2, 3, 4, 5].map(number => `${chap.id}-${number}`);
                  const cleared = stages.filter(id => completed.includes(id)).length;
                  const stars = stages.reduce((sum, id) => sum + (storyProgress.starRatings[storyRecordKey(id, hard)] || 0), 0);
                  const accent = getArenaLocation({ storyStageId: stages[0] }).accent;

                  return (
                    <button
                      key={chap.id}
                      ref={(node) => {
                        if (node) chapterCardRefs.current.set(chap.id, node);
                        else chapterCardRefs.current.delete(chap.id);
                      }}
                      type="button"
                      aria-pressed={active}
                      disabled={!unlocked}
                      onClick={() => {
                        if (chap.id !== selectedChapter) setIsHardMode(false);
                        setSelectedChapter(chap.id);
                        AetheriaAudioEngine.playClick();
                      }}
                      className="chapter-tile relative isolate w-[250px] sm:w-[260px] shrink-0 snap-center overflow-hidden text-left"
                      style={{ '--chapter-color': hard ? '#ff9d98' : accent } as React.CSSProperties}
                    >
                      <img src={getStoryArtwork(`chapter-${chap.id}` as StoryBackgroundId).src} alt="" loading="lazy" />
                      <span className="chapter-tile__number">
                        {hard ? 'Hard ' : ''}Chapter {String(chap.id).padStart(2, '0')}
                        {!unlocked && <Lock size={14} aria-hidden="true" />}
                      </span>
                      <strong>{chap.title}</strong>
                      {unlocked ? (
                        <span className="chapter-tile__progress">
                          <Star size={13} fill="currentColor" aria-label="Stars" /> {stars}/15
                          <span>{cleared}/5 stages</span>
                        </span>
                      ) : <span className="chapter-tile__requirement">Clear stage {chap.id - 1}-5</span>}
                      <span className="chapter-tile__track" aria-hidden="true"><span style={{ width: `${cleared * 20}%` }} /></span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Campaign map screen container */}
            <div className="space-y-4">
              <div className="chapter-summary">
                <div>
                  <h3 className="text-xl font-black text-white font-display uppercase tracking-wide">
                    Chapter {selectedChapter}: {STORY_CHAPTERS[selectedChapter - 1]?.title}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {STORY_CHAPTERS[selectedChapter - 1]?.desc}
                  </p>
                </div>

                {/* Hard Mode Toggle */}
                <div className="chapter-difficulty">
                  <span>{isHardMode ? 'Hard' : 'Normal'}</span>
                  <button
                    disabled={Boolean(hardBlocker)}
                    aria-pressed={isHardMode}
                    onClick={() => {
                      setIsHardMode(!isHardMode);
                      AetheriaAudioEngine.playClick();
                    }}
                    className={`min-h-11 font-bold text-xs px-3 py-2 rounded border transition-colors disabled:cursor-not-allowed ${
                      hardBlocker ? 'border-white/15 bg-slate-800 text-slate-300'
                        : isHardMode ? 'border-rose-400/50 bg-rose-950 text-rose-200'
                        : 'border-indigo-400/50 bg-indigo-950 text-indigo-100'
                    }`}
                  >
                    {hardBlocker ?? (isHardMode ? 'Switch to Normal' : 'Switch to Hard Mode')}
                  </button>
                </div>
              </div>

              {/* Story Map rendering */}
              <StoryMap
                chapter={selectedChapter}
                completedStages={storyProgress.completedStages}
                starRatings={storyProgress.starRatings}
                onSelectStage={handleSelectStage}
                devCheatsEnabled={devCheatsEnabled}
                isHardMode={isHardMode}
                hardModeCompletedStages={storyProgress.hardModeCompletedStages || []}
              />
            </div>
          </motion.div>
        )}

        {activeTab === 'characters' && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            key="char_tab"
            className="hero-journal"
          >
            {/* Left Column: owned character list */}
            <div className="story-roster">
              <h4>Heroes <span>{filteredStoryCharacters.length}/{ownedCharacters.length}</span></h4>
              <div className="story-filters">
                <div className="relative">
                  <input
                    type="text"
                    aria-label="Search character stories"
                    value={storySearchQuery}
                    onChange={(e) => setStorySearchQuery(e.target.value)}
                    placeholder="Search character stories..."
                    className="w-full rounded-lg border border-white/10 bg-black/35 px-3 py-2 pr-8 text-[10px] font-bold uppercase tracking-wide text-slate-200 placeholder-slate-600 outline-none transition-all focus:border-indigo-400/70"
                  />
                  {storySearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setStorySearchQuery('');
                        AetheriaAudioEngine.playClick();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-500 transition-colors hover:text-slate-200"
                      aria-label="Clear character story search"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <button type="button" className="story-filter-toggle" aria-expanded={filtersOpen}
                  aria-controls="story-filter-options" aria-label={filterSummary ? 'Filters: ' + filterSummary : 'Filters'}
                  onClick={() => setFiltersOpen(open => !open)}>
                  <SlidersHorizontal size={15} aria-hidden="true" /> {filterSummary || 'Filters'}
                </button>
                <div id="story-filter-options" className="story-filter-options">
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Rarity">
                  {(['All', 5, 4, 3] as const).map((rarity) => (
                    <button
                      key={rarity}
                      type="button"
                      aria-pressed={storyRarityFilter === rarity}
                      onClick={() => {
                        setStoryRarityFilter(rarity);
                        AetheriaAudioEngine.playClick();
                      }}
                      className={`px-2 py-1 rounded-md border text-[8px] font-black uppercase tracking-wider transition-all ${
                        storyRarityFilter === rarity
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-black/30 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {rarity === 'All' ? 'All' : `${rarity} Star`}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Element">
                  {(['All', 'Pyro', 'Hydro', 'Cryo', 'Electro', 'Anemo', 'Geo', 'Dendro'] as const).map((element) => (
                    <button
                      key={element}
                      type="button"
                      aria-pressed={storyElementFilter === element}
                      onClick={() => {
                        setStoryElementFilter(element);
                        AetheriaAudioEngine.playClick();
                      }}
                      className={`px-2 py-1 rounded-md border text-[8px] font-black uppercase tracking-wider transition-all ${
                        storyElementFilter === element
                          ? 'bg-indigo-500 text-white border-indigo-300'
                          : 'bg-black/30 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {element}
                    </button>
                  ))}
                  </div>
                </div>
              </div>
              <div className="story-roster__list" aria-label="Story heroes" role="group">
                {filteredStoryCharacters.map((char) => {
                  const isSelected = selectedHero?.id === char.id;
                  const completedCount = storyProgress.completedCharacterStoryActs[char.id] || 0;

                  return (
                    <button
                      key={char.id}
                      type="button" aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedCharId(char.id);
                        AetheriaAudioEngine.playClick();
                      }}
                      className="story-hero"
                    >
                      <div className="flex items-center gap-2">
                        <PortraitEffectFrame
                          characterId={char.id}
                          element={char.element}
                          unlockedPortraits={saveState.characterPortraits || {}}
                          characterIsUnlocked={saveState.unlockedCharacterIds.includes(char.id)}
                          className={`w-11 h-11 shrink-0 rounded-lg flex items-center justify-center text-slate-950 font-black text-xs ${char.avatarPlaceholder}`}
                        >
                          <HeroPortrait hero={char} />
                        </PortraitEffectFrame>
                        <div className="min-w-0">
                          <strong>{char.name}</strong>
                          <span className="story-hero__acts">
                            <CharacterRoleBadge role={char.role} compact /> Acts {completedCount}/3
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Character Acts detail sheet */}
            <div className="min-w-0">
              {selectedHero ? (() => {
                const char = selectedHero;
                const completedCount = storyProgress.completedCharacterStoryActs[char.id] || 0;

                const acts = [
                  { index: 1, title: 'Act I: Origin Mythos', encounterType: 'Normal' },
                  { index: 2, title: 'Act II: Memory Pressure', encounterType: 'Elite' },
                  { index: 3, title: 'Act III: Final Memory', encounterType: 'Boss' }
                ];

                return (
                  <div className="story-acts">
                    <header className="story-hero-art">
                      <img src={getCharacterBg(char.id, char.element)} alt="" />
                      <div>
                        <span>{char.title}</span>
                        <h3>{char.name}</h3>
                        <p>{char.element} / {char.weaponType}</p>
                      </div>
                    </header>
                    <div className="story-act-list">
                      {acts.map((act) => {
                        const isUnlocked = completedCount >= act.index - 1 || devCheatsEnabled;
                        const isCompleted = completedCount >= act.index;
                        const actId = `char-${char.id}-${act.index}`;
                        const payout = getStoryPayout(storyProgress, actId, false, storyProgress.storyChoices);
                        const best = storyProgress.fastestClearTimes[actId];

                        let cardClass = 'border-white/5 bg-slate-950/20 text-slate-500';
                        if (isUnlocked) {
                          cardClass = isCompleted
                            ? 'border-emerald-500/20 bg-slate-950/40 text-slate-300'
                            : 'border-indigo-500/40 bg-indigo-950/10 text-white';
                        }

                        return (
                          <div
                            key={act.index}
                            className={`story-act ${cardClass}`}
                          >
                            <div className="space-y-2">
                              <h4 className="font-extrabold text-sm font-display uppercase">{act.title}</h4>
                              <div className="flex flex-wrap gap-1.5 text-[9px] font-black uppercase tracking-wide font-mono">
                                <span className="rounded border border-indigo-500/25 bg-indigo-500/10 px-2 py-1 text-indigo-300">
                                  {act.encounterType}
                                </span>
                                {payout.firstClear ? (
                                  <>
                                    <span className="rounded border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-amber-300">{payout.mora.toLocaleString()} Mora</span>
                                    <span className="rounded border border-cyan-500/25 bg-cyan-500/10 px-2 py-1 text-cyan-300">{payout.gems} Gems</span>
                                  </>
                                ) : (
                                  <span className="text-emerald-300">{best ? `Best ${formatCombatDuration(best)}` : 'Rewards collected'}</span>
                                )}
                              </div>
                            </div>

                            {isUnlocked ? (
                              !isCompleted ? (
                                <button
                                  onClick={() => handlePlayCharStoryAct(char.id, act.index)}
                                  className="play-story-act"
                                >
                                  <Swords size={16} aria-hidden="true" /> Play Act
                                </button>
                              ) : (
                                <button type="button" onClick={() => handlePlayCharStoryAct(char.id, act.index)} className="story-act-replay">
                                  <CheckCircle2 size={16} aria-hidden="true" /> Replay Act
                                </button>
                              )
                            ) : (
                              <div className="flex items-center gap-1 text-[10px] text-slate-400 font-bold font-mono uppercase shrink-0">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Locked</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })() : (
                <p className="story-no-results" aria-live="polite">
                  {ownedCharacters.length ? 'No character stories match this search.' : 'Unlock a hero to open their story.'}
                </p>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'memories' && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            key="memory_tab"
          >
            <StoryMemoryArchive
              entries={STORY_MEMORIES}
              unlockedLoreEntries={storyProgress.unlockedLoreEntries}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage Details Dialog Overlay */}
      <AnimatePresence>
        {selectedStageId && (
          <StoryStage
            stageId={selectedStageId}
            storyChoices={storyProgress.storyChoices}
            progress={storyProgress}
            previousStars={storyProgress.starRatings[selectedRecord] || 0}
            bestClearSecs={storyProgress.fastestClearTimes[selectedRecord]}
            onDeploy={handleDeployStage}
            onClose={() => setSelectedStageId(null)}
            isHardMode={isHardMode}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
