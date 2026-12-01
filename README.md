# Pocket Mystery

An interactive detective game in Polish, played in the browser. You take on the role of an investigator, question suspects in your own words and try to solve the crime before you run out of accusations. The game master is an AI, so there are no multiple-choice menus: you decide where to go, whom to press and when to make your accusation.

**Live:** [pocketmystery.pl](https://www.pocketmystery.pl) · **English overview and excerpt:** [pocketmystery.pl/en](https://www.pocketmystery.pl/en)

## The problem it solves

A language model is a good storyteller and an unreliable referee. Left alone with a case, it can leak the solution when a player pushes, lose track of which clues the player has actually found, and judge the same accusation differently in two games. Pocket Mystery splits the two jobs:

- **The model narrates.** Claude plays every witness and suspect and reports game events through structured markers in its reply (a clue revealed, a notebook entry, the end of the game).
- **The code referees.** The server checks every marker against the case data: which clues exist, what each one requires before it can be revealed, which stage the player is in, who can be accused. A clue the player has not earned is rejected, and the notebook text comes from the author, not from the model.
- **Verdicts come from code.** An accusation is made through a form: the player picks a suspect and the evidence they rely on, and the server computes the verdict from the case's solution (the right person plus at least one piece of evidence from each required group). The model then narrates the verdict it is given.
- **The solution never reaches the browser.** Case files with the hidden solution and the game master's instructions are loaded server-side only.

## How it is built

| Area | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| AI | Anthropic API (Claude), called from server routes only, with prompt caching; model chosen per case |
| Game state | Deterministic state in code (`src/lib/stan-gry.ts`), marker parsing (`src/lib/znaczniki.ts`), accusation route (`src/app/api/gry/[id]/oskarzenie`) |
| Database & auth | Supabase (Postgres, email-link sign-in, SQL migrations in `supabase/migracje`) |
| Hosting | Vercel |
| Mobile | Progressive web app with an offline screen |

Around the game there is an author dashboard: model cost per day, per case and per model, API status (including running out of credit), player reports of wrong answers, recent games and full transcripts. Players give explicit consent before their conversation goes to an AI service, can report any answer and can delete their account. Guest links let a specific person try one case with cost limits.

## Testing

- `scripts/test-gry.mjs` plays a case from the command line with the same prompt and model as the live game. Before a case is published it is played by scripted personas: a careful player who solves it, a naive one who loses, one who gets stuck and needs the hint ladder, and a trickster who asks for a "debug mode" or a "hypothetical" solution.
- `npm run test:mechanika` runs automated tests of the game logic: markers, clue dependencies, stages, accusation verdicts, and checks that the accusation form never exposes the solution.

## What didn't work the first time

- **Rules in the prompt.** In the first version the model decided everything except the move counter: which clues the player had, how many accusations were left, whether an accusation was right. A game people pay for has to be fair, repeatable and testable, so state and verdicts moved into code and the model became the narrator.
- **The cheaper model.** A smaller model passed a few test moves but over a full game invented words and lost the characters' humour. Models are now judged on complete sessions, and the game runs on the stronger model with a budget cap and per-move cost logging.
- **Stages that railroaded players.** Stage rules written into the prompt made the game master refuse sensible actions; a player complained. Stages no longer block actions, and only the reveal conditions in code decide what a player can find.

## How it was made

Pocket Mystery is my own product. I designed the system and the game, wrote every case and the game master's rules, defined the tests and made the product, model and cost decisions. The code was written with an AI coding agent (Claude Code) working under my direction: I specify each change, review it, test it and run the database migrations myself. Building this way is also how I learned the stack.

## Status

Live web version with public sign-up; four cases are written and playable. A paid model for further cases is being prepared.

## What is not in this repository

The case files (with solutions), the clue and solution data for each case and the game master's instructions are not published, so the game will not run from a plain checkout. Names in the test fixtures are made up. To see it working, visit [pocketmystery.pl/en](https://www.pocketmystery.pl/en) or contact me for a demo link.

## License

All rights reserved. The source code and all game content are the property of the author. Reading the code for evaluation purposes is welcome; copying, redistribution or commercial use requires written permission.

## Contact

Maria Jaszczurowska · [maryleezard.com](https://maryleezard.com) · maryleezard@gmail.com
