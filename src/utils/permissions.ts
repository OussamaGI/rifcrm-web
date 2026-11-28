/** Mirrors the server's permission matching ("res:action", "res:*", "*"). */
export function hasPermission(granted: readonly string[] | undefined, required: string): boolean {
  if (!granted) return false;
  if (granted.includes('*') || granted.includes(required)) return true;
  const [resource] = required.split(':');
  return granted.includes(`${resource}:*`);
}
