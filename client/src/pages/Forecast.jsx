import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import { forecastAPI } from '../services/api';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { Loader2 } from 'lucide-react';

const Forecast = () => {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [forecastData, setForecastData] = useState([]);
  const [summary, setSummary] = useState(null);

  const loadForecast = async (targetDays = days) => {
    try {
      setLoading(true);
      setError('');
      const res = await forecastAPI.generate(targetDays);
      const data = res.data?.data;
      const points = (data?.forecasts || []).map((item) => ({
        date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        balance: Number(item.predictedBalance),
        confidence: item.confidenceLevel,
      }));
      setForecastData(points);
      setSummary({
        currentBalance: data?.currentBalance ?? 0,
        avgDailyIncome: data?.avgDailyIncome ?? 0,
        avgDailyExpenses: data?.avgDailyExpenses ?? 0,
        avgDailyChange: data?.avgDailyChange ?? 0,
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load forecast.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForecast(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavbar />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Forecast</h1>
                <p className="text-gray-600">Extended forecast analytics and trend monitoring.</p>
              </div>
              <div className="flex gap-2">
                {[7, 30].map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      setDays(d);
                      loadForecast(d);
                    }}
                    className={`px-4 py-2 rounded-lg border ${days === d ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>
            </div>

            {summary && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="glass-panel rounded-xl p-4"><p className="text-xs text-gray-500">Current Balance</p><p className="text-xl font-bold">${Number(summary.currentBalance).toFixed(2)}</p></div>
                <div className="glass-panel rounded-xl p-4"><p className="text-xs text-gray-500">Avg Daily Income</p><p className="text-xl font-bold text-green-600">${Number(summary.avgDailyIncome).toFixed(2)}</p></div>
                <div className="glass-panel rounded-xl p-4"><p className="text-xs text-gray-500">Avg Daily Expenses</p><p className="text-xl font-bold text-red-600">${Number(summary.avgDailyExpenses).toFixed(2)}</p></div>
                <div className="glass-panel rounded-xl p-4"><p className="text-xs text-gray-500">Avg Daily Change</p><p className={`text-xl font-bold ${Number(summary.avgDailyChange) >= 0 ? 'text-green-600' : 'text-red-600'}`}>${Number(summary.avgDailyChange).toFixed(2)}</p></div>
              </div>
            )}

            <div className="glass-panel rounded-xl p-6">
              {loading ? (
                <div className="h-[360px] flex items-center justify-center text-gray-600">
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Loading forecast...
                </div>
              ) : error ? (
                <div className="h-[360px] flex items-center justify-center text-red-600">{error}</div>
              ) : forecastData.length === 0 ? (
                <div className="h-[360px] flex items-center justify-center text-gray-500">No forecast data available.</div>
              ) : (
                <ResponsiveContainer width="100%" height={360}>
                  <LineChart data={forecastData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                    <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="balance" stroke="#3b82f6" strokeWidth={2} dot={false} name="Predicted Balance" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Forecast;