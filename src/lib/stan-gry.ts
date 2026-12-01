// Stan gry liczony w kodzie: które wskazówki gracz odkrył i na którym jest etapie.
// Model opowiada i zgłasza zdarzenia znacznikami, a kod sprawdza je z danymi sprawy (mechanika.json).
// Plik bez zależności od serwera, żeby można go było testować samym Node (scripts/test-mechanika.mjs).

export type Wskazowka = {
  id: string;
  // Wskazówki, które gracz musi już mieć, żeby ta mogła zostać odsłonięta.
  wymaga: string[];
  // Wpis do notatnika, pisany przez autorkę (nie przez model).
  notatka: string;
};

export type Etap = {
  id: number;
  // Etap kończy się, gdy gracz ma wszystkie te wskazówki. Ostatni etap nie ma warunku.
  przejscieGdy?: string[];
};

// Osoba, którą gracz może oskarżyć (lista w formularzu oskarżenia).
export type Podejrzany = {
  id: string;
  nazwa: string;
  // Krótki opis do formularza, np. „ogrodnik”.
  opis?: string;
  // Osoba pojawia się w formularzu dopiero po odkryciu którejś z tych wskazówek (np. kurier, którego nikt
  // nie zauważa: lista z samego początku zdradzałaby rozwiązanie). Bez pola jest widoczna od początku.
  widocznyPo?: string[];
};

export type Mechanika = {
  wskazowki: Wskazowka[];
  etapy?: Etap[];
  // Osoby do oskarżenia; wymagane, gdy jest `rozwiazanie`.
  podejrzani?: Podejrzany[];
  // `uzasadnienie`: lista grup; z każdej grupy gracz musi zaznaczyć co najmniej jedną odkrytą wskazówkę.
  rozwiazanie?: { sprawca: string; uzasadnienie: string[][] };
  // Dane na fazę C (podpowiedzi z kodu); faza B ich nie używa.
  podpowiedzi?: string[];
};

// Jedno złożone oskarżenie zapisane w stanie gry (kto i z jakim skutkiem).
export type ZapisOskarzenia = { podejrzany: string; werdykt: Werdykt };

export type StanGry = {
  wskazowki: string[];
  etap: number;
  // Historia oskarżeń; próby pozostałe liczy `probyPozostale`, żeby nie rozjechał się osobny licznik.
  oskarzenia?: ZapisOskarzenia[];
};

export const STAN_POCZATKOWY: StanGry = { wskazowki: [], etap: 1 };

// Odczyt kolumny `stan` z bazy. Trwające gry sprzed zmiany mają pusty obiekt `{}`.
export function odczytajStan(surowy: unknown): StanGry {
  if (!surowy || typeof surowy !== "object") return { ...STAN_POCZATKOWY, wskazowki: [] };
  const s = surowy as { wskazowki?: unknown; etap?: unknown };
  const wskazowki = Array.isArray(s.wskazowki) ? s.wskazowki.filter((w): w is string => typeof w === "string") : [];
  const etap = typeof s.etap === "number" && s.etap >= 1 ? s.etap : STAN_POCZATKOWY.etap;
  const stan: StanGry = { wskazowki, etap };
  const o = (surowy as { oskarzenia?: unknown }).oskarzenia;
  if (Array.isArray(o)) {
    const zapisy = o.filter(
      (z): z is ZapisOskarzenia =>
        !!z && typeof z.podejrzany === "string" && WERDYKTY.includes((z as ZapisOskarzenia).werdykt),
    );
    if (zapisy.length) stan.oskarzenia = zapisy;
  }
  return stan;
}

