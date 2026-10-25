export interface PteroErrorDetail {
  code?: string;
  status?: string;
  detail?: string;
  source?: { field?: string };
}

export class PteroApiError extends Error {
  readonly status: number;
  readonly errors: PteroErrorDetail[];

  constructor(status: number, errors: PteroErrorDetail[], fallback: string) {
    super(errors[0]?.detail ?? fallback);
    this.name = "PteroApiError";
    this.status = status;
    this.errors = errors;
  }
}
