export function startOfMonthUtc(d: Date = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function currentMonthRange(): { start: Date; end: Date } {
  const now = new Date();
  return { start: startOfMonthUtc(now), end: now };
}
