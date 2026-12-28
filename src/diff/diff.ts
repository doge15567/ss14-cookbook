import { GameData, Recipe } from '../types';
import {
  AddedField,
  ChangedField,
  DataFileDiff,
  ObjectDiff,
  RecipeObjectDiff,
  RemovedField,
} from './types';

export function calculateDiff(a: GameData, b: GameData): DataFileDiff {
  const recipes = diffKeyedList(a.recipes, b.recipes, r => r.id);
  return {
    recipes: {
      added: recipes.added.map(r => r.id),
      removed: recipes.removed.map(r => r.id),
      changed: recipes.existing
        .map(([prev, next]) => diffRecipes(prev, next))
        .filter(objectHasDiff),
    },
  };
}

interface ListDiff<T> {
  added: T[];
  removed: T[];
  existing: [prev: T, next: T][];
}

function diffKeyedList<T, K>(
  prev: readonly T[],
  next: readonly T[],
  getKey: (value: T) => K
): ListDiff<T> {
  const existing: [T, T][] = [];
  const added: T[] = [];
  const removed = new Map<K, T>();

  for (const item of prev) {
    const key = getKey(item);
    removed.set(key, item);
  }

  for (const item of next) {
    const key = getKey(item);
    const prevItem = removed.get(key);
    if (prevItem !== undefined) {
      removed.delete(key);
      existing.push([prevItem, item]);
    } else {
      added.push(item);
    }
  }

  return {
    added,
    removed: Array.from(removed.values()),
    existing,
  };
}

function diffRecipes(prev: Recipe, next: Recipe): RecipeObjectDiff {
  return {
    id: next.id,
    ...diffObjects(prev as unknown as AnyObject, next as unknown as AnyObject),
  };
}

interface AnyObject {
  readonly [key: string]: unknown;
}

function diffObjects(prev: AnyObject, next: AnyObject): ObjectDiff {
  const changed: ChangedField[] = [];
  const added: AddedField[] = [];
  const removed = new Map<string, RemovedField>();

  for (const [key, value] of Object.entries(prev)) {
    removed.set(key, { key, prev: value });
  }

  for (const [key, value] of Object.entries(next)) {
    const prevEntry = removed.get(key);
    if (prevEntry) {
      const prevValue = prevEntry.prev;
      removed.delete(key);
      if (value !== prevValue) {
        let change: ChangedField;
        if (isDiffableObject(prevValue) && isDiffableObject(value)) {
          const sub = diffObjects(prevValue, value);
          if (!objectHasDiff(sub)) {
            continue;
          }

          change = { key, prev: prevValue, next: value, sub };
        } else {
          change = { key, prev: prevValue, next: value };
        }
        changed.push(change);
      }
    } else {
      added.push({ key, next: value });
    }
  }

  return {
    isArray: Array.isArray(prev) && Array.isArray(next),
    added,
    removed: Array.from(removed.values()),
    changed,
  };
}

function isDiffableObject(value: unknown): value is AnyObject {
  return value != null && typeof value === 'object';
}

function objectHasDiff(diff: ObjectDiff): boolean {
  return (
    diff.added.length > 0 ||
    diff.removed.length > 0 ||
    diff.changed.length > 0
  );
}
