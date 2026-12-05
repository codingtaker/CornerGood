import Link from "next/link";
import { getT } from "@/lib/lang";
import { AdminPage, PageHeading } from "./admin-ui";

/** A page of the administrator opened by a moderator: the API would say 403. */
export async function AdminOnly({
  title,
  text,
}: {
  title: string;
  text: string;
}) {
  const t = await getT();
  return (
    <AdminPage>
      <PageHeading title={title} />
      <p className="notice-error" role="alert">
        {text}
      </p>
      <Link href="/admin" className="font-semibold text-accent underline">
        {t("Retour au tableau de bord", "Back to the dashboard")}
      </Link>
    </AdminPage>
  );
}
