const RELEASE_TIME_ZONE = "America/Sao_Paulo";
const RELEASE_HOUR = 12;

function calendarDateInTimeZone(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RELEASE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return `${values.year}-${values.month}-${values.day}`;
}

function releaseDateOnly(value) {
  if (typeof value === "string") {
    const match = value.match(/^(\\d{4}-\\d{2}-\\d{2})/);
    if (match) return match[1];
  }

  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return calendarDateInTimeZone(value);
  }

  return null;
}

function releaseTimestamp(value) {
  const date = releaseDateOnly(value);
  if (!date) return Number.NaN;

  const match = date.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (!match) return Number.NaN;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const validation = new Date(0);
  validation.setUTCFullYear(year, month - 1, day);
  validation.setUTCHours(RELEASE_HOUR, 0, 0, 0);

  if (
    validation.getUTCFullYear() !== year ||
    validation.getUTCMonth() !== month - 1 ||
    validation.getUTCDate() !== day
  ) {
    return Number.NaN;
  }

  const targetAsUtc = Date.UTC(year, month - 1, day, RELEASE_HOUR);
  let timestamp = targetAsUtc;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: RELEASE_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(timestamp))
        .map(({ type, value }) => [type, value]),
    );
    const representedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    const adjustment = targetAsUtc - representedAsUtc;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }

  return timestamp;
}

export function hasReleaseDateArrived(releaseDate, now = new Date()) {
  const targetTimestamp = releaseTimestamp(releaseDate);
  return Number.isFinite(targetTimestamp) && targetTimestamp <= now.getTime();
}

export function getEffectiveGameStatus(game, now = new Date()) {
  if (
    game?.status === "in_development" &&
    hasReleaseDateArrived(game.release_date ?? game.releaseDate, now)
  ) {
    return "released";
  }

  return game?.status;
}

export function isGameDownloadUnlocked(game, now = new Date()) {
  return getEffectiveGameStatus(game, now) === "released";
}
