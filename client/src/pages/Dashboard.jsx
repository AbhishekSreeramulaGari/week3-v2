import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import InsightCard from '../components/InsightCard';
import ChatAssistant from '../components/ChatAssistant';
import {
  forecastAPI,
  aiAPI,
  analyticsAPI,
  budgetAPI,
  searchAPI,
} from '../services/api';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Loader,
  AlertCircle,
} from 'lucide-react';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState(null);
  const [forecastData, setForecastData] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [budgetStatus, setBudgetStatus] = useState([]);
  const [budgetOverview, setBudgetOverview] = useState(null);
  const [runwaySafety, setRunwaySafety] = useState(null);
  const [insights, setInsights] = useState([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    if (hasLoadedRef.current) {
      return;
    }

    hasLoadedRef.current = true;
    loadDashboardData();
  }, [navigate]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      const [
        dashboardResponse,
        forecastResponse,
        categoryResponse,
        trendResponse,
        anomaliesResponse,
        budgetResponse,
        budgetOverviewResponse,
        runwaySafetyResponse,
      ] = await Promise.all([
        analyticsAPI.getDashboard(),
        forecastAPI.generate(30),
        analyticsAPI.getCategoryBreakdown(),
        analyticsAPI.getMonthlyTrend(),
        analyticsAPI.getAnomalies(),
        budgetAPI.getStatus(),
        budgetAPI.getOverview(),
        analyticsAPI.getRunwaySafety(),
      ]);

      setMetrics(dashboardResponse.data.data);

      const forecastPayload = forecastResponse.data.data;
      const chartData = (forecastPayload?.forecasts || []).map((item) => ({
        date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        balance: item.predictedBalance,
        confidence: item.confidenceLevel,
      }));
      setForecastData(chartData);

      setCategoryData(categoryResponse.data.data || []);
      setMonthlyTrend((trendResponse.data.data || []).map((item) => ({
        ...item,
        label: item.month,
      })));
      setAnomalies(anomaliesResponse.data.anomalies || []);
      setBudgetStatus(budgetResponse.data.status || []);
      setBudgetOverview(budgetOverviewResponse.data.overview || null);
      setRunwaySafety(runwaySafetyResponse.data.data || null);

      loadInsights(false);
      loadInsights(true, false);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadInsights = async (refresh = false, showLoader = true) => {
    try {
      if (showLoader) {
        setInsightsLoading(true);
      }
      const response = await aiAPI.getInsights(refresh);
      if (response.data.insights && response.data.insights.length > 0) {
        setInsights(response.data.insights.slice(0, 5));
      } else if (refresh) {
        await generateNewInsights();
      }
    } catch (error) {
      console.error('Error loading insights:', error);
    } finally {
      if (showLoader) {
        setInsightsLoading(false);
      }
    }
  };

  const generateNewInsights = async () => {
    try {
      setInsightsLoading(true);
      const response = await aiAPI.generateInsights();
      setInsights(response.data.insights || []);
    } catch (error) {
      console.error('Error generating insights:', error);
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleSearch = async (term) => {
    setSearchTerm(term);

    if (!term || term.trim().length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    try {
      setSearching(true);
      const response = await searchAPI.semantic(term);
      setSearchResults(response.data.results || []);
    } catch (error) {
      console.error('Search error:', error);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-center">
          <Loader className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavbar onSearch={handleSearch} searchTerm={searchTerm} />

        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-7xl mx-auto space-y-8">
            {searchTerm && searchTerm.length >= 2 && (
              <div className="glass-panel rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-semibold text-gray-900">
                    Search Results for "{searchTerm}"
                  </h2>
                  <div className="flex items-center gap-3">
                    {searching && <Loader className="w-5 h-5 text-blue-600 animate-spin" />}
                  </div>
                </div>

                {searchResults.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase">Date</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase">Category</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase">Description</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase">Merchant</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-600 uppercase">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {searchResults.map((txn) => (
                          <tr key={txn.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-sm text-gray-900">{new Date(txn.date).toLocaleDateString()}</td>
                            <td className="px-4 py-3 text-sm text-gray-900">{txn.category}</td>
                            <td className="px-4 py-3 text-sm text-gray-600">{txn.description || '-'}</td>
                            <td className="px-4 py-3 text-sm text-gray-600">{txn.merchant || '-'}</td>
                            <td className="px-4 py-3 text-sm font-medium text-right text-red-600">
                              ${parseFloat(txn.amount).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : !searching ? (
                  <p className="text-gray-500 text-center py-8">No matches found for "{searchTerm}"</p>
                ) : null}
              </div>
            )}

            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Dashboard Overview</h1>
              <p className="text-gray-600">Monitor trends, anomalies, budgets, and AI financial guidance</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <MetricCard title="Current Balance" value={metrics?.currentBalance || 0} icon={Wallet} type="balance" />
              <MetricCard title="Total Income" value={metrics?.totalIncome || 0} icon={TrendingUp} type="income" />
              <MetricCard title="Total Expenses" value={metrics?.totalExpenses || 0} icon={TrendingDown} type="expense" />
              <MetricCard
                title="Risk Level"
                value={metrics?.riskLevel ? metrics.riskLevel.charAt(0).toUpperCase() + metrics.riskLevel.slice(1) : 'Low'}
                icon={AlertTriangle}
                type="risk"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass-panel rounded-xl p-6">
                <div className="flex items-center mb-2">
                  <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
                  <h3 className="text-sm font-semibold text-gray-900">Anomaly Alerts</h3>
                </div>
                <p className="text-2xl font-bold text-gray-900">{anomalies.length}</p>
                <p className="text-sm text-gray-500 mt-1">Unusual spending events detected</p>
              </div>

              <div className="glass-panel rounded-xl p-6">
                <h3 className="text-sm font-semibold text-gray-900">Weekly Spend</h3>
                <p className="text-2xl font-bold text-gray-900 mt-2">${Number(metrics?.weeklySpend || 0).toLocaleString()}</p>
                <p className="text-sm text-gray-500 mt-1">Average over last 4 weeks</p>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Budget Overview</h3>
                  <p className="text-sm text-gray-500 mt-1">Monthly budget usage across all configured categories</p>
                </div>
                <button
                  onClick={() => navigate('/settings')}
                  className="px-3 py-1.5 border border-blue-200 text-blue-700 rounded-lg text-sm hover:bg-blue-50"
                >
                  Set Budget
                </button>
              </div>

              {budgetOverview ? (
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mt-4">
                  <div>
                    <p className="text-xs text-gray-500">Categories</p>
                    <p className="text-xl font-bold text-gray-900">{budgetOverview.totalCategories}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Warnings</p>
                    <p className={`text-xl font-bold ${budgetOverview.warningCategories > 0 ? 'text-red-600' : 'text-green-600'}`}>{budgetOverview.warningCategories}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Total Limit</p>
                    <p className="text-xl font-bold text-gray-900">${Number(budgetOverview.totalLimit || 0).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Spent</p>
                    <p className="text-xl font-bold text-gray-900">${Number(budgetOverview.totalSpent || 0).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Remaining</p>
                    <p className="text-xl font-bold text-gray-900">${Number(budgetOverview.remaining || 0).toFixed(2)}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500 mt-4">No budget overview data available.</p>
              )}
            </div>

            {runwaySafety && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="glass-panel rounded-xl p-6">
                  <h3 className="text-sm font-semibold text-gray-900">Cash Runway</h3>
                  <p className="text-2xl font-bold text-gray-900 mt-2">
                    {runwaySafety.daysUntilThreshold === null ? 'N/A' : `${runwaySafety.daysUntilThreshold} days`}
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    Until balance reaches threshold ${Number(runwaySafety.threshold || 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-gray-500 mt-2">
                    Avg daily burn: ${Number(runwaySafety.avgDailyBurn || 0).toFixed(2)} • Coverage: {runwaySafety.monthsOfCoverage ?? 'N/A'} months
                  </p>
                </div>

                <div className="glass-panel rounded-xl p-6">
                  <h3 className="text-sm font-semibold text-gray-900">Safety Score</h3>
                  <p className="text-2xl font-bold text-gray-900 mt-2">{Number(runwaySafety.safetyScore || 0)}/100</p>
                  <p className={`text-sm mt-1 ${
                    runwaySafety.riskBand === 'low' ? 'text-green-600' : runwaySafety.riskBand === 'medium' ? 'text-amber-600' : 'text-red-600'
                  }`}>
                    Risk band: {runwaySafety.riskBand}
                  </p>
                  <ul className="mt-3 space-y-1 text-xs text-gray-600 list-disc list-inside">
                    {(runwaySafety.recommendedActions || []).slice(0, 3).map((action, index) => (
                      <li key={`runway-action-${index}`}>{action}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChartCard title="Cash Flow Forecast" description="Moving average + weekly seasonality projection">
                {forecastData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={forecastData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                      <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="balance" stroke="#3b82f6" strokeWidth={2} dot={false} name="Predicted Balance" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-gray-500">
                    <p>No forecast data available.</p>
                  </div>
                )}
              </ChartCard>

              <ChartCard title="Monthly Spending Trend" description="Income vs expenses by month">
                {monthlyTrend.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={monthlyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                      <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="income" fill="#10b981" name="Income" />
                      <Bar dataKey="expenses" fill="#ef4444" name="Expenses" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-gray-500">
                    <p>No monthly trend data.</p>
                  </div>
                )}
              </ChartCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChartCard title="Expense Breakdown" description="Top spending categories">
                {categoryData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        outerRadius={100}
                        dataKey="value"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-gray-500">
                    <p>No expense data available.</p>
                  </div>
                )}
              </ChartCard>

              <ChartCard title="Budget Usage Cards" description="Current month category budget consumption">
                {budgetStatus.length > 0 ? (
                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
                    {budgetStatus.map((budget) => (
                      <div key={budget.id} className="border border-gray-200 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="font-medium text-gray-900">{budget.category}</p>
                          <span className={`text-xs font-semibold ${budget.warning ? 'text-red-600' : 'text-green-600'}`}>
                            {budget.percentage_used}% used
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                          <div
                            className={`h-2 rounded-full ${budget.warning ? 'bg-red-500' : 'bg-blue-500'}`}
                            style={{ width: `${Math.min(100, budget.percentage_used)}%` }}
                          />
                        </div>
                        <p className="text-xs text-gray-600">
                          Spent ${budget.spent_this_month} / Limit ${budget.monthly_limit} • Remaining ${budget.remaining_budget}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-gray-500">
                    <p>No budgets configured yet.</p>
                  </div>
                )}
              </ChartCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChartCard title="Anomaly Alerts" description="Transactions above mean + 2σ threshold">
                {anomalies.length > 0 ? (
                  <div className="space-y-3 max-h-[280px] overflow-y-auto pr-2">
                    {anomalies.slice(0, 8).map((item, index) => (
                      <div key={`${item.date}-${item.category}-${index}`} className="border border-red-100 bg-red-50 rounded-lg p-3">
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-gray-900">{item.category}</p>
                          <p className="text-sm font-semibold text-red-600">${Number(item.amount).toFixed(2)}</p>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          {new Date(item.date).toLocaleDateString()} • Expected: {item.expected_range} • Score: {item.anomaly_score}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-[280px] flex items-center justify-center text-gray-500">
                    <p>No anomalies detected in current history.</p>
                  </div>
                )}
              </ChartCard>

              <InsightCard insights={insights} loading={insightsLoading} onRefresh={() => loadInsights(true)} />
            </div>
          </div>
        </main>
      </div>

      <ChatAssistant />
    </div>
  );
};

export default Dashboard;
