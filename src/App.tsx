
import { useEffect, useMemo, useState } from 'react';

import {
  createMatch,
  getMatchLegalMoves,
  getPlayerColor,
  getPlayerId,
} from './engine/match-state';

import type {
  MatchState,
  MatchWinReason,
  PlayerId,
  RoundNumber,
} from './engine/match-state';

import type { WinReason } from './engine/game-state';

import type {
  BoardCell,
  PlayerColor,
  Position,
  TileType,
} from './engine/types';

import {
  canRedo,
  canUndo,
  getActiveMatch,
  getMatchTimingStats,
  getRoundTimeline,
  getRoundTimingStats,
} from './engine/match-history';

import type {
  MatchHistory,
  TimingStats,
} from './engine/match-history';

import {
  continueFromReplay,
  createPlaySession,
  enterReplay,
  exitReplay,
  getDisplayedMatch,
  isBoardLocked,
  navigateSession,
  pauseSession,
  playSessionMove,
  resumeSession,
  startSessionNextRound,
} from './engine/play-session';

import type { PlaySession } from './engine/play-session';
import { getElapsedMs } from './engine/turn-clock';
import type { TurnClock } from './engine/turn-clock';

import {
  getPreferenceStorage,
  loadDisplayPreferences,
  saveDisplayPreferences,
} from './display-preferences';

const DEFAULT_SEED = 20261210;

const PLAYER_IDS: PlayerId[] = [
  'PLAYER_A',
  'PLAYER_B',
];

const ROUND_NUMBERS: RoundNumber[] = [1, 2];

const tileSymbols: Record<TileType, string> = {
  KING: '♚',
  QUEEN: '♛',
  BISHOP: '♝',
  KNIGHT: '♞',
  ROOK: '♜',
  PLAIN: '•',
  KEIZAR: '✦',
};

const winReasonLabels: Record<WinReason, string> = {
  KEIZAR_HELD:
    'Keizár held for three opponent moves.',
  OPPONENT_NO_LEGAL_MOVES:
    'The opponent has no legal moves.',
  KEIZAR_OWNER_NO_LEGAL_MOVES:
    'The Keizár owner has no legal moves.',
};

const matchWinReasonLabels: Record<
  MatchWinReason,
  string
> = {
  ROUND_WINS:
    'Both rounds won by the same player.',
  CAPTURE_COUNT:
    'Equal round wins. Total captures decide.',
  DRAW:
    'Equal round wins and total captures.',
};

function samePosition(
  first: Position | null,
  second: Position,
): boolean {
  return (
    first !== null &&
    first.row === second.row &&
    first.col === second.col
  );
}

function coordinate(position: Position): string {
  return (
    String.fromCharCode(97 + position.col) +
    String(8 - position.row)
  );
}

function colorName(color: PlayerColor): string {
  return color === 'WHITE' ? 'White' : 'Black';
}

function playerName(playerId: PlayerId): string {
  return playerId === 'PLAYER_A'
    ? 'Player A'
    : 'Player B';
}

function coloredPlayerName(
  match: MatchState,
  color: PlayerColor,
): string {
  return `${playerName(
    getPlayerId(match, color),
  )} (${colorName(color)})`;
}

function movementName(type: TileType): string {
  return type === 'PLAIN' ? 'PAWN' : type;
}

function countPieces(
  board: BoardCell[][],
  color: PlayerColor,
): number {
  return board.flat().filter(
    (cell) => cell.piece?.color === color,
  ).length;
}

function totalCaptures(
  match: MatchState,
  playerId: PlayerId,
): number {
  const completedCaptures =
    match.capturedPieces[playerId];

  // Completed rounds have already been aggregated.
  // Only add the current round while it is active.
  if (match.status !== 'PLAYING') {
    return completedCaptures;
  }

  const color = getPlayerColor(
    match,
    playerId,
  );

  return (
    completedCaptures +
    match.game.capturedPieces[color]
  );
}

interface BoardSquareProps {
  cell: BoardCell;
  selected: boolean;
  legalTarget: boolean;
  captureTarget: boolean;
  selectable: boolean;
  disabled: boolean;
  onClick: (position: Position) => void;
}

