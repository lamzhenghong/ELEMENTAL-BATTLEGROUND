import React, { useState, useEffect, useRef } from 'react';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import type { RogueRun, SaveState } from '../types';
import { createPortal } from 'react-dom';
import { useGameOverlay } from './ui/useGameOverlay';
import ElementSigil from './ElementSigil';
import './RogueDungeon.css';
import { 
  Trophy, ShieldAlert, Sparkles, Heart, Zap, Play, ArrowRight, Award,
  Check, Crown, Swords, Sword,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AetheriaAudioEngine } from '../utils/audio';
import CombatArena from './CombatArena';
import { formatCombatDuration, getImprovedClearTime } from '../utils/combatSessionPresentation';
import { LanguageType } from '../utils/i18n';
import type { MobileControlLayout } from '../utils/mobileControlLayout';
import { getProgressStorage, reportSaveProblem } from '../save/browserStorage';
import {
  DUNGEON_BUFFS, ROGUE_MAP as dungeonMap, advanceRogueRoom, chooseRogueBuff, createRogueAttempt,
  importLegacyRogueRun, replaceRogueRun, restRogueRoom, rogueMaxHp, rogueParty, roguePartyHp,
  settleRogueRoom, shuffleBlessings, startRogueRun,
} from '../utils/rogueRun';

const roomSymbols = { battle: Sword, elite: Swords, rest: Heart, boss: Crown };
const roomNames = { battle: 'Skirmish', elite: 'Elite guard', rest: 'Rest site', boss: 'Final guardian' };

interface RogueDungeonProps {
  saveState: SaveState;
  onUpdateRun: (update: (prev: SaveState) => SaveState) => void;
  onRoomPaid: (before: SaveState, after: SaveState) => void;
  onBackToMenu: () => void;
  onExitToWiki?: () => void;
  devCheatsEnabled?: boolean;
  playerLevel?: number;
  screenShakeEnabled?: boolean;
  motionIntensity?: number;
  hapticsEnabled?: boolean;
  combatSpeed?: number;
  fpsLimit?: '60' | 'none';
  language?: LanguageType;
  activeDamageSkin?: string;
  disableGameplayCutscenes?: boolean;
  mobileControlLayout: MobileControlLayout;
}