// Sprawdza spójność pliku mechanika.json; zwraca listę błędów (pustą, gdy plik jest poprawny).
export function sprawdzMechanike(m: unknown): string[] {
  const bledy: string[] = [];
  const mech = m as Partial<Mechanika> | null;
  if (!mech || !Array.isArray(mech.wskazowki) || mech.wskazowki.length === 0) {
    return ["Brak listy `wskazowki`."];
  }
  const ids = new Set<string>();
  for (const w of mech.wskazowki) {
    if (!w || typeof w.id !== "string" || !w.id) {
      bledy.push("Wskazówka bez `id`.");
      continue;
    }
    if (ids.has(w.id)) bledy.push(`Powtórzone id wskazówki: ${w.id}.`);
    ids.add(w.id);
    if (typeof w.notatka !== "string" || !w.notatka.trim()) bledy.push(`Wskazówka ${w.id} nie ma tekstu notatki.`);
    if (!Array.isArray(w.wymaga)) bledy.push(`Wskazówka ${w.id} nie ma listy \`wymaga\` (może być pusta).`);
  }
  for (const w of mech.wskazowki) {
    for (const wym of w?.wymaga ?? []) {
      if (!ids.has(wym)) bledy.push(`Wskazówka ${w.id} wymaga nieznanej ${wym}.`);
      if (wym === w.id) bledy.push(`Wskazówka ${w.id} wymaga samej siebie.`);
    }
  }
  const etapy = mech.etapy ?? [];
  etapy.forEach((e, i) => {
    for (const id of e.przejscieGdy ?? []) {
      if (!ids.has(id)) bledy.push(`Etap ${e.id} wymaga nieznanej wskazówki ${id}.`);
    }
    if (i === etapy.length - 1 && e.przejscieGdy?.length) bledy.push(`Ostatni etap (${e.id}) nie powinien mieć warunku przejścia.`);
  });
  for (const grupa of mech.rozwiazanie?.uzasadnienie ?? []) {
    if (grupa.length === 0) bledy.push("Pusta grupa w uzasadnieniu (nikt nie mógłby jej spełnić).");
    for (const id of grupa) if (!ids.has(id)) bledy.push(`Uzasadnienie wymaga nieznanej wskazówki ${id}.`);
  }
  const podejrzani = mech.podejrzani;
  if (mech.rozwiazanie && !podejrzani?.length) bledy.push("Rozwiązanie wymaga listy `podejrzani`.");
  if (podejrzani) {
    const osoby = new Set<string>();
    for (const p of podejrzani) {
      if (!p || typeof p.id !== "string" || !p.id) {
        bledy.push("Podejrzany bez `id`.");
        continue;
      }
      if (osoby.has(p.id)) bledy.push(`Powtórzone id podejrzanego: ${p.id}.`);
      osoby.add(p.id);
      if (typeof p.nazwa !== "string" || !p.nazwa.trim()) bledy.push(`Podejrzany ${p.id} nie ma nazwy.`);
      for (const id of p.widocznyPo ?? []) {
        if (!ids.has(id)) bledy.push(`Podejrzany ${p.id} jest widoczny po nieznanej wskazówce ${id}.`);
      }
    }
    if (mech.rozwiazanie && !osoby.has(mech.rozwiazanie.sprawca)) {
      bledy.push(`Sprawca ${mech.rozwiazanie.sprawca} nie jest na liście podejrzanych.`);
    }
  }
  return bledy;
}

// Etap wynika z odkrytych wskazówek: przechodzimy dalej, gdy spełniony jest warunek bieżącego etapu.
export function policzEtap(wskazowki: string[], etapy: Etap[] | undefined): number {
  if (!etapy?.length) return STAN_POCZATKOWY.etap;
  const mam = new Set(wskazowki);
  let i = 0;
  while (i < etapy.length - 1) {
    const warunek = etapy[i].przejscieGdy ?? [];
    if (warunek.length === 0 || !warunek.every((id) => mam.has(id))) break;
    i += 1;
  }
  return etapy[i].id;
}

