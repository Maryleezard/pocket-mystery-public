import { listaSpraw } from "@/lib/sprawy";
import { type WierszKosztu, podsumujKoszty } from "@/lib/koszty";
import { baza } from "@/lib/supabase/admin";
import styles from "../page.module.css";

const usd = (x: number) => `$${x.toFixed(2)}`;

// Supabase oddaje najwyżej 1000 wierszy naraz, więc koszty ruchów pobieramy stronami.
async function pobierzKoszty(): Promise<WierszKosztu[]> {
  const wynik: WierszKosztu[] = [];
  for (let od = 0; od < 20000; od += 1000) {
    const { data, error } = await baza()
      .from("koszty_ruchow")
      .select("czas, model, usd, sprawa_id")
      .order("czas", { ascending: false })
      .range(od, od + 999);
    if (error || !data?.length) break;
    wynik.push(...(data as WierszKosztu[]));
    if (data.length < 1000) break;
  }
  return wynik;
}

// Koszt wywołań modelu w czasie, po modelach i po sprawach. Dane z tabeli koszty_ruchow (każdy ruch gracza).
export default async function Koszty() {
  const [wiersze, sprawy] = await Promise.all([pobierzKoszty(), listaSpraw()]);
  const p = podsumujKoszty(wiersze);
  const nazwa = new Map(sprawy.map((s) => [s.id, s.nazwa]));

  return (
    <section className={styles.card} style={{ marginTop: 16 }}>
      <h2 className={styles.caseTitle}>Koszty modelu</h2>
      <p>
        Dziś: <strong>{usd(p.dzis)}</strong> · ostatnie 7 dni: <strong>{usd(p.siedemDni)}</strong> · od początku:{" "}
        <strong>{usd(p.razem)}</strong> ({p.ruchy} ruchów).
      </p>
      <div className={styles.przewijana}>
        <table className={styles.tabela}>
          <thead>
            <tr>
              <th>Model</th>
              <th>Ruchy</th>
              <th>Koszt</th>
              <th>Śr. na ruch</th>
            </tr>
          </thead>
          <tbody>
            {p.poModelu.map((m) => (
              <tr key={m.model}>
                <td>{m.model}</td>
                <td>{m.ruchy}</td>
                <td>{usd(m.usd)}</td>
                <td>{usd(m.usd / m.ruchy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.przewijana} style={{ marginTop: 12 }}>
        <table className={styles.tabela}>
          <thead>
            <tr>
              <th>Sprawa</th>
              <th>Ruchy</th>
              <th>Koszt</th>
            </tr>
          </thead>
          <tbody>
            {p.poSprawie.map((s) => (
              <tr key={s.sprawa}>
                <td>{nazwa.get(s.sprawa) ?? s.sprawa}</td>
                <td>{s.ruchy}</td>
                <td>{usd(s.usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>
        W sumie są też Twoje i moje rozgrywki testowe. „Dziś” liczy się od północy w Polsce. Dokładne saldo i limit
        miesięczny są w konsoli Anthropic.
      </p>
    </section>
  );
}
