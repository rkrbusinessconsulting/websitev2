// /api/admin: the owner's dashboard data and team management.
// Requires the DASHBOARD_PASSCODE environment variable (set in Netlify), sent as the x-passcode header.
import { eventStore, teamStore, listMembers, getMember, passcodeOk, json, clean, slugify, SLUG, DEFAULT_TEAM, ORG } from "../lib/core.mjs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sleep = ms => new Promise(r => setTimeout(r, ms));

export default async req => {
  const ok = passcodeOk(req.headers.get("x-passcode"));
  if (ok === null) return json({ error: "not_configured" }, 503);
  if (!ok) { await sleep(800); return json({ error: "unauthorized" }, 401); }

  if (req.method === "GET") {
    const days = Math.min(Math.max(parseInt(new URL(req.url).searchParams.get("days") || "30", 10) || 30, 1), 400);
    const cutoff = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const store = eventStore();
    const { blobs } = await store.list({ prefix: "ev/" });
    const keys = blobs.map(b => b.key).filter(k => k.slice(3, 13) >= cutoff).sort().reverse().slice(0, 4000);
    const events = [];
    for (let i = 0; i < keys.length; i += 40) {
      const batch = await Promise.all(keys.slice(i, i + 40).map(k => store.get(k, { type: "json" }).catch(() => null)));
      events.push(...batch.filter(Boolean));
    }
    return json({ org: ORG, days, events, team: await listMembers(), generated: new Date().toISOString() });
  }

  if (req.method === "POST") {
    let b; try { b = JSON.parse(await req.text()); } catch { return json({ error: "bad_request" }, 400); }
    const store = teamStore();
    if (b.action === "saveMember") {
      const m = b.member || {};
      const slug = clean(m.slug, 40).toLowerCase() || slugify(m.name);
      const member = {
        slug, name: clean(m.name, 80), title: clean(m.title, 80), phone: clean(m.phone, 30),
        email: clean(m.email, 120).toLowerCase(), linkedin: clean(m.linkedin, 200),
        active: true, updated: new Date().toISOString()
      };
      if (!SLUG.test(slug) || !member.name) return json({ error: "name_required" }, 400);
      if (member.email && !EMAIL.test(member.email)) return json({ error: "bad_email" }, 400);
      if (member.linkedin && !/^https:\/\//.test(member.linkedin)) return json({ error: "bad_linkedin" }, 400);
      if (b.isNew && (await getMember(slug))) return json({ error: "slug_taken" }, 409);
      const prev = await store.get(slug, { type: "json" });
      await store.setJSON(slug, { ...(DEFAULT_TEAM[slug] || {}), ...(prev || {}), ...member, created: (prev && prev.created) || member.updated });
      return json({ ok: true, team: await listMembers() });
    }
    if (b.action === "removeMember") {
      const slug = clean(b.slug, 40).toLowerCase();
      if (DEFAULT_TEAM[slug] && DEFAULT_TEAM[slug].owner) return json({ error: "cannot_remove_owner" }, 400);
      // Keep the record (inactive) so past scans still show a name.
      const prev = (await store.get(slug, { type: "json" })) || DEFAULT_TEAM[slug];
      if (prev) await store.setJSON(slug, { ...prev, active: false, removed: new Date().toISOString() });
      return json({ ok: true, team: await listMembers() });
    }
    return json({ error: "unknown_action" }, 400);
  }
  return json({ error: "method_not_allowed" }, 405);
};

export const config = { path: "/api/admin" };
