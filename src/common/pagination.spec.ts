import { pageArgs, paginationQuerySchema, toPage } from './pagination';

describe('pagination', () => {
  it('fetches one extra row to know whether another page exists', () => {
    expect(pageArgs({ limit: 20 })).toEqual({
      take: 21,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    expect(pageArgs({ limit: 5, cursor: 'abc' })).toMatchObject({
      take: 6,
      cursor: { id: 'abc' },
      skip: 1,
    });
  });

  it('returns nextCursor only when there are more rows', () => {
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(toPage(rows, 2)).toEqual({
      data: [{ id: 'a' }, { id: 'b' }],
      nextCursor: 'b',
    });
    expect(toPage(rows, 3)).toEqual({ data: rows, nextCursor: null });
  });

  it('defaults and bounds the page size', () => {
    expect(paginationQuerySchema.validate({}).value).toEqual({ limit: 20 });
    expect(paginationQuerySchema.validate({ limit: 101 }).error).toBeDefined();
    expect(
      paginationQuerySchema.validate({ cursor: 'not-a-uuid' }).error,
    ).toBeDefined();
  });
});
