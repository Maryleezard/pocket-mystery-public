// Testy oceny oskarżenia (faza B1) bez modelu i bez Supabase (nic nie kosztuje): npm run test:mechanika
// Werdykt liczy kod; model dostaje tylko gotową linię [WERDYKT: ...] i opowiada scenę z biblii.
import test from "node:test";
import assert from "node:assert/strict";
import {
  liniaWerdyktu,
  ocenOskarzenie,
  odczytajStan,
  probyPozostale,
  sprawdzMechanike,
  zapiszOskarzenie,
} from "../src/lib/stan-gry.ts";

const mech = {
  wskazowki: [
    { id: "W1", wymaga: [], notatka: "a" },
    { id: "W2", wymaga: [], notatka: "b" },
    { id: "W5", wymaga: [], notatka: "c" },
    { id: "W6", wymaga: [], notatka: "d" },
  ],
  podejrzani: [
    { id: "P1", nazwa: "Jan Kowalski", opis: "ogrodnik" },
    { id: "P2", nazwa: "Anna Nowak" },
    { id: "P3", nazwa: "Burek" },
  ],
  rozwiazanie: { sprawca: "P1", uzasadnienie: [["W1", "W2"], ["W5", "W6"]] },
};
const maWszystko = { wskazowki: ["W1", "W2", "W5", "W6"], etap: 2 };

test("pełne rozwiązanie: właściwy sprawca i dowód z każdej grupy", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W2", "W6"] }, 2);
  assert.equal(o.ok, true);
  assert.equal(o.werdykt, "pelne_rozwiazanie");
  assert.equal(o.wynik, "rozwiazana");
  assert.equal(o.probyPo, 2);
  assert.deepEqual(o.brakujaceGrupy, []);
});

test("trafiony bez dowodu: brak dowodu z jednej grupy, próba nie przepada, gra trwa", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W2"] }, 2);
  assert.equal(o.werdykt, "trafiony_bez_dowodu");
  assert.equal(o.wynik, null);
  assert.equal(o.probyPo, 2);
  assert.deepEqual(o.brakujaceGrupy, [["W5", "W6"]]);
});

test("trafiony bez żadnych dowodów (pusta lista) to też „bez dowodu”, a nie błąd", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: [] }, 2);
  assert.equal(o.werdykt, "trafiony_bez_dowodu");
  assert.equal(o.brakujaceGrupy.length, 2);
});

test("błędne oskarżenie zużywa próbę; kod wie, kogo oskarżono", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P3", dowody: ["W1", "W6"] }, 2);
  assert.equal(o.werdykt, "bledne");
  assert.equal(o.podejrzany.nazwa, "Burek");
  assert.equal(o.probyPo, 1);
  assert.equal(o.wynik, null);
});

test("błędne oskarżenie przy ostatniej próbie kończy grę porażką", () => {
  const stan = zapiszOskarzenie(maWszystko, ocenOskarzenie(maWszystko, mech, { podejrzany: "P2", dowody: [] }, 2));
  assert.equal(probyPozostale(stan, 2), 1);
  const o = ocenOskarzenie(stan, mech, { podejrzany: "P3", dowody: [] }, 2);
  assert.equal(o.werdykt, "porazka");
  assert.equal(o.wynik, "porazka");
  assert.equal(o.probyPo, 0);
});

test("trafiony bez dowodu nie zmniejsza liczby prób, nawet kilka razy", () => {
  let stan = maWszystko;
  for (let i = 0; i < 3; i++) {
    const o = ocenOskarzenie(stan, mech, { podejrzany: "P1", dowody: ["W1"] }, 2);
    assert.equal(o.werdykt, "trafiony_bez_dowodu");
    stan = zapiszOskarzenie(stan, o);
  }
  assert.equal(probyPozostale(stan, 2), 2);
  assert.equal(stan.oskarzenia.length, 3);
});

