const apiHosts = new Set(['https://us.posthog.com', 'https://eu.posthog.com']);
const dashboardTag = 'peersupport-observability';

const property = (key, value, operator = 'exact') => ({ key, value, operator, type: 'event' });
const event = (name, label, properties = []) => ({ kind: 'EventsNode', event: name, custom_name: label, properties });
const insight = (name, description, query) => ({ name, description, query });
const dateRange = { date_from: '-30d' };

function funnel(series, days) {
  return {
    kind: 'InsightVizNode',
    source: { kind: 'FunnelsQuery', series, dateRange, funnelsFilter: { funnelWindowInterval: days, funnelWindowIntervalUnit: 'day' } },
  };
}

function trend(series, breakdown, display = 'ActionsLineGraph') {
  return {
    kind: 'InsightVizNode',
    source: {
      kind: 'TrendsQuery', series, dateRange, interval: 'day', trendsFilter: { display },
      ...(breakdown && { breakdownFilter: { breakdown, breakdown_type: 'event' } }),
    },
  };
}

function table(query) {
  return {
    kind: 'DataVisualizationNode', display: 'ActionsTable',
    source: { kind: 'HogQLQuery', query },
  };
}

const mentorStages = [
  event('mentor_signup_completed', 'Signed up'),
  event('mentor_onboarding_started', 'Opened onboarding'),
  ...[['basic_info', 'Basic information'], ['education', 'Education'], ['professional_background', 'Professional background']]
    .map(([step, label]) => event('mentor_onboarding_step_completed', label, [property('step', [step])])),
  event('mentor_application_submitted', 'Application submitted'),
];
const menteeStages = [
  event('mentee_signup_completed', 'Signed up'),
  event('mentee_onboarding_started', 'Opened onboarding'),
  event('mentee_profile_completed', 'Profile saved'),
];

export const dashboards = [
  {
    name: 'PeerSupport · Mentor onboarding',
    description: 'Signup, form drop-off, review and booking readiness.',
    insights: [
      insight('Signup to application', 'Find the mentor form step with the largest drop-off within 14 days of signup.', funnel(mentorStages, 14)),
      insight('Application to booking readiness', 'Follow submitted applications through approval and booking setup within 30 days.', funnel([
        mentorStages.at(-1), event('mentor_application_approved', 'Approved'), event('mentor_booking_setup_ready', 'Booking setup ready'),
      ], 30)),
      insight('Mentor form blockers', 'Validation and submission failures by form step. Repeats are deduplicated per mentor, step and 5-minute window.', trend([
        event('mentor_onboarding_validation_failed', 'Validation'), event('mentor_onboarding_submission_failed', 'Submission'),
      ], 'step', 'ActionsBarValue')),
      insight('Mentor application outcomes', 'Review activity, including automatic and manual approvals.', trend([
        event('mentor_application_approved', 'Automatic approval', [property('method', ['automatic'])]),
        event('mentor_application_approved', 'Manual approval', [property('method', ['manual'])]),
        event('mentor_application_rejected', 'Rejected'), event('mentor_application_resubmitted', 'Resubmitted'),
      ])),
      insight('Verification call outcomes', 'See scheduling, completion and no-shows.', trend([
        event('mentor_verification_call_updated', 'Status changes'),
      ], 'status')),
    ],
  },
  {
    name: 'PeerSupport · Mentee onboarding',
    description: 'Signup, onboarding drop-off and profile setup blockers.',
    insights: [
      insight('Signup to mentee profile', 'Follow first-time mentees through profile creation within 7 days of signup.', funnel(menteeStages, 7)),
      insight('Mentee form validation blockers', 'Validation failures by form section.', trend([
        event('mentee_onboarding_validation_failed', 'Validation'),
      ], 'step', 'ActionsBarValue')),
      insight('Mentee profile submissions', 'Compare saved profiles and failed submission windows over time.', trend([
        menteeStages.at(-1), event('mentee_onboarding_submission_failed', 'Submission failure'),
      ])),
      insight('Mentee signup methods', 'Compare email, Google, invitation and role selection as routes into onboarding.', trend([
        menteeStages[0],
      ], 'method')),
    ],
  },
  {
    name: 'PeerSupport · Critical journeys',
    description: 'User-facing failures and latency across onboarding, discovery, bookings, profile, payouts and live sessions.',
    insights: [
      insight('Friction by screen and action', 'Past 7 days. Shows errors and blocked actions, with a count of failures linked to a replay session.', table(`
        SELECT properties.journey AS journey, properties.action AS action, properties.outcome AS outcome,
               count() AS events, countIf(notEmpty(toString(coalesce(properties.$session_id, '')))) AS replay_session_links
        FROM events WHERE event = 'platform_journey_action' AND timestamp >= now() - INTERVAL 7 DAY
          AND properties.outcome != 'success'
        GROUP BY journey, action, outcome ORDER BY events DESC LIMIT 60`)),
      insight('Action latency by screen', 'Past 7 days. p50 and p95 are in milliseconds. Shows the number of observed actions next to each percentile.', table(`
        SELECT properties.journey AS journey, properties.action AS action, count() AS samples,
               round(quantile(0.5)(toFloat(properties.duration_ms)), 1) AS p50_ms,
               round(quantile(0.95)(toFloat(properties.duration_ms)), 1) AS p95_ms
        FROM events WHERE event = 'platform_journey_action' AND timestamp >= now() - INTERVAL 7 DAY
          AND properties.outcome = 'success' AND properties.duration_ms IS NOT NULL
        GROUP BY journey, action ORDER BY p95_ms DESC LIMIT 40`)),
      insight('Booking, payout and meeting activity', 'Shows observed successful checkout creation, payment confirmations, payout requests, and meeting joins.', trend([
        event('platform_journey_action', 'Checkout created', [property('action', ['booking_create']), property('outcome', ['success'])]),
        event('platform_journey_action', 'Payment confirmation seen', [property('action', ['payment_confirmed']), property('outcome', ['success'])]),
        event('platform_journey_action', 'Payout requested', [property('action', ['payout_request']), property('outcome', ['success'])]),
        event('platform_journey_action', 'Meeting joined', [property('action', ['meeting_join']), property('outcome', ['success'])]),
      ])),
    ],
  },
  {
    name: 'PeerSupport · Platform performance',
    description: 'Page experience, slow API routes and errors that can be correlated with Grafana Loki.',
    insights: [
      insight('Core Web Vitals by surface and viewport', 'Past 7 days. CLS is unitless. The other metrics are in milliseconds. Viewport size distinguishes mobile from desktop.', table(`
        SELECT properties.surface AS surface, properties.device AS viewport, properties.metric AS metric,
               round(quantile(0.75)(toFloat64(properties.value)), 3) AS p75, count() AS samples
        FROM events WHERE event = 'platform_web_vital' AND timestamp >= now() - INTERVAL 7 DAY
        GROUP BY surface, viewport, metric ORDER BY surface, viewport, metric LIMIT 150`)),
      insight('Slow API routes', 'Past 7 days. p50 and p95 in milliseconds from a 10% sample of successful requests. A route needs five samples to rank.', table(`
        SELECT properties.method AS method, properties.route AS route, count() AS samples,
               round(quantile(0.5)(toFloat64(properties.duration_ms))) AS p50_ms,
               round(quantile(0.95)(toFloat64(properties.duration_ms))) AS p95_ms
        FROM events WHERE event = 'platform_api_request' AND timestamp >= now() - INTERVAL 7 DAY
          AND toInt64(properties.status) >= 200 AND toInt64(properties.status) < 300
        GROUP BY method, route HAVING count() >= 5 ORDER BY p95_ms DESC LIMIT 25`)),
      insight('API 5xx by route', 'Server failures accepted by the telemetry buffer, broken down by API route.', trend([
        event('platform_api_request', '5xx', [property('status', 499, 'gt')]),
      ], 'route')),
      insight('Mentor and mentee browser errors', 'Categorized frontend failures reported from authenticated journeys.', trend([
        event('platform_browser_error', 'Mentor', [property('audience', ['mentor'])]),
        event('platform_browser_error', 'Mentee', [property('audience', ['mentee'])]),
      ], 'category', 'ActionsBarValue')),
      insight('Recent API failures', 'Past 24 hours. Look up request_id in Grafana Loki to correlate a failure. 4xx events are sampled at 10%.', table(`
        SELECT timestamp, properties.request_id AS request_id, properties.method AS method,
               properties.route AS route, properties.status AS http_status, properties.category AS category,
               properties.audience AS audience, properties.duration_ms AS duration_ms
        FROM events WHERE event = 'platform_api_request' AND timestamp >= now() - INTERVAL 1 DAY
          AND toInt64(properties.status) >= 400
        ORDER BY timestamp DESC LIMIT 50`)),
    ],
  },
];

