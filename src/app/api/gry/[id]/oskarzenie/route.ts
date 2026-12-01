import Anthropic from "@anthropic-ai/sdk";
import { czyBrakSrodkow } from "@/lib/bledy-api";
import { sprawdzDostep } from "@/lib/dostep";
import { wczytajGre, zajmij, zapiszGre, zapiszKosztRuchu, zwolnij } from "@/lib/gry";
import { MAKS_DLUGOSC_RUCHU, MAKS_OSKARZEN_NA_GRE } from "@/lib/limity";
import { jestKluczApi, modelSprawy, odpowiedzMistrza, policzKoszt } from "@/lib/mistrz-gry";
import { mechanikaSprawy, opisSprawy } from "@/lib/sprawy";
import {
  daneFormularza,
  liniaStanu,
  liniaWerdyktu,
  ocenOskarzenie,
  tekstOskarzeniaGracza,
  zapiszOskarzenie,
  zastosujWskazowki,
} from "@/lib/stan-gry";
import { dopiszNotatki, wytnijZnaczniki } from "@/lib/znaczniki";
import { maZgodeAI } from "@/lib/zgody";

// Odpowiedź mistrza gry może trwać dłużej niż domyślny limit czasu funkcji na serwerze.
export const maxDuration = 300;

// Zdarzenia wysyłane do przeglądarki, po jednym obiekcie JSON w linii (jak w trasie ruchu).
type Zdarzenie =
  | { tekst: string }
  | {
      koniec: true;
      kosztUsd: number;
      ruchy: number;
      uciete: boolean;
      wynik: "rozwiazana" | "porazka" | null;
      notatki: string[];
      // Werdykt tego oskarżenia i liczba pozostałych prób; null, gdy oskarżenia nie zapisano (np. błąd modelu).
      werdykt: string | null;
      proby: number | null;
    }
  | { blad: string };

// Dane do okna oskarżenia: kogo można oskarżyć, jakie dowody gracz zna i ile prób zostało.
export async function GET(_request: Request, ctx: RouteContext<"/api/gry/[id]/oskarzenie">) {
  const dostep = await sprawdzDostep();
  if (dostep.stan !== "tester") return Response.json({ blad: "brak_dostepu" }, { status: 401 });

  const { id } = await ctx.params;
  const gra = await wczytajGre(dostep.gracz.id, id).catch(() => null);
  if (!gra) return Response.json({ blad: "Nie ma takiej rozgrywki." }, { status: 404 });

  const [opis, mechanika] = await Promise.all([opisSprawy(gra.sprawaId), mechanikaSprawy(gra.sprawaId)]);
  if (!opis || !mechanika) return Response.json({ dostepne: false });
  return Response.json({ dostepne: true, ...daneFormularza(gra.stan, mechanika, opis.probyOskarzenia) });
}