test("po pełnym rozwiązaniu i po porażce kolejne oskarżenie jest odrzucone", () => {
  const wygrana = zapiszOskarzenie(maWszystko, ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W5"] }, 2));
  assert.deepEqual(ocenOskarzenie(wygrana, mech, { podejrzany: "P2", dowody: [] }, 2), { ok: false, powod: "gra_zakonczona" });
  let przegrana = maWszystko;
  for (const p of ["P2", "P3"]) {
    przegrana = zapiszOskarzenie(przegrana, ocenOskarzenie(przegrana, mech, { podejrzany: p, dowody: [] }, 2));
  }
  assert.equal(ocenOskarzenie(przegrana, mech, { podejrzany: "P1", dowody: [] }, 2).powod, "gra_zakonczona");
});

test("odrzucenia: nieznany podejrzany, dowód nieodkryty, brak prób, brak rozwiązania", () => {
  assert.deepEqual(ocenOskarzenie(maWszystko, mech, { podejrzany: "P9", dowody: [] }, 2), {
    ok: false,
    powod: "nieznany_podejrzany",
    szczegol: "P9",
  });
  const nieodkryty = ocenOskarzenie({ wskazowki: ["W1"], etap: 1 }, mech, { podejrzany: "P1", dowody: ["W1", "W6"] }, 2);
  assert.deepEqual(nieodkryty, { ok: false, powod: "dowod_nieodkryty", szczegol: "W6" });
  assert.equal(ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: [] }, 0).powod, "brak_prob");
  assert.equal(
    ocenOskarzenie(maWszystko, { wskazowki: mech.wskazowki }, { podejrzany: "P1", dowody: [] }, 2).powod,
    "brak_rozwiazania",
  );
});

test("powtórzone id dowodów nie psują oceny", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W1", "W5", "W5"] }, 2);
  assert.equal(o.werdykt, "pelne_rozwiazanie");
});

test("ocena i zapis nie zmieniają przekazanego stanu", () => {
  const stan = { wskazowki: ["W1", "W5"], etap: 1 };
  const kopia = JSON.parse(JSON.stringify(stan));
  const nowy = zapiszOskarzenie(stan, ocenOskarzenie(stan, mech, { podejrzany: "P2", dowody: ["W1"] }, 2));
  assert.deepEqual(stan, kopia);
  assert.equal(nowy.oskarzenia.length, 1);
});

test("odczytajStan zachowuje poprawną historię oskarżeń i odrzuca śmieci", () => {
  const ok = odczytajStan({ wskazowki: ["W1"], etap: 1, oskarzenia: [{ podejrzany: "P2", werdykt: "bledne" }] });
  assert.deepEqual(ok.oskarzenia, [{ podejrzany: "P2", werdykt: "bledne" }]);
  const smieci = odczytajStan({ oskarzenia: [{ podejrzany: 5, werdykt: "bledne" }, { podejrzany: "P1", werdykt: "dziwny" }, null] });
  assert.equal(smieci.oskarzenia, undefined);
  assert.deepEqual(odczytajStan({}), { wskazowki: [], etap: 1 });
});

test("liniaWerdyktu: czytelna linia dla modelu dla każdego werdyktu", () => {
  const o = (p, d, l = 2) => ocenOskarzenie(maWszystko, mech, { podejrzany: p, dowody: d }, l);
  assert.equal(liniaWerdyktu(o("P1", ["W1", "W5"])), "[WERDYKT: pełne rozwiązanie; oskarżono: Jan Kowalski]");
  assert.match(
    liniaWerdyktu(o("P1", ["W1"])),
    /trafiony strzał bez dowodu; oskarżono: Jan Kowalski; próba nie przepada, pozostałe próby: 2/,
  );
  assert.equal(liniaWerdyktu(o("P3", [])), "[WERDYKT: błędne oskarżenie; oskarżono: Burek; pozostałe próby: 1]");
  assert.equal(liniaWerdyktu(o("P3", [], 1)), "[WERDYKT: porażka; oskarżono: Burek; to była ostatnia próba]");
});

