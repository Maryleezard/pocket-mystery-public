// Testy mechaniki gry bez modelu i bez Supabase (nic nie kosztuje): npm run test:mechanika
// Sprawdzają znaczniki, przyjmowanie wskazówek, etapy i poprawność każdego pliku mechanika.json.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wytnijZnaczniki, dopiszNotatki, bezZnacznikow } from "../src/lib/znaczniki.ts";
import { odczytajStan, policzEtap, sprawdzMechanike, zastosujWskazowki, liniaStanu } from "../src/lib/stan-gry.ts";

const SERWIS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const mech = {
  wskazowki: [
    { id: "W1", wymaga: [], notatka: "Pierwsza." },
    { id: "W2", wymaga: [], notatka: "Druga." },
    { id: "W3", wymaga: ["W1"], notatka: "Trzecia, po pierwszej." },
  ],
  etapy: [{ id: 1, przejscieGdy: ["W1", "W2"] }, { id: 2 }],
};
const pusty = { wskazowki: [], etap: 1 };

test("znacznik WSKAZOWKA: wycina, normalizuje wielkość liter i usuwa powtórzenia", () => {
  const r = wytnijZnaczniki("Tekst dla gracza.\n[[WSKAZOWKA:w1]]\n[[WSKAZOWKA: W2 ]]\n[[WSKAZOWKA:W1]]\n[[NOTATKA: Coś.]]");
  assert.equal(r.tekst, "Tekst dla gracza.");
  assert.deepEqual(r.wskazowki, ["W1", "W2"]);
  assert.deepEqual(r.notatki, ["Coś."]);
  assert.equal(r.wynik, null);
});

test("znacznik WSKAZOWKA razem z KONIEC: KONIEC zostaje ostatni", () => {
  const r = wytnijZnaczniki("Zakończenie.\n[[WSKAZOWKA:W6]]\n[[KONIEC:ROZWIAZANA]]");
  assert.equal(r.tekst, "Zakończenie.");
  assert.deepEqual(r.wskazowki, ["W6"]);
  assert.equal(r.wynik, "rozwiazana");
});

test("odpowiedź bez znaczników nie zgłasza wskazówek", () => {
  assert.deepEqual(wytnijZnaczniki("Sama rozmowa.").wskazowki, []);
});

test("strumień: niedokończony znacznik WSKAZOWKA nie trafia do gracza", () => {
  assert.equal(bezZnacznikow("Dobrze.\n[[WSKAZ"), "Dobrze.");
  assert.equal(bezZnacznikow("Dobrze.\n[[WSKAZOWKA:W1]]"), "Dobrze.");
});

test("dopiszNotatki pomija powtórzone wpisy", () => {
  assert.deepEqual(dopiszNotatki(["Jeden."], ["jeden.", "Dwa."]), ["Jeden.", "Dwa."]);
});

test("odczytajStan: pusty obiekt, śmieci i poprawny stan", () => {
  assert.deepEqual(odczytajStan({}), pusty);
  assert.deepEqual(odczytajStan(null), pusty);
  assert.deepEqual(odczytajStan({ wskazowki: ["W1", 5], etap: 0 }), { wskazowki: ["W1"], etap: 1 });
  assert.deepEqual(odczytajStan({ wskazowki: ["W1"], etap: 2 }), { wskazowki: ["W1"], etap: 2 });
});

test("przyjęcie wskazówki: trafia do stanu i do notatnika (tekst autorki)", () => {
  const r = zastosujWskazowki(pusty, ["W1"], mech);
  assert.deepEqual(r.stan, { wskazowki: ["W1"], etap: 1 });
  assert.deepEqual(r.przyjete.map((w) => w.notatka), ["Pierwsza."]);
  assert.deepEqual(r.odrzucone, []);
});

test("nieznane id jest odrzucone", () => {
  const r = zastosujWskazowki(pusty, ["W99"], mech);
  assert.deepEqual(r.stan, pusty);
  assert.deepEqual(r.odrzucone, [{ id: "W99", powod: "nieznana" }]);
});

test("niespełnione `wymaga`: wskazówka odrzucona, bez zmiany stanu", () => {
  const r = zastosujWskazowki(pusty, ["W3"], mech);
  assert.deepEqual(r.stan, pusty);
  assert.deepEqual(r.odrzucone, [{ id: "W3", powod: "warunek" }]);
});

