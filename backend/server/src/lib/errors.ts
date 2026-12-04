/**
 * One error envelope for every failure (plan section 6.1). Field codes reuse the frontend
 * validator codes: required, bothLanguages, email, phone.
 */
export interface ErrorDetail {
  field: string;
  code: string;
}

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
  };
}

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const toEnvelope = (err: AppError): ErrorEnvelope => ({
  error: {
    code: err.code,
    message: err.message,
    ...(err.details ? { details: err.details } : {}),
  },
});

export const errors = {
  badRequest: (message = 'Bad request.') => new AppError(400, 'BAD_REQUEST', message),
  validation: (details: ErrorDetail[], message = 'Request validation failed.') =>
    new AppError(400, 'VALIDATION_ERROR', message, details),
  // Publish blocked because a required bilingual field misses a language (plan 7.2).
  unprocessable: (details: ErrorDetail[], message = 'Request validation failed.') =>
    new AppError(422, 'VALIDATION_ERROR', message, details),
  unauthorized: (code = 'UNAUTHORIZED', message = 'Authentication required.') =>
    new AppError(401, code, message),
  forbidden: (message = 'You do not have access to this resource.') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found.') => new AppError(404, 'NOT_FOUND', message),
  conflict: (message = 'The request conflicts with the current state.') =>
    new AppError(409, 'CONFLICT', message),
  tooManyRequests: (message = 'Too many requests. Please try again later.') =>
    new AppError(429, 'RATE_LIMITED', message),
};
