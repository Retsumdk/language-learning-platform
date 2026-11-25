/** Adapter errors the API maps to documented status codes (D-11). */
export class RepoConflictError extends Error {
  readonly field: string;
  constructor(field: string, message = `${field} already exists`) {
    super(message);
    this.name = "RepoConflictError";
    this.field = field;
  }
}

export class RepoForeignKeyError extends Error {
  readonly field: string;
  constructor(field: string) {
    super(`Unknown ${field}`);
    this.name = "RepoForeignKeyError";
    this.field = field;
  }
}

export class RepoNotFoundError extends Error {
  readonly entity: string;
  constructor(entity: string, id: string) {
    super(`${entity} ${id} not found`);
    this.name = "RepoNotFoundError";
    this.entity = entity;
  }
}
