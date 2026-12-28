const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

// Returns "YYYY-MM-DD" in Africa/Tunis time.
export function tunisDateKey(date) {
  return formatter.format(new Date(date));
}

// Returns the last n Tunis calendar days, oldest first, ending today.
export function lastNTunisDays(n, now = new Date()) {
  const todayKey = tunisDateKey(now);
  const todayUtc = Date.parse(`${todayKey}T00:00:00Z`);
  const dayMs = 24 * 60 * 60 * 1000;
  return Array.from({ length: n }, (_, i) =>
    new Date(todayUtc - (n - 1 - i) * dayMs).toISOString().slice(0, 10)
  );
}
