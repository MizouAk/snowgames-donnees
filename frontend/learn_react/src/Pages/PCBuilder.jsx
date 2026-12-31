import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import CategoryList from "../Composantes/CategoryList";
import ProductList from "../Composantes/ProductList";
import BuildSummary from "../Composantes/BuildSummary";
import PcCaseVisual from "../Composantes/PcCaseVisual";
import { api, fetchAPI } from "../config/api";
import "./PCBuilder.css";

/** Required for “Continue” to review (cooling is optional). */
const REQUIRED_BUILD_KEYS = ["cpu", "gpu", "ram", "storage", "motherboard", "psu", "case"];
const PRODUCTS_PER_PAGE = 6;

const BUILDER_CATEGORY_IDS = [
  { id: "motherboard", icon: "🧩" },
  { id: "cpu", icon: "🧠" },
  { id: "gpu", icon: "🎮" },
  { id: "ram", icon: "⚡" },
  { id: "psu", icon: "🔌" },
  { id: "storage", icon: "💾" },
  { id: "case", icon: "🗄️" },
  { id: "cooling", icon: "❄️" },
];

function detectStorageKind(product) {
  // Use name first (description often contains both HDD/SSD keywords and causes false matches).
  const name = `${product?.name || ""}`.toLowerCase();
  const desc = `${product?.description || ""}`.toLowerCase();
  const text = `${name} ${desc}`;

  // HDD indicators
  if (
    name.includes("hdd") ||
    name.includes("hard disk") ||
    name.includes("7200rpm") ||
    name.includes("5400rpm") ||
    (/\b\d+tb\b/.test(name) && !name.includes("ssd"))
  ) {
    return "hdd";
  }

  // SSD indicators
  if (
    name.includes("ssd") ||
    name.includes("nvme") ||
    name.includes("m.2") ||
    name.includes("pcie")
  ) {
    return "ssd";
  }

  // Fallbacks from description only when name is inconclusive.
  if (text.includes("hdd") || text.includes("hard disk") || text.includes("rpm")) return "hdd";
  if (text.includes("ssd") || text.includes("nvme") || text.includes("m.2")) return "ssd";

  // Default to SSD for unknown modern drives.
  return "ssd";
}

