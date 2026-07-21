// Signs/verifies the OAuth `state` param so meta-oauth-callback (which Meta
// calls directly via browser redirect, with no Supabase auth header) can
// trust which workspace initiated the flow without a server-side session.
async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function signState(secret: string, workspaceId: string): Promise<string> {
  const payload = btoa(JSON.stringify({ workspaceId, exp: Date.now() + 10 * 60 * 1000 }));
  const signature = await hmac(secret, payload);
  return `${payload}.${signature}`;
}

export async function verifyState(secret: string, state: string): Promise<string> {
  const [payload, signature] = state.split('.');
  if (!payload || !signature) throw new Error('Malformed state');

  const expected = await hmac(secret, payload);
  if (expected !== signature) throw new Error('Invalid state signature');

  const { workspaceId, exp } = JSON.parse(atob(payload));
  if (Date.now() > exp) throw new Error('OAuth state expired, please retry');
  return workspaceId;
}
