import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  Stethoscope,
  Users,
  AlertTriangle,
  Heart,
  TrendingUp,
  Clock,
  Phone
} from 'lucide-react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { doctorsAPI, appointmentsAPI } from '../../lib/supabase';

interface DashboardProps {
  onNavigate: (tab: string) => void;
}

const quickActions = [
  {
    id: 'symptoms',
    title: 'Check Symptoms',
    description: 'AI-powered symptom analysis',
    icon: Stethoscope,
    color: 'bg-blue-600',
    tab: 'symptoms'
  },
  {
    id: 'doctors',
    title: 'Find Doctors',
    description: 'Connect with available doctors',
    icon: Users,
    color: 'bg-green-600',
    tab: 'doctors'
  },
  {
    id: 'emergency',
    title: 'Emergency',
    description: 'Quick access to emergency services',
    icon: AlertTriangle,
    color: 'bg-red-600',
    tab: 'emergency'
  }
];

const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { t } = useTranslation();
  const [doctorCount, setDoctorCount] = useState<number | null>(null);
  const [appointmentCount, setAppointmentCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    doctorsAPI.getAll().then((res) => {
      if (!active || res.error) return;
      const list = (res.data as { data?: unknown[] })?.data;
      if (Array.isArray(list)) setDoctorCount(list.length);
    });
    appointmentsAPI.getAll().then((res) => {
      if (!active || res.error) return;
      const list = (res.data as { data?: unknown[] })?.data;
      if (Array.isArray(list)) setAppointmentCount(list.length);
    });
    return () => {
      active = false;
    };
  }, []);

  const dynamicStats = [
    {
      label: 'My Consultations',
      value: appointmentCount !== null ? String(appointmentCount) : '—',
      change: 'Live count',
      icon: Heart,
      color: 'text-pink-600'
    },
    {
      label: 'Registered Doctors',
      value: doctorCount !== null ? String(doctorCount) : '—',
      change: 'Available online',
      icon: Users,
      color: 'text-blue-600'
    },
    {
      label: 'Emergency Response',
      value: '24/7',
      change: 'Helpline 108',
      icon: Clock,
      color: 'text-green-600'
    }
  ];

  return (
    <div className="space-y-6">{/* Removed duplicate container wrapper - App.tsx provides it */}
      {/* Welcome Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          {t('welcome')}
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Get instant AI-powered health advice, connect with qualified doctors,
          and access emergency services - all designed for rural healthcare needs.
        </p>
      </motion.div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {quickActions.map((action, index) => {
          const Icon = action.icon;
          return (
            <motion.div
              key={action.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 * index }}
            >
              <Card className="p-6 cursor-pointer" hover>
                <button
                  onClick={() => onNavigate(action.tab)}
                  className="w-full text-left"
                >
                  <div className={`${action.color} w-14 h-14 rounded-xl flex items-center justify-center mb-4`}>
                    <Icon className="text-white" size={28} />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {action.title}
                  </h3>
                  <p className="text-gray-600">
                    {action.description}
                  </p>
                </button>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Health Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card className="p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">
            Platform Statistics
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {dynamicStats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div key={index} className="text-center">
                  <div className="flex items-center justify-center mb-2">
                    <Icon className={`${stat.color} mr-2`} size={20} />
                    <span className="text-2xl font-bold text-gray-900">
                      {stat.value}
                    </span>
                    <TrendingUp className="text-green-500 ml-2" size={16} />
                  </div>
                  <p className="text-sm text-gray-600">{stat.label}</p>
                  <p className="text-xs text-green-600 font-medium">{stat.change}</p>
                </div>
              );
            })}
          </div>
        </Card>
      </motion.div>

      {/* Emergency Quick Access */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <Card className="p-6 bg-gradient-to-r from-red-50 to-pink-50 border-red-200">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Emergency Helpline
              </h3>
              <p className="text-gray-600 mb-4">
                24/7 emergency medical services available
              </p>
              <div className="flex items-center text-red-600">
                <Phone size={20} className="mr-2" />
                <span className="text-xl font-bold">108</span>
              </div>
            </div>
            <div className="text-right">
              <Button
                variant="danger"
                onClick={() => window.location.href = 'tel:108'}
                className="mb-2"
              >
                <Phone size={16} className="mr-2" />
                Emergency Call
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('emergency')}
              >
                View All Services
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Health Tips */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Daily Health Tips
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <h3 className="font-medium text-blue-900 mb-2">💧 Stay Hydrated</h3>
              <p className="text-sm text-blue-800">
                Drink at least 8-10 glasses of clean water daily, especially in hot weather.
              </p>
            </div>
            <div className="bg-green-50 p-4 rounded-lg">
              <h3 className="font-medium text-green-900 mb-2">🥗 Balanced Diet</h3>
              <p className="text-sm text-green-800">
                Include fresh fruits, vegetables, and whole grains in your daily meals.
              </p>
            </div>
            <div className="bg-yellow-50 p-4 rounded-lg">
              <h3 className="font-medium text-yellow-900 mb-2">🏃 Regular Exercise</h3>
              <p className="text-sm text-yellow-800">
                Take a 30-minute walk daily to maintain good cardiovascular health.
              </p>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg">
              <h3 className="font-medium text-purple-900 mb-2">😴 Good Sleep</h3>
              <p className="text-sm text-purple-800">
                Get 7-8 hours of quality sleep every night for better immunity.
              </p>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
};

export default Dashboard;