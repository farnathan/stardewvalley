/**
 * Dados do jogo usados só por Busca, Coleções, Perfeição e Configurações (carregados junto
 * com essas telas, não na abertura do site).
 */
import collectionsJson from "./1.6/collections.json";
import craftingRecipesJson from "./1.6/crafting-recipes.json";
import perfectionJson from "./1.6/perfection.json";
import recipesJson from "./1.6/recipes.json";
import type { Collections, CraftingRecipe, PerfectionCategory, Recipe } from "./schema.ts";

export const recipes = recipesJson as Recipe[];
export const recipeByItemId = new Map(recipes.map((r) => [r.itemId, r]));
export const collections = collectionsJson as Collections;
export const perfection = perfectionJson as PerfectionCategory[];
export const craftingRecipes = craftingRecipesJson as CraftingRecipe[];
export const craftingByKey = new Map(craftingRecipes.map((r) => [r.key, r]));
/** Item de coleção de criação (nome, imagem) por key. */
export const craftingEntryByKey = new Map(collections.crafting.map((e) => [e.key, e]));
