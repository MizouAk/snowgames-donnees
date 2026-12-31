/*import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
*/

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { CacheProvider } from "@emotion/react";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { emotionCache } from "./emotionCache";
import './i18n'; // Import i18n configuration

// Ensure first visit defaults to English.
const savedLang = localStorage.getItem('i18nextLng');
const initialLang = savedLang || 'en';
if (!savedLang) {
  localStorage.setItem('i18nextLng', initialLang);
}
document.documentElement.dir = initialLang === 'ar' ? 'rtl' : 'ltr';
document.documentElement.lang = initialLang;

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <CacheProvider value={emotionCache}>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </CacheProvider>
);
