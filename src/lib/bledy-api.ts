// Rozpoznawanie błędów API Claude, które wymagają reakcji autorki, a nie gracza.
// Plik bez zależności od SDK i serwera, żeby można go było testować samym Node (scripts/test-panel.mjs).

type BladApi = { status?: number; message?: string } | null | undefined;

// Brak środków na koncie Anthropic: API odpowiada błędem 402 albo 400 z komunikatem o saldzie kredytów
// („Your credit balance is too low…”). Gracz widzi wtedy neutralny komunikat, a autorka ostrzeżenie w panelu.
export function czyBrakSrodkow(blad: BladApi): boolean {
  if (!blad) return false;
  if (blad.status === 402) return true;
  return /credit balance|billing|insufficient (funds|credit)/i.test(blad.message ?? "");
}
