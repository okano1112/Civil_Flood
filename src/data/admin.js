import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export function adminUrl(action, params = {}) {
  const query = new URLSearchParams({ action });
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value != null) query.set(key, value);
  }
  return `/api/admin?${query}`;
}

export async function adminResponse(url, { method = "GET", data, signal, keepalive = false } = {}) {
  const response = await fetch(url, {
    method,
    signal, keepalive,
    mode: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const message = response.status === 401
    ? "เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง"
    : typeof body?.error === "string" ? body.error : "ดำเนินการไม่สำเร็จ กรุณาลองใหม่";
  const error = new Error(message);
  error.status = response.status;
  throw error;
}

export async function adminJson(url, options) {
  return (await adminResponse(url, options)).json();
}

const sessionKey = ["admin", "session"];
const simulationKey = ["simulation", "session"];
const logoutChannel = "bimclub-admin-logout";

function hasAdminAccess(user) {
  return typeof user?.email === "string" && user.email.trim().length > 0
    && ["owner", "operator", "viewer"].includes(user.role);
}

async function clearSession(client) {
  await Promise.all([client.cancelQueries({ queryKey: ["admin"] }), client.cancelQueries({ queryKey: simulationKey })]);
  client.setQueryData(sessionKey, (previous) => previous && { googleEnabled: previous.googleEnabled, user: null });
  client.setQueryData(simulationKey, (previous) => previous && { ...previous, authenticated: false, canSendLine: false });
  client.removeQueries({ queryKey: ["admin"], predicate: ({ queryKey }) => queryKey[1] !== "session" });
}

export async function loginSimulation(client, username, password) {
  const result = await adminJson("/api/simulation?action=login", { method: "POST", data: { username, password } });
  if (result?.authenticated !== true) throw new Error("เข้าสู่หน้าจำลองไม่สำเร็จ");
  await client.cancelQueries({ queryKey: simulationKey });
  client.setQueryData(simulationKey, { authenticated: true, configured: true, canSendLine: result.canSendLine === true });
}

export async function logoutAdmin(client, { user, presenter }) {
  if (presenter) await adminJson("/api/simulation?action=logout", { method: "POST", data: {} });
  if (user) await adminJson(adminUrl("logout"), { method: "POST" });
  await clearSession(client);
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(logoutChannel);
    channel.postMessage("logout");
    channel.close();
  }
}

function useSessionQuery(queryKey, url, hasAccess, scope, enabled = true) {
  const menuOnly = scope === "menu";
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => adminJson(url, { signal }),
    retry: false,
    networkMode: "always",
    // Public page loads never request a session. Once signed in, the shared menu
    // rechecks access while visible, including after leaving the admin page.
    enabled: ({ state }) => enabled && (!menuOnly || hasAccess(state.data)),
    refetchInterval: menuOnly ? 120_000 : false,
    // Reuse a guest result through the redirect to /admin.
    staleTime: menuOnly ? 60_000 : ({ state }) => hasAccess(state.data) ? 0 : 5_000,
  });
  const allowed = enabled && query.isSuccess && hasAccess(query.data);
  // A previous page's positive result may show the link, but cannot open a
  // protected route until the server has rechecked the cookie for this visit.
  const checking = enabled && !menuOnly && (query.isPending || (!query.isFetchedAfterMount && (query.isFetching || allowed)));
  return { query, checking, active: allowed && !checking };
}

export function useAdminSession(scope = "admin") {
  const client = useQueryClient();
  const password = useSessionQuery(simulationKey, "/api/simulation?action=session",
    (data) => data?.configured === true && data.authenticated === true, scope);
  // The standalone account never grants a Google role or access to reports.
  const google = useSessionQuery(sessionKey, adminUrl("session"), (data) => hasAdminAccess(data?.user), scope,
    scope !== "simulation" || (!password.checking && !password.active));
  const canSimulate = password.active || google.active;

  useEffect(() => {
    if (scope !== "menu" || !canSimulate || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(logoutChannel);
    channel.onmessage = ({ data }) => {
      if (data === "logout") clearSession(client);
    };
    return () => channel.close();
  }, [scope, canSimulate, client]);

  return {
    session: google.query,
    simulationSession: password.query,
    user: google.active ? google.query.data.user : null,
    presenter: password.active,
    checking: password.checking || google.checking,
    canSimulate,
  };
}
