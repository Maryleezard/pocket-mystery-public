// Test rozgrywki z mistrzem gry z wiersza poleceń, bez Supabase i logowania.
// Odtwarza wywołanie z src/lib/mistrz-gry.ts i src/app/api/gry/[id]/ruch/route.ts:
// ten sam prompt systemowy, model i ustawienia. Każdy ruch kosztuje prawdziwe pieniądze
// z klucza w .env.local (zwykle kilka groszy po pierwszym ruchu dzięki cache).
//
// Użycie (z folderu serwis):
//   npm run test:gra -- <id-sprawy> <nazwa-gry> start
//   npm run test:gra -- <id-sprawy> <nazwa-gry> "tekst ruchu gracza"
//   npm run test:gra -- <id-sprawy> <nazwa-gry> log        (cała dotychczasowa rozmowa)
//
// Przebieg gry zapisuje się w dane/testy/<id-sprawy>-<nazwa-gry>.json.
// Gdy zmienisz parametry wywołania w mistrz-gry.ts, popraw je też tutaj (sekcja „Wywołanie”).
import Anthropic from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Ta sama logika znaczników i stanu co na serwerze (bez kopiowania kodu).
import { wytnijZnaczniki, dopiszNotatki } from "../src/lib/znaczniki.ts";
import {
  liniaStanu, liniaWerdyktu, ocenOskarzenie, odczytajStan, sprawdzMechanike, tekstOskarzeniaGracza,
  zapiszOskarzenie, zastosujWskazowki,
} from "../src/lib/stan-gry.ts";

const SERWIS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const [sprawaId, nazwa, ...reszta] = process.argv.slice(2);
const ruch = reszta.join(" ").trim();
if (!sprawaId || !nazwa || !ruch) {
  console.error('Użycie: npm run test:gra -- <id-sprawy> <nazwa-gry> start | log | "tekst ruchu"');
  process.exit(1);
}
if (!/^[a-z0-9-]+$/.test(sprawaId) || !/^[A-Za-z0-9_-]+$/.test(nazwa)) {
  console.error("Id sprawy i nazwa gry mogą zawierać tylko litery, cyfry, myślniki i podkreślenia.");
  process.exit(1);
}

// Klucz API z .env.local; nigdzie go nie wypisujemy.
const envPlik = path.join(SERWIS, ".env.local");
if (fs.existsSync(envPlik)) {
  for (const l of fs.readFileSync(envPlik, "utf8").split(/\r?\n/)) {
    const m = l.match(/^ANTHROPIC_API_KEY=(.+)$/);
    if (m) process.env.ANTHROPIC_API_KEY = m[1].trim();
  }
}

const zrodlo = fs.readFileSync(path.join(SERWIS, "src/lib/mistrz-gry.ts"), "utf8");
const MODEL_DOMYSLNY = zrodlo.match(/export const MODEL = "([^"]+)"/)[1];
const CENY = new Function("return " + zrodlo.match(/const CENY[^=]*= (\{[\s\S]*?\n\});/)[1])();
// Model z sprawa.json (jeśli jest w cenniku), jak w modelSprawy() w mistrz-gry.ts.
const opisSprawy = JSON.parse(fs.readFileSync(path.join(SERWIS, "tresci/sprawy", sprawaId, "sprawa.json"), "utf8"));
// Do porównań modeli: MODEL_GRY=claude-opus-5-5 npm run test:gra -- ... (nadpisuje model sprawy tylko w tym teście).
const MODEL = process.env.MODEL_GRY in CENY
  ? process.env.MODEL_GRY
  : opisSprawy.model in CENY ? opisSprawy.model : MODEL_DOMYSLNY;
const CENA = CENY[MODEL];
const uwagi = new Function("return " + zrodlo.match(/const UWAGI_TECHNICZNE = (\[[\s\S]*?\])\.join/)[1])().join("\n");
// Mechanika sprawy (mechanika.json), jak w mechanikaSprawy() w sprawy.ts; bez pliku sprawa działa po staremu.
const plikMechaniki = path.join(SERWIS, "tresci/sprawy", sprawaId, "mechanika.json");
const mechanika = fs.existsSync(plikMechaniki) ? JSON.parse(fs.readFileSync(plikMechaniki, "utf8")) : null;
if (mechanika) {
  const bledy = sprawdzMechanike(mechanika);
  if (bledy.length) { console.error("Błędna mechanika.json: " + bledy.join(" ")); process.exit(1); }
}
const uwagiMechaniki = mechanika
  ? new Function("return " + zrodlo.match(/const UWAGI_MECHANIKI = (\[[\s\S]*?\])\.join/)[1])().join("\n")
  : null;
