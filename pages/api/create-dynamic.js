// pages/api/create-dynamic.js
import prisma from "@/lib/prisma";
import { nanoid } from "nanoid";
import QRCode from "qrcode";
import { getUserFromRequest, VERIFY_EMAIL_FIRST } from "@/lib/auth";
import { isRateLimited } from "@/lib/rateLimit";
import { validateRedirectUrl } from "@/lib/qr/redirectValidation";
import { qrPasswordProblem, hashQrPassword } from "@/lib/qr/qrPassword";
import { MAX_IMAGE_DATA_URL_LENGTH, MAX_IMAGE_LABEL } from "@/lib/qr/imageUpload";
import { sanitizeDesign } from "@/lib/qr/qrConfig";
import { qrTypeById } from "@/lib/qr/qrTypes";
import { normalizeContent } from "@/lib/qr/qrContent";
import { checkContentFiles } from "@/lib/qr/fileStore";
import { socialProfileLink } from "@/lib/qr/socialPlatforms";
import { actionPayload, isActionType } from "@/lib/qr/qrActions";

import { canCreateQR, checkQRCodeLimit, getUserSubscriptionStatus } from "@/lib/billing/subscription";
import { adminRecipients } from "@/lib/billing/subscriptionEmails";
import { sendFirstQrAdminEmail } from "@/lib/email";
const WIFI_SECURITY = new Set(["WPA", "WEP", "WPA-EAP", "nopass"]);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
// Saved in the database: the design's logo and a hosted page's photo (each up to 150 KB as a data URL) plus the rest
const MAX_META_LENGTH = 2 * MAX_IMAGE_DATA_URL_LENGTH + 60_000;

function normalizeUrl(u) {
  if (!u || typeof u !== "string") return "";
  const trimmed = u.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Default to https
  return "https://" + trimmed;
}

