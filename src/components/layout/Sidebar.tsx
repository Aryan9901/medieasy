import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Stethoscope, Users, FileText, AlertTriangle,
  User, X, Calendar, Shield, LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, activeTab, onTabChange }) => {
  const { user } = useAuth();

  const customerItems = [
    { id: 'home',         icon: Home,          label: 'Home' },
    { id: 'dashboard',    icon: LayoutDashboard,label: 'My Dashboard' },
    { id: 'appointments', icon: Calendar,       label: 'Appointments' },
    { id: 'doctors',      icon: Users,          label: 'Find Doctors' },
    { id: 'symptoms',     icon: Stethoscope,    label: 'Symptom Check' },
    { id: 'records',      icon: FileText,       label: 'Health Records' },
    { id: 'abha',         icon: Shield,         label: 'ABHA Health ID' },
    { id: 'emergency',    icon: AlertTriangle,  label: 'Emergency' },
    { id: 'profile',      icon: User,           label: 'Profile' },
  ];

  const doctorItems = [
    { id: 'home',         icon: Home,           label: 'Home' },
    { id: 'dashboard',    icon: LayoutDashboard, label: 'My Dashboard' },
    { id: 'appointments', icon: Calendar,        label: 'Appointments' },
    { id: 'profile',      icon: User,            label: 'Profile' },
  ];

  const managerItems = [
    { id: 'home',         icon: Home,           label: 'Home' },
    { id: 'dashboard',    icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'doctors',      icon: Users,           label: 'Doctors' },
    { id: 'profile',      icon: User,            label: 'Profile' },
  ];

  const items =
    user?.role === 'doctor'  ? doctorItems  :
    user?.role === 'manager' ? managerItems :
    customerItems;

  const handleItemClick = (id: string) => {
    onTabChange(id);
    onClose();
  };

  const sidebarContent = (
    <>
      {/* Header */}
      <div className="p-4 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center">
            <span className="text-white text-xs font-bold">M</span>
          </div>
          <div>
            <p className="font-bold text-gray-900 text-sm">MediEasy</p>
            <p className="text-xs text-gray-400">Rural Health Platform</p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg lg:hidden">
          <X size={18} className="text-gray-500" />
        </button>
      </div>

      {/* User info */}
      {user && (
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold">
              {user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm text-gray-900 truncate">{user.name}</p>
              <p className="text-xs text-gray-500 capitalize">{user.role}</p>
            </div>
          </div>
        </div>
      )}

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  onClick={() => handleItemClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all text-left ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  <Icon size={18} className={isActive ? 'text-white' : 'text-gray-500'} />
                  <span className="font-medium text-sm">{item.label}</span>
                  {item.id === 'abha' && (
                    <Shield size={12} className={`ml-auto ${isActive ? 'text-blue-200' : 'text-indigo-400'}`} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-gray-100">
        <p className="text-xs text-gray-400 text-center">MediEasy v1.0 · Rural Health Platform</p>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Mobile sidebar (drawer) */}
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed left-0 top-0 h-screen w-72 bg-white shadow-2xl z-50 flex flex-col lg:hidden"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Desktop sidebar (persistent) */}
      <aside className="hidden lg:flex lg:flex-col w-72 h-screen bg-white border-r border-gray-100 sticky top-0">
        {sidebarContent}
      </aside>
    </>
  );
};

export default Sidebar;