function PCBuilder() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState("cpu");
  const [products, setProducts] = useState([]);
  const [build, setBuild] = useState({});
  const [loading, setLoading] = useState(false);
  const [activeStorageSlot, setActiveStorageSlot] = useState("ssd");
  const [compatibility, setCompatibility] = useState({
    global_status: "compatible",
    estimated_total_power: null,
    checks: [],
    component_status: {},
    suggestions: {},
  });
  const [compatibilityLoading, setCompatibilityLoading] = useState(false);
  const [productPage, setProductPage] = useState(1);

  const builderCategories = useMemo(
    () =>
      BUILDER_CATEGORY_IDS.map((row) => ({
        ...row,
        label: t(`pcBuilder.categories.${row.id}`),
      })),
    [t]
  );

  useEffect(() => {
    const fetchProductsByType = async () => {
      setLoading(true);
      try {
        const res = await fetchAPI(api.productsByType(selectedCategory));
        setProducts(Array.isArray(res?.data) ? res.data : []);
      } catch (error) {
        console.error("Failed to fetch PC builder products:", error);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProductsByType();
  }, [selectedCategory]);

  useEffect(() => {
    setProductPage(1);
  }, [selectedCategory, activeStorageSlot]);

  const handleSelectProduct = (product) => {
    setBuild((prev) => {
      if (selectedCategory === "storage") {
        const prevStorage = prev.storage && typeof prev.storage === "object" ? prev.storage : {};
        return {
          ...prev,
          storage: {
            ...prevStorage,
            [activeStorageSlot]: product,
          },
        };
      }
      if (selectedCategory === "cooling") {
        const prevCooling = Array.isArray(prev.cooling) ? prev.cooling : [];
        const exists = prevCooling.some((item) => item.id === product.id);
        if (exists) {
          return {
            ...prev,
            cooling: prevCooling.filter((item) => item.id !== product.id),
          };
        }
        if (prevCooling.length >= 2) {
          return {
            ...prev,
            cooling: [...prevCooling.slice(1), product],
          };
        }
        return {
          ...prev,
          cooling: [...prevCooling, product],
        };
      }
      return {
        ...prev,
        [selectedCategory]: product,
      };
    });
  };

  const handleContinue = () => {
    localStorage.setItem("pcBuilderBuild", JSON.stringify(build));
    navigate("/pc-builder/review");
  };

  const handleRemove = (categoryId) => {
    setBuild((prev) => {
      const next = { ...prev };
      if (categoryId === "storage") {
        delete next.storage;
      } else if (categoryId === "cooling") {
        delete next.cooling;
      } else {
        delete next[categoryId];
      }
      return next;
    });
  };

  const selectedProductIds = useMemo(() => {
    if (selectedCategory === "storage") {
      const s = build.storage || {};
      return [s.ssd?.id, s.hdd?.id].filter(Boolean);
    }
    if (selectedCategory === "cooling") {
      return (build.cooling || []).map((i) => i.id).filter(Boolean);
    }
    return build[selectedCategory]?.id ? [build[selectedCategory].id] : [];
  }, [build, selectedCategory]);

  const visibleProducts = useMemo(() => {
    if (selectedCategory !== "storage") return products;
    return products.filter((product) => detectStorageKind(product) === activeStorageSlot);
  }, [products, selectedCategory, activeStorageSlot]);

  const productPageCount = Math.max(1, Math.ceil(visibleProducts.length / PRODUCTS_PER_PAGE));
  const pagedProducts = useMemo(() => {
    const safePage = Math.min(productPage, productPageCount);
    const start = (safePage - 1) * PRODUCTS_PER_PAGE;
    return visibleProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [visibleProducts, productPage, productPageCount]);

  useEffect(() => {
    if (selectedCategory !== "storage") return;
    const hasSsd = Boolean(build.storage?.ssd);
    const hasHdd = Boolean(build.storage?.hdd);
    if (!hasSsd) setActiveStorageSlot("ssd");
    else if (!hasHdd) setActiveStorageSlot("hdd");
  }, [selectedCategory, build.storage?.ssd, build.storage?.hdd]);

  const total = useMemo(() => {
    return Object.values(build).reduce((sum, product) => {
      if (Array.isArray(product)) {
        return sum + product.reduce((acc, item) => acc + Number(item?.price || 0), 0);
      }
      if (product && typeof product === "object" && ("ssd" in product || "hdd" in product)) {
        return sum + Number(product.ssd?.price || 0) + Number(product.hdd?.price || 0);
      }
      return sum + Number(product?.price || 0);
    }, 0);
  }, [build]);
  const selectedCount = useMemo(() => {
    return Object.values(build).reduce((count, product) => {
      if (Array.isArray(product)) return count + product.length;
      if (product && typeof product === "object" && ("ssd" in product || "hdd" in product)) {
        return count + (product.ssd ? 1 : 0) + (product.hdd ? 1 : 0);
      }
      return count + (product ? 1 : 0);
    }, 0);
  }, [build]);
  const isBuildComplete = useMemo(
    () =>
      REQUIRED_BUILD_KEYS.every((key) => {
        if (key === "storage") {
          return Boolean(build.storage?.ssd) && Boolean(build.storage?.hdd);
        }
        return Boolean(build[key]);
      }),
    [build]
  );

  useEffect(() => {
    const componentIds = Object.fromEntries(
      Object.entries(build)
        .map(([type, product]) => {
          if (type === "storage") return [type, product?.ssd?.id || product?.hdd?.id || null];
          if (type === "cooling") return [type, Array.isArray(product) ? product[0]?.id || null : null];
          return [type, product?.id || null];
        })
        .filter(([, id]) => Boolean(id))
    );

    if (!Object.keys(componentIds).length) {
      setCompatibility({
        global_status: "compatible",
        estimated_total_power: null,
        checks: [],
        component_status: {},
        suggestions: {},
      });
      return;
    }

    let cancelled = false;
    const timeoutId = setTimeout(async () => {
      setCompatibilityLoading(true);
      try {
        const res = await fetchAPI(api.pcBuilderCompatibility, {
          method: "POST",
          body: JSON.stringify(componentIds),
        });
        if (!cancelled) {
          setCompatibility(res?.data ?? {
            global_status: "compatible",
            estimated_total_power: null,
            checks: [],
            component_status: {},
            suggestions: {},
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to run compatibility checks:", error);
          const backendMessage =
            typeof error?.message === "string" && error.message.trim().length
              ? error.message.trim()
              : t("pcBuilder.compatUnavailable");
          setCompatibility((prev) => ({
            ...prev,
            global_status: "warning",
            checks: [
              {
                type: "compatibility_api",
                status: "warning",
                message: backendMessage,
                affected_components: [],
              },
            ],
          }));
        }
      } finally {
        if (!cancelled) setCompatibilityLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [build, t, i18n.language]);

  return (
    <>
      <Navbar />

      <div className="pc-builder-page">
        <div className="pc-builder-header">
          <h1>
            <strong><span className="nav-subtitle">Snow</span> Builder</strong>
          </h1>
          <p>{t("pcBuilder.subtitle")}</p>
        </div>

        <div className="pc-builder-layout">
          <div className="pc-case-column">
            <PcCaseVisual
              build={build}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              componentStatus={compatibility.component_status || {}}
              currency={t("common.currency")}
              t={t}
            />
          </div>

          <div className="pc-center-stack">
            <CategoryList
              categories={builderCategories}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              loading={loading}
              componentStatus={compatibility.component_status || {}}
            />
            <div className="pc-center-products">
              {selectedCategory === "storage" && (
                <div className="pc-builder-panel pc-storage-slot-panel">
                  <h4 className="pc-storage-slot-title">Choose storage slot</h4>
                  <div className="pc-storage-slot-switch">
                    <button
                      type="button"
                      className={`pc-storage-slot-btn ${activeStorageSlot === "ssd" ? "active" : ""}`}
                      onClick={() => setActiveStorageSlot("ssd")}
                    >
                      SSD {build.storage?.ssd ? "✓" : ""}
                    </button>
                    <button
                      type="button"
                      className={`pc-storage-slot-btn ${activeStorageSlot === "hdd" ? "active" : ""}`}
                      onClick={() => setActiveStorageSlot("hdd")}
                    >
                      HDD {build.storage?.hdd ? "✓" : ""}
                    </button>
                  </div>
                </div>
              )}
              <ProductList
                products={pagedProducts}
                selectedCategory={selectedCategory}
                selectedProductIds={selectedProductIds}
                loading={loading}
                onSelectProduct={handleSelectProduct}
              />
              {!loading && visibleProducts.length > PRODUCTS_PER_PAGE && (
                <div className="pc-builder-pagination">
                  <button
                    type="button"
                    className="pc-builder-page-btn"
                    disabled={productPage <= 1}
                    onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                  >
                    {t("common.prev")}
                  </button>
                  <span className="pc-builder-page-indicator">
                    {t("pcBuilder.pageIndicator", {
                      page: Math.min(productPage, productPageCount),
                      pages: productPageCount,
                    })}
                  </span>
                  <button
                    type="button"
                    className="pc-builder-page-btn"
                    disabled={productPage >= productPageCount}
                    onClick={() => setProductPage((p) => Math.min(productPageCount, p + 1))}
                  >
                    {t("common.next")}
                  </button>
                </div>
              )}
            </div>
          </div>

          <aside className="pc-right">
            <BuildSummary
              categories={builderCategories}
              build={build}
              totalDisplay={total}
              selectedCount={selectedCount}
              onRemove={handleRemove}
              compatibility={compatibility}
              compatibilityLoading={compatibilityLoading}
              requiredKeys={REQUIRED_BUILD_KEYS}
              onContinue={isBuildComplete ? handleContinue : null}
              focusedCategoryId={selectedCategory}
              onCategorySelect={setSelectedCategory}
            />
          </aside>
        </div>
      </div>

      <Footer />
    </>
  );
}

export default PCBuilder;
