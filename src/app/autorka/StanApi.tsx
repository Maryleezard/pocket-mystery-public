import Anthropic from "@anthropic-ai/sdk";
import { czyBrakSrodkow } from "@/lib/bledy-api";
import { jestKluczApi, MODEL } from "@/lib/mistrz-gry";
import styles from "../page.module.css";

// Sprawdza na żywo, czy gra może rozmawiać z modelem: jedno minimalne zapytanie (1 token wyjściowy, ułamek centa).
// Dzięki temu brak środków na koncie Anthropic widać w panelu od razu, a nie dopiero po skardze gracza.
export default async function StanApi() {
  let ok = false;
  let tekst: string;
  if (!jestKluczApi()) {
    tekst = "Na serwerze brakuje klucza API: gra nie działa.";
  } else {
    try {
      await new Anthropic().messages.create({ model: MODEL, max_tokens: 1, messages: [{ role: "user", content: "ok" }] });
      ok = true;
      tekst = "API Claude odpowiada, a środki na koncie wystarczają.";
    } catch (err) {
      const blad = err as { status?: number; message?: string };
      tekst = czyBrakSrodkow(blad)
        ? "UWAGA: brak środków na koncie Anthropic. Gra nie działa. Doładuj kredyty w konsoli (Billing)."
        : `API Claude zgłasza błąd (${blad.status ?? "brak statusu"}). Gra może nie działać.`;
    }
  }
  return (
    <section className={styles.card} style={{ marginBottom: 16, borderLeftColor: ok ? undefined : "var(--stamp)" }}>
      <h2 className={styles.caseTitle}>Stan gry</h2>
      <p className={ok ? undefined : styles.err}>
        <strong>{ok ? "Działa." : "Problem."}</strong> {tekst}
      </p>
      <p className={styles.note}>
        Przy każdym otwarciu panelu wysyłamy jedno minimalne zapytanie do modelu (koszt poniżej grosza). Saldo kredytów i
        limit miesięczny sprawdzisz w konsoli Anthropic.
      </p>
    </section>
  );
}
