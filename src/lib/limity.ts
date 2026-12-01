// Hojny limit chroniący przed kosztami nadużyć; zwykły gracz go nie zauważy.
export const LIMIT_RUCHOW = 100;

// Najdłuższy ruch gracza w znakach.
export const MAKS_DLUGOSC_RUCHU = 1000;

// Ile nowych rozgrywek jeden gracz może zacząć w ciągu doby.
export const LIMIT_NOWYCH_GIER_NA_DOBE = 5;

// Najwięcej oskarżeń z formularza w jednej rozgrywce. „Trafiony bez dowodu” nie zużywa prób,
// więc ten limit chroni przed kosztami wywołań modelu przy ciągłym ponawianiu oskarżenia.
export const MAKS_OSKARZEN_NA_GRE = 20;

// Ile rozgrywek jeden tester może zacząć w każdej sprawie (autorki to nie dotyczy).
export const LIMIT_PODEJSC_NA_SPRAWE = 2;
