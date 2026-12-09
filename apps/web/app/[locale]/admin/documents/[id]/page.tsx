import { DocumentsAdminPage } from '../documents-page';

export const dynamic = 'force-dynamic';

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <DocumentsAdminPage locale={locale} initialTab="detail" documentId={id} />;
}
