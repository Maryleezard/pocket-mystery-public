import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { jestAutorka, sprawdzDostep } from "@/lib/dostep";
import { opisSprawy } from "@/lib/sprawy";
import { baza } from "@/lib/supabase/admin";
import { odczytajStan } from "@/lib/stan-gry";
import styles from "../../../page.module.css";

export const metadata: Metadata = { title: "Rozmowa · Panel autorki · Pocket Mystery" };

type Wiadomosc = { rola: "gracz" | "mistrz"; tekst: string };
type Zgloszenie = { indeks: number | null; powod: string; komentarz: string | null };

const POWODY: Record<string, string> = { nieodpowiednia: "nieodpowiednia treść", bledna: "błąd w faktach", inne: "inne" };

// Pełna rozmowa jednej rozgrywki, tylko dla autorki: do czytania, jak gra naprawdę przebiega, i do redakcji tekstu.
export default async function Rozmowa({ params }: PageProps<"/autorka/rozmowa/[id]">) {
  if (!jestAutorka(await sprawdzDostep())) redirect("/");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [{ data: gra }, { data: zgloszenia }] = await Promise.all([
    baza()
      .from("gry")
      .select("sprawa_id, user_id, widoczne, ruchy, wynik, koszt, stan, notatki, utworzono")
      .eq("id", id)
      .maybeSingle(),
    baza().from("zgloszenia").select("indeks, powod, komentarz").eq("gra_id", id),
  ]);
  if (!gra) notFound();

  const sprawa = await opisSprawy(gra.sprawa_id).catch(() => null);
  const widoczne = (gra.widoczne ?? []) as Wiadomosc[];
  const zgl = (zgloszenia ?? []) as Zgloszenie[];
  const stan = odczytajStan(gra.stan);
  const { data: uzytkownik } = await baza().auth.admin.getUserById(gra.user_id);

  return (
    <main className={styles.wrap}>
      <header className={styles.header}>
        <p className={styles.kicker}>Panel autorki · rozmowa</p>
        <h1 className={styles.title}>{sprawa?.nazwa ?? gra.sprawa_id}</h1>
        <p className={styles.note}>
          Gracz: {uzytkownik?.user?.email ?? "?"} · ruchy: {gra.ruchy} · wynik:{" "}
          {gra.wynik === "rozwiazana" ? "rozwiązana" : gra.wynik === "porazka" ? "porażka" : "w toku"} · koszt: $
          {(gra.koszt?.usd ?? 0).toFixed(2)}
          {stan.wskazowki.length ? ` · odkryte wskazówki: ${stan.wskazowki.join(", ")}` : ""}
        </p>
      </header>

      <section className={styles.card}>
        {widoczne.length === 0 && <p className={styles.note}>Ta rozgrywka nie ma jeszcze rozmowy.</p>}
        {widoczne.map((w, i) => {
          const oznaczone = zgl.filter((z) => z.indeks === i);
          return (
            <div
              key={i}
              id={`msg-${i}`}
              style={{
                margin: "0 0 14px",
                paddingLeft: 10,
                borderLeft: `3px solid ${oznaczone.length ? "var(--stamp)" : w.rola === "gracz" ? "var(--line)" : "var(--tab)"}`,
              }}
            >
              <div className={styles.kicker}>
                {w.rola === "gracz" ? "Gracz" : "Mistrz gry"} · #{i}
              </div>
              <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{w.tekst}</div>
              {oznaczone.map((z, j) => (
                <p key={j} className={`${styles.note} ${styles.err}`}>
                  Zgłoszone: {POWODY[z.powod] ?? z.powod}
                  {z.komentarz ? ` – ${z.komentarz}` : ""}
                </p>
              ))}
            </div>
          );
        })}
      </section>

      {gra.notatki?.length > 0 && (
        <section className={styles.card} style={{ marginTop: 16 }}>
          <h2 className={styles.caseTitle}>Notatnik gracza ({gra.notatki.length})</h2>
          <ol>
            {(gra.notatki as string[]).map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ol>
        </section>
      )}

      <p className={styles.note}>
        <Link href="/autorka">Wróć do panelu autorki</Link>
      </p>
    </main>
  );
}
