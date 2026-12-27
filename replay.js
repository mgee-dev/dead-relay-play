// Build an index once. A seek reads an indexed snapshot without replaying
// animations, running game logic or touching the stored record.
export const replaySpeeds = [0.5, 1, 2, 4];

export function buildReplay(record) {
  const initial = {
    event: null,
    round: record.events[0].round,
    turn: record.events[0].turn,
    actor: record.events[0].actor,
    power: [...record.initialPower],
    shields: [false, false],
    combo: [],
    mult: 1,
    inverted: false,
    skip: false,
    winner: null,
    total: record.events[0].total,
    surges: record.events[0].surges,
  };
  const frames = [initial];
  const rounds = [0];
  const actions = [];
  for (const event of record.events) {
    const last = frames.at(-1);
    const frame = {
      ...last,
      event,
      actor: event.next ?? event.actor,
      round: event.round,
      turn: event.turn,
      power: [...event.power],
      shields: [...last.shields],
    };
    if (event.kind === "round" || event.kind === "turn") {
      frame.combo = [];
      frame.mult = 1;
      frame.inverted = false;
      frame.skip = false;
      if (event.kind === "round") {
        frame.total = event.total;
        frame.surges = event.surges;
        rounds.push(frames.length);
      }
    } else if (event.kind === "item") {
      frame.combo = [...last.combo, event.item];
      if (event.item === "Equilibrium" || event.item === "Generator") {
        frame.total = event.total;
        frame.surges = event.surges;
      }
      if (event.item === "Discard") {
        frame.total--;
        frame.surges -= Number(event.discarded);
      }
      if (event.item === "Shield") frame.shields[event.actor] = true;
      if (event.item === "Jammer") frame.skip = true;
      if (event.item === "Amplifier") frame.mult = 2;
      if (event.item === "Inverter") frame.inverted = true;
      actions.push(frames.length);
    } else if (event.kind === "pulse") {
      frame.total--;
      frame.surges -= Number(event.surge !== last.inverted);
      if (event.blocked) frame.shields[event.target] = false;
      frame.mult = 1;
      frame.inverted = false;
      frame.skip = false;
      actions.push(frames.length);
    } else if (event.kind === "end") {
      frame.winner = record.winner;
      frame.mult = 1;
      frame.inverted = false;
      frame.skip = false;
    }
    frames.push(frame);
  }
  return { frames, rounds, actions };
}

export function replaySeats(record, frame, view) {
  return [view, 1 - view].map((id) => ({
    id,
    name: record.players[id],
    near: id === view,
    power: frame.power[id],
    shield: frame.shields[id],
    active: frame.winner === null && frame.actor === id,
  }));
}

// The presentation can commit at impact or after an item animation. Cancelling
// before that point leaves the last committed snapshot on screen.
export function replayController(track, { paint, animate, error = () => {} }) {
  const last = track.frames.length - 1;
  let index = 0;
  let playing = false;
  let speed = 1;
  let current;
  let disposed = false;

  function show() {
    paint(track.frames[index], { index, last, playing, speed });
  }
  function invalidate() {
    const previous = current;
    current = undefined;
    previous?.abort();
  }
  function run() {
    const task = new AbortController();
    current = task;
    queueMicrotask(async () => {
      if (current !== task) return;
      const to = index + 1;
      const arrive = () => {
        if (current !== task || index === to) return;
        index = to;
        show();
      };
      try {
        await animate(track.frames[to], speed, task.signal, arrive);
      } catch (reason) {
        if (current === task) {
          pause();
          error(reason);
        }
        return;
      }
      if (current !== task) return;
      arrive();
      if (index < last) run();
      else pause();
    });
  }
  function pause() {
    if (disposed) return;
    playing = false;
    invalidate();
    show();
  }
  function seek(target) {
    if (disposed || !Number.isInteger(target)) return;
    playing = false;
    invalidate();
    index = Math.min(last, Math.max(0, target));
    show();
  }
  function play() {
    if (disposed || playing || last === 0) return;
    if (index === last) index = 0;
    playing = true;
    show();
    run();
  }
  return {
    show,
    get index() {
      return index;
    },
    get playing() {
      return playing;
    },
    play,
    pause,
    seek,
    restart() {
      seek(0);
      play();
    },
    step(direction, byRound = false) {
      if (byRound) {
        const round = track.frames[index].round;
        const target =
          direction < 0
            ? track.rounds.findLast((step) => track.frames[step].round < round)
            : track.rounds.find((step) => track.frames[step].round > round);
        if (target !== undefined) seek(target);
      } else if (direction < 0)
        seek(track.actions.findLast((step) => step < index) ?? 0);
      else seek(track.actions.find((step) => step > index) ?? last);
    },
    setSpeed(value) {
      if (disposed || !replaySpeeds.includes(value) || value === speed) return;
      speed = value;
      if (playing) {
        invalidate();
        if (index < last) run();
        else playing = false;
      }
      show();
    },
    dispose() {
      disposed = true;
      playing = false;
      invalidate();
    },
  };
}
