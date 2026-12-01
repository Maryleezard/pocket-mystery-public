import type { Metadata } from "next";
import Link from "next/link";
import { RUCHY_PRZYKLADU, WSTEP_PRZYKLADU } from "@/lib/przyklad";
import glowne from "../page.module.css";
import styles from "./przyklad.module.css";

export const metadata: Metadata = {
  title: "Fragment śledztwa · Pocket Mystery",
  description:
    "Wstęp i pierwsze trzy ruchy sprawy „Kto zjadł trzecią rybę?”: tak wygląda rozmowa z mistrzem gry w Pocket Mystery.",
};

// Publiczna strona: nie wymaga logowania i nie wywołuje modelu. Teksty pochodzą z zapisu rozgrywki testowej.
export default function Przyklad() {
  return (
    <main className={glowne.wrap}>
      <header className={glowne.header}>
        <p className={glowne.kicker}>Pocket Mystery · fragment śledztwa</p>
        <h1 className={glowne.title}>Kto zjadł trzecią rybę?</h1>
        <p className={glowne.tagline}>Akta nr 0 · łatwa · tak zaczyna się sprawa i tak toczy się rozmowa.</p>
      </header>

      <section className={styles.akta} aria-label="Wstęp do sprawy">
        <p className={styles.etykieta}>Wstęp do sprawy</p>
        <div className={styles.wstep}>
          {WSTEP_PRZYKLADU.map((akapit, i) => (
            <p key={i}>{akapit}</p>
          ))}
        </div>
      </section>

      <section className={styles.rozmowa} aria-label="Pierwsze ruchy gracza">
        {RUCHY_PRZYKLADU.map((ruch, i) => (
          <div key={i} style={{ display: "contents" }}>
            <div className={styles.gracz}>
              <p className={styles.kto}>Ty</p>
              <p>{ruch.gracz}</p>
            </div>
            <div className={styles.mg}>
              <p className={styles.kto}>Mistrz gry</p>
              {ruch.mg.map((akapit, j) => (
                <p key={j}>{akapit}</p>
              ))}
            </div>
          </div>
        ))}
        <p className={styles.urwane}>… fragment urywa się tu, żeby nie zdradzać rozwiązania.</p>
      </section>

      <section className={glowne.card}>
        <p>
          Gracz pisze własnymi słowami, dokąd idzie i o co pyta, a mistrz gry odgrywa świadków i podejrzanych. Ta
          rozmowa to zapis rozgrywki testowej; w prawdziwej grze każdy ruch wygląda inaczej.
        </p>
        <div className={styles.akcje}>
          <Link className={glowne.cta} href="/logowanie">
            Zagraj w tę sprawę
          </Link>
          <Link href="/">Wróć na stronę główną</Link>
        </div>
      </section>
    </main>
  );
}
