export function validateGoal(goal: string): string {
  const trimmed = goal.trim();
  if (trimmed.length < 10) throw new Error("Describe what Nexora should do in at least 10 characters.");
  if (trimmed.length > 5000) throw new Error("Keep the test goal within 5,000 characters.");
  return trimmed;
}

export function validateTarget(raw: string): string {
  let target: URL;
  try { target = new URL(raw.trim()); }
  catch { throw new Error("Enter a complete website URL, such as https://example.com."); }
  if (!["https:", "http:"].includes(target.protocol)) throw new Error("Only HTTP and HTTPS websites are supported.");
  if (target.username || target.password) throw new Error("Do not put credentials in the URL. Use the Credentials page instead.");
  return target.toString();
}

export function effortSteps(effort: string): number {
  return effort === "low" ? 10 : effort === "high" ? 30 : 20;
}
