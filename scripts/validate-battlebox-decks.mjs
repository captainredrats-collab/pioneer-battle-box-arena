import fs from "node:fs";
import assert from "node:assert/strict";

const raw = fs.readFileSync(new URL("../client/src/data/pioneerBattleBoxLists.txt", import.meta.url), "utf8");
const blocks = raw.trim().split(/(?=^# \d{2} — )/m);
assert.equal(blocks.length, 20, "expected twenty deck sections");

const seenNames = new Set();
for (const block of blocks) {
  const heading = block.match(/^# (\d{2}) — (.+)$/m);
  assert.ok(heading, "every deck needs a numbered heading");
  assert.ok(!seenNames.has(heading[2]), `duplicate deck name: ${heading[2]}`);
  seenNames.add(heading[2]);
  let zone = "main";
  const counts = { main: 0, sideboard: 0 };
  for (const rawLine of block.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.toLowerCase() === "deck") continue;
    if (line.toLowerCase() === "sideboard") { zone = "sideboard"; continue; }
    const card = line.match(/^(\d+)x?\s+(.+)$/);
    assert.ok(card, `invalid card row in ${heading[2]}: ${line}`);
    counts[zone] += Number(card[1]);
  }
  assert.equal(counts.main, 60, `${heading[2]} main deck must contain 60 cards`);
  assert.equal(counts.sideboard, 15, `${heading[2]} sideboard must contain 15 cards`);
}
assert.equal((seenNames.size * (seenNames.size - 1)) / 2, 190);
console.log("Pioneer Battle Box: 20 decks, all 60/15, 190 unique pairings.");
