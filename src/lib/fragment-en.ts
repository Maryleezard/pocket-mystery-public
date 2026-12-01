import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parsujFragmentEn, type FragmentEn } from "./fragment-en-parser";

// Angielski fragment Trzeciej ryby dla strony /en leży w zwykłym pliku tekstowym tresci/demo/fragment-en.txt,
// żeby autorka mogła go redagować w Notatniku (format opisuje fragment-en-parser.ts).
const PLIK = path.join(process.cwd(), "tresci", "demo", "fragment-en.txt");

export async function wczytajFragmentEn(): Promise<FragmentEn> {
  return parsujFragmentEn(await readFile(PLIK, "utf8"));
}
