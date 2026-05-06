import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle token expiration
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = String(error.config?.url || '');
    const isAuthRequest = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (error.response?.status === 401 && !isAuthRequest) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
};

// Transaction APIs
export const transactionAPI = {
  getAll: (params) => api.get('/transactions', { params }),
  create: (data) => api.post('/transactions', data),
  upload: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/transactions/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  deleteAll: () => api.delete('/transactions'),
  delete: (id) => api.delete(`/transactions/${id}`),
};

export const searchAPI = {
  semantic: (q) => api.get('/search', { params: { q } }),
};

// Forecast APIs
export const forecastAPI = {
  generate: (days = 30) => api.get('/forecast', { params: { days } }),
  getStored: () => api.get('/forecast/stored'),
  getMetrics: () => api.get('/forecast/metrics'),
};

export const analyticsAPI = {
  getDashboard: () => api.get('/analytics/dashboard'),
  getCategoryBreakdown: () => api.get('/analytics/category-breakdown'),
  getMonthlyTrend: () => api.get('/analytics/monthly-trend'),
  getAnomalies: () => api.get('/analytics/anomalies'),
  getRunwaySafety: (threshold) => api.get('/analytics/runway-safety', { params: threshold ? { threshold } : {} }),
};

export const budgetAPI = {
  create: (data) => api.post('/budgets', data),
  getAll: () => api.get('/budgets'),
  getStatus: () => api.get('/budgets/status'),
  getOverview: () => api.get('/budgets/overview'),
};

export const goalAPI = {
  create: (data) => api.post('/goals', data),
  getAll: () => api.get('/goals'),
  updateProgress: (id, current_amount) => api.patch(`/goals/${id}/progress`, { current_amount }),
  delete: (id) => api.delete(`/goals/${id}`),
};

export const userAPI = {
  getProfile: () => api.get('/users/me'),
  updateProfile: (data) => api.put('/users/me', data),
  updatePassword: (currentPassword, newPassword) => api.post('/users/password', { currentPassword, newPassword }),
  getIntegrations: () => api.get('/users/integrations'),
  updateIntegrations: (integrations) => api.put('/users/integrations', integrations),
};

// AI APIs
export const aiAPI = {
  generateInsights: () => api.post('/ai/insights'),
  getInsights: (refresh = false) => api.get('/ai/insights', { params: refresh ? { refresh: true } : {} }),
  chat: (question) => api.post('/ai/chat', { question }),
};

export default api;
