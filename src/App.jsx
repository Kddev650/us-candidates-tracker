import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  LayoutDashboard,
  Users,
  PhoneCall,
  CalendarCheck,
  Award,
  History,
  LogOut,
  Search,
  Download,
  Menu,
  X,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const CHART_COLORS = ['#7c3aed', '#d946ef', '#ec4899', '#f59e0b', '#10b981', '#6366f1'];

function exportToCSV(rows, filename = 'us_candidates_export.csv') {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] ?? '';
          const escaped = String(val).replace(/"/g, '""');
          return `"${escaped}"`;
        })
        .join(',')
    ),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  const [profile, setProfile] = useState(null);
  const [activeTab, setActiveTab] = useState('summary');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [candidates, setCandidates] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [offers, setOffers] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [summaryStatusFilter, setSummaryStatusFilter] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s) {
        setOtpStep(false);
        setOtpCode('');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) {
      fetchAllData(session.user);
    }
  }, [session]);

  async function fetchAllData(user) {
    setDataLoading(true);
    setDataError('');
    try {
      const [profRes, candRes, intRes, offRes, logRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('candidates').select('*').order('s_no', { ascending: true }),
        supabase.from('interviews').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('offers').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100),
      ]);

      if (profRes.data) setProfile(profRes.data);
      if (candRes.error) throw candRes.error;
      setCandidates(candRes.data || []);
      setInterviews(intRes.data || []);
      setOffers(offRes.data || []);
      setActivityLogs(logRes.data || []);
    } catch (err) {
      setDataError(err.message || 'Failed to load data.');
    } finally {
      setDataLoading(false);
    }
  }

  async function handleOtpLogin(e) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    setSubmittingAuth(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) throw error;
      setOtpStep(true);
      setAuthMsg('OTP sent. Enter the 6-digit code from your inbox or spam folder.');
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    setSubmittingAuth(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: 'email',
      });
      if (error) throw error;
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handlePasswordLogin(e) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    setSubmittingAuth(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setCandidates([]);
    setOtpStep(false);
    setOtpCode('');
  }

  const teams = useMemo(() => {
    const s = new Set(candidates.map((c) => c.team).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (teamFilter !== 'ALL' && c.team !== teamFilter) return false;
      if (statusFilter !== 'ALL' && (c.active_status || '').toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return [
        c.candidate_name,
        c.team,
        c.applying_mode,
        c.applying_employee,
        c.poc_name,
        c.active_status,
        c.reason_remarks,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [candidates, searchQuery, teamFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = candidates.length;
    const active = candidates.filter((c) => (c.active_status || '').toLowerCase() === 'active').length;
    const inactive = total - active;
    const uniquePocs = new Set(candidates.map((c) => c.poc_name).filter(Boolean)).size;

    const teamMap = {};
    const modeMap = {};
    const pocMap = {};

    candidates.forEach((c) => {
      const t = c.team || 'Unassigned';
      const m = c.applying_mode || 'Other';
      const p = c.poc_name || 'Unassigned';
      teamMap[t] = (teamMap[t] || 0) + 1;
      modeMap[m] = (modeMap[m] || 0) + 1;
      pocMap[p] = (pocMap[p] || 0) + 1;
    });

    return {
      total,
      active,
      inactive,
      uniquePocs,
      teamData: Object.entries(teamMap).map(([name, value]) => ({ name, value })),
      modeData: Object.entries(modeMap).map(([name, count]) => ({ name, count })),
      pocList: Object.entries(pocMap)
        .map(([poc, count]) => ({ poc, count }))
        .sort((a, b) => b.count - a.count),
    };
  }, [candidates]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950 text-zinc-200">
        Loading US Candidates Tracker...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-950 via-purple-950 to-fuchsia-950 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 border border-purple-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shadow-fuchsia-600/30">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-zinc-900">US Candidates Tracker</h1>
              <p className="text-xs text-zinc-500">CareerX internal dashboard (invite-only)</p>
            </div>
          </div>

          <div className="flex rounded-lg bg-zinc-100 p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('otp');
                setOtpStep(false);
                setOtpCode('');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition ${
                authMode === 'otp' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'
              }`}
            >
              Email OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setOtpStep(false);
                setOtpCode('');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition ${
                authMode === 'password' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'
              }`}
            >
              Password
            </button>
          </div>

          {authMode === 'otp' ? (
            <form onSubmit={otpStep ? handleVerifyOtp : handleOtpLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  disabled={otpStep}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500 disabled:bg-zinc-100"
                />
              </div>

              {otpStep && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">6-Digit OTP Code</label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-fuchsia-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 text-white font-medium text-sm transition disabled:opacity-60"
              >
                {submittingAuth ? 'Please wait...' : otpStep ? 'Verify OTP' : 'Send Email OTP'}
              </button>

              {otpStep && (
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setAuthMsg('');
                    setAuthErr('');
                  }}
                  className="w-full py-2 rounded-lg border border-zinc-300 text-zinc-700 text-xs font-medium hover:bg-zinc-50"
                >
                  Change Email / Resend
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500"
                />
              </div>

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 text-white font-medium text-sm transition disabled:opacity-60"
              >
                {submittingAuth ? 'Please wait...' : 'Sign In'}
              </button>
            </form>
          )}

          {authMsg && <p className="mt-4 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">{authMsg}</p>}
          {authErr && <p className="mt-4 text-xs text-rose-700 bg-rose-50 p-3 rounded-lg">{authErr}</p>}
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'summary', label: 'Summary', icon: LayoutDashboard },
    { id: 'candidates', label: `Candidates (${candidates.length})`, icon: Users },
    { id: 'pocs', label: 'POC Tracking', icon: PhoneCall },
    { id: 'interviews', label: `Interviews (${interviews.length})`, icon: CalendarCheck },
    { id: 'offers', label: `Offers (${offers.length})`, icon: Award },
    { id: 'logs', label: 'Activity Logs', icon: History },
  ];

  return (
    <div className="min-h-screen flex bg-zinc-100 text-zinc-900">
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-gray-950 text-zinc-200 flex flex-col transform transition-transform lg:translate-x-0 lg:static ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">US Candidates Tracker</h2>
            <span className="inline-block mt-1 px-2.5 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/30">
              {profile?.role || 'member'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-zinc-400 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-900/40'
                    : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                }`}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800">
          <div className="text-xs text-zinc-400 truncate mb-2">{session.user.email}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-zinc-900 hover:bg-rose-600 text-zinc-200 hover:text-white text-xs font-medium transition"
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-zinc-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-zinc-200 text-zinc-600"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-lg font-semibold text-zinc-900 capitalize">{activeTab}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchAllData(session.user)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
            >
              <RefreshCw size={14} className={dataLoading ? 'animate-spin' : ''} />
              Refresh
            </button>
            {activeTab === 'candidates' && (
              <button
                type="button"
                onClick={() => exportToCSV(filteredCandidates, 'us_candidates_filtered.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-xs font-medium"
              >
                <Download size={14} />
                Export CSV
              </button>
            )}
          </div>
        </header>

        <main className="p-4 lg:p-6 space-y-6 flex-1 overflow-x-hidden">
          {dataError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              Error: {dataError}
            </div>
          )}

          {activeTab === 'summary' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter('ALL')}
                  className={`text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-violet-600 to-indigo-600 transition ${
                    summaryStatusFilter === 'ALL' ? 'ring-4 ring-violet-300' : 'hover:opacity-95'
                  }`}
                >
                  <div className="text-xs font-medium text-violet-100">Total Candidates</div>
                  <div className="text-2xl font-bold mt-1">{stats.total}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter('Active')}
                  className={`text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-emerald-500 to-teal-600 transition ${
                    summaryStatusFilter === 'Active' ? 'ring-4 ring-emerald-300' : 'hover:opacity-95'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-medium text-emerald-100">
                    <span>Active</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px]">Active</span>
                  </div>
                  <div className="text-2xl font-bold mt-1">{stats.active}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter('Inactive')}
                  className={`text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-amber-500 to-orange-500 transition ${
                    summaryStatusFilter === 'Inactive' ? 'ring-4 ring-amber-300' : 'hover:opacity-95'
                  }`}
                >
                  <div className="text-xs font-medium text-amber-100">Inactive / Hold</div>
                  <div className="text-2xl font-bold mt-1">{stats.inactive}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('pocs')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-blue-600 to-violet-600 hover:opacity-95 transition"
                >
                  <div className="text-xs font-medium text-blue-100">Total POCs</div>
                  <div className="text-2xl font-bold mt-1">{stats.uniquePocs}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('interviews')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-fuchsia-600 to-pink-600 hover:opacity-95 transition"
                >
                  <div className="text-xs font-medium text-fuchsia-100">Interviews</div>
                  <div className="text-2xl font-bold mt-1">{interviews.length}</div>
                </button>
              </div>

              {summaryStatusFilter && (
                <div className="bg-white rounded-xl shadow-sm border border-purple-200 overflow-hidden">
                  <div className="px-4 py-3 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between">
                    <div className="text-sm font-semibold text-zinc-900">
                      Summary Breakdown: {summaryStatusFilter} Candidates
                    </div>
                    <button
                      type="button"
                      onClick={() => setSummaryStatusFilter(null)}
                      className="text-xs font-medium text-zinc-700 hover:text-zinc-950 px-2.5 py-1 rounded border border-zinc-300 bg-white"
                    >
                      Close
                    </button>
                  </div>

                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead className="bg-zinc-100 text-zinc-700 sticky top-0">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">#</th>
                          <th className="px-4 py-2.5 font-semibold">Candidate</th>
                          <th className="px-4 py-2.5 font-semibold">Team</th>
                          <th className="px-4 py-2.5 font-semibold">Mode</th>
                          <th className="px-4 py-2.5 font-semibold">POC</th>
                          <th className="px-4 py-2.5 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {candidates
                          .filter((c) => {
                            if (summaryStatusFilter === 'ALL') return true;
                            const status = (c.active_status || '').toLowerCase();
                            return summaryStatusFilter === 'Active' ? status === 'active' : status !== 'active';
                          })
                          .map((c, i) => {
                            const isActive = (c.active_status || '').toLowerCase() === 'active';
                            return (
                              <tr key={c.id || c.s_no || i} className="hover:bg-purple-50/40">
                                <td className="px-4 py-2 text-zinc-500">{c.s_no ?? i + 1}</td>
                                <td className="px-4 py-2 font-medium text-zinc-900">{c.candidate_name}</td>
                                <td className="px-4 py-2">{c.team}</td>
                                <td className="px-4 py-2">{c.applying_mode}</td>
                                <td className="px-4 py-2">{c.poc_name}</td>
                                <td className="px-4 py-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                      isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        isActive ? 'bg-emerald-600' : 'bg-amber-600'
                                      }`}
                                    />
                                    {c.active_status || 'Unknown'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl shadow-sm border border-zinc-200">
                  <h3 className="text-sm font-semibold text-zinc-800 mb-4">Team Split</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.teamData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={95}
                          paddingAngle={3}
                        >
                          {stats.teamData.map((_entry, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl shadow-sm border border-zinc-200">
                  <h3 className="text-sm font-semibold text-zinc-800 mb-4">Applying Mode Split</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.modeData}>
                        <defs>
                          <linearGradient id="royalBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9333ea" />
                            <stop offset="100%" stopColor="#d946ef" />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip />
                        <Bar dataKey="count" fill="url(#royalBar)" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'candidates' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-zinc-200 flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[220px]">
                  <Search size={16} className="absolute left-3 top-2.5 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, team, employee, POC..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500"
                  />
                </div>
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                >
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {t === 'ALL' ? 'All Teams' : t}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                >
                  <option value="ALL">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <span className="text-xs text-zinc-500 font-medium">
                  Showing {filteredCandidates.length} of {candidates.length}
                </span>
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[65vh]">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-zinc-100 text-zinc-700 sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 font-semibold">#</th>
                      <th className="px-4 py-3 font-semibold">Candidate</th>
                      <th className="px-4 py-3 font-semibold">Team</th>
                      <th className="px-4 py-3 font-semibold">Mode</th>
                      <th className="px-4 py-3 font-semibold">Employee</th>
                      <th className="px-4 py-3 font-semibold">POC</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredCandidates.map((c, i) => {
                      const isActive = (c.active_status || '').toLowerCase() === 'active';
                      return (
                        <tr
                          key={c.id || c.s_no || i}
                          className={i % 2 === 0 ? 'bg-white hover:bg-purple-50/40' : 'bg-zinc-50/60 hover:bg-purple-50/40'}
                        >
                          <td className="px-4 py-2.5 text-zinc-500">{c.s_no ?? i + 1}</td>
                          <td className="px-4 py-2.5 font-medium text-zinc-900">{c.candidate_name}</td>
                          <td className="px-4 py-2.5">{c.team}</td>
                          <td className="px-4 py-2.5">{c.applying_mode}</td>
                          <td className="px-4 py-2.5">{c.applying_employee}</td>
                          <td className="px-4 py-2.5">{c.poc_name}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isActive ? 'bg-emerald-600' : 'bg-amber-600'
                                }`}
                              />
                              {c.active_status || 'Unknown'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'pocs' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">POC Name</th>
                    <th className="px-4 py-3 font-semibold">Assigned Candidates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {stats.pocList.map((row) => (
                    <tr key={row.poc} className="hover:bg-purple-50/40">
                      <td className="px-4 py-2.5 font-medium">{row.poc}</td>
                      <td className="px-4 py-2.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-xs font-semibold">
                          {row.count}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'interviews' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[75vh]">
              {interviews.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No interview records found.</p>
              ) : (
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-zinc-100 text-zinc-700 sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 font-semibold">#</th>
                      <th className="px-4 py-3 font-semibold">Candidate</th>
                      <th className="px-4 py-3 font-semibold">Client / Role</th>
                      <th className="px-4 py-3 font-semibold">Date & Time</th>
                      <th className="px-4 py-3 font-semibold">Round</th>
                      <th className="px-4 py-3 font-semibold">POC</th>
                      <th className="px-4 py-3 font-semibold">Team</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {interviews.map((item, i) => (
                      <tr
                        key={item.id || i}
                        className={i % 2 === 0 ? 'bg-white hover:bg-purple-50/40' : 'bg-zinc-50/60 hover:bg-purple-50/40'}
                      >
                        <td className="px-4 py-2.5 text-zinc-500">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-zinc-900">{item.candidate_name || '-'}</td>
                        <td className="px-4 py-2.5">
                          <div>{item.company_client || '-'}</div>
                          {item.role_title && <div className="text-xs text-zinc-500">{item.role_title}</div>}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-medium">{item.interview_date || '-'}</div>
                          <div className="text-xs text-zinc-500">{item.interview_time || ''}</div>
                        </td>
                        <td className="px-4 py-2.5">{item.round_name || '-'}</td>
                        <td className="px-4 py-2.5">{item.poc_name || '-'}</td>
                        <td className="px-4 py-2.5">{item.team || '-'}</td>
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-fuchsia-100 text-fuchsia-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-600" />
                            {item.status || 'Scheduled'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-600">{item.verification_status || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'offers' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-4 overflow-x-auto">
              {offers.length === 0 ? (
                <p className="text-sm text-zinc-500">No offer records found.</p>
              ) : (
                <pre className="text-xs bg-zinc-50 p-3 rounded-lg overflow-x-auto">
                  {JSON.stringify(offers, null, 2)}
                </pre>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-4 overflow-x-auto">
              {activityLogs.length === 0 ? (
                <p className="text-sm text-zinc-500">No activity logs found.</p>
              ) : (
                <pre className="text-xs bg-zinc-50 p-3 rounded-lg overflow-x-auto">
                  {JSON.stringify(activityLogs, null, 2)}
                </pre>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