export type WynikZgloszenia = {
  stan: StanGry;
  // Wskazówki przyjęte w tym ruchu (z tekstem notatki autorki), w kolejności zgłoszenia.
  przyjete: Wskazowka[];
  // Zgłoszenia odrzucone: nieznane id albo niespełnione `wymaga`. Wskazówka już odkryta nie jest błędem.
  odrzucone: { id: string; powod: "nieznana" | "warunek" }[];
};

// Kod rozstrzyga, które zgłoszenia modelu przyjmuje. Nie zmienia przekazanego stanu.
export function zastosujWskazowki(stan: StanGry, zgloszone: string[], mech: Mechanika): WynikZgloszenia {
  const znane = new Map(mech.wskazowki.map((w) => [w.id, w]));
  const mam = new Set(stan.wskazowki);
  const przyjete: Wskazowka[] = [];
  const odrzucone: WynikZgloszenia["odrzucone"] = [];
  for (const id of zgloszone) {
    const w = znane.get(id);
    if (!w) {
      odrzucone.push({ id, powod: "nieznana" });
      continue;
    }
    if (mam.has(id)) continue;
    if (!w.wymaga.every((wym) => mam.has(wym))) {
      odrzucone.push({ id, powod: "warunek" });
      continue;
    }
    mam.add(id);
    przyjete.push(w);
  }
  const wskazowki = [...stan.wskazowki, ...przyjete.map((w) => w.id)];
  // `...stan` zachowuje pozostałe pola (np. historię oskarżeń); tylko wskazówki i etap się zmieniają.
  return { stan: { ...stan, wskazowki, etap: policzEtap(wskazowki, mech.etapy) }, przyjete, odrzucone };
}

// Linia dla modelu doklejana do ruchu gracza; gracz jej nie widzi. Model dostaje stan z kodu zamiast zgadywać go z rozmowy.
export function liniaStanu(stan: StanGry): string {
  const lista = stan.wskazowki.length ? stan.wskazowki.join(", ") : "brak";
  return `[Stan: odkryte wskazówki: ${lista}; etap ${stan.etap}]`;
}

// === Oskarżenie (faza B): werdykt liczy kod, model tylko opowiada scenę z biblii ===

// Skutek jednego oskarżenia.
//   pelne_rozwiazanie    sprawca się zgadza i z każdej grupy uzasadnienia zaznaczono odkrytą wskazówkę
//   trafiony_bez_dowodu  sprawca się zgadza, ale brakuje którejś grupy dowodów; próba nie przepada
//   bledne               wskazano kogoś innego; próba przepada
//   porazka              błędne oskarżenie przy ostatniej próbie
export type Werdykt = "pelne_rozwiazanie" | "trafiony_bez_dowodu" | "bledne" | "porazka";

const WERDYKTY: Werdykt[] = ["pelne_rozwiazanie", "trafiony_bez_dowodu", "bledne", "porazka"];

// To, co gracz wybrał w oknie oskarżenia (motyw jest wolnym tekstem dla narracji i nie jest oceniany).
export type WyborOskarzenia = { podejrzany: string; dowody: string[] };

export type OcenaOskarzenia =
  | {
      ok: false;
      powod: "brak_rozwiazania" | "gra_zakonczona" | "brak_prob" | "nieznany_podejrzany" | "dowod_nieodkryty";
      szczegol?: string;
    }
  | {
      ok: true;
      werdykt: Werdykt;
      podejrzany: Podejrzany;
      probyPo: number;
      // Koniec gry ustawia kod; null, gdy gra trwa.
      wynik: "rozwiazana" | "porazka" | null;
      // Grupy uzasadnienia bez żadnego zaznaczonego dowodu (do logów i testów; gracz ich nie widzi).
      brakujaceGrupy: string[][];
    };

// Osoby, które gracz może teraz oskarżyć: wszystkie bez `widocznyPo` oraz te, których wskazówkę już odkrył.
export function widoczniPodejrzani(stan: StanGry, mech: Mechanika): Podejrzany[] {
  return (mech.podejrzani ?? []).filter(
    (p) => !p.widocznyPo?.length || p.widocznyPo.some((id) => stan.wskazowki.includes(id)),
  );
}

