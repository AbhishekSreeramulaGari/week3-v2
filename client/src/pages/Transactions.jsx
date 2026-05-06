import React, { useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import { transactionAPI } from '../services/api';
import { Loader2, Trash2, RefreshCw } from 'lucide-react';

const Transactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    type: '',
    category: '',
    startDate: '',
    endDate: '',
  });

  const loadTransactions = async () => {
    try {
      setLoading(true);
      setError('');
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => String(v).trim() !== '')
      );
      const res = await transactionAPI.getAll(params);
      setTransactions(res.data.transactions || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => {
    const unique = new Set(transactions.map((t) => t.category).filter(Boolean));
    return Array.from(unique).sort();
  }, [transactions]);

  const handleDelete = async (id) => {
    try {
      setDeletingId(id);
      await transactionAPI.delete(id);
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete transaction.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteAll = async () => {
    if (transactions.length === 0 || deletingAll) return;

    const confirmed = window.confirm('Delete all transactions? This action cannot be undone.');
    if (!confirmed) return;

    try {
      setDeletingAll(true);
      setError('');
      await transactionAPI.deleteAll();
      setTransactions([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete all transactions.');
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavbar />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Transactions</h1>
                <p className="text-gray-600">Review and manage income and expense records.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDeleteAll}
                  disabled={deletingAll || transactions.length === 0}
                  className="inline-flex items-center px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deletingAll ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                  Remove All
                </button>
                <button
                  onClick={loadTransactions}
                  className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-4 mb-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={filters.type}
                onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}
                className="px-3 py-2 border rounded-lg"
              >
                <option value="">All Types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>

              <select
                value={filters.category}
                onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
                className="px-3 py-2 border rounded-lg"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
                className="px-3 py-2 border rounded-lg"
              />

              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
                className="px-3 py-2 border rounded-lg"
              />

              <div className="md:col-span-4 flex gap-2">
                <button
                  onClick={loadTransactions}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Apply Filters
                </button>
                <button
                  onClick={() => {
                    setFilters({ type: '', category: '', startDate: '', endDate: '' });
                    setTimeout(loadTransactions, 0);
                  }}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  Clear
                </button>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg">
                {error}
              </div>
            )}

            <div className="glass-panel rounded-xl overflow-hidden">
              {loading ? (
                <div className="p-8 flex items-center justify-center text-gray-600">
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Loading transactions...
                </div>
              ) : transactions.length === 0 ? (
                <div className="p-8 text-center text-gray-500">No transactions found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="text-left px-4 py-3">Date</th>
                        <th className="text-left px-4 py-3">Category</th>
                        <th className="text-left px-4 py-3">Type</th>
                        <th className="text-right px-4 py-3">Amount</th>
                        <th className="text-left px-4 py-3">Description</th>
                        <th className="text-center px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((t) => (
                        <tr key={t.id} className="border-t">
                          <td className="px-4 py-3">{new Date(t.date).toLocaleDateString()}</td>
                          <td className="px-4 py-3">{t.category}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-1 rounded text-xs ${t.type === 'income' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {t.type}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">${Number(t.amount).toFixed(2)}</td>
                          <td className="px-4 py-3">{t.description || '-'}</td>
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => handleDelete(t.id)}
                              disabled={deletingId === t.id}
                              className="inline-flex items-center px-3 py-1.5 text-red-600 hover:bg-red-50 rounded"
                            >
                              {deletingId === t.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Transactions;