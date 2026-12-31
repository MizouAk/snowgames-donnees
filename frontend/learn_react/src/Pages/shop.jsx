import { useSearchParams } from "react-router-dom";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import HeroShop from "../Composantes/HeroShop";
import ProductsList from "../Composantes/ProductsList";
import ShopFilters from "../Composantes/ShopFilters";
import "./shop.css";

function Shop() {
    const [searchParams] = useSearchParams();
    const searchQuery = searchParams.get('search') || '';
    const categoryId = searchParams.get('category_id') || '';
    const minPrice = searchParams.get('min_price') || '';
    const maxPrice = searchParams.get('max_price') || '';
    const sortBy = searchParams.get('sort') || '';

    return (
        <>
            <Navbar />
            <HeroShop />
            <div className="shop-container">
                <aside className="shop-sidebar">
                    <ShopFilters />
                </aside>
                <main className="shop-main">
                    <ProductsList
                        search={searchQuery}
                        categoryId={categoryId}
                        minPrice={minPrice}
                        maxPrice={maxPrice}
                        sortBy={sortBy}
                        excludeOffers
                    />
                </main>
            </div>
            <Footer />
        </>
    );
}
export default Shop;
