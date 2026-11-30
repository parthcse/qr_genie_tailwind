import AdminArea from "@/components/admin/AdminArea";
import { adminPageAccess } from "@/lib/admin/access";

const SECTIONS = new Set(["", "users", "qr-codes", "payments", "messages", "activity"]);

/**
 * The admin area, at /<ADMIN_PATH>/... (lib/admin/access.js). Every other top-level address that isn't a page of the
 * site also lands here and gets the normal "not found" page, so nothing tells an outsider which address is the admin
 * one: only a signed-in admin at the right address gets past getServerSideProps. Until the emailed code is entered,
 * the page shows the unlock screen.
 */
export async function getServerSideProps({ req, res, params }) {
  const access = await adminPageAccess(req, params.adminPath);
  if (access.notFound) return { notFound: true };

  const parts = params.section || [];
  const [top = "", id] = parts;
  const valid = parts.length <= 1 ? SECTIONS.has(top) : parts.length === 2 && top === "users" && /^[a-z0-9]{10,40}$/i.test(id);
  if (!valid) return { notFound: true };

  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return {
    props: {
      base: `/${params.adminPath.toLowerCase()}`,
      section: parts.join("/"),
      unlocked: access.unlocked,
      admin: { email: access.user.email, name: access.user.name || null },
    },
  };
}

export default function AdminPage(props) {
  return <AdminArea {...props} />;
}
