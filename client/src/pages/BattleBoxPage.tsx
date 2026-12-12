import { useMemo, useState } from "react";
import { useNavigate } from "react-router";

import { useAudioContext } from "../audio/useAudioContext";
import { ScreenChrome } from "../components/chrome/ScreenChrome";
import { MenuParticles } from "../components/menu/MenuParticles";
import { MenuShell } from "../components/menu/MenuShell";
import { parseDeckFile } from "../services/deckParser";
import { savedDeckCatalogId } from "../services/deckCatalog";
import { serializeSavedDeck } from "../services/savedDeckProjection";
import { withSavedDeckLibrary } from "../services/savedDeckTransaction";
import {
  ACTIVE_DECK_KEY,
  loadSavedDeck,
  stampDeckMeta,
  writeSavedDeckData,
} from "../constants/storage";
import { UNDECLARED_COMBO } from "../types/bracket";
import { usePreferencesStore } from "../stores/preferencesStore";
import type { SelectableAiDifficulty } from "../constants/ai";
import battleBoxDecksText from "../data/pioneerBattleBoxLists.txt?raw";

const COLLECTION_VERSION = "1.1";
const PREFIX = \`Pioneer Battle Box v\${COLLECTION_VERSION}\`;

const DECK_META: Record<string, { colors: string; archetype: string; plan: string }> = {
  "Golgari Midrange": { colors: "B/G", archetype: "Midrange", plan: "Disruption, efficient removal, resilient threats, and card advantage." },
  "Izzet Spellementals": { colors: "U/R", archetype: "Tempo", plan: "Cantrips, interaction, and discounted Elemental threats." },
  "Mono-Red Prowess": { colors: "R", archetype: "Aggro", plan: "Fast pressure, prowess turns, and direct damage." },
  "Mono-Green Nykthos": { colors: "G", archetype: "Ramp", plan: "Mana acceleration, devotion, and oversized threats." },
  "Azorius Control": { colors: "W/U", archetype: "Control", plan: "Trade resources, control the stack, and win with durable finishers." },
  "Jund Food Sacrifice": { colors: "B/R/G", archetype: "Sacrifice", plan: "Food, sacrifice outlets, and repeatable value engines." },
  "Abzan Greasefang": { colors: "W/B/G", archetype: "Combo", plan: "Fill the graveyard and recur powerful Vehicles." },
  "Dimir Ninjas": { colors: "U/B", archetype: "Tempo", plan: "Evasive creatures, ninjutsu, disruption, and card advantage." },
  "Boros Convoke": { colors: "R/W", archetype: "Aggro", plan: "Create cheap bodies and convert them into explosive convoke threats." },
  "Lotus Field Scapeshift": { colors: "U/G", archetype: "Combo", plan: "Develop lands, assemble Lotus Field, and create a decisive Scapeshift turn." },
  "Boros Hammer Time": { colors: "R/W", archetype: "Combo", plan: "Find Colossus Hammer and attach it for a lethal attack." },
  "Five-Color Enigmatic Incarnation": { colors: "W/U/B/R/G", archetype: "Toolbox", plan: "Use enchantments and Incarnation to access flexible creature answers and threats." },
  "Izzet Creativity": { colors: "U/R", archetype: "Combo", plan: "Create expendable artifacts or tokens and turn them into finishers." },
  "Selesnya Ouroboroid": { colors: "G/W", archetype: "Aggro", plan: "Accelerate into creature growth and snowball combat with counters." },
  "Mono-White Humans": { colors: "W", archetype: "Aggro", plan: "Deploy Humans, grow the team, and tax opposing plays." },
  "Mono-Black Waste Not": { colors: "B", archetype: "Discard", plan: "Disrupt the opponent's hand and convert discards into resources." },
  "Azorius Spirits": { colors: "W/U", archetype: "Tempo", plan: "Play at flash speed, protect evasive threats, and win through tempo." },
  "Izzet Cauldron": { colors: "U/R", archetype: "Combo", plan: "Build an activated-ability engine around Agatha's Soul Cauldron." },
  "Gruul Vehicles": { colors: "R/G", archetype: "Midrange", plan: "Accelerate into efficient threats and crew powerful Vehicles." },
  "Four-Color Dredge": { colors: "W/U/B/G", archetype: "Graveyard", plan: "Self-mill to create a recurring army and extract graveyard value." },
};

interface BattleBoxDeck {
  id: string;
  number: number;
  name: string;
  savedName: string;
  colors: string;
  archetype: string;
  plan: string;
  mainCount: number;
  sideboardCount: number;
  serialized: string;
}

function buildDecks(): BattleBoxDeck[] {
  const blocks = battleBoxDecksText.trim().split(/(?=^# \d{2} — )/m);
  const decks = blocks.map((block) => {
    const heading = block.match(/^# (\d{2}) — (.+)$/m);
    if (!heading) throw new Error("A Battle Box deck is missing its numbered heading.");
    const number = Number(heading[1]);
    const name = heading[2].trim();
    const parsed = parseDeckFile(block);
    const mainCount = parsed.main.reduce((sum, card) => sum + card.count, 0);
    const sideboardCount = parsed.sideboard.reduce((sum, card) => sum + card.count, 0);
    if (mainCount !== 60 || sideboardCount !== 15) {
      throw new Error(\`\${name} has \${mainCount} mainboard cards and \${sideboardCount} sideboard cards; expected 60/15.\`);
    }
    const meta = DECK_META[name];
    if (!meta) throw new Error(\`Missing Battle Box metadata for \${name}.\`);
    const savedName = \`\${PREFIX} · \${String(number).padStart(2, "0")} \${name}\`;
    return {
      id: \`bb-\${String(number).padStart(2, "0")}\`,
      number,
      name,
      savedName,
      ...meta,
      mainCount,
      sideboardCount,
      serialized: serializeSavedDeck(parsed, "Pioneer", null, UNDECLARED_COMBO),
    };
  });
  if (decks.length !== 20) throw new Error(\`Expected 20 Battle Box decks, found \${decks.length}.\`);
  return decks;
}

const DECKS = buildDecks();
const DEFAULT_HUMAN = "bb-03";
const DEFAULT_AI = "bb-04";
const DIFFICULTIES: { id: SelectableAiDifficulty; label: string }[] = [
  { id: "VeryEasy", label: "Very Easy" },
  { id: "Easy", label: "Easy" },
  { id: "Medium", label: "Medium" },
  { id: "Hard", label: "Hard" },
  { id: "VeryHard", label: "Very Hard" },
];

async function installDeckCopies(): Promise<void> {
  await withSavedDeckLibrary(async (txn) => {
    for (const deck of DECKS) {
      // Refreshing the baseline never overwrites a user's saved test copy.
      if (loadSavedDeck(deck.savedName)) continue;
      writeSavedDeckData(txn, deck.savedName, deck.serialized);
      stampDeckMeta(txn, deck.savedName);
    }
  });
}

export function BattleBoxPage() {
  const navigate = useNavigate();
  useAudioContext("menu");
  const [humanId, setHumanId] = useState(DEFAULT_HUMAN);
  const [aiId, setAiId] = useState(DEFAULT_AI);
  const [difficulty, setDifficulty] = useState<SelectableAiDifficulty>("Medium");
  const [showDeckDetails, setShowDeckDetails] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const human = useMemo(() => DECKS.find((deck) => deck.id === humanId) ?? DECKS[2], [humanId]);
  const opponent = useMemo(() => DECKS.find((deck) => deck.id === aiId) ?? DECKS[3], [aiId]);

  const handleStart = async () => {
    if (human.id === opponent.id) {
      setError("Choose two different decks for a match.");
      return;
    }
    setInstalling(true);
    setError(null);
    try {
      await installDeckCopies();
      localStorage.setItem(ACTIVE_DECK_KEY, human.savedName);
      const preferences = usePreferencesStore.getState();
      preferences.setLastFormat("Pioneer");
      preferences.setLastPlayerCount(2);
      preferences.setLastMatchType("Bo1");
      preferences.setCedhMode(false);
      preferences.ensureAiSeatCount(1);
      preferences.setAiSeatDeckId(0, savedDeckCatalogId(opponent.savedName));
      preferences.setAiSeatDifficulty(0, difficulty);
      navigate("/setup?format=pioneer");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Battle Box decks could not be imported.");
    } finally {
      setInstalling(false);
    }
  };

  const selectClass = "w-full rounded-lg border border-white/10 bg-slate-950/80 px-3 py-3 text-sm text-white outline-none transition focus:border-emerald-400/50";
  const selectedSummary = (deck: BattleBoxDeck) => \`\${deck.colors} · \${deck.archetype} · 60 + 15 cards\`;

  return (
    <div className="menu-scene relative flex min-h-screen flex-col overflow-hidden">
      <MenuParticles />
      <ScreenChrome onBack={() => navigate("/")} />
      <div className="menu-scene__vignette" />
      <div className="menu-scene__sigil menu-scene__sigil--left" />
      <div className="menu-scene__sigil menu-scene__sigil--right" />
      <div className="menu-scene__haze" />

      <MenuShell eyebrow="PIONEER · CUSTOM PLAYTEST ENVIRONMENT" title="Battle Box Arena" description="Choose two decks from your twenty-deck collection and start a match in the built-in Magic rules engine." layout="stacked">
        <div className="grid w-full grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="rounded-xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">Your seat</p>
                <h2 className="mt-1 text-lg font-semibold text-white">Choose your deck</h2>
              </div>
              <span className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-slate-400">PLAYER</span>
            </div>
            <select className={selectClass} value={humanId} onChange={(event) => setHumanId(event.target.value)}>
              {DECKS.map((deck) => <option key={deck.id} value={deck.id}>{String(deck.number).padStart(2, "0")} · {deck.name}</option>)}
            </select>
            <p className="mt-3 text-xs text-slate-400">{selectedSummary(human)}</p>
            <p className="mt-2 min-h-10 text-sm leading-6 text-slate-200">{human.plan}</p>
          </section>

          <section className="rounded-xl border border-emerald-400/20 bg-emerald-950/15 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">AI seat</p>
                <h2 className="mt-1 text-lg font-semibold text-white">Choose opponent deck</h2>
              </div>
              <span className="rounded-md border border-emerald-300/20 px-2 py-1 text-[10px] text-emerald-200">OPPONENT</span>
            </div>
            <select className={selectClass} value={aiId} onChange={(event) => setAiId(event.target.value)}>
              {DECKS.map((deck) => <option key={deck.id} value={deck.id}>{String(deck.number).padStart(2, "0")} · {deck.name}</option>)}
            </select>
            <p className="mt-3 text-xs text-slate-400">{selectedSummary(opponent)}</p>
            <p className="mt-2 min-h-10 text-sm leading-6 text-slate-200">{opponent.plan}</p>
            <label className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400" htmlFor="battlebox-ai-difficulty">AI difficulty</label>
            <select id="battlebox-ai-difficulty" className={\`\${selectClass} mt-2\`} value={difficulty} onChange={(event) => setDifficulty(event.target.value as SelectableAiDifficulty)}>
              {DIFFICULTIES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </section>
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-white/10 bg-slate-950/45 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-white">{human.name} <span className="text-slate-500">vs.</span> {opponent.name}</p>
            <p className="mt-1 text-xs text-slate-400">Best-of-one setup · 20 life · Pioneer rules · actual decklists preserved</p>
          </div>
          <button type="button" onClick={handleStart} disabled={installing || human.id === opponent.id} className="inline-flex min-h-12 items-center justify-center rounded-lg bg-emerald-400 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50">
            {installing ? "Preparing decks…" : "Continue to match setup"}
          </button>
        </div>
        {human.id === opponent.id && <p className="mt-2 text-sm text-amber-300">Choose two different decks to start a match.</p>}
        {error && <p role="alert" className="mt-3 rounded-lg border border-rose-400/20 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</p>}

        <div className="mt-5 rounded-xl border border-white/10 bg-slate-950/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">The twenty-deck collection</h3>
              <p className="mt-1 text-xs text-slate-400">All original lists are bundled and imported into your in-app deck library when you start.</p>
            </div>
            <button type="button" onClick={() => setShowDeckDetails((current) => !current)} className="rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5">{showDeckDetails ? "Hide deck list" : "Browse all 20 decks"}</button>
          </div>
          {showDeckDetails && <div className="mt-4 grid gap-2 sm:grid-cols-2">{DECKS.map((deck) => <div key={deck.id} className="rounded-lg border border-white/8 bg-black/20 px-3 py-2"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-100">{String(deck.number).padStart(2, "0")} · {deck.name}</span><span className="text-[10px] text-slate-500">{deck.colors}</span></div><p className="mt-1 text-[11px] text-slate-500">{deck.archetype} · {deck.mainCount}/{deck.sideboardCount}</p></div>)}</div>}
        </div>

        <p className="mt-4 text-center text-[11px] leading-5 text-slate-500">The match itself runs inside this application. Before starting, the engine's deck compatibility checks will determine whether every card in both selected lists is supported. Unsupported cards are not silently replaced.</p>
      </MenuShell>
    </div>
  );
}
