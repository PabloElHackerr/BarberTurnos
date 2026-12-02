import type { Metadata } from "next";

import { PageHeader } from "@/features/admin/components/page-header";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { requireAdminContext } from "@/features/auth/session";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const ctx = await requireAdminContext();
  return (
    <div className="flex max-w-md flex-col gap-6">
      <PageHeader title="Mi cuenta" description={ctx.user.email ?? undefined} />
      <ChangePasswordForm email={ctx.user.email ?? ""} />
    </div>
  );
}
