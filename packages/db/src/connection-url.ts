// node-postgres currently gives non-libpq sslmode=require full certificate and
// hostname verification. Make that behavior explicit before the driver changes.
export function databaseConnectionUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { return value; }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') return value;
  const modes = url.searchParams.getAll('sslmode');
  const compatibility = url.searchParams.getAll('uselibpqcompat');
  if (modes.length !== 1 || modes[0] !== 'require' || compatibility.includes('true')) return value;
  url.searchParams.set('sslmode', 'verify-full');
  return url.href;
}
