// Notatki do redakcji: wpisy do notatnika z plików mechanika.json w jednym pliku tekstowym.
//
//   npm run notatki -- eksport [plik]            zapisuje notatki wszystkich spraw do pliku tekstowego
//   npm run notatki -- import [plik] [--suchy]   wczytuje poprawione notatki z powrotem do mechanika.json
//
// Autorka poprawia tylko tekst po znaku „|” w pliku (w Notatniku). Import podmienia w mechanika.json wyłącznie
// pole `notatka` istniejących wskazówek i niczego więcej nie zmienia ani nie przeformatowuje.
// Opcja --suchy pokazuje, co by się zmieniło, bez zapisu. Opcja --katalog <folder> wskazuje inny folder spraw (testy).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERWIS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argumenty = process.argv.slice(2);
const polecenie = argumenty[0];
const suchy = argumenty.includes("--suchy");
const iKatalog = argumenty.indexOf("--katalog");
const KATALOG = iKatalog >= 0 ? path.resolve(argumenty[iKatalog + 1]) : path.join(SERWIS, "tresci", "sprawy");
const pozycyjne = argumenty.slice(1).filter((a, i, t) => !a.startsWith("--") && t[i - 1] !== "--katalog");
const DOMYSLNY_PLIK = path.resolve(SERWIS, "..", "App-Store", "notatki-do-redakcji.txt");
const plik = pozycyjne[0] ? path.resolve(pozycyjne[0]) : DOMYSLNY_PLIK;

function sprawyZMechanika() {
  return fs
    .readdirSync(KATALOG, { withFileTypes: true })
    .filter((k) => k.isDirectory() && fs.existsSync(path.join(KATALOG, k.name, "mechanika.json")))
    .map((k) => {
      const opisPlik = path.join(KATALOG, k.name, "sprawa.json");
      const nazwa = fs.existsSync(opisPlik) ? JSON.parse(fs.readFileSync(opisPlik, "utf8")).nazwa : k.name;
      return { id: k.name, nazwa, numer: fs.existsSync(opisPlik) ? JSON.parse(fs.readFileSync(opisPlik, "utf8")).numer : 99 };
    })
    .sort((a, b) => a.numer - b.numer);
}

function odczytajMechanike(id) {
  return JSON.parse(fs.readFileSync(path.join(KATALOG, id, "mechanika.json"), "utf8"));
}

