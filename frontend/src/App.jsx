import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import DashboardLayout from "./layouts/DashboardLayout";
import AcademicPerformance from "./pages/AcademicPerformance";
import CareerDetails from "./pages/CareerDetails";
import CareerExplorer from "./pages/CareerExplorer";
import CareerRecommendations from "./pages/CareerRecommendations";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import Progress from "./pages/Progress";
import Register from "./pages/Register";
import RiasecAssessment from "./pages/RiasecAssessment";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="profile" element={<Profile />} />
              <Route path="academic-performance" element={<AcademicPerformance />} />
              <Route path="riasec-assessment" element={<RiasecAssessment />} />
              <Route path="careers" element={<CareerExplorer />} />
              <Route path="careers/:occupationId" element={<CareerDetails />} />
              <Route path="career-recommendations" element={<CareerRecommendations />} />
              <Route path="progress" element={<Progress />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
