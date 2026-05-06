import React from 'react';
import { TrendingUp, TrendingDown, DollarSign, AlertTriangle } from 'lucide-react';

const MetricCard = ({ title, value, change, type, icon: Icon }) => {
  const isPositive = change >= 0;
  const isIncome = type === 'income';
  const isRisk = type === 'risk';

  const getCardColor = () => {
    if (isRisk) {
      if (value.toLowerCase() === 'low') return 'text-green-600 bg-green-50';
      if (value.toLowerCase() === 'medium') return 'text-yellow-600 bg-yellow-50';
      return 'text-red-600 bg-red-50';
    }
    return 'text-blue-600 bg-blue-50';
  };

  const getRiskIcon = () => {
    if (!isRisk) return Icon || DollarSign;
    return AlertTriangle;
  };

  const CardIcon = getRiskIcon();

  return (
    <div className="glass-panel rounded-xl p-6 hover:shadow-xl transition-shadow">
      <div className="flex items-center justify-between mb-4">
        <div className={`w-12 h-12 rounded-lg ${getCardColor()} flex items-center justify-center`}>
          <CardIcon className="w-6 h-6" />
        </div>
        {change !== undefined && !isRisk && (
          <div className={`flex items-center ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
            {isPositive ? (
              <TrendingUp className="w-4 h-4 mr-1" />
            ) : (
              <TrendingDown className="w-4 h-4 mr-1" />
            )}
            <span className="text-sm font-semibold">
              {Math.abs(change)}%
            </span>
          </div>
        )}
      </div>
      <h3 className="text-gray-600 text-sm font-medium mb-1">{title}</h3>
      <p className="text-2xl font-bold text-gray-900">
        {isRisk ? value : `$${typeof value === 'number' ? value.toLocaleString() : value}`}
      </p>
    </div>
  );
};

export default MetricCard;
