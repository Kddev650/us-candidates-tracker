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
  LayoutGrid,
  Table as TableIcon,
  UserCog,
  Briefcase,
  UserPlus,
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
const adminCreateUserUrl = import.meta.env.VITE_ADMIN_CREATE_USER_URL || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const CHART_COLORS = ['#7c3aed', '#d946ef', '#ec4899', '#f59e0b', '#10b981', '#6366f1'];

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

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
  const [profilesList, setProfilesList] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [pocFilter, setPocFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [interviewDayFilter, setInterviewDayFilter] = useState(getTodayIST());
  const [showAllDaysInterviews, setShowAllDaysInterviews] = useState(true);
  const [summaryStatusFilter, setSummaryStatusFilter] = useState(null);
  const [candidateViewMode, setCandidateViewMode] = useState('cards');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [roleUpdatingId, setRoleUpdatingId] = useState(null);

  // Super Admin Create User state
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('employee');
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserErr, setCreateUserErr] = useState('');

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
      const [profRes, candRes, intRes, offRes, logRes, allProfRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('candidates').select('*').order('s_no', { ascending: true }),
        supabase.from('interviews').select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from('offers').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      ]);

      if (profRes.data) setProfile(profRes.data);
      if (candRes.error) throw candRes.error;
      setCandidates(candRes.data || []);
      setInterviews(intRes.data || []);
      setOffers(offRes.data || []);
      setActivityLogs(logRes.data || []);
      if (!allProfRes.error) setProfilesList(allProfRes.data || []);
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

  async function handleRoleChange(userId, newRole) {
    setRoleUpdatingId(userId);
    setDataError('');
    try {
      const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', userId);
      if (error) throw error;
      setProfilesList((prev) => prev.map((p) => (p.id === userId ? { ...p, role: newRole } : p)));
    } catch (err) {
      setDataError(err.message || 'Failed to update role.');
    } finally {
      setRoleUpdatingId(null);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreateUserMsg('');
    setCreateUserErr('');
    if (!adminCreateUserUrl) {
      setCreateUserErr('VITE_ADMIN_CREATE_USER_URL set ledu. Deploy admin-create-user Edge Function first.');
      return;
    }
    setCreatingUser(true);
    try {
      const res = await fetch(adminCreateUserUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token || ''}`,
        },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          full_name: newUserName.trim(),
          password: newUserPassword || undefined,
          role: newUserRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create account');
      setCreateUserMsg(`Account created/invited for ${newUserEmail.trim()} (${newUserRole}).`);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      fetchAllData(session.user);
    } catch (err) {
      setCreateUserErr(err.message);
    } finally {
      setCreatingUser(false);
    }
  }

  const isSuperAdmin = (profile?.role || '').toLowerCase() === 'super_admin';
  const todayIST = getTodayIST();

  const candidateEmployeeMap = useMemo(() => {
    const map = {};
    candidates.forEach((c) => {
      if (c.id) map[`id:${c.id}`] = c.applying_employee || '';
      if (c.candidate_name) map[`name:${c.candidate_name.trim().toLowerCase()}`] = c.applying_employee || '';
    });
    return map;
  }, [candidates]);

  const interviewMetrics = useMemo(() => {
    const byStudent = {};
    const byPocDaily = {};
    const byEmployee = {};

    interviews.forEach((item) => {
      const sKey = item.candidate_id
        ? `id:${item.candidate_id}`
        : `name:${(item.candidate_name || '').trim().toLowerCase()}`;
      const isCompleted = (item.status || '').toLowerCase() === 'completed';
      const day = (item.interview_date || '').trim() || 'Unknown';
      const poc = (item.poc_name || '').trim() || 'Unassigned';
      const emp =
        (item.applying_employee || '').trim() ||
        candidateEmployeeMap[sKey] ||
        'Unassigned';

      if (!byStudent[sKey]) byStudent[sKey] = { total: 0, completed: 0, today: 0, items: [] };
      byStudent[sKey].total += 1;
      if (isCompleted) byStudent[sKey].completed += 1;
      if (day === todayIST) byStudent[sKey].today += 1;
      byStudent[sKey].items.push(item);

      if (!byPocDaily[poc]) byPocDaily[poc] = { poc, total: 0, completed: 0, today: 0, byDay: {} };
      byPocDaily[poc].total += 1;
      if (isCompleted) byPocDaily[poc].completed += 1;
      if (day === todayIST) byPocDaily[poc].today += 1;
      byPocDaily[poc].byDay[day] = (byPocDaily[poc].byDay[day] || 0) + 1;

      if (!byEmployee[emp]) {
        byEmployee[emp] = { employee: emp, total: 0, completed: 0, today: 0, candidates: new Set() };
      }
      byEmployee[emp].total += 1;
      if (isCompleted) byEmployee[emp].completed += 1;
      if (day === todayIST) byEmployee[emp].today += 1;
      byEmployee[emp].candidates.add(sKey);
    });

    return {
      byStudent,
      pocSummary: Object.values(byPocDaily).sort((a, b) => b.total - a.total),
      employeeSummary: Object.values(byEmployee)
        .map((e) => ({ ...e, uniqueCandidates: e.candidates.size }))
        .sort((a, b) => b.total - a.total),
    };
  }, [interviews, candidateEmployeeMap, todayIST]);

  function getStudentMetrics(student) {
    const byId = student?.id ? interviewMetrics.byStudent[`id:${student.id}`] : null;
    const byName = interviewMetrics.byStudent[`name:${(student?.candidate_name || '').trim().toLowerCase()}`];
    return byId || byName || { total: 0, completed: 0, today: 0, items: [] };
  }

  const teams = useMemo(() => ['ALL', ...Array.from(new Set(candidates.map((c) => c.team).filter(Boolean))).sort()], [candidates]);
  const pocs = useMemo(() => ['ALL', ...Array.from(new Set(candidates.map((c) => c.poc_name).filter(Boolean))).sort()], [candidates]);
  const employees = useMemo(
    () => ['ALL', ...Array.from(new Set(candidates.map((c) => c.applying_employee).filter(Boolean))).sort()],
    [candidates]
  );

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (teamFilter !== 'ALL' && c.team !== teamFilter) return false;
      if (pocFilter !== 'ALL' && c.poc_name !== pocFilter) return false;
      if (employeeFilter !== 'ALL' && c.applying_employee !== employeeFilter) return false;
      if (statusFilter !== 'ALL' && (c.active_status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (!q) return true;
      return [
        c.candidate_name,
        c.team,
        c.applying_mode,
        c.applying_employee,
        c.poc_name,
        c.active_status,
        c.reason_remarks,
        c.visa_type,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [candidates, searchQuery, teamFilter, pocFilter, employeeFilter, statusFilter]);

  const filteredInterviews = useMemo(() => {
    return interviews.filter((item) => {
      if (!showAllDaysInterviews && interviewDayFilter && item.interview_date !== interviewDayFilter) return false;
      if (pocFilter !== 'ALL' && item.poc_name !== pocFilter) return false;
      const emp = item.applying_employee || candidateEmployeeMap[`name:${(item.candidate_name || '').trim().toLowerCase()}`];
      if (employeeFilter !== 'ALL' && emp !== employeeFilter) return false;
      return true;
    });
  }, [interviews, showAllDaysInterviews, interviewDayFilter, pocFilter, employeeFilter, candidateEmployeeMap]);

  const stats = useMemo(() => {
    const total = candidates.length;
    const active = candidates.filter((c) => (c.active_status || '').toLowerCase() === 'active').length;
    const inactive = total - active;
    const uniquePocs = new Set(candidates.map((c) => c.poc_name).filter(Boolean)).size;
    const todayInterviews = interviews.filter((i) => i.interview_date === todayIST).length;

    const teamMap = {};
    const modeMap = {};
    candidates.forEach((c) => {
      const t = c.team || 'Unassigned';
      const m = c.applying_mode || 'Other';
      teamMap[t] = (teamMap[t] || 0) + 1;
      modeMap[m] = (modeMap[m] || 0) + 1;
    });

    return {
      total,
      active,
      inactive,
      uniquePocs,
      todayInterviews,
      teamData: Object.entries(teamMap).map(([name, value]) => ({ name, value })),
      modeData: Object.entries(modeMap).map(([name, count]) => ({ name, count })),
    };
  }, [candidates, interviews, todayIST]);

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
    { id: 'candidates', label: `Students (${candidates.length})`, icon: Users },
    { id: 'pocs', label: 'POC & Daily', icon: PhoneCall },
    { id: 'employees', label: 'Applied By', icon: Briefcase },
    { id: 'interviews', label: `Interviews (${interviews.length})`, icon: CalendarCheck },
    { id: 'offers', label: `Offers (${offers.length})`, icon: Award },
    { id: 'logs', label: 'Activity Logs', icon: History },
    ...(isSuperAdmin ? [{ id: 'users', label: 'Users & Accounts', icon: UserCog }] : []),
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
          <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-zinc-400 hover:text-white">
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
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-violet-600 to-indigo-600"
                >
                  <div className="text-xs text-violet-100">Total Students</div>
                  <div className="text-2xl font-bold mt-1">{stats.total}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter('Active')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-emerald-500 to-teal-600"
                >
                  <div className="text-xs text-emerald-100">Active</div>
                  <div className="text-2xl font-bold mt-1">{stats.active}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryStatusFilter('Inactive')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-amber-500 to-orange-500"
                >
                  <div className="text-xs text-amber-100">Inactive / Hold</div>
                  <div className="text-2xl font-bold mt-1">{stats.inactive}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('pocs')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-blue-600 to-violet-600"
                >
                  <div className="text-xs text-blue-100">Total POCs</div>
                  <div className="text-2xl font-bold mt-1">{stats.uniquePocs}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('interviews')}
                  className="text-left p-4 rounded-xl text-white shadow-md bg-gradient-to-br from-fuchsia-600 to-pink-600"
                >
                  <div className="text-xs text-fuchsia-100">Today Interviews ({todayIST})</div>
                  <div className="text-2xl font-bold mt-1">{stats.todayInterviews}</div>
                </button>
              </div>

              {summaryStatusFilter && (
                <div className="bg-white rounded-xl shadow-sm border border-purple-200 overflow-hidden">
                  <div className="px-4 py-3 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between">
                    <div className="text-sm font-semibold text-zinc-900">
                      Summary Breakdown: {summaryStatusFilter} Students
                    </div>
                    <button
                      type="button"
                      onClick={() => setSummaryStatusFilter(null)}
                      className="text-xs font-medium text-zinc-700 px-2.5 py-1 rounded border border-zinc-300 bg-white"
                    >
                      Close
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-zinc-100 text-zinc-700 sticky top-0">
                        <tr>
                          <th className="px-4 py-2">Student</th>
                          <th className="px-4 py-2">POC</th>
                          <th className="px-4 py-2">Applied By</th>
                          <th className="px-4 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {candidates
                          .filter((c) => {
                            if (summaryStatusFilter === 'ALL') return true;
                            const st = (c.active_status || '').toLowerCase();
                            return summaryStatusFilter === 'Active' ? st === 'active' : st !== 'active';
                          })
                          .map((c, i) => (
                            <tr key={c.id || i}>
                              <td className="px-4 py-2 font-medium">{c.candidate_name}</td>
                              <td className="px-4 py-2">{c.poc_name || '-'}</td>
                              <td className="px-4 py-2">{c.applying_employee || '-'}</td>
                              <td className="px-4 py-2">{c.active_status || '-'}</td>
                            </tr>
                          ))}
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
                        <Pie data={stats.teamData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={95}>
                          {stats.teamData.map((_e, idx) => (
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
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip />
                        <Bar dataKey="count" fill="#9333ea" radius={[6, 6, 0, 0]} />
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
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={16} className="absolute left-3 top-2.5 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student, POC, applied by, remarks..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-300 text-sm"
                  />
                </div>
                <select value={pocFilter} onChange={(e) => setPocFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                  {pocs.map((p) => (
                    <option key={p} value={p}>{p === 'ALL' ? 'All POCs' : p}</option>
                  ))}
                </select>
                <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                  {employees.map((e) => (
                    <option key={e} value={e}>{e === 'ALL' ? 'All Applied By' : e}</option>
                  ))}
                </select>
                <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                  {teams.map((t) => (
                    <option key={t} value={t}>{t === 'ALL' ? 'All Teams' : t}</option>
                  ))}
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                  <option value="ALL">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <div className="flex rounded-lg border border-zinc-200 overflow-hidden">
                  <button type="button" onClick={() => setCandidateViewMode('cards')} className={`px-3 py-2 text-xs font-medium flex items-center gap-1 ${candidateViewMode === 'cards' ? 'bg-purple-600 text-white' : 'bg-white'}`}>
                    <LayoutGrid size={14} /> Cards
                  </button>
                  <button type="button" onClick={() => setCandidateViewMode('table')} className={`px-3 py-2 text-xs font-medium flex items-center gap-1 ${candidateViewMode === 'table' ? 'bg-purple-600 text-white' : 'bg-white'}`}>
                    <TableIcon size={14} /> Table
                  </button>
                </div>
              </div>

              {candidateViewMode === 'cards' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredCandidates.map((c, i) => {
                    const isActive = (c.active_status || '').toLowerCase() === 'active';
                    const m = getStudentMetrics(c);
                    return (
                      <div
                        key={c.id || c.s_no || i}
                        onClick={() => setSelectedStudent({ student: c, metrics: m })}
                        className="cursor-pointer bg-white rounded-xl p-5 border border-zinc-200 hover:border-fuchsia-400 hover:shadow-md transition flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs text-zinc-400">#{c.s_no ?? i + 1} · {c.visa_type || 'Visa N/A'}</div>
                              <h3 className="text-base font-bold text-zinc-900">{c.candidate_name}</h3>
                            </div>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                              {c.active_status || 'Unknown'}
                            </span>
                          </div>

                          <div className="text-xs text-zinc-700 space-y-1">
                            <div><strong>POC:</strong> {c.poc_name || '-'}</div>
                            <div><strong>Applied By:</strong> {c.applying_employee || '-'} · <strong>Mode:</strong> {c.applying_mode || '-'}</div>
                          </div>

                          <p className="text-xs text-zinc-600 bg-zinc-50 rounded-lg p-2.5 border border-zinc-100 line-clamp-2">
                            {c.reason_remarks || c.description || 'No remarks/description added.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100 text-center">
                          <div className="bg-fuchsia-50 rounded-lg py-1.5">
                            <div className="text-[10px] text-fuchsia-700 font-medium">Today</div>
                            <div className="text-base font-bold text-fuchsia-950">{m.today}</div>
                          </div>
                          <div className="bg-purple-50 rounded-lg py-1.5">
                            <div className="text-[10px] text-purple-700 font-medium">Total</div>
                            <div className="text-base font-bold text-purple-950">{m.total}</div>
                          </div>
                          <div className="bg-emerald-50 rounded-lg py-1.5">
                            <div className="text-[10px] text-emerald-700 font-medium">Completed</div>
                            <div className="text-base font-bold text-emerald-950">{m.completed}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[65vh]">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-zinc-100 text-zinc-700 sticky top-0">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">POC</th>
                        <th className="px-4 py-3">Applied By</th>
                        <th className="px-4 py-3">Today</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Completed</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredCandidates.map((c, i) => {
                        const m = getStudentMetrics(c);
                        return (
                          <tr key={c.id || i} onClick={() => setSelectedStudent({ student: c, metrics: m })} className="cursor-pointer hover:bg-purple-50/40">
                            <td className="px-4 py-2.5 font-medium">{c.candidate_name}</td>
                            <td className="px-4 py-2.5">{c.poc_name || '-'}</td>
                            <td className="px-4 py-2.5">{c.applying_employee || '-'}</td>
                            <td className="px-4 py-2.5 font-semibold text-fuchsia-700">{m.today}</td>
                            <td className="px-4 py-2.5 font-semibold">{m.total}</td>
                            <td className="px-4 py-2.5 font-semibold text-emerald-700">{m.completed}</td>
                            <td className="px-4 py-2.5">{c.active_status || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'pocs' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700">
                  <tr>
                    <th className="px-4 py-3">POC Name</th>
                    <th className="px-4 py-3">Today ({todayIST})</th>
                    <th className="px-4 py-3">Total Interviews</th>
                    <th className="px-4 py-3">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {interviewMetrics.pocSummary.map((row) => (
                    <tr key={row.poc} className="hover:bg-purple-50/40">
                      <td className="px-4 py-2.5 font-medium">{row.poc}</td>
                      <td className="px-4 py-2.5 font-semibold text-fuchsia-700">{row.today}</td>
                      <td className="px-4 py-2.5 font-semibold">{row.total}</td>
                      <td className="px-4 py-2.5 text-emerald-700 font-semibold">{row.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'employees' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700">
                  <tr>
                    <th className="px-4 py-3">Applying Employee</th>
                    <th className="px-4 py-3">Students</th>
                    <th className="px-4 py-3">Today ({todayIST})</th>
                    <th className="px-4 py-3">Total Interviews</th>
                    <th className="px-4 py-3">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {interviewMetrics.employeeSummary.map((row) => (
                    <tr key={row.employee} className="hover:bg-purple-50/40">
                      <td className="px-4 py-2.5 font-medium">{row.employee}</td>
                      <td className="px-4 py-2.5">{row.uniqueCandidates}</td>
                      <td className="px-4 py-2.5 font-semibold text-fuchsia-700">{row.today}</td>
                      <td className="px-4 py-2.5 font-semibold">{row.total}</td>
                      <td className="px-4 py-2.5 text-emerald-700 font-semibold">{row.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'interviews' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-zinc-200 flex flex-wrap gap-3 items-center">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={showAllDaysInterviews}
                    onChange={(e) => setShowAllDaysInterviews(e.target.checked)}
                  />
                  Show All Days
                </label>
                <input
                  type="date"
                  disabled={showAllDaysInterviews}
                  value={interviewDayFilter}
                  onChange={(e) => setInterviewDayFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs"
                />
                <select value={pocFilter} onChange={(e) => setPocFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white">
                  {pocs.map((p) => (
                    <option key={p} value={p}>{p === 'ALL' ? 'All POCs' : p}</option>
                  ))}
                </select>
                <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white">
                  {employees.map((e) => (
                    <option key={e} value={e}>{e === 'ALL' ? 'All Applied By' : e}</option>
                  ))}
                </select>
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[70vh]">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-zinc-100 text-zinc-700 sticky top-0">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Client / Role</th>
                      <th className="px-4 py-3">Date & Time</th>
                      <th className="px-4 py-3">POC</th>
                      <th className="px-4 py-3">Applied By</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredInterviews.map((item, i) => (
                      <tr key={item.id || i} className="hover:bg-purple-50/40">
                        <td className="px-4 py-2.5 text-zinc-500">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium">{item.candidate_name || '-'}</td>
                        <td className="px-4 py-2.5">{item.company_client || '-'} · {item.role_title || ''}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{item.interview_date || '-'} {item.interview_time || ''}</td>
                        <td className="px-4 py-2.5">{item.poc_name || '-'}</td>
                        <td className="px-4 py-2.5">{item.applying_employee || '-'}</td>
                        <td className="px-4 py-2.5">{item.status || 'Scheduled'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'offers' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-4 overflow-x-auto">
              <pre className="text-xs bg-zinc-50 p-3 rounded-lg">{JSON.stringify(offers, null, 2)}</pre>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-4 overflow-x-auto">
              <pre className="text-xs bg-zinc-50 p-3 rounded-lg">{JSON.stringify(activityLogs, null, 2)}</pre>
            </div>
          )}

          {activeTab === 'users' && isSuperAdmin && (
            <div className="space-y-6">
              <form onSubmit={handleCreateUser} className="bg-white rounded-xl p-5 border border-purple-200 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <UserPlus size={18} className="text-purple-600" />
                  Create / Invite User Account (Super Admin)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="user@careerx.com"
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                  />
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Full name"
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                  />
                  <input
                    type="password"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Temp password (optional)"
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                  />
                  <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                    <option value="employee">employee</option>
                    <option value="team_admin">team_admin</option>
                    <option value="viewer">viewer</option>
                    <option value="super_admin">super_admin</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-xs font-medium disabled:opacity-60"
                >
                  {creatingUser ? 'Creating...' : 'Create / Invite User'}
                </button>
                {createUserMsg && <p className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">{createUserMsg}</p>}
                {createUserErr && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg">{createUserErr}</p>}
              </form>

              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-zinc-100 text-zinc-700">
                    <tr>
                      <th className="px-4 py-3">Email / Name</th>
                      <th className="px-4 py-3">User ID</th>
                      <th className="px-4 py-3">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {profilesList.map((p) => (
                      <tr key={p.id} className="hover:bg-purple-50/40">
                        <td className="px-4 py-2.5 font-medium">{p.email || p.full_name || '-'}</td>
                        <td className="px-4 py-2.5 text-xs text-zinc-500 font-mono">{p.id}</td>
                        <td className="px-4 py-2.5">
                          <select
                            disabled={roleUpdatingId === p.id}
                            value={p.role || 'member'}
                            onChange={(e) => handleRoleChange(p.id, e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white"
                          >
                            <option value="super_admin">super_admin</option>
                            <option value="team_admin">team_admin</option>
                            <option value="employee">employee</option>
                            <option value="viewer">viewer</option>
                            <option value="member">member</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">{selectedStudent.student.candidate_name}</h3>
                <p className="text-xs text-zinc-500">
                  POC: {selectedStudent.student.poc_name || '-'} · Applied By: {selectedStudent.student.applying_employee || '-'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedStudent(null)} className="p-1.5 rounded-lg border border-zinc-200">
                <X size={18} />
              </button>
            </div>
            <div className="text-xs bg-zinc-50 border border-zinc-200 rounded-lg p-3">
              <strong>Remarks:</strong> {selectedStudent.student.reason_remarks || selectedStudent.student.description || 'None'}
            </div>
            <div className="text-xs font-semibold">
              Interviews: {selectedStudent.metrics.today} today · {selectedStudent.metrics.total} total · {selectedStudent.metrics.completed} completed
            </div>
            <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg">
              {selectedStudent.metrics.items.map((item, idx) => (
                <div key={item.id || idx} className="p-3 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-medium">{item.company_client || 'Client'} · {item.round_name || 'Round'}</div>
                    <div className="text-zinc-500">{item.interview_date || '-'} {item.interview_time || ''}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">{item.status || 'Scheduled'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
