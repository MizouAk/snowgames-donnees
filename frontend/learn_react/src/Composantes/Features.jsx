import "./Features.css";
import ScrollReveal from "./ScrollReveal";

import shipping from "../Img/free_shipping.png";
import order from "../Img/shipping.png";
import money from "../Img/save_maney.png";
import promo from "../Img/promotion.png";
import happy from "../Img/HappySell.png";
import support from "../Img/24_7Support.png";

function Features() {
  const items = [
    {
      title: "Free Shipping",
      subtitle: "Fast delivery across Morocco",
      img: shipping,
      color: "#ffe4e6",
    },
    {
      title: "Online Order",
      subtitle: "Simple and secure checkout",
      img: order,
      color: "#dcfce7",
    },
    {
      title: "Save Money",
      subtitle: "Best-value deals every week",
      img: money,
      color: "#e0f2fe",
    },
    {
      title: "Promotions",
      subtitle: "Exclusive offers for members",
      img: promo,
      color: "#e0e7ff",
    },
    {
      title: "Happy Sell",
      subtitle: "Trusted quality products",
      img: happy,
      color: "#fce7f3",
    },
    {
      title: "24/7 Support",
      subtitle: "Real help when you need it",
      img: support,
      color: "#fff7ed",
    },
  ];

  return (
    <section className="features">
      {items.map((item, index) => (
        <ScrollReveal
          key={item.title}
          className="feature-reveal-item"
          delay={index * 90}
          threshold={0.15}
        >
          <div className="feature-card">
          <div
            className="feature-icon-wrap"
            style={{ "--feature-accent": item.color }}
          >
            <img src={item.img} alt={item.title} className="feature-img" />
          </div>
          <div className="feature-content">
            <h3 className="feature-title">{item.title}</h3>
            <p className="feature-subtitle">{item.subtitle}</p>
          </div>
          </div>
        </ScrollReveal>
      ))}
    </section>
  );
}

export default Features;
