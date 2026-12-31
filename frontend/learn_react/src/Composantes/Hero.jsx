
import './Hero.css'
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import { api } from '../config/api';
import ScrollReveal from './ScrollReveal';

function formatStatNumber(n) {
    const num = Number(n) || 0;
    if (num >= 1000000) {
        const v = (num / 1000000).toFixed(1).replace(/\.0$/, '');
        return `${v}M+`;
    }
    if (num >= 1000) {
        return `${Math.floor(num / 1000)}K+`;
    }
    return String(num);
}

function Hero() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [stats, setStats] = useState({
        products: null,
        categories: null,
        avg_rating: null,
        reviews_count: null,
    });
    const [statsLoading, setStatsLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const res = await fetch(api.storeStats, { credentials: 'include' });
                const json = await res.json();
                if (!cancelled && json.success && json.data) {
                    setStats({
                        products: json.data.products ?? 0,
                        categories: json.data.categories ?? 0,
                        avg_rating: json.data.avg_rating,
                        reviews_count: json.data.reviews_count ?? 0,
                    });
                }
            } catch (e) {
                console.error('Store stats:', e);
            } finally {
                if (!cancelled) setStatsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    const handleViewOffers = () => {
        navigate('/snow-offers');
    };

    return (
        <section className="hero">
            <div className="hero-overlay"></div>
            <div className="hero-content">
                <ScrollReveal delay={0} threshold={0.1}>
                    <span className="hero-badge">{t('hero.badge')}</span>
                </ScrollReveal>
                <ScrollReveal delay={90} threshold={0.1}>
                    <h1>
                        {t('hero.title')} <span className="hero-highlight">{t('hero.titleHighlight')}</span>
                    </h1>
                </ScrollReveal>
                <ScrollReveal delay={170} threshold={0.1}>
                    <p className="hero-subtitle">
                        {t('hero.subtitle')}
                    </p>
                </ScrollReveal>
                <ScrollReveal delay={250} threshold={0.1}>
                    <div className="hero-actions">
                        <button className="hero-btn hero-btn-primary" onClick={() => navigate('/shop')}>
                            {t('hero.discoverProducts')}
                            <span className="btn-arrow">→</span>
                        </button>
                        <button className="hero-btn hero-btn-secondary" onClick={handleViewOffers}>
                            {t('hero.viewOffers')}
                        </button>
                        <button className="hero-btn hero-btn-secondary" onClick={() => navigate('/pc-builder')}>
                            {t('hero.buildYourPc')}
                        </button>
                    </div>
                </ScrollReveal>
                <ScrollReveal delay={330} threshold={0.1}>
                    <div className="hero-stats hero-stats-live" aria-busy={statsLoading}>
                    <div className="hero-stat-card">
                        <span className="hero-stat-icon" aria-hidden>📦</span>
                        <span className="stat-num">
                            {statsLoading ? '…' : formatStatNumber(stats.products)}
                        </span>
                        <span className="stat-label">{t('hero.products')}</span>
                    </div>
                    <div className="hero-stat-card">
                        <span className="hero-stat-icon" aria-hidden>🗂️</span>
                        <span className="stat-num">
                            {statsLoading ? '…' : formatStatNumber(stats.categories)}
                        </span>
                        <span className="stat-label">{t('hero.categories')}</span>
                    </div>
                    <div className="hero-stat-card hero-stat-card-rating">
                        <span className="hero-stat-icon" aria-hidden>✦</span>
                        <span className="stat-num">
                            {statsLoading ? '…' : (stats.avg_rating != null ? `${stats.avg_rating}★` : '—')}
                        </span>
                        <span className="stat-label">{t('hero.satisfaction')}</span>
                        {!statsLoading && stats.reviews_count > 0 && (
                            <span className="stat-sublabel">
                                {t('hero.basedOnReviews', { count: stats.reviews_count })}
                            </span>
                        )}
                    </div>
                    </div>
                </ScrollReveal>
            </div>
        </section>
    );
}

export default Hero;
