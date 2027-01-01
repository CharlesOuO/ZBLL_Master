# ZBLL Master

**Open the app: https://charlesouo.github.io/ZBLL_Master/**

A personal trainer for the 472 ZBLL cases of the 3×3 cube. It times recognition and execution separately, keeps your algorithms, and shows which cases to practise.

- **Timer:** the microphone hears your first turn and splits the solve. Without a microphone, press or tap to split.
- **Algorithms:** a main algorithm for each case, familiarity and selection, separate for one-handed and two-handed, left and right. Your own algorithms are checked on a simulated cube.
- **Analytics:** averages, trends, slowest cases and training drills.
- **Offline:** install it from the browser and use it without internet.

Solves, settings and algorithms stay in your browser. Sound is processed on the device and never stored or sent. To move your data to another device, export a backup in Settings and import it there.

## Development

Needs Node.js 24.

```
npm install
npm run dev     # development server on http://localhost:5180
npm start       # build and serve the installable app on the same address
npm test
```

Every push to `main` is tested and published to GitHub Pages by `.github/workflows/deploy.yml`.

## Data sources

| What | Where it comes from | Licence |
| --- | --- | --- |
| Algorithms listed first for each case (`src/data/trainer.txt`) | [Roman-/zbll](https://github.com/Roman-/zbll) by Roman Strakhov | MIT, in [`public/licenses/zbll-trainer.txt`](public/licenses/zbll-trainer.txt) |
| The other built-in algorithms (`src/data/algorithms.txt`) | Found by a computer search for this project | MIT, as this project |
| Mirrored and reversed algorithms, scrambles, case pictures | Worked out by the app from the above | |
| Group names such as BFFB | Common names, matched with the help of [SpeedcubeQuest](https://speedcube.quest/algorithms/3x3/zbll/u). None of its algorithms are included | |
| Case numbers such as #01 | This project's own order, which may differ from other sites | |

Changes to the ZBLL Trainer algorithms: duplicates were merged, and whole-cube turns at the start and final top turns were left out, because the app works out the first top turn itself. Every built-in algorithm was checked on a simulated cube. Timer scrambles use only the computer-found algorithms.

## Licence

The code of this project is under the [MIT licence](LICENSE), copyright (c) 2027 CharlesOuO.

It includes work by others, which keeps its own licence:

- ZBLL Trainer algorithms: MIT, copyright (c) 2026 Roman Strakhov
- [Rubik](https://github.com/googlefonts/rubik) font, through Fontsource: SIL Open Font License 1.1
- [React](https://react.dev): MIT

The full texts for the bundled packages are published with the app in [`licenses/packages.md`](https://charlesouo.github.io/ZBLL_Master/licenses/packages.md).

This is a personal project. It is not connected to any of the projects or sites named above.
