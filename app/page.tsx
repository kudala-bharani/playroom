import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { DoorOpen, LayoutGrid, Volume2, VolumeX } from "lucide-react";
import type { Player } from "../lib/rules.js";
import type { Difficulty } from "../lib/bot.js";
import {
  advance, games, isArcade, isBrainGame, isDiscGame, isPackGame, isRaceGame, isTableGame, isWordGame,
  newRound, readSession, remember, restore, rewind, startGame, writeSession,
  type LocalMatch, type LocalMode, type GameId, type TableMode,
} from "../lib/local";
import {
  anotherArcade, arcadeFinished, arcadeOptions, arcadeStarted, loadArcade, playLocalSnake,
  playLocalSudoku, saveArcade, startArcade, type ArcadeMatch,
} from "../lib/arcadeLocal";
import type { WordLaunch } from "../lib/wordLocal";
import { ArcadeRules, ArcadeSetup } from "./ArcadeSetup";
import { SnakeMatch } from "./SnakeMatch";
import { SudokuMatch } from "./SudokuMatch";
import { normalizeCode, type ArcadeOptions, type QuickOptions, type TableSeats } from "../lib/online";
import {
  anotherLudo, botLudo, isBotTurn, playLudo, restoreLudo, serializeLudo, startLudo, validSeats,
  type LocalLudo,
} from "../lib/ludoLocal";
import { LudoMatch } from "./LudoMatch";
import { anotherChess, loadChess, playChess, saveChess, startChess, undoChess, type LocalChess } from "../lib/chessLocal";
import { useChessBot } from "./useChessBot";
import { ChessMatch, ChessRules } from "./ChessMatch";
import { ChessSetup } from "./StrategySetup";
import { anotherBoxes, botBoxes, playBoxes, loadBoxes, startBoxes, boxesBotTurn, undoBoxes, type LocalBoxes } from "../lib/boxesLocal";
import {
  advancePocket, anotherPocket, loadPocket, nextDelay, playPocket, startMancala,
  startMemory, undoMancala, validMemory, type PocketMatch,
} from "../lib/pocketLocal";
import { MemoryMatch, MemoryRules } from "./MemoryMatch";
import { MancalaMatch, MancalaRules } from "./MancalaMatch";
import { LudoRules } from "./LudoRules";
import { TableSetup } from "./TableSetup";
import { BoxesMatch, BoxesRules } from "./BoxesMatch";
import { cue, prepareAudio, setSound } from "../lib/sounds";
import { Lobby, categoryFromURL, categoryURL, type Category } from "./Lobby";
import { PackRules, PackSetup } from "./PackSetup";
import { isPackRoom, PlayPack, warmPack } from "./PlayPack";
import { packAddress, parsePackAddress, type PackLaunch } from "../lib/launch";
import { Match } from "./Match";
import { Confirm, Dialog, JoinDialog, ModeDialog, Rules, SoloDialog, Waiting } from "./Dialogs";
import { useComputer } from "./useComputer";
import { useRoom } from "./useRoom";

// Fetch the word bank with its game, keeping the dictionary off the lobby's critical path.
const loadWordMatch = () => import("./WordMatch");
const WordMatch = lazy(loadWordMatch);

type Panel = "mode" | "table" | "solo" | "join" | "leave" | "restart" | "rules" | null;
function visit(params: string) {
  if (location.search !== params) window.history.pushState(null, "", import.meta.env.BASE_URL + params);
}

