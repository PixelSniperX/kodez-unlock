// app/[slug]/page.tsx
import { UnlockGateway } from "@/components/public/UnlockGateway";

export default async function PublicUnlockPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <UnlockGateway slug={slug} />;
}
