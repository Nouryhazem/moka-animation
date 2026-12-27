import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import CustomCursor from './components/CustomCursor';
import Atmosphere from './components/Atmosphere';
import LoadingScreen from './components/LoadingScreen';
import { AudioProvider } from './context/AudioContext';
import { MediaProvider } from './context/MediaContext';

const HomePage = lazy(() => import('./pages/HomePage'));
const ProjectGridPage = lazy(() => import('./pages/ProjectGridPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

function RouteFallback() {
  return <div className="min-h-screen bg-background" aria-busy="true" />;
}

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <div key={location.pathname}>
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location}>
            <Route
              path="/"
              element={
                <PageTransition>
                  <HomePage />
                </PageTransition>
              }
            />
            <Route
              path="/projects/:category"
              element={
                <PageTransition>
                  <ProjectGridPage />
                </PageTransition>
              }
            />
            <Route
              path="/admin"
              element={
                <PageTransition>
                  <AdminPage />
                </PageTransition>
              }
            />
            <Route
              path="/admin/*"
              element={
                <PageTransition>
                  <AdminPage />
                </PageTransition>
              }
            />
          </Routes>
        </Suspense>
      </div>
    </AnimatePresence>
  );
}

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export default function App() {
  const isHomeEntry =
    typeof window === 'undefined' ? true : window.location.pathname === '/';
  const [showLoader, setShowLoader] = useState(isHomeEntry);

  return (
    <MotionConfig reducedMotion="user">
      <MediaProvider>
        <AudioProvider>
          <div className="relative min-h-screen bg-background">
            <Atmosphere />
            <Router>
              <CustomCursor />
              <AnimatedRoutes />
            </Router>

            <AnimatePresence>
              {showLoader && (
                <LoadingScreen key="loader" onComplete={() => setShowLoader(false)} />
              )}
            </AnimatePresence>
          </div>
        </AudioProvider>
      </MediaProvider>
    </MotionConfig>
  );
}