export default function Playroom() {
  const [pack, setPack] = useState<PackLaunch | null>(null);
  const [category, setCategory] = useState<Category>("All");
  const [returnPoint, setReturnPoint] = useState(0);
  const [panel, setPanel] = useState<Panel>(null);
  const [selected, setSelected] = useState<GameId>("tic");
  const [tableMode, setTableMode] = useState<TableMode>("local");
  const [table, setTable] = useState<LocalLudo | LocalBoxes | null>(null);
  const ludo = table && "history" in table ? table : null;
  const boxes = table && "ties" in table ? table : null;
  const [arcade, setArcade] = useState<ArcadeMatch | null>(null);
  const [words, setWords] = useState<WordLaunch | null>(null);
  const [puzzleProgress, setPuzzleProgress] = useState(false);
  const [hasNotes, setHasNotes] = useState(false);
  const [pocket, setPocket] = useState<PocketMatch | null>(null);
  const [chess, setChess] = useState<LocalChess | null>(null);
  const [local, setLocal] = useState<LocalMatch | null>(null);
  const [sound, setAudible] = useState(true);
  const [code, setCode] = useState("");
  const online = useRoom();
  const { room, enter, reset, connecting, error } = online;
  const playing = !!room || !!local || !!table || !!chess || !!pocket || !!arcade || !!words || !!pack;
  const game = room?.game || pack?.game || words?.game || arcade?.game || pocket?.game || table?.position.game || chess?.position.game || local?.history[0].game || selected;
  const waiting = room?.status === "waiting" && !online.expired;
  const modalError = playing ? "" : error;

  useComputer(panel ? null : local, setLocal);
  useChessBot(panel ? null : chess, setChess);
  useEffect(() => {
    function syncSound() {
      let enabled = true;
      try { enabled = localStorage.getItem("playroom.sound") !== "off"; } catch {}
      setAudible(enabled);
      setSound(enabled);
    }
    syncSound();
    window.addEventListener("storage", syncSound);
    window.addEventListener("pointerdown", prepareAudio);
    window.addEventListener("keydown", prepareAudio);
    return () => {
      window.removeEventListener("storage", syncSound);
      window.removeEventListener("pointerdown", prepareAudio);
      window.removeEventListener("keydown", prepareAudio);
    };
  }, []);

  const loadAddress = useCallback(() => {
    reset();
    setLocal(null);
    setTable(null);
    setChess(null);
    setPocket(null);
    setArcade(null);
    setWords(null);
    setPack(null);
    setPuzzleProgress(false);
    setPanel(null);
    const params = new URLSearchParams(location.search);
    const invitation = params.get("room");
    const game = params.get("game");
    const mode = params.get("mode");
    if (!invitation && !game) setCategory(categoryFromURL(params));
    if (invitation) {
      const id = normalizeCode(invitation);
      setCode(id);
      setPanel("join");
      if (readSession("seat." + id)) {
        void enter({ code: id }).then(joined => { if (joined) setPanel(null); });
      }
    } else if ((game === "four" || game === "tic") && (mode === "local" || mode === "solo")) {
      setLocal(restore(game, mode) || startGame(game, mode));
    } else if (isPackGame(game)) {
      const options = parsePackAddress(params);
      if (options) setPack(options);
      else window.history.replaceState(null, "", import.meta.env.BASE_URL);
    } else if (isWordGame(game) && (mode === "local" || mode === "solo")) {
      const size = Number(params.get("size") ?? "5");
      if (size === 4 || size === 5 || size === 6) setWords({ game, size, mode, resume: true });
      else window.history.replaceState(null, "", import.meta.env.BASE_URL);
    } else if ((game === "snake" || game === "sudoku") && (mode === "local" || mode === "solo")) {
      const options = arcadeOptions(params);
      if (options) setArcade(loadArcade(readSession(game), options, mode) ?? startArcade(options, mode));
      else window.history.replaceState(null, "", import.meta.env.BASE_URL);
    } else if (game === "chess" && (mode === "local" || mode === "solo")) {
      setChess(loadChess(readSession("chess"), mode));
    } else if (game === "mancala" && (mode === "local" || mode === "solo")) {
      setPocket(loadPocket(readSession(game), game, mode) ?? startMancala(mode));
    } else if (game === "memory" && (mode === "local" || mode === "solo")) {
      const count = Number(params.get("players") ?? (mode === "solo" ? "1" : "2"));
      const bots = Number(params.get("bots"));
      const size = Number(params.get("size") ?? "8");
      if (validMemory(mode, count, bots, size)) {
        setPocket(loadPocket(readSession(game), game, mode, count, bots, size) ?? startMemory(mode, count, bots, size));
      } else window.history.replaceState(null, "", import.meta.env.BASE_URL);
    } else if ((game === "ludo" || game === "boxes") && (mode === "local" || mode === "solo")) {
      const count = Number(params.get("players"));
      const bots = Number(params.get("bots"));
      const size = Number(params.get("size") ?? "4");
      if (validSeats(mode, count, bots) && (game !== "boxes" || [3,4,5].includes(size))) setTable(game === "ludo"
        ? restoreLudo(readSession("ludo"), mode, count, bots)
        : loadBoxes(readSession("boxes"), mode, count, bots, size));
      else window.history.replaceState(null, "", import.meta.env.BASE_URL);
    } else if (game) window.history.replaceState(null, "", import.meta.env.BASE_URL);
  }, [enter, reset]);

  useEffect(() => {
    // Read the browser URL only after hydration. An abandoned mount must
    // not try to reclaim a seat in a second, overlapping request.
    let active = true;
    if (location.search) queueMicrotask(() => { if (active) loadAddress(); });
    window.addEventListener("popstate", loadAddress);
    return () => {
      active = false;
      window.removeEventListener("popstate", loadAddress);
    };
  }, [loadAddress]);
  useEffect(() => { if (local) remember(local); }, [local]);
  useEffect(() => { if (arcade) writeSession(arcade.game, saveArcade(arcade)); }, [arcade]);
  useEffect(() => { if (chess) writeSession("chess", saveChess(chess)); }, [chess]);
  useEffect(() => {
    if (pocket) writeSession(pocket.game, JSON.stringify(pocket));
  }, [pocket]);
  useEffect(() => {
    if (!pocket || panel) return;
    const delay = nextDelay(pocket);
    if (!delay) return;
    const id = window.setTimeout(() => {
      const next = advancePocket(pocket);
      setPocket(current => current === pocket ? next : current);
    }, delay);
    return () => window.clearTimeout(id);
  }, [pocket, panel]);
  useEffect(() => {
    if (ludo) writeSession("ludo", serializeLudo(ludo));
    if (boxes) writeSession("boxes", JSON.stringify(boxes));
  }, [ludo, boxes]);
  useEffect(() => {
    if (!table || panel) return;
    if ("ties" in table ? !boxesBotTurn(table) : !isBotTurn(table)) return;
    const id = window.setTimeout(() => {
      const result = "ties" in table ? botBoxes(table) : botLudo(table);
      setTable(current => current === table ? result : current);
    }, "ties" in table ? 655 : 1050);
    return () => window.clearTimeout(id);
  }, [table, panel]);
  useEffect(() => {
    document.title = playing ? games[game].title + " · Playroom" : "Playroom — Free games for 1–4 players";
    if (playing) window.scrollTo(0, 0);
  }, [playing, game]);

  function toggleSound() {
    setAudible(!sound);
    setSound(!sound);
    try { localStorage.setItem("playroom.sound", sound ? "off" : "on"); } catch {}
    if (!sound) { prepareAudio(); cue("pop"); }
  }
  function show(panel: Panel) {
    online.setError("");
    setPanel(panel);
  }
  function dismiss() {
    if (connecting) return;
    if (panel === "join" && !playing) window.history.replaceState(null, "", categoryURL(category));
    show(null);
  }
  function filterGames(name: Category) {
    setCategory(name);
    window.history.replaceState(null, "", categoryURL(name));
  }
  function home() {
    if (!playing) { setCategory("All"); setReturnPoint(0); }
    online.leave();
    writeSession("local");
    writeSession("ludo");
    writeSession("boxes");
    writeSession("chess");
    writeSession("memory");
    writeSession("mancala");
    writeSession("snake");
    writeSession("snake.trail");
    writeSession("sudoku");
    writeSession("sudoku.notes");
    writeSession("vault");
    writeSession("vault.draft");
    writeSession("trails");
    writeSession("trails.draft");
    for (const key of ["ladders", "lines", "merge", "merge.trail", "rally", "rally.trail",
      "quiz", "angle", "angle.draft", "hangman", "lines.draft", "checkers", "reversi"]) writeSession(key);
    setLocal(null);
    setTable(null);
    setChess(null);
    setPocket(null);
    setArcade(null);
    setWords(null);
    setPack(null);
    setPuzzleProgress(false);
    setPanel(null);
    window.history.replaceState(null, "", playing ? categoryURL(category) : import.meta.env.BASE_URL);
    window.scrollTo(0,0);
  }
  function leave() {
    if (connecting) return;
    const position = local?.history.at(-1);
    const closingLobby = room && "joined" in room && room.seat === 1 && room.joined > 1;
    if (room ? (!waiting || closingLobby) && room.status !== "closed" && !online.expired :
        words || pack ? puzzleProgress :
        arcade ? (arcadeStarted(arcade) || (arcade.game === "sudoku" && hasNotes)) && !arcadeFinished(arcade) :
        pocket ? pocket.position.moves.length > 0 && !pocket.position.winner && !pocket.position.draw :
        chess ? chess.position.moves.length > 0 && !chess.position.winner && !chess.position.draw :
        boxes ? boxes.position.moves.length > 0 && !boxes.position.winner && !boxes.position.draw :
        ludo ? ludo.position.rolls > 0 && !ludo.position.winner :
        position && !position.winner && !position.draw && position.last !== -1) show("leave");
    else home();
  }
  function launchPack(options: PackLaunch) {
    setPack(options);
    setPuzzleProgress(false);
    show(null);
    visit(packAddress(options));
    cue("pop");
  }
  function beginQuick(options: QuickOptions, mode: TableMode) {
    if (mode === "online") void enterRoom(true, undefined, options);
    else launchPack({ ...options, mode, resume: false });
  }
  function begin(mode: LocalMode, level?: Difficulty, first?: Player) {
    if (selected === "lines" || isDiscGame(selected)) {
      launchPack({ game: selected, first: first ?? 1, difficulty: level ?? "medium", mode, resume: false });
      return;
    }
    if (isTableGame(selected) || isArcade(selected) || isPackGame(selected)) return;
    if (selected === "chess") setChess(startChess(mode, level, first));
    else if (selected === "mancala") setPocket(startMancala(mode, level, first));
    else setLocal(startGame(selected, mode, level, first));
    show(null);
    visit(`?game=${selected}&mode=${mode}`);
    cue("pop");
  }
  function chooseMode(mode: TableMode) {
    if (isTableGame(selected)) {
      setTableMode(mode);
      show("table");
    } else if (mode === "online") void enterRoom(true);
    else if (mode === "local") begin("local");
    else show("solo");
  }
  function beginTable({ count, bots, size }: TableSeats, level?: Difficulty) {
    if (tableMode === "online") { void enterRoom(true, { count, bots, size }); return; }
    if (selected === "ladders") {
      launchPack({ game: "ladders", count, bots, mode: tableMode, resume: false });
      return;
    }
    if (selected === "memory") setPocket(startMemory(tableMode, count, bots, size, level));
    else setTable(selected === "boxes" ? startBoxes(tableMode, count, bots, size, level) : startLudo(tableMode, count, bots));
    show(null);
    visit(`?game=${selected}&mode=${tableMode}&players=${count}&bots=${bots}` + (size ? "&size=" + size : ""));
    cue("pop");
  }
  function beginArcade(options: ArcadeOptions, mode: TableMode) {
    if (mode === "online") { void enterRoom(true, undefined, options); return; }
    if ("size" in options) setWords({ ...options, mode, resume: false });
    else setArcade(startArcade(options, mode));
    show(null);
    visit(`?game=${options.game}&mode=${mode}&` + (options.game === "snake" ? "speed=" + options.speed :
      options.game === "sudoku" ? "level=" + options.level : "size=" + options.size));
    cue("pop");
  }
  async function enterRoom(create: boolean, seats?: TableSeats, options?: ArcadeOptions | QuickOptions) {
    const target = !create ? { code } : isArcade(selected) || isBrainGame(selected) || isRaceGame(selected) ? options : isTableGame(selected)
      ? { game: selected, ...seats! } : { game: selected };
    if (!target) return;
    const joined = await enter(target);
    if (joined) {
      show(null);
      visit("?room=" + joined);
      cue("pop");
    }
  }
  function again() {
    if (room) { void online.act("rematch"); return; }
    if (arcade) {
      if (arcadeFinished(arcade)) setArcade(anotherArcade(arcade));
      else show("restart");
      return;
    }
    if (pocket) {
      if (pocket.position.winner || pocket.position.draw) setPocket(anotherPocket(pocket));
      else show("restart");
      return;
    }
    if (chess) {
      if (chess.position.winner || chess.position.draw) setChess(anotherChess(chess));
      else show("restart");
      return;
    }
    if (boxes) {
      if (boxes.position.winner || boxes.position.draw) setTable(anotherBoxes(boxes));
      else show("restart");
      return;
    }
    if (ludo) {
      if (ludo.position.winner) setTable(anotherLudo(ludo));
      else show("restart");
      return;
    }
    if (!local) return;
    const {winner, draw} = local.history.at(-1)!;
    if (winner || draw) setLocal(newRound(local));
    else show("restart");
  }
  function join() { setCode(""); show("join"); }

  const gameActions = {
    pending: online.pending, reconnecting: online.reconnecting, error, expired: online.expired, again, home,
    rules: () => show("rules"),
  };
  const pocketActions = {
    ...gameActions,
    act: (move: number) => {
      if (room) void online.act(move);
      else setPocket(current => current && playPocket(current, move));
    },
  };

  return (
    <div className={`app-shell${playing ? " in-game" : ""}`}>
      <header className="topbar">
        <button className="brand" onClick={leave} aria-label="Playroom home">
          {/* The small vector logo is also the site's favicon. */}
          <img src={import.meta.env.BASE_URL + "favicon.svg"} width="56" height="52" alt=""/>Playroom
        </button>
        <nav aria-label="Game controls">
          <button className="sound light" aria-label={sound ? "Mute sound" : "Enable sound"}
            title={sound ? "Mute sound" : "Enable sound"} onClick={toggleSound}>
            {sound ? <Volume2/> : <VolumeX/>}
          </button>
          <button className="pill light nav-button" onClick={playing ? leave : join}>
            {playing ? <><LayoutGrid/>All games</> : <><DoorOpen/>Join room</>}
          </button>
        </nav>
      </header>
      {!playing ? (
        <Lobby category={category} change={filterGames} returnPoint={returnPoint} choose={game => {
          setReturnPoint(window.scrollY);
          if (isPackGame(game)) warmPack(game);
          if (isWordGame(game)) void loadWordMatch().catch(() => {});
          setSelected(game); show("mode"); cue("pop");
        }}/>
      ) : waiting ? (
        <Waiting room={room} cancel={leave} reconnecting={online.reconnecting} error={error}
          fill={() => void online.act("fill")} pending={online.pending}/>
      ) : pack || isPackRoom(room) ? (
        <PlayPack {...gameActions} obscured={!!panel} options={pack} room={isPackRoom(room) ? room : null}
          progress={setPuzzleProgress} play={online.act}/>
      ) : words || room?.game === "vault" || room?.game === "trails" ? (
        <Suspense fallback={<main className="waiting" role="status">Loading {games[game].title}…</main>}>
          <WordMatch {...gameActions} obscured={!!panel} key={room?.code ?? [game, words?.mode, words?.size].join(".")}
            options={words} room={room?.game === "vault" || room?.game === "trails" ? room : null}
            progress={setPuzzleProgress} send={online.act}/>
        </Suspense>
      ) : arcade?.game === "snake" || room?.game === "snake" ? (
        <SnakeMatch {...gameActions} obscured={!!panel}
          key={room ? room.code + "." + room.round : arcade?.game === "snake" ? arcade.position.seed : 0}
          local={arcade?.game === "snake" ? arcade : null} room={room?.game === "snake" ? room : null}
          tick={(seat, clock, dir) => setArcade(current => current?.game === "snake" ? playLocalSnake(current, seat, clock, dir) : current)}
          send={online.act}/>
      ) : arcade?.game === "sudoku" || room?.game === "sudoku" ? (
        <SudokuMatch {...gameActions} obscured={!!panel} notesChanged={setHasNotes}
          key={room ? room.code + "." + room.round : arcade?.game === "sudoku" ? arcade.position.givens.join("") : 0}
          local={arcade?.game === "sudoku" ? arcade : null} room={room?.game === "sudoku" ? room : null}
          act={move => {
            if (room) void online.act(move);
            else setArcade(current => current?.game === "sudoku" ? playLocalSudoku(current, move) : current);
          }}/>
      ) : pocket?.game === "memory" || room?.game === "memory" ? (
        <MemoryMatch key={room?.code ?? (pocket?.game === "memory" ? pocket.position.size : 0)} {...pocketActions} local={pocket?.game === "memory" ? pocket : null}
          room={room?.game === "memory" ? room : null}/>
      ) : pocket?.game === "mancala" || room?.game === "mancala" ? (
        <MancalaMatch {...pocketActions} local={pocket?.game === "mancala" ? pocket : null}
          room={room?.game === "mancala" ? room : null}
          undo={() => { if (pocket?.game === "mancala") setPocket(undoMancala(pocket)); }}/>
      ) : chess || room?.game === "chess" ? (
        <ChessMatch local={chess} room={room?.game === "chess" ? room : null} pending={online.pending}
          reconnecting={online.reconnecting} error={error} expired={online.expired} again={again} home={home}
          rules={() => show("rules")} undo={() => { if (chess) setChess(undoChess(chess)); }}
          act={action => {
            if (room) void online.act(action);
            else if (chess) setChess(playChess(chess, action));
          }}/>
      ) : boxes || room?.game === "boxes" ? (
        <BoxesMatch local={boxes} undo={() => { if (boxes) setTable(undoBoxes(boxes)); }}
          room={room?.game === "boxes" ? room : null} pending={online.pending}
          reconnecting={online.reconnecting} error={error} expired={online.expired} again={again} home={home}
          rules={() => show("rules")} act={action => {
            if (room) void online.act(action);
            else if (boxes) setTable(playBoxes(boxes, action));
          }}/>
      ) : ludo || room?.game === "ludo" ? (
        <LudoMatch local={ludo} room={room?.game === "ludo" ? room : null} pending={online.pending}
          reconnecting={online.reconnecting} error={error} expired={online.expired} again={again} home={home}
          rules={() => show("rules")} act={action => {
            if (room) void online.act(action);
            else if (ludo) setTable(playLudo(ludo, action));
          }}/>
      ) : (
        <Match local={local} room={room} pending={online.pending} reconnecting={online.reconnecting}
          error={error} expired={online.expired} again={again} home={home} rules={() => show("rules")}
          move={value => { if (room) void online.act(value); else if (local) setLocal(advance(local, value)); }}
          undo={() => { if (local) setLocal(rewind(local)); }}/>
      )}
      {panel && (
        <Dialog key={panel} close={dismiss} busy={connecting}>
          {panel === "mode" && isArcade(selected) && <ArcadeSetup game={selected} start={beginArcade} join={join}
            busy={connecting} error={modalError}/>}
          {panel === "mode" && (isBrainGame(selected) || isRaceGame(selected)) && <PackSetup game={selected} start={beginQuick} join={join}
            busy={connecting} error={modalError}/>}
          {panel === "mode" && !isArcade(selected) && !isBrainGame(selected) && !isRaceGame(selected) && <ModeDialog game={selected} online={() => chooseMode("online")} local={() => chooseMode("local")}
            solo={() => chooseMode("solo")} join={join} busy={connecting} error={modalError}/>}
          {panel === "table" && isTableGame(selected) && <TableSetup game={selected} mode={tableMode} start={beginTable} busy={connecting}
            error={modalError} back={() => show("mode")}/>}
          {panel === "solo" && selected === "chess" && <ChessSetup play={(level, first) => begin("solo", level, first)} back={() => show("mode")}/>}
          {panel === "solo" && selected !== "chess" && !isTableGame(selected) && !isArcade(selected) && !isBrainGame(selected) && !isRaceGame(selected) && <SoloDialog game={selected} play={(level, first) => begin("solo", level, first)}
            back={() => show("mode")}/>}
          {panel === "join" && <JoinDialog code={code} change={value => {setCode(value); online.setError("");}}
            submit={() => enterRoom(false)} busy={connecting} error={modalError}/>}
          {panel === "rules" && (isPackGame(game) ? <PackRules game={game} close={dismiss}/> :
            isArcade(game) ? <ArcadeRules game={game} close={dismiss}/> :
            game === "mancala" ? <MancalaRules close={dismiss}/> :
            game === "memory" ? <MemoryRules close={dismiss}/> :
            game === "boxes" ? <BoxesRules close={dismiss}/> :
            game === "chess" ? <ChessRules close={dismiss}/> :
            game === "ludo" ? <LudoRules close={dismiss}/> : <Rules game={game} close={dismiss}/>)}
          {(panel === "leave" || panel === "restart") &&
            <Confirm online={!!room} puzzle={game === "sudoku"} restart={panel === "restart"} close={dismiss}
              proceed={() => {
                if (panel === "restart" && local) { setLocal(newRound(local)); dismiss(); }
                else if (panel === "restart" && arcade) { setArcade(anotherArcade(arcade)); dismiss(); }
                else if (panel === "restart" && pocket) { setPocket(anotherPocket(pocket)); dismiss(); }
                else if (panel === "restart" && ludo) { setTable(anotherLudo(ludo)); dismiss(); }
                else if (panel === "restart" && chess) { setChess(anotherChess(chess)); dismiss(); }
                else if (panel === "restart" && boxes) { setTable(anotherBoxes(boxes)); dismiss(); }
                else home();
              }}/>}
        </Dialog>
      )}
    </div>
  );
}
