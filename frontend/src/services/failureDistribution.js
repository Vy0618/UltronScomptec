export const FAILURE_LABELS = {
  alarm: "Alarme acionado",
  emergency: "Emergência acionada",
  door_emergency: "Porta aberta com emergência",
  activity_conflict: "Ativo e inativo simultâneos",
};

export function classifyFailure(raw = {}) {
  const states = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key.toLowerCase(), value]));
  const emergency = states.emergencia === true || states.emergency === true;
  if (emergency && states.porta_aberta === true) return "door_emergency";
  if (emergency) return "emergency";
  if (states.alarme === true || states.alarm === true) return "alarm";
  if (states.ativo === true && states.inativo === true) return "activity_conflict";
  return null;
}

export function summarizeFailures(readings, days, asOf) {
  const end = Date.parse(asOf);
  const start = end - days * 86400000;
  const seen = new Set();
  const counts = new Map();
  const ordered = readings.filter((row) => Date.parse(row.timestamp) >= start && Date.parse(row.timestamp) <= end)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  for (const row of ordered) {
    const id = row.extra_signals?.simulated_failure?.occurrence_id;
    const type = classifyFailure(row.states);
    if (!type || typeof id !== "string" || !id || seen.has(id)) continue;
    seen.add(id);
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  return {
    total: seen.size,
    simulated: true,
    days,
    items: [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).map(([type, count]) => ({
      type, label: FAILURE_LABELS[type], count, percent: count * 100 / seen.size,
    })),
  };
}
