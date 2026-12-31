import "./Footer.css";
import { navLinks } from "../Component/Links";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCategoriesCached } from "../config/api";
import { useTranslation } from 'react-i18next';

function Footer() {
    const navigate = useNavigate();
    const [categories, setCategories] = useState([]);
    const { t } = useTranslation();

    // Fetch categories on component mount
    useEffect(() => {
        const fetchCategories = async () => {
            try {
                const list = await getCategoriesCached();
                setCategories(list);
            } catch (err) {
                console.error('Error fetching categories:', err);
            }
        };
        fetchCategories();
    }, []);

    const handleCategoryClick = (categoryId) => {
        navigate(`/shop?category_id=${categoryId}`);
    };

    return (
        <footer className="footer">
            <div className="footer-container">

                <div className="footer-col footer-col-brand">
                    <h2 className="footer-logo">SnowGames</h2>
                    <p className="footer-desc">
                        {t('footer.description')}
                    </p>
                </div>

                <div className="footer-col footer-col-links">
                    <h3>{t('footer.quickLinks')}</h3>
                    <ul>
                        {navLinks.map((link) => (
                            <li key={link.title}>
                                <Link to={link.path}>{link.title}</Link>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="footer-col footer-col-categories">
                    <h3>{t('footer.categoriesTitle')}</h3>
                    <ul className="footer-categories">
                        {categories.map((category) => (
                            <li key={category.id}>
                                <button
                                    type="button"
                                    className="category-link footer-category-btn"
                                    onClick={() => handleCategoryClick(category.id)}
                                >
                                    {category.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Contact */}
                <div className="footer-col footer-col-contact">
                    <h3>{t('footer.contactTitle')}</h3>
                    <ul className="footer-contact">
                        <li>Email: contact@example.com</li>
                        <li>Phone: —00</li>
                        <li>{t('footer.address')}</li>
                        <li>{t('footer.hours')}</li>
                    </ul>
                </div>

            </div>

            <div className="footer-bottom">
                {t('footer.copyright', { year: new Date().getFullYear() })}
            </div>
        </footer>
    );
}

export default Footer;
