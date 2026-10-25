export interface Pagination {
  total: number;
  count: number;
  per_page: number;
  current_page: number;
  total_pages: number;
}

export interface PteroObject<A = Record<string, unknown>> {
  object: string;
  attributes: A;
  meta?: Record<string, unknown>;
}

export interface PteroList<A = Record<string, unknown>> {
  object: "list";
  data: PteroObject<A>[];
  meta?: { pagination?: Pagination };
}
