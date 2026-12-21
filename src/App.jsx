import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  Undo2,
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
const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes idle auto-logout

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

  // Add Student Modal state
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [addingStudent, setAddingStudent] = useState(false);
  const [newStudent, setNewStudent] = useState({
    candidate_name: '',
    team: '',
    poc_name: '',
    applying_employee: '',
    applying_mode: 'Auto Apply',
    active_status: 'Active',
    reason_remarks: '',
  });

  // Undo Toast state
  const [undoToast, setUndoToast] = useState(null); // { message, undoAction }
  const undoTimerRef = useRef(null);
  const idleTimerRef = useRef(null);

  // Super Admin Create User state
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('viewer');
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserErr, setCreateUserErr] = useState('');

  function showUndoToast(message, undoAction) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast({ message, undoAction });
    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
    }, 8000);
  }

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

  // 10-minute idle + session auto-logout timer
  useEffect(() => {
    if (!session) return;

    const resetIdleTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        handleLogout('Auto-logged out after 10 minutes of inactivity.');
      }, IDLE_TIMEOUT_MS);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer));
    resetIdleTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [session]);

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

  async function handleLogout(reasonMsg = '') {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setCandidates([]);
    setOtpStep(false);
    setOtpCode('');
    if (typeof reasonMsg === 'string' && reasonMsg) {
      setAuthMsg(reasonMsg);
    }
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
      setCreateUserErr('VITE_ADMIN_CREATE_USER_URL set ledu. Cloudflare env check cheyandi.');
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
      setNewUserRole('viewer');
      fetchAllData(session.user);
    } catch (err) {
      setCreateUserErr(err.message);
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleAddStudent(e) {
    e.preventDefault();
    if (!newStudent.candidate_name.trim()) return;
    setAddingStudent(true);
    setDataError('');
    try {
      const maxSNo = candidates.reduce((max, c) => Math.max(max, Number(c.s_no) || 0), 0);
      const payload = {
        ...newStudent,
        s_no: maxSNo + 1,
        candidate_name: newStudent.candidate_name.trim(),
      };
      const { data, error } = await supabase.from('candidates').insert([payload]).select();
      if (error) throw error;
      const inserted = data?.[0];
      if (inserted) {
        setCandidates((prev) => [...prev, inserted]);
        showUndoToast(`Added student "${inserted.candidate_name}".`, async () => {
          await supabase.from('candidates').delete().eq('id', inserted.id);
          setCandidates((prev) => prev.filter((c) => c.id !== inserted.id));
        });
      }
      setShowAddStudentModal(false);
      setNewStudent({
        candidate_name: '',
        team: '',
        poc_name: '',
        applying_employee: '',
        applying_mode: 'Auto Apply',
        active_status: 'Active',
        reason_remarks: '',
      });
    } catch (err) {
      setDataError(err.message || 'Failed to add student.');
    } finally {
      setAddingStudent(false);
    }
  }

  async function handleMarkOffer(student, e) {
    if (e) e.stopPropagation();
    const prevStatus = student.active_status;
    setDataError('');
    try {
      const { error: updErr } = await supabase
        .from('candidates')
        .update({ active_status: 'Offered' })
        .eq('id', student.id);
      if (updErr) throw updErr;

      const { data: offData } = await supabase
        .from('offers')
        .insert([
          {
            candidate_id: student.id,
            candidate_name: student.candidate_name,
            poc_name: student.poc_name,
            team: student.team,
          },
        ])
        .select();

      const createdOffer = offData?.[0];
      setCandidates((prev) =>
        prev.map((c) => (c.id === student.id ? { ...c, active_status: 'Offered' } : c))
      );
      if (createdOffer) setOffers((prev) => [createdOffer, ...prev]);

      showUndoToast(`Marked "${student.candidate_name}" as Offered.`, async () => {
        await supabase.from('candidates').update({ active_status: prevStatus }).eq('id', student.id);
        setCandidates((prev) =>
          prev.map((c) => (c.id === student.id ? { ...c, active_status: prevStatus } : c))
        );
        if (createdOffer?.id) {
          await supabase.from('offers').delete().eq('id', createdOffer.id);
          setOffers((prev) => prev.filter((o) => o.id !== createdOffer.id));
        }
      });
    } catch (err) {
      setDataError(err.message || 'Failed to mark offer.');
    }
  }

  const userRole = (profile?.role || 'viewer').toLowerCase();
  const isSuperAdmin = userRole === 'super_admin';
  const canEdit = isSuperAdmin || userRole === 'team_admin' || userRole === 'employee';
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
      const day = String(item.interview_date || '').trim() || 'Unknown';
      const poc = (item.poc_name || '').trim() || 'Unassigned';
      const emp = (item.applying_employee || '').trim() || candidateEmployeeMap[sKey] || 'Unassigned';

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
      if (item.candidate_id || item.candidate_name) {
        byEmployee[emp].candidates.add(item.candidate_id || item.candidate_name.toLowerCase());
      }
    });

    return {
      byStudent,
      pocDailyList: Object.values(byPocDaily).sort((a, b) => b.total - a.total),
      employeeList: Object.values(byEmployee)
        .map((e) => ({ ...e, uniqueCandidates: e.candidates.size }))
        .sort((a, b) => b.total - a.total),
    };
  }, [interviews, candidateEmployeeMap, todayIST]);

  function getStudentMetrics(student) {
    const byId = student?.id ? interviewMetrics.byStudent[`id:${student.id}`] : null;
    const byName = interviewMetrics.byStudent[`name:${(student?.candidate_name || '').trim().toLowerCase()}`];
    return byId || byName || { total: 0, completed: 0, today: 0, items: [] };
  }

  const teams = useMemo(() => {
    const s = new Set(candidates.map((c) => c.team).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const pocs = useMemo(() => {
    const s = new Set(candidates.map((c) => c.poc_name).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const employees = useMemo(() => {
    const s = new Set(candidates.map((c) => c.applying_employee).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (teamFilter !== 'ALL' && c.team !== teamFilter) return false;
      if (pocFilter !== 'ALL' && c.poc_name !== pocFilter) return false;
      if (employeeFilter !== 'ALL' && c.applying_employee !== employeeFilter) return false;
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
  }, [candidates, searchQuery, teamFilter, pocFilter, employeeFilter, statusFilter]);

  const filteredInterviews = useMemo(() => {
    if (showAllDaysInterviews || !interviewDayFilter) return interviews;
    return interviews.filter((i) => String(i.interview_date || '').trim() === interviewDayFilter);
  }, [interviews, showAllDaysInterviews, interviewDayFilter]);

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
    { id: 'candidates', label: `Students (${candidates.length})`, icon: Users },
    { id: 'pocs', label: 'POC Tracking', icon: PhoneCall },
    { id: 'employees', label: 'Employees', icon: Briefcase },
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
              {userRole}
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

        <div className="p-4 border-t border-zinc-800 space-y-2">
          <div className="text-[11px] text-zinc-500">Auto-logout after 10 min idle</div>
          <div className="text-xs text-zinc-400 truncate">{session.user.email}</div>
          <button
            type="button"
            onClick={() => handleLogout('')}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-zinc-900 hover:bg-rose-600 text-zinc-200 hover:text-white text-xs font-medium transition"
          >
            <LogOut size={15} /> Logout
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
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddStudentModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <Plus size={14} /> Add Student
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchAllData(session.user)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
            >
              <RefreshCw size={14} className={dataLoading ? 'animate-spin' : ''} /> Refresh
            </button>
            {activeTab === 'candidates' && (
              <button
                type="button"
                onClick={() => exportToCSV(filteredCandidates, 'us_candidates_filtered.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-xs font-medium"
              >
                <Download size={14} /> Export CSV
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
                  <div className="text-xs font-medium text-violet-100">Total Students</div>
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
                      Summary Breakdown: {summaryStatusFilter} Students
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
                          <th className="px-4 py-2.5 font-semibold">Student</th>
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
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={16} className="absolute left-3 top-2.5 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student, team, POC, employee..."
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
                  value={pocFilter}
                  onChange={(e) => setPocFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                >
                  {pocs.map((p) => (
                    <option key={p} value={p}>
                      {p === 'ALL' ? 'All POCs' : p}
                    </option>
                  ))}
                </select>
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                >
                  {employees.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp === 'ALL' ? 'All Employees' : emp}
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
                  <option value="Offered">Offered</option>
                </select>
                <div className="flex rounded-lg border border-zinc-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setCandidateViewMode('cards')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
                      candidateViewMode === 'cards' ? 'bg-purple-600 text-white' : 'bg-white text-zinc-700'
                    }`}
                  >
                    <LayoutGrid size={14} /> Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setCandidateViewMode('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
                      candidateViewMode === 'table' ? 'bg-purple-600 text-white' : 'bg-white text-zinc-700'
                    }`}
                  >
                    <TableIcon size={14} /> Table
                  </button>
                </div>
                <span className="text-xs text-zinc-500 font-medium">
                  Showing {filteredCandidates.length} of {candidates.length}
                </span>
              </div>

              {candidateViewMode === 'cards' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredCandidates.map((c, i) => {
                    const isActive = (c.active_status || '').toLowerCase() === 'active';
                    const isOffered = (c.active_status || '').toLowerCase() === 'offered';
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
                              <div className="text-xs text-zinc-400">
                                #{c.s_no ?? i + 1} · {c.team || 'Unassigned'}
                              </div>
                              <h3 className="text-base font-bold text-zinc-900">{c.candidate_name}</h3>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                isOffered
                                  ? 'bg-purple-100 text-purple-800'
                                  : isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isOffered
                                    ? 'bg-purple-600'
                                    : isActive
                                    ? 'bg-emerald-600'
                                    : 'bg-amber-600'
                                }`}
                              />
                              {c.active_status || 'Unknown'}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-600 space-y-0.5">
                            <div>
                              <strong>POC:</strong> {c.poc_name || '-'}
                            </div>
                            <div>
                              <strong>Applied By:</strong> {c.applying_employee || '-'} · <strong>Mode:</strong>{' '}
                              {c.applying_mode || '-'}
                            </div>
                          </div>
                          <p className="text-xs text-zinc-600 bg-zinc-50 rounded-lg p-2.5 border border-zinc-100 line-clamp-2">
                            {c.reason_remarks || c.description || 'No description/remarks added yet.'}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100">
                            <div className="bg-blue-50 rounded-lg px-2.5 py-2 text-center">
                              <div className="text-[10px] text-blue-700 font-medium">Today</div>
                              <div className="text-base font-bold text-blue-950">{m.today}</div>
                            </div>
                            <div className="bg-purple-50 rounded-lg px-2.5 py-2 text-center">
                              <div className="text-[10px] text-purple-700 font-medium">Total</div>
                              <div className="text-base font-bold text-purple-950">{m.total}</div>
                            </div>
                            <div className="bg-emerald-50 rounded-lg px-2.5 py-2 text-center">
                              <div className="text-[10px] text-emerald-700 font-medium">Completed</div>
                              <div className="text-base font-bold text-emerald-950">{m.completed}</div>
                            </div>
                          </div>
                          {canEdit && !isOffered && (
                            <button
                              type="button"
                              onClick={(e) => handleMarkOffer(c, e)}
                              className="w-full py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 text-white text-xs font-medium"
                            >
                              Mark Offer
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[65vh]">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-zinc-100 text-zinc-700 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 font-semibold">#</th>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Team</th>
                        <th className="px-4 py-3 font-semibold">POC</th>
                        <th className="px-4 py-3 font-semibold">Applied By</th>
                        <th className="px-4 py-3 font-semibold">Today</th>
                        <th className="px-4 py-3 font-semibold">Total</th>
                        <th className="px-4 py-3 font-semibold">Completed</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        {canEdit && <th className="px-4 py-3 font-semibold">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredCandidates.map((c, i) => {
                        const isActive = (c.active_status || '').toLowerCase() === 'active';
                        const isOffered = (c.active_status || '').toLowerCase() === 'offered';
                        const m = getStudentMetrics(c);
                        return (
                          <tr
                            key={c.id || c.s_no || i}
                            onClick={() => setSelectedStudent({ student: c, metrics: m })}
                            className="cursor-pointer hover:bg-purple-50/40"
                          >
                            <td className="px-4 py-2.5 text-zinc-500">{c.s_no ?? i + 1}</td>
                            <td className="px-4 py-2.5 font-medium text-zinc-900">{c.candidate_name}</td>
                            <td className="px-4 py-2.5">{c.team}</td>
                            <td className="px-4 py-2.5">{c.poc_name}</td>
                            <td className="px-4 py-2.5">{c.applying_employee || '-'}</td>
                            <td className="px-4 py-2.5 font-semibold text-blue-700">{m.today}</td>
                            <td className="px-4 py-2.5 font-semibold">{m.total}</td>
                            <td className="px-4 py-2.5 font-semibold text-emerald-700">{m.completed}</td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  isOffered
                                    ? 'bg-purple-100 text-purple-800'
                                    : isActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isOffered
                                      ? 'bg-purple-600'
                                      : isActive
                                      ? 'bg-emerald-600'
                                      : 'bg-amber-600'
                                  }`}
                                />
                                {c.active_status || 'Unknown'}
                              </span>
                            </td>
                            {canEdit && (
                              <td className="px-4 py-2.5">
                                {!isOffered && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleMarkOffer(c, e)}
                                    className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium"
                                  >
                                    Mark Offer
                                  </button>
                                )}
                              </td>
                            )}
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
                    <th className="px-4 py-3 font-semibold">POC Name</th>
                    <th className="px-4 py-3 font-semibold">Assigned Students</th>
                    <th className="px-4 py-3 font-semibold">Today Interviews</th>
                    <th className="px-4 py-3 font-semibold">Total Interviews</th>
                    <th className="px-4 py-3 font-semibold">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {stats.pocList.map((row) => {
                    const pm = interviewMetrics.pocDailyList.find((x) => x.poc === row.poc) || {
                      today: 0,
                      total: 0,
                      completed: 0,
                    };
                    return (
                      <tr key={row.poc} className="hover:bg-purple-50/40">
                        <td className="px-4 py-2.5 font-medium">{row.poc}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-xs font-semibold">
                            {row.count}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-blue-700">{pm.today}</td>
                        <td className="px-4 py-2.5 font-semibold">{pm.total}</td>
                        <td className="px-4 py-2.5 font-semibold text-emerald-700">{pm.completed}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'employees' && (
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Applying Employee</th>
                    <th className="px-4 py-3 font-semibold">Unique Candidates</th>
                    <th className="px-4 py-3 font-semibold">Today Interviews</th>
                    <th className="px-4 py-3 font-semibold">Total Interviews</th>
                    <th className="px-4 py-3 font-semibold">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {interviewMetrics.employeeList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-sm text-zinc-500">
                        No employee interview records found yet.
                      </td>
                    </tr>
                  ) : (
                    interviewMetrics.employeeList.map((row) => (
                      <tr key={row.employee} className="hover:bg-purple-50/40">
                        <td className="px-4 py-2.5 font-medium">{row.employee}</td>
                        <td className="px-4 py-2.5">{row.uniqueCandidates}</td>
                        <td className="px-4 py-2.5 font-semibold text-blue-700">{row.today}</td>
                        <td className="px-4 py-2.5 font-semibold">{row.total}</td>
                        <td className="px-4 py-2.5 font-semibold text-emerald-700">{row.completed}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'interviews' && (
            <div className="space-y-4">
              <div className="bg-white p-3 rounded-xl shadow-sm border border-zinc-200 flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={showAllDaysInterviews}
                    onChange={(e) => setShowAllDaysInterviews(e.target.checked)}
                  />
                  Show All Dates
                </label>
                {!showAllDaysInterviews && (
                  <input
                    type="date"
                    value={interviewDayFilter}
                    onChange={(e) => setInterviewDayFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs"
                  />
                )}
                <span className="text-xs text-zinc-500">
                  Showing {filteredInterviews.length} of {interviews.length} interviews (Today IST: {todayIST})
                </span>
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto max-h-[70vh]">
                {filteredInterviews.length === 0 ? (
                  <p className="p-6 text-sm text-zinc-500">No interview records found for selected filter.</p>
                ) : (
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-zinc-100 text-zinc-700 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 font-semibold">#</th>
                        <th className="px-4 py-3 font-semibold">Student</th>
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
                      {filteredInterviews.map((item, i) => (
                        <tr
                          key={item.id || i}
                          className={
                            i % 2 === 0 ? 'bg-white hover:bg-purple-50/40' : 'bg-zinc-50/60 hover:bg-purple-50/40'
                          }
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

          {activeTab === 'users' && isSuperAdmin && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl shadow-sm border border-purple-200 p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                  <UserPlus size={18} className="text-purple-600" /> Create / Invite New Account (Super Admin)
                </div>
                <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="Work email"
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
                    placeholder="Password (optional for invite)"
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                  >
                    <option value="viewer">viewer</option>
                    <option value="employee">employee</option>
                    <option value="team_admin">team_admin</option>
                    <option value="super_admin">super_admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="md:col-span-2 lg:col-span-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-medium hover:opacity-95 disabled:opacity-60"
                  >
                    {creatingUser ? 'Creating...' : 'Create / Invite User'}
                  </button>
                </form>
                {createUserMsg && <p className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">{createUserMsg}</p>}
                {createUserErr && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg">{createUserErr}</p>}
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-zinc-100 text-zinc-700">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Email / Name</th>
                      <th className="px-4 py-3 font-semibold">User ID</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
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
                            value={p.role || 'viewer'}
                            onChange={(e) => handleRoleChange(p.id, e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white"
                          >
                            <option value="super_admin">super_admin</option>
                            <option value="team_admin">team_admin</option>
                            <option value="employee">employee</option>
                            <option value="viewer">viewer</option>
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

      {/* Add Student Modal */}
      {showAddStudentModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">Add New Student</h3>
              <button
                type="button"
                onClick={() => setShowAddStudentModal(false)}
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Candidate Name"
                value={newStudent.candidate_name}
                onChange={(e) => setNewStudent((s) => ({ ...s, candidate_name: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Team"
                  value={newStudent.team}
                  onChange={(e) => setNewStudent((s) => ({ ...s, team: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                />
                <input
                  type="text"
                  placeholder="POC Name"
                  value={newStudent.poc_name}
                  onChange={(e) => setNewStudent((s) => ({ ...s, poc_name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Applying Employee"
                  value={newStudent.applying_employee}
                  onChange={(e) => setNewStudent((s) => ({ ...s, applying_employee: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
                />
                <select
                  value={newStudent.applying_mode}
                  onChange={(e) => setNewStudent((s) => ({ ...s, applying_mode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
                >
                  <option value="Auto Apply">Auto Apply</option>
                  <option value="Manual">Manual</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Description / Remarks"
                value={newStudent.reason_remarks}
                onChange={(e) => setNewStudent((s) => ({ ...s, reason_remarks: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm"
              />
              <button
                type="submit"
                disabled={addingStudent}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-60"
              >
                {addingStudent ? 'Adding...' : 'Save Student'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">{selectedStudent.student.candidate_name}</h3>
                <p className="text-xs text-zinc-500">
                  Team: {selectedStudent.student.team || '-'} · POC: {selectedStudent.student.poc_name || '-'} · Applied
                  By: {selectedStudent.student.applying_employee || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              >
                <X size={18} />
              </button>
            </div>
            <div className="text-xs bg-zinc-50 border border-zinc-200 rounded-lg p-3 text-zinc-700">
              <strong>Description / Remarks:</strong>{' '}
              {selectedStudent.student.reason_remarks || selectedStudent.student.description || 'None'}
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-800">
                Interviews ({selectedStudent.metrics.total} total, {selectedStudent.metrics.today} today,{' '}
                {selectedStudent.metrics.completed} completed)
              </div>
              {selectedStudent.metrics.items.length === 0 ? (
                <p className="text-xs text-zinc-500">No interviews linked yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg">
                  {selectedStudent.metrics.items.map((item, idx) => (
                    <div key={item.id || idx} className="p-3 text-xs flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-zinc-900">
                          {item.company_client || 'Client'} · {item.round_name || 'Round'}
                        </div>
                        <div className="text-zinc-500">
                          {item.interview_date || '-'} {item.interview_time || ''}
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 font-medium">
                        {item.status || 'Scheduled'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-gray-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-4 text-xs">
          <span>{undoToast.message}</span>
          <button
            type="button"
            onClick={() => {
              undoToast.undoAction();
              setUndoToast(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold"
          >
            <Undo2 size={13} /> Undo
          </button>
        </div>
      )}
    </div>
  );
}
