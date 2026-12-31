import React from "react";
import { Routes, Route } from "react-router-dom";
import Home from "./Pages/Home";
import Shop from "./Pages/shop";
import Contact from "./Pages/contact";
import ProductDetails from "./Pages/ProductDetails";
import Admin from "./Pages/Admin";
import AdminOrders from "./Pages/AdminOrders";
import Cart from "./Pages/Cart";
import Orders from "./Pages/Orders";
import OrderPayment from "./Pages/OrderPayment";
import Notifications from "./Pages/Notifications";
import Login from "./Pages/Login";
import Register from "./Pages/Register";
import GoogleAuthRedirect from "./Pages/GoogleAuthRedirect";
import GoogleAuthCallback from "./Pages/GoogleAuthCallback";
import ForgotPasswordEmail from "./Pages/ForgotPasswordEmail";
import ForgotPasswordVerify from "./Pages/ForgotPasswordVerify";
import ForgotPasswordReset from "./Pages/ForgotPasswordReset";
import SnowCategories from "./Pages/SnowCategories";
import SnowOffers from "./Pages/SnowOffers";
import PromoCart from "./Pages/PromoCart";
import PCBuilder from "./Pages/PCBuilder";
import PCBuilderReview from "./Pages/PCBuilderReview";
import NotFound from "./Pages/NotFound";
import Forbidden from "./Pages/Forbidden";
import ServerError from "./Pages/ServerError";
import Settings from './Pages/Settings';
import ConditionalChatbot from './Composantes/ConditionalChatbot';

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/product/:slug" element={<ProductDetails />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/orders" element={<AdminOrders />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:id/payment" element={<OrderPayment />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/auth/google" element={<GoogleAuthRedirect />} />
        <Route path="/auth/google/complete" element={<GoogleAuthCallback />} />
        <Route path="/forgot-password" element={<ForgotPasswordEmail />} />
        <Route path="/forgot-password/verify" element={<ForgotPasswordVerify />} />
        <Route path="/forgot-password/reset" element={<ForgotPasswordReset />} />
        <Route path="/snow-categories" element={<SnowCategories />} />
        <Route path="/snow-offers" element={<SnowOffers />} />
        <Route path="/promo-cart" element={<PromoCart />} />
        <Route path="/pc-builder" element={<PCBuilder />} />
        <Route path="/pc-builder/review" element={<PCBuilderReview />} />
        <Route path="/settings" element={<Settings />} />

        {/* Error Pages */}
        <Route path="/404" element={<NotFound />} />
        <Route path="/403" element={<Forbidden />} />
        <Route path="/500" element={<ServerError />} />
        <Route path="*" element={<NotFound />} />
      </Routes>

      <ConditionalChatbot />
    </>
  );
}

export default App;
