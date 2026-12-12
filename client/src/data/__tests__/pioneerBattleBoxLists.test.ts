import { describe, expect, it } from "vitest";

import { parseDeckFile } from "../../services/deckParser";
import deckText from "../pioneerBattleBoxLists.txt?raw";

interface DeckSection {
  number: number;
  name: string;
  source: string;
}

function getDeckSections(source: string): DeckSection[] {
  return source.trim().split(/(?=^# \d{2} — )/m).map((block) => {
    const heading = block.match(/^# (\d{2}) — (.+)$/m);
    if (!heading) throw new Error("Battle Box section is missing its numbered heading.");
    return { number: Number(heading[1]), name: heading[2].trim(), source: block };
  });
}

const decks = getDeckSections(deckText);
const basicLand = /^(?:Snow-Covered )?(?:Plains|Island|Swamp|Mountain|Forest)$/;

describe("Pioneer Battle Box baseline", () => {
  it("contains twenty uniquely numbered, uniquely named decks", () => {
    expect(decks).toHaveLength(20);
    expect(decks.map((deck) => deck.number)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
    expect(new Set(decks.map((deck) => deck.name)).size).toBe(20);
  });

  it.each(decks.map((deck) => [deck.name, deck] as const))(
    "%s has exactly 60 mainboard and 15 sideboard cards",
    (_name, section) => {
      const parsed = parseDeckFile(section.source);
      expect(parsed.main.reduce((sum, entry) => sum + entry.count, 0)).toBe(60);
      expect(parsed.sideboard.reduce((sum, entry) => sum + entry.count, 0)).toBe(15);
    },
  );

  it.each(decks.map((deck) => [deck.name, deck] as const))(
    "%s respects the four-copy limit across the full 75",
    (_name, section) => {
      const parsed = parseDeckFile(section.source);
      const copies = new Map<string, number>();
      for (const entry of [...parsed.main, ...parsed.sideboard]) {
        copies.set(entry.name, (copies.get(entry.name) ?? 0) + entry.count);
      }
      for (const [name, count] of copies) {
        if (!basicLand.test(name)) expect(count, name).toBeLessThanOrEqual(4);
      }
    },
  );

  it("represents all 190 unique unordered deck pairings", () => {
    expect((decks.length * (decks.length - 1)) / 2).toBe(190);
  });
});
