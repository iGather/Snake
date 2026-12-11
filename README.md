# Snakes and Ladders Dash

A fast, one-button snakes and ladders race. Your character walks on its own. Press your key on a green ladder square to climb, and miss it and the next square is a snake. At square 250 a caterpillar starts chasing you, and if it catches you the game is over.

- 500 squares, one or two players (split screen with ghosts), four levels: Easy, Medium, Hard, Extreme
- Plays in any modern browser, on a keyboard or a phone (on-screen buttons)
- No frameworks and no npm dependencies: a small Node server hands out the files in `public/`

## How to play

| Mode | Keys | On a phone |
|---|---|---|
| 1 player | Space | tap the purple button (or the board) |
| 2 players | P1 = Z, P2 = M | P1 purple button, P2 orange button |

- Press on a green ladder square to climb. Pressing on a red snake square slides you back. Pressing anywhere else makes you stumble for a moment.
- Look ahead: the first ladder is not always the best one.
- The caterpillar only walks the normal squares. It bites only when it is on your square. If you slide down a snake behind it, it turns round and comes back for you.
- In two-player mode the player who is caught is out and the other player wins.

## Run it on your PC (VS Code)

You need [Node.js](https://nodejs.org) 20 or newer (check with `node -v`) and, for deploying, [Git](https://git-scm.com).

1. In VS Code choose **File > Open Folder** and open this folder.
2. Open a terminal with **Ctrl + `** (the key above Tab).
3. Run:

   ```powershell
   npm start
   ```

4. Open <http://localhost:3000> in your browser. Click one of the level and mode buttons to start.

There is nothing to install: the project has no dependencies, so `npm install` is not needed.

Other commands:

| Command | What it does |
|---|---|
| `npm run dev` | Same as `npm start`, but restarts the server when `server.js` changes. Refresh the browser after editing files in `public/`. |
| `npm test` | Checks the board (every ladder has its snake, no shared landing squares, even spacing) and the server (pages, health check, no access outside `public/`). |
| `$env:PORT=3001; npm start` | Run on another port (PowerShell). Use this if port 3000 is busy. |

You can also press **F5** in VS Code to start the server from the debugger.

## Project layout

```
public/
  index.html   the page
  style.css    layout and colours
  board.js     where the ladders and snakes go (also used by the tests)
  game.js      the game: loop, drawing, input, caterpillar
  favicon.svg  tab icon
server.js      small static file server (listens on $PORT, /healthz for Railway)
test/          npm test
railway.json   start command and health check for Railway
```

## Put it on GitHub

1. On github.com choose **New repository**. Give it a name (for example `snake`), leave it **empty** (no README, no .gitignore) and create it.
2. In the VS Code terminal, from this folder, connect and push. Replace the address with the one GitHub shows you:

   ```powershell
   git remote add origin https://github.com/YOUR-NAME/snake.git
   git push -u origin main
   ```

   The first push may open a browser window to sign in to GitHub.

## Deploy on Railway

1. In the Railway dashboard open your project (or choose **New Project**), then **+ New > GitHub Repo** and pick this repository. The first time, Railway asks you to let its GitHub app see the repo.
2. Railway detects Node, runs `npm start` and checks `/healthz`. The settings in `railway.json` are picked up automatically, and Railway supplies the `PORT` itself, so you do not need to set any variables.
3. When the deploy is green, open the service, go to **Settings > Networking** and choose **Generate Domain**. Open the address it gives you to play.
4. Optional: add your own domain in the same Networking section.

From then on, every `git push` to the `main` branch redeploys the game automatically.

### Updating the game

```powershell
npm test
git add -A
git commit -m "Describe your change"
git push
```

## Changing the game

| To change | Where |
|---|---|
| Walking speed for each level | `SPEEDS` at the top of `public/game.js` |
| Caterpillar speed, start distance, warning distance | `BOSS_MULT`, `BOSS_GAP`, `WARN` in `public/game.js` (it appears at `MID`, square 250) |
| How long a stumble lasts | `STALL` in `public/game.js` |
| Ladders and snakes | `public/board.js`. The five hand-placed "take it now or wait" choices are in `DILEMMAS`. Run `npm test` after any change to check the board still follows the rules. |

The board uses a fixed seed, so every game has the same layout and best times can be compared. Best times are kept only until the page is reloaded.

## Troubleshooting

- **Keys do nothing:** click the game once so the page has focus, then press the key.
- **"Port 3000 is already in use":** run on another port: `$env:PORT=3001; npm start`.
- **Railway shows "Application failed to respond":** open the service's **Deploy Logs**. The server must listen on `0.0.0.0` and on `$PORT`, which `server.js` already does, so the usual cause is a failed build or a wrong start command (it should be `npm start`).
- **Railway deploy fails the health check:** check that `/healthz` opens in the deployed domain, and that nothing else overrides the start command in the service settings.
- **Old version shows after a deploy:** hard refresh with **Ctrl + F5**. The page itself is never cached, but scripts can be for up to an hour.
- **`npm` is not recognised:** install Node.js, then close and reopen VS Code.

## Credits

Built with Claude. The caterpillar was Jessica's idea.
