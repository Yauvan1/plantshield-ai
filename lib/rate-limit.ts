const windows = new Map<string, { count: number; resetAt: number }>();

/** Best-effort per-runtime guard. Use a shared store for strict multi-instance quotas. */
export function allowRequest(request: Request, bucket: string, maximum = 10) {
  const forwarded = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const key = `${bucket}:${forwarded}`;
  const now = Date.now();
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + 60_000 });
    if (windows.size > 5_000) for (const [entry, value] of windows) if (value.resetAt <= now) windows.delete(entry);
    return true;
  }
  if (current.count >= maximum) return false;
  current.count += 1;
  return true;
}
