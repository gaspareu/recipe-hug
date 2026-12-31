import type { Tm7StepParams } from '@/lib/thermomix/reference';

export interface Ingredient {
  name: string;
  category?: string;
  quantity: number;
  unit: string;
  /** Préparation (« émincé », « en dés »…) — enrichit le rendu guided cooking. */
  preparation?: string;
}

export interface Step {
  order: number;
  text: string;
  /** Titre court de l'étape (« Cuire les œufs »). Généré par l'agent ; absent sur les recettes anciennes. */
  title?: string;
  /**
   * Noms des ingrédients utilisés pendant cette étape. Les noms reprennent
   * ceux de `Recipe.ingredients` ; le mode cuisine utilise une détection
   * textuelle de secours pour les recettes historiques.
   */
  ingredient_names?: string[];
  duration_minutes?: number;
  parallel_with?: number[];
  /**
   * Compatibilité avec les recettes historiques et les copies Cookidoo.
   * Les nouvelles recettes classiques du Livre ne génèrent pas ce champ.
   */
  tm7?: Tm7StepParams;
}


export type RecipeStatus = 'draft' | 'tested' | 'validated' | 'archived';
export type RecipeEntryKind = 'preparation' | 'complete_dish';

export interface Recipe {
  id: string;
  user_id: string;
  title: string;
  status: RecipeStatus;
  entry_kind: RecipeEntryKind | null;
  is_favorite: boolean;
  servings: number | null;
  ingredients: Ingredient[];
  steps: Step[];
  season: string | null;
  nutrition_tags: string[] | null;
  calorie_score: number | null;
  ai_summary: string | null;
  source_type: 'manual' | 'image' | 'ai';
  source_image_url: string | null;
  created_at: string;
  updated_at: string;
  last_cooked_at?: string | null;
}

export type RecipeFormData = Omit<Recipe, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'last_cooked_at' | 'entry_kind'> & {
  entry_kind?: RecipeEntryKind | null;
};
