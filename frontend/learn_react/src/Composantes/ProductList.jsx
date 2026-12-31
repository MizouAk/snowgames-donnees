import React from "react";
import PCBuilderProductCard from "./PCBuilderProductCard";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";

function ProductList({
  products,
  selectedCategory,
  selectedProductIds = [],
  loading,
  onSelectProduct,
}) {
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="pc-builder-panel">
        <h3 className="pc-builder-panel-title">{t("pcBuilder.productsTitle")}</h3>
        <div className="pc-skeleton-grid">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="pc-skeleton-card" />
          ))}
        </div>
      </div>
    );
  }

  if (!products.length) {
    return (
      <div className="pc-builder-panel">
        <h3 className="pc-builder-panel-title">{t("pcBuilder.productsTitle")}</h3>
        <div className="pc-state-message">
          {t("pcBuilder.noProducts", { category: selectedCategory.toUpperCase() })}
        </div>
      </div>
    );
  }

  return (
    <div className="pc-builder-panel">
      <h3 className="pc-builder-panel-title">{t("pcBuilder.productsTitle")}</h3>
      <AnimatePresence mode="wait">
        <motion.div
          key={selectedCategory}
          className="pc-products-grid"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
        >
          {products.map((product, index) => (
            <PCBuilderProductCard
              key={product.id}
              product={product}
              selected={selectedProductIds.includes(product.id)}
              onSelect={onSelectProduct}
              disabled={loading}
              index={index}
            />
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export default ProductList;
