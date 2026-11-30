// pages/api/auth/me.js
import prisma from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth";
import { getUserSubscriptionStatus } from "@/lib/billing/subscription";
import { syncSubscriptionState } from "@/lib/billing/subscriptionSync";
import { adminPath } from "@/lib/admin/access";

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    let user = await getUserFromRequest(req);

    if (user) {
      try {
        user = await syncSubscriptionState(user);
      } catch (err) {
        console.error("Auth me: subscription sync failed", err);
      }

      // Fetch full user from DB so account/billing fields are included (getUserFromRequest returns subset)
      const fullUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          subscriptionPlan: true,
          subscriptionMonths: true,
          trialStartedAt: true,
          trialEndsAt: true,
          subscriptionStartedAt: true,
          subscriptionEndsAt: true,
          subscriptionCancelledAt: true,
          telephone: true,
          company: true,
          address: true,
          city: true,
          state: true,
          zipCode: true,
          country: true,
          language: true,
          billingName: true,
          billingCompany: true,
          billingAddress: true,
          billingCity: true,
          billingState: true,
          billingZipCode: true,
          billingCountry: true,
          taxId: true,
        },
      });
      const u = fullUser || user;
      const subscriptionStatus = getUserSubscriptionStatus(u);
      res.status(200).json({
        user: {
          id: u.id,
          email: u.email,
          emailVerified: !!user.emailVerified,
          name: u.name || null,
          subscriptionPlan: u.subscriptionPlan ?? "EXPIRED",
          trialStartedAt: u.trialStartedAt,
          trialEndsAt: u.trialEndsAt,
          subscriptionStartedAt: u.subscriptionStartedAt,
          subscriptionEndsAt: u.subscriptionEndsAt,
          subscriptionMonths: u.subscriptionMonths ?? null,
          subscriptionCancelledAt: u.subscriptionCancelledAt || null,
          telephone: u.telephone || null,
          company: u.company || null,
          address: u.address || null,
          city: u.city || null,
          state: u.state || null,
          zipCode: u.zipCode || null,
          country: u.country || null,
          language: u.language || "English",
          billingName: u.billingName || null,
          billingCompany: u.billingCompany || null,
          billingAddress: u.billingAddress || null,
          billingCity: u.billingCity || null,
          billingState: u.billingState || null,
          billingZipCode: u.billingZipCode || null,
          billingCountry: u.billingCountry || null,
          taxId: u.taxId || null,
          // Only admins learn where the admin area is (the Admin link in their account menu)
          ...(u.role === "admin" ? { adminPath: `/${adminPath()}` } : {}),
        },
        subscriptionStatus,
      });
    } else {
      res.status(401).json({ error: "Not authenticated" });
    }
  } catch (error) {
    console.error("Auth check error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}