export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;

  public constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export class InternalServerError extends AppError {
  public constructor() {
    super("INTERNAL_SERVER_ERROR", "An unexpected error occurred", 500);
  }
}

export class UnauthorizedError extends AppError {
  public constructor() {
    super("UNAUTHORIZED", "Authentication required", 401);
  }
}

export class NotFoundError extends AppError {
  public constructor(code: string, message: string) {
    super(code, message, 404);
  }
}

export class ForbiddenError extends AppError {
  public constructor(message: string) {
    super("PROJECT_ACCESS_DENIED", message, 403);
  }
}

export class ConflictError extends AppError {
  public constructor(code: string, message: string) {
    super(code, message, 409);
  }
}

export class ConfigurationError extends AppError {
  public constructor(code: string, message: string) {
    super(code, message, 503);
  }
}

export class ProviderAuthenticationError extends AppError {
  public constructor() {
    super("AI_PROVIDER_AUTHENTICATION_FAILED", "The AI provider rejected the request", 502);
  }
}

export class ProviderRequestError extends AppError {
  public constructor(code: string, message: string, status = 502) {
    super(code, message, status);
  }
}

export class RateLimitError extends AppError {
  public constructor() {
    super("AI_RATE_LIMITED", "The AI provider rate limit was exceeded", 429);
  }
}
