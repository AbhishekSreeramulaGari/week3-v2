import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import { Save, ShieldCheck, UserCircle, KeyRound, PlugZap, PiggyBank } from 'lucide-react';
import { goalAPI } from '../services/api';
import { budgetAPI } from '../services/api';
import { userAPI } from '../services/api';

const SETTINGS_KEY = 'cashflow_settings';

const Settings = () => {
  const [profile, setProfile] = useState({ name: '', email: '' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [integrations, setIntegrations] = useState({ openaiEnabled: true, geminiEnabled: false, chromaEnabled: false });
  const [goals, setGoals] = useState([]);
  const [goalForm, setGoalForm] = useState({
    name: '',
    goal_type: 'emergency_fund',
    target_amount: '',
    target_date: '',
  });
  const [budgetForm, setBudgetForm] = useState({ category: '', monthly_limit: '' });
  const [budgets, setBudgets] = useState([]);
  const [goalProgress, setGoalProgress] = useState({});
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      const [profileResponse, integrationsResponse] = await Promise.all([
        userAPI.getProfile(),
        userAPI.getIntegrations(),
      ]);

      const user = profileResponse.data.user || {};
      setProfile({ name: user.name || '', email: user.email || '' });
      setIntegrations((prev) => ({ ...prev, ...(integrationsResponse.data.integrations || {}) }));
      localStorage.setItem('user', JSON.stringify(user));
    } catch (error) {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      setProfile({ name: user.name || '', email: user.email || '' });
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setIntegrations((prev) => ({ ...prev, ...parsed.integrations }));
        } catch {
          // ignore malformed local storage
        }
      }
      setMessage('Using local settings fallback. Backend user APIs unavailable.');
    }

    await loadGoals();
    await loadBudgets();
  };

  const loadGoals = async () => {
    try {
      const response = await goalAPI.getAll();
      setGoals(response.data.goals || []);
    } catch (error) {
      setMessage('Failed to load goals.');
    }
  };

  const loadBudgets = async () => {
    try {
      const response = await budgetAPI.getAll();
      setBudgets(response.data.budgets || []);
    } catch (error) {
      setMessage('Failed to load budgets.');
    }
  };

  const saveProfile = async () => {
    try {
      const response = await userAPI.updateProfile(profile);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      setMessage('Profile updated successfully.');
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to update profile.');
    }
  };

  const savePassword = async () => {
    if (!passwords.newPassword || passwords.newPassword.length < 8) {
      setMessage('New password must be at least 8 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setMessage('New password and confirm password do not match.');
      return;
    }
    try {
      await userAPI.updatePassword(passwords.currentPassword, passwords.newPassword);
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMessage('Password updated successfully.');
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to update password.');
    }
  };

  const saveIntegrations = async () => {
    try {
      await userAPI.updateIntegrations(integrations);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ integrations }));
      setMessage('Integration settings saved successfully.');
    } catch (error) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ integrations }));
      setMessage('Backend update failed; integration settings saved locally.');
    }
  };

  const createGoal = async () => {
    try {
      if (!goalForm.name || !goalForm.target_amount) {
        setMessage('Goal name and target amount are required.');
        return;
      }

      await goalAPI.create({
        ...goalForm,
        target_amount: Number(goalForm.target_amount),
        target_date: goalForm.target_date || null,
      });

      setGoalForm({ name: '', goal_type: 'emergency_fund', target_amount: '', target_date: '' });
      setMessage('Goal created successfully.');
      await loadGoals();
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to create goal.');
    }
  };

  const updateGoal = async (goalId) => {
    try {
      const value = goalProgress[goalId];
      if (value === undefined || value === '') {
        setMessage('Enter a progress amount before updating.');
        return;
      }

      await goalAPI.updateProgress(goalId, Number(value));
      setMessage('Goal progress updated.');
      await loadGoals();
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to update goal progress.');
    }
  };

  const removeGoal = async (goalId) => {
    try {
      await goalAPI.delete(goalId);
      setMessage('Goal deleted.');
      await loadGoals();
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to delete goal.');
    }
  };

  const saveBudget = async () => {
    try {
      if (!budgetForm.category || !budgetForm.monthly_limit) {
        setMessage('Budget category and monthly limit are required.');
        return;
      }

      await budgetAPI.create({
        category: budgetForm.category,
        monthly_limit: Number(budgetForm.monthly_limit),
      });

      setBudgetForm({ category: '', monthly_limit: '' });
      setMessage('Budget saved successfully.');
      await loadBudgets();
    } catch (error) {
      setMessage(error.response?.data?.error || 'Failed to save budget.');
    }
  };

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavbar />
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-5xl mx-auto space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Settings</h1>
              <p className="text-gray-600">Manage profile, password, and integrations.</p>
            </div>

            {message && (
              <div className="p-3 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-sm">
                {message}
              </div>
            )}

            <section className="glass-panel rounded-xl p-6">
              <div className="flex items-center mb-4"><UserCircle className="w-5 h-5 mr-2 text-blue-600" /><h2 className="text-lg font-semibold">Profile</h2></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input className="border rounded-lg px-3 py-2" placeholder="Name" value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
                <input className="border rounded-lg px-3 py-2" placeholder="Email" value={profile.email} onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} />
              </div>
              <button onClick={saveProfile} className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                <Save className="w-4 h-4 mr-2" /> Save Profile
              </button>
            </section>

            <section className="glass-panel rounded-xl p-6">
              <div className="flex items-center mb-4"><KeyRound className="w-5 h-5 mr-2 text-blue-600" /><h2 className="text-lg font-semibold">Password</h2></div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input type="password" className="border rounded-lg px-3 py-2" placeholder="Current Password" value={passwords.currentPassword} onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))} />
                <input type="password" className="border rounded-lg px-3 py-2" placeholder="New Password" value={passwords.newPassword} onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))} />
                <input type="password" className="border rounded-lg px-3 py-2" placeholder="Confirm Password" value={passwords.confirmPassword} onChange={(e) => setPasswords((p) => ({ ...p, confirmPassword: e.target.value }))} />
              </div>
              <button onClick={savePassword} className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                <ShieldCheck className="w-4 h-4 mr-2" /> Update Password
              </button>
            </section>

            <section className="glass-panel rounded-xl p-6">
              <div className="flex items-center mb-4"><PlugZap className="w-5 h-5 mr-2 text-blue-600" /><h2 className="text-lg font-semibold">Integrations</h2></div>
              <div className="space-y-3">
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={integrations.openaiEnabled} onChange={(e) => setIntegrations((i) => ({ ...i, openaiEnabled: e.target.checked }))} />
                  OpenAI Insights
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={integrations.geminiEnabled} onChange={(e) => setIntegrations((i) => ({ ...i, geminiEnabled: e.target.checked }))} />
                  Gemini Insights
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={integrations.chromaEnabled} onChange={(e) => setIntegrations((i) => ({ ...i, chromaEnabled: e.target.checked }))} />
                  Chroma Vector Search
                </label>
              </div>
              <button onClick={saveIntegrations} className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                <Save className="w-4 h-4 mr-2" /> Save Integrations
              </button>
            </section>

            <section className="glass-panel rounded-xl p-6">
              <div className="flex items-center mb-4"><PiggyBank className="w-5 h-5 mr-2 text-blue-600" /><h2 className="text-lg font-semibold">Budgets</h2></div>
              <p className="text-sm text-gray-600 mb-4">Set monthly limits by category. Saving an existing category updates its limit.</p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  className="border rounded-lg px-3 py-2"
                  placeholder="Category (e.g., Groceries)"
                  value={budgetForm.category}
                  onChange={(e) => setBudgetForm((b) => ({ ...b, category: e.target.value }))}
                />
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="border rounded-lg px-3 py-2"
                  placeholder="Monthly Limit"
                  value={budgetForm.monthly_limit}
                  onChange={(e) => setBudgetForm((b) => ({ ...b, monthly_limit: e.target.value }))}
                />
                <button onClick={saveBudget} className="inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                  <Save className="w-4 h-4 mr-2" /> Save Budget
                </button>
              </div>

              <div className="mt-5 space-y-2">
                {budgets.length === 0 ? (
                  <p className="text-sm text-gray-500">No budgets created yet.</p>
                ) : (
                  budgets.map((budget) => (
                    <div key={budget.id} className="flex items-center justify-between border rounded-lg px-3 py-2">
                      <p className="text-sm font-medium text-gray-900">{budget.category}</p>
                      <p className="text-sm text-gray-700">${Number(budget.monthly_limit).toFixed(2)} / month</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="glass-panel rounded-xl p-6">
              <div className="flex items-center mb-4"><ShieldCheck className="w-5 h-5 mr-2 text-blue-600" /><h2 className="text-lg font-semibold">Goal Engine</h2></div>
              <p className="text-sm text-gray-600 mb-4">Set financial goals and track required monthly targets with progress forecasts.</p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input className="border rounded-lg px-3 py-2" placeholder="Goal Name" value={goalForm.name} onChange={(e) => setGoalForm((g) => ({ ...g, name: e.target.value }))} />
                <select className="border rounded-lg px-3 py-2" value={goalForm.goal_type} onChange={(e) => setGoalForm((g) => ({ ...g, goal_type: e.target.value }))}>
                  <option value="emergency_fund">Emergency Fund</option>
                  <option value="debt_payoff">Debt Payoff</option>
                  <option value="vacation">Vacation</option>
                </select>
                <input type="number" className="border rounded-lg px-3 py-2" placeholder="Target Amount" value={goalForm.target_amount} onChange={(e) => setGoalForm((g) => ({ ...g, target_amount: e.target.value }))} />
                <input type="date" className="border rounded-lg px-3 py-2" value={goalForm.target_date} onChange={(e) => setGoalForm((g) => ({ ...g, target_date: e.target.value }))} />
              </div>

              <button onClick={createGoal} className="mt-4 inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                <Save className="w-4 h-4 mr-2" /> Create Goal
              </button>

              <div className="mt-6 space-y-3">
                {goals.length === 0 ? (
                  <p className="text-sm text-gray-500">No goals created yet.</p>
                ) : goals.map((goal) => (
                  <div key={goal.id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-gray-900">{goal.name}</p>
                        <p className="text-xs text-gray-500">{goal.goal_type.replace('_', ' ')} • Target ${Number(goal.target_amount).toFixed(2)} • Current ${Number(goal.current_amount).toFixed(2)}</p>
                        <p className="text-xs text-gray-600 mt-1">Progress: {goal.progress_percentage}% • Required/month: ${Number(goal.required_monthly_contribution).toFixed(2)} • Forecast: {goal.forecast_status}</p>
                        <p className="text-xs text-gray-600">Projected completion: {goal.projected_completion_date || 'N/A'}</p>
                      </div>
                      <button onClick={() => removeGoal(goal.id)} className="text-xs px-3 py-1 rounded border border-red-300 text-red-600 hover:bg-red-50">Delete</button>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <input
                        type="number"
                        className="border rounded-lg px-3 py-2 text-sm w-56"
                        placeholder="Update current amount"
                        value={goalProgress[goal.id] ?? ''}
                        onChange={(e) => setGoalProgress((p) => ({ ...p, [goal.id]: e.target.value }))}
                      />
                      <button onClick={() => updateGoal(goal.id)} className="text-xs px-3 py-2 rounded bg-gray-900 text-white hover:bg-black">Update Progress</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Settings;