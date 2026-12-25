import "./lib/gsap";
import React from "react";
import ReactDOM from "react-dom/client";
import {BrowserRouter} from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { applyPreferences, readPreferences } from "./lib/prefs";
import "./styles.css";
import "./city.css";
applyPreferences(readPreferences(), false); // before first paint, so the theme never flashes
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><ErrorBoundary><BrowserRouter><App/></BrowserRouter></ErrorBoundary></React.StrictMode>);
