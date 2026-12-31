import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Hero from "../Composantes/Hero";
import Features from "../Composantes/Features";
import ProductSlider from "../Composantes/ProductSlider";
import CategoriesGrid from "../Composantes/CategoriesGrid";
import LazySection from "../Composantes/LazySection";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";


function Home() {
  const navigate = useNavigate();
  useEffect(() => {
    try {
      const r = sessionStorage.getItem("postLoginRedirect");
      if (r && r.startsWith("/") && !r.startsWith("//")) {
        sessionStorage.removeItem("postLoginRedirect");
        navigate(r, { replace: true });
      }
    } catch {
      /* ignore */
    }
  }, [navigate]);

  return (
    <>
      <Navbar />
      <Hero />
      <LazySection placeholderHeight={250}>
        <Features />
      </LazySection>
      <LazySection placeholderHeight={460}>
        <ProductSlider />
      </LazySection>
      <LazySection placeholderHeight={520}>
        <CategoriesGrid
          mode="home"
          showSeeMore
          className="cat-grid-light"
          subtitle=""
        />
      </LazySection>
      <Footer />
    </>
  );
}


export default Home;
