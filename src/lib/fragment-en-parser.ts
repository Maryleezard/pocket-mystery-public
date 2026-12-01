// Czysty parser pliku tresci/demo/fragment-en.txt (bez dostępu do dysku, więc testowalny bez serwera).
// Format: sekcje "## WSTĘP" oraz "## RUCH n: TY" / "## RUCH n: MISTRZ GRY"; akapity oddziela pusta linia;
// linie zaczynające się od pojedynczego "#" są komentarzem.

export type RuchEn = { you: string; gm: string[] };
export type FragmentEn = { intro: string[]; moves: RuchEn[] };

function akapity(tekst: string): string[] {
  return tekst
    .split(/\r?\n\s*\r?\n/)
    .map((a) => a.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function parsujFragmentEn(surowy: string): FragmentEn {
  const bezKomentarzy = surowy
    .split(/\r?\n/)
    .filter((l) => !(l.startsWith("#") && !l.startsWith("##")))
    .join("\n");
  const sekcje = new Map<string, string>();
  for (const kawalek of bezKomentarzy.split(/^## /m).slice(1)) {
    const koniecLinii = kawalek.indexOf("\n");
    const nazwa = (koniecLinii === -1 ? kawalek : kawalek.slice(0, koniecLinii)).trim();
    sekcje.set(nazwa, koniecLinii === -1 ? "" : kawalek.slice(koniecLinii + 1));
  }

  const intro = akapity(sekcje.get("WSTĘP") ?? "");
  const moves: RuchEn[] = [];
  for (let n = 1; sekcje.has(`RUCH ${n}: TY`); n++) {
    moves.push({
      you: akapity(sekcje.get(`RUCH ${n}: TY`) ?? "").join(" "),
      gm: akapity(sekcje.get(`RUCH ${n}: MISTRZ GRY`) ?? ""),
    });
  }
  if (intro.length === 0 || moves.length === 0 || moves.some((m) => !m.you || m.gm.length === 0)) {
    throw new Error("Plik tresci/demo/fragment-en.txt jest niepełny: brakuje wstępu albo ruchu.");
  }
  return { intro, moves };
}

