import prisma from "@/lib/prisma";
import { adminApi } from "@/lib/admin/access";
import { ACTION_LABELS } from "@/lib/admin/labels";
import { PAGE_SIZE } from "@/lib/admin/users";

/** GET /api/admin/activity?action=&page=: the activity log, newest first */
export default adminApi(["GET"], async (req, res) => {
  const where = ACTION_LABELS[req.query.action] ? { action: req.query.action } : {};
  const page = Math.max(1, Math.min(10_000, Number.parseInt(req.query.page, 10) || 1));
  const [total, actions] = await Promise.all([
    prisma.adminAction.count({ where }),
    prisma.adminAction.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  return res.status(200).json({ total, page, pageSize: PAGE_SIZE, actions });
});
