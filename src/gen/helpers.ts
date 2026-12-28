import { readFileSync } from 'node:fs';
import {
  EntityId,
  EntityMap,
  EntityPrototype,
  MicrowaveMealRecipe,
  StackId,
  StackMap,
} from './prototypes';
import { ResolvedEntityMap } from './types';

/**
 * Synchronously reads a file as a string, assuming its contents are UTF-8,
 * and strips the BOM (byte-order mark) if present.
 */
export const readFileTextWithoutTheStupidBOM = (path: string): string => {
  const text = readFileSync(path, 'utf-8');
  return text.replace(/^\uFEFF/, '');
};

export function* entityAndAncestors(
  entity: EntityPrototype,
  allEntities: EntityMap
): Generator<EntityPrototype, void, undefined> {
  // Traverse the entity's ancestors *first*, so the entity can override
  // properties later.
  for (const parentId of parents(entity)) {
    const parent = allEntities.get(parentId);
    if (!parent) {
      console.warn(`Entity '${entity.id}' has unknown parent '${parentId}'`);
      continue;
    }
    yield* entityAndAncestors(parent, allEntities);
  }

  yield entity;
}

function* parents(
  entity: EntityPrototype
): Generator<EntityId, void, undefined> {
  const { parent } = entity;
  if (typeof parent === 'string') {
    yield parent;
  } else if (Array.isArray(parent)) {
    // The game processes parents from right to left. That is, the leftmost
    // parent takes precedence over the rightmost.
    for (let i = parent.length - 1; i >= 0; i--) {
      yield parent[i];
    }
  }
  // Otherwise, nothing
}

export function microwaveRecipeResult(
  recipe: MicrowaveMealRecipe
): [EntityId, number | undefined] {
  if (typeof recipe.result !== 'string') {
    // Euphoria
    // TODO: support different result entity IDs
    const first = recipe.result[0];
    if (!recipe.result.every(x => x === first)) {
      throw new Error(`Recipe ${recipe.id}: result entities are not all the same`);
    }
    return [first, recipe.result.length];
  }
  return [recipe.result, recipe.resultCount];
}

export function totalSolidResultQty(
  id: EntityId,
  declaredQty: number | undefined,
  allEntities: ResolvedEntityMap
): number | undefined {
  const entity = allEntities.get(id)!;
  const total = (entity.stackCount ?? 1) * (declaredQty ?? 1);
  if (total === 0) {
    throw new Error(`Entity ${id}: stack ${entity.stackCount} * ${declaredQty} makes 0`);
  }
  // Quantity 1 is the default, so we don't store it.
  return total > 1 ? total : undefined;
}

export function* recipeSolids(
  recipe: MicrowaveMealRecipe,
  stacks: StackMap,
  anyRecipeHasStacks: boolean
): Generator<[EntityId, number]> {
  if (recipe.solids) {
    for (const [id, qty] of Object.entries(recipe.solids)) {
      const stack = !anyRecipeHasStacks && stacks.get(id as StackId);
      if (stack) {
        yield [stack.spawn, qty];
      } else {
        yield [id as EntityId, qty];
      }
    }
  }
  if (recipe.stacks) {
    for (const [id, qty] of Object.entries(recipe.stacks)) {
      const stack = stacks.get(id as StackId);
      if (stack) {
        yield [stack.spawn, qty];
      }
    }
  }
}

export interface MapToObjectFn {
  <K extends string, V>(map: ReadonlyMap<K, V>): Record<K, V>;
  <K extends string, V, W>(
    map: ReadonlyMap<K, V>,
    mapValue: (value: V, key: K) => W
  ): Record<K, W>;
}

export const mapToObject = (<K extends string, V, W = V>(
  map: ReadonlyMap<K, V>,
  mapValue?: (value: V, key: K) => W
): Record<K, W> => {
  if (!mapValue) {
    // If mapValue is absent, then V = W, so we can do this.
    mapValue = ((v: V) => v) as unknown as (value: V) => W;
  }

  const result: Record<K, W> = {} as Record<K, W>;
  for (const [key, value] of map) {
    result[key] = mapValue(value, key);
  }
  return result;
}) as MapToObjectFn;