function BoardSquare({
  cell,
  selected,
  legalTarget,
  captureTarget,
  selectable,
  disabled,
  onClick,
}: BoardSquareProps) {
  const {
    position,
    squareColor,
    tile,
    piece,
  } = cell;

  const classes = [
    'square',
    `square-${squareColor.toLowerCase()}`,
    `tile-${tile.color.toLowerCase()}`,
    piece ? 'occupied' : '',
    selected ? 'selected' : '',
    legalTarget ? 'legal-target' : '',
    captureTarget ? 'capture-target' : '',
    selectable ? 'selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const description = [
    coordinate(position),
    tile.type,
    `${tile.color} tile`,
    piece ? `${piece.color} piece` : 'Empty',
    captureTarget
      ? 'Legal capture'
      : legalTarget
        ? 'Legal move'
        : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      className={classes}
      title={description}
      aria-label={description}
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onClick(position)}
    >
      {piece ? (
        <span
          className={`piece ${piece.color.toLowerCase()}`}
        >
          <span className="piece-symbol">
            {tileSymbols[tile.type]}
          </span>
        </span>
      ) : (
        <span className="tile-symbol">
          {tileSymbols[tile.type]}
        </span>
      )}

      {legalTarget && !captureTarget && (
        <span className="move-marker" />
      )}

      {captureTarget && (
        <span className="capture-marker" />
      )}

      <span className="coordinate">
        {coordinate(position)}
      </span>
    </button>
  );
}

interface MatchProgressProps {
  match: MatchState;
}

