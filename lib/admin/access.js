// Who may use the admin area, where it lives, and the lock on it. Server only.
//
// Three checks, all on the server:
// 1. The account's role is "admin". Anyone else gets "not found" for every admin page and API, so nothing shows there's
//    an admin area at all.
// 2. The address: the pages live at /<ADMIN_PATH>, never in the code (the repository is public). Without ADMIN_PATH the
//    address is made from the server secret, and the Admin link in an admin's account menu leads there.
// 3. The emailed code (lib/admin/unlock.js): entering it sets a cookie that unlocks the admin area in that browser for
//    UNLOCK_HOURS. It's tied to the session version, so changing the password or signing out everywhere locks it again.
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { parseCookie, stringifySetCookie } from "cookie";
import { ADMIN_UNLOCK_COOKIE, getUserFromRequest, secure } from "@/lib/auth";

export const UNLOCK_HOURS = 12;
const AUDIENCE = "qr-genie-admin";

// Top-level addresses the site already uses: one of these as ADMIN_PATH would never reach the admin area, because a
// page of the site with that name wins
const TAKEN = new Set([
  "admin", "api", "auth", "blog", "contact", "dashboard", "pricing", "privacy", "r", "terms", "refund-policy",
  "qr-code-types", "instagram-qr-code", "multiple-links-qr-code", "restaurant-menu-qr-code", "website-qr-code",
  "whatsapp-qr-code", "wifi-qr-code", "qr-codes-for-events", "qr-codes-for-hotels", "qr-codes-for-real-estate",
]);

/** The admin area's address, without slashes: ADMIN_PATH when it's usable, otherwise one made from the server secret */
export function adminPath() {
  const chosen = String(process.env.ADMIN_PATH || "").trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  if (/^[a-z0-9][a-z0-9-]{5,63}$/.test(chosen) && !TAKEN.has(chosen)) return chosen;
  const digest = crypto.createHmac("sha256", process.env.JWT_SECRET || "").update("qr-genie admin address").digest("hex");
  return `x-${digest.slice(0, 18)}`;
}

/** A refusal with the message and HTTP status the admin should see */
export class AdminError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Unlocks the admin area in this browser for UNLOCK_HOURS (after the emailed code was entered) */
export function setUnlockCookie(res, user) {
  const token = jwt.sign({ uid: user.id, sv: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    audience: AUDIENCE,
    expiresIn: UNLOCK_HOURS * 60 * 60,
  });
  res.setHeader(
    "Set-Cookie",
    stringifySetCookie({ name: ADMIN_UNLOCK_COOKIE, value: token, httpOnly: true, secure: secure(), sameSite: "strict", maxAge: UNLOCK_HOURS * 60 * 60, path: "/" })
  );
}

export function clearUnlockCookie(res) {
  res.setHeader(
    "Set-Cookie",
    stringifySetCookie({ name: ADMIN_UNLOCK_COOKIE, value: "", httpOnly: true, secure: secure(), sameSite: "strict", maxAge: 0, expires: new Date(0), path: "/" })
  );
}

/** Whether this browser has entered the code for this admin, since their last password change */
export function isUnlocked(req, user) {
  const token = parseCookie(req.headers.cookie || "")[ADMIN_UNLOCK_COOKIE];
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], audience: AUDIENCE });
    return decoded.uid === user.id && (decoded.sv ?? 0) === (user.sessionVersion ?? 0);
  } catch {
    return false;
  }
}

/**
 * For the admin pages' getServerSideProps: { notFound: true } for anyone who isn't an admin or used the wrong address,
 * otherwise { user, unlocked }.
 */
export async function adminPageAccess(req, key) {
  const user = await getUserFromRequest(req);
  if (!user || user.role !== "admin" || String(key || "").toLowerCase() !== adminPath()) return { notFound: true };
  return { user, unlocked: isUnlocked(req, user) };
}

/**
 * Wraps an admin API handler: (req, res, admin) => ... Non-admins get the same 404 as a missing route, a locked admin
 * area gets 401 { locked: true }, and an AdminError becomes its message and status. Nothing an admin API answers is cached.
 */
export function adminApi(methods, handler, { allowLocked = false } = {}) {
  return async function adminHandler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const user = await getUserFromRequest(req);
    if (!user || user.role !== "admin") return res.status(404).json({ error: "Not found" });
    if (!methods.includes(req.method)) {
      res.setHeader("Allow", methods.join(", "));
      return res.status(405).json({ error: "Method not allowed" });
    }
    if (!allowLocked && !isUnlocked(req, user)) {
      return res.status(401).json({ error: "The admin area is locked. Enter the code we email you to unlock it.", locked: true });
    }
    try {
      return await handler(req, res, user);
    } catch (error) {
      if (error instanceof AdminError) return res.status(error.status).json({ error: error.message });
      console.error(`Admin API ${req.method} ${req.url?.split("?")[0]}:`, error);
      return res.status(500).json({ error: "Something went wrong. Please refresh to see what changed, then try again." });
    }
  };
}
