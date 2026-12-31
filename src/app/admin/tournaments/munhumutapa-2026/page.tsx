import { redirect } from "next/navigation";

// Cup registration was removed. Fixtures are the only admin screen left.
export default function MunhumutapaAdminPage() {
  redirect("/admin/tournaments/munhumutapa-2026/fixtures");
}