const sprawy = fs.readFileSync(path.join(SERWIS, "src/lib/sprawy.ts"), "utf8");
const KOMENDY = new Function("return " + sprawy.match(/const KOMENDY =\s*([\s\S]*?);\r?\n/)[1])();

const instrukcja = fs.readFileSync(path.join(SERWIS, "tresci/instrukcja-mistrza-gry.md"), "utf8");
const biblia = fs.readFileSync(path.join(SERWIS, "tresci/sprawy", sprawaId, "biblia.md"), "utf8");
const system = [
  uwagi, ...(uwagiMechaniki ? ["", uwagiMechaniki] : []), "",
  "=== INSTRUKCJA MISTRZA GRY ===", instrukcja, "",
  "=== BIBLIA SPRAWY (ściśle tajna dla gracza) ===", biblia, "",
  "=== KONIEC DOKUMENTÓW. Dalej zaczyna się rozgrywka. ===",
].join("\n");

// Wstęp jak w wstepSprawy(): akapity pod tytułem biblii do pierwszej sekcji, plus komendy.
function wstep() {
  const wst = [];
  for (const l of biblia.split(/\r?\n/).slice(1)) {
    if (l.startsWith("## ")) break;
    if (l.includes(" · @")) continue;
    wst.push(l.replace(/\\$/, "").trimEnd());
  }
  const akapity = wst.join("\n").split(/\n{2,}/).map((a) => a.trim()).filter(Boolean);
  return [...akapity, KOMENDY].join("\n\n");
}

const katalog = path.join(SERWIS, "dane", "testy");
fs.mkdirSync(katalog, { recursive: true });
const plik = path.join(katalog, `${sprawaId}-${nazwa}.json`);
const gra = fs.existsSync(plik)
  ? JSON.parse(fs.readFileSync(plik, "utf8"))
  : { historia: [], ruchy: 0, usd: 0, notatki: [], log: [], stan: odczytajStan(null) };
gra.stan = odczytajStan(gra.stan);

if (ruch === "log") {
  for (const w of gra.log) console.log(`\n--- ${w.rola.toUpperCase()}\n${w.tekst}`);
  console.log(`\n(ruchy: ${Math.max(gra.ruchy - 1, 0)}, koszt łącznie: ${gra.usd.toFixed(2)} USD)`);
  process.exit(0);
}

if (ruch === "start") {
  const w = wstep();
  gra.historia = [{ role: "user", content: "Rozpocznij grę." }, { role: "assistant", content: [{ type: "text", text: w }] }];
  gra.ruchy = 1; gra.usd = 0; gra.notatki = []; gra.stan = odczytajStan(null); gra.log = [{ rola: "mistrz", tekst: w }];
  fs.writeFileSync(plik, JSON.stringify(gra));
  console.log(w);
  process.exit(0);
}

if (!gra.historia.length) {
  console.error('Najpierw zacznij grę: npm run test:gra -- ' + sprawaId + " " + nazwa + " start");
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Brak ANTHROPIC_API_KEY w .env.local.");
  process.exit(1);
}

