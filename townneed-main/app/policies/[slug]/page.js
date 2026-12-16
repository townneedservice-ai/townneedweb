import { PublicPolicyPage } from "@/components/PublicPolicyPage";

export const dynamic = "force-dynamic";

export default async function PolicyPage({ params }) {
  const { slug } = await params;
  return <PublicPolicyPage slug={slug} />;
}
