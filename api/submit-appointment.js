import { readSubmission, sendEmail, clean, isEmail, escapeHtml as e } from './_shared.js';

export default async function handler(request) {
  const { data, response } = await readSubmission(request);
  if (response) return response;

  const firstName = clean(data.firstName, 80);
  const lastName  = clean(data.lastName, 80);
  const email     = clean(data.email, 254);
  const phone     = clean(data.phone, 40);
  const date      = clean(data.date, 20);
  const time      = clean(data.time, 40);
  const message   = clean(data.message, 3000, { multiline: true });

  if (!firstName || !lastName || !email) {
    return Response.json({ success: false, error: 'Please fill in all required fields.' }, { status: 400 });
  }
  if (!isEmail(email)) {
    return Response.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
  }

  try {
    await sendEmail({
      replyTo: email,
      subject: `New Appointment Request — ${firstName} ${lastName}`,
      html: `
        <div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;color:#2c2c28;">
          <div style="background:#1a1a18;padding:28px 36px;">
            <h1 style="color:#c4a06e;font-size:1.3rem;font-weight:400;margin:0;">Peterson Periodontics</h1>
            <p style="color:rgba(247,244,239,0.6);font-size:0.8rem;margin:4px 0 0;text-transform:uppercase;letter-spacing:0.1em;">New Appointment Request</p>
          </div>
          <div style="background:#f7f4ef;padding:36px;">
            <table style="width:100%;border-collapse:collapse;">
              <tr><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;width:140px;">Patient Name</td><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;">${e(firstName)} ${e(lastName)}</td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;">Email</td><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;"><a href="mailto:${e(email)}" style="color:#9c7d52;">${e(email)}</a></td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;">Phone</td><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;">${e(phone) || '—'}</td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;">Preferred Date</td><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;">${e(date) || '—'}</td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;">Preferred Time</td><td style="padding:10px 0;border-bottom:1px solid #e8e4dc;">${e(time) || '—'}</td></tr>
              <tr><td style="padding:10px 0;color:#9c7d52;font-size:0.75rem;text-transform:uppercase;vertical-align:top;">Message</td><td style="padding:10px 0;line-height:1.6;">${message ? e(message).replace(/\n/g, '<br>') : '—'}</td></tr>
            </table>
            <p style="margin-top:28px;font-size:0.78rem;color:#6b6b67;line-height:1.6;">* Reply directly to this email to contact the patient.</p>
          </div>
        </div>
      `,
    });

    return Response.json({ success: true });

  } catch (err) {
    console.error('Resend error:', err);
    return Response.json({ success: false, error: 'Failed to send. Please call (619) 298-2322.' }, { status: 500 });
  }
}

export const config = {
  runtime: 'edge',
};
