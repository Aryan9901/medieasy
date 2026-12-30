import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Heart, Menu, Globe, Bell, ChevronDown,
  User, Shield, FileText, LogOut, Settings,
  BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface HeaderProps {
  onMenuClick: () => void;
  onNavigate?: (tab: string) => void;
}

const Header: React.FC<HeaderProps> = ({ onMenuClick, onNavigate }) => {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const toggleLanguage = () => {
    i18n.changeLanguage(i18n.language === 'en' ? 'hi' : 'en');
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const initials = (user?.name || 'U')
    .split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  const navigate = (tab: string) => {
    setDropdownOpen(false);
    onNavigate?.(tab);
  };

  const roleColor = {
    customer: 'bg-blue-100 text-blue-700',
    doctor: 'bg-green-100 text-green-700',
    manager: 'bg-purple-100 text-purple-700',
  }[user?.role || 'customer'] || 'bg-gray-100 text-gray-600';

  return (
    <header className="bg-white border-b border-gray-100 sticky top-0 z-30 shadow-sm">
      <div className="px-4 sm:px-6 lg:px-4 py-3 flex items-center justify-between gap-3">

        {/* ── Left: menu + logo ── */}
        <div className="flex items-center gap-3">
          <button onClick={onMenuClick}
            className="p-2 rounded-xl hover:bg-gray-100 text-gray-500 transition-colors lg:hidden">
            <Menu size={22} />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="bg-gradient-to-br from-blue-600 to-indigo-600 p-2 rounded-xl shadow-sm">
              <Heart className="text-white" size={18} />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-base font-bold text-gray-900 leading-tight">MediEasy</h1>
              <p className="text-xs text-gray-400 leading-tight">Rural Health Platform</p>
            </div>
          </div>
        </div>

        {/* ── Right: actions ── */}
        <div className="flex items-center gap-1.5">

          {/* Language toggle */}
          <button onClick={toggleLanguage}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-gray-100 text-gray-500 transition-colors text-sm font-medium">
            <Globe size={17} />
            <span className="hidden sm:inline">{i18n.language === 'en' ? 'हिं' : 'EN'}</span>
          </button>

          {/* Notifications */}
          <button className="relative p-2 rounded-xl hover:bg-gray-100 text-gray-500 transition-colors">
            <Bell size={19} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border border-white" />
          </button>

          {/* Profile dropdown */}
          {user && (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(v => !v)}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl hover:bg-gray-100 transition-colors"
              >
                {/* Avatar */}
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                  {initials}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-sm font-semibold text-gray-900 leading-tight max-w-[100px] truncate">
                    {user.name}
                  </p>
                  <p className={`text-xs px-1.5 py-0.5 rounded-full font-medium capitalize inline-block ${roleColor}`}>
                    {user.role}
                  </p>
                </div>
                <ChevronDown size={15} className={`text-gray-400 transition-transform hidden sm:block ${dropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Dropdown menu */}
              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50">
                  {/* User info header */}
                  <div className="px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-100">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm truncate">{user.name}</p>
                        <p className="text-xs text-gray-500 truncate">{user.email}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize inline-block mt-0.5 ${roleColor}`}>
                          {user.role}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Menu items */}
                  <div className="py-1.5">
                    <button onClick={() => navigate('profile')}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left">
                      <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center">
                        <User size={16} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-800">My Profile</p>
                        <p className="text-xs text-gray-400">Personal info & settings</p>
                      </div>
                    </button>

                    <button onClick={() => navigate('abha')}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left">
                      <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center">
                        <Shield size={16} className="text-indigo-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800">ABHA Health ID</p>
                        <p className="text-xs text-gray-400">National health identity</p>
                      </div>
                      <BadgeCheck size={15} className="text-green-500 flex-shrink-0" />
                    </button>

                    <button onClick={() => navigate('records')}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left">
                      <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center">
                        <FileText size={16} className="text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-800">Health Records</p>
                        <p className="text-xs text-gray-400">View & upload records</p>
                      </div>
                    </button>

                    <button onClick={() => navigate('profile')}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left">
                      <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                        <Settings size={16} className="text-gray-500" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-800">Settings</p>
                        <p className="text-xs text-gray-400">Account & preferences</p>
                      </div>
                    </button>
                  </div>

                  {/* Sign out */}
                  <div className="border-t border-gray-100 py-1.5">
                    <button onClick={() => { setDropdownOpen(false); signOut(); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-red-50 transition-colors text-left group">
                      <div className="w-8 h-8 bg-red-50 group-hover:bg-red-100 rounded-lg flex items-center justify-center">
                        <LogOut size={16} className="text-red-500" />
                      </div>
                      <p className="text-sm font-medium text-red-600">Sign Out</p>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