function MatchProgress({
  match,
}: MatchProgressProps) {
  return (
    <section className="panel match-progress">
      <div className="panel-heading">
        <h2>Match progress</h2>

        <span className="muted">
          Round {match.roundNumber} of 2
        </span>
      </div>

      <div className="round-grid">
        {ROUND_NUMBERS.map((roundNumber) => {
          const result = match.roundResults.find(
            (round) =>
              round.roundNumber === roundNumber,
          );

          const active =
            match.status === 'PLAYING' &&
            match.roundNumber === roundNumber;

          return (
            <div
              key={roundNumber}
              className={[
                'round-card',
                result ? 'round-completed' : '',
                active ? 'round-active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="round-card-heading">
                <strong>
                  Round {roundNumber}
                </strong>

                <span className="round-state">
                  {result
                    ? 'COMPLETED'
                    : active
                      ? 'PLAYING'
                      : 'PENDING'}
                </span>
              </div>

              {result ? (
                <>
                  <strong className="green-text">
                    {playerName(result.winner)}
                    {' wins'}
                  </strong>

                  <p className="muted">
                    Captures: A{' '}
                    {result.capturedPieces.PLAYER_A}
                    {' · B '}
                    {result.capturedPieces.PLAYER_B}
                  </p>

                  <p className="muted">
                    {result.moveCount} moves
                  </p>
                </>
              ) : active ? (
                <p className="muted">
                  A: {colorName(
                    match.playerColors.PLAYER_A,
                  )}
                  {' · B: '}
                  {colorName(
                    match.playerColors.PLAYER_B,
                  )}
                </p>
              ) : (
                <p className="muted">
                  Colors will be swapped.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="match-score-strip">
        <span>Player A</span>

        <strong>
          {match.roundWins.PLAYER_A}
          {' : '}
          {match.roundWins.PLAYER_B}
        </strong>

        <span>Player B</span>
      </div>
    </section>
  );
}

interface PlayerPanelProps {
  playerId: PlayerId;
  match: MatchState;
}

function PlayerPanel({
  playerId,
  match,
}: PlayerPanelProps) {
  const game = match.game;

  const color = getPlayerColor(
    match,
    playerId,
  );

  const active =
    match.status === 'PLAYING' &&
    game.currentPlayer === color;

  const roundWinner =
    game.status === 'FINISHED' &&
    game.winner === color;

  const matchWinner =
    match.status === 'FINISHED' &&
    match.result?.winner === playerId;

  return (
    <div
      className={[
        'player-card',
        active ? 'active-player' : '',
        roundWinner || matchWinner
          ? 'winning-player'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="player-heading">
        <span
          className={`player-dot ${color.toLowerCase()}`}
        />

        <div className="player-identity">
          <strong>
            {playerName(playerId)}
          </strong>

          <small>{colorName(color)}</small>
        </div>

        {active && (
          <span className="turn-badge">
            TURN
          </span>
        )}

        {!active && matchWinner && (
          <span className="winner-badge">
            MATCH WINNER
          </span>
        )}

        {!active &&
          !matchWinner &&
          roundWinner && (
            <span className="winner-badge">
              ROUND WINNER
            </span>
          )}
      </div>

      <div className="player-stat">
        <span>Remaining pieces</span>

        <strong>
          {countPieces(game.board, color)} / 16
        </strong>
      </div>

      <div className="player-stat">
        <span>Round captures</span>

        <strong>
          {game.capturedPieces[color]}
        </strong>
      </div>

      <div className="player-match-stats">
        <div className="player-stat">
          <span>Round wins</span>

          <strong>
            {match.roundWins[playerId]} / 2
          </strong>
        </div>

        <div className="player-stat">
          <span>Total captures</span>

          <strong>
            {totalCaptures(match, playerId)}
          </strong>
        </div>
      </div>
    </div>
  );
}

interface KeizarPanelProps {
  match: MatchState;
}

function KeizarPanel({
  match,
}: KeizarPanelProps) {
  const game = match.game;

  return (
    <section className="panel">
      <h2>Keizár control</h2>

      <div className="keizar-heading">
        <div className="keizar-icon">
          ✦
        </div>

        <div>
          <strong>Keizár · d5</strong>

          <p className="muted">
            {game.keizarOwner
              ? `${coloredPlayerName(
                  match,
                  game.keizarOwner,
                )} controls Keizár`
              : 'Unoccupied'}
          </p>
        </div>
      </div>

      <div
        className="keizar-counter"
        aria-label={`${game.keizarCounter} of 3 opponent moves`}
      >
        {[1, 2, 3].map((number) => (
          <span
            key={number}
            className={[
              'counter-token',
              game.keizarCounter >= number
                ? 'completed'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {number}
          </span>
        ))}

        <strong>
          {game.keizarCounter} / 3
        </strong>
      </div>

      <p className="muted">
        Survive three opponent moves while
        controlling the Keizár tile.
      </p>
    </section>
  );
}

interface MatchResultPanelProps {
  match: MatchState;
  onNextRound: () => void;
  onRestart: () => void;
}

function MatchResultPanel({
  match,
  onNextRound,
  onRestart,
}: MatchResultPanelProps) {
  if (match.status === 'PLAYING') {
    return null;
  }

  if (match.status === 'BETWEEN_ROUNDS') {
    const result = match.roundResults[0];

    if (!result) {
      return null;
    }

    return (
      <section
        className="panel round-transition"
        aria-label="First round result"
      >
        <p className="eyebrow">
          ROUND 1 COMPLETED
        </p>

        <h2>
          {playerName(result.winner)}
          {' wins round 1!'}
        </h2>

        <p className="muted">
          {winReasonLabels[result.winReason]}
        </p>

        <div className="result-score-grid">
          {PLAYER_IDS.map((playerId) => (
            <div
              className="result-score-card"
              key={playerId}
            >
              <strong>
                {playerName(playerId)}
              </strong>

              <span className="result-score-value">
                {result.capturedPieces[playerId]}
              </span>

              <small>Captured pieces</small>
            </div>
          ))}
        </div>

        <div className="color-swap">
          <strong>
            Round 2 color assignment
          </strong>

          {PLAYER_IDS.map((playerId) => {
            const oldColor =
              match.playerColors[playerId];

            const newColor =
              oldColor === 'WHITE'
                ? 'BLACK'
                : 'WHITE';

            return (
              <div
                className="color-swap-row"
                key={playerId}
              >
                <span>
                  {playerName(playerId)}
                </span>

                <span className="color-swap-values">
                  <i
                    className={`player-dot small ${oldColor.toLowerCase()}`}
                  />

                  {colorName(oldColor)}

                  <span>→</span>

                  <i
                    className={`player-dot small ${newColor.toLowerCase()}`}
                  />

                  {colorName(newColor)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="muted">
          The original board layout will be
          restored. Both players start with
          16 pieces. White moves first.
        </p>

        <button
          type="button"
          className="next-round-button"
          onClick={onNextRound}
        >
          Start round 2 →
        </button>
      </section>
    );
  }

  const result = match.result;

  if (!result) {
    return null;
  }

  const draw = result.winner === null;

  return (
    <section
      className={[
        'panel',
        'match-result',
        draw ? 'match-draw' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Final match result"
    >
      <p className="eyebrow">
        MATCH COMPLETED
      </p>

      <div className="match-result-icon">
        {draw ? '=' : '★'}
      </div>

      <h2 className="match-result-title">
        {result.winner
          ? `${playerName(result.winner)} wins the match!`
          : 'Match drawn!'}
      </h2>

      <p className="muted">
        {matchWinReasonLabels[result.winReason]}
      </p>

      <div className="result-score-grid">
        {PLAYER_IDS.map((playerId) => (
          <div
            className={[
              'result-score-card',
              result.winner === playerId
                ? 'result-winner'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
            key={playerId}
          >
            <strong>
              {playerName(playerId)}
            </strong>

            <span className="result-score-value">
              {result.roundWins[playerId]}
            </span>

            <small>Round wins</small>

            <span className="result-capture-value">
              {result.capturedPieces[playerId]}
            </span>

            <small>Total captures</small>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="next-round-button"
        onClick={onRestart}
      >
        Play again
      </button>
    </section>
  );
}

function formatTime(ms: number | null): string {
  if (ms === null) return '—';
  const tenths = Math.floor(ms / 100);
  const seconds = Math.floor(tenths / 10);
  const mins = Math.floor(seconds / 60);
  const hours = Math.floor(mins / 60);
  const two = (n: number) => String(n).padStart(2, '0');

  return (
    (hours ? String(hours) + ':' : '') +
    two(hours ? mins % 60 : mins) + ':' +
    two(seconds % 60) + '.' + String(tenths % 10)
  );
}

function useLiveElapsed(clock: TurnClock): number {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (clock.startedAtMs === null) return;
    setNow(performance.now());
    const interval = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(interval);
  }, [clock]);

  // A new clock can start after the previous display tick.
  return getElapsedMs(clock, Math.max(now, clock.startedAtMs ?? 0));
}

interface TurnTimingPanelProps {
  session: PlaySession;
  match: MatchState;
  roundTiming: TimingStats;
  matchTiming: TimingStats;
}

function TurnTimingPanel({
  session, match, roundTiming, matchTiming,
}: TurnTimingPanelProps) {
  const elapsed = useLiveElapsed(session.clock);
  const playing = match.status === 'PLAYING';
  const pending = playing ? elapsed : 0;

  return (
    <section className="panel turn-timing" aria-label="Live turn clock">
      <div className="turn-timing-heading">
        <div>
          <h2>Turn time{session.replay ? ' (live game)' : ''}</h2>
          <strong className="clock-value">{playing ? formatTime(elapsed) : '—'}</strong>
          <p className="muted">
            {!playing ? 'Round finished' :
              session.replay ? 'Frozen during replay' :
              session.manuallyPaused ? 'Paused' :
              coloredPlayerName(match, match.game.currentPlayer)}
          </p>
        </div>
      </div>
      <div className="clock-totals">
        <div><span>Round time</span><strong>{formatTime(roundTiming.totalMs + pending)}</strong></div>
        <div><span>Match time</span><strong>{formatTime(matchTiming.totalMs + pending)}</strong></div>
      </div>
    </section>
  );
}

interface TimingPanelProps {
  round: RoundNumber;
  roundTiming: TimingStats;
  matchTiming: TimingStats;
  replaying: boolean;
}

function TimingPanel({ round, roundTiming, matchTiming, replaying }: TimingPanelProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="panel timing-panel">
      <h2 className="timing-panel-heading">
        <button
          type="button"
          className="timing-panel-toggle"
          aria-expanded={expanded}
          aria-controls="timing-statistics-content"
          onClick={() => setExpanded((previous) => !previous)}
        >
          <span>Timing statistics{replaying ? ' (live game)' : ''}</span>
          <span className="timing-panel-indicator" aria-hidden="true">
            {expanded ? '−' : '+'}
          </span>
        </button>
      </h2>
      <div id="timing-statistics-content" hidden={!expanded}>
        <p className="muted">Completed moves only. Round {round} / 2.</p>
        {PLAYER_IDS.map((id) => {
          const roundStats = roundTiming.players[id];
          const matchStats = matchTiming.players[id];
          return (
            <div className="timing-player" key={id}>
              <strong>{playerName(id)}</strong>
              <div className="detail-row"><span>Round moves</span><strong>{roundStats.moveCount}</strong></div>
              <div className="detail-row"><span>Round total</span><strong>{formatTime(roundStats.totalMs)}</strong></div>
              <div className="detail-row"><span>Round average</span><strong>{formatTime(roundStats.averageMs)}</strong></div>
              <div className="detail-row"><span>Fastest / slowest</span><strong>{formatTime(roundStats.minMs)} / {formatTime(roundStats.maxMs)}</strong></div>
              <div className="detail-row"><span>Match total</span><strong>{formatTime(matchStats.totalMs)}</strong></div>
              <div className="detail-row"><span>Match average</span><strong>{formatTime(matchStats.averageMs)}</strong></div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface HistoryControlsProps {
  session: PlaySession;
  onNavigate: (moveNumber: number) => void;
  onReplay: (round: RoundNumber, moveNumber: number) => void;
  onExitReplay: () => void;
  onContinue: () => void;
}

function HistoryControls({
  session, onNavigate, onReplay, onExitReplay, onContinue,
}: HistoryControlsProps) {
  const { history, replay } = session;
  const round = replay?.round ?? history.active.roundNumber;
  const timeline = getRoundTimeline(history, round)!;
  const cursor = replay?.moveNumber ?? timeline.cursor;
  const latest = timeline.moves.length;
  const archived = round !== history.active.roundNumber;
  const go = (moveNumber: number) =>
    replay ? onReplay(round, moveNumber) : onNavigate(moveNumber);
  return (
    <section className={`panel history-controls${replay ? ' replay-controls' : ''}`}>
      <div className="panel-heading">
        <h2>{replay ? 'Replay · read-only' : 'History navigation'}</h2>
        <span className="muted history-position">Round {round} · {cursor} / {latest}</span>
      </div>
      <div className="history-nav-buttons">
        <button type="button" className="session-button" disabled={cursor === 0} onClick={() => go(0)}>First</button>
        <button type="button" className="session-button" disabled={replay ? cursor === 0 : !canUndo(history)} onClick={() => go(cursor - 1)}>{replay ? 'Previous' : 'Undo'}</button>
        <button type="button" className="session-button" disabled={replay ? cursor === latest : !canRedo(history)} onClick={() => go(cursor + 1)}>{replay ? 'Next' : 'Redo'}</button>
        <button type="button" className="session-button" disabled={cursor === latest} onClick={() => go(latest)}>Latest</button>
      </div>
      {replay ? (
        <>
          <div className="replay-actions">
            <button type="button" className="session-button" onClick={onExitReplay}>Return to game</button>
            {!archived && <button type="button" className="session-button session-primary" onClick={onContinue}>Continue from here</button>}
          </div>
          {archived && <p className="muted">This round is archived and cannot be changed.</p>}
        </>
      ) : canRedo(history) ? (
        <p className="muted">Future moves can be redone until a new move is confirmed.</p>
      ) : null}
    </section>
  );
}

interface MoveHistoryProps {
  history: MatchHistory;
  historyRound: RoundNumber;
  replay: PlaySession['replay'];
  onRoundChange: (round: RoundNumber) => void;
  onReplay: (round: RoundNumber, moveNumber: number) => void;
}

function MoveHistory({
  history, historyRound, replay, onRoundChange, onReplay,
}: MoveHistoryProps) {
  const timeline = getRoundTimeline(history, historyRound);
  if (!timeline) return null;
  const historyColors = timeline.frames[0].playerColors;
  const displayedMove = replay
    ? replay.round === historyRound ? replay.moveNumber : null
    : historyRound === history.active.roundNumber ? timeline.cursor : null;

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Move history</h2>
        <span className="muted">{timeline.cursor} / {timeline.moves.length}</span>
      </div>
      <div className="history-round-tabs">
        {ROUND_NUMBERS.map((roundNumber) => (
          <button
            type="button"
            key={roundNumber}
            disabled={getRoundTimeline(history, roundNumber) === null}
            aria-pressed={historyRound === roundNumber}
            className={`history-round-tab${historyRound === roundNumber ? ' history-round-active' : ''}`}
            onClick={() => onRoundChange(roundNumber)}
          >
            Round {roundNumber}
          </button>
        ))}
      </div>
      <p className="muted">
        A: {colorName(historyColors.PLAYER_A)}
        {' · B: '}{colorName(historyColors.PLAYER_B)}
      </p>
      <div className="move-history">
        {[...timeline.moves].reverse().map((move) => (
          <button
            type="button"
            className={[
              'history-entry', 'history-replay-entry',
              move.moveNumber === displayedMove ? 'history-current' : '',
              move.moveNumber > timeline.cursor ? 'history-future' : '',
            ].filter(Boolean).join(' ')}
            key={move.moveNumber}
            aria-pressed={move.moveNumber === displayedMove}
            aria-label={`Replay move ${move.moveNumber}: ${playerName(move.playerId)}, ${coordinate(move.from)} to ${coordinate(move.to)}, ${formatTime(move.durationMs)}`}
            onClick={() => onReplay(historyRound, move.moveNumber)}
          >
            <span className="history-number">{move.moveNumber}.</span>
            <span className={`player-dot small ${move.player.toLowerCase()}`} />
            <span className="history-player" title={playerName(move.playerId)}>{move.playerId === 'PLAYER_A' ? 'A' : 'B'}</span>
            <span className="history-symbol" title={movementName(move.sourceTile)}>{tileSymbols[move.sourceTile]}</span>
            <strong className={move.capturedPiece ? 'red-text' : ''}>
              {coordinate(move.from)} {move.capturedPiece ? '×' : '→'} {coordinate(move.to)}
            </strong>
            {move.destinationTile === 'KEIZAR' && <span className="history-keizar" title="Keizár occupied">✦</span>}
            <span className="history-duration">{formatTime(move.durationMs)}</span>
          </button>
        ))}
        <button
          type="button"
          className={`history-entry history-replay-entry initial-entry${displayedMove === 0 ? ' history-current' : ''}`}
          aria-pressed={displayedMove === 0}
          onClick={() => onReplay(historyRound, 0)}
        >
          <span className="history-number">0.</span> Initial position
        </button>
      </div>
      {timeline.moves.length === 0 && <p className="muted">No moves yet.</p>}
    </section>
  );
}

function App() {
  const [session, setSession] = useState<PlaySession>(
    () => createPlaySession(createMatch(DEFAULT_SEED), performance.now()),
  );

  const liveMatch = useMemo(() => getActiveMatch(session.history), [session.history]);
  const match = useMemo(() => getDisplayedMatch(session), [session]);
  const roundTiming = useMemo(
    () => getRoundTimingStats(session.history, liveMatch.roundNumber),
    [session.history, liveMatch.roundNumber],
  );
  const matchTiming = useMemo(() => getMatchTimingStats(session.history), [session.history]);
  const replaying = session.replay !== null;
  const boardLocked = isBoardLocked(session);

  const [displayPreferences, setDisplayPreferences] = useState(
    () => loadDisplayPreferences(getPreferenceStorage()),
  );

  useEffect(() => {
    saveDisplayPreferences(getPreferenceStorage(), displayPreferences);
  }, [displayPreferences]);

  const { moveAssistance, showTurnTime } = displayPreferences;

  const [seedInput, setSeedInput] =
    useState(String(DEFAULT_SEED));

  const [selectedPosition, setSelectedPosition] =
    useState<Position | null>(null);

  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const [moveError, setMoveError] = useState<string | null>(null);

  const [historyRound, setHistoryRound] =
    useState<RoundNumber>(1);

  const game = match.game;

  const roundFinished =
    match.status !== 'PLAYING';

  const matchFinished =
    match.status === 'FINISHED';

  const selectedCell = selectedPosition
    ? game.board[selectedPosition.row][
        selectedPosition.col
      ]
    : null;

  const legalMoves = useMemo(
    () =>
      moveAssistance && selectedPosition && !boardLocked
        ? getMatchLegalMoves(
            match,
            selectedPosition,
          )
        : [],
    [match, selectedPosition, boardLocked, moveAssistance],
  );

  const captureCount = legalMoves.filter(
    (position) =>
      game.board[position.row][position.col]
        .piece !== null,
  ).length;

  function startMatch(seed: number, forceConfirmation = false) {
    // Even an undone future or archived first round would be lost.
    const hasHistory =
      session.history.active.moves.length > 0 ||
      session.history.previous !== null;

    if ((forceConfirmation || hasHistory) && !window.confirm(
      'Start a new match? All current moves and timing statistics will be cleared.',
    )) return;

    setSession(createPlaySession(createMatch(seed), performance.now()));
    setSeedInput(String(seed));
    setSelectedPosition(null);
    setErrorMessage(null);
    setMoveError(null);
    setHistoryRound(1);
  }

  function generate() {
    const seed = Number(seedInput);

    if (
      seedInput.trim() === '' ||
      !Number.isSafeInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff
    ) {
      setErrorMessage(
        'Enter an integer seed between 0 and 4294967295.',
      );

      return;
    }

    startMatch(seed);
  }

  function randomize() {
    const values = new Uint32Array(1);

    window.crypto.getRandomValues(values);

    startMatch(values[0]);
  }

  function restart() {
    startMatch(liveMatch.seed, true);
  }

  function clearSelection() {
    setSelectedPosition(null);
    setErrorMessage(null);
    setMoveError(null);
  }

  function handleNextRound() {
    const result = startSessionNextRound(session, performance.now());

    if (!result.success) {
      setErrorMessage(
        `Round rejected: ${result.error}`,
      );

      return;
    }

    setSession(result.state);
    clearSelection();
    setHistoryRound(2);
  }

  function handleTogglePause() {
    const now = performance.now();
    const next = session.manuallyPaused
      ? resumeSession(session, now)
      : pauseSession(session, now);
    if (next === session) return;
    setSession(next);
    clearSelection();
  }

  function handleNavigate(moveNumber: number) {
    const next = navigateSession(session, moveNumber, performance.now());
    if (next === session) return;
    setSession(next);
    setHistoryRound(next.history.active.roundNumber);
    clearSelection();
  }

  function handleReplay(round: RoundNumber, moveNumber: number) {
    const next = enterReplay(session, round, moveNumber, performance.now());
    if (next === session) return;
    setSession(next);
    setHistoryRound(round);
    clearSelection();
  }

  function handleHistoryRound(round: RoundNumber) {
    if (session.replay) {
      const timeline = getRoundTimeline(session.history, round);
      if (timeline) handleReplay(round, timeline.cursor);
    } else {
      setHistoryRound(round);
    }
  }

  function handleExitReplay() {
    const next = exitReplay(session, performance.now());
    setSession(next);
    setHistoryRound(next.history.active.roundNumber);
    clearSelection();
  }

  function handleContinue() {
    const next = continueFromReplay(session, performance.now());
    if (next === session) return;
    setSession(next);
    setHistoryRound(next.history.active.roundNumber);
    clearSelection();
  }

  function handleSquareClick(position: Position) {
    if (boardLocked) return;
    setErrorMessage(null);
    setMoveError(null);

    if (samePosition(selectedPosition, position)) {
      clearSelection();
      return;
    }

    const cell = game.board[position.row][position.col];
    if (cell.piece?.color === game.currentPlayer) {
      setSelectedPosition(position);
      return;
    }

    if (!selectedPosition) return;

    // Always use the rules engine; the visual suggestions are not validation.
    let result = playSessionMove(
      session, selectedPosition, position, performance.now(),
    );

    if (!result.success && result.error === 'FUTURE_MOVES_EXIST') {
      const count = session.history.active.moves.length - session.history.active.cursor;
      if (!window.confirm(
        `This move will replace ${count} future move(s). Continue?`,
      )) return;

      result = playSessionMove(
        session, selectedPosition, position, performance.now(), true,
      );
    }

    if (result.success) {
      setSession(result.state);
      setHistoryRound(result.state.history.active.roundNumber);
      clearSelection();
    } else {
      setMoveError(result.error === 'ILLEGAL_MOVE'
        ? 'Illegal move.'
        : `Move rejected: ${result.error}`);
    }
  }

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">
            PROTOTYPE 0.5 · DEVELOPMENT
          </p>

          <h1>
            Keizár <span>Digital</span>
          </h1>

          <p className="subtitle">
            Local two-player match
          </p>
        </div>

        <div className="seed-controls">
          <label htmlFor="seed">
            Board seed
          </label>

          <div className="seed-actions">
            <input
              id="seed"
              type="text"
              inputMode="numeric"
              value={seedInput}
              onChange={(event) =>
                setSeedInput(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  generate();
                }
              }}
            />

            <button
              type="button"
              onClick={generate}
            >
              Generate
            </button>

            <button
              type="button"
              onClick={randomize}
            >
              Random
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={restart}
            >
              Restart match
            </button>
          </div>
        </div>
      </header>

      {errorMessage && (
        <div
          className="error-message"
          role="alert"
        >
          {errorMessage}
        </div>
      )}

      <MatchProgress match={match} />

      <div className="game-layout">
        <section className="board-panel">
          <div
            className={[
              'game-status',
              roundFinished && !replaying ? 'finished' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            role="status"
          >
            {replaying ? (
              <div>
                <strong>Replay · Round {match.roundNumber}</strong>
                <p>Position after move {game.moveNumber} · Board locked</p>
              </div>
            ) : session.manuallyPaused && !roundFinished ? (
              <div>
                <strong>Game paused</strong>
                <p>{coloredPlayerName(match, game.currentPlayer)} to move · Board locked</p>
              </div>
            ) : roundFinished && game.winner ? (
              <>
                <span className="victory-icon">
                  ★
                </span>

                <div>
                  <strong>
                    {coloredPlayerName(
                      match,
                      game.winner,
                    )}
                    {' wins round '}
                    {match.roundNumber}!
                  </strong>

                  <p>
                    {game.winReason
                      ? winReasonLabels[game.winReason]
                      : 'Round finished.'}
                  </p>
                </div>
              </>
            ) : (
              <>
                <span
                  className={`player-dot ${game.currentPlayer.toLowerCase()}`}
                />

                <div>
                  <strong>
                    {coloredPlayerName(
                      match,
                      game.currentPlayer,
                    )}
                    {' to move'}
                  </strong>

                  <p>
                    Round {match.roundNumber}
                    {' · Move '}
                    {game.moveNumber + 1}
                  </p>
                </div>
              </>
            )}
          </div>

          <section className="panel game-options" aria-label="Game display and pause controls">
            <div className="game-display-options">
              <label className="display-option">
                <input
                  type="checkbox"
                  checked={moveAssistance}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setDisplayPreferences((previous) => ({
                      ...previous, moveAssistance: checked,
                    }));
                  }}
                />
                Move assistance
              </label>
              <label className="display-option">
                <input
                  type="checkbox"
                  checked={showTurnTime}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setDisplayPreferences((previous) => ({
                      ...previous, showTurnTime: checked,
                    }));
                  }}
                />
                Show turn time
              </label>
            </div>
            <button
              className="session-button pause-control"
              type="button"
              disabled={liveMatch.status !== 'PLAYING' || replaying}
              onClick={handleTogglePause}
            >
              {session.manuallyPaused ? 'Resume' : 'Pause'}
            </button>
          </section>

          <div className={`session-controls-layout${showTurnTime ? '' : ' turn-time-hidden'}`}>
            {showTurnTime && (
              <TurnTimingPanel
                session={session}
                match={liveMatch}
                roundTiming={roundTiming}
                matchTiming={matchTiming}
              />
            )}

            <HistoryControls
              session={session}
              onNavigate={handleNavigate}
              onReplay={handleReplay}
              onExitReplay={handleExitReplay}
              onContinue={handleContinue}
            />
          </div>

          {!replaying && (
            <MatchResultPanel
              match={match}
              onNextRound={handleNextRound}
              onRestart={restart}
            />
          )}

          {moveError && <div className="error-message" role="alert">{moveError}</div>}

          <div className="board-frame">
            <div
              className={[
                'board',
                boardLocked ? 'board-finished' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="group"
              aria-label="Keizár game board"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  clearSelection();
                }
              }}
            >
              {game.board.flat().map((cell) => {
                const legalTarget =
                  legalMoves.some((position) =>
                    samePosition(
                      position,
                      cell.position,
                    ),
                  );

                return (
                  <BoardSquare
                    key={cell.tile.id}
                    cell={cell}
                    selected={samePosition(
                      selectedPosition,
                      cell.position,
                    )}
                    legalTarget={legalTarget}
                    captureTarget={
                      legalTarget &&
                      cell.piece !== null
                    }
                    selectable={
                      !boardLocked &&
                      cell.piece?.color ===
                        game.currentPlayer
                    }
                    disabled={boardLocked}
                    onClick={handleSquareClick}
                  />
                );
              })}
            </div>
          </div>

          <div className="board-legend">
            <span>
              <i className="legend-selected" />
              Selected
            </span>

            {moveAssistance && (
              <>
                <span>
                  <i className="legend-move" />
                  Legal move
                </span>
                <span>
                  <i className="legend-capture" />
                  Capture
                </span>
              </>
            )}
          </div>

          <section className="panel tile-legend">
            <h2>Movement symbols</h2>

            <div className="symbol-list">
              {(
                Object.keys(tileSymbols) as TileType[]
              ).map((type) => (
                <div
                  className="symbol-item"
                  key={type}
                >
                  <span>{tileSymbols[type]}</span>

                  <small>
                    {movementName(type)}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </section>

        <aside className="sidebar">
          <section className="panel">
            <h2>Players</h2>

            <div className="players">
              {PLAYER_IDS.map((playerId) => (
                <PlayerPanel
                  key={playerId}
                  playerId={playerId}
                  match={match}
                />
              ))}
            </div>
          </section>

          <KeizarPanel match={match} />

          <section className="panel">
            <h2>Selected piece</h2>

            {selectedCell?.piece &&
            selectedPosition ? (
              <>
                <div className="detail-row">
                  <span>Position</span>

                  <strong>
                    {coordinate(selectedPosition)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Player</span>

                  <strong>
                    {coloredPlayerName(
                      match,
                      selectedCell.piece.color,
                    )}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Tile color</span>

                  <strong>
                    {selectedCell.tile.color}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Movement</span>

                  <strong>
                    {movementName(
                      selectedCell.tile.type,
                    )}
                  </strong>
                </div>

                {moveAssistance && (
                  <>
                    <div className="detail-row">
                      <span>Legal moves</span>

                      <strong className="green-text">
                        {legalMoves.length}
                      </strong>
                    </div>

                    <div className="detail-row">
                      <span>Possible captures</span>

                      <strong className="red-text">
                        {captureCount}
                      </strong>
                    </div>

                    <div className="move-chips">
                      {legalMoves.map((position) => {
                        const capture =
                          game.board[position.row][
                            position.col
                          ].piece !== null;

                        return (
                          <span
                            key={coordinate(position)}
                            className={[
                              'move-chip',
                              capture
                                ? 'capture-chip'
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            {coordinate(position)}
                          </span>
                        );
                      })}
                    </div>

                    {legalMoves.length === 0 && (
                      <p className="muted">
                        This piece has no legal moves.
                      </p>
                    )}
                  </>
                )}

                <button
                  type="button"
                  className="secondary-button clear-button"
                  onClick={clearSelection}
                >
                  Clear selection
                </button>
              </>
            ) : (
              <p className="muted">
                {replaying
                  ? 'Read-only replay.'
                  : session.manuallyPaused && !roundFinished
                    ? 'Resume the game to move.'
                    : matchFinished
                      ? 'The match has finished.'
                      : roundFinished
                    ? 'The round has finished.'
                    : `Select a ${colorName(
                        game.currentPlayer,
                      ).toLowerCase()} piece.`}
              </p>
            )}
          </section>

          <MoveHistory
            history={session.history}
            historyRound={historyRound}
            replay={session.replay}
            onRoundChange={handleHistoryRound}
            onReplay={handleReplay}
          />

          <TimingPanel
            round={liveMatch.roundNumber}
            roundTiming={roundTiming}
            matchTiming={matchTiming}
            replaying={replaying}
          />

          <section className="panel">
            <h2>Match information</h2>

            <div className="detail-row">
              <span>Seed</span>
              <strong>{match.seed}</strong>
            </div>

            <div className="detail-row">
              <span>Current round</span>

              <strong>
                {match.roundNumber} / 2
              </strong>
            </div>

            <div className="detail-row">
              <span>Completed moves</span>

              <strong>
                {game.moveNumber}
              </strong>
            </div>

            <div className="detail-row">
              <span>Status</span>

              <strong>
                {replaying
                  ? 'Replay'
                  : matchFinished
                    ? 'Finished'
                    : roundFinished
                      ? 'Between rounds'
                      : session.manuallyPaused ? 'Paused' : 'Playing'}
              </strong>
            </div>

          </section>
        </aside>
      </div>

      <footer className="app-footer">
        Keizár Digital · v0.5 · Development build
      </footer>
    </main>
  );
}

export default App;
