'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { ApplicationDocumentView } from '@/lib/admissions/applications';

type Labels = Dictionary['admin']['admissions'];

export function ApplicationDocuments({
  applicationId,
  documents,
  categories,
  csrfToken,
  labels,
  canUpload,
  canReview,
  canDownload,
}: {
  applicationId: string;
  documents: ApplicationDocumentView[];
  categories: Array<{ id: string; nameEn: string; nameAr: string; isRequired: boolean }>;
  csrfToken: string | null;
  labels: Labels;
  canUpload: boolean;
  canReview: boolean;
  canDownload: boolean;
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !categoryId) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set('categoryId', categoryId);
      form.set('file', file);
      const response = await fetch(`/api/v1/admin/admissions/${applicationId}/documents`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'x-csrf-token': csrfToken ?? '' },
        body: form,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.messages.actionFailed);
      }
      setFile(null);
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : labels.messages.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  async function review(documentId: string, reviewStatus: string) {
    let rejectionReason = '';
    if (reviewStatus === 'REJECTED' || reviewStatus === 'REPLACEMENT_REQUIRED') {
      rejectionReason = window.prompt(labels.fields.reason) ?? '';
      if (!rejectionReason.trim()) return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/admin/admissions/${applicationId}/documents/${documentId}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken ?? '' },
          body: JSON.stringify({ reviewStatus, ...(rejectionReason ? { rejectionReason } : {}) }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.messages.actionFailed);
      }
      router.refresh();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : labels.messages.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {canUpload && categories.length > 0 ? (
        <form
          onSubmit={upload}
          className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-3"
        >
          <label className="space-y-1 text-sm">
            <span className="block font-medium text-ink">{labels.fields.documentCategory}</span>
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.isRequired ? '* ' : ''}
                  {category.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block font-medium text-ink">{labels.fields.documentFile}</span>
            <input
              type="file"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <div className="flex items-end">
            <button
              disabled={busy || !file}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {labels.actions.upload}
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/60">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.documentCategory}</th>
              <th className="px-4 py-3 text-start">{labels.fields.originalName}</th>
              <th className="px-4 py-3 text-start">{labels.fields.documentVersion}</th>
              <th className="px-4 py-3 text-start">{labels.fields.documentReviewStatus}</th>
              <th className="px-4 py-3 text-start">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((document) => (
              <tr
                key={document.id}
                className={`border-t border-ink/5 ${document.isCurrent ? '' : 'opacity-60'}`}
              >
                <td className="px-4 py-3">
                  {document.categoryNameEn}
                  <div className="text-xs text-ink/50">{document.categoryNameAr}</div>
                </td>
                <td className="px-4 py-3">
                  {document.originalName}
                  <div className="text-xs text-ink/50">
                    {Math.ceil(document.sizeBytes / 1024)} KB
                  </div>
                </td>
                <td className="px-4 py-3">
                  {document.version}
                  {document.isCurrent ? ' ✓' : ''}
                </td>
                <td className="px-4 py-3">
                  {labels.documentStatuses[
                    document.reviewStatus as keyof typeof labels.documentStatuses
                  ] ?? document.reviewStatus}
                  {document.rejectionReason ? (
                    <div className="text-xs text-red-600">{document.rejectionReason}</div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {canDownload ? (
                      <a
                        className="rounded border border-ink/15 px-2 py-1 text-xs"
                        href={`/api/v1/admin/admissions/${applicationId}/documents/${document.id}/download`}
                      >
                        {labels.actions.download}
                      </a>
                    ) : null}
                    {canReview && document.isCurrent ? (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => void review(document.id, 'ACCEPTED')}
                          className="rounded border border-green-300 px-2 py-1 text-xs text-green-800"
                        >
                          {labels.actions.accept}
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => void review(document.id, 'REJECTED')}
                          className="rounded border border-red-300 px-2 py-1 text-xs text-red-800"
                        >
                          {labels.actions.rejectDocument}
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => void review(document.id, 'REPLACEMENT_REQUIRED')}
                          className="rounded border border-amber-300 px-2 py-1 text-xs text-amber-800"
                        >
                          {labels.actions.requestReplacement}
                        </button>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {documents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-ink/55">
                  {labels.messages.noDocuments}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
