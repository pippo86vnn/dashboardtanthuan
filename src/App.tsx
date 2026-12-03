import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardProvider } from './context/DashboardContext';
import { Header } from './components/Header';
import { StatusBanners } from './components/StatusBanners';
import { Footer } from './components/CommonStates';
import { HomePage } from './pages/HomePage';
import { ContentPage } from './pages/ContentPage';
import { AdminPage } from './pages/AdminPage';
import { AiAdminPage } from './ai/AiAdminPage';

const AppShell: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[#F4F7FB]">
    <Header />
    <StatusBanners />
    <div className="flex flex-1 flex-col">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/pcgd" element={<ContentPage content="PCGD" />} />
        <Route path="/tnbq" element={<ContentPage content="TNBQ" />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/nhap-lieu-ai" element={<AiAdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
    <Footer />
  </div>
);

export const App: React.FC = () => (
  <HashRouter>
    <DashboardProvider>
      <AppShell />
    </DashboardProvider>
  </HashRouter>
);

export default App;
