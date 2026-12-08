import { redirect } from 'next/navigation';

export default async function CommunicationsRedirect({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/notifications`);
}
