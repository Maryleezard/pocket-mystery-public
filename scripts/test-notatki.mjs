// Test narzędzia notatki.mjs na kopii folderu spraw (nic nie zmienia w prawdziwych plikach): npm run test:mechanika
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERWIS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKRYPT = path.join(SERWIS, "scripts", "notatki.mjs");

function nowyKatalogRobocz() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notatki-test-"));
  fs.cpSync(path.join(SERWIS, "tresci", "sprawy"), path.join(dir, "sprawy"), { recursive: true });
  return dir;
}
function uruchom(dir, ...args) {
  return spawnSync(process.execPath, [SKRYPT, ...args, "--katalog", path.join(dir, "sprawy")], { encoding: "utf8" });
}
const mechanikaPlik = (dir, sprawa) => path.join(dir, "sprawy", sprawa, "mechanika.json");

test("eksport, a potem import bez zmian niczego nie zmienia w plikach", () => {
  const dir = nowyKatalogRobocz();
  const txt = path.join(dir, "notatki.txt");
  const przed = fs.readFileSync(mechanikaPlik(dir, "archi-bald"), "utf8");
  assert.equal(uruchom(dir, "eksport", txt).status, 0);
  const wynik = uruchom(dir, "import", txt);
  assert.equal(wynik.status, 0, wynik.stderr);
  assert.match(wynik.stdout, /Zmienionych wpisów: 0/);
  assert.equal(fs.readFileSync(mechanikaPlik(dir, "archi-bald"), "utf8"), przed);
});

test("poprawka jednego wpisu zmienia tylko tę notatkę i zostawia formatowanie pliku", () => {
  const dir = nowyKatalogRobocz();
  const txt = path.join(dir, "notatki.txt");
  uruchom(dir, "eksport", txt);
  const przed = fs.readFileSync(mechanikaPlik(dir, "trzecia-ryba"), "utf8");
  const zawartosc = fs.readFileSync(txt, "utf8").replace(/^﻿/, "");
  const poprawiony = zawartosc.replace(/^W2 \| .*$/m, 'W2 | Państwo młodzi od świtu mają bóle brzucha i „stres przed życiem rodzinnym”.');
  assert.notEqual(poprawiony, zawartosc);
  fs.writeFileSync(txt, poprawiony, "utf8");
  const wynik = uruchom(dir, "import", txt);
  assert.equal(wynik.status, 0, wynik.stderr);
  assert.match(wynik.stdout, /Zmienionych wpisów: 1/);
  const po = fs.readFileSync(mechanikaPlik(dir, "trzecia-ryba"), "utf8");
  const przedLinie = przed.split(/\r?\n/);
  const poLinie = po.split(/\r?\n/);
  assert.equal(poLinie.length, przedLinie.length);
  const rozne = poLinie.filter((l, i) => l !== przedLinie[i]);
  assert.equal(rozne.length, 1);
  assert.match(rozne[0], /stres przed życiem rodzinnym/);
  const mech = JSON.parse(po);
  assert.equal(mech.wskazowki.find((w) => w.id === "W2").notatka, "Państwo młodzi od świtu mają bóle brzucha i „stres przed życiem rodzinnym”.");
});

test("tryb --suchy pokazuje zmianę, ale niczego nie zapisuje", () => {
  const dir = nowyKatalogRobocz();
  const txt = path.join(dir, "notatki.txt");
  uruchom(dir, "eksport", txt);
  const przed = fs.readFileSync(mechanikaPlik(dir, "spokojna-wola"), "utf8");
  fs.writeFileSync(txt, fs.readFileSync(txt, "utf8").replace(/^W1 \| .*$/m, "W1 | Nowy tekst do próby."), "utf8");
  const wynik = uruchom(dir, "import", txt, "--suchy");
  assert.equal(wynik.status, 0, wynik.stderr);
  assert.match(wynik.stdout, /nic nie zapisano/);
  assert.equal(fs.readFileSync(mechanikaPlik(dir, "spokojna-wola"), "utf8"), przed);
});

test("błędny plik jest odrzucany w całości: brakująca linia, pusty wpis, nieznana wskazówka", () => {
  const dir = nowyKatalogRobocz();
  const txt = path.join(dir, "notatki.txt");
  uruchom(dir, "eksport", txt);
  const przed = fs.readFileSync(mechanikaPlik(dir, "archi-bald"), "utf8");
  const baza = fs.readFileSync(txt, "utf8").replace(/^﻿/, "");

  fs.writeFileSync(txt, baza.replace(/^W3 \| .*\r?\n/m, ""), "utf8");
  let wynik = uruchom(dir, "import", txt);
  assert.notEqual(wynik.status, 0);
  assert.match(wynik.stderr, /brakuje wpisu/);

  fs.writeFileSync(txt, baza.replace(/^W3 \| .*$/m, "W3 | "), "utf8");
  wynik = uruchom(dir, "import", txt);
  assert.notEqual(wynik.status, 0);
  assert.match(wynik.stderr, /pusty/);

  fs.writeFileSync(txt, baza + "\r\nW99 | Dopisana wskazówka\r\n", "utf8");
  wynik = uruchom(dir, "import", txt);
  assert.notEqual(wynik.status, 0);

  assert.equal(fs.readFileSync(mechanikaPlik(dir, "archi-bald"), "utf8"), przed);
});