export async function setupDashboards({ host, projectId, apiKey }) {
  if (!apiHosts.has(host) || !/^\d+$/.test(projectId || '') || !apiKey) {
    throw new Error('Set POSTHOG_API_HOST, POSTHOG_PROJECT_ID and a scoped POSTHOG_PERSONAL_API_KEY.');
  }
  const root = `${host}/api/projects/${projectId}/`;
  async function request(url, method, body) {
    const response = await fetch(url, {
      method, signal: AbortSignal.timeout(20_000), redirect: 'error',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      if (response.body) await response.body.cancel().catch(() => {});
      throw new Error(`${method} ${new URL(url).pathname} failed with HTTP ${response.status}.`);
    }
    return response.json();
  }

  async function list(resource) {
    const results = [];
    const collection = `${root}${resource}/`;
    let url = `${collection}?limit=100`;
    while (url) {
      if (new URL(url).origin + new URL(url).pathname !== collection) throw new Error('Unexpected pagination URL.');
      const page = await request(url, 'GET');
      results.push(...page.results);
      url = page.next && new URL(page.next, collection).href;
    }
    return results;
  }

  const existingDashboards = await list('dashboards');
  const existingInsights = await list('insights');
  const installed = [];
  for (const { name, description, insights } of dashboards) {
    const current = existingDashboards.find((item) => !item.deleted && item.name === name);
    if (current && !current.tags?.includes(dashboardTag)) throw new Error(`A dashboard named ${name} already exists.`);

    const dashboard = current || await request(`${root}dashboards/`, 'POST', { name, description, tags: [dashboardTag] });
    for (const definition of insights) {
      const existing = existingInsights.find((item) => !item.deleted && item.name === definition.name
        && item.dashboards?.includes(dashboard.id) && item.tags?.includes(dashboardTag));
      const payload = { ...definition, tags: [dashboardTag] };
      if (existing) await request(`${root}insights/${existing.id}/`, 'PATCH', payload);
      else await request(`${root}insights/`, 'POST', { ...payload, dashboards: [dashboard.id] });
    }
    installed.push({ name, url: `${host}/project/${projectId}/dashboard/${dashboard.id}` });
  }
  return installed;
}

if (process.argv.includes('--preview')) {
  for (const { name, insights } of dashboards) console.log(name, insights.map((item) => item.name));
} else if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  try {
    const installed = await setupDashboards({
      host: process.env.POSTHOG_API_HOST,
      projectId: process.env.POSTHOG_PROJECT_ID,
      apiKey: process.env.POSTHOG_PERSONAL_API_KEY,
    });
    for (const { name, url } of installed) console.log(`${name} ${url}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
