/** Árvores frutíferas (página Fruit Trees da wiki). */
import fruitTreesJson from "./1.6/fruit-trees.json";
import type { FruitTrees } from "./schema.ts";

export const fruitTreesData = fruitTreesJson as FruitTrees;
export const fruitTreeById = new Map(fruitTreesData.trees.map((t) => [t.id, t]));