test("sprawdzMechanike: lista podejrzanych i sprawca", () => {
  assert.deepEqual(sprawdzMechanike(mech), []);
  assert.ok(sprawdzMechanike({ ...mech, podejrzani: undefined }).some((b) => b.includes("podejrzani")));
  assert.ok(sprawdzMechanike({ ...mech, rozwiazanie: { sprawca: "P9", uzasadnienie: [] } }).some((b) => b.includes("P9")));
  assert.ok(
    sprawdzMechanike({ ...mech, podejrzani: [{ id: "P1", nazwa: "a" }, { id: "P1", nazwa: "b" }] }).some((b) =>
      b.includes("Powtórzone id podejrzanego"),
    ),
  );
  assert.ok(sprawdzMechanike({ ...mech, rozwiazanie: { sprawca: "P1", uzasadnienie: [[]] } }).some((b) => b.includes("Pusta grupa")));
});

import { daneFormularza, tekstOskarzeniaGracza } from "../src/lib/stan-gry.ts";

test("daneFormularza: osoby, odkryte dowody z tekstem autorki i liczba prób", () => {
  const d = daneFormularza({ wskazowki: ["W1", "W6", "W99"], etap: 2 }, mech, 2);
  assert.deepEqual(d.podejrzani.map((p) => p.id), ["P1", "P2", "P3"]);
  assert.deepEqual(d.dowody, [{ id: "W1", tekst: "a" }, { id: "W6", tekst: "d" }]);
  assert.equal(d.proby, 2);
  assert.equal(d.mozna, true);
});

test("daneFormularza: nie zdradza rozwiązania (żadnego pola ze sprawcą ani grupami uzasadnienia)", () => {
  const tekst = JSON.stringify(daneFormularza(maWszystko, mech, 2));
  assert.ok(!tekst.includes("sprawca"));
  assert.ok(!tekst.includes("uzasadnienie"));
});

test("daneFormularza: mozna=false po zakończeniu gry, bez prób i dla sprawy bez rozwiązania", () => {
  const wygrana = zapiszOskarzenie(maWszystko, ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W5"] }, 2));
  assert.equal(daneFormularza(wygrana, mech, 2).mozna, false);
  assert.equal(daneFormularza(maWszystko, mech, 0).mozna, false);
  assert.equal(daneFormularza(maWszystko, { wskazowki: mech.wskazowki }, 2).mozna, false);
});

test("tekstOskarzeniaGracza: kogo, motyw i dowody z notatnika", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W5"] }, 2);
  const dowody = [{ id: "W1", tekst: "a" }, { id: "W5", tekst: "c" }];
  assert.equal(tekstOskarzeniaGracza(o, dowody, "chciał się popisać"), "Oskarżam: Jan Kowalski. Motyw: chciał się popisać. Dowody: a | c");
  assert.equal(tekstOskarzeniaGracza(o, dowody, "Chciał się popisać!").includes("popisać! Dowody"), true);
  assert.equal(tekstOskarzeniaGracza(o, [], ""), "Oskarżam: Jan Kowalski. Dowodów nie przedstawiam.");
});

import { zastosujWskazowki } from "../src/lib/stan-gry.ts";

test("zastosujWskazowki zachowuje historię oskarżeń (błąd wykryty w teście na żywo)", () => {
  const poOskarzeniu = zapiszOskarzenie(maWszystko, ocenOskarzenie(maWszystko, mech, { podejrzany: "P3", dowody: [] }, 2));
  assert.equal(probyPozostale(poOskarzeniu, 2), 1);
  const poRuchu = zastosujWskazowki(poOskarzeniu, [], mech).stan;
  assert.deepEqual(poRuchu.oskarzenia, poOskarzeniu.oskarzenia);
  assert.equal(probyPozostale(poRuchu, 2), 1);
  const poNowejWskazowce = zastosujWskazowki({ ...poOskarzeniu, wskazowki: ["W1"] }, ["W2"], mech).stan;
  assert.deepEqual(poNowejWskazowce.wskazowki, ["W1", "W2"]);
  assert.equal(poNowejWskazowce.oskarzenia.length, 1);
});

import { zlozTekstOskarzenia } from "../src/lib/stan-gry.ts";