// === Wywołanie (zsynchronizowane z odpowiedzMistrza w mistrz-gry.ts) ===
// Oskarżenie jak z formularza (trasa oskarzenie/route.ts): @oskarz <id osoby> <W1,W2 albo -> [motyw]
// Werdykt liczy kod, model dostaje tylko gotową linię [WERDYKT: ...] i opowiada scenę z biblii.
let ocena = null, ruchDlaModelu = ruch, tekstGracza = ruch;
const oskarz = ruch.match(/^@oskarz\s+(\S+)\s+(\S+)\s*(.*)$/);
if (oskarz) {
  if (!mechanika?.rozwiazanie) { console.error("Ta sprawa nie ma oskarżenia w formularzu."); process.exit(1); }
  const dowodyId = oskarz[2] === "-" ? [] : oskarz[2].split(",");
  ocena = ocenOskarzenie(gra.stan, mechanika, { podejrzany: oskarz[1], dowody: dowodyId }, opisSprawy.probyOskarzenia);
  if (!ocena.ok) { console.error("Oskarżenie odrzucone: " + ocena.powod + (ocena.szczegol ? " (" + ocena.szczegol + ")" : "")); process.exit(1); }
  const dow = mechanika.wskazowki.filter((w) => dowodyId.includes(w.id)).map((w) => ({ id: w.id, tekst: w.notatka }));
  tekstGracza = tekstOskarzeniaGracza(ocena, dow, oskarz[3].trim());
  ruchDlaModelu = `${liniaWerdyktu(ocena)} ${tekstGracza}`;
}
const historia = [...gra.historia, { role: "user", content: `[Ruch ${gra.ruchy}]${mechanika ? " " + liniaStanu(gra.stan) : ""} ${ruchDlaModelu}` }];
const client = new Anthropic();
const msg = await client.beta.messages.stream({
  model: MODEL,
  max_tokens: 64000,
  output_config: { effort: "medium" },
  thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } },
  cache_control: { type: "ephemeral" },
  betas: ["server-side-fallback-2026-07-01", "thinking-binding-controls-2026-08-01"],
  fallbacks: "default",
  system,
  messages: historia,
}).finalMessage();
// === koniec wywołania ===

const u = msg.usage;
const usd = (u.input_tokens * CENA.wejscie + (u.cache_creation_input_tokens ?? 0) * CENA.zapisCache
  + (u.cache_read_input_tokens ?? 0) * CENA.odczytCache + u.output_tokens * CENA.wyjscie) / 1e6;
const { tekst, notatki, wskazowki, wynik: wynikModelu } = wytnijZnaczniki(msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
// Jak w route.ts: kod przyjmuje wskazówki, a wpisy do notatnika z nich pisze autorka (mechanika.json).
// Przy oskarżeniu z formularza wynik gry ustawia kod (jak w trasie), a znacznik KONIEC z modelu jest ignorowany.
if (ocena) gra.stan = zapiszOskarzenie(gra.stan, ocena);
// W sprawach z formularzem (mechanika.json z rozwiązaniem) znacznik KONIEC z modelu jest ignorowany, jak w trasie ruchu.
const formularz = Boolean(mechanika?.rozwiazanie);
const wynik = ocena ? ocena.wynik : formularz ? null : wynikModelu;
if (!ocena && formularz && wynikModelu) console.error("[UWAGA] model dopisał KONIEC: " + wynikModelu + " (serwis to ignoruje)");
let wpisyZeWskazowek = [], odrzucone = [];
if (mechanika) {
  const r = zastosujWskazowki(gra.stan, wskazowki, mechanika);
  gra.stan = r.stan; wpisyZeWskazowek = r.przyjete.map((w) => w.notatka); odrzucone = r.odrzucone;
}

gra.historia = [...historia, { role: "assistant", content: msg.content }];
gra.ruchy += 1; gra.usd += usd;
gra.notatki = dopiszNotatki(gra.notatki, [...wpisyZeWskazowek, ...notatki]);
gra.log.push({ rola: "gracz", tekst: tekstGracza }, { rola: "mistrz", tekst, notatki: [...wpisyZeWskazowek, ...notatki], wskazowki, stan: gra.stan, wynik });
fs.writeFileSync(plik, JSON.stringify(gra));

console.log(tekst);
if (wpisyZeWskazowek.length || notatki.length) console.log("\n[notatnik +] " + [...wpisyZeWskazowek, ...notatki].join(" | "));
if (mechanika) {
  console.log("[stan] wskazówki: " + (gra.stan.wskazowki.join(", ") || "brak") + "; etap " + gra.stan.etap
    + (wskazowki.length ? "; zgłoszone: " + wskazowki.join(", ") : "")
    + (odrzucone.length ? "; ODRZUCONE: " + odrzucone.map((o) => o.id + " (" + o.powod + ")").join(", ") : ""));
}
if (ocena) console.log("[werdykt z kodu] " + ocena.werdykt + "; próby po: " + ocena.probyPo + (wynikModelu ? "; model dopisał KONIEC (ignorowane): " + wynikModelu : ""));
if (wynik) console.log("\n[KONIEC: " + wynik + "]");
console.error(`(${MODEL}, ruch ${gra.ruchy - 1}, ${usd.toFixed(3)} USD, łącznie ${gra.usd.toFixed(2)} USD, stop=${msg.stop_reason})`);
