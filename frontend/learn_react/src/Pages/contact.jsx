import "./contact.css";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import { useTranslation } from 'react-i18next';

function Contact() {
  const { t } = useTranslation();
  return (
    <>
    <Navbar />
    <div className="contact-page">
      <div className="contact-container">

        <div className="contact-info">
          <h1>{t('contact.title')}</h1>
          <p>{t('contact.description')}</p>

          <ul>
            <li>📍 Paris, France</li>
            <li>✉️ contact@example.com</li>
          </ul>
        </div>

        <form className="contact-form">
          <input type="text" placeholder={t('contact.fullName')} />
          <input type="email" placeholder={t('contact.email')} />
          <input type="text" placeholder={t('contact.subject')} />
          <textarea placeholder={t('contact.message')}></textarea>

          <button type="submit">{t('contact.send')}</button>
        </form>

      </div>
    </div>
    <Footer />
    </>
  );
}

export default Contact;
