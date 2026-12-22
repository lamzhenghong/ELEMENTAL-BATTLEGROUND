import { ArrowRight, Compass, Hammer, Landmark, Lock, Plus, Sparkles, Star, Sword, Trophy, Users } from 'lucide-react';
import { getStageSpec } from '../data/storyStages';
import { getCampaignResume } from '../utils/campaignResume';
import ElementSigil from './ElementSigil';
import HeroPortrait from './ui/HeroPortrait';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import './GameHome.css';
import homeBg from '../../assets/home_bg.jpg';
import type { ElementType, StoryProgress } from '../types';
import PortraitEffectFrame from './PortraitEffectFrame';

interface GameHomePartyMember {
  id: string;
  name: string;
  element: ElementType;
  level: number;

}

interface GameHomeProps {
  greeting?: string;
  partyMembers: GameHomePartyMember[];
  storyProgress?: StoryProgress;
  readyQuestCount: number;
  bestWave: number;
  unlockedPortraits: Record<string, number>;
  isDungeonLocked: boolean;
  isWishLocked: boolean;
  onStory: () => void;
  onArena: () => void;
  onRogue: () => void;
  onParty: () => void;
  onWish: () => void;
  onForge: () => void;
  onQuest: () => void;
}

const GameHome = ({
  greeting,
  partyMembers,
  storyProgress,
  readyQuestCount,
  bestWave,
  unlockedPortraits,
  isDungeonLocked,
  isWishLocked,
  onStory,
  onArena,
  onRogue,
  onParty,
  onWish,
  onForge,
  onQuest,
}: GameHomeProps) => {
  const route = getCampaignResume(storyProgress?.completedStages);
  const lead = PLAYABLE_CHARACTERS.find(hero => hero.id === partyMembers[0]?.id);
  const stage = getStageSpec(route.stageId, storyProgress?.storyChoices);
  const stars = route.stages.reduce((total, item) => total + (storyProgress?.starRatings[item.id] ?? 0), 0);
  const actions = [
    { label: 'Combat Arena', icon: Sword, onClick: onArena, color: 'text-rose-400' },
    { label: 'Rogue Ruins', icon: Landmark, onClick: onRogue, lockedAt: isDungeonLocked ? 10 : null, color: 'text-violet-400' },
    { label: 'Party Setup', icon: Users, onClick: onParty, color: 'text-sky-300' },
    { label: 'Celestial Summons', icon: Sparkles, onClick: onWish, lockedAt: isWishLocked ? 5 : null, color: 'text-amber-300' },
    { label: 'Forge and Ascension', icon: Hammer, onClick: onForge, color: 'text-orange-300' },
    { label: 'Quest Log', icon: Trophy, onClick: onQuest, color: 'text-yellow-300' },
  ];

  return (
    <section aria-label="Game home" className="journey-home relative isolate overflow-hidden rounded-lg border border-white/15 text-white">
      <img src={homeBg} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <div className="journey-home__lead">
        <div className="journey-home__chapter">
          {greeting && <span role="status" className="sr-only">{greeting}</span>}
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase text-amber-200">
            <Compass className="size-4 shrink-0" /> Chapter {route.chapter} / {route.title}
          </p>
          <h2 className="font-display font-black text-balance">{route.complete ? 'Campaign complete' : stage.name}</h2>
          <div className="flex items-center gap-3 text-xs text-slate-200 font-mono">
            <span>{route.complete ? 'All stages cleared' : `Stage ${route.stageId}`}</span>
            {!route.complete && <span className="border-l border-white/25 pl-3">Rec. Lv. {stage.recommendedLevel}</span>}
          </div>
          <div className="journey-home__path flex items-center gap-4" aria-label={`${route.stages.filter(s => s.cleared).length} of 5 stages cleared`}>
            <ol className="flex items-center" aria-label="Chapter progress">
              {route.stages.map(({ id, cleared }) => (
                <li key={id} data-cleared={cleared} aria-label={`Stage ${id}, ${cleared ? 'cleared' : route.stageId === id ? 'next' : 'locked'}`}
                  aria-current={!cleared && route.stageId === id ? 'step' : undefined} />
              ))}
            </ol>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-200" aria-label={`${stars} of 15 chapter stars`}>
              <Star className="size-3.5 fill-current" /> {stars}/15
            </span>
          </div>
          <button type="button" onClick={onStory}
            className="inline-flex min-h-11 items-center gap-4 rounded bg-amber-400 px-5 text-sm font-black uppercase text-slate-950 shadow-lg shadow-amber-400/15 transition hover:bg-amber-200 active:scale-95">
            {route.complete ? 'Chapter map' : route.stageId === '1-1' ? 'Start story' : 'Continue story'}
            <ArrowRight className="size-4" />
          </button>
        </div>
        <button type="button" className="journey-home__team text-left" aria-label="Edit current party" onClick={onParty}>
          <span className="flex items-center justify-between gap-3 border-b border-white/15 pb-2 text-[11px] uppercase font-bold text-slate-200">
            Current party <span className="text-cyan-200 font-mono">{partyMembers.length}/4</span>
          </span>
          {partyMembers.map((member, index) => {
            const hero = index === 0 ? lead : PLAYABLE_CHARACTERS.find(c => c.id === member.id);
            return (
            <div key={member.id} className="home-member flex items-center gap-2 text-xs" title={member.name}>
              <PortraitEffectFrame
                characterId={member.id}
                element={member.element}
                unlockedPortraits={unlockedPortraits}
                className="journey-home__sigil grid place-items-center shrink-0 rounded-full border border-white/20 bg-black/75"
              >
                {hero && <HeroPortrait hero={hero} />}
                <span className="sr-only">{member.name}</span>
              </PortraitEffectFrame>
              <span className="min-w-0 truncate font-bold">
                {index === 0 && <small className="home-lead">Party lead</small>}
                {member.name.split(' ')[0]}
              </span>
              <ElementSigil element={member.element} className="size-4 shrink-0" />
              <span className="ml-auto shrink-0 font-mono text-slate-300">Lv.{member.level}</span>
            </div>
          );})}
          {partyMembers.length < 4 && <span className="inline-flex items-center gap-2 text-xs text-cyan-200 font-bold"><Plus className="size-4"/> Add hero</span>}
        </button>
      </div>
      <div className="journey-home__actions">
        {actions.map(({ label, icon: Icon, onClick, lockedAt, color }) => (
          <button key={label} type="button" onClick={onClick}
            aria-label={label}
            className="group flex items-center text-left hover:bg-white/10 transition-colors"
            title={lockedAt ? `Unlocks at player level ${lockedAt}` : label}>
            <Icon className={`shrink-0 ${lockedAt ? 'text-slate-400' : color}`} />
            <span className={`min-w-0 font-black uppercase leading-tight ${lockedAt ? 'text-slate-300' : 'text-slate-50'}`}>
              {label}
              {label === 'Party Setup' && <small>{partyMembers.length}/4 heroes</small>}
              {label === 'Combat Arena' && <small>Best wave {bestWave || '-'}</small>}
              {label === 'Forge and Ascension' && lead && <small>{lead.name.split(' ')[0]} / Lv.{partyMembers[0].level}</small>}
              {lockedAt && <span className="mt-1 flex items-center gap-1 text-[11px] normal-case text-slate-300 font-medium"><Lock className="size-3" /> Lv. {lockedAt}</span>}
              {label === 'Quest Log' && readyQuestCount > 0 && (
                <span className="mt-1 block text-[11px] font-bold normal-case text-amber-200">{readyQuestCount} ready to claim</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};

export default GameHome;
