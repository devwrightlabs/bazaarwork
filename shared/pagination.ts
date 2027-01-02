export const MAX_PAGE_LIMIT = 100

export interface Pagination {
  offset: number
  limit?: number
}

type SearchParams = {
  getAll(name: string): string[]
}

function invalid(): never {
  throw Object.assign(new Error('Invalid pagination parameters.'), { status: 400 })
}

/** Parse optional pagination from Worker URLSearchParams or an Express query object. */
export function parsePagination(query: SearchParams | Record<string, unknown>): Pagination | null {
  const read = (name: 'limit' | 'offset' | 'page', minimum: number): number | undefined => {
    let raw: unknown
    if (typeof query.getAll === 'function') {
      const values = (query as SearchParams).getAll(name)
      if (values.length === 0) return undefined
      if (values.length !== 1) return invalid()
      raw = values[0]
    } else {
      const record = query as Record<string, unknown>
      if (!Object.prototype.hasOwnProperty.call(record, name) || record[name] === undefined) return undefined
      raw = record[name]
    }

    if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) return invalid()
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value < minimum) return invalid()
    return value
  }

  const requestedLimit = read('limit', 1)
  const offset = read('offset', 0)
  const page = read('page', 1)
  if (offset !== undefined && page !== undefined) return invalid()
  if (requestedLimit === undefined && offset === undefined && page === undefined) return null

  const limit = requestedLimit !== undefined
    ? Math.min(requestedLimit, MAX_PAGE_LIMIT)
    : page !== undefined ? 20 : undefined

  return {
    offset: offset ?? (page !== undefined ? (page - 1) * (limit ?? 20) : 0),
    ...(limit !== undefined ? { limit } : {}),
  }
}
