import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Facilities from './pages/Facilities';
import Maintenance from './pages/Maintenance';
import Assets from './pages/Assets';
import Bookings from './pages/Bookings';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import UserManagement from './pages/UserManagement';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Landing from './pages/Landing';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';

const HomeGate = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return user ? <Layout /> : <Landing />;
};

function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Root shows Landing when signed out, Dashboard inside Layout when signed in */}
        <Route path="/" element={<HomeGate />}>
          <Route index element={<Dashboard />} />
        </Route>

        {/* Protected Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="facilities" element={<Facilities />} />
            <Route path="maintenance" element={<Maintenance />} />
            <Route path="assets" element={<Assets />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
            <Route path="users" element={<UserManagement />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}

export default App;
