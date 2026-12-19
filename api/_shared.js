// Shared helpers for the form endpoints. Files starting with "_" are not deployed as routes.

const ALLOWED_HOSTS = ['petersonperio.com', 'www.petersonperio.com', 'petersonperio.vercel.app'];
const MIN_FILL_MS = 3000; // a person takes longer than this to fill a form; bots usually don't
const MAX_BODY_BYTES = 20000;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Trim, drop control characters (keeping line breaks if allowed) and cap the length.
export function clean(value, max = 200, { multiline = false } = {}) {
  let s = String(value ?? '').trim();
  s = multiline ? s.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return s.slice(0, max);
}

export function isEmail(value) {
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(value) && value.length <= 254;
}

function fromAllowedOrigin(request) {
  const origin = request.headers.get('origin') || request.headers.get('referer');
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return ALLOWED_HOSTS.includes(host) || /^petersonperio-[a-z0-9-]+\.vercel\.app$/.test(host);
  } catch {
    return false;
  }
}

// Returns { data } for a real submission, or { response } to send back straight away.
export async function readSubmission(request) {
  if (request.method !== 'POST') {
    return { response: Response.json({ error: 'Method not allowed' }, { status: 405 }) };
  }
  if (!fromAllowedOrigin(request)) {
    return { response: Response.json({ success: false, error: 'Not allowed.' }, { status: 403 }) };
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) {
    return { response: Response.json({ success: false, error: 'Submission too large.' }, { status: 413 }) };
  }
  let data;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw new Error('too large');
    data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad body');
  } catch {
    return { response: Response.json({ success: false, error: 'Invalid submission.' }, { status: 400 }) };
  }
  // Spam traps: a hidden field people never see, and a form filled in under 3 seconds.
  // Answer "success" so bots don't learn they were caught, but send nothing.
  const startedAt = Number(data._startedAt || 0);
  if (data.website || !startedAt || Date.now() - startedAt < MIN_FILL_MS) {
    return { response: Response.json({ success: true }) };
  }
  return { data };
}

export async function sendEmail({ subject, html, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY is not set');
  const body = {
    from: 'Peterson Periodontics <info@petersonperio.com>',
    to: ['info@petersonperio.com'],
    subject: clean(subject, 150),
    html,
  };
  if (replyTo && isEmail(replyTo)) body.reply_to = replyTo;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}`);
}
