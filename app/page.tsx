'use client';

import { useState, useEffect, useCallback } from 'react';

interface Trade {
  id: string;
  date: string;
  pair: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number | null;
  size: number;
  pnl: number | null;
  pnlPct: number | null;
  wishSignal: string;
  notes: string;
  status: 'open' | 'closed';
}

interface WishSignal {
  symbol: string;
  signal: string;
  regime: string;
  confidence: string;
}

const STORAGE_KEY = 'trading_journal_trades';

const INITIAL_TRADES: Trade[] = [
  {
    id: '1',
    date: '2026-03-24',
    pair: 'EUR/USD',
    direction: 'LONG',
    entryPrice: 0.8620,
    exitPrice: 0.8660,
    size: 100000,
    pnl: 400,
    pnlPct: 0.46,
    wishSignal: 'BUY',
    notes: 'Retest of support + macro score 7/10',
    status: 'closed',
  },
  {
    id: '2',
    date: '2026-03-24',
    pair: 'BTC/USD',
    direction: 'LONG',
    entryPrice: 69800,
    exitPrice: null,
    size: 0.5,
    pnl: null,
    pnlPct: null,
    wishSignal: 'WATCH',
    notes: 'Watching — high VIX regime',
    status: 'open',
  },
];

const WISH_PAIRS = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'USD/CAD', 'AUD/USD', 'USD/CHF', 'BTC/USD', 'ETH/USD', 'GOLD', 'SPX'];

