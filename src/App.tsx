import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { apiFetch, captureReferralFromUrl } from './lib/api';
import { SiteConfigProvider } from './lib/site-config';
import { AppShell, type MePayload } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { HubPage } from './pages/HubPage';
import { CpnsOverviewPage } from './pages/CpnsOverviewPage';
import { TryoutListPage } from './pages/TryoutListPage';
import { TryoutExamPage } from './pages/TryoutExamPage';
import { TryoutResultPage } from './pages/TryoutResultPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { MistakeBankPage } from './pages/MistakeBankPage';
import { PricingPage } from './pages/PricingPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AffiliatePage } from './pages/AffiliatePage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  const [me, setMe] = useState<MePayload | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch<MePayload>('/api/me');
      setMe(data);
    } catch {
      setMe({ user: null, access: null });
    }
  }, []);

  useEffect(() => {
    captureReferralFromUrl();
    refreshMe();
  }, [refreshMe]);

  const withShell = (element: React.ReactNode) => (
    <AppShell me={me} onRefreshMe={refreshMe}>
      {element}
    </AppShell>
  );

  return (
    <SiteConfigProvider>
      <BrowserRouter>
        <Routes>
        <Route path="/" element={<LandingPage me={me} />} />
        <Route path="/auth" element={<AuthPage onRefreshMe={refreshMe} />} />
        <Route path="/reset-password" element={<AuthPage onRefreshMe={refreshMe} />} />

        {/* Full-Focus Exam Mode (no sidebar shell) */}
        <Route path="/cpns/tryout/exam/:attemptId" element={<TryoutExamPage />} />

        {/* App Shell Routes */}
        <Route path="/hub" element={withShell(<HubPage me={me} />)} />
        <Route path="/cpns" element={withShell(<CpnsOverviewPage me={me} />)} />
        <Route path="/cpns/tryout" element={withShell(<TryoutListPage me={me} />)} />
        <Route path="/cpns/tryout/result/:attemptId" element={withShell(<TryoutResultPage />)} />
        <Route path="/cpns/materi" element={withShell(<MaterialsPage me={me} />)} />
        <Route path="/cpns/flashcard" element={withShell(<FlashcardsPage me={me} />)} />
        <Route path="/cpns/mistakes" element={withShell(<MistakeBankPage me={me} />)} />
        <Route path="/pricing" element={withShell(<PricingPage me={me} />)} />
        <Route path="/checkout" element={withShell(<CheckoutPage me={me} onRefreshMe={refreshMe} />)} />
        <Route path="/checkout/:orderId" element={withShell(<CheckoutPage me={me} onRefreshMe={refreshMe} />)} />
        <Route path="/affiliate" element={withShell(<AffiliatePage me={me} />)} />
        <Route path="/admin" element={withShell(<AdminPage me={me} />)} />

        <Route path="*" element={withShell(<NotFoundPage />)} />
        </Routes>
      </BrowserRouter>
    </SiteConfigProvider>
  );
}
export default App;
