import { useTranslation } from "react-i18next";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import CategoriesGrid from "../Composantes/CategoriesGrid";
import "./SnowCategories.css";

function SnowCategories() {
  const { t } = useTranslation();

  return (
    <div className="snow-categories-page">
      <Navbar />
      <section className="snow-categories-hero">
        <h1>
          <span className="nav-subtitle">Snow</span> Categories
        </h1>
      </section>
      <CategoriesGrid
        className="cat-grid-light"
        title={t("snowCategories.title")}
        subtitle={t("snowCategories.subtitle")}
      />
      <Footer />
    </div>
  );
}

export default SnowCategories;
