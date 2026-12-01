// Testy logiki panelu autorki bez modelu i bez Supabase (nic nie kosztuje): npm run test:mechanika
import test from "node:test";
import assert from "node:assert/strict";
import { czyBrakSrodkow } from "../src/lib/bledy-api.ts";
import { podsumujKoszty } from "../src/lib/koszty.ts";

test("czyBrakSrodkow rozpoznaje błąd rozliczeń po statusie i po komunikacie", () => {
  assert.equal(czyBrakSrodkow({ status: 402, message: "x" }), true);
  assert.equal(czyBrakSrodkow({ status: 400, message: "Your credit balance is too low to access the Anthropic API." }), true);
  assert.equal(czyBrakSrodkow({ status: 400, message: "Billing issue: please check your plan" }), true);
  assert.equal(czyBrakSrodkow({ status: 400, message: "Insufficient credit" }), true);
});

test("czyBrakSrodkow nie myli zwykłych błędów z brakiem środków", () => {
  assert.equal(czyBrakSrodkow({ status: 400, message: "messages: text content blocks must be non-empty" }), false);
  assert.equal(czyBrakSrodkow({ status: 429, message: "rate limit" }), false);
  assert.equal(czyBrakSrodkow({ status: 401, message: "invalid x-api-key" }), false);
  assert.equal(czyBrakSrodkow(null), false);
  assert.equal(czyBrakSrodkow(undefined), false);
  assert.equal(czyBrakSrodkow({}), false);
});

// Środek dnia w Polsce, żeby test nie zależał od strefy czasowej komputera.
const teraz = new Date("2026-11-05T12:00:00+01:00");

test("podsumujKoszty: dziś, 7 dni i od początku, z liczbami zapisanymi jako tekst", () => {
  const p = podsumujKoszty(
    [
      { czas: "2026-11-05T09:00:00+01:00", model: "claude-opus-5-5", usd: 0.16, sprawa_id: "trzecia-ryba" },
      { czas: "2026-11-05T11:00:00+01:00", model: "claude-opus-5-5", usd: "0.02", sprawa_id: "trzecia-ryba" },
      { czas: "2026-11-02T10:00:00+01:00", model: "claude-sonnet-5-5", usd: 0.5, sprawa_id: "archi-bald" },
      { czas: "2026-10-20T10:00:00+02:00", model: "claude-opus-5-5", usd: 1, sprawa_id: "archi-bald" },
    ],
    teraz,
  );
  assert.equal(Number(p.dzis.toFixed(2)), 0.18);
  assert.equal(Number(p.siedemDni.toFixed(2)), 0.68);
  assert.equal(Number(p.razem.toFixed(2)), 1.68);
  assert.equal(p.ruchy, 4);
});

test("podsumujKoszty: podział na modele i sprawy, od najdroższego", () => {
  const p = podsumujKoszty(
    [
      { czas: "2026-11-05T09:00:00+01:00", model: "claude-opus-5-5", usd: 2, sprawa_id: "a" },
      { czas: "2026-11-05T09:30:00+01:00", model: "claude-sonnet-5-5", usd: 1, sprawa_id: "b" },
      { czas: "2026-11-05T10:00:00+01:00", model: "claude-opus-5-5", usd: 1, sprawa_id: "b" },
    ],
    teraz,
  );
  assert.deepEqual(p.poModelu.map((m) => [m.model, m.usd, m.ruchy]), [["claude-opus-5-5", 3, 2], ["claude-sonnet-5-5", 1, 1]]);
  assert.deepEqual(p.poSprawie.map((s) => [s.sprawa, s.usd]), [["a", 2], ["b", 2]]);
});

test("podsumujKoszty: „dziś” liczy się od polskiej północy, nie od UTC", () => {
  // 23:30 UTC 4 listopada to już 00:30 5 listopada w Polsce.
  const p = podsumujKoszty([{ czas: "2026-11-04T23:30:00Z", model: "m", usd: 1, sprawa_id: "s" }], teraz);
  assert.equal(p.dzis, 1);
  // 22:30 UTC to 23:30 w Polsce, czyli jeszcze 4 listopada.
  const jeszczeWczoraj = podsumujKoszty([{ czas: "2026-11-04T22:30:00Z", model: "m", usd: 1, sprawa_id: "s" }], teraz);
  assert.equal(jeszczeWczoraj.dzis, 0);
  const wczorajWieczorem = podsumujKoszty([{ czas: "2026-11-04T20:00:00Z", model: "m", usd: 1, sprawa_id: "s" }], teraz);
  assert.equal(wczorajWieczorem.dzis, 0);
});

test("podsumujKoszty: puste dane i brakujące pola nie psują sumy", () => {
  assert.deepEqual(podsumujKoszty([], teraz), { dzis: 0, siedemDni: 0, razem: 0, ruchy: 0, poModelu: [], poSprawie: [] });
  const p = podsumujKoszty([{ czas: "2026-11-05T09:00:00+01:00", model: null, usd: null, sprawa_id: null }], teraz);
  assert.equal(p.razem, 0);
  assert.equal(p.poModelu[0].model, "nieznany");
  assert.equal(p.poSprawie[0].sprawa, "nieznana");
});
