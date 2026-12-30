import React from 'react';
import { BrowserRouter as Router } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LandingPage from './components/landing/LandingPage';
import CustomerDashboard from './components/dashboards/CustomerDashboard';
import DoctorDashboard from './components/dashboards/DoctorDashboard';
import ManagerDashboard from './components/dashboards/ManagerDashboard';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import Dashboard from './components/home/Dashboard';
import DoctorList from './components/doctors/DoctorList';
import EmergencyServices from './components/emergency/EmergencyServices';
import SymptomAnalysisApp from './components/symptoms/SymptomAnalysisApp';
import ProfilePage from './components/profile/ProfilePage';
import HealthRecords from './components/health/HealthRecords';
import './lib/i18n';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

const AppContent: React.FC = () => {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('home');

  // When user logs in, default tab depends on role
  React.useEffect(() => {
    if (user?.role === 'doctor')   setActiveTab('dashboard');
    if (user?.role === 'manager')  setActiveTab('dashboard');
    if (user?.role === 'customer') setActiveTab('home');
  }, [user?.role]);

  const renderContent = () => {
    if (!user) return <LandingPage />;

    switch (activeTab) {
      case 'home':         return <Dashboard onNavigate={setActiveTab} />;
      case 'dashboard':
        switch (user.role) {
          case 'doctor':  return <DoctorDashboard />;
          case 'manager': return <ManagerDashboard />;
          default:        return <CustomerDashboard onNavigate={setActiveTab} />;
        }
      case 'appointments': return <CustomerDashboard defaultTab="appointments" onNavigate={setActiveTab} />;
      case 'symptoms':     return <SymptomAnalysisApp />;
      case 'doctors':      return <DoctorList />;
      case 'emergency':    return <EmergencyServices />;
      case 'records':      return <HealthRecords />;
      case 'profile':      return <ProfilePage onNavigate={setActiveTab} />;
      case 'abha':         return <ProfilePage defaultTab="abha" onNavigate={setActiveTab} />;
      default:             return <Dashboard onNavigate={setActiveTab} />;
    }
  };

  if (!user) {
    return <LandingPage />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header onMenuClick={() => setSidebarOpen(true)} onNavigate={setActiveTab} />

      <div className="flex">
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          activeTab={activeTab}
          onTabChange={(tab) => { setActiveTab(tab); setSidebarOpen(false); }}
        />

        <main className="flex-1 min-w-0 overflow-auto">
          {renderContent()}
        </main>
      </div>

      {/* PWA install prompt */}
      <div id="install-prompt" className="hidden fixed bottom-4 left-4 right-4 bg-blue-600 text-white p-4 rounded-lg shadow-lg z-50">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold">Install MediEasy</h3>
            <p className="text-sm opacity-90">Get quick access to healthcare services</p>
          </div>
          <button id="install-button" className="bg-white text-blue-600 px-4 py-2 rounded font-medium">
            Install
          </button>
        </div>
      </div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <AppContent />
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: { background: '#363636', color: '#fff' },
            }}
          />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;