"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./OknoOskarzenia.module.css";

// Dane z GET /api/gry/[id]/oskarzenie: kogo można oskarżyć, jakie dowody gracz zna, ile prób zostało.
export type DaneOskarzenia = {
  podejrzani: { id: string; nazwa: string; opis?: string }[];
  dowody: { id: string; tekst: string }[];
  proby: number;
};

export type WyborOskarzenia = { podejrzany: string; dowody: string[]; motyw: string };

const MAKS_MOTYWU = 1000;

// „Została Ci 1 próba”, „Zostały Ci 2 próby”, „Zostało Ci 5 prób”.
function zostaloProb(n: number): string {
  if (n === 1) return "Została Ci 1 próba oskarżenia.";
  const koncowka = n % 10;
  const nastka = n % 100 >= 12 && n % 100 <= 14;
  if (koncowka >= 2 && koncowka <= 4 && !nastka) return `Zostały Ci ${n} próby oskarżenia.`;
  return `Zostało Ci ${n} prób oskarżenia.`;
}

// Okno oskarżenia zamiast wpisywania „oskarżam…” w rozmowie: wybór osoby, motyw i dowody z notatnika.
// Werdykt liczy serwis, więc tu niczego nie oceniamy; okno tylko zbiera wybór gracza.
export default function OknoOskarzenia({
  dane,
  poczatkowe,
  zajety,
  onZloz,
  onZamknij,
}: {
  dane: DaneOskarzenia;
  // Wcześniejszy wybór (np. po błędzie połączenia), żeby gracz nie wpisywał motywu od nowa.
  poczatkowe?: WyborOskarzenia;
  zajety: boolean;
  onZloz: (wybor: WyborOskarzenia) => void;
  onZamknij: () => void;
}) {
  const [podejrzany, setPodejrzany] = useState(poczatkowe?.podejrzany ?? "");
  const [dowody, setDowody] = useState<string[]>(poczatkowe?.dowody ?? []);
  const [motyw, setMotyw] = useState(poczatkowe?.motyw ?? "");
  const panel = useRef<HTMLElement>(null);

  // Fokus ustawiamy tylko przy otwarciu.
  useEffect(() => {
    panel.current?.focus();
  }, []);

  useEffect(() => {
    const naKlawisz = (e: KeyboardEvent) => {
      if (e.key === "Escape") onZamknij();
    };
    window.addEventListener("keydown", naKlawisz);
    return () => window.removeEventListener("keydown", naKlawisz);
  }, [onZamknij]);

  const przelaczDowod = (id: string) =>
    setDowody((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  return (
    <section ref={panel} className={styles.panel} role="dialog" aria-label="Oskarżenie" tabIndex={-1}>
      <header className={styles.glowa}>
        <h2>Oskarżenie</h2>
        <button type="button" onClick={onZamknij} aria-label="Zamknij okno oskarżenia">
          Zamknij
        </button>
      </header>

      <form
        className={styles.formularz}
        onSubmit={(e) => {
          e.preventDefault();
          if (!podejrzany || zajety) return;
          onZloz({ podejrzany, dowody, motyw: motyw.trim() });
        }}
      >
        <div className={styles.tresc}>
          <p className={styles.proby}>
            {zostaloProb(dane.proby)} Błędne oskarżenie zużywa jedną z nich.
          </p>

          <fieldset className={styles.grupa}>
            <legend>Kogo oskarżasz?</legend>
            {dane.podejrzani.map((p) => (
              <label key={p.id} className={styles.opcja}>
                <input
                  type="radio"
                  name="podejrzany"
                  value={p.id}
                  checked={podejrzany === p.id}
                  onChange={() => setPodejrzany(p.id)}
                />
                <span>
                  {p.nazwa}
                  {p.opis && <span className={styles.opis}> · {p.opis}</span>}
                </span>
              </label>
            ))}
          </fieldset>

          <label className={styles.grupa}>
            <span className={styles.legenda}>Dlaczego? (motyw, nieobowiązkowo)</span>
            <textarea
              rows={3}
              maxLength={MAKS_MOTYWU}
              value={motyw}
              onChange={(e) => setMotyw(e.target.value)}
              placeholder="Własnymi słowami: dlaczego ta osoba to zrobiła?"
            />
          </label>

          <fieldset className={styles.grupa}>
            <legend>Na jakich ustaleniach to opierasz?</legend>
            {dane.dowody.length === 0 ? (
              <p className={styles.pusto}>Nie masz jeszcze żadnych ustaleń w notatniku.</p>
            ) : (
              dane.dowody.map((d) => (
                <label key={d.id} className={styles.opcja}>
                  <input type="checkbox" checked={dowody.includes(d.id)} onChange={() => przelaczDowod(d.id)} />
                  <span>{d.tekst}</span>
                </label>
              ))
            )}
          </fieldset>
        </div>

        <div className={styles.przyciski}>
          <button className="primary" type="submit" disabled={!podejrzany || zajety}>
            Oskarżam
          </button>
          <button type="button" onClick={onZamknij}>
            Anuluj
          </button>
        </div>
      </form>
    </section>
  );
}
