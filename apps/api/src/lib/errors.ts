import { ERROR_CODES } from "@mediaflow/shared";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown) {
    return new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, details);
  }
  static unauthorized(message = "Authentication required.") {
    return new AppError(401, ERROR_CODES.UNAUTHORIZED, message);
  }
  static forbidden(message = "You do not have permission to perform this action.") {
    return new AppError(403, ERROR_CODES.FORBIDDEN, message);
  }
  static notFound(message = "Resource not found.") {
    return new AppError(404, ERROR_CODES.NOT_FOUND, message);
  }
  static conflict(message: string) {
    return new AppError(409, ERROR_CODES.CONFLICT, message);
  }
  static quotaExceeded(message: string) {
    return new AppError(429, ERROR_CODES.QUOTA_EXCEEDED, message);
  }
  static unsupported(message: string) {
    return new AppError(422, ERROR_CODES.UNSUPPORTED_INTEGRATION, message);
  }
  static unavailable(message: string) {
    return new AppError(503, ERROR_CODES.INTEGRATION_UNAVAILABLE, message);
  }
}
