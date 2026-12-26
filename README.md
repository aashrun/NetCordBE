# NetCordBE

Takes the videos, has them read by NetCordML one after the other, and gives the app what came out.
Express, Sequelize, Postgres. `npm install`, a `.env` with `DATABASE_URL`, then `npm run dev` (port 7005); `npm test`.

For players and coaches who open their pages from somewhere else: `npm run build` in NetCordFE, and the backend serves what was built. `PUBLIC_URL` is the address
that goes into links and codes, `FILES_SECRET` signs the keys of the files (`.env.example`).

One job per file:

| Folder | What it does |
|---|---|
| `Routes/` | Which address leads where. |
| `Controllers/` | One file per part of a match: `matchController` upload, list, delete · `courtController` picture and corners · `readingController` read again · `scoreController` the score, who won a rally, what a stroke was, which of the two the report is for · `shareController` the pages for players and coaches by private link. `playerController` … for the other pages. |
| `Helpers/ownMatch.js`, `accountScope.js` | Every request about a match first checks that it belongs to the person who asks. |
| `Helpers/fileKeys.js`, `shownMatch.js` | Files of a match open only with a signed key. What somebody with a link may see: everything (coach), or the three next steps, the best strokes and what the coach left open (player). |
| `Helpers/reading/` | The video reader: `jobs.js` the queue (one video at a time), `pipeline.js` starts `run.py` and passes on its progress, `matchFiles.js` the files of a match, `told.js` what the user said about the score and about strokes, `scorekeeping.js` counts it again, `corrections.js` keeps corrections with the right rally when a video is read again. |
| `Helpers/report/` | The report in plain words: `playerReport.js` puts it together from the headline, the notes on movement, rallies and mistakes, and the rows of all rallies. The coach's note: `coachFacts.js` what it may say, `coachNote.js` asks for it, `matchInsights.js` keeps it with the match, next to both players in numbers (`profile.js`), and asks once more when a match without a note is opened. |
| `Helpers/training/` | What to do about it: `library.js` one exercise for every measure, `nextSteps.js` the three things that help most after a match, `plan.js` the training plan that the next match checks, `players.js` and `progress.js` a player over all matches. |
| `Helpers/lab/` | The Lab, where something new can be tried for one stage of the reader: `stages.js` what each stage gets, `workspace.js` the folder of an experiment, `runners.js` runs a candidate or grades a match. |
| `Models/` | The tables. New columns are added when the backend starts. |

The numbers come from the files the reader leaves in `data/artifacts/<match>/`. The most important one is `match.json`: every
point with its score, its strokes to and fro and its ending (`NetCordML/match/book.py`).
