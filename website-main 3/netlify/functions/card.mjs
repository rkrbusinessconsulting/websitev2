// GET /api/card?rep=slug: public contact info for one team member.
import { getMember, publicMember, clean, json, ORG } from "../lib/core.mjs";

export default async req => {
  const rep = clean(new URL(req.url).searchParams.get("rep"), 40).toLowerCase();
  const m = await getMember(rep);
  if (!m) return json({ error: "not_found" }, 404);
  return json({ member: publicMember(m), org: { name: ORG.name, site: ORG.site, book: ORG.book } });
};

export const config = { path: "/api/card" };
