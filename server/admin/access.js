import { createAdminAuth } from "./auth.js";
import { createAdminStore, normalizeAdminEmail } from "./store.js";

// Reuse the same Google session, owner and current member list for admin access.
export function createAdminAccess({
  env = process.env, request, now, store = createAdminStore({ env, request }), auth,
} = {}) {
  const ownerEmail = normalizeAdminEmail(env.ADMIN_OWNER_EMAIL);
  auth ??= createAdminAuth({
    env, request, now, findMember: async (email) => email === ownerEmail ? "owner" : store.findMember(email),
  });
  const configured = Boolean(env.ADMIN_REQUIRE_LOGIN === "true" && store.configured && auth.configured && ownerEmail);
  return { configured, auth, store, ownerEmail };
}
