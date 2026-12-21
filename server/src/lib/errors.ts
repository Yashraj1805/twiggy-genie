export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'EMAIL_IN_USE'
  | 'INVALID_CREDENTIALS'
  | 'RESTAURANT_NOT_FOUND'
  | 'RESTAURANT_CLOSED'
  | 'DISH_NOT_FOUND'
  | 'DIFFERENT_RESTAURANT_IN_CART'
  | 'DIET_VIOLATION'
  | 'ALLERGEN_VIOLATION'
  | 'CART_EMPTY'
  | 'CART_ITEM_NOT_FOUND'
  | 'BUDGET_CONFIRMATION_REQUIRED'
  | 'CONFIRMATION_NOT_FOUND'
  | 'CONFIRMATION_EXPIRED'
  | 'CONFIRMATION_ALREADY_USED'
  | 'CONFIRMATION_MISMATCH'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_NOT_CANCELLABLE';

export class AppError extends Error {
  code: ErrorCode;
  httpStatus: number;
  details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, httpStatus = 400, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}
