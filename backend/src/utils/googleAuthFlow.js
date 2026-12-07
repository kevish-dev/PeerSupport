export function normalizeGoogleAuthFlow(mode, role) {
  return {
    mode: mode === 'register' ? 'register' : 'login',
    role: role === 'MENTOR' ? 'MENTOR' : 'MENTEE',
  };
}

export function readGoogleAuthFlow(state) {
  if (typeof state === 'string' && state.length <= 256) {
    try {
      const flow = JSON.parse(Buffer.from(state, 'base64').toString('utf8'));
      return normalizeGoogleAuthFlow(flow?.mode, flow?.role);
    } catch {
      // Old or invalid state can only fall back to sign-in.
    }
  }
  return normalizeGoogleAuthFlow();
}

export function googleAuthFailureUrl(state, error) {
  const flow = readGoogleAuthFlow(state);
  const url = new URL('/auth', process.env.FRONTEND_URL || 'http://localhost:3000');
  if (error === 'account_not_found') flow.mode = 'register';
  if (error === 'email_exists') flow.mode = 'login';
  url.searchParams.set('mode', flow.mode);
  if (flow.mode === 'register') url.searchParams.set('role', flow.role);
  url.searchParams.set('error', error);
  return url.toString();
}
