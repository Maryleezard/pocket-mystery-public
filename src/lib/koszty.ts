// Podsumowanie kosztów rozgrywek dla panelu autorki. Czysta logika, bez zależności od serwera.

export type WierszKosztu = {
  czas: string; // ISO z bazy (timestamptz)
  model: string | null;
  usd: number | string | null; // numeric z bazy bywa liczbą albo tekstem
  sprawa_id: string | null;
};

export type PodsumowanieKosztow = {
  dzis: number;
  siedemDni: number;
  razem: number;
  ruchy: number;
  poModelu: { model: string; usd: number; ruchy: number }[];
  poSprawie: { sprawa: string; usd: number; ruchy: number }[];
};

const STREFA = "Europe/Warsaw";

// Data kalendarzowa w Polsce (RRRR-MM-DD), żeby „dziś” liczyło się od polskiej północy, a nie od UTC.
function dzienPolski(d: Date): string {
  return d.toLocaleDateString("sv-SE", { timeZone: STREFA });
}

export function podsumujKoszty(wiersze: WierszKosztu[], teraz: Date = new Date()): PodsumowanieKosztow {
  const dzisiaj = dzienPolski(teraz);
  const odSiedmiu = teraz.getTime() - 7 * 24 * 3600 * 1000;
  const wynik: PodsumowanieKosztow = { dzis: 0, siedemDni: 0, razem: 0, ruchy: 0, poModelu: [], poSprawie: [] };
  const modele = new Map<string, { usd: number; ruchy: number }>();
  const sprawy = new Map<string, { usd: number; ruchy: number }>();

  for (const w of wiersze) {
    const usd = Number(w.usd ?? 0);
    if (!Number.isFinite(usd)) continue;
    const kiedy = new Date(w.czas);
    wynik.razem += usd;
    wynik.ruchy += 1;
    if (dzienPolski(kiedy) === dzisiaj) wynik.dzis += usd;
    if (kiedy.getTime() >= odSiedmiu) wynik.siedemDni += usd;
    const m = modele.get(w.model ?? "nieznany") ?? { usd: 0, ruchy: 0 };
    m.usd += usd;
    m.ruchy += 1;
    modele.set(w.model ?? "nieznany", m);
    const s = sprawy.get(w.sprawa_id ?? "nieznana") ?? { usd: 0, ruchy: 0 };
    s.usd += usd;
    s.ruchy += 1;
    sprawy.set(w.sprawa_id ?? "nieznana", s);
  }
  wynik.poModelu = [...modele].map(([model, v]) => ({ model, ...v })).sort((a, b) => b.usd - a.usd);
  wynik.poSprawie = [...sprawy].map(([sprawa, v]) => ({ sprawa, ...v })).sort((a, b) => b.usd - a.usd);
  return wynik;
}
