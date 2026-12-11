export function secondsLeft(timer, now = Date.now()) {
  return timer.deadline
    ? Math.max(
        0,
        Math.min(timer.base, Math.ceil((timer.deadline - now) / 1000)),
      )
    : timer.remaining;
}

export function startRest(seconds, now = Date.now()) {
  return { base: seconds, remaining: seconds, deadline: now + seconds * 1000 };
}