function exportTrades(trades: Trade[]) {
  const csv = [
    'Date,Pair,Direction,Entry,Exit,Size,P&L ($),P&L (%),Signal,Notes,Status',
    ...trades.map(t =>
      `${t.date},${t.pair},${t.direction},${t.entryPrice},${t.exitPrice ?? ''},${t.size},${t.pnl ?? ''},${t.pnlPct ?? ''},${t.wishSignal},${t.notes},${t.status}`
    ),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `trading-journal-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function TradingJournal() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [wishSignals, setWishSignals] = useState<WishSignal[]>([]);
  const [loadingSignals, setLoadingSignals] = useState(false);

  // Form state
  const [formPair, setFormPair] = useState('EUR/USD');
  const [formDirection, setFormDirection] = useState<'LONG' | 'SHORT'>('LONG');
  const [formEntry, setFormEntry] = useState('');
  const [formExit, setFormExit] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formSignal, setFormSignal] = useState('WATCH');
  const [formNotes, setFormNotes] = useState('');
  const [formStatus, setFormStatus] = useState<'open' | 'closed'>('open');

  // Load from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setTrades(JSON.parse(stored));
      } catch {
        setTrades(INITIAL_TRADES);
      }
    } else {
      setTrades(INITIAL_TRADES);
    }
  }, []);

  // Save to localStorage
  useEffect(() => {
    if (trades.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
    }
  }, [trades]);

  const fetchWishSignals = useCallback(async () => {
    setLoadingSignals(true);
    const signals: WishSignal[] = [];
    const pairs = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCAD', 'AUDUSD', 'BTCUSD', 'ETHUSD', 'GOLD', 'SPX'];
    await Promise.allSettled(
      pairs.map(async (pair) => {
        try {
          const res = await fetch(`/api/wish/${pair}/json`);
          if (res.ok) {
            const json = await res.json();
            signals.push({
              symbol: pair.replace(/(USD|XAU)/g, (m) => (m === 'XAU' ? 'GOLD' : '/' + m)).replace('//', '/'),
              signal: json.signal?.final || json.regime || 'N/A',
              regime: json.regime || 'N/A',
              confidence: json.confidence || 'N/A',
            });
          }
        } catch { /* skip */ }
      })
    );
    setWishSignals(signals);
    setLoadingSignals(false);
  }, []);

  useEffect(() => {
    fetchWishSignals();
  }, [fetchWishSignals]);

  const handleAddTrade = () => {
    if (!formEntry || !formSize) return;
    const entry = parseFloat(formEntry);
    const exit = formExit ? parseFloat(formExit) : null;
    const size = parseFloat(formSize);
    let pnl: number | null = null;
    let pnlPct: number | null = null;

    if (exit) {
      const diff = formDirection === 'LONG' ? exit - entry : entry - exit;
      pnl = diff * size;
      pnlPct = (diff / entry) * 100 * (formDirection === 'SHORT' ? -1 : 1);
    }

    const trade: Trade = {
      id: Date.now().toString(),
      date: new Date().toISOString().split('T')[0],
      pair: formPair,
      direction: formDirection,
      entryPrice: entry,
      exitPrice: exit,
      size,
      pnl,
      pnlPct,
      wishSignal: formSignal,
      notes: formNotes,
      status: formStatus,
    };

    setTrades((prev) => [trade, ...prev]);
    setShowForm(false);
    setFormEntry('');
    setFormExit('');
    setFormSize('');
    setFormNotes('');
  };

  const handleCloseTrade = (id: string, exitPrice: number) => {
    setTrades((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const diff = t.direction === 'LONG' ? exitPrice - t.entryPrice : t.entryPrice - exitPrice;
        const pnl = diff * t.size;
        const pnlPct = (diff / t.entryPrice) * 100 * (t.direction === 'SHORT' ? -1 : 1);
        return { ...t, exitPrice, pnl, pnlPct, status: 'closed' as const };
      })
    );
  };

  const handleDeleteTrade = (id: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== id));
  };

  const closedTrades = trades.filter((t) => t.status === 'closed');
  const openTrades = trades.filter((t) => t.status === 'open');
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const winRate = closedTrades.length > 0
    ? (closedTrades.filter((t) => (t.pnl || 0) > 0).length / closedTrades.length) * 100
    : 0;

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-yellow-400">📔 Trading Journal</h1>
          <p className="text-gray-400 text-sm mt-1">
            WISH-powered trade log + P&L tracker
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => exportTrades(trades)}
            className="px-4 py-2 text-sm bg-gray-800 border border-gray-700 rounded hover:bg-gray-700 transition"
          >
            📥 Export CSV
          </button>
          <button
            onClick={fetchWishSignals}
            disabled={loadingSignals}
            className="px-4 py-2 text-sm bg-blue-900 border border-blue-700 rounded hover:bg-blue-800 transition disabled:opacity-50"
          >
            {loadingSignals ? '⏳ Loading...' : '🔄 Refresh WISH'}
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 text-sm bg-yellow-600 hover:bg-yellow-500 rounded font-semibold transition"
          >
            + New Trade
          </button>
        </div>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-gray-900 border border-gray-800 rounded p-4">
          <div className="text-xs text-gray-500 uppercase">Total P&L (Closed)</div>
          <div className={`text-2xl font-bold mt-1 ${totalPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalPnl >= 0 ? '+' : ''}{totalPnl.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
          </div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded p-4">
          <div className="text-xs text-gray-500 uppercase">Win Rate</div>
          <div className={`text-2xl font-bold mt-1 ${winRate >= 50 ? 'text-green-400' : 'text-red-400'}`}>
            {winRate.toFixed(1)}%
          </div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded p-4">
          <div className="text-xs text-gray-500 uppercase">Closed Trades</div>
          <div className="text-2xl font-bold mt-1 text-white">{closedTrades.length}</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded p-4">
          <div className="text-xs text-gray-500 uppercase">Open Positions</div>
          <div className="text-2xl font-bold mt-1 text-yellow-400">{openTrades.length}</div>
        </div>
      </div>

      {/* New Trade Form */}
      {showForm && (
        <div className="bg-gray-900 border border-yellow-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold text-yellow-400 mb-4">New Trade</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-gray-400 block mb-1">Pair</label>
              <select
                value={formPair}
                onChange={(e) => setFormPair(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
              >
                {WISH_PAIRS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Direction</label>
              <select
                value={formDirection}
                onChange={(e) => setFormDirection(e.target.value as 'LONG' | 'SHORT')}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
              >
                <option value="LONG">LONG ▲</option>
                <option value="SHORT">SHORT ▼</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Entry Price</label>
              <input
                type="number"
                value={formEntry}
                onChange={(e) => setFormEntry(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
                placeholder="1.0850"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Exit Price</label>
              <input
                type="number"
                value={formExit}
                onChange={(e) => setFormExit(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
                placeholder="Leave empty if open"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Size (units)</label>
              <input
                type="number"
                value={formSize}
                onChange={(e) => setFormSize(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
                placeholder="100000"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">WISH Signal</label>
              <select
                value={formSignal}
                onChange={(e) => setFormSignal(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
              >
                <option>BUY</option>
                <option>SELL</option>
                <option>WATCH</option>
                <option>HOLD</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as 'open' | 'closed')}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
              >
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="text-xs text-gray-400 block mb-1">Notes</label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
                placeholder="Trade rationale, regime, etc."
              />
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button
              onClick={handleAddTrade}
              className="px-6 py-2 bg-yellow-600 hover:bg-yellow-500 rounded font-semibold"
            >
              Add Trade
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-6 py-2 bg-gray-700 hover:bg-gray-600 rounded"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Open Positions */}
      {openTrades.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-semibold text-yellow-400 uppercase tracking-wider mb-3">
            🔓 Open Positions ({openTrades.length})
          </h2>
          <div className="space-y-2">
            {openTrades.map((t) => (
              <div key={t.id} className="bg-gray-900 border border-yellow-800 rounded p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <span className={`px-2 py-1 rounded text-xs font-bold ${t.direction === 'LONG' ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'}`}>
                    {t.direction}
                  </span>
                  <span className="font-bold text-white">{t.pair}</span>
                  <span className="text-gray-400">@ {t.entryPrice.toLocaleString()}</span>
                  <span className="text-xs text-gray-500">Size: {t.size.toLocaleString()}</span>
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${t.wishSignal === 'BUY' ? 'bg-blue-900 text-blue-300' : t.wishSignal === 'SELL' ? 'bg-red-900 text-red-300' : 'bg-gray-700 text-gray-300'}`}>
                    WISH: {t.wishSignal}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <CloseTradeForm
                    onClose={(exit) => handleCloseTrade(t.id, exit)}
                    onDelete={() => handleDeleteTrade(t.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trade History */}
      <div>
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
          📜 Trade History ({closedTrades.length})
        </h2>
        {closedTrades.length === 0 ? (
          <div className="text-gray-500 text-center py-8">No closed trades yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-left">
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Pair</th>
                  <th className="pb-2 pr-4">Dir</th>
                  <th className="pb-2 pr-4">Entry</th>
                  <th className="pb-2 pr-4">Exit</th>
                  <th className="pb-2 pr-4">Size</th>
                  <th className="pb-2 pr-4">P&L</th>
                  <th className="pb-2 pr-4">P&L %</th>
                  <th className="pb-2 pr-4">Signal</th>
                  <th className="pb-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {closedTrades.map((t) => (
                  <tr key={t.id} className="border-b border-gray-900 hover:bg-gray-900">
                    <td className="py-2 pr-4 text-gray-400">{t.date}</td>
                    <td className="py-2 pr-4 font-bold text-white">{t.pair}</td>
                    <td className={`py-2 pr-4 font-semibold ${t.direction === 'LONG' ? 'text-green-400' : 'text-red-400'}`}>
                      {t.direction}
                    </td>
                    <td className="py-2 pr-4 font-mono">{t.entryPrice.toLocaleString()}</td>
                    <td className="py-2 pr-4 font-mono">{t.exitPrice?.toLocaleString()}</td>
                    <td className="py-2 pr-4">{t.size.toLocaleString()}</td>
                    <td className={`py-2 pr-4 font-bold ${(t.pnl || 0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {(t.pnl || 0) >= 0 ? '+' : ''}{t.pnl?.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </td>
                    <td className={`py-2 pr-4 font-semibold ${(t.pnlPct || 0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {(t.pnlPct || 0) >= 0 ? '+' : ''}{t.pnlPct?.toFixed(2)}%
                    </td>
                    <td className="py-2 pr-4">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${t.wishSignal === 'BUY' ? 'bg-blue-900 text-blue-300' : t.wishSignal === 'SELL' ? 'bg-red-900 text-red-300' : 'bg-gray-700 text-gray-300'}`}>
                        {t.wishSignal}
                      </span>
                    </td>
                    <td className="py-2 text-gray-400 text-xs">{t.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// Mini component: close trade inline
function CloseTradeForm({ onClose, onDelete }: { onClose: (exit: number) => void; onDelete: () => void }) {
  const [exit, setExit] = useState('');
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        value={exit}
        onChange={(e) => setExit(e.target.value)}
        placeholder="Exit price"
        className="w-24 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white text-sm"
      />
      <button
        onClick={() => { if (exit) { onClose(parseFloat(exit)); setExit(''); } }}
        className="px-3 py-1 text-xs bg-green-700 hover:bg-green-600 rounded"
      >
        Close
      </button>
      <button
        onClick={onDelete}
        className="px-3 py-1 text-xs bg-red-900 hover:bg-red-800 rounded"
      >
        ✕
      </button>
    </div>
  );
}
