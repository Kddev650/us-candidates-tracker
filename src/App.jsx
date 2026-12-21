eimport React, { useEffect, useMemo, useState } from 'react';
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

const CHART_COLORS = ['#2563eb', '#0d9488', '#f59e0b', '#7c3aed', '#ec4899', '#64748b'];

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
  const [authMode, setAuthMode] = useState('otp'); // 'otp' | 'password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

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
  const [summaryStatusFilter, setSummaryStatusFilter] = useState(null); // null | 'ALL' | 'Active' | 'Inactive'

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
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
      setDataError(err.message || 'Data load cheyadam lo error vachindi.');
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
      setAuthMsg('Login link / OTP mee email ki pampam. Inbox (or Spam) check cheyandi.');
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
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        Loading US Candidates Tracker...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-11 w-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/30">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">US Candidates Tracker</h1>
              <p className="text-xs text-slate-500">CareerX internal dashboard (invite-only)</p>
            </div>
          </div>

          <div className="flex rounded-lg bg-slate-100 p-1 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('otp');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition ${
                authMode === 'otp' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Email OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition ${
                authMode === 'password' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Password
            </button>
          </div>

          <form onSubmit={authMode === 'otp' ? handleOtpLogin : handlePasswordLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {authMode === 'password' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm transition disabled:opacity-60"
            >
              {submittingAuth
                ? 'Please wait...'
                : authMode === 'otp'
                ? 'Send Email OTP'
                : 'Sign In'}
            </button>
          </form>

          {authMsg && <p className="mt-4 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">{authMsg}</p>}
          {authErr && <p className="mt-4 text-xs text-rose-700 bg-rose-50 p-3 rounded-lg">{authErr}</p>}
        </div>
      </div>
    );
  }

  const navItems = [
    { id: '', label: 'Summary', icon: LayoutDashboard },
    { id: 'candidates', label: `Candidates (${candidates.length})`, icon: Users },
    { id: 'pocs', label: 'POC Tracking', icon: PhoneCall },
    { id: 'interviews', label: `Interviews (${interviews.length})`, icon: CalendarCheck },
    { id: 'offers', label: `Offers (${offers.length})`, icon: Award },
    { id: 'logs', label: 'Activity Logs', icon: History },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-slate-900 text-slate-200 flex flex-col transform transition-transform lg:translate-x-0 lg:static ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">US Candidates Tracker</h2>
            <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-blue-600/20 text-blue-300 border border-blue-500/30">
              {profile?.role || 'member'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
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
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="text-xs text-slate-400 truncate mb-2">{session.user.email}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white text-xs font-medium transition"
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-600"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 capitalize">{activeTab}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchAllData(session.user)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <RefreshCw size={14} className={dataLoading ? 'animate-spin' : ''} />
              Refresh
            </button>
            {activeTab === 'candidates' && (
              <button
                type="button"
                onClick={() => exportToCSV(filteredCandidates, 'us_candidates_filtered.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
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
              className={`text-left bg-white p-4 rounded-xl shadow-sm border border-l-4 border-l-blue-600 transition ${
                summaryStatusFilter === 'ALL' ? 'ring-2 ring-blue-500 border-blue-300' : 'border-slate-200 hover:shadow-md'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Total Candidates</div>
              <div className="text-2xl font-bold mt-1">{stats.total}</div>
            </button>

            <button
              type="button"
              onClick={() => setSummaryStatusFilter('Active')}
              className={`text-left bg-white p-4 rounded-xl shadow-sm border border-l-4 border-l-emerald-500 transition ${
                summaryStatusFilter === 'Active' ? 'ring-2 ring-emerald-500 border-emerald-300' : 'border-slate-200 hover:shadow-md'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Active</div>
              <div className="text-2xl font-bold mt-1 text-emerald-700">{stats.active}</div>
            </button>

            <button
              type="button"
              onClick={() => setSummaryStatusFilter('Inactive')}
              className={`text-left bg-white p-4 rounded-xl shadow-sm border border-l-4 border-l-amber-500 transition ${
                summaryStatusFilter === 'Inactive' ? 'ring-2 ring-amber-500 border-amber-300' : 'border-slate-200 hover:shadow-md'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Inactive / Hold</div>
              <div className="text-2xl font-bold mt-1 text-amber-700">{stats.inactive}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pocs')}
              className="text-left bg-white p-4 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-violet-500 hover:shadow-md transition"
            >
              <div className="text-xs font-medium text-slate-500">Total POCs</div>
              <div className="text-2xl font-bold mt-1 text-violet-700">{stats.uniquePocs}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('interviews')}
              className="text-left bg-white p-4 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-pink-500 hover:shadow-md transition"
            >
              <div className="text-xs font-medium text-slate-500">Interviews</div>
              <div className="text-2xl font-bold mt-1 text-pink-700">{interviews.length}</div>
            </button>
          </div>

          {summaryStatusFilter && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="text-sm font-semibold text-slate-800">
                  Summary Breakdown: {summaryStatusFilter} Candidates
                </div>
                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter(null)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded border border-slate-300 bg-white"
                >
                  Close
                </button>
              </div>

              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">#</th>
                      <th className="px-4 py-2.5 font-semibold">Candidate</th>
                      <th className="px-4 py-2.5 font-semibold">Team</th>
                      <th className="px-4 py-2.5 font-semibold">Mode</th>
                      <th className="px-4 py-2.5 font-semibold">POC</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidates
                      .filter((c) => {
                        if (summaryStatusFilter === 'ALL') return true;
                        const status = (c.active_status || '').toLowerCase();
                        return summaryStatusFilter === 'Active' ? status === 'active' : status !== 'active';
                      })
                      .map((c, i) => (
                        <tr key={c.id || c.s_no || i} className="hover:bg-blue-50/40">
                          <td className="px-4 py-2 text-slate-500">{c.s_no ?? i + 1}</td>
                          <td className="px-4 py-2 font-medium text-slate-900">{c.candidate_name}</td>
                          <td className="px-4 py-2">{c.team}</td>
                          <td className="px-4 py-2">{c.applying_mode}</td>
                          <td className="px-4 py-2">{c.poc_name}</td>
                          <td className="px-4 py-2">{c.active_status || 'Unknown'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
              </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-800 mb-4">Team Split</h3>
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

                <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-800 mb-4">Applying Mode Split</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.modeData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip />
                        <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'candidates' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[220px]">
                  <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, team, employee, POC..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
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
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="ALL">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <span className="text-xs text-slate-500 font-medium">
                  Showing {filteredCandidates.length} of {candidates.length}
                </span>
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto max-h-[65vh]">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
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
                  <tbody className="divide-y divide-slate-100">
                    {filteredCandidates.map((c, i) => {
                      const isActive = (c.active_status || '').toLowerCase() === 'active';
                      return (
                        <tr
                          key={c.id || c.s_no || i}
                          className={i % 2 === 0 ? 'bg-white hover:bg-blue-50/40' : 'bg-slate-50/60 hover:bg-blue-50/40'}
                        >
                          <td className="px-4 py-2.5 text-slate-500">{c.s_no ?? i + 1}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{c.candidate_name}</td>
                          <td className="px-4 py-2.5">{c.team}</td>
                          <td className="px-4 py-2.5">{c.applying_mode}</td>
                          <td className="px-4 py-2.5">{c.applying_employee}</td>
                          <td className="px-4 py-2.5">{c.poc_name}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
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
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">POC Name</th>
                    <th className="px-4 py-3 font-semibold">Assigned Candidates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.pocList.map((row) => (
                    <tr key={row.poc} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium">{row.poc}</td>
                      <td className="px-4 py-2.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold">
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
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto max-h-[75vh]">
          {interviews.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No interview records found.</p>
          ) : (
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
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
              <tbody className="divide-y divide-slate-100">
                {interviews.map((item, i) => (
                  <tr
                    key={item.id || i}
                    className={i % 2 === 0 ? 'bg-white hover:bg-blue-50/40' : 'bg-slate-50/60 hover:bg-blue-50/40'}
                  >
                    <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{item.candidate_name || '-'}</td>
                    <td className="px-4 py-2.5">
                      <div>{item.company_client || '-'}</div>
                      {item.role_title && <div className="text-xs text-slate-500">{item.role_title}</div>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-medium">{item.interview_date || '-'}</div>
                      <div className="text-xs text-slate-500">{item.interview_time || ''}</div>
                    </td>
                    <td className="px-4 py-2.5">{item.round_name || '-'}</td>
                    <td className="px-4 py-2.5">{item.poc_name || '-'}</td>
                    <td className="px-4 py-2.5">{item.team || '-'}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        {item.status || 'Scheduled'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{item.verification_status || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

          {activeTab === 'offers' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 overflow-x-auto">
              {offers.length === 0 ? (
                <p className="text-sm text-slate-500">No offer records found.</p>
              ) : (
                <pre className="text-xs bg-slate-50 p-3 rounded-lg overflow-x-auto">
                  {JSON.stringify(offers, null, 2)}
                </pre>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 overflow-x-auto">
              {activityLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No activity logs found.</p>
              ) : (
                <pre className="text-xs bg-slate-50 p-3 rounded-lg overflow-x-auto">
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
