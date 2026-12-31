import React from "react";
import { resolveProductImage } from "../config/api";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";

function PCBuilderProductCard({ product, selected, onSelect, disabled, index = 0 }) {
  const { t } = useTranslation();
  const image = resolveProductImage(product);
  const currency = t("common.currency");

  return (
    <motion.article
      className={`pc-product-card ${selected ? "selected" : ""}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{
        opacity: 1,
        y: 0,
        boxShadow: selected
          ? "0 0 0 3px rgba(99, 102, 241, 0.24), 0 14px 30px rgba(15, 23, 42, 0.12)"
          : "0 8px 16px rgba(15, 23, 42, 0.06)",
      }}
      whileHover={{ scale: 1.02, y: -3 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.05, 0.35) }}
    >
      <div className="pc-product-image-wrap">
        {image ? (
          <img src={image} alt={product.name} className="pc-product-image" />
        ) : (
          <div className="pc-product-image-fallback">{t("pcBuilder.noImage")}</div>
        )}
      </div>

      <h4 className="pc-product-name">{product.name}</h4>
      <p className="pc-product-price">
        {Number(product.price).toFixed(2)} {currency}
      </p>

      <motion.button
        type="button"
        className={`pc-select-btn ${selected ? "is-selected" : ""}`}
        onClick={() => onSelect(product)}
        disabled={disabled}
        whileTap={{ scale: 0.96 }}
      >
        {selected ? t("pcBuilder.selected") : t("pcBuilder.select")}
      </motion.button>
    </motion.article>
  );
}

export default PCBuilderProductCard;
