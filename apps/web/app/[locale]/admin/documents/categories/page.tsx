import { DocumentsAdminPage } from '../documents-page';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <DocumentsAdminPage locale={locale} initialTab="categories" />;
}