export default function RogueDungeon({
  saveState,
  onUpdateRun,
  onRoomPaid,
  onBackToMenu,
  onExitToWiki,
  devCheatsEnabled = false,
  playerLevel = 1,
  screenShakeEnabled = true,
  motionIntensity = 70,
  hapticsEnabled = true,
  combatSpeed = 1.0,
  fpsLimit = '60',
  language = 'en',
  activeDamageSkin = 'Default',
  disableGameplayCutscenes = false,
  mobileControlLayout,
}: RogueDungeonProps) {
  const { characterLevels, characterEquippedWeapon, inventoryWeapons, inventoryArtifacts,
    characterEquippedArtifacts, characterPortraits, unlockedCharacterIds: ownedCharacterIds } = saveState;
  const deepestRoom = saveState.stats.highScoreRogueRoom || 0;
  const fastestClearSecs = saveState.stats.fastestRogueClearSecs;
  const partyIds = rogueParty(saveState);
  const run = saveState.rogueRun;
  const { currentRoomIdx = 0, runFinished, completedRunDurationSecs = null,
    completedRunIsNewRecord } = run ?? {};
  const currentRoomType = dungeonMap[currentRoomIdx];
  const [battle, setBattle] = useState<ReturnType<typeof createRogueAttempt> | null>(null);
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  const pendingReceipt = useRef<SaveState | null>(null);
  const abandonButton = useRef<HTMLButtonElement>(null);
  useGameOverlay(showAbandonConfirm, abandonButton);

  useEffect(() => {
    if (!battle) AetheriaAudioEngine.setBgmContext('rogue-exploration');
  }, [battle]);

  useEffect(() => {
    if (run !== undefined) return;
    try {
      const legacy = getProgressStorage()?.getItem('aetheria_ruins_save_v1');
      if (legacy != null) onUpdateRun(prev => importLegacyRogueRun(prev, legacy));
    } catch {
      reportSaveProblem('unavailable');
    }
  }, [run, onUpdateRun]);

  useEffect(() => {
    const before = pendingReceipt.current;
    if (battle || !before || before.rogueRun === run) return;
    pendingReceipt.current = null;
    if (run?.roomCompleted && run.currentRoomIdx === before.rogueRun?.currentRoomIdx) {
      onRoomPaid(before, saveState);
    }
  }, [battle, run, saveState, onRoomPaid]);

  const changeRun = (next: RogueRun | null) => onUpdateRun(prev => replaceRogueRun(prev, run, next));

  const handleStartRun = () => {
    if (!partyIds.length || run) return;
    AetheriaAudioEngine.playClick();
    const now = Date.now();
    onUpdateRun(prev => startRogueRun(prev, now));
  };

  const handleRestChoice = (type: 'heal' | 'ult') => {
    if (!run) return;
    AetheriaAudioEngine.playWaveClear();
    changeRun(restRogueRoom(saveState, run, type));
  };

  const handleSelectBuff = (name: string) => {
    if (!run) return;
    AetheriaAudioEngine.playUltimate();
    changeRun(chooseRogueBuff(run, name));
  };

  const handleProceedNextRoom = () => {
    if (!run) return;
    AetheriaAudioEngine.playClick();
    changeRun(advanceRogueRoom(run, shuffleBlessings()));
  };

  const finishBattle = (victory: boolean, hp: Record<string, number>, ult: Record<string, number>) => {
    const result = battle?.finish(victory, hp, ult, Date.now(), Math.random());
    if (!result) return;
    if (victory) pendingReceipt.current = saveState;
    onUpdateRun(prev => settleRogueRoom(prev, result));
  };

  if (runFinished && !battle) {
    const isWin = runFinished === 'victory';
    const improvedClearTime = completedRunDurationSecs === null
      ? undefined
      : getImprovedClearTime(fastestClearSecs, completedRunDurationSecs);
    const bestClearSecs = improvedClearTime ?? fastestClearSecs ?? completedRunDurationSecs;
    return (
      <div className="bg-[#0b0f19]/85 border border-white/10 rounded-xl p-8 max-w-lg mx-auto text-center space-y-6 shadow-[0_10px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center border-2 mx-auto ${
          isWin ? 'bg-amber-500/10 border-amber-400 shadow-[0_0_35px_rgba(245,158,11,0.25)]' : 'bg-red-500/10 border-red-500 shadow-[0_0_35px_rgba(239,68,68,0.25)]'
        }`}>
          {isWin ? <Award className="w-10 h-10 text-amber-400" /> : <ShieldAlert className="w-10 h-10 text-red-500 animate-pulse" />}
        </div>

        <div className="space-y-1">
          <h3 className={`text-2xl font-black font-display tracking-widest uppercase ${
            isWin ? 'text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-300' : 'text-red-500'
          }`}>
            {isWin ? 'Ruins cleared' : 'Run ended'}
          </h3>
          <p className="text-slate-400 text-xs font-mono uppercase tracking-wide">
            {isWin ? 'All 10 rooms cleared.' : `Party defeated in room ${currentRoomIdx + 1}/10`}
          </p>
        </div>

        {isWin ? (
          <div className="border border-white/5 bg-slate-950/50 p-4 rounded-xl space-y-3 font-mono">
            <span className="text-[10px] text-slate-500 uppercase block font-black border-b border-white/5 pb-1">Clear bonus</span>
            <div className="flex justify-around text-xs">
              <span className="text-amber-400 font-extrabold flex items-center gap-1">💎 +500 GEMS</span>
              <span className="text-yellow-500 font-extrabold flex items-center gap-1">🪙 +20,000 MORA</span>
            </div>
            {completedRunDurationSecs !== null && (
              <div className="grid grid-cols-2 gap-2 text-left text-[10px]">
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-2">
                  <span className="block text-[8px] uppercase text-slate-400">CLEAR TIME</span>
                  <span className="font-black text-cyan-300">{formatCombatDuration(completedRunDurationSecs)}</span>
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2">
                  <span className="block text-[8px] uppercase text-slate-400">BEST TIME</span>
                  <span className="font-black text-amber-300">{formatCombatDuration(bestClearSecs ?? completedRunDurationSecs)}</span>
                </div>
                {completedRunIsNewRecord && (
                  <div className="col-span-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2 text-center font-black uppercase text-emerald-300">
                    NEW RECORD
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-300 italic max-w-sm mx-auto leading-relaxed uppercase">
            You keep all rewards from cleared rooms.
          </p>
        )}

        <button
          onClick={() => {
            AetheriaAudioEngine.playClick();
            changeRun(null);
          }}
          className={`w-full p-3 font-black text-xs uppercase tracking-widest rounded-lg cursor-pointer transition-all ${
            isWin 
              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md shadow-amber-400/20' 
              : 'bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200'
          }`}
        >
          Back to ruins
        </button>
      </div>
    );
  }

  if (run) {
    const { runPartyIds, partyHp, activeBuffs, roomCompleted, roomBuffChosen, offeredBuffs } = run;
    if (battle) {
      return (
        <CombatArena 
          partyIds={runPartyIds}
          onChangeParty={() => {}}
          onEarnRewards={battle.onEarnRewards}
          onIncrementStat={battle.onIncrementStat}
          ownedCharacterIds={ownedCharacterIds}
          characterLevels={characterLevels}
          characterEquippedWeapon={characterEquippedWeapon}
          inventoryWeapons={inventoryWeapons}
          inventoryArtifacts={inventoryArtifacts}
          characterEquippedArtifacts={characterEquippedArtifacts}
          characterPortraits={characterPortraits}
          dungeonMode={true}
          dungeonBuffs={activeBuffs}
          dungeonPartyHp={battle.entryHp}
          dungeonPartyUlt={battle.run.partyUlt}
          dungeonRoomType={currentRoomType === 'elite' ? 'elite' : currentRoomType === 'boss' ? 'boss' : 'battle'}
          dungeonRoomIdx={currentRoomIdx}
          onDungeonAttemptChange={battle.run !== run ? undefined : (event, party) => {
            if (event === 'ready') battle.reset();
            else if (event === 'defeat') finishBattle(false, {}, {});
            else finishBattle(true,
              Object.fromEntries(party.map(hero => [hero.id, hero.currentHp])),
              Object.fromEntries(party.map(hero => [hero.id, hero.ultimateEnergy])),
            );
          }}
          onDungeonBattleEnd={(victory, hp, ult) => {
            finishBattle(victory, hp, ult);
            setBattle(current => current === battle ? null : current);
          }}
          saveState={{ stats: { highScoreRogueRoom: deepestRoom, fastestRogueClearSecs: fastestClearSecs } }}
          onExitToWiki={onExitToWiki && (() => {
            battle.discard();
            onExitToWiki();
          })}
          activeDamageSkin={activeDamageSkin}
          devCheatsEnabled={devCheatsEnabled}
          playerLevel={playerLevel}
          screenShakeEnabled={screenShakeEnabled}
          motionIntensity={motionIntensity}
          hapticsEnabled={hapticsEnabled}
          combatSpeed={combatSpeed}
          fpsLimit={fpsLimit}
          language={language}
          disableGameplayCutscenes={disableGameplayCutscenes}
          mobileControlLayout={mobileControlLayout}
        />
      );
    }

    return (
      <div id="dungeon_run_container">
        <aside className="ruins-status">
          <h3>Party status <span>{runPartyIds.length}/4</span></h3>
          <div className="ruins-roster">
            {runPartyIds.map(id => {
              const hero = PLAYABLE_CHARACTERS.find(c => c.id === id);
              if (!hero) return null;
              const max = rogueMaxHp(saveState, id);
              const hp = Math.ceil(Math.min(partyHp[id], max));
              const charge = Math.floor(run.partyUlt[id] / 80 * 100);
              return (
                <div key={id} className="ruins-hero" data-fallen={hp <= 0} title={hero.name}>
                  <ElementSigil element={hero.element} />
                  <b>{hero.name.split(' ')[0]}</b>
                  <span>{hp > 0 ? `${hp} / ${max}` : 'Fallen'}</span>
                  <span title="Burst energy" aria-label={`Burst energy ${charge}%`}><Zap size={12} />{charge}%</span>
                  <div aria-hidden="true"><i style={{width: `${(hp / max) * 100}%`}} /></div>
                </div>
              );
            })}
          </div>
          <div className="ruins-blessings">
            <Sparkles size={14} aria-hidden="true" />
            {activeBuffs.length === 0 ? <span>Blessings in rooms 5 &amp; 10</span> :
              activeBuffs.map(name => <b key={name} title={DUNGEON_BUFFS.find(buff => buff.name === name)?.desc}>{name}</b>)}
          </div>
          <button ref={abandonButton} type="button" onClick={() => setShowAbandonConfirm(true)}>
            Abandon run
          </button>
        </aside>

        <div className="ruins-path">
          <div className="ruins-map">
            <h3>Rogue Ruins <span>Room {currentRoomIdx + 1} / {dungeonMap.length}</span></h3>
            <ol aria-label="Ruins route">
              {dungeonMap.map((type, idx) => {
                const passed = idx < currentRoomIdx || (idx === currentRoomIdx && roomCompleted);
                const Icon = passed ? Check : roomSymbols[type];
                const label = `Room ${idx + 1} · ${type}${passed ? ' cleared' : ''}`;
                return (
                  <li key={idx} title={label} aria-current={idx === currentRoomIdx ? 'step' : undefined}
                    data-type={type} data-cleared={passed}>
                    <Icon aria-hidden="true" />
                    <span className="sr-only">{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="ruins-room" data-event={roomBuffChosen ? currentRoomType : 'blessing'}>
            <AnimatePresence mode="wait">
              
              {/* Room Choice Selected UI */}
              {!roomCompleted ? (
                <motion.div
                  key={!roomBuffChosen ? "room_buff_select" : "room_active"}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  className="w-full text-center space-y-6"
                >
                  
                  {/* Buff Selection step (if not chosen yet) */}
                  {!roomBuffChosen ? (
                    <div className="space-y-6 w-full">
                      <div className="space-y-1">
                        <span className="text-[9px] bg-amber-400/10 text-amber-400 border border-amber-400/30 px-2 py-0.5 rounded uppercase tracking-wider font-mono font-black animate-pulse">
                          ROOM {currentRoomIdx + 1}
                        </span>
                        <h4 className="text-lg font-black text-slate-100 uppercase tracking-widest font-display">Choose a blessing</h4>
                        <p className="text-[10px] text-slate-400 max-w-sm mx-auto uppercase">Lasts for the rest of this run.</p>
                      </div>

                      <div className="ruins-offers">
                        {offeredBuffs.map((bName) => {
                          const buffObj = DUNGEON_BUFFS.find(db => db.name === bName);
                          return (
                            <button
                              key={bName}
                              onClick={() => handleSelectBuff(bName)}
                              className="bg-black/45 hover:bg-slate-900 border border-white/5 hover:border-indigo-500/40 p-4 rounded-xl text-center space-y-2 flex flex-col justify-between items-center transition-all duration-300 hover:scale-[1.03] active:scale-95 cursor-pointer group"
                            >
                              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 group-hover:border-indigo-400">
                                <Sparkles className="w-5 h-5 text-indigo-400" />
                              </div>
                              <span className="text-[11px] font-black text-slate-200 block uppercase tracking-tight">{bName}</span>
                              <p className="text-xs text-slate-300 leading-snug">{buffObj?.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Rest site Room */}
                      {currentRoomType === 'rest' && (
                        <div className="space-y-6 max-w-sm mx-auto">
                          <div className="space-y-1">
                            <span className="text-[9px] bg-cyan-400/10 text-cyan-400 border border-cyan-400/30 px-2 py-0.5 rounded uppercase tracking-wider font-mono font-black">
                              ROOM {currentRoomIdx + 1}
                            </span>
                            <h4 className="text-lg font-black text-slate-100 uppercase tracking-widest font-display">Aether Rest Site</h4>
                            <p className="text-[10px] text-slate-400 uppercase">Choose one recovery.</p>
                          </div>

                          <div className="grid grid-cols-1 gap-3 w-full">
                            <button
                              onClick={() => handleRestChoice('heal')}
                              className="bg-black/45 hover:bg-[#0c1912] border border-white/5 hover:border-emerald-500/40 p-4 rounded-xl flex items-center gap-4 transition-all duration-300 active:scale-95 cursor-pointer group"
                            >
                              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center group-hover:border-emerald-400">
                                <Heart className="w-5 h-5 text-emerald-400" />
                              </div>
                              <div className="text-left">
                                <span className="text-xs font-black text-slate-200 block uppercase tracking-wide">Restore Life Force</span>
                                <span className="text-[9px] text-slate-400 font-mono block">Revive and fully heal all heroes.</span>
                              </div>
                            </button>

                            <button
                              onClick={() => handleRestChoice('ult')}
                              className="bg-black/45 hover:bg-[#1a140b] border border-white/5 hover:border-amber-500/40 p-4 rounded-xl flex items-center gap-4 transition-all duration-300 active:scale-95 cursor-pointer group"
                            >
                              <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center group-hover:border-amber-400">
                                <Zap className="w-5 h-5 text-amber-400 animate-pulse" />
                              </div>
                              <div className="text-left">
                                <span className="text-xs font-black text-slate-200 block uppercase tracking-wide">Charge Celestial Bursts</span>
                                <span className="text-[9px] text-slate-400 font-mono block">Fill every hero’s Burst gauge.</span>
                              </div>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Battle / Elite / Boss trigger screen */}
                      {(currentRoomType === 'battle' || currentRoomType === 'elite' || currentRoomType === 'boss') && (
                        <div className="space-y-6 max-w-sm mx-auto">
                          <div className="space-y-1">
                            <span className={`text-[9px] border px-2 py-0.5 rounded uppercase tracking-wider font-mono font-black ${
                              currentRoomType === 'boss' ? 'bg-red-500/10 border-red-500/35 text-red-400 animate-pulse' :
                              currentRoomType === 'elite' ? 'bg-purple-500/10 border-purple-500/35 text-purple-400' :
                              'bg-indigo-500/10 border-indigo-500/35 text-indigo-400'
                            }`}>
                              Room {currentRoomIdx + 1} · {currentRoomType}
                            </span>
                            <h4 className="text-lg font-black text-slate-100 uppercase tracking-widest font-display">
                              {roomNames[currentRoomType]}
                            </h4>
                            <p className="text-[10px] text-slate-400 uppercase">{currentRoomType === 'boss' ? 'Defeat the boss to clear the ruins.' : 'Defeat all enemies to advance.'}</p>
                          </div>

                          <button
                            onClick={() => {
                              AetheriaAudioEngine.playClick();
                              setBattle(createRogueAttempt(run, roguePartyHp(saveState, run)));
                            }}
                            className={`w-full p-4 font-black text-xs uppercase tracking-widest rounded-xl cursor-pointer flex items-center justify-center gap-2 transition-all ${
                              currentRoomType === 'boss' 
                                ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-950/40 hover:scale-105'
                                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-lg shadow-indigo-950/40 hover:scale-105'
                            }`}
                          >
                            <Play className="w-4 h-4 fill-current" /> Enter battle
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="room_cleared"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="text-center space-y-5 max-w-sm mx-auto"
                >
                  <div className="w-14 h-14 bg-emerald-500/10 rounded-full border border-emerald-500/30 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16_185,129,0.15)]">
                    <Trophy className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-black text-emerald-400 uppercase tracking-widest font-display">Room {currentRoomIdx + 1} cleared</h4>
                    <p className="text-[10px] text-slate-400 uppercase">Next · {roomNames[dungeonMap[currentRoomIdx + 1]]}</p>
                  </div>
                  
                  <button
                    onClick={handleProceedNextRoom}
                    className="w-full p-3 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs uppercase tracking-widest rounded-lg cursor-pointer transition-colors flex items-center justify-center gap-1.5 hover:scale-105 duration-200"
                  >
                    Proceed Deeper <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {showAbandonConfirm && createPortal(
          <div className="fixed inset-0 z-[180] grid place-items-center bg-slate-950/90 p-3"
            onKeyDown={e => { if (e.key === 'Escape') setShowAbandonConfirm(false); }}>
            <div id="ruins_abandon_modal" role="alertdialog" aria-modal="true" aria-labelledby="abandon-title"
              aria-describedby="abandon-outcome"
              className="max-h-full w-full max-w-sm space-y-4 overflow-auto rounded-lg border border-red-400/30 bg-[#0b101a] p-5">
              <h3 id="abandon-title" className="flex items-center gap-2 font-display text-lg font-bold text-red-300">
                <ShieldAlert size={20} /> Abandon run?
              </h3>
              <p id="abandon-outcome" className="text-sm leading-relaxed text-slate-200">
                You will leave room {currentRoomIdx + 1} and lose this run's blessings. Rewards from cleared rooms are yours to keep.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button autoFocus type="button" onClick={() => setShowAbandonConfirm(false)}
                  className="min-h-11 rounded border border-white/20 text-xs font-bold uppercase text-slate-100 hover:bg-white/10">
                  Cancel
                </button>
                <button type="button" onClick={() => {
                  setShowAbandonConfirm(false);
                  changeRun(null);
                  onBackToMenu();
                }} className="min-h-11 rounded border border-rose-400/50 bg-red-500/15 p-1 text-xs font-bold uppercase text-red-200 hover:bg-red-600 hover:text-white">
                  Confirm abandon
                </button>
              </div>
            </div>
          </div>, document.body
        )}
      </div>
    );
  }

  return (
    <section id="dungeon_welcome_card" aria-label="Rogue Ruins">
      <div>
        <span className="ruins-label">Ten-room challenge</span>
        <h3>Rogue Ruins</h3>
        <p>Reach the last chamber and defeat its boss. Your party carries HP and Burst energy between rooms.</p>
        <dl>
          <div><dt><Swords /> Elites</dt><dd>3 &amp; 8</dd></div>
          <div><dt><Heart /> Rest sites</dt><dd>4 &amp; 9</dd></div>
          <div><dt><Sparkles /> Blessings</dt><dd>5 &amp; 10</dd></div>
        </dl>
        <div className="ruins-cta">
          <button type="button" onClick={handleStartRun} disabled={!partyIds.length}>
            <Play size={17} fill="currentColor" />
            {partyIds.length ? 'Enter the ruins' : 'Select a party first'}
          </button>
          <button type="button" onClick={onBackToMenu}>Home</button>
        </div>
      </div>
      <aside>
        <h4>Party <span>{partyIds.length}/4</span></h4>
        {!partyIds.length && <p>Choose at least one hero in Party Setup.</p>}
        {partyIds.map(id => {
          const hero = PLAYABLE_CHARACTERS.find(c => c.id === id);
          return hero && <div key={id}><ElementSigil element={hero.element} />{hero.name}<span>Lv.{characterLevels[id] || 1}</span></div>;
        })}
        <p><Trophy size={15} /> {fastestClearSecs ? `Best · ${formatCombatDuration(fastestClearSecs)}` :
          deepestRoom ? `Deepest room · ${deepestRoom} / ${dungeonMap.length}` : 'No previous run'}</p>
      </aside>
    </section>
  );
}