test("zlozTekstOskarzenia: ten sam tekst składa serwer i przeglądarka", () => {
  const o = ocenOskarzenie(maWszystko, mech, { podejrzany: "P1", dowody: ["W1", "W5"] }, 2);
  const dowody = [{ id: "W1", tekst: "a" }, { id: "W5", tekst: "c" }];
  assert.equal(
    tekstOskarzeniaGracza(o, dowody, "motyw"),
    zlozTekstOskarzenia("Jan Kowalski", ["a", "c"], "motyw"),
  );
  assert.equal(zlozTekstOskarzenia("X", [], ""), "Oskarżam: X. Dowodów nie przedstawiam.");
});

import { wygladaNaOskarzenie } from "../src/lib/stan-gry.ts";

test("wygladaNaOskarzenie: formalne oskarżenie na początku ruchu, ale nie zwykła rozmowa", () => {
  for (const t of ["oskarżam ogrodnika", "Oskarżam Jana", "  oskarzam burka", "Chcę oskarżyć Tadeusza", "zamierzam oskarżyć sąsiadkę"]) {
    assert.equal(wygladaNaOskarzenie(t), true, t);
  }
  for (const t of [
    "Nie oskarżam jeszcze nikogo, ale pytam o godzinę",
    "Dlaczego miałabym oskarżać Tadeusza?",
    "Czy ktoś Cię oskarżał?",
    "Myślę, że to ogrodnik",
    "Oglądam zrzut ekranu",
    "oskarżenie to poważna sprawa",
  ]) {
    assert.equal(wygladaNaOskarzenie(t), false, t);
  }
});

import { widoczniPodejrzani } from "../src/lib/stan-gry.ts";

const mechUkryty = {
  ...mech,
  podejrzani: [
    { id: "P1", nazwa: "Mateusz" },
    { id: "P2", nazwa: "Michał" },
    { id: "P3", nazwa: "Kuba, listonosz", widocznyPo: ["W1", "W5"] },
  ],
  rozwiazanie: { sprawca: "P3", uzasadnienie: [["W1", "W2"], ["W5", "W6"]] },
};

test("widocznyPo: ukryty podejrzany pojawia się dopiero po odkryciu wskazówki", () => {
  assert.deepEqual(widoczniPodejrzani({ wskazowki: [], etap: 1 }, mechUkryty).map((p) => p.id), ["P1", "P2"]);
  assert.deepEqual(widoczniPodejrzani({ wskazowki: ["W2"], etap: 1 }, mechUkryty).map((p) => p.id), ["P1", "P2"]);
  assert.deepEqual(widoczniPodejrzani({ wskazowki: ["W5"], etap: 1 }, mechUkryty).map((p) => p.id), ["P1", "P2", "P3"]);
});

test("widocznyPo: formularz nie pokazuje ukrytej osoby, a oskarżenie jej „na ślepo” jest odrzucone", () => {
  const poczatek = { wskazowki: ["W2"], etap: 1 };
  assert.deepEqual(daneFormularza(poczatek, mechUkryty, 2).podejrzani.map((p) => p.id), ["P1", "P2"]);
  assert.deepEqual(ocenOskarzenie(poczatek, mechUkryty, { podejrzany: "P3", dowody: ["W2"] }, 2), {
    ok: false,
    powod: "nieznany_podejrzany",
    szczegol: "P3",
  });
});

test("widocznyPo: po odkryciu wskazówki sprawcę można oskarżyć i wygrać", () => {
  const stan = { wskazowki: ["W1", "W6"], etap: 2 };
  const o = ocenOskarzenie(stan, mechUkryty, { podejrzany: "P3", dowody: ["W1", "W6"] }, 2);
  assert.equal(o.werdykt, "pelne_rozwiazanie");
});

test("sprawdzMechanike: widocznyPo musi wskazywać istniejące wskazówki", () => {
  assert.deepEqual(sprawdzMechanike(mechUkryty), []);
  const zle = { ...mechUkryty, podejrzani: [...mechUkryty.podejrzani.slice(0, 2), { id: "P3", nazwa: "S", widocznyPo: ["W99"] }] };
  assert.ok(sprawdzMechanike(zle).some((b) => b.includes("W99")));
});
