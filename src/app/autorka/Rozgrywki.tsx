import Link from "next/link";
import { listaSpraw } from "@/lib/sprawy";
import { baza } from "@/lib/supabase/admin";
import styles from "../page.module.css";

type Gra = {
  id: string;
  user_id: string;
  sprawa_id: string;
  ruchy: number;
  wynik: "rozwiazana" | "porazka" | null;
  koszt: { usd: number } | null;
  utworzono: string;
};

const WYNIKI = { rozwiazana: "rozwiązana", porazka: "porażka" } as const;

// Ostatnie rozgrywki z linkiem do pełnej rozmowy: tak czytasz, jak naprawdę gra się toczy i gdzie tekst kuleje.
export default async function Rozgrywki() {
  const [{ data }, sprawy, uzytkownicy] = await Promise.all([
    baza()
      .from("gry")
      .select("id, user_id, sprawa_id, ruchy, wynik, koszt, utworzono")
      .gt("ruchy", 0)
      .order("utworzono", { ascending: false })
      .limit(40),
    listaSpraw(),
    baza().auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const lista = (data ?? []) as Gra[];
  const email = new Map((uzytkownicy.data?.users ?? []).map((u) => [u.id, u.email ?? "?"]));
  const nazwa = new Map(sprawy.map((s) => [s.id, s.nazwa]));

  return (
    <section className={styles.card} style={{ marginTop: 16 }}>
      <h2 className={styles.caseTitle}>Ostatnie rozgrywki ({lista.length})</h2>
      {lista.length === 0 && <p className={styles.note}>Nikt jeszcze nie zagrał.</p>}
      {lista.length > 0 && (
        <div className={styles.przewijana}>
          <table className={styles.tabela}>
            <thead>
              <tr>
                <th>Kiedy</th>
                <th>Kto</th>
                <th>Sprawa</th>
                <th>Ruchy</th>
                <th>Wynik</th>
                <th>Koszt</th>
                <th>Rozmowa</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((g) => (
                <tr key={g.id}>
                  <td>
                    {new Date(g.utworzono).toLocaleString("pl-PL", {
                      timeZone: "Europe/Warsaw",
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>{email.get(g.user_id) ?? "?"}</td>
                  <td>{nazwa.get(g.sprawa_id) ?? g.sprawa_id}</td>
                  <td>{g.ruchy}</td>
                  <td>{g.wynik ? WYNIKI[g.wynik] : "w toku"}</td>
                  <td>${(g.koszt?.usd ?? 0).toFixed(2)}</td>
                  <td>
                    <Link href={`/autorka/rozmowa/${g.id}`}>otwórz</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
