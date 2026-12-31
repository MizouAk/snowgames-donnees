import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import "./ErrorPages.css";

function NotFound() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <>
      <Navbar />
      <div className="error-container">
        <div className="error-content">
          <h1 className="error-code">404</h1>
          <p className="error-message">{t("errors.404")}</p>
          <p className="error-description">{t("errors.notFoundDescription")}</p>
          <div className="error-info">
            <p>
              <strong>{t("errors.httpStatus")}:</strong> {t("errors.status404")}
            </p>
            <p>
              <strong>{t("errors.descriptionLabel")}:</strong> {t("errors.notFoundDetail")}
            </p>
          </div>
          <div className="error-actions">
            <button type="button" onClick={() => navigate("/")} className="btn-error-primary">
              {t("errors.backHome")}
            </button>
            <button type="button" onClick={() => navigate("/shop")} className="btn-error-secondary">
              {t("errors.viewProducts")}
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default NotFound;
