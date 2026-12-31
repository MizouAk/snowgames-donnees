import React, { useCallback, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import { resolveProductImage } from "../config/api";
import "./PcCaseVisual.css";

function resolveSlotProducts(slotId, build) {
  if (slotId === "storage") {
    const s = build.storage || {};
    return [s.ssd, s.hdd].filter(Boolean);
  }
  if (slotId === "cooling") {
    return Array.isArray(build.cooling) ? build.cooling.filter(Boolean) : [];
  }
  return build[slotId] ? [build[slotId]] : [];
}

const SLOT_ORDER = [
  { id: "cpu", gridClass: "pc-bento-tile--cpu", icon: "🧠" },
  { id: "cooling", gridClass: "pc-bento-tile--cooling", icon: "❄️" },
  { id: "ram", gridClass: "pc-bento-tile--ram", icon: "⚡" },
  { id: "motherboard", gridClass: "pc-bento-tile--mobo", icon: "🧩" },
  { id: "storage", gridClass: "pc-bento-tile--storage", icon: "💾" },
  { id: "gpu", gridClass: "pc-bento-tile--gpu", icon: "🎮" },
  { id: "psu", gridClass: "pc-bento-tile--psu", icon: "🔌" },
  { id: "case", gridClass: "pc-bento-tile--case", icon: "🗄️" },
];

/**
 * Bento-style build board (alternative to the layered “open case” view).
 * Same props as before — drop-in replacement for PCBuilder.
 */
function PcCaseVisual({
  build,
  selectedCategory,
  onSelectCategory,
  componentStatus = {},
  currency,
  t,
}) {
  const [tooltip, setTooltip] = useState(null);

  const priceStr = useCallback(
    (p) => (p ? `${Number(p.price).toFixed(2)} ${currency}` : ""),
    [currency]
  );

  const labelFor = useCallback((id) => t(`pcBuilder.categories.${id}`), [t]);

  const handleHover = useCallback(
    (e, slotId, product, label) => {
      const title = product?.name || label;
      const price = product ? priceStr(product) : "";
      setTooltip({
        x: e.clientX,
        y: e.clientY,
        title,
        price,
        slotId,
      });
    },
    [priceStr]
  );

  const handleLeave = useCallback(() => setTooltip(null), []);

  const slots = useMemo(
    () =>
      SLOT_ORDER.map((s) => ({
        ...s,
        label: labelFor(s.id),
        products: resolveSlotProducts(s.id, build),
        status: componentStatus[s.id],
        active: selectedCategory === s.id,
      })),
    [build, componentStatus, selectedCategory, labelFor]
  );

  return (
    <div className="pc-build-board">
      <div className="pc-build-board-head">
        <h3 className="pc-build-board-title">{t("pcBuilder.visual.previewTitle")}</h3>
        <p className="pc-build-board-sub">{t("pcBuilder.visual.boardSubtitle")}</p>
      </div>

      <div className="pc-bento-grid" role="group" aria-label={t("pcBuilder.visual.previewTitle")}>
        {slots.map(({ id, gridClass, icon, label, products, status, active }) => {
          const leadProduct = products[0];
          const img = resolveProductImage(leadProduct);
          const filled = products.length > 0;
          const title = filled ? products.map((p) => p.name).join(" + ") : label;
          const statusClass =
            status === "incompatible" ? "pc-bento-tile--bad" : status === "warning" ? "pc-bento-tile--warn" : "";

          return (
            <button
              key={id}
              type="button"
              className={`pc-bento-tile ${gridClass} ${statusClass} ${active ? "pc-bento-tile--active" : ""} ${
                filled ? "pc-bento-tile--filled" : ""
              }`}
              onClick={() => onSelectCategory(id)}
              onMouseEnter={(e) => handleHover(e, id, leadProduct, title)}
              onMouseMove={(e) => handleHover(e, id, leadProduct, title)}
              onMouseLeave={handleLeave}
              aria-label={label}
              aria-current={active ? "true" : undefined}
            >
              <span className="pc-bento-tile-head">
                <span className="pc-bento-tile-icon" aria-hidden="true">
                  {icon}
                </span>
                <span className="pc-bento-tile-cat">{label}</span>
              </span>
              <span className="pc-bento-tile-body">
                {img ? (
                  <img src={img} alt="" className="pc-bento-tile-img" loading="lazy" decoding="async" />
                ) : (
                  <span className="pc-bento-tile-empty">{t("pcBuilder.visual.pickPart")}</span>
                )}
              </span>
              <span className="pc-bento-tile-foot">
                {filled ? (
                  <span className="pc-bento-tile-name">{title}</span>
                ) : (
                  <span className="pc-bento-tile-dash">—</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <p className="pc-build-board-hint">{t("pcBuilder.visual.clickSlot")}</p>

      {tooltip && (
        <Box
          component="div"
          className="pc-build-board-tooltip"
          sx={{
            left: Math.min(
              tooltip.x + 14,
              typeof window !== "undefined" ? window.innerWidth - 240 : tooltip.x
            ),
            top: tooltip.y + 12,
          }}
        >
          <strong>{tooltip.title}</strong>
          {tooltip.price ? <span className="pc-build-board-tooltip-price">{tooltip.price}</span> : null}
        </Box>
      )}
    </div>
  );
}

export default PcCaseVisual;
