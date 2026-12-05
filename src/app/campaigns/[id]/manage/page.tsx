import { redirect } from "next/navigation";

export default async function CampaignManageRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/account/cases/${id}`);
}
