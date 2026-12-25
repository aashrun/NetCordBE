# NetCordBE

Takes the videos, has them read by NetCordML one after the other, and gives the app what came out.
Express, Sequelize, Postgres. `npm install`, a `.env` with `DATABASE_URL`, then `npm run dev` (port 7005); `npm test`.

One job per file:

| Folder | What it does |
|---|---|
| `Routes/` | Which address leads where. |
| `Controllers/` | One file per part of a match: `matchController` upload, list, delete · `courtController` picture and corners · `readingController` read again · `scoreController` the score, who won a rally, which of the two the report is for · `strokeController` the name of a stroke. `playerController`, `trainingController` … for the other pages. |
| `Helpers/ownMatch.js` | Every request about a match first checks that it belongs to the person who asks. |
| `Helpers/reading/` | The video reader: `jobs.js` the queue (one video at a time), `pipeline.js` starts `run.py` and passes on its progress, `matchFiles.js` the files of a match, `told.js` what the user said about the score, `scorekeeping.js` counts it again, `corrections.js` keeps corrections with the right rally when a video is read again. |
| `Helpers/report/` | The report in plain words: `playerReport.js` puts it together from the headline, the notes on movement, rallies and mistakes, and the rows of all rallies. The coach's note: `coachFacts.js` what it may say, `coachNote.js` asks for it, `matchInsights.js` keeps it with the match, next to both players in numbers (`profile.js`), and asks once more when a match without a note is opened. |
| `Helpers/lab/` | The Lab, where something new can be tried for one stage of the reader: `stages.js` what each stage gets, `workspace.js` the folder of an experiment, `runners.js` runs a candidate or grades a match. |
| `Models/` | The tables. New columns are added when the backend starts. |

The numbers come from the files the reader leaves in `data/artifacts/<match>/`. The most important one is `match.json`: every
point with its score, its strokes to and fro and its ending (`NetCordML/match/book.py`).
