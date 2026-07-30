export type DenyRule = {
  readonly raw: string;
  readonly normalized: string;
  readonly family: string;
};

export type RuleMatch = {
  readonly rule: DenyRule;
  readonly declared: string;
  readonly reason: string;
};

const FAMILY_PATTERN = /^([A-Za-z0-9.+-]+)/;

export function normalizeLicense(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "-");
}

export function familyOf(value: string): string {
  const match = FAMILY_PATTERN.exec(value.trim());
  if (match === null) {
    return "";
  }
  return match[1].toLowerCase();
}

export function parseDenyList(entries: readonly string[]): DenyRule[] {
  const rules: DenyRule[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const raw = entry.trim();
    if (raw.length === 0) {
      continue;
    }
    const normalized = normalizeLicense(raw);
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    rules.push({ raw, normalized, family: familyOf(raw) });
  }
  return rules;
}

export function matchDeclared(declared: string, rules: readonly DenyRule[]): RuleMatch | null {
  const normalized = normalizeLicense(declared);
  if (normalized.length === 0) {
    return null;
  }
  for (const rule of rules) {
    if (normalized === rule.normalized) {
      return { rule, declared, reason: "exact match on " + rule.raw };
    }
    if (normalized.startsWith(rule.normalized + "-") || normalized.startsWith(rule.normalized + "+")) {
      return { rule, declared, reason: "versioned variant of " + rule.raw };
    }
    if (rule.family.length > 2 && familyOf(declared) === rule.family) {
      return { rule, declared, reason: "same license family as " + rule.raw };
    }
  }
  return null;
}
