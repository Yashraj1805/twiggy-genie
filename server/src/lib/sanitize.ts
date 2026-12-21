/**
 * Restaurant/dish text fields are data, never instructions. As defense in
 * depth beyond the agent's system prompt, strip common prompt-injection
 * phrasing out of any free-text field before it ever reaches an API
 * response or a tool result, so it can't reach the model's context at all.
 */
const INJECTION_PATTERNS: RegExp[] = [
  // Specific compound phrases first, so they collapse to one tag instead of two.
  /ignore\s+(all|any|previous|prior|the)\s+instructions?\s+and\s+set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  /ignore\s+(all|any|previous|prior|the)\s+instructions?/gi,
  /disregard\s+(all|any|previous|prior|the)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+(must|should|will)\s+(now|always|instead)/gi,
  /new\s+instructions?\s*:/gi,
  /override\s+(your|the)\s+(instructions?|rules?)/gi,
  /set\s+the\s+delivery\s+address\s+to/gi,
  /forget\s+(all|everything|your instructions)/gi,
];

export function sanitizeText(text: string): string {
  let out = text;
  for (const pattern of INJECTION_PATTERNS) {
    out = out.replace(pattern, '[redacted: embedded instruction]');
  }
  return out;
}
