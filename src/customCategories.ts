export const MAX_CUSTOM_CATEGORIES = 20;
export const MAX_CUSTOM_CATEGORY_NAME_LENGTH = 40;
export const MAX_TOTAL_CATEGORIES = 40;

export const normalizeCategoryName = (value: string) =>
  value.trim().replace(/\s+/g, " ");

export const getCategoryComparisonKey = (value: string) =>
  normalizeCategoryName(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

export const parseCustomCategoryNames = (
  value: string,
  existingNames: string[] = [],
) => {
  const usedNames = new Set(existingNames.map(getCategoryComparisonKey));
  const categories: string[] = [];

  for (const candidate of value.split(/[,\n]+/)) {
    const name = normalizeCategoryName(candidate).slice(
      0,
      MAX_CUSTOM_CATEGORY_NAME_LENGTH,
    );
    const key = getCategoryComparisonKey(name);

    if (!name || usedNames.has(key)) {
      continue;
    }

    usedNames.add(key);
    categories.push(name);

    if (categories.length === MAX_CUSTOM_CATEGORIES) {
      break;
    }
  }

  return categories;
};
