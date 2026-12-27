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

class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  declare props: { children: React.ReactNode };
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unable to load the Media Studio.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-white/[0.02] p-8">
            <p className="text-[10px] uppercase tracking-[0.35em] text-violet-300 mb-2">
              Moka Studio Admin
            </p>
            <h1 className="text-2xl font-medium tracking-tight mb-3">
              Admin Console Recovery
            </h1>
            <p className="text-sm text-white/65 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.assign('/admin')}
                className="px-5 py-2.5 rounded-full bg-violet-500 text-white text-xs uppercase tracking-[0.25em] hover:bg-violet-400 transition-colors cursor-pointer"
              >
                Reload Admin
              </button>
              <a
                href="/"
                className="px-5 py-2.5 rounded-full border border-white/20 text-xs uppercase tracking-[0.25em] hover:bg-white hover:text-black transition-colors"
              >
                Return to Portfolio
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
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
                  <AdminErrorBoundary>
                    <AdminPage />
                  </AdminErrorBoundary>
                </PageTransition>
              }
            />
            <Route
              path="/admin/*"
              element={
                <PageTransition>
                  <AdminErrorBoundary>
                    <AdminPage />
                  </AdminErrorBoundary>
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
