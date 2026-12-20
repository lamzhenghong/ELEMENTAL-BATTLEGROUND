// Repeated fractional frame steps can leave a positive residue at expiry.
export const COMBAT_TIME_EPSILON = 1e-9;
export const remainingCombatTime = (value: number) => value <= COMBAT_TIME_EPSILON ? 0 : value;

export const DODGE_WINDOW_FRAMES = 12;
const DASH_GLIDE_FRAMES = 9; // 150 ms at 60 combat frames per second.

export const advanceDodgeWindow = (window: number, elapsed: number) => {
  const glideLeft = remainingCombatTime(window - (DODGE_WINDOW_FRAMES - DASH_GLIDE_FRAMES));
  return {
    glideFrames: Math.min(glideLeft, elapsed),
    gliding: remainingCombatTime(glideLeft - elapsed) > 0,
    remaining: remainingCombatTime(window - elapsed),
  };
};

// Frozen Tomb rolls once per nominal combat frame, not once per redraw.
export const advanceFieldExposure = (remainder: number, elapsed: number) => {
  const total = remainder + elapsed;
  const checks = Math.floor(total + COMBAT_TIME_EPSILON);
  return { checks, remainder: remainingCombatTime(total - checks) };
};

// The cap only decides when to render. Simulation time starts at the last
// actual update, not the preceding (possibly earlier) 60 Hz deadline.
export const createCombatFrameClock = (startMs: number) => {
  let origin = startMs;
  let slot = 0;
  let lastUpdate = startMs;
  return (now: number, limit: '60' | 'none') => {
    if (now <= lastUpdate) return 0;
    if (limit === '60') {
      const due = Math.floor((now - origin) * 60 / 1000 + COMBAT_TIME_EPSILON);
      if (due <= slot) return 0;
      slot = due;
    } else {
      origin = now;
      slot = 0;
    }
    const delta = now - lastUpdate;
    lastUpdate = now;
    return delta;
  };
};

// Countdown ticks occur at interval multiples in [remaining, previous), including zero.
export const countCombatTicks = (previous: number, remaining: number, interval: number) => {
  if (interval <= 0 || previous <= remaining) return 0;
  const ticksLeft = (time: number) => Math.ceil((Math.max(0, time) - COMBAT_TIME_EPSILON) / interval);
  return ticksLeft(previous) - ticksLeft(remaining);
};
