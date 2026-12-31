import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import ProductsList from '../Composantes/ProductsList';
import { canUsePromoCart } from '../utils/promoCart';
import './SnowOffers.css';

function SnowOffers() {
  const { t } = useTranslation();

  return (
    <div className="snow-offers-page">
      <Navbar />
      <section className="snow-offers-hero">
        <div className="snow-offers-hero-inner">
          <p className="snow-offers-kicker">{t('snowOffers.kicker')}</p>
          <h1 className="snow-offers-page-title" lang="en">
            <span className="nav-subtitle">Snow</span> Offers
          </h1>
          <p className="snow-offers-lead">{t('snowOffers.lead')}</p>
          <div className="snow-offers-actions">
            {canUsePromoCart() ? (
              <Link className="snow-offers-btn primary" to="/promo-cart">
                {t('snowOffers.openPromoCart')}
              </Link>
            ) : (
              <Link className="snow-offers-btn primary" to="/login?next=%2Fpromo-cart">
                {t('snowOffers.loginForDealsCart')}
              </Link>
            )}
            <Link className="snow-offers-btn ghost" to="/shop">
              {t('snowOffers.backToShop')}
            </Link>
          </div>
        </div>
      </section>
      <div className="snow-offers-main">
        <ProductsList offersOnly productCartTarget="promo" />
      </div>
      <Footer />
    </div>
  );
}

export default SnowOffers;
