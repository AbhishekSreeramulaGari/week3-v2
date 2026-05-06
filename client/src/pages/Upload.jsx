import React, { useState } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import { transactionAPI } from '../services/api';
import { UploadCloud, FileText, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

const Upload = () => {
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const onFileSelect = (selectedFile) => {
    setError('');
    setResult(null);

    if (!selectedFile) return;

    const isCsv =
      selectedFile.type === 'text/csv' || selectedFile.name.toLowerCase().endsWith('.csv');

    if (!isCsv) {
      setFile(null);
      setError('Please select a valid CSV file.');
      return;
    }

    setFile(selectedFile);
  };

  const handleInputChange = (e) => {
    onFileSelect(e.target.files?.[0]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    onFileSelect(e.dataTransfer.files?.[0]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please choose a CSV file first.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await transactionAPI.upload(file);
      setResult(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-transparent">
      <Sidebar />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavbar />

        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-4xl mx-auto">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Upload CSV</h1>
            <p className="text-gray-600 mb-6">Import transaction data in bulk.</p>

            <div className="glass-panel rounded-xl p-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-8 text-center transition ${
                    dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50'
                  }`}
                >
                  <UploadCloud className="w-10 h-10 text-blue-600 mx-auto mb-3" />
                  <p className="text-gray-800 font-medium mb-1">Drag & drop your CSV file here</p>
                  <p className="text-sm text-gray-500 mb-4">or click to browse</p>

                  <label className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer transition">
                    <FileText className="w-4 h-4 mr-2" />
                    Choose CSV
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleInputChange}
                      className="hidden"
                    />
                  </label>

                  {file && (
                    <p className="mt-4 text-sm text-gray-700">
                      Selected: <span className="font-semibold">{file.name}</span>
                    </p>
                  )}
                </div>

                <div className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-4">
                  Expected format: <code>date,category,type,amount,description</code>
                </div>

                <button
                  type="submit"
                  disabled={loading || !file}
                  className="inline-flex items-center px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4 mr-2" />
                      Upload Transactions
                    </>
                  )}
                </button>
              </form>

              {error && (
                <div className="mt-5 flex items-start p-3 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-red-600 mr-2 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {result && (
                <div className="mt-5 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center mb-2">
                    <CheckCircle2 className="w-5 h-5 text-green-600 mr-2" />
                    <p className="font-semibold text-green-800">{result.message}</p>
                  </div>
                  <p className="text-sm text-green-700">
                    Inserted: {result.inserted} / {result.total}
                  </p>
                  {Array.isArray(result.errors) && result.errors.length > 0 && (
                    <div className="mt-3">
                      <p className="text-sm font-medium text-amber-700 mb-1">Row errors:</p>
                      <ul className="text-xs text-amber-700 space-y-1 max-h-40 overflow-y-auto">
                        {result.errors.map((rowErr, idx) => (
                          <li key={idx}>- {rowErr}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Upload;