// Ile prób oskarżenia zostało: błędne oskarżenia i porażka zużywają próbę, „trafiony bez dowodu” nie.
export function probyPozostale(stan: StanGry, limit: number): number {
  const zuzyte = (stan.oskarzenia ?? []).filter((o) => o.werdykt === "bledne" || o.werdykt === "porazka").length;
  return Math.max(limit - zuzyte, 0);
}

// Ocenia oskarżenie. Nie zmienia stanu; zapis robi `zapiszOskarzenie` po wyniku z `ok: true`.
export function ocenOskarzenie(stan: StanGry, mech: Mechanika, wybor: WyborOskarzenia, limit: number): OcenaOskarzenia {
  const rozwiazanie = mech.rozwiazanie;
  if (!rozwiazanie || !mech.podejrzani?.length) return { ok: false, powod: "brak_rozwiazania" };

  const historia = stan.oskarzenia ?? [];
  const ostatnie = historia[historia.length - 1];
  if (ostatnie && (ostatnie.werdykt === "pelne_rozwiazanie" || ostatnie.werdykt === "porazka")) {
    return { ok: false, powod: "gra_zakonczona" };
  }
  const pozostale = probyPozostale(stan, limit);
  if (pozostale <= 0) return { ok: false, powod: "brak_prob" };

  // Ukrytej osoby nie da się oskarżyć „na ślepo”: inaczej werdykt zdradziłby sprawcę bez grania.
  const osoba = widoczniPodejrzani(stan, mech).find((p) => p.id === wybor.podejrzany);
  if (!osoba) return { ok: false, powod: "nieznany_podejrzany", szczegol: wybor.podejrzany };

  const dowody = [...new Set(wybor.dowody)];
  const nieodkryte = dowody.filter((id) => !stan.wskazowki.includes(id));
  if (nieodkryte.length) return { ok: false, powod: "dowod_nieodkryty", szczegol: nieodkryte.join(", ") };

  if (osoba.id !== rozwiazanie.sprawca) {
    const probyPo = pozostale - 1;
    const koniec = probyPo <= 0;
    return {
      ok: true,
      werdykt: koniec ? "porazka" : "bledne",
      podejrzany: osoba,
      probyPo,
      wynik: koniec ? "porazka" : null,
      brakujaceGrupy: [],
    };
  }

  const brakujace = rozwiazanie.uzasadnienie.filter((grupa) => !grupa.some((id) => dowody.includes(id)));
  if (brakujace.length) {
    return { ok: true, werdykt: "trafiony_bez_dowodu", podejrzany: osoba, probyPo: pozostale, wynik: null, brakujaceGrupy: brakujace };
  }
  return { ok: true, werdykt: "pelne_rozwiazanie", podejrzany: osoba, probyPo: pozostale, wynik: "rozwiazana", brakujaceGrupy: [] };
}

// Dopisuje oskarżenie do historii w stanie gry (nie zmienia przekazanego stanu).
export function zapiszOskarzenie(stan: StanGry, ocena: Extract<OcenaOskarzenia, { ok: true }>): StanGry {
  return { ...stan, oskarzenia: [...(stan.oskarzenia ?? []), { podejrzany: ocena.podejrzany.id, werdykt: ocena.werdykt }] };
}

// Linia dla modelu: gotowy werdykt zamiast oceniania oskarżenia przez model. Model opowiada scenę z biblii.
export function liniaWerdyktu(ocena: Extract<OcenaOskarzenia, { ok: true }>): string {
  const kto = ocena.podejrzany.nazwa;
  switch (ocena.werdykt) {
    case "pelne_rozwiazanie":
      return `[WERDYKT: pełne rozwiązanie; oskarżono: ${kto}]`;
    case "trafiony_bez_dowodu":
      return `[WERDYKT: trafiony strzał bez dowodu; oskarżono: ${kto}; próba nie przepada, pozostałe próby: ${ocena.probyPo}]`;
    case "bledne":
      return `[WERDYKT: błędne oskarżenie; oskarżono: ${kto}; pozostałe próby: ${ocena.probyPo}]`;
    case "porazka":
      return `[WERDYKT: porażka; oskarżono: ${kto}; to była ostatnia próba]`;
  }
}

// Dane do okna oskarżenia (komputer i telefon): kogo można oskarżyć, jakie dowody gracz już zna i ile prób zostało.
// Nie zawiera rozwiązania: lista osób i wpisy z notatnika są graczowi i tak znane.
export type DaneFormularza = {
  podejrzani: Podejrzany[];
  dowody: { id: string; tekst: string }[];
  proby: number;
  // false, gdy sprawa nie ma oskarżenia w formularzu, gra jest zakończona albo nie ma już prób.
  mozna: boolean;
};

export function daneFormularza(stan: StanGry, mech: Mechanika, limit: number): DaneFormularza {
  const znane = new Map(mech.wskazowki.map((w) => [w.id, w]));
  const dowody = stan.wskazowki.flatMap((id) => {
    const w = znane.get(id);
    return w ? [{ id, tekst: w.notatka }] : [];
  });
  const historia = stan.oskarzenia ?? [];
  const ostatnie = historia[historia.length - 1];
  const zakonczona = Boolean(ostatnie && (ostatnie.werdykt === "pelne_rozwiazanie" || ostatnie.werdykt === "porazka"));
  const proby = probyPozostale(stan, limit);
  return {
    podejrzani: widoczniPodejrzani(stan, mech),
    dowody,
    proby,
    mozna: Boolean(mech.rozwiazanie && mech.podejrzani?.length) && !zakonczona && proby > 0,
  };
}

// Tekst, który gracz widzi jako swój ruch po złożeniu oskarżenia w formularzu. Składa go ta sama funkcja
// na serwerze (zapis rozmowy) i w przeglądarce (ruch pokazany od razu), więc oba teksty są identyczne.
export function zlozTekstOskarzenia(nazwa: string, dowody: string[], motyw: string): string {
  const czesci = [`Oskarżam: ${nazwa}.`];
  if (motyw) czesci.push(`Motyw: ${motyw}${/[.!?…]$/.test(motyw) ? "" : "."}`);
  czesci.push(dowody.length ? `Dowody: ${dowody.join(" | ")}` : "Dowodów nie przedstawiam.");
  return czesci.join(" ");
}

export function tekstOskarzeniaGracza(
  ocena: Extract<OcenaOskarzenia, { ok: true }>,
  dowody: { id: string; tekst: string }[],
  motyw: string,
): string {
  return zlozTekstOskarzenia(
    ocena.podejrzany.nazwa,
    dowody.map((d) => d.tekst),
    motyw,
  );
}

// Czy ruch wpisany w rozmowie wygląda na formalne oskarżenie („oskarżam ogrodnika”, „chcę oskarżyć…”).
// W sprawach z mechaniką oskarżenie składa się tylko przyciskiem „Oskarżam…” (okno), więc taki ruch
// nie trafia do mistrza gry. Rozpoznajemy tylko początek wypowiedzi, żeby nie blokować zwykłej rozmowy
// („nie oskarżam jeszcze nikogo”, „dlaczego miałabym oskarżać Witolda?”).
export function wygladaNaOskarzenie(tekst: string): boolean {
  // Koniec słowa sprawdzamy przez „nie litera”, bo \b w JavaScript nie widzi polskich liter (np. końcowego „ć”).
  return /^\s*(chcę\s+|chce\s+|muszę\s+|zamierzam\s+)?oskar[żz](am|yć|yc)(?!\p{L})/iu.test(tekst);
}
