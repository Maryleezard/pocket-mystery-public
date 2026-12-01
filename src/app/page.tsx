import type { Metadata } from "next";
import Link from "next/link";
import { jestAutorka, rejestracjaOtwarta, sprawdzDostep } from "@/lib/dostep";
import { postepGracza, type PostepWSprawie } from "@/lib/gry";
import { listaSpraw } from "@/lib/sprawy";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Pocket Mystery · interaktywne zagadki kryminalne",
  description:
    "Kryminał, który mieści się w kieszeni. Piszesz własnymi słowami, a mistrz gry odgrywa świadków i podejrzanych. Autorskie sprawy Marii Jaszczurowskiej.",
  openGraph: {
    title: "Pocket Mystery",
    description: "Interaktywne zagadki kryminalne z mistrzem gry. Autorskie sprawy, pisane od zera.",
    locale: "pl_PL",
    type: "website",
  },
};

// Wersja testowa: gościom pokazujemy zapowiedź, testerom bibliotekę spraw.
// Sprawy oznaczone jako szkic widzi tylko autorka.
export default async function Home() {
  const dostep = await sprawdzDostep();

  return (
    <main className={styles.wrap}>
      <header className={styles.header}>
        <p className={styles.kicker}>{dostep.stan === "tester" ? "Wersja testowa" : "Wersja demonstracyjna"}</p>
        <h1 className={styles.title}>Pocket Mystery</h1>
        <p className={styles.tagline}>Kryminał, który mieści się w kieszeni.</p>
      </header>

      {dostep.stan === "niezalogowany" && <Wizytowka />}

      {dostep.stan === "spoza-listy" && (
        <section className={styles.card}>
          <p>
            Adresu <strong>{dostep.email}</strong> nie ma jeszcze na liście testerów. Jeśli dostałeś albo dostałaś
            zaproszenie, sprawdź, czy logujesz się tym samym adresem.
          </p>
          <Wyloguj />
        </section>
      )}

      {dostep.stan === "tester" && <Biblioteka id={dostep.gracz.id} email={dostep.gracz.email} autorka={jestAutorka(dostep)} />}
    </main>
  );
}

// Strona dla gości: pokazuje, czym jest gra, bez logowania i bez kosztów po stronie modelu.
function Wizytowka() {
  return (
    <>
      <section className={styles.card}>
        <p>
          Krótkie, interaktywne zagadki kryminalne. Nie wybierasz odpowiedzi z menu: piszesz własnymi słowami, dokąd
          idziesz i o co pytasz, a mistrz gry odgrywa świadków i podejrzanych. Rozwiązanie jest ukryte, a Twoim
          zadaniem jest do niego dojść, zanim zabraknie Ci prób oskarżenia.
        </p>
        <div className={styles.akcje}>
          <Link className={styles.cta} href="/przyklad">
            Przeczytaj fragment śledztwa
          </Link>
          <Link className={styles.ctaDrugi} href="/logowanie">
            {rejestracjaOtwarta() ? "Zagraj (wymaga konta)" : "Mam zaproszenie"}
          </Link>
          <Link href="/en" lang="en" hrefLang="en">
            English version
          </Link>
        </div>
      </section>

      <section className={styles.sekcja}>
        <h2 className={styles.caseTitle}>Skąd się to wzięło</h2>
        <p>
          Pocket Mystery to mój własny projekt. Sprawy piszę od początku do końca: postacie, alibi, tropy, fałszywe
          ślady i ukryte rozwiązanie, a także zasady, według których mistrz gry prowadzi rozmowę. Na co dzień jestem
          tłumaczką literacką (ponad 120 przetłumaczonych książek) i autorką tekstów, a ta gra to miejsce, w którym
          pisanie spotyka się z techniką.
        </p>
        <p>
          Kod powstał z pomocą asystenta AI (Claude Code), pod moim kierunkiem: ja decyduję, co i jak ma działać,
          sprawdzam zmiany i sama wdrażam zmiany w bazie danych.
        </p>
      </section>

      <section className={styles.sekcja}>
        <h2 className={styles.caseTitle}>Jak to jest zbudowane</h2>
        <ul className={styles.punkty}>
          <li>Rozwiązania spraw leżą wyłącznie na serwerze i nigdy nie trafiają do przeglądarki.</li>
          <li>
            Mistrz gry (model Claude) prowadzi rozmowę, ale o tym, czy oskarżenie jest trafne, rozstrzyga kod, a nie
            model, więc werdykt jest powtarzalny.
          </li>
          <li>Stan śledztwa (odkryte wskazówki, etapy, pozostałe próby) liczy aplikacja, a nie model.</li>
          <li>Każdy ruch ma policzony koszt, a gra ma limity, żeby rachunek za model był przewidywalny.</li>
          <li>Next.js, TypeScript, Supabase, Anthropic API, Vercel. Działa w przeglądarce i jako aplikacja na telefonie (PWA).</li>
        </ul>
      </section>

      <footer className={styles.footer}>
        <span>
          Maria Jaszczurowska · <a href="https://maryleezard.com">maryleezard.com</a>
        </span>
        <span>
          <Link href="/pomoc">Pomoc</Link> · <Link href="/prywatnosc">Polityka prywatności</Link>
        </span>
      </footer>
    </>
  );
}

async function Biblioteka({ id, email, autorka }: { id: string; email: string; autorka: boolean }) {
  const [sprawy, postep] = await Promise.all([listaSpraw(), postepGracza(id)]);
  const widoczne = sprawy.filter((s) => autorka || !s.szkic);
  return (
    <>
      <div className={styles.lista}>
        {widoczne.map((sprawa) => {
          const p = postep[sprawa.id];
          return (
            <article key={sprawa.id} className={styles.card}>
              <p className={styles.kicker}>
                Akta nr {sprawa.numer} · {sprawa.nazwa} · trudność {sprawa.trudnosc}
                {sprawa.szkic && " · szkic (widzisz tylko Ty)"}
              </p>
              <h2 className={styles.caseTitle}>{sprawa.tytul}</h2>
              <p>{sprawa.zajawka}</p>
              <div className={styles.cardFoot}>
                <Link className={styles.cta} href={`/sprawy/${sprawa.id}`}>
                  {p?.wToku ? "Wróć do śledztwa" : p ? "Otwórz akta ponownie" : "Otwórz akta"}
                </Link>
                {p && <span className={styles.status}>{opisPostepu(p)}</span>}
              </div>
            </article>
          );
        })}
      </div>
      {widoczne.length > 1 && (
        <p className={styles.note}>
          Po każdej sprawie poprosimy Cię o krótki raport. Jeśli zagrasz w obie, zapytamy też, która podobała Ci
          się bardziej.
        </p>
      )}
      <footer className={styles.footer}>
        <span>{email}</span>
        {autorka && <Link href="/autorka">Panel autorki</Link>}
        <Link href="/konto">Konto</Link>
        <Link href="/pomoc">Pomoc</Link>
        <Link href="/prywatnosc">Prywatność</Link>
        <Wyloguj />
      </footer>
    </>
  );
}

function opisPostepu(p: PostepWSprawie): string {
  if (p.rozwiazana) return "Rozwiązana";
  if (p.wToku) return "W toku";
  return "Nierozwiązana";
}

function Wyloguj() {
  return (
    <form action="/api/wyloguj" method="post">
      <button type="submit">Wyloguj</button>
    </form>
  );
}
