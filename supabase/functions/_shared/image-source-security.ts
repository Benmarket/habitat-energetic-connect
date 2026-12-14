export function isOwnedMediaImageSource(rawUrl: unknown, supabaseUrl: string): rawUrl is string {
  if (typeof rawUrl !== 'string' || !supabaseUrl) return false;
  try {
    const source = new URL(rawUrl);
    const backend = new URL(supabaseUrl);
    return source.protocol === 'https:'
      && source.origin === backend.origin
      && source.username === ''
      && source.password === ''
      && source.pathname.startsWith('/storage/v1/object/public/media/');
  } catch {
    return false;
  }
}
