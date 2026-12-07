import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { CatalogTitleInput } from './schemas';
import {
  libraryError,
  normalizeIsbn,
  normalizeText,
  pageParams,
  parseCsvList,
  recordLibraryAudit,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.catalogView)) {
    throw libraryError(403, 'forbidden', 'You cannot view the library catalog');
  }
}

function assertManage(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.catalogManage)) {
    throw libraryError(403, 'forbidden', 'You cannot manage the library catalog');
  }
}

function categoryCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

async function findDuplicateTitle(
  organizationId: string,
  input: CatalogTitleInput,
  excludeId?: string,
) {
  const isbn = normalizeIsbn(input.isbn);
  if (isbn) {
    const byIsbn = await withSqliteRetry(() =>
      prisma.bookTitle.findFirst({
        where: { organizationId, isbn, ...(excludeId ? { id: { not: excludeId } } : {}) },
      }),
    );
    if (byIsbn) {
      throw libraryError(409, 'duplicate_isbn', 'A catalog title with this ISBN already exists');
    }
  }
  const candidates = await withSqliteRetry(() =>
    prisma.bookTitle.findMany({
      where: {
        organizationId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: [{ titleEn: input.titleEn }, { titleAr: input.titleAr }],
      },
      include: { authors: { include: { author: true } }, categories: true },
      take: 50,
    }),
  );
  const primaryAuthor = parseCsvList(input.authorsText)[0];
  const normalizedAuthor = primaryAuthor ? normalizeText(primaryAuthor) : null;
  const duplicate = candidates.find((candidate) => {
    const sameTitle =
      normalizeText(candidate.titleEn) === normalizeText(input.titleEn) ||
      normalizeText(candidate.titleAr) === normalizeText(input.titleAr);
    const sameEdition =
      normalizeText(candidate.edition ?? '') === normalizeText(input.edition ?? '');
    const sameYear = (candidate.publicationYear ?? null) === (input.publicationYear ?? null);
    if (!sameTitle || !sameEdition || !sameYear) return false;
    if (!normalizedAuthor) return true;
    return candidate.authors.some((link) => normalizeText(link.author.nameEn) === normalizedAuthor);
  });
  if (duplicate) {
    throw libraryError(
      409,
      'duplicate_title',
      'A matching catalog title already exists. Edit the existing record or change the edition.',
    );
  }
}

async function connectRelations(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  organizationId: string,
  titleId: string,
  input: CatalogTitleInput,
  actorId: string,
) {
  const authors = parseCsvList(input.authorsText);
  const publishers = parseCsvList(input.publishersText);
  const categories = parseCsvList(input.categoriesText);
  const keywords = parseCsvList(input.keywordsText);

  for (const [position, name] of authors.entries()) {
    const normalizedName = normalizeText(name);
    const author = await tx.bookAuthor.upsert({
      where: { organizationId_normalizedName: { organizationId, normalizedName } },
      create: { organizationId, nameEn: name, normalizedName, createdBy: actorId },
      update: {},
    });
    await tx.bookTitleAuthor.create({
      data: {
        organizationId,
        titleId,
        authorId: author.id,
        isPrimary: position === 0,
        position,
      },
    });
  }
  for (const name of publishers) {
    const normalizedName = normalizeText(name);
    const publisher = await tx.bookPublisher.upsert({
      where: { organizationId_normalizedName: { organizationId, normalizedName } },
      create: { organizationId, nameEn: name, normalizedName, createdBy: actorId },
      update: {},
    });
    await tx.bookTitlePublisher.create({
      data: { organizationId, titleId, publisherId: publisher.id },
    });
  }
  for (const value of categories) {
    const code = categoryCode(value);
    let category = await tx.bookCategory.findFirst({
      where: { organizationId, OR: [{ code }, { normalizedName: normalizeText(value) }] },
    });
    if (!category) {
      category = await tx.bookCategory.create({
        data: {
          organizationId,
          code,
          nameEn: value,
          nameAr: value,
          normalizedName: normalizeText(value),
          createdBy: actorId,
        },
      });
    }
    await tx.bookTitleCategory.create({
      data: { organizationId, titleId, categoryId: category.id },
    });
  }
  for (const keyword of keywords) {
    const normalizedKeyword = normalizeText(keyword);
    const row = await tx.bookKeyword.upsert({
      where: { organizationId_normalizedKeyword: { organizationId, normalizedKeyword } },
      create: { organizationId, keywordEn: keyword, normalizedKeyword, createdBy: actorId },
      update: {},
    });
    await tx.bookTitleKeyword.create({
      data: { organizationId, titleId, keywordId: row.id },
    });
  }
}

