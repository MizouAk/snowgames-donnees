import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Box from "@mui/material/Box";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import "./ErrorPages.css";

function ServerError() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <>
      <Navbar />
      <div className="error-container">
        <div className="error-content">
          <h1 className="error-code">500</h1>
          <p className="error-message">{t("errors.serverErrorTitle")}</p>
          <p className="error-description">{t("errors.serverErrorDescription")}</p>
          <div className="error-info">
            <p>
              <strong>{t("errors.httpStatus")}:</strong> {t("errors.status500")}
            </p>
            <p>
              <strong>{t("errors.descriptionLabel")}:</strong> {t("errors.serverErrorDetail")}
            </p>
            <Box component="p" sx={{ marginTop: "10px", color: "#dc2626" }}>
              <strong>💡</strong> {t("errors.tip500")}
            </Box>
          </div>
          <div className="error-actions">
            <button type="button" onClick={() => navigate("/")} className="btn-error-primary">
              {t("errors.backHome")}
            </button>
            <button type="button" onClick={() => navigate("/contact")} className="btn-error-secondary">
              {t("errors.contactSupport")}
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default ServerError;
