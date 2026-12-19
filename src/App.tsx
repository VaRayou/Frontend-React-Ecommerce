import React from "react";
import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { ScrollToTop } from "./components/common/ScrollToTop";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { AppRoutes } from "./routes/AppRoutes";
import { LUXURY_EASE } from "./utils/motionConfig";

export function App() {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: LUXURY_EASE }}>
      <BrowserRouter>
        <ErrorBoundary>
          <ScrollToTop />
          <AppRoutes />
        </ErrorBoundary>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
