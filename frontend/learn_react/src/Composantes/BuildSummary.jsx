import React from "react";
import { AnimatePresence, motion, useSpring } from "framer-motion";
import { useTranslation } from "react-i18next";

function AnimatedTotal({ value, currency }) {
  const spring = useSpring(value, { stiffness: 130, damping: 20, mass: 0.45 });
  const [display, setDisplay] = React.useState(value);

  React.useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  React.useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      setDisplay(latest);
    });
    return unsubscribe;
  }, [spring]);

  return (
    <strong>
      {display.toFixed(2)} {currency}
    </strong>
  );
}

function BuildSummary({
  categories,
  build,
  totalDisplay,
  selectedCount,
  onRemove,
  compatibility,
  compatibilityLoading,
  requiredKeys = null,
  onContinue = null,
  focusedCategoryId = null,
  onCategorySelect = null,
}) {
  const { t } = useTranslation();
  const currency = t("common.currency");

  const statusMeta = {
    compatible: { icon: "✅", label: t("pcBuilder.compatible") },
    warning: { icon: "⚠️", label: t("pcBuilder.warning") },
    incompatible: { icon: "❌", label: t("pcBuilder.incompatible") },
  };

  const coreFilled = requiredKeys?.filter((k) => build[k])?.length ?? null;
  const coreTotal = requiredKeys != null ? requiredKeys.length : null;
  const global = compatibility?.global_status || "compatible";
  const checks = compatibility?.checks || [];
  const estimatedPower = compatibility?.estimated_total_power;
  const suggestions = compatibility?.suggestions || {};

  const labelForType = (type) => {
    const key = `pcBuilder.categories.${type}`;
    const tr = t(key);
    return tr === key ? String(type).toUpperCase() : tr;
  };

  const selectedItemsForCategory = (categoryId) => {
    const value = build[categoryId];
    if (!value) return [];
    if (categoryId === "storage") {
      return [value.ssd, value.hdd].filter(Boolean);
    }
    if (categoryId === "cooling") {
      return Array.isArray(value) ? value : [];
    }
    return [value];
  };

  return (
    <div className="pc-builder-panel pc-summary-panel">
      <h3 className="pc-builder-panel-title">{t("pcBuilder.yourBuild")}</h3>
      <p className="pc-summary-subtitle">
        {coreFilled !== null && coreTotal !== null
          ? `${t("pcBuilder.corePartsProgress", { filled: coreFilled, total: coreTotal })} · `
          : ""}
        {t("pcBuilder.slotsProgress", {
          selected: selectedCount,
          total: categories.length,
        })}
      </p>
      <motion.div
        className={`pc-compat-pill pc-compat-${global}`}
        initial={{ opacity: 0.8, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
      >
        <span>{statusMeta[global]?.icon}</span>
        <strong>{statusMeta[global]?.label}</strong>
        {compatibilityLoading && <small>{t("pcBuilder.checking")}</small>}
      </motion.div>
      <div className="pc-summary-list">
        {categories.map((category) => {
          const selectedItems = selectedItemsForCategory(category.id);
          const selected = selectedItems.length > 0;
          const itemStatus = compatibility?.component_status?.[category.id];
          return (
            <motion.div
              key={category.id}
              className={`pc-summary-item ${itemStatus ? `pc-summary-${itemStatus}` : ""} ${
                focusedCategoryId === category.id ? "pc-summary-item--focused" : ""
              }`}
              layout
            >
              <div
                className={onCategorySelect ? "pc-summary-item-hit" : ""}
                onClick={() => onCategorySelect?.(category.id)}
              >
                <div className="pc-summary-header">
                  <span className="pc-summary-category">
                    <span aria-hidden="true">{category.icon}</span> {category.label}
                  </span>
                  {selected && (
                    <motion.button
                      className="pc-remove-btn"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove(category.id);
                      }}
                      whileTap={{ scale: 0.92 }}
                    >
                      x
                    </motion.button>
                  )}
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {selected ? (
                    <motion.div
                      key={`selected-${category.id}-${selectedItems.map((s) => s.id).join("-")}`}
                      className="pc-summary-product"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18 }}
                    >
                      {selectedItems.map((item) => (
                        <p className="pc-summary-name" key={item.id}>
                          {item.name}
                        </p>
                      ))}
                      <p className="pc-summary-price">
                        {selectedItems
                          .reduce((sum, item) => sum + Number(item?.price || 0), 0)
                          .toFixed(2)}{" "}
                        {currency}
                      </p>
                      <span className="pc-summary-replace">{t("pcBuilder.replaceHint")}</span>
                    </motion.div>
                  ) : (
                    <motion.p
                      key={`empty-${category.id}`}
                      className="pc-summary-empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      {t("pcBuilder.noneSelected", { label: category.label })}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>

      {checks.length > 0 && (
        <div className="pc-checks-list">
          <AnimatePresence>
            {checks.map((check) => (
              <motion.div
                key={`${check.type}-${check.message}`}
                className={`pc-check-item pc-check-${check.status}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                <span>{statusMeta[check.status]?.icon}</span>
                <p>{check.message}</p>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {estimatedPower !== null && (
        <p className="pc-power-estimation">
          {t("pcBuilder.estimatedPower", { watts: estimatedPower })}
        </p>
      )}

      {Object.keys(suggestions).length > 0 && (
        <div className="pc-suggestions">
          <h4>{t("pcBuilder.suggestedAlternatives")}</h4>
          {Object.entries(suggestions).map(([type, list]) => (
            <p key={type}>
              <strong>{labelForType(type)}:</strong>{" "}
              {Array.isArray(list) && list.length
                ? list.map((item) => item.name).join(", ")
                : t("pcBuilder.noSuggestion")}
            </p>
          ))}
        </div>
      )}

      <div className="pc-total">
        <span>{t("pcBuilder.total")}</span>
        <AnimatedTotal value={totalDisplay} currency={currency} />
      </div>

      {typeof onContinue === "function" && (
        <div className="pc-continue-wrap">
          <button type="button" className="pc-continue-btn" onClick={onContinue}>
            {t("pcBuilder.continue")}
          </button>
        </div>
      )}
    </div>
  );
}

export default BuildSummary;
