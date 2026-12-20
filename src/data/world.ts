/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getElementalReactionGuideLines } from './elementalReactions';

export interface GuildConflict {
  title: string;
  desc: string;
}

export interface GDDNation {
  name: string;
  element: string;
  god: string;
  capital: string;
  ruler: string;
  desc: string;
  iconColor: string;
  majorFactions: string[];
  history: string;
}

export interface GDDSystem {
  id: string;
  title: string;
  iconName: string;
  summary: string;
  details: string[];
}

export interface GDDData {
  worldName: string;
  introduction: string;
  coreStory: string;
  nations: GDDNation[];
  conflicts: GuildConflict[];
  combatSystems: GDDSystem[];
  gachaSystems: GDDSystem[];
  equipmentSystems: GDDSystem[];
  economySystems: GDDSystem[];
  endgameSystems: GDDSystem[];
}

export const GDD_DATA: GDDData = {
  worldName: 'Aetheria',
  introduction: 'Aetheria is a sprawling high-fantasy realm of floating islands, deep subterranean crystalline vaults, and vast continental sun expanses. The world is bound together by the flow of Elemental Orbits—celestial rivers of energy that power all life. However, an ancient corruption known as the "Erosion" threatens to collapse these energy currents and freeze the world into absolute stasis.',
  coreStory: 'At the center of Aetheria floats the Sun Spindle, a cosmic reactor designed by the ancient Prime Divines. When the Spindle begins to destabilize, the five nations are pushed to the brink of ideological and military conflict. Some wish to harvest the Spindle\'s remaining energy to fuel their own industry, while others seek to preserve its original function. As the Chosen Catalyst, the player possesses the unique ability to channel and synchronize multiple elements simultaneously, seeking to unite the five nations and activate the Crucible before the world is consumed by the Erosion.',
  nations: [
    {
      name: 'Solaris',
      element: 'Pyro (Fire)',
      god: 'Solara, the Everlasting Crucible',
      capital: 'Dawnspire Royal City',
      ruler: 'High Priestess Eliana & Sun Lord Arch-Barons',
      desc: 'Solaris is a proud and wealthy peak-high desert empire built on ancient volcanic crags. The society is highly stratified and militaristic, prioritizing honor, fire-refined steel, and duty. They worship the Sun Spindle directly, operating massive mirrors and lenses to harvest geothermal heat to avoid the freezing elements.',
      iconColor: 'from-amber-500 to-red-600',
      majorFactions: [
        'The Royal Sun Guard: Highly disciplined protectors of the royal family, armed with Pyro-infused solar broadswords.',
        'The Solar Inquisition: A ruthless secret agency specialized in tracking and purifying shadow cultists and spies.',
        'The Volcanic Alchemists: Guild dedicated to geothermal metalworking and lava forge operations.'
      ],
      history: 'Centuries ago, Solaris was an arid, icy wasteland. The Goddess Solara offered her heart to ignite the Eternal Crucible, heating the soil and giving rise to the great empire. Since then, the royal bloodline has maintained the heat coils, but recent black-spot outages have caused widespread food shortages and social strife.'
    },
    {
      name: 'Nautila',
      element: 'Hydro (Water)',
      god: 'Nautilus, Sovereign of Deep Currents',
      capital: 'Grand Lagoon Archipelago',
      ruler: 'The High Merchant Syndicate & Grand Admiral Council',
      desc: 'Nautila is a floating-bridge trade republic comprising hundreds of tropical islands connected by colossal aqueducts, canals, and shipping channels. It represents the global financial capital where products and materials from all nations are traded. It has a relaxed but highly bureaucratic society.',
      iconColor: 'from-cyan-500 to-blue-600',
      majorFactions: [
        'The Pearl Fleet: The primary naval force guarding shipping channels from pirates and colossal abyssal sea monsters.',
        'The Golden Scale Bank: The massive corporate banking monopoly representing global credit, loans, and gacha funds.',
        'The Navigator Cartographers: Explorers specializing in charting unpredictable ocean currents.'
      ],
      history: 'Nautila was founded by merchant-refugees fleeing the ancient continental wars. By binding their ships together, they created a floating trading hub. They made a pact with Nautilus, the deep sea whale god, who promised calm waters in exchange for periodic elemental offerings.'
    },
    {
      name: 'Glacia',
      element: 'Cryo (Ice)',
      god: 'Boreas, the Frozen Steel Tsar',
      capital: 'Krasnograd Fortress',
      ruler: 'The Iron Tsar Vladislav II',
      desc: 'Glacia is a harsh, beautiful tundra kingdom engulfed in persistent blizzards, bordered by grand steel-reinforced walls. It houses massive iron mines, prison fortress colonies, and legendary elite soldiers. The people are incredibly resilient but govern under a strict totalitarian regime.',
      iconColor: 'from-sky-300 to-slate-500',
      majorFactions: [
        'The Rime-Shade Guild: The elite stealth-blade assassin guild representing the Tsar\'s direct shadow operations.',
        'The Stalwart Guard: Heavy shield-bearing troops trained to withstand both frost elements and thermal siege weaponry.',
        'Imperial Mining League: Guild responsible for harvesting the rare crystalline metals beneath frozen lakes.'
      ],
      history: 'Glacia was once a fertile lush forest valley before an ancient climate experiment detonated, casting the region into an eternal winter. The Tsar Vladislav I seized control of the mines, declaring security through absolute discipline and military fortress living.'
    },
    {
      name: 'Zephyria',
      element: 'Anemo (Wind)',
      god: 'Zephyrus, Lord of the Gale Spires',
      capital: 'Aethelwing Sky Spire',
      ruler: 'The Grand Wind Assembly & Oracle Seraphina',
      desc: 'Zephyria is a skybound nation comprising thousands of mystical floating islands suspended high in the clouds. The islands are held afloat by massive, continuous thermal storm currents. This is a region of poetry, freedom, airship trade, and divine sky-temples.',
      iconColor: 'from-teal-400 to-emerald-500',
      majorFactions: [
        'The Skyward Knights: Glider soldiers who guard the airlanes from flying behemoths, launching wind-arrows from the sky.',
        'The Wind Assembly: A democratic council of air-ship captains and sky scholars representing island affairs.',
        'Acolytes of the Sky Spire: Priests tending the sacred air currents and predicting storm frequencies.'
      ],
      history: 'When the ancient continental lines cracked, Zephyria rose to the heavens using pure wind crystals. The Sky Wardens promised perpetual wind current circulation to keep the islands from falling, but the current depletion is now causing smaller outer sky islets to crash.'
    },
    {
      name: 'Avaris',
      element: 'Geo (Earth & Crystals)',
      god: 'Terrene, the Jade Titan of Caverns',
      capital: 'Subterranea Crystal Hall',
      ruler: 'Grand Council of Obsidian Elders',
      desc: 'Avaris is an absolute architectural marvel: a subterranean civilization built inside vast crystalline caves, geode domes, and deep obsidian labyrinths. It is highly advanced in mechanical architecture, geo-engineering, and crystal resonance technology.',
      iconColor: 'from-yellow-600 to-amber-800',
      majorFactions: [
        'The Stone Shields: Heavily armored obsidian soldiers who protect mining networks from underground horrors.',
        'Crystal Geode Guild: Scholar-inventors who synthesize crystal resonance frequencies for lighting, heat, and weaponry.',
        'Council of Elders: Ancient leaders who govern the distribution of subterranean living spaces and mines.'
      ],
      history: 'Avaris was carved during the sky-fall disaster when massive asteroids struck the crust. Seeking refuge, refugees tunneled deep and found Terrene, a legendary crystal turtle god, who taught them to construct cities inside hollow geodes. They live peacefully below the surface but fear solar expansion.'
    }
  ],
  conflicts: [
    {
      title: 'The Great Energy Tariff Crisis',
      desc: 'Solaris and Nautila are in a tense cold war over fuel distribution. Solaris has threatened to shut down the geothermal heat grids they export, unless the Golden Scale Bank reduces interest rates on sovereign loans. Nautila\'s fleet is positioning around Solaris harbor borders in response.'
    },
    {
      title: 'The Cold Conquest Strategy',
      desc: 'Glacia\'s Iron Tsar has started deploying "exploration divisions" into the border regions of Zephyria. They claim to be building storm research outposts, but Zephyrian Air Knights report that Glacian forces are setting up static heavy anti-air ice cannons, leading to skirmishes in the skies.'
    },
    {
      title: 'Subterranean Cavern Riots',
      desc: 'Avaris is experiencing political unrest as deep-mine labor groups demand a share of crystal export revenues. Many have occupied the inner geode grids, arming themselves with crystal explosives, while the Obsidian Shield Council faces pressure to restore peace.'
    }
  ],
  combatSystems: [
    {
      id: 'realtime_combat',
      title: 'Attack and defense',
      iconName: 'ShieldAlert',
      summary: 'Dodge through danger or parry as a strike lands.',
      details: [
        'Dash spends stamina. Watch the warning border and move before it closes.',
        'A successful parry is a chance to counter. Dodge attacks marked for evasion instead.'
      ]
    },
    {
      id: 'elemental_reactions',
      title: 'The Seven Elemental Matrix',
      iconName: 'Zap',
      summary: 'The interaction of elements applied on enemies triggers destructive elemental reactions, allowing strategic play and high damage bursts.',
      details: getElementalReactionGuideLines()
    },
    {
      id: 'char_switch',
      title: 'Hero switching',
      iconName: 'RefreshCw',
      summary: 'Pick up to four heroes. Swap to a living ally to change your active element.',
      details: [
        'Press 1 to 4 or tap a hero. Each hero keeps their own HP, Burst gauge and skill cooldown.',
        'In Party Setup, open Loadout Details to check active resonances before deploying.'
      ]
    }
  ],
  gachaSystems: [
    {
      id: 'banner_rules',
      title: 'Celestial Summons',
      iconName: 'Sparkles',
      summary: 'Spend Gems on the banner you want. Pity is tracked separately for each banner.',
      details: [
        'Open Summon Rates to check the odds. The tenth pull guarantees at least a 4-star, and the 90th guarantees a 5-star if none have appeared.',
        'Use History to review recent pulls. Find new heroes in Party Setup and weapons in Forge.'
      ]
    }
  ],
  equipmentSystems: [
    {
      id: 'weapons_artifacts',
      title: 'Forge and Ascension',
      iconName: 'Sword',
      summary: 'Choose a matching weapon and equip artifacts in four slots.',
      details: [
        'Check a weapon’s passive as well as its stats. A weapon can be assigned to only one hero at a time.',
        'Equip two or four artifacts from the same set to activate its bonuses. Saved builds keep their artifacts out of automatic fusion.'
      ]
    }
  ],
  economySystems: [
    {
      id: 'economy_mora',
      title: 'Mora and Gems',
      iconName: 'Coins',
      summary: 'Use Mora for upgrades and Gems for summons or rotating shop items.',
      details: [
        'Open Quest Log to claim earned rewards. Daily and weekly tabs show when objectives reset.',
        'Check the Gems Shop timer before buying. Stock changes every hour.'
      ]
    }
  ],
  endgameSystems: [
    {
      id: 'arena_grind',
      title: 'Arena and Artifact Grind',
      iconName: 'Trophy',
      summary: 'Climb waves in Combat Arena or focus on equipment in Artifact Grind.',
      details: [
        'Prepare for a boss every five waves in Arena and every ten waves in Artifact Grind.',
        'Your heroes keep their Burst energy between waves. Save a paired Ultimate for a boss.'
      ]
    },
    {
      id: 'rogue_ruins',
      title: 'Rogue Ruins',
      iconName: 'BookOpen',
      summary: 'Reach the final room with enough health and energy to face its boss.',
      details: [
        'Expect elite enemies in rooms 3 and 8. Rest sites follow in rooms 4 and 9.',
        'Choose blessings that complement your party. Your heroes carry their HP and Burst energy into the next fight.'
      ]
    }
  ]
};
