import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Box from "@mui/material/Box";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import { useAuth } from "../context/AuthContext";
import "./ErrorPages.css";

function Forbidden() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <>
      <Navbar />
      <div className="error-container">
        <div className="error-content">
          <h1 className="error-code">403</h1>
          <p className="error-message">{t("errors.403")}</p>
          <p className="error-description">{t("errors.forbiddenDescription")}</p>
          <div className="error-info">
            <p>
              <strong>{t("errors.httpStatus")}:</strong> {t("errors.status403")}
            </p>
            <p>
              <strong>{t("errors.descriptionLabel")}:</strong> {t("errors.forbiddenDetail")}
            </p>
            {!user ? (
              <Box component="p" sx={{ marginTop: "10px", color: "#dc2626" }}>
                <strong>💡</strong> {t("errors.tip403Guest")}
              </Box>
            ) : null}
          </div>
          <div className="error-actions">
            <button type="button" onClick={() => navigate("/")} className="btn-error-primary">
              {t("errors.backHome")}
            </button>
            {!user ? (
              <button type="button" onClick={() => navigate("/login")} className="btn-error-secondary">
                {t("errors.signIn")}
              </button>
            ) : (
              <button type="button" onClick={() => navigate("/shop")} className="btn-error-secondary">
                {t("errors.viewProducts")}
              </button>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default Forbidden;
