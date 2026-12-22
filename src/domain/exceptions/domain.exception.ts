export class DomainException extends Error {
  static from(error: { code: string; message: string; statusCode: number }) {
    return new DomainException(error.code, error.message, error.statusCode);
  }
  constructor(
    public readonly code: string,
    public readonly message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
