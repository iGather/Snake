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
| `npm test` | Checks the board file (parses, valid jumps, on the board) and the server (pages, health check, no access outside `public/`). |
| `npm run board` | Prints the board as a picture and a pair list, straight from `public/board.txt`. |
| `npm run board:check` | Validates `public/board.txt` only (non-zero exit code if it is broken). |
| `$env:PORT=3001; npm start` | Run on another port (PowerShell). Use this if port 3000 is busy. |

You can also press **F5** in VS Code to start the server from the debugger.

The **board editor** is at <http://localhost:3000/board.html>.

## Project layout

```
public/
  index.html        the game page
  style.css         layout and colours
  board.html        board editor: see the whole board and click to place jumps
  board-editor.css  styles for the editor
  board-editor.js   editor behaviour
  board.txt         where the ladders and snakes go (the editor reads and writes this)
  board.js          reads board.txt (also used by the game, tests and scripts)
  game.js           the game: loop, drawing, input, caterpillar
  favicon.svg       tab icon
scripts/
  board.js          npm run board / npm run board:check
server.js           small static file server (listens on $PORT, /healthz for Railway)
test/               npm test
railway.json        start command and health check for Railway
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
| Ladders and snakes | `public/board.txt` (see below). Run `npm run board` to see it and `npm test` to check it. |

## Editing the board

The ladders and snakes live in `public/board.txt`. The easy way to change them is the **board editor** at <http://localhost:3000/board.html>: it shows the whole board and you place jumps by clicking. Click a plain square, then click where it sends you - a **higher** square makes a ladder (you press to climb it), a **lower** square makes a snake (it slides you down). Click a green or red square to delete its jump. **Save** writes the change so the game picks it up, **Download** gives you the file to commit, and there is **Undo** and **Clear all**. The editor writes the same `public/board.txt` the game reads.

You can also edit `public/board.txt` by hand if you prefer. It is a plain text file, one jump per line, using the square numbers you see in the game (1-500). (Green is always a ladder, red is always a snake.)

```
L <from> <to>    a ladder: press your key on <from> to climb to <to>  (<to> is higher)
S <from> <to>    a snake : landing on <from> slides you down to <to>  (<to> is lower)
```

Blank lines, and lines starting with `#`, are ignored. The file also has a `version:` line (see below).

```
npm run board        see the board as a picture, plus the list of jumps
npm run board:check  check the file only, without printing the picture
```

The rules the game relies on are checked for you, with clear messages: ladders go up, snakes go down, jumps stay on the board, and no square is used twice (as a start, or as a landing). `npm run board` and `npm test` both tell you if something is wrong.

**If you change the board, bump the `version:` number.** Scores are grouped by version, so old times are kept separate from new ones on the leaderboard. Leave the version alone and every game uses exactly the same board, so times stay comparable.

If `board.txt` is missing or broken the game falls back to its built-in board, so it always starts.

## The scoreboard

When you finish a one-player game you can save your name and time. Times are kept on the server in `scores.json`: the top 10 for each mode, level and board version. Railway's disk is wiped on each deploy, so scores reset whenever the game is redeployed.

## Troubleshooting

- **Keys do nothing:** click the game once so the page has focus, then press the key.
- **"Port 3000 is already in use":** run on another port: `$env:PORT=3001; npm start`.
- **Railway shows "Application failed to respond":** open the service's **Deploy Logs**. The server must listen on `0.0.0.0` and on `$PORT`, which `server.js` already does, so the usual cause is a failed build or a wrong start command (it should be `npm start`).
- **Railway deploy fails the health check:** check that `/healthz` opens in the deployed domain, and that nothing else overrides the start command in the service settings.
- **Old version shows after a deploy:** hard refresh with **Ctrl + F5**. (The server now revalidates every file, so this should be rare - if it persists, clear the browser cache once.)
- **`npm` is not recognised:** install Node.js, then close and reopen VS Code.

## Credits

Built with Claude. The caterpillar was Jessica's idea.