test("`wymaga` spełnione w tym samym ruchu przez wcześniejsze zgłoszenie", () => {
  const r = zastosujWskazowki(pusty, ["W1", "W3"], mech);
  assert.deepEqual(r.stan.wskazowki, ["W1", "W3"]);
  assert.deepEqual(r.odrzucone, []);
});

test("kolejność zgłoszeń ma znaczenie: W3 przed W1 w jednym ruchu jest odrzucona", () => {
  const r = zastosujWskazowki(pusty, ["W3", "W1"], mech);
  assert.deepEqual(r.stan.wskazowki, ["W1"]);
  assert.deepEqual(r.odrzucone, [{ id: "W3", powod: "warunek" }]);
});

test("wskazówka już odkryta nie jest dopisywana drugi raz ani nie jest błędem", () => {
  const stan = { wskazowki: ["W1"], etap: 1 };
  const r = zastosujWskazowki(stan, ["W1"], mech);
  assert.deepEqual(r.stan, stan);
  assert.deepEqual(r.przyjete, []);
  assert.deepEqual(r.odrzucone, []);
});

test("zastosujWskazowki nie zmienia przekazanego stanu", () => {
  const stan = { wskazowki: ["W1"], etap: 1 };
  zastosujWskazowki(stan, ["W2"], mech);
  assert.deepEqual(stan, { wskazowki: ["W1"], etap: 1 });
});

test("etapy: przejście do etapu 2 po spełnieniu warunku", () => {
  assert.equal(policzEtap([], mech.etapy), 1);
  assert.equal(policzEtap(["W1"], mech.etapy), 1);
  assert.equal(policzEtap(["W2", "W1"], mech.etapy), 2);
  assert.equal(zastosujWskazowki(pusty, ["W1", "W2"], mech).stan.etap, 2);
  assert.equal(policzEtap(["W1"], undefined), 1);
});

test("liniaStanu: jasny zapis dla modelu", () => {
  assert.equal(liniaStanu(pusty), "[Stan: odkryte wskazówki: brak; etap 1]");
  assert.equal(liniaStanu({ wskazowki: ["W1", "W2"], etap: 2 }), "[Stan: odkryte wskazówki: W1, W2; etap 2]");
});

test("sprawdzMechanike wykrywa typowe błędy autora", () => {
  assert.deepEqual(sprawdzMechanike(mech), []);
  assert.ok(sprawdzMechanike({}).length > 0);
  assert.ok(sprawdzMechanike({ wskazowki: [{ id: "W1", wymaga: ["W9"], notatka: "x" }] }).some((b) => b.includes("W9")));
  assert.ok(sprawdzMechanike({ wskazowki: [{ id: "W1", wymaga: [], notatka: "" }] }).some((b) => b.includes("notatki")));
  assert.ok(
    sprawdzMechanike({
      wskazowki: [{ id: "W1", wymaga: [], notatka: "x" }, { id: "W1", wymaga: [], notatka: "y" }],
    }).some((b) => b.includes("Powtórzone")),
  );
  assert.ok(sprawdzMechanike({ wskazowki: [{ id: "W1", wymaga: ["W1"], notatka: "x" }] }).some((b) => b.includes("samej siebie")));
});

// Każdy plik mechanika.json w repozytorium musi być poprawny i zgodny z biblią tej sprawy.
const katalog = path.join(SERWIS, "tresci", "sprawy");
for (const sprawa of fs.readdirSync(katalog)) {
  const plik = path.join(katalog, sprawa, "mechanika.json");
  if (!fs.existsSync(plik)) continue;
  test(`mechanika.json sprawy ${sprawa}: poprawna i zgodna z biblią`, () => {
    const m = JSON.parse(fs.readFileSync(plik, "utf8"));
    assert.deepEqual(sprawdzMechanike(m), []);
    const biblia = fs.readFileSync(path.join(katalog, sprawa, "biblia.md"), "utf8");
    for (const w of m.wskazowki) {
      assert.ok(new RegExp(`^\\| ${w.id} \\|`, "m").test(biblia), `Wskazówki ${w.id} nie ma w tabeli wskazówek biblii.`);
    }
    // Wskazówki z biblii bez wpisu w mechanice też są błędem: model mógłby je odsłonić bez śladu w stanie.
    const wBiblii = [...biblia.matchAll(/^\| (W\d+) \|/gm)].map((x) => x[1]);
    for (const id of wBiblii) assert.ok(m.wskazowki.some((w) => w.id === id), `Wskazówka ${id} z biblii nie ma wpisu w mechanika.json.`);
  });
}
