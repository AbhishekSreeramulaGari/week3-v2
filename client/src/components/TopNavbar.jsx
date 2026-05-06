import React from 'react';
import { Bell, Search, X } from 'lucide-react';

const TopNavbar = ({ onSearch, searchTerm }) => {
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  return (
    <div className="glass-panel border-b border-white/40 px-8 py-4">
      <div className="flex items-center justify-between">
        {/* Search Bar */}
        <div className="flex-1 max-w-xl">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search transactions (e.g., restaurant spending)..."
              value={searchTerm || ''}
              onChange={(e) => onSearch && onSearch(e.target.value)}
              className="w-full pl-10 pr-10 py-2 glass-input rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            />
            {searchTerm && (
              <button
                onClick={() => onSearch && onSearch('')}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Section */}
        <div className="flex items-center space-x-4 ml-6">
          {/* Notifications */}
          <button className="relative p-2 text-gray-600 hover:bg-white/50 rounded-full transition">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>
          </button>

          {/* User Profile */}
          <div className="flex items-center space-x-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-gray-900">{user.name || 'User'}</p>
              <p className="text-xs text-gray-500">{user.email || ''}</p>
            </div>
            <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
              <span className="text-white font-semibold text-sm">
                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TopNavbar;
