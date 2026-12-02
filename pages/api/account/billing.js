// pages/api/account/billing.js
import prisma from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth";
import { BILLING_FIELDS, checkBillingDetails } from "@/lib/billing/billingDetails";

/**
 * PUT /api/account/billing: the billing details printed on GST invoices (lib/billing/billingDetails.js).
 * From the account page any of them may be empty; with { complete: true } (the checkout step on the billing page)
 * they must be enough for an invoice. Format mistakes come back as { error, fields: { field: message } }.
 */
export default async function handler(req, res) {
  if (req.method !== "PUT") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const body = req.body || {};
    const { data, errors } = checkBillingDetails(body, { complete: body.complete === true });
    if (Object.keys(errors).length) {
      return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    }

    // Only the fields that were sent: the account page and the checkout step both send all of them
    const updateData = Object.fromEntries(BILLING_FIELDS.filter((field) => body[field] !== undefined).map((field) => [field, data[field]]));
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: Object.fromEntries([["id", true], ...BILLING_FIELDS.map((field) => [field, true])]),
    });

    return res.status(200).json({
      success: true,
      user: updatedUser,
      message: "Billing information updated successfully",
    });
  } catch (error) {
    console.error("Error updating billing information:", error);
    return res.status(500).json({
      error: "Failed to update billing information. Please try again.",
    });
  }
}