export async function listBookTitles(
  context: AuthContext,
  query: {
    q?: string;
    categoryId?: string;
    languageCode?: string;
    status?: string;
    branchId?: string;
    page?: number;
    pageSize?: number;
  },
) {
  assertView(context);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const q = query.q?.trim();
  const where = {
    organizationId: context.user.organizationId,
    ...(q
      ? {
          OR: [
            { titleEn: { contains: q } },
            { titleAr: { contains: q } },
            { isbn: { contains: q } },
            { classificationCode: { contains: q } },
            { authors: { some: { author: { nameEn: { contains: q } } } } },
          ],
        }
      : {}),
    ...(query.categoryId ? { categories: { some: { categoryId: query.categoryId } } } : {}),
    ...(query.languageCode ? { languageCode: query.languageCode } : {}),
    ...(query.status ? { isActive: query.status === 'ACTIVE' } : {}),
    ...(query.branchId ? { copies: { some: { branchId: query.branchId } } } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.bookTitle.findMany({
        where,
        include: {
          authors: { include: { author: true }, orderBy: { position: 'asc' } },
          publishers: { include: { publisher: true } },
          categories: { include: { category: true } },
          keywords: { include: { keyword: true } },
          copies: { select: { status: true, branchId: true, libraryId: true } },
        },
        orderBy: [{ titleEn: 'asc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.bookTitle.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getBookTitle(context: AuthContext, titleId: string) {
  assertView(context);
  const title = await withSqliteRetry(() =>
    prisma.bookTitle.findFirst({
      where: { id: titleId, organizationId: context.user.organizationId },
      include: {
        authors: { include: { author: true }, orderBy: { position: 'asc' } },
        publishers: { include: { publisher: true } },
        categories: { include: { category: true } },
        keywords: { include: { keyword: true } },
        copies: { include: { library: true, branch: true }, orderBy: { copyNumber: 'asc' } },
        reservations: {
          where: { status: { in: ['WAITING', 'READY'] } },
          include: { borrower: true },
          orderBy: { reservedAt: 'asc' },
        },
      },
    }),
  );
  if (!title) throw libraryError(404, 'title_not_found', 'Catalog title was not found');
  return title;
}

export async function createBookTitle(context: AuthContext, input: CatalogTitleInput) {
  assertManage(context);
  const organizationId = context.user.organizationId;
  const isbn = normalizeIsbn(input.isbn);
  await findDuplicateTitle(organizationId, input);
  const title = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.bookTitle.create({
        data: {
          organizationId,
          isbn,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          subtitleEn: input.subtitleEn ?? null,
          subtitleAr: input.subtitleAr ?? null,
          publicationYear: input.publicationYear ?? null,
          edition: input.edition ?? null,
          languageCode: input.languageCode ?? null,
          descriptionEn: input.descriptionEn ?? null,
          descriptionAr: input.descriptionAr ?? null,
          classificationCode: input.classificationCode ?? null,
          shelfLocation: input.shelfLocation ?? null,
          acquisitionDate: input.acquisitionDate ?? null,
          acquisitionSource: input.acquisitionSource ?? null,
          acquisitionCostMinor: input.acquisitionCostMinor ?? null,
          currencyCode: input.currencyCode ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await connectRelations(tx, organizationId, created.id, input, context.user.id);
      await recordLibraryAudit(tx, {
        context,
        branchId: context.user.defaultBranchId ?? null,
        action: LIBRARY_AUDIT_ACTIONS.catalogCreated,
        entityType: 'book_title',
        entityId: created.id,
        details: { titleEn: created.titleEn, titleAr: created.titleAr, isbn },
      });
      return created;
    }),
  );
  return title;
}

export async function updateBookTitle(
  context: AuthContext,
  titleId: string,
  input: Partial<CatalogTitleInput>,
) {
  assertManage(context);
  const existing = await getBookTitle(context, titleId);
  const merged: CatalogTitleInput = {
    isbn: input.isbn !== undefined ? input.isbn : existing.isbn,
    titleEn: input.titleEn ?? existing.titleEn,
    titleAr: input.titleAr ?? existing.titleAr,
    subtitleEn: input.subtitleEn !== undefined ? input.subtitleEn : existing.subtitleEn,
    subtitleAr: input.subtitleAr !== undefined ? input.subtitleAr : existing.subtitleAr,
    publicationYear:
      input.publicationYear !== undefined ? input.publicationYear : existing.publicationYear,
    edition: input.edition !== undefined ? input.edition : existing.edition,
    languageCode: input.languageCode !== undefined ? input.languageCode : existing.languageCode,
    descriptionEn: input.descriptionEn !== undefined ? input.descriptionEn : existing.descriptionEn,
    descriptionAr: input.descriptionAr !== undefined ? input.descriptionAr : existing.descriptionAr,
    classificationCode:
      input.classificationCode !== undefined
        ? input.classificationCode
        : existing.classificationCode,
    shelfLocation: input.shelfLocation !== undefined ? input.shelfLocation : existing.shelfLocation,
    acquisitionDate:
      input.acquisitionDate !== undefined ? input.acquisitionDate : existing.acquisitionDate,
    acquisitionSource:
      input.acquisitionSource !== undefined ? input.acquisitionSource : existing.acquisitionSource,
    acquisitionCostMinor:
      input.acquisitionCostMinor !== undefined
        ? input.acquisitionCostMinor
        : existing.acquisitionCostMinor,
    currencyCode: input.currencyCode !== undefined ? input.currencyCode : existing.currencyCode,
    notes: input.notes !== undefined ? input.notes : existing.notes,
    authorsText: input.authorsText ?? existing.authors.map((link) => link.author.nameEn).join(', '),
    publishersText:
      input.publishersText ?? existing.publishers.map((link) => link.publisher.nameEn).join(', '),
    categoriesText:
      input.categoriesText ?? existing.categories.map((link) => link.category.code).join(', '),
    keywordsText:
      input.keywordsText ?? existing.keywords.map((link) => link.keyword.keywordEn).join(', '),
  };
  await findDuplicateTitle(context.user.organizationId, merged, titleId);
  const title = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.bookTitle.update({
        where: { id: titleId },
        data: {
          isbn: normalizeIsbn(merged.isbn),
          titleEn: merged.titleEn,
          titleAr: merged.titleAr,
          subtitleEn: merged.subtitleEn ?? null,
          subtitleAr: merged.subtitleAr ?? null,
          publicationYear: merged.publicationYear ?? null,
          edition: merged.edition ?? null,
          languageCode: merged.languageCode ?? null,
          descriptionEn: merged.descriptionEn ?? null,
          descriptionAr: merged.descriptionAr ?? null,
          classificationCode: merged.classificationCode ?? null,
          shelfLocation: merged.shelfLocation ?? null,
          acquisitionDate: merged.acquisitionDate ?? null,
          acquisitionSource: merged.acquisitionSource ?? null,
          acquisitionCostMinor: merged.acquisitionCostMinor ?? null,
          currencyCode: merged.currencyCode ?? null,
          notes: merged.notes ?? null,
          updatedBy: context.user.id,
        },
      });
      if (
        input.authorsText !== undefined ||
        input.publishersText !== undefined ||
        input.categoriesText !== undefined ||
        input.keywordsText !== undefined
      ) {
        await tx.bookTitleAuthor.deleteMany({
          where: { organizationId: context.user.organizationId, titleId },
        });
        await tx.bookTitlePublisher.deleteMany({
          where: { organizationId: context.user.organizationId, titleId },
        });
        await tx.bookTitleCategory.deleteMany({
          where: { organizationId: context.user.organizationId, titleId },
        });
        await tx.bookTitleKeyword.deleteMany({
          where: { organizationId: context.user.organizationId, titleId },
        });
        await connectRelations(tx, context.user.organizationId, titleId, merged, context.user.id);
      }
      await recordLibraryAudit(tx, {
        context,
        branchId: context.user.defaultBranchId ?? null,
        action: LIBRARY_AUDIT_ACTIONS.catalogUpdated,
        entityType: 'book_title',
        entityId: titleId,
        details: { titleEn: updated.titleEn, titleAr: updated.titleAr },
      });
      return updated;
    }),
  );
  return title;
}

export async function getCatalogOptions(context: AuthContext) {
  assertView(context);
  const [categories, languages, titles, libraries] = await Promise.all([
    withSqliteRetry(() =>
      prisma.bookCategory.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookTitle.findMany({
        where: { organizationId: context.user.organizationId, languageCode: { not: null } },
        distinct: ['languageCode'],
        select: { languageCode: true },
        orderBy: { languageCode: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookTitle.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true, titleEn: true, titleAr: true, isbn: true },
        orderBy: { titleEn: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.library.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
  ]);
  return {
    categories,
    languages: languages.map((row) => row.languageCode).filter(Boolean) as string[],
    titles,
    libraries,
  };
}
