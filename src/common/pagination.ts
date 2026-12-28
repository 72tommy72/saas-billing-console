import * as Joi from 'joi';

export interface PageQuery {
  limit: number;
  cursor?: string;
}

export interface Page<T> {
  data: T[];
  nextCursor: string | null;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Joi keys for cursor pagination; spread into a query schema. */
export const paginationKeys = {
  limit: Joi.number()
    .integer()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  cursor: Joi.string().uuid(),
};

export const paginationQuerySchema = Joi.object<PageQuery>(paginationKeys);

/**
 * Prisma arguments for keyset pagination ordered newest first. The cursor is the id
 * of the last item of the previous page; (createdAt, id) gives a stable total order.
 */
export function pageArgs(query: PageQuery) {
  return {
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
  };
}

export function toPage<T extends { id: string }>(
  rows: T[],
  limit: number,
): Page<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data,
    nextCursor: hasMore && data.length ? data[data.length - 1].id : null,
  };
}
