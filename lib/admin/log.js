// The admin area's activity log (AdminAction). Server only.
import prisma from "@/lib/prisma";

/**
 * Records a change an admin made, after it succeeded. Never throws: the change has happened either way, so a logging
 * problem is reported in the server log rather than to the admin.
 * @param {{ id: string, email: string }} admin
 * @param {{ action: string, targetType: string, targetId?: string, targetLabel?: string, details?: object }} entry
 */
export async function logAdminAction(admin, { action, targetType, targetId = null, targetLabel = null, details = null }) {
  try {
    await prisma.adminAction.create({
      data: { adminId: admin.id, adminEmail: admin.email, action, targetType, targetId, targetLabel, details: details ?? undefined },
    });
  } catch (error) {
    console.error(`Admin log: couldn't record ${action} on ${targetType} ${targetId}:`, error.message);
  }
}
