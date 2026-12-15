// ─────────────────────────────────────────────────────────────────────────────
// KILOS TRAINING — api/keepalive.js  (2026-12-15)
// Supabase's free plan pauses a project after 7 days without activity, and a
// paused project breaks sign-in and sync (found paused on 15 Dec). Vercel's
// cron (vercel.json → "crons") calls this once a day; it runs one tiny read so
// the database counts as active.
//
// The read uses the public anon key, so Row Level Security hands back no rows:
// a 200 with [] is a pass. Anything else returns an error status and logs a
// line, so a failing ping shows up in Vercel's logs instead of passing quietly.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error('keepalive: Supabase env vars are missing');
    return Response.json({ ok: false, error: 'not configured' }, { status: 500 });
  }

  try {
    const res = await fetch(`${url}/rest/v1/user_data?select=user_id&limit=1`, {
      headers: { apikey: key },
    });
    if (!res.ok) {
      console.error(`keepalive: Supabase answered ${res.status}`);
      return Response.json({ ok: false, supabase: res.status }, { status: 502 });
    }
    return Response.json({ ok: true, supabase: res.status, at: new Date().toISOString() });
  } catch (err) {
    console.error(`keepalive: request failed — ${err.message}`);
    return Response.json({ ok: false, error: 'unreachable' }, { status: 502 });
  }
}
