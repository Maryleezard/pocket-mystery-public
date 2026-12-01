// Test angielskiego fragmentu dla strony /en (bez modelu i bez Supabase): npm run test:mechanika
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parsujFragmentEn } from "../src/lib/fragment-en-parser.ts";

test("prawdziwy plik fragment-en.txt: wstęp i trzy ruchy", async () => {
  const f = parsujFragmentEn(await readFile(new URL("../tresci/demo/fragment-en.txt", import.meta.url), "utf8"));
  assert.equal(f.intro.length, 4);
  assert.equal(f.moves.length, 3);
  for (const m of f.moves) {
    assert.ok(m.you.length > 10);
    assert.ok(m.gm.length >= 3);
  }
  assert.ok(!f.intro.join(" ").includes("##"));
});

test("komentarze i końce linii Windows nie psują parsowania", () => {
  const f = parsujFragmentEn("# komentarz\r\n\r\n## WSTĘP\r\n\r\nAkapit pierwszy.\r\n\r\nAkapit drugi\r\nw dwóch liniach.\r\n\r\n## RUCH 1: TY\r\n\r\nIdę.\r\n\r\n## RUCH 1: MISTRZ GRY\r\n\r\nOdpowiedź.\r\n");
  assert.deepEqual(f.intro, ["Akapit pierwszy.", "Akapit drugi w dwóch liniach."]);
  assert.deepEqual(f.moves, [{ you: "Idę.", gm: ["Odpowiedź."] }]);
});

test("niepełny plik zgłasza błąd zamiast pustej strony", () => {
  assert.throws(() => parsujFragmentEn("## WSTĘP\n\nTekst.\n"));
  assert.throws(() => parsujFragmentEn("## RUCH 1: TY\n\nIdę.\n"));
  assert.throws(() => parsujFragmentEn("## WSTĘP\n\nTekst.\n\n## RUCH 1: TY\n\nIdę.\n"));
});
