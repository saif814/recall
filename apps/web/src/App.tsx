import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { FullPageSpinner } from "./components/States";
import { useAuth } from "./lib/auth";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import { Login, Register } from "./pages/AuthPages";
import Memories from "./pages/Memories";
import NotFound from "./pages/NotFound";
import ResourceDetailPage from "./pages/ResourceDetail";
import SearchPage from "./pages/SearchPage";
import Settings from "./pages/Settings";
import Tags from "./pages/Tags";

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user) return <Navigate to="/app" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>
      <Route path="/app" element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="memories" element={<Memories />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="r/:id" element={<ResourceDetailPage />} />
          <Route path="tags" element={<Tags />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
