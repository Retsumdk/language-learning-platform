const HONORIFIC = /^(mr|mrs|ms|miss|dr|prof)\.?\s+/i;

/** "dana" -> "Dana"; keeps names that already carry their own capitalisation. */
export function displayName(raw: string): string {
  const trimmed = raw.trim().replace(HONORIFIC, "");
  if (!trimmed) return "there";
  return trimmed
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Greeting lines are user-derived strings: "Good to see you, Dana." never "Good to see you, dana." */
export function greeting(firstName: string, hour: number): string {
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${displayName(firstName)}.`;
}
