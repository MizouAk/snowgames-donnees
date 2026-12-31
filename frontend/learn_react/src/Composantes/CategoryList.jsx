import React from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";

function CategoryList({ categories, selectedCategory, onSelectCategory, loading, componentStatus, horizontal = false }) {
  const { t } = useTranslation();

  return (
    <div className={`pc-builder-panel ${horizontal ? "pc-category-panel--horizontal" : ""}`}>
      <h3 className="pc-builder-panel-title">{t("pcBuilder.categoriesTitle")}</h3>
      <div
        className={`pc-category-list ${horizontal ? "pc-category-list--horizontal" : ""}`}
        role="tablist"
        aria-label={t("pcBuilder.categoryAria")}
      >
        {categories.map((category) => {
          const status = componentStatus?.[category.id];
          return (
            <motion.button
              key={category.id}
              className={`pc-category-btn ${selectedCategory === category.id ? "active" : ""} ${
                status ? `pc-category-${status}` : ""
              }`}
              onClick={() => onSelectCategory(category.id)}
              type="button"
              role="tab"
              aria-selected={selectedCategory === category.id}
              disabled={loading}
              whileHover={horizontal ? { y: -2 } : { x: 3 }}
              whileTap={{ scale: 0.98 }}
            >
              <span className="pc-category-icon" aria-hidden="true">
                {category.icon}
              </span>
              <span>{category.label}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export default CategoryList;