/** "First QR code" email to the admin when this was the person's first code ever; never affects the response */
function notifyFirstCode(user, code, details) {
  (async () => {
    const total = await prisma.qRCode.count({ where: { userId: user.id } });
    if (total !== 1) return;
    const { status, daysLeft, planName } = getUserSubscriptionStatus(user);
    const plan = status === "TRIAL_ACTIVE" ? `Free trial, ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : planName || status;
    // Wi-Fi codes hold the network password: leave it out of the email
    const target = details.typeLabel === "WiFi" ? "A Wi-Fi network" : details.target;
    await sendFirstQrAdminEmail({ to: adminRecipients(), user, code: { name: code.name, ...details, target }, plan });
  })().catch((err) => console.error("Create QR: admin notice failed:", err.message));
}

// Refuse oversized requests before reading them (a 150 KB logo, a 150 KB page photo and the form fit comfortably)
export const config = { api: { bodyParser: { sizeLimit: "600kb" } } };

export default async function handler(req, res) {
  // Set Content-Type header to ensure JSON response
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {

  const user = await getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: VERIFY_EMAIL_FIRST, verifyEmail: true });
  }
  // Generous for people, a stop for scripts: creating and duplicating codes share 60 an hour
  if (isRateLimited(`create-qr:${user.id}`, 60 * 60 * 1000, 60)) {
    return res.status(429).json({ error: "You're creating codes very quickly. Please wait a few minutes and try again." });
  }

  // Check if user can create QR codes
  if (!canCreateQR(user)) {
    const { status } = getUserSubscriptionStatus(user);
    return res.status(403).json({
      error: status === "TRIAL_EXPIRED" 
        ? "Your free trial has ended. Choose a plan to continue creating QR codes."
        : "Your plan has ended. Choose a plan again to continue creating QR codes.",
    });
  }

  // Check QR code limit (2 during trial, unlimited for paid plans); deleted codes don't count
  const qrCount = await prisma.qRCode.count({ where: { userId: user.id, status: { not: "DELETED" } } });
  const limitCheck = await checkQRCodeLimit(user, qrCount);
  
  if (!limitCheck.canCreate) {
    return res.status(403).json({
      error: limitCheck.reason,
      limit: limitCheck.limit,
      current: limitCheck.current,
    });
  }
  const {
    qrType = "website",
    url,
    name,
    linkType: requestedLinkType, // "STATIC" | "DYNAMIC" – Static = encode final URL only, no tracking; Dynamic = /r/slug + tracking
    folder, // Folder ID
    wifi,
    instagram, // Instagram form data
    facebook, // Facebook form data
    whatsapp, // WhatsApp form data
    qrColor,
    bgColor,
    design, // Full design configuration object
    passwordEnabled, // Website form: ask scanners for a password before redirecting
    password,
  } = req.body || {};

  const slug = nanoid(6);

  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    return res.status(500).json({ 
      error: "Server configuration error: NEXT_PUBLIC_BASE_URL or NEXT_PUBLIC_APP_URL must be set" 
    });
  }
  const baseNoSlash = baseUrl.replace(/\/$/, "");

  // Normalise colors (fallbacks if not provided or invalid)
  const safeQrColor =
    typeof qrColor === "string" && HEX_COLOR.test(qrColor)
      ? qrColor
      : "#000000";
  const safeBgColor =
    typeof bgColor === "string" && HEX_COLOR.test(bgColor)
      ? bgColor
      : "#ffffff";

  const typeInfo = qrTypeById(qrType);
  if (!typeInfo?.released) {
    return res.status(400).json({ error: "This QR code type isn't available yet." });
  }

  let type = qrType;
  let targetUrl = "";
  let metaObj = null;

  // ----- TYPE LOGIC -----

  if (typeInfo.kind === "page") {
    // A page QR-Genie hosts: the cleaned content is saved and shown at the short link, which is also the "target"
    const { content, error } = normalizeContent(type, req.body?.[type]);
    if (error) {
      return res.status(400).json({ error });
    }
    const files = await checkContentFiles(user.id, type, content);
    if (files.error) {
      return res.status(400).json({ error: files.error });
    }
    metaObj = { content };
    targetUrl = `${baseNoSlash}/r/${slug}`;
  } else if (type === "website") {
    const finalUrl = normalizeUrl(url);
    if (!finalUrl) {
      return res
        .status(400)
        .json({ error: "Website URL is required." });
    }
    const checked = validateRedirectUrl(finalUrl);
    if (!checked.valid || checked.url.length > 2048) {
      return res.status(400).json({ error: "Please enter a valid website URL." });
    }
    targetUrl = checked.url;
  } else if (type === "wifi") {
    const w = wifi || {};
    const ssid = typeof w.ssid === "string" ? w.ssid.trim() : "";
    if (!ssid) {
      return res.status(400).json({
        error: "WiFi SSID (Network name) is required.",
      });
    }
    if (ssid.length > 64) {
      return res.status(400).json({ error: "The network name is too long." });
    }

    // Build WiFi QR code string: WIFI:S:<SSID>;T:<SECURITY>;P:<PASSWORD>;H:<HIDDEN>;;
    const security = WIFI_SECURITY.has(w.security) ? w.security : "WPA";
    const password = typeof w.password === "string" ? w.password : "";
    if (password.length > 128) {
      return res.status(400).json({ error: "The network password is too long." });
    }
    const hidden = w.hidden === true || w.hidden === "true" ? "true" : "false";
    
    // Escape special characters in SSID and password
    const escapeWiFiString = (str) => {
      if (!str) return "";
      return str.replace(/[\\;:,"]/g, "\\$&");
    };
    
    const escapedSSID = escapeWiFiString(ssid);
    const escapedPassword = escapeWiFiString(password);
    
    // Build WiFi string
    let wifiString = `WIFI:S:${escapedSSID};T:${security};`;
    if (password && security !== "nopass") {
      wifiString += `P:${escapedPassword};`;
    }
    wifiString += `H:${hidden};;`;
    
    // For WiFi, the QR code contains the raw WiFi string, not a URL
    // We'll store it in targetUrl but it's not actually a URL
    targetUrl = wifiString;
    metaObj = {
      ssid: ssid,
      security: security,
      password: password ? "***" : "", // Don't store actual password in meta
      hidden: hidden === "true",
    };
  } else if (type === "instagram") {
    const instagramData = instagram || {};
    // Accept "@name", "name" or a pasted profile link
    const username = String(instagramData.username || "")
      .trim()
      .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/[/?#].*$/, "");
    if (!username) {
      return res.status(400).json({
        error: "Instagram username is required.",
      });
    }
    if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) {
      return res.status(400).json({ error: "Please enter a valid Instagram username." });
    }
    targetUrl = `https://instagram.com/${username}/`;
    metaObj = {
      username: username,
    };
  } else if (isActionType(type)) {
    // Email, SMS, Phone call (static: mailto: / SMSTO: / tel: printed into the code) and Location (a Google Maps link)
    const { payload, meta, error } = actionPayload(type, req.body?.[type]);
    if (error) {
      return res.status(400).json({ error });
    }
    targetUrl = payload;
    metaObj = meta;
  } else if (type === "facebook") {
    // A page name becomes facebook.com/<name>; a pasted link must be a Facebook address
    const link = socialProfileLink("facebook", typeof facebook?.page === "string" ? facebook.page : "");
    if (!link.url) {
      return res.status(400).json({ error: link.error || "Add your Facebook page name or link." });
    }
    if (!/^(?:[a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me|fb\.watch)$/i.test(new URL(link.url).hostname)) {
      return res.status(400).json({ error: "Please enter a Facebook page name or a facebook.com link." });
    }
    targetUrl = link.url;
    metaObj = { page: link.handle || link.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") };
  } else if (type === "whatsapp") {
    const whatsappData = whatsapp || {};
    const countryCode = /^\+\d{1,4}$/.test(whatsappData.countryCode) ? whatsappData.countryCode : "+91";
    const phone = String(whatsappData.phone || "").trim().replace(/[\s\-\(\)]/g, "");
    const message = typeof whatsappData.message === "string" ? whatsappData.message.slice(0, 1000) : "";
    
    if (!phone) {
      return res.status(400).json({
        error: "WhatsApp phone number is required.",
      });
    }
    if (!/^\d{4,15}$/.test(phone)) {
      return res.status(400).json({ error: "Please enter a valid WhatsApp phone number (digits only)." });
    }
    
    const fullPhone = countryCode + phone;
    const encodedMessage = message ? encodeURIComponent(message) : "";
    targetUrl = `https://wa.me/${fullPhone}${encodedMessage ? `?text=${encodedMessage}` : ""}`;
    metaObj = {
      countryCode: countryCode,
      phone: phone,
      message: message,
    };
  } else {
    // Fallback: treat unknown types as website
    const finalUrl = normalizeUrl(url);
    if (!finalUrl) {
      return res.status(400).json({ error: "URL is required." });
    }
    type = "website";
    targetUrl = finalUrl;
  }


  // Add design config to metaObj if provided
  if (design && typeof design === "object" && !Array.isArray(design)) {
    // Only flat values, real colours and short text are kept (lib/qr/qrConfig.js); a logo is only ever an
    // uploaded image (data URL), anything else is dropped
    const safeDesign = sanitizeDesign(design);
    if (safeDesign.logo && !(typeof safeDesign.logo === "string" && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(safeDesign.logo))) {
      safeDesign.logo = null;
    }
    if (safeDesign.logo && safeDesign.logo.length > MAX_IMAGE_DATA_URL_LENGTH) {
      return res.status(413).json({ error: `The logo must be ${MAX_IMAGE_LABEL} or smaller. Please upload a smaller image.` });
    }
    if (!metaObj) {
      metaObj = {};
    }
    metaObj.designConfig = safeDesign;
  }

  const metaString = metaObj ? JSON.stringify(metaObj) : null;
  if (metaString && metaString.length > MAX_META_LENGTH) {
    return res.status(413).json({ error: "The QR design is too large. Please use a smaller logo." });
  }

  // WiFi codes are always static: a phone's camera joins the network straight from the code, which a web page
  // (dynamic code) can't do. Hosted pages are always dynamic: the page lives at the short link.
  const linkType =
    typeInfo.kind === "static" ? "STATIC" : typeInfo.kind === "page" ? "DYNAMIC" : requestedLinkType === "STATIC" ? "STATIC" : "DYNAMIC";

  // Password protection works only through the short link, so only on dynamic codes that forward to an address
  let passwordHash = null;
  if ((passwordEnabled === true || passwordEnabled === "true") && typeInfo.kind === "redirect") {
    if (linkType === "STATIC") {
      return res.status(400).json({ error: "Password protection needs a dynamic QR code. Switch to Dynamic or turn the password off." });
    }
    const problem = qrPasswordProblem(password);
    if (problem) {
      return res.status(400).json({ error: problem });
    }
    passwordHash = await hashQrPassword(password);
  }

  // Save QR code in DB
    let code;
    try {
      // Process name: trim whitespace, use null if empty
      const processedName = name && typeof name === "string" ? name.trim().slice(0, 100) : null;
      const finalName = processedName && processedName.length > 0 ? processedName : null;

      const createData = {
        slug,
        type,
        targetUrl,
        name: finalName,
        qrColor: safeQrColor,
        bgColor: safeBgColor,
        meta: metaString,
        deactivatedReason: null,
        status: "ACTIVE",
        linkType,
        passwordHash,
        user: { connect: { id: user.id } },
      };

      // Add folder if provided and valid
      if (typeof folder === "string" && folder.trim()) {
        // Verify folder belongs to user
        const folderExists = await prisma.folder.findFirst({
          where: {
            id: folder,
            userId: user.id,
          },
        });

        if (folderExists) {
          createData.folder = { connect: { id: folder } };
        }
      }

      code = await prisma.qRCode.create({
        data: createData,
      });
    } catch (dbError) {
      console.error("Database error creating QR code:", dbError);
      
      // Handle unique constraint violation (slug collision - very rare)
      if (dbError.code === 'P2002') {
        return res.status(500).json({ 
          error: "Failed to create QR code. Please try again." 
        });
      }
      
      return res.status(500).json({ 
        error: "Database error. Please try again later." 
      });
    }


  const dynamicUrl = `${baseNoSlash}/r/${slug}`;

  // Generate a PNG data URL (optional preview)
    let pngDataUrl;
    try {
      // Static: encode final URL only (no tracking). Dynamic: always encode short link so every scan goes through /r/slug and is tracked.
      const qrContent = linkType === "STATIC" ? targetUrl : dynamicUrl;

      pngDataUrl = await QRCode.toDataURL(qrContent, {
    margin: 1,
    width: 512,
    color: {
      dark: safeQrColor,
      light: safeBgColor,
    },
  });
    } catch (qrError) {
      console.error("QR code generation error:", qrError);
      // Continue without preview - QR code is still created
      pngDataUrl = null;
    }


  // Someone's very first code (deleted ones count, so it's sent once): a note to the admin, in the background
  if (user.role !== "admin") {
    notifyFirstCode(user, code, { typeLabel: typeInfo.label, linkType, shortLink: linkType === "STATIC" ? null : dynamicUrl, target: targetUrl });
  }

  return res.status(200).json({
    id: code.id,
    slug: code.slug,
    dynamicUrl,
    pngDataUrl,
    name: code.name || name || null, // Return saved name from database
    type,
    linkType,
    // What the printed code must contain: the short link for dynamic codes, the content itself for static ones
    staticContent: linkType === "STATIC" ? targetUrl : null,
    protected: !!passwordHash,
  });
  } catch (error) {
    console.error("Create QR code error:", error);
    
    // Ensure we always return JSON, never HTML
    return res.status(500).json({ 
      error: "An unexpected error occurred. Please try again later."
    });
  }
}
