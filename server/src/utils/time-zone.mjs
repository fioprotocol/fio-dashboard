const TIME_ZONE_FORMAT = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/;

const knownTimeZones = new Set();

// Checks that the value is an IANA time zone name
export const isValidTimeZone = timeZone => {
  if (knownTimeZones.has(timeZone)) return true;
  if (typeof timeZone !== 'string' || !TIME_ZONE_FORMAT.test(timeZone)) return false;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch (error) {
    return false;
  }

  knownTimeZones.add(timeZone);

  return true;
};
