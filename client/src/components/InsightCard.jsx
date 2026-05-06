import React from 'react';
import { Lightbulb, TrendingUp, AlertCircle, CheckCircle } from 'lucide-react';

const InsightCard = ({ insights, loading, onRefresh }) => {
  const getInsightIcon = (insight) => {
  const text =
    typeof insight === "string"
      ? insight
      : insight?.insight_text || "";

  const lowerInsight = text.toLowerCase();

  if (lowerInsight.includes("risk") || lowerInsight.includes("warning")) {
    return <AlertCircle className="w-5 h-5 text-red-500" />;
  }
  if (lowerInsight.includes("increase") || lowerInsight.includes("growth")) {
    return <TrendingUp className="w-5 h-5 text-green-500" />;
  }
  if (lowerInsight.includes("good") || lowerInsight.includes("success")) {
    return <CheckCircle className="w-5 h-5 text-blue-500" />;
  }

  return <Lightbulb className="w-5 h-5 text-yellow-500" />;
};
  return (
    <div className="glass-panel rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <Lightbulb className="w-6 h-6 text-blue-600 mr-2" />
          <h3 className="text-lg font-bold text-gray-900">AI Insights</h3>
        </div>
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={loading}
            className="text-xs px-3 py-1.5 border border-blue-200 text-blue-700 rounded-lg hover:bg-blue-50 disabled:opacity-50"
          >
            Refresh
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-full"></div>
            </div>
          ))}
        </div>
      ) : insights && insights.length > 0 ? (
        <ul className="space-y-3">
          {insights.map((insight, index) => (
            <li key={index} className="flex items-start">
              <span className="mr-3 mt-0.5 flex-shrink-0">
                {getInsightIcon(insight)}
              </span>
              <p className="text-sm text-gray-700 leading-relaxed">
                {typeof insight === 'string' ? insight : insight.insight_text}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-center py-8">
          <Lightbulb className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">
            No insights available yet. Add transactions to get AI-powered insights.
          </p>
        </div>
      )}
    </div>
  );
};

export default InsightCard;
