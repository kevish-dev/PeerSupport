const hosts = new Set(['https://us.i.posthog.com', 'https://eu.i.posthog.com']);

export function postHogConfig() {
  const token = process.env.POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.POSTHOG_HOST?.trim().replace(/\/$/, '') || 'https://us.i.posthog.com';
  return token && hosts.has(host) ? { token, host } : null;
}

export async function sendPostHogBatch({ token, host }, events) {
  const response = await fetch(`${host}/batch/`, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      api_key: token,
      batch: events.map((event) => ({
        ...event,
        properties: {
          ...event.properties,
          $process_person_profile: false,
          $geoip_disable: true,
        },
      })),
    }),
  });
  if (response.body) await response.body.cancel().catch(() => {});
  return response.ok;
}