// Przyjmuje oskarżenie z formularza. Werdykt liczy kod; model dostaje gotową linię i opowiada scenę z biblii.
export async function POST(request: Request, ctx: RouteContext<"/api/gry/[id]/oskarzenie">) {
  const dostep = await sprawdzDostep();
  if (dostep.stan !== "tester") return Response.json({ blad: "brak_dostepu" }, { status: 401 });
  if (!(await maZgodeAI(dostep.gracz.id))) return Response.json({ blad: "zgoda" }, { status: 403 });

  const { id } = await ctx.params;
  const wczytana = await wczytajGre(dostep.gracz.id, id).catch(() => null);
  if (!wczytana) return Response.json({ blad: "Nie ma takiej rozgrywki." }, { status: 404 });
  if (wczytana.historia.length === 0) return Response.json({ blad: "Najpierw rozpocznij grę." }, { status: 400 });
  if (wczytana.wynik) return Response.json({ blad: "Ta sprawa jest już zamknięta." }, { status: 409 });

  const [opis, mechanika] = await Promise.all([opisSprawy(wczytana.sprawaId), mechanikaSprawy(wczytana.sprawaId)]);
  if (!opis) return Response.json({ blad: "Nie ma takiej sprawy." }, { status: 404 });
  if (!mechanika?.rozwiazanie) {
    return Response.json({ blad: "Ta sprawa nie ma jeszcze oskarżenia w formularzu." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as { podejrzany?: unknown; dowody?: unknown; motyw?: unknown };
  const podejrzany = typeof body.podejrzany === "string" ? body.podejrzany : "";
  const dowody =
    Array.isArray(body.dowody) && body.dowody.every((d) => typeof d === "string") ? (body.dowody as string[]) : null;
  const motyw = typeof body.motyw === "string" ? body.motyw.trim() : "";
  if (!podejrzany) return Response.json({ blad: "Wybierz osobę z listy." }, { status: 400 });
  if (!dowody || dowody.length > 50) return Response.json({ blad: "Nieprawidłowa lista dowodów." }, { status: 400 });
  if (motyw.length > MAKS_DLUGOSC_RUCHU) {
    return Response.json({ blad: `Motyw może mieć najwyżej ${MAKS_DLUGOSC_RUCHU} znaków.` }, { status: 400 });
  }
  if (!jestKluczApi()) return Response.json({ blad: "auth" }, { status: 503 });

  if (!(await zajmij(wczytana))) {
    return Response.json({ blad: "Mistrz gry odpowiada jeszcze na poprzedni ruch." }, { status: 409 });
  }

  // Po założeniu blokady wczytujemy grę jeszcze raz, żeby nie nadpisać zmian z ruchu, który skończył się w międzyczasie.
  const gra = await wczytajGre(dostep.gracz.id, id).catch(() => null);
  if (!gra) {
    await zwolnij(wczytana);
    return Response.json({ blad: "Nie ma takiej rozgrywki." }, { status: 404 });
  }

  const odrzuc = async (blad: string, status: number) => {
    await zwolnij(gra);
    return Response.json({ blad }, { status });
  };
  if (gra.wynik) return odrzuc("Ta sprawa jest już zamknięta.", 409);
  if ((gra.stan.oskarzenia?.length ?? 0) >= MAKS_OSKARZEN_NA_GRE) {
    return odrzuc("W tej rozgrywce złożono już zbyt wiele oskarżeń.", 429);
  }

  const ocena = ocenOskarzenie(gra.stan, mechanika, { podejrzany, dowody }, opis.probyOskarzenia);
  if (!ocena.ok) {
    switch (ocena.powod) {
      case "gra_zakonczona":
        return odrzuc("Ta sprawa jest już zamknięta.", 409);
      case "brak_prob":
        return odrzuc("Nie zostały już żadne próby oskarżenia.", 409);
      case "nieznany_podejrzany":
        return odrzuc("Wybierz osobę z listy.", 400);
      case "dowod_nieodkryty":
        return odrzuc("Wybrano dowód, którego jeszcze nie znasz.", 400);
      default:
        return odrzuc("Ta sprawa nie ma jeszcze oskarżenia w formularzu.", 400);
    }
  }

  const wybraneDowody = mechanika.wskazowki
    .filter((w) => dowody.includes(w.id))
    .map((w) => ({ id: w.id, tekst: w.notatka }));
  const tekstGracza = tekstOskarzeniaGracza(ocena, wybraneDowody, motyw);
  const model = modelSprawy(opis.model);
  const historia: Anthropic.Beta.BetaMessageParam[] = [
    ...gra.historia,
    // Oskarżenie liczy się jako ruch w historii (numer ruchu, koszty), ale nie jest sprawdzane z limitem ruchów.
    { role: "user", content: `[Ruch ${gra.ruchy}] ${liniaStanu(gra.stan)} ${liniaWerdyktu(ocena)} ${tekstGracza}` },
  ];
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let polaczony = true;
      const wyslij = (z: Zdarzenie) => {
        if (!polaczony) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(z) + "\n"));
        } catch {
          // Gracz zamknął stronę; dokańczamy ruch i zapisujemy go mimo to.
          polaczony = false;
        }
      };

      let zapisano = false;
      try {
        const odpowiedz = await odpowiedzMistrza(gra.sprawaId, historia, model);
        for await (const event of odpowiedz) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            wyslij({ tekst: event.delta.text });
          }
        }
        const wiadomosc = await odpowiedz.finalMessage();
        const koszt = policzKoszt(wiadomosc.usage, model);
        // Znacznika KONIEC z modelu tu nie używamy: wynik gry ustawia kod na podstawie werdyktu.
        const { tekst: tekstMistrza, notatki, wskazowki } = wytnijZnaczniki(
          wiadomosc.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
        );

        if (wiadomosc.stop_reason === "refusal" && !tekstMistrza) {
          // Nic nie zapisujemy: oskarżenie nie zużywa próby, gracz może spróbować jeszcze raz.
          wyslij({ blad: "refused" });
        } else {
          gra.historia = [...historia, { role: "assistant", content: wiadomosc.content }];
          gra.widoczne.push({ rola: "gracz", tekst: tekstGracza });
          gra.widoczne.push({ rola: "mistrz", tekst: tekstMistrza });
          gra.ruchy += 1;
          gra.stan = zapiszOskarzenie(gra.stan, ocena);
          const r = zastosujWskazowki(gra.stan, wskazowki, mechanika);
          gra.stan = r.stan;
          gra.notatki = dopiszNotatki(gra.notatki, [...r.przyjete.map((w) => w.notatka), ...notatki]);
          if (ocena.wynik && !gra.wynik) gra.wynik = ocena.wynik;
          zapisano = true;
        }
        gra.koszt = {
          wejscie: gra.koszt.wejscie + koszt.wejscie,
          zapisCache: gra.koszt.zapisCache + koszt.zapisCache,
          odczytCache: gra.koszt.odczytCache + koszt.odczytCache,
          wyjscie: gra.koszt.wyjscie + koszt.wyjscie,
          usd: gra.koszt.usd + koszt.usd,
        };
        await zapiszGre(gra);
        await zapiszKosztRuchu({
          graId: gra.id,
          userId: gra.userId,
          sprawaId: gra.sprawaId,
          ruch: gra.ruchy,
          model: wiadomosc.model ?? model,
          stop: wiadomosc.stop_reason,
          zmianyHistorii: (wiadomosc as { input_transformations?: unknown[] }).input_transformations ?? [],
          koszt,
        });
        wyslij({
          koniec: true,
          kosztUsd: gra.koszt.usd,
          ruchy: gra.ruchy,
          uciete: wiadomosc.stop_reason === "max_tokens",
          wynik: gra.wynik,
          notatki: gra.notatki,
          werdykt: zapisano ? ocena.werdykt : null,
          proby: zapisano ? ocena.probyPo : null,
        });
      } catch (err) {
        console.error("Błąd mistrza gry przy oskarżeniu:", err);
        wyslij({ blad: kodBledu(err) });
      } finally {
        await zwolnij(gra);
        try {
          controller.close();
        } catch {
          // strumień był już zamknięty
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function kodBledu(err: unknown): string {
  // Brak środków na koncie Anthropic: gracz dostaje neutralny komunikat, autorka ostrzeżenie w panelu.
  if (czyBrakSrodkow(err as { status?: number; message?: string })) {
    console.error("BRAK ŚRODKÓW na koncie Anthropic: doładuj kredyty w konsoli.");
    return "brak_srodkow";
  }
  if (err instanceof Anthropic.AuthenticationError) return "auth";
  if (err instanceof Anthropic.RateLimitError) return "rate_limited";
  if (err instanceof Anthropic.BadRequestError) return "bad_request";
  if (err instanceof Anthropic.APIError) return "api";
  return "connection";
}
