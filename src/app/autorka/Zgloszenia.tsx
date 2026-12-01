import Link from "next/link";
import { revalidatePath } from "next/cache";
import { jestAutorka, sprawdzDostep } from "@/lib/dostep";
import { listaSpraw } from "@/lib/sprawy";
import { baza } from "@/lib/supabase/admin";
import styles from "../page.module.css";

type Zgloszenie = {
  id: number;
  utworzono: string;
  user_id: string;
  gra_id: string | null;
  sprawa_id: string | null;
  indeks: number | null;
  powod: "nieodpowiednia" | "bledna" | "inne";
  komentarz: string | null;
  tekst: string | null;
  status: "nowe" | "przejrzane";
};

const POWODY = { nieodpowiednia: "nieodpowiednia treść", bledna: "błąd w faktach", inne: "inne" } as const;

const kiedy = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" });

// Zgłoszenia „Zgłoś odpowiedź” od graczy: nieodpowiednia treść, błąd w faktach albo inne. Tylko panel autorki.
export default async function Zgloszenia() {
  const [{ data }, sprawy, uzytkownicy] = await Promise.all([
    baza()
      .from("zgloszenia")
      .select("id, utworzono, user_id, gra_id, sprawa_id, indeks, powod, komentarz, tekst, status")
      .order("utworzono", { ascending: false })
      .limit(100),
    listaSpraw(),
    baza().auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const lista = (data ?? []) as Zgloszenie[];
  const email = new Map((uzytkownicy.data?.users ?? []).map((u) => [u.id, u.email ?? "?"]));
  const nazwa = new Map(sprawy.map((s) => [s.id, s.nazwa]));
  const nowe = lista.filter((z) => z.status === "nowe").length;

  // Akcja serwerowa jest dostępna także przez bezpośrednie POST, więc uprawnienia sprawdzamy w środku.
  async function oznaczPrzejrzane(formData: FormData) {
    "use server";
    if (!jestAutorka(await sprawdzDostep())) throw new Error("Brak uprawnień.");
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id)) return;
    await baza().from("zgloszenia").update({ status: "przejrzane" }).eq("id", id);
    revalidatePath("/autorka");
  }

  return (
    <section className={styles.card} style={{ marginTop: 16 }}>
      <h2 className={styles.caseTitle}>
        Zgłoszenia odpowiedzi ({lista.length}, nowych: {nowe})
      </h2>
      {lista.length === 0 && (
        <p className={styles.note}>Nikt jeszcze nie zgłosił odpowiedzi mistrza gry przyciskiem „Zgłoś odpowiedź”.</p>
      )}
      {lista.length > 0 && (
        <div className={styles.przewijana}>
          <table className={styles.tabela}>
            <thead>
              <tr>
                <th>Kiedy</th>
                <th>Kto</th>
                <th>Sprawa</th>
                <th>Powód</th>
                <th>Komentarz</th>
                <th>Odpowiedź mistrza gry</th>
                <th>Rozmowa</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((z) => (
                <tr key={z.id}>
                  <td>{kiedy(z.utworzono)}</td>
                  <td>{email.get(z.user_id) ?? "?"}</td>
                  <td>{z.sprawa_id ? nazwa.get(z.sprawa_id) ?? z.sprawa_id : ""}</td>
                  <td>{POWODY[z.powod]}</td>
                  <td>{z.komentarz ?? ""}</td>
                  <td>
                    {z.tekst ? (
                      <details>
                        <summary>{z.tekst.slice(0, 80)}{z.tekst.length > 80 ? "…" : ""}</summary>
                        <p style={{ whiteSpace: "pre-wrap" }}>{z.tekst}</p>
                      </details>
                    ) : (
                      ""
                    )}
                  </td>
                  <td>
                    {z.gra_id ? (
                      <Link href={`/autorka/rozmowa/${z.gra_id}${z.indeks !== null ? `#msg-${z.indeks}` : ""}`}>otwórz</Link>
                    ) : (
                      ""
                    )}
                  </td>
                  <td>
                    {z.status === "nowe" ? (
                      <form action={oznaczPrzejrzane}>
                        <input type="hidden" name="id" value={z.id} />
                        <button type="submit">Przejrzane</button>
                      </form>
                    ) : (
                      "przejrzane"
                    )}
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