if (polecenie === "eksport") {
  const linie = [
    "NOTATKI DO REDAKCJI (Pocket Mystery)",
    "",
    "Jak to działa: każdy wpis to jedna linia „Wn | tekst”. To, co gracz zobaczy w notatniku, gdy odkryje wskazówkę.",
    "Poprawiaj tylko tekst po znaku „|”. Zasady:",
    "  - jeden wpis w jednej linii (bez Entera w środku),",
    "  - zostaw numer wskazówki (W1, W2…) i znak „|” bez zmian,",
    "  - używaj polskich cudzysłowów „ ” i półpauzy –,",
    "  - opisuj tylko to, co gracz zobaczył lub usłyszał w scenie (bez wniosków i znaczenia tropu),",
    "  - nie dodawaj ani nie usuwaj wskazówek: lista zostaje taka sama.",
    "Gdy skończysz, zapisz plik i daj znać; wczytam zmiany do gry.",
    "",
  ];
  for (const s of sprawyZMechanika()) {
    linie.push(`## ${s.id} | ${s.nazwa}`, "");
    for (const w of odczytajMechanike(s.id).wskazowki) linie.push(`${w.id} | ${w.notatka}`);
    linie.push("");
  }
  fs.mkdirSync(path.dirname(plik), { recursive: true });
  // BOM i CRLF, żeby Notatnik zawsze poprawnie wyświetlił polskie znaki i końce linii.
  fs.writeFileSync(plik, "﻿" + linie.join("\r\n"), "utf8");
  console.log(`Zapisano notatki do redakcji: ${plik}`);
} else if (polecenie === "import") {
  if (!fs.existsSync(plik)) {
    console.error(`Brak pliku: ${plik}`);
    process.exit(1);
  }
  const tekst = fs.readFileSync(plik, "utf8").replace(/^﻿/, "");
  const wpisy = new Map(); // sprawa -> Map(id -> tekst)
  let biezaca = null;
  const bledy = [];
  for (const [nr, linia] of tekst.split(/\r?\n/).entries()) {
    const naglowek = linia.match(/^##\s+([a-z0-9-]+)\s*\|/);
    if (naglowek) {
      biezaca = naglowek[1];
      wpisy.set(biezaca, new Map());
      continue;
    }
    const wpis = linia.match(/^(W\d+)\s*\|\s?(.*)$/);
    if (!wpis) continue;
    if (!biezaca) {
      bledy.push(`Linia ${nr + 1}: wpis ${wpis[1]} przed nagłówkiem sprawy.`);
      continue;
    }
    if (wpisy.get(biezaca).has(wpis[1])) bledy.push(`Linia ${nr + 1}: powtórzony wpis ${wpis[1]} w sprawie ${biezaca}.`);
    wpisy.get(biezaca).set(wpis[1], wpis[2].trim());
  }

  const zmiany = [];
  const nowe = new Map(); // sprawa -> nowa treść pliku
  for (const [sprawa, mapa] of wpisy) {
    const pPlik = path.join(KATALOG, sprawa, "mechanika.json");
    if (!fs.existsSync(pPlik)) {
      bledy.push(`Nieznana sprawa w pliku: ${sprawa}.`);
      continue;
    }
    let surowy = fs.readFileSync(pPlik, "utf8");
    const mech = JSON.parse(surowy);
    const znane = new Set(mech.wskazowki.map((w) => w.id));
    for (const id of mapa.keys()) if (!znane.has(id)) bledy.push(`Sprawa ${sprawa}: nieznana wskazówka ${id}.`);
    for (const w of mech.wskazowki) {
      if (!mapa.has(w.id)) {
        bledy.push(`Sprawa ${sprawa}: w pliku brakuje wpisu ${w.id} (nie usuwaj linii).`);
        continue;
      }
      const nowyTekst = mapa.get(w.id);
      if (!nowyTekst) {
        bledy.push(`Sprawa ${sprawa}: wpis ${w.id} jest pusty.`);
        continue;
      }
      if (nowyTekst === w.notatka) continue;
      // Podmiana wyłącznie literału tekstowego pola `notatka` tej wskazówki, z zachowaniem formatowania pliku.
      const poId = surowy.indexOf(`"id": "${w.id}"`);
      const poNotatce = surowy.indexOf('"notatka":', poId);
      const start = surowy.indexOf('"', poNotatce + '"notatka":'.length);
      const literal = surowy.slice(start).match(/^"(?:[^"\\]|\\.)*"/)?.[0];
      if (poId < 0 || poNotatce < 0 || start < 0 || !literal) {
        bledy.push(`Sprawa ${sprawa}: nie udało się znaleźć pola notatki dla ${w.id}.`);
        continue;
      }
      surowy = surowy.slice(0, start) + JSON.stringify(nowyTekst) + surowy.slice(start + literal.length);
      zmiany.push({ sprawa, id: w.id, stary: w.notatka, nowy: nowyTekst });
    }
    nowe.set(sprawa, surowy);
  }

  if (bledy.length) {
    console.error("Nie wczytano niczego, bo w pliku są błędy:\n- " + bledy.join("\n- "));
    process.exit(1);
  }
  // Kontrola końcowa: każdy zmieniony plik musi nadal być poprawnym JSON-em z tą samą liczbą wskazówek.
  for (const [sprawa, surowy] of nowe) {
    const sprawdzony = JSON.parse(surowy);
    if (sprawdzony.wskazowki.length !== odczytajMechanike(sprawa).wskazowki.length) {
      console.error(`Błąd wewnętrzny: zmieniła się liczba wskazówek w sprawie ${sprawa}. Nie zapisano niczego.`);
      process.exit(1);
    }
  }
  for (const z of zmiany) console.log(`[${z.sprawa}] ${z.id}\n  było:  ${z.stary}\n  jest:  ${z.nowy}`);
  console.log(`\nZmienionych wpisów: ${zmiany.length}${suchy ? " (tryb --suchy: nic nie zapisano)" : ""}.`);
  if (!suchy) {
    for (const [sprawa, surowy] of nowe) {
      const pPlik = path.join(KATALOG, sprawa, "mechanika.json");
      if (surowy !== fs.readFileSync(pPlik, "utf8")) fs.writeFileSync(pPlik, surowy, "utf8");
    }
  }
} else {
  console.error("Użycie: npm run notatki -- eksport [plik]  |  npm run notatki -- import [plik] [--suchy]");
  process.exit(1);
}
