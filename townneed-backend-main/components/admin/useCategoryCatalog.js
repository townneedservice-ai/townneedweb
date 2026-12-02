"use client";

import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { categories as fallbackCategories } from "@/lib/site-data";

export function useCategoryCatalog() {
  const [catalog, setCatalog] = useState({ categories: fallbackCategories, subcategories: [] });

  useEffect(() => {
    let active = true;

    const loadCategories = async () => {
      try {
        const result = await apiJson("/api/v1/meta");
        if (!active) return;
        setCatalog({
          categories: Array.isArray(result.categories) && result.categories.length > 0 ? result.categories : fallbackCategories,
          subcategories: Array.isArray(result.subcategories) ? result.subcategories : [],
        });
      } catch (_error) {
        if (active) setCatalog({ categories: fallbackCategories, subcategories: [] });
      }
    };

    void loadCategories();

    const refresh = () => void loadCategories();
    window.addEventListener("townneed:catalog-updated", refresh);
    return () => {
      active = false;
      window.removeEventListener("townneed:catalog-updated", refresh);
    };
  }, []);

  return catalog;
}
