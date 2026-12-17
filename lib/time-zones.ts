export type TimeZoneGroup = { region: string; zones: { value: string; label: string }[] };

// The zone an account is given, or nothing if the answer is not an IANA zone.
// The same check runs wherever this is called, the server and the browser.
export function confirmedTimeZone(timeZone: string): string | undefined {
  try {
    const confirmed = new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone;
    // Intl also accepts fixed offsets. The account contract requires an IANA zone.
    return timeZone.startsWith("+") || timeZone.startsWith("-") ? undefined : confirmed;
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

// The zones the invite form offers. Build this on the server and hand it to the
// form: the server's own zone data is what checks the answer, and a browser's
// list can differ from it.
export function timeZoneGroups(ids: readonly string[] = Intl.supportedValuesOf("timeZone")): TimeZoneGroup[] {
  const regions = new Map<string, TimeZoneGroup["zones"]>();
  const universal = new Set(["UTC"]); // UTC leads the list, whether or not the runtime names it.
  for (const value of new Set(ids)) {
    const cut = value.indexOf("/");
    if (cut < 0) {
      universal.add(value);
      continue;
    }
    const region = value.slice(0, cut);
    const label = value.slice(cut + 1).replaceAll("_", " ").replaceAll("/", " / ");
    regions.set(region, [...(regions.get(region) ?? []), { value, label }]);
  }
  return [
    { region: "Universal", zones: [...universal].map((value) => ({ value, label: value })) },
    ...[...regions].sort(([a], [b]) => (a < b ? -1 : 1)).map(([region, zones]) => ({
      region,
      zones: zones.sort((a, b) => a.label.localeCompare(b.label, "en")),
    })),
  ];
}

export function offers(groups: TimeZoneGroup[], value: string): boolean {
  return groups.some((group) => group.zones.some((zone) => zone.value === value));
}

// A browser can name its zone differently from the server's list (Asia/Kolkata
// for Asia/Calcutta). Offer that name as well, so the form can start on it.
export function withDeviceZone(groups: TimeZoneGroup[], device: string): TimeZoneGroup[] {
  if (!device || device === "Etc/Unknown" || !confirmedTimeZone(device)) return groups;
  if (offers(groups, device)) return groups;
  return [{ region: "This device", zones: [{ value: device, label: device }] }, ...groups];
}
