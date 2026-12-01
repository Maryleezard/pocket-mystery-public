import type { Metadata } from "next";
import Link from "next/link";
import { wczytajFragmentEn } from "@/lib/fragment-en";
import { KONTAKT_EMAIL } from "@/lib/kontakt";
import glowne from "../page.module.css";
import styles from "../przyklad/przyklad.module.css";

export const metadata: Metadata = {
  title: "Pocket Mystery · an interactive detective game",
  description:
    "An interactive murder-mystery game in Polish: you question suspects in your own words and an AI game master plays them. Original cases written from scratch by Maria Jaszczurowska.",
  openGraph: {
    title: "Pocket Mystery",
    description: "An interactive detective game with an AI game master. Original cases, written from scratch.",
    locale: "en_GB",
    type: "website",
  },
};

export default async function English() {
  // Tekst fragmentu: tresci/demo/fragment-en.txt (redaguje autorka).
  const { intro, moves } = await wczytajFragmentEn();
  return (
    <main className={glowne.wrap} lang="en">
      <header className={glowne.header}>
        <p className={glowne.kicker}>Demo version · English summary</p>
        <h1 className={glowne.title}>Pocket Mystery</h1>
        <p className={glowne.tagline}>A detective story that fits in your pocket.</p>
      </header>

      <section className={glowne.card}>
        <p>
          Pocket Mystery is an interactive murder-mystery game, played in Polish. There are no multiple-choice menus:
          you type, in your own words, where you go and whom you question, and an AI game master plays the witnesses
          and suspects. The solution is hidden. Your job is to reach it before you run out of accusations.
        </p>
        <p className={glowne.note}>
          The game itself is in Polish, so below is an English rendering of how one case opens. If you would like to try
          the game, I can send you a personal link.
        </p>
        <div className={glowne.akcje}>
          <a className={glowne.cta} href={`mailto:${KONTAKT_EMAIL}?subject=Pocket%20Mystery%20demo%20link`}>
            Ask for a demo link
          </a>
          <Link className={glowne.ctaDrugi} href="/przyklad">
            Polish original of the excerpt
          </Link>
        </div>
      </section>

      <section className={glowne.sekcja}>
        <h2 className={glowne.caseTitle}>Where it comes from</h2>
        <p>
          Pocket Mystery is my own project. I write the cases from start to finish: characters, alibis, clues, red
          herrings and the hidden solution, as well as the rules the game master follows when it runs a conversation.
          I am a literary translator (more than 120 books translated into Polish) and a content writer and editor, and
          this game is where my writing meets engineering.
        </p>
        <p>
          The code was written with an AI coding assistant (Claude Code) under my direction: I decide what the game does
          and how, I review the changes, and I run the database changes myself.
        </p>
      </section>

      <section className={glowne.sekcja}>
        <h2 className={glowne.caseTitle}>How it is built</h2>
        <ul className={glowne.punkty}>
          <li>The solutions to the cases live only on the server and are never sent to the browser.</li>
          <li>
            The game master (a Claude model) runs the conversation, but whether an accusation is correct is decided by
            code, not by the model, so the verdict is consistent.
          </li>
          <li>The state of the investigation (clues found, stages, accusations left) is tracked by the app, not by the model.</li>
          <li>Every move has a recorded cost and the game has limits, so the AI bill stays predictable.</li>
          <li>Next.js, TypeScript, Supabase, the Anthropic API, Vercel. It runs in the browser and as a phone app (PWA).</li>
        </ul>
      </section>

      <section className={glowne.sekcja}>
        <h2 className={glowne.caseTitle}>How a case opens: “Who Ate the Third Fish?”</h2>
        <p className={glowne.note}>
          English rendering of the Polish original. A short, light case: a catered wedding, ten portions of sturgeon,
          and one that is missing. The excerpt stops before the solution.
        </p>
      </section>

      <section className={styles.akta} aria-label="Introduction to the case">
        <p className={styles.etykieta}>Introduction to the case</p>
        <div className={styles.wstep}>
          {intro.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
      </section>

      <section className={styles.rozmowa} aria-label="First moves of the player">
        {moves.map((move, i) => (
          <div key={i} style={{ display: "contents" }}>
            <div className={styles.gracz}>
              <p className={styles.kto}>You</p>
              <p>{move.you}</p>
            </div>
            <div className={styles.mg}>
              <p className={styles.kto}>Game master</p>
              {move.gm.map((paragraph, j) => (
                <p key={j}>{paragraph}</p>
              ))}
            </div>
          </div>
        ))}
        <p className={styles.urwane}>… the excerpt stops here so as not to give away the solution.</p>
      </section>

      <footer className={glowne.footer}>
        <span>
          Maria Jaszczurowska · <a href="https://maryleezard.com">maryleezard.com</a> ·{" "}
          <a href={`mailto:${KONTAKT_EMAIL}`}>{KONTAKT_EMAIL}</a>
        </span>
        <span>
          <Link href="/">Polski</Link>
        </span>
      </footer>
    </main>
  );
}
