export interface DataFileInfo {
  readonly fork: string;
  readonly hash: string;
  readonly fullPath: string;
  /** YYYY-MM-DD - ugly to store it as a string, but whatever. */
  readonly date: string;
}

export interface DataFileDiff {
  readonly recipes: RecipeListDiff;
}

export interface RecipeListDiff {
  readonly added: string[];
  readonly removed: string[];
  readonly changed: RecipeObjectDiff[];
}

export interface RecipeObjectDiff extends ObjectDiff {
  readonly id: string;
}

export interface ObjectDiff {
  readonly isArray: boolean;
  readonly added: AddedField[];
  readonly removed: RemovedField[];
  readonly changed: ChangedField[];
}

export interface AddedField {
  readonly key: string;
  readonly next: unknown;
  readonly prev?: never;
  readonly sub?: never;
}

export interface RemovedField {
  readonly key: string;
  readonly next?: never;
  readonly prev: unknown;
  readonly sub?: never;
}

export interface ChangedField {
  readonly key: string;
  readonly prev: unknown;
  readonly next: unknown;
  readonly sub?: ObjectDiff;
}
