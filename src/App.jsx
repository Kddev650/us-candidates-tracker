import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  LayoutDashboard,
  Users,
  PhoneCall,
  Briefcase,
  CalendarCheck,
  Award,
  History,
  UserCog,
  LogOut,
  Search,
  Download,
  Menu,
  X,
  RefreshCw,
  LayoutGrid,
  Table as TableIcon,
  Plus,
  Pencil,
  Undo2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LabelList,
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

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const CHART_COLORS = ['#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#38bdf8', '#14b8a6'];
const PAGE_SIZE = 24;

const TEAM_OPTIONS = ['Uday Team', 'Sandeep Team'];
const MODE_OPTIONS = ['Auto-Apply', 'Only Assigning', 'Manual'];
const STATUS_OPTIONS = ['Active', 'Pause', 'Inactive'];
const OFFER_STATUS_OPTIONS = ['Offered', 'Accepted', 'Joined', 'Declined'];

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function pct(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function exportToCSV(rows, filename = 'obsidian_students_export.csv') {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function parseWhatsAppLines(rawText, defaultDate) {
  return rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      const interview_date = dateMatch ? dateMatch[1] : defaultDate;
      const parts = line.split(/[-|–—]/).map((p) => p.trim()).filter(Boolean);
      return {
        candidate_name: parts[0] || line,
        company_client: parts[1] || 'WhatsApp Import',
        interview_date,
      };
    });
}

function ObsidianLogo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-label="Obsidian Command Logo">
      <rect width="36" height="36" rx="10" fill="#0B1324" stroke="#06B6D4" strokeOpacity="0.45" />
      <circle cx="18" cy="18" r="9" stroke="#06B6D4" strokeWidth="1.6" strokeDasharray="3 3" />
      <circle cx="18" cy="18" r="4" fill="#10B981" />
    </svg>
  );
}

const emptyStudentForm = {
  id: null,
  s_no: null,
  candidate_name: '',
  team: 'Uday Team',
  applying_mode: 'Auto-Apply',
  poc_name: 'Pending Assignment',
  applying_employee: '',
  country: '',
  domain: '',
  active_status: 'Active',
  reason_remarks: '',
};

export default function App() {
  const todayIST = getTodayIST();

  // Auth
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Data & Nav
  const [profile, setProfile] = useState(null);
  const [activeTab, setActiveTab] = useState('summary');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [offers, setOffers] = useState([]);
  const [pocHistory, setPocHistory] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [profilesList, setProfilesList] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [viewMode, setViewMode] = useState('cards');
  const [page, setPage] = useState(1);

  // Interviews filters
  const [dateFilterOn, setDateFilterOn] = useState(true);
  const [interviewDayFilter, setInterviewDayFilter] = useState(todayIST);
  const [pocFilter, setPocFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');

  // Modals
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentForm, setStudentForm] = useState(emptyStudentForm);
  const [savingStudent, setSavingStudent] = useState(false);

  const [offerModalStudent, setOfferModalStudent] = useState(null);
  const [offerForm, setOfferForm] = useState({ status: 'Offered', company_client: '', role_title: '', notes: '' });
  const [savingOffer, setSavingOffer] = useState(false);

  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [interviewModalMode, setInterviewModalMode] = useState('single');
  const [interviewForm, setInterviewForm] = useState({
    candidate_id: null,
    candidate_name: '',
    company_client: '',
    role_title: '',
    interview_date: todayIST,
    poc_name: '',
    applying_employee: '',
    status: 'Scheduled',
  });
  const [bulkDate, setBulkDate] = useState(todayIST);
  const [bulkText, setBulkText] = useState('');
  const [savingInterview, setSavingInterview] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [roleUpdatingId, setRoleUpdatingId] = useState(null);

  // Pulse AI (Clarification-first chat — never filters table)
  const [pulseOpen, setPulseOpen] = useState(false);
  const [pulseQuery, setPulseQuery] = useState('');
  const [pulseContextCandidate, setPulseContextCandidate] = useState(null);
  const [pulseMessages, setPulseMessages] = useState([
    {
      role: 'assistant',
      text: 'Obsidian Pulse AI ready. Type a candidate name (e.g. MANJUR) — I will ask what exact detail you want.',
    },
  ]);

  // Toasts
  const [simpleToast, setSimpleToast] = useState('');
  const [undoToast, setUndoToast] = useState(null);
  const undoTimerRef = useRef(null);

  const roleLower = (profile?.role || 'viewer').toLowerCase();
  const roleUpper = roleLower.toUpperCase();
  const isViewer = roleLower === 'viewer';
  const isSuperAdmin = roleLower === 'super_admin';

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) {
        setOtpStep(false);
        setOtpCode('');
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    const key = `tracker_login_at_${session.user.id}`;
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, String(Date.now()));
    let timer;
    const logout = async () => {
      sessionStorage.removeItem(key);
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setAuthMsg('Session expired after 30 minutes. Please sign in again.');
    };
    const reset = () => {
      clearTimeout(timer);
      const started = Number(sessionStorage.getItem(key) || Date.now());
      timer = setTimeout(logout, Math.min(IDLE_TIMEOUT_MS, Math.max(0, started + IDLE_TIMEOUT_MS - Date.now())));
    };
    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach((ev) =>
      window.addEventListener(ev, reset, { passive: true })
    );
    reset();
    return () => {
      clearTimeout(timer);
      ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach((ev) =>
        window.removeEventListener(ev, reset)
      );
    };
  }, [session]);

  useEffect(() => {
    if (session?.user) fetchAllData(session.user);
  }, [session]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, teamFilter, modeFilter, statusFilter, pendingOnly, viewMode]);

  function showToast(msg) {
    setSimpleToast(msg);
    setTimeout(() => setSimpleToast((prev) => (prev === msg ? '' : prev)), 3200);
  }

  function showUndoToast(payload) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast(payload);
    undoTimerRef.current = setTimeout(() => setUndoToast(null), 10000);
  }

  async function logActivity(action, details) {
    try {
      await supabase.from('activity_logs').insert({
        actor_email: session?.user?.email || 'system',
        action,
        details,
      });
    } catch {}
  }

  async function logPocChange(candidate, oldPoc, newPoc) {
    try {
      await supabase.from('poc_history').insert({
        candidate_id: candidate.id || null,
        candidate_name: candidate.candidate_name,
        old_poc: oldPoc || 'Pending Assignment',
        new_poc: newPoc || 'Pending Assignment',
        changed_by: session?.user?.email || 'admin',
      });
    } catch {}
  }

  async function fetchAllData(user) {
    setDataLoading(true);
    setDataError('');
    try {
      const [profRes, candRes, intRes, offRes, histRes, logRes, allProfRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('candidates').select('*').order('s_no', { ascending: true }),
        supabase.from('interviews').select('*').order('created_at', { ascending: false }).limit(2000),
        supabase.from('offers').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('poc_history').select('*').order('changed_at', { ascending: false }).limit(300),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(150),
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      ]);
      if (profRes.data) setProfile(profRes.data);
      if (candRes.error) throw candRes.error;
      setCandidates(candRes.data || []);
      setInterviews(intRes.data || []);
      setOffers(offRes.data || []);
      if (!histRes.error) setPocHistory(histRes.data || []);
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
        options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setOtpStep(true);
      setAuthMsg('6-digit OTP sent to your email.');
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setAuthErr('');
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
    setSubmittingAuth(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handleViewerSignup(e) {
    e.preventDefault();
    setAuthErr('');
    setAuthMsg('');
    setSubmittingAuth(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() || email.trim().split('@')[0], role: 'viewer' } },
      });
      if (error) throw error;
      setAuthMsg('Viewer account created. Check your email if confirmation is enabled.');
      setAuthMode('password');
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setSubmittingAuth(false);
    }
  }

  function openAddStudentModal() {
    if (isViewer) return;
    const nextSNo = candidates.reduce((m, c) => Math.max(m, Number(c.s_no) || 0), 0) + 1;
    setStudentForm({ ...emptyStudentForm, s_no: nextSNo });
    setStudentModalOpen(true);
  }

  function openEditStudentModal(student, e) {
    if (e) e.stopPropagation();
    if (isViewer) return;
    setStudentForm({
      id: student.id,
      s_no: student.s_no,
      candidate_name: student.candidate_name || '',
      team: student.team || 'Uday Team',
      applying_mode: student.applying_mode || 'Auto-Apply',
      poc_name: student.poc_name || 'Pending Assignment',
      applying_employee: student.applying_employee || '',
      country: student.country || '',
      domain: student.domain || '',
      active_status: student.active_status || 'Active',
      reason_remarks: student.reason_remarks || '',
    });
    setStudentModalOpen(true);
  }

  async function handleSaveStudent(e) {
    e.preventDefault();
    if (isViewer) return;
    setSavingStudent(true);
    try {
      const nextPoc = studentForm.poc_name === 'Pending Assignment' ? null : studentForm.poc_name;
      const payload = {
        candidate_name: studentForm.candidate_name.trim(),
        team: studentForm.team,
        applying_mode: studentForm.applying_mode,
        poc_name: nextPoc,
        applying_employee: studentForm.applying_employee.trim() || null,
        country: studentForm.country.trim() || null,
        domain: studentForm.domain.trim() || null,
        active_status: studentForm.active_status,
        reason_remarks: studentForm.reason_remarks.trim() || null,
      };
      if (studentForm.id) {
        const prev = candidates.find((c) => c.id === studentForm.id);
        const { error } = await supabase.from('candidates').update(payload).eq('id', studentForm.id);
        if (error) throw error;
        if ((prev?.poc_name || null) !== (nextPoc || null)) {
          await logPocChange(payload, prev?.poc_name, nextPoc);
        }
        await logActivity('student_updated', `Updated ${payload.candidate_name}`);
        showToast(`Updated ${payload.candidate_name}`);
      } else {
        const { error } = await supabase.from('candidates').insert({ ...payload, s_no: studentForm.s_no || candidates.length + 1 });
        if (error) throw error;
        await logActivity('student_added', `Added ${payload.candidate_name}`);
        showToast(`Added ${payload.candidate_name}`);
      }
      setStudentModalOpen(false);
      await fetchAllData(session.user);
    } catch (err) {
      setDataError(err.message);
    } finally {
      setSavingStudent(false);
    }
  }

  async function handleInlineStatusChange(student, nextStatus, e) {
    if (e) e.stopPropagation();
    if (isViewer) return;
    const prevStatus = student.active_status || 'Active';
    if (prevStatus === nextStatus) return;
    const { error } = await supabase.from('candidates').update({ active_status: nextStatus }).eq('id', student.id);
    if (error) return setDataError(error.message);
    setCandidates((prev) => prev.map((c) => (c.id === student.id ? { ...c, active_status: nextStatus } : c)));
    await logActivity('status_changed', `${student.candidate_name}: ${prevStatus} -> ${nextStatus}`);
    showUndoToast({
      message: `Updated ${student.candidate_name} Status to ${nextStatus}`,
      onUndo: async () => {
        await supabase.from('candidates').update({ active_status: prevStatus }).eq('id', student.id);
        setCandidates((prev) => prev.map((c) => (c.id === student.id ? { ...c, active_status: prevStatus } : c)));
      },
    });
  }

  function openOfferModal(student, e) {
    if (e) e.stopPropagation();
    if (isViewer) return;
    const existing = offers.find(
      (o) => o.candidate_id === student.id || (o.candidate_name || '').toLowerCase() === (student.candidate_name || '').toLowerCase()
    );
    setOfferModalStudent(student);
    setOfferForm({
      status: existing?.status || 'Offered',
      company_client: existing?.company_client || '',
      role_title: existing?.role_title || '',
      notes: existing?.notes || '',
    });
  }

  async function handleSaveOffer(e) {
    e.preventDefault();
    if (isViewer || !offerModalStudent) return;
    setSavingOffer(true);
    try {
      const student = offerModalStudent;
      const existing = offers.find(
        (o) => o.candidate_id === student.id || (o.candidate_name || '').toLowerCase() === (student.candidate_name || '').toLowerCase()
      );
      if (existing?.id) {
        const { error } = await supabase.from('offers').update({ ...offerForm }).eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('offers').insert({
          candidate_id: student.id,
          candidate_name: student.candidate_name,
          team: student.team,
          poc_name: student.poc_name,
          ...offerForm,
        });
        if (error) throw error;
      }
      await logActivity('offer_updated', `${student.candidate_name} offer: ${offerForm.status}`);
      setOfferModalStudent(null);
      await fetchAllData(session.user);
      showToast(`Saved offer for ${student.candidate_name}`);
    } finally {
      setSavingOffer(false);
    }
  }

  function openInterviewModal(student = null, mode = 'single') {
    if (isViewer) return;
    setInterviewModalMode(mode);
    setBulkDate(interviewDayFilter || todayIST);
    setBulkText('');
    setInterviewForm({
      candidate_id: student?.id || null,
      candidate_name: student?.candidate_name || '',
      company_client: '',
      role_title: '',
      interview_date: interviewDayFilter || todayIST,
      poc_name: student?.poc_name || '',
      applying_employee: student?.applying_employee || '',
      status: 'Scheduled',
    });
    setInterviewModalOpen(true);
  }

  async function handleSaveInterview(e) {
    e.preventDefault();
    if (isViewer) return;
    setSavingInterview(true);
    try {
      if (interviewModalMode === 'bulk') {
        const parsed = parseWhatsAppLines(bulkText, bulkDate || todayIST);
        if (!parsed.length) return;
        const rows = parsed.map((r) => ({
          candidate_name: r.candidate_name,
          company_client: r.company_client,
          interview_date: r.interview_date,
          status: 'Scheduled',
        }));
        const { error } = await supabase.from('interviews').insert(rows);
        if (error) throw error;
        await logActivity('bulk_interviews_added', `Added ${rows.length} interviews for ${bulkDate}`);
        setInterviewDayFilter(bulkDate);
        setDateFilterOn(true);
        showToast(`Added ${rows.length} interviews to ${bulkDate}`);
      } else {
        const targetDate = interviewForm.interview_date || todayIST;
        const { error } = await supabase.from('interviews').insert({ ...interviewForm, interview_date: targetDate });
        if (error) throw error;
        await logActivity('interview_added', `${interviewForm.candidate_name} (${targetDate})`);
        setInterviewDayFilter(targetDate);
        setDateFilterOn(true);
        showToast(`Added interview for ${interviewForm.candidate_name}`);
      }
      setInterviewModalOpen(false);
      await fetchAllData(session.user);
    } catch (err) {
      setDataError(err.message);
    } finally {
      setSavingInterview(false);
    }
  }

  async function handleRoleChange(userId, role) {
    if (!isSuperAdmin) return;
    setRoleUpdatingId(userId);
    try {
      const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
      if (error) throw error;
      setProfilesList((prev) => prev.map((p) => (p.id === userId ? { ...p, role } : p)));
      showToast('Updated user role');
    } finally {
      setRoleUpdatingId(null);
    }
  }

  function shiftInterviewDate(days) {
    const base = new Date(`${interviewDayFilter || todayIST}T00:00:00`);
    base.setDate(base.getDate() + days);
    setInterviewDayFilter(base.toISOString().slice(0, 10));
    setDateFilterOn(true);
  }

  // Clarification-first Pulse AI (never filters table)
  function runPulseQuery() {
    const raw = pulseQuery.trim();
    if (!raw) return;
    const q = raw.toLowerCase();
    let reply = '';

    const matched = candidates.find((c) => (c.candidate_name || '').toLowerCase().includes(q));
    if (matched && q.length >= 2 && !q.includes('apply') && !q.includes('poc') && !/\d{4}-\d{2}-\d{2}/.test(q)) {
      setPulseContextCandidate(matched);
      reply = `Found ${matched.candidate_name}. Please specify what you want:\n1. Applying employee\n2. Current POC\n3. Interview on a date (YYYY-MM-DD)\n4. Interviews in a date range\n5. Offer & POC history`;
    } else if (pulseContextCandidate) {
      const c = pulseContextCandidate;
      const key = (c.candidate_name || '').trim().toLowerCase();
      const cInts = interviews.filter((i) => (i.candidate_name || '').trim().toLowerCase() === key);
      const dates = raw.match(/\d{4}-\d{2}-\d{2}/g);

      if (dates && dates.length === 2) {
        const [start, end] = dates.sort();
        const found = cInts.filter((i) => i.interview_date >= start && i.interview_date <= end);
        reply = found.length
          ? `${c.candidate_name} interviews (${start} to ${end}): ${found.length}\n${found.map((x) => `${x.interview_date} (${x.company_client || '-'})`).join('\n')}`
          : `NO interviews for ${c.candidate_name} between ${start} and ${end}.`;
      } else if (dates && dates.length === 1) {
        const dt = dates[0];
        const found = cInts.filter((i) => i.interview_date === dt);
        reply = found.length
          ? `YES, ${c.candidate_name} has ${found.length} interview(s) on ${dt}: ${found.map((x) => x.company_client || '-').join(', ')}.`
          : `NO interview for ${c.candidate_name} on ${dt}.`;
      } else if (q.includes('apply') || q.includes('employee') || q === '1') {
        reply = `${c.candidate_name} — Applying Employee: ${c.applying_employee || 'Not assigned'} (${c.team || '-'}, ${c.applying_mode || '-'}).`;
      } else if (q.includes('poc') || q === '2') {
        reply = `${c.candidate_name} — Current POC: ${c.poc_name || 'Pending Assignment'}.`;
      } else if (q.includes('offer') || q.includes('history') || q === '5') {
        const cOff = offers.filter((o) => o.candidate_id === c.id || (o.candidate_name || '').toLowerCase() === key);
        const cHist = pocHistory.filter((h) => h.candidate_id === c.id || (h.candidate_name || '').toLowerCase() === key);
        reply = `Offers: ${cOff.length ? cOff.map((o) => o.status).join(', ') : 'None'}\nPOC History: ${cHist.length ? cHist.slice(0, 4).map((h) => `${h.old_poc} -> ${h.new_poc}`).join(' | ') : 'No changes logged'}`;
      } else {
        reply = `For ${c.candidate_name}, ask: "applying", "poc", a date (YYYY-MM-DD), a range, or "history".`;
      }
    } else if (q.includes('today')) {
      reply = `Today (${todayIST}) interviews: ${metrics.todayInterviewCount}`;
    } else if (q.includes('team')) {
      reply = `Uday Team: ${metrics.udayTotal} | Sandeep Team: ${metrics.sandeepTotal}`;
    } else {
      reply = `Type a candidate name first (e.g. MANJUR), or ask about "today" / "team".`;
    }

    setPulseMessages((prev) => [...prev, { role: 'user', text: raw }, { role: 'assistant', text: reply }]);
    setPulseQuery('');
  }

  const metrics = useMemo(() => {
    const total = candidates.length;
    const norm = (s) => (s || '').toLowerCase();
    const activeCount = candidates.filter((c) => norm(c.active_status) === 'active').length;
    const udayTotal = candidates.filter((c) => norm(c.team).includes('uday')).length;
    const sandeepTotal = candidates.filter((c) => norm(c.team).includes('sandeep')).length;
    const autoCount = candidates.filter((c) => norm(c.applying_mode).includes('auto')).length;
    const pocSet = new Set(candidates.map((c) => (c.poc_name || '').trim()).filter((p) => p && norm(p) !== 'pending assignment'));
    const todayInterviewCount = interviews.filter((i) => i.interview_date === todayIST).length;

    const teamMap = {};
    const modeMap = {};
    candidates.forEach((c) => {
      teamMap[c.team || 'Other'] = (teamMap[c.team || 'Other'] || 0) + 1;
      modeMap[c.applying_mode || 'Other'] = (modeMap[c.applying_mode || 'Other'] || 0) + 1;
    });
    return {
      total,
      activeCount,
      udayTotal,
      sandeepTotal,
      autoCount,
      autoPct: pct(autoCount, total),
      pocCount: pocSet.size,
      todayInterviewCount,
      totalOffers: offers.length,
      teamData: Object.entries(teamMap).map(([name, value]) => ({ name, value })),
      modeData: Object.entries(modeMap).map(([name, value]) => ({ name, value, label: `${value} (${pct(value, total)}%)` })),
    };
  }, [candidates, interviews, offers, todayIST]);

  const pocOptions = useMemo(() => {
    const s = new Set(candidates.map((c) => (c.poc_name || '').trim()).filter((p) => p && p !== 'Pending Assignment'));
    return Array.from(s).sort();
  }, [candidates]);

  const employeeOptions = useMemo(() => {
    const s = new Set(candidates.map((c) => (c.applying_employee || '').trim()).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (teamFilter !== 'ALL' && c.team !== teamFilter) return false;
      if (modeFilter !== 'ALL' && c.applying_mode !== modeFilter) return false;
      if (statusFilter !== 'ALL' && (c.active_status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (pendingOnly && (c.poc_name || '').trim() && (c.poc_name || '').trim().toLowerCase() !== 'pending assignment') return false;
      if (!q) return true;
      return (c.candidate_name || '').toLowerCase().includes(q) || (c.poc_name || '').toLowerCase().includes(q);
    });
  }, [candidates, searchQuery, teamFilter, modeFilter, statusFilter, pendingOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCandidates = filteredCandidates.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredInterviews = useMemo(() => {
    return interviews.filter((i) => {
      if (dateFilterOn && interviewDayFilter && i.interview_date !== interviewDayFilter) return false;
      if (pocFilter !== 'ALL' && (i.poc_name || '') !== pocFilter) return false;
      if (employeeFilter !== 'ALL' && (i.applying_employee || '') !== employeeFilter) return false;
      return true;
    });
  }, [interviews, dateFilterOn, interviewDayFilter, pocFilter, employeeFilter]);

  if (authLoading) return <div className="min-h-screen flex items-center justify-center bg-[#060A13] text-cyan-300">Loading...</div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060A13] text-slate-100 p-4">
        <div className="w-full max-w-md bg-[#0D1424] rounded-2xl border border-slate-800 shadow-2xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <ObsidianLogo size={38} />
            <div>
              <h1 className="text-xl font-bold text-white">Obsidian Command</h1>
              <p className="text-xs text-cyan-300/80">30m Auto-Lock · OTP · Viewer Sign-Up</p>
            </div>
          </div>

          <div className="flex rounded-lg bg-slate-900 p-1 mb-5 border border-slate-800">
            {['otp', 'password', 'signup'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setAuthMode(m); setOtpStep(false); setAuthErr(''); setAuthMsg(''); }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md ${authMode === m ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}
              >
                {m === 'signup' ? 'Sign Up (Viewer)' : m === 'otp' ? 'Email OTP' : 'Password'}
              </button>
            ))}
          </div>

          {authMode === 'otp' && (
            <form onSubmit={otpStep ? handleVerifyOtp : handleOtpLogin} className="space-y-3">
              <input type="email" required disabled={otpStep} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              {otpStep && <input type="text" required value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="6-digit OTP" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white tracking-widest" />}
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold">{submittingAuth ? 'Please wait...' : otpStep ? 'Verify OTP' : 'Send Email OTP'}</button>
            </form>
          )}
          {authMode === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-3">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold">{submittingAuth ? 'Signing in...' : 'Sign In'}</button>
            </form>
          )}
          {authMode === 'signup' && (
            <form onSubmit={handleViewerSignup} className="space-y-3">
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 chars)" className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold">{submittingAuth ? 'Creating...' : 'Create Viewer Account'}</button>
            </form>
          )}
          {authMsg && <p className="mt-3 text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-800 p-2.5 rounded-lg">{authMsg}</p>}
          {authErr && <p className="mt-3 text-xs text-rose-300 bg-rose-950/60 border border-rose-800 p-2.5 rounded-lg">{authErr}</p>}
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'summary', label: 'Summary', icon: LayoutDashboard },
    { id: 'students', label: `Students (${candidates.length})`, icon: Users },
    { id: 'interviews', label: `Interviews (${interviews.length})`, icon: CalendarCheck },
    { id: 'pocs', label: 'POC & Daily', icon: PhoneCall },
    { id: 'employees', label: 'Applied By', icon: Briefcase },
    { id: 'offers', label: `Offers (${offers.length})`, icon: Award },
    { id: 'poc_history', label: `POC History (${pocHistory.length})`, icon: History },
    { id: 'logs', label: 'Activity Logs', icon: History },
    ...(isSuperAdmin ? [{ id: 'users', label: 'Users & Accounts', icon: UserCog }] : []),
  ];

  return (
    <div className="min-h-screen flex bg-[#060A13] text-slate-100">
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 bg-[#0B1222] border-r border-slate-800 flex flex-col shrink-0 lg:sticky lg:top-0 lg:h-screen transition-transform lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ObsidianLogo size={32} />
            <div>
              <div className="text-sm font-bold text-white leading-tight">Obsidian</div>
              <span className="text-[10px] font-semibold uppercase text-cyan-400">{roleUpper}</span>
            </div>
          </div>
          <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-slate-400"><X size={18} /></button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition ${active ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'}`}
              >
                <Icon size={16} /> <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-slate-800">
          <div className="text-[11px] text-slate-400 truncate mb-2">{session.user.email}</div>
          <button type="button" onClick={async () => { await supabase.auth.signOut(); setSession(null); }} className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-900 hover:bg-rose-600 border border-slate-700 text-xs font-semibold">
            <LogOut size={13} /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {undoToast && (
          <div className="sticky top-0 z-40 bg-cyan-950 border-b border-cyan-700 text-cyan-100 px-4 py-2 flex items-center justify-between text-xs">
            <span>{undoToast.message}</span>
            <div className="flex gap-2">
              <button type="button" onClick={async () => { const fn = undoToast.onUndo; clearTimeout(undoTimerRef.current); setUndoToast(null); await fn(); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-500 text-slate-950 font-bold"><Undo2 size={12} /> Undo</button>
              <button type="button" onClick={() => setUndoToast(null)}><X size={14} /></button>
            </div>
          </div>
        )}

        <header className="sticky top-0 z-20 bg-[#0B1222]/95 backdrop-blur border-b border-slate-800 px-4 lg:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-1.5 rounded border border-slate-700"><Menu size={18} /></button>
            <div>
              <h1 className="text-base font-bold capitalize text-white">{activeTab.replace('_', ' ')}</h1>
              <p className="text-xs text-slate-400">{metrics.activeCount} Active · {metrics.todayInterviewCount} Today Interviews · {metrics.totalOffers} Offers · 30m Lock</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isViewer && (
              <button type="button" onClick={openAddStudentModal} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold">
                <Plus size={14} /> Add Student
              </button>
            )}
            <button type="button" onClick={() => fetchAllData(session.user)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium">
              <RefreshCw size={13} className={dataLoading ? 'animate-spin' : ''} /> Refresh
            </button>
            {activeTab === 'students' && (
              <button type="button" onClick={() => exportToCSV(filteredCandidates, 'obsidian_students.csv')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium">
                <Download size={13} /> CSV
              </button>
            )}
          </div>
        </header>

        <main className="p-4 lg:p-6 space-y-5 flex-1">
          {simpleToast && <div className="p-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs font-medium">{simpleToast}</div>}
          {dataError && <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-xs font-medium">{dataError}</div>}

          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Active Students', val: metrics.activeCount, sub: `Uday ${metrics.udayTotal} · Sandeep ${metrics.sandeepTotal}` },
                  { label: 'Total Students', val: metrics.total, sub: `Auto-Apply ${metrics.autoPct}%` },
                  { label: 'Today Interviews', val: metrics.todayInterviewCount, sub: todayIST },
                  { label: 'Total POCs', val: metrics.pocCount, sub: 'Active POCs' },
                  { label: 'Offers', val: metrics.totalOffers, sub: 'Logged offers' },
                ].map((k) => (
                  <div key={k.label} className="bg-[#0D1424] border border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">{k.label}</div>
                    <div className="text-2xl font-bold mt-1 text-cyan-300">{k.val}</div>
                    <div className="text-[11px] text-slate-400 mt-1">{k.sub}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#0D1424] p-5 rounded-xl border border-slate-800">
                  <h3 className="text-sm font-semibold mb-2 text-white">Team Split</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={metrics.teamData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} label>
                          {metrics.teamData.map((_e, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                        </Pie>
                        <RechartsTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-[#0D1424] p-5 rounded-xl border border-slate-800">
                  <h3 className="text-sm font-semibold mb-2 text-white">Applying Mode</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.modeData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                        <RechartsTooltip />
                        <Bar dataKey="value" fill="#06b6d4" radius={[6, 6, 0, 0]}>
                          <LabelList dataKey="label" position="top" style={{ fontSize: 11, fill: '#e2e8f0' }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'students' && (
            <div className="space-y-3">
              <div className="bg-[#0D1424] p-3.5 rounded-xl border border-slate-800 flex flex-wrap gap-2 items-center">
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                  <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search candidate or POC..." className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
                </div>
                <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs bg-slate-950 text-white"><option value="ALL">All Teams</option>{TEAM_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs bg-slate-950 text-white"><option value="ALL">All Modes</option>{MODE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs bg-slate-950 text-white"><option value="ALL">All Statuses</option>{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                <button type="button" onClick={() => setPendingOnly((p) => !p)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${pendingOnly ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'border-slate-700 text-slate-300'}`}>Pending POC</button>
                <div className="flex rounded-lg border border-slate-700 overflow-hidden">
                  <button type="button" onClick={() => setViewMode('cards')} className={`px-2.5 py-1.5 text-xs ${viewMode === 'cards' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300'}`}><LayoutGrid size={13} /></button>
                  <button type="button" onClick={() => setViewMode('table')} className={`px-2.5 py-1.5 text-xs ${viewMode === 'table' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300'}`}><TableIcon size={13} /></button>
                </div>
              </div>

              {viewMode === 'cards' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {pagedCandidates.map((c) => {
                    const st = c.active_status || 'Active';
                    const nextSt = STATUS_OPTIONS[(STATUS_OPTIONS.indexOf(st) + 1) % STATUS_OPTIONS.length];
                    return (
                      <div key={c.id} onClick={() => setSelectedStudent(c)} className="cursor-pointer bg-[#0D1424] border border-slate-800 hover:border-cyan-500/60 rounded-xl p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-white">{c.candidate_name}</h3>
                          <div className="flex items-center gap-1">
                            {!isViewer && <button type="button" onClick={(e) => openEditStudentModal(c, e)} className="p-1 rounded border border-slate-700 text-slate-300"><Pencil size={11} /></button>}
                            <button type="button" disabled={isViewer} onClick={(e) => handleInlineStatusChange(c, nextSt, e)} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st === 'Active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>{st}</button>
                          </div>
                        </div>
                        <div className="text-xs text-slate-400">{c.team} · {c.applying_mode}</div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-medium">{c.poc_name || 'Pending Assignment'}</span>
                          <button type="button" disabled={isViewer} onClick={(e) => openOfferModal(c, e)} className="text-cyan-400 font-semibold">Mark Offer</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Candidate</th><th className="px-4 py-2.5 whitespace-nowrap">Team · Mode</th><th className="px-4 py-2.5 whitespace-nowrap">POC</th><th className="px-4 py-2.5 whitespace-nowrap">Status</th></tr></thead>
                    <tbody className="divide-y divide-slate-800">
                      {pagedCandidates.map((c) => (
                        <tr key={c.id} onClick={() => setSelectedStudent(c)} className="cursor-pointer hover:bg-slate-900/70">
                          <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{c.candidate_name}</td>
                          <td className="px-4 py-2.5 whitespace-nowrap">{c.team} · {c.applying_mode}</td>
                          <td className="px-4 py-2.5 whitespace-nowrap">{c.poc_name || 'Pending Assignment'}</td>
                          <td className="px-4 py-2.5 whitespace-nowrap">{c.active_status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-[#0D1424] px-4 py-2.5 rounded-xl border border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <span>Page {safePage} of {totalPages} ({filteredCandidates.length})</span>
                <div className="flex gap-2">
                  <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-slate-700 disabled:opacity-40"><ChevronLeft size={13} /></button>
                  <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-slate-700 disabled:opacity-40"><ChevronRight size={13} /></button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'interviews' && (
            <div className="space-y-3">
              <div className="bg-[#0D1424] p-3.5 rounded-xl border border-slate-800 flex flex-wrap gap-2 items-center justify-between">
                <div className="flex flex-wrap gap-2 items-center">
                  <button type="button" onClick={() => setDateFilterOn((v) => !v)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${dateFilterOn ? 'bg-cyan-500 text-slate-950 border-cyan-500' : 'bg-slate-950 border-slate-700 text-slate-300'}`}>
                    Date Filter {dateFilterOn ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" onClick={() => shiftInterviewDate(-1)} className="p-1.5 rounded-lg border border-slate-700 bg-slate-950"><ChevronLeft size={14} /></button>
                  <input type="date" value={interviewDayFilter} onChange={(e) => { setInterviewDayFilter(e.target.value); setDateFilterOn(true); }} className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-950 text-xs text-white" />
                  <button type="button" onClick={() => shiftInterviewDate(1)} className="p-1.5 rounded-lg border border-slate-700 bg-slate-950"><ChevronRight size={14} /></button>
                  <select value={pocFilter} onChange={(e) => setPocFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs bg-slate-950 text-white"><option value="ALL">All POCs</option>{pocOptions.map((p) => <option key={p} value={p}>{p}</option>)}</select>
                  <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs bg-slate-950 text-white">{employeeOptions.map((e) => <option key={e} value={e}>{e === 'ALL' ? 'All Employees' : e}</option>)}</select>
                </div>
                {!isViewer && (
                  <button type="button" onClick={() => openInterviewModal(null, 'single')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold">
                    <Plus size={14} /> Add Interview
                  </button>
                )}
              </div>

              <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Candidate</th><th className="px-4 py-2.5 whitespace-nowrap">Client / Role</th><th className="px-4 py-2.5 whitespace-nowrap">Date</th><th className="px-4 py-2.5 whitespace-nowrap">POC</th><th className="px-4 py-2.5 whitespace-nowrap">Status</th></tr></thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredInterviews.map((item, i) => (
                      <tr key={item.id || i}>
                        <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{item.candidate_name}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{item.company_client || '-'} {item.role_title ? `· ${item.role_title}` : ''}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{item.interview_date}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{item.poc_name || '-'}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{item.status || 'Scheduled'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'pocs' && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 p-4 text-xs">
              <b>Total POCs:</b> {pocOptions.length} — {pocOptions.join(', ')}
            </div>
          )}

          {activeTab === 'employees' && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 p-4 text-xs">
              <b>Applying Employees:</b> {employeeOptions.filter((x) => x !== 'ALL').join(', ') || 'None'}
            </div>
          )}

          {activeTab === 'offers' && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Candidate</th><th className="px-4 py-2.5 whitespace-nowrap">Client</th><th className="px-4 py-2.5 whitespace-nowrap">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-800">
                  {offers.map((o, i) => <tr key={o.id || i}><td className="px-4 py-2.5 font-semibold whitespace-nowrap">{o.candidate_name}</td><td className="px-4 py-2.5 whitespace-nowrap">{o.company_client || '-'}</td><td className="px-4 py-2.5 text-emerald-300 font-semibold whitespace-nowrap">{o.status}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'poc_history' && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Candidate</th><th className="px-4 py-2.5 whitespace-nowrap">Old POC</th><th className="px-4 py-2.5 whitespace-nowrap">New POC</th><th className="px-4 py-2.5 whitespace-nowrap">Changed By</th></tr></thead>
                <tbody className="divide-y divide-slate-800">
                  {pocHistory.map((h, i) => <tr key={h.id || i}><td className="px-4 py-2.5 font-semibold whitespace-nowrap">{h.candidate_name}</td><td className="px-4 py-2.5 whitespace-nowrap">{h.old_poc}</td><td className="px-4 py-2.5 text-cyan-300 font-semibold whitespace-nowrap">{h.new_poc}</td><td className="px-4 py-2.5 whitespace-nowrap">{h.changed_by}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Actor</th><th className="px-4 py-2.5 whitespace-nowrap">Action</th><th className="px-4 py-2.5 whitespace-nowrap">Details</th></tr></thead>
                <tbody className="divide-y divide-slate-800">
                  {activityLogs.map((l, i) => <tr key={l.id || i}><td className="px-4 py-2.5 whitespace-nowrap">{l.actor_email}</td><td className="px-4 py-2.5 font-semibold whitespace-nowrap">{l.action}</td><td className="px-4 py-2.5 whitespace-nowrap">{l.details}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'users' && isSuperAdmin && (
            <div className="bg-[#0D1424] rounded-xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-900 text-slate-400"><tr><th className="px-4 py-2.5 whitespace-nowrap">Email</th><th className="px-4 py-2.5 whitespace-nowrap">Role</th></tr></thead>
                <tbody className="divide-y divide-slate-800">
                  {profilesList.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap">{p.email || p.full_name}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <select disabled={roleUpdatingId === p.id} value={p.role || 'viewer'} onChange={(e) => handleRoleChange(p.id, e.target.value)} className="px-2 py-1 rounded border border-slate-700 bg-slate-950 text-white">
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
          )}
        </main>
      </div>

      {/* Pulse AI Clarification Chat */}
      <button type="button" onClick={() => setPulseOpen((v) => !v)} className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shadow-xl">
        <Sparkles size={14} /> Pulse AI
      </button>

      {pulseOpen && (
        <div className="fixed bottom-20 right-5 z-40 w-96 max-w-[92vw] h-[420px] flex flex-col bg-[#0B1222] text-slate-100 rounded-2xl border border-cyan-500/40 shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900">
            <span className="text-xs font-bold text-cyan-300">Pulse AI Assistant</span>
            <button type="button" onClick={() => setPulseOpen(false)}><X size={15} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {pulseMessages.map((m, idx) => (
              <div key={idx} className={`p-2.5 rounded-xl whitespace-pre-line ${m.role === 'user' ? 'ml-10 bg-cyan-500 text-slate-950 font-semibold' : 'mr-4 bg-slate-900 border border-slate-800 text-slate-200'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <div className="p-2.5 border-t border-slate-800 flex gap-2 bg-slate-900">
            <input value={pulseQuery} onChange={(e) => setPulseQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runPulseQuery()} placeholder="MANJUR / applying / poc / date..." className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white" />
            <button type="button" onClick={runPulseQuery} className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold">Ask</button>
          </div>
        </div>
      )}

      {/* Add/Edit Student Modal */}
      {studentModalOpen && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStudent} className="bg-[#0D1424] border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex justify-between items-center"><h3 className="text-sm font-bold text-white">{studentForm.id ? 'Edit Student' : 'Add Student'}</h3><button type="button" onClick={() => setStudentModalOpen(false)}><X size={16} /></button></div>
            <input required value={studentForm.candidate_name} onChange={(e) => setStudentForm({ ...studentForm, candidate_name: e.target.value })} placeholder="Candidate Name *" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={studentForm.team} onChange={(e) => setStudentForm({ ...studentForm, team: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">{TEAM_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
              <select value={studentForm.applying_mode} onChange={(e) => setStudentForm({ ...studentForm, applying_mode: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">{MODE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={studentForm.poc_name} onChange={(e) => setStudentForm({ ...studentForm, poc_name: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"><option value="Pending Assignment">Pending Assignment</option>{pocOptions.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              <select value={studentForm.active_status} onChange={(e) => setStudentForm({ ...studentForm, active_status: e.target.value })} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            </div>
            <input value={studentForm.applying_employee} onChange={(e) => setStudentForm({ ...studentForm, applying_employee: e.target.value })} placeholder="Applying Employee" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStudentModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-700">Cancel</button>
              <button type="submit" disabled={savingStudent} className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">{savingStudent ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Offer Modal */}
      {offerModalStudent && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleSaveOffer} className="bg-[#0D1424] border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex justify-between items-center"><h3 className="text-sm font-bold text-white">Mark Offer — {offerModalStudent.candidate_name}</h3><button type="button" onClick={() => setOfferModalStudent(null)}><X size={16} /></button></div>
            <select value={offerForm.status} onChange={(e) => setOfferForm({ ...offerForm, status: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white">{OFFER_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <input value={offerForm.company_client} onChange={(e) => setOfferForm({ ...offerForm, company_client: e.target.value })} placeholder="Company / Client" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
            <input value={offerForm.role_title} onChange={(e) => setOfferForm({ ...offerForm, role_title: e.target.value })} placeholder="Role Title" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOfferModalStudent(null)} className="px-3 py-1.5 rounded-lg border border-slate-700">Cancel</button>
              <button type="submit" disabled={savingOffer} className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">Save Offer</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Interview Modal (Single + Bulk WhatsApp Paste inside) */}
      {interviewModalOpen && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleSaveInterview} className="bg-[#0D1424] border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex justify-between items-center"><h3 className="text-sm font-bold text-white">Add Interview</h3><button type="button" onClick={() => setInterviewModalOpen(false)}><X size={16} /></button></div>
            <div className="flex rounded-lg bg-slate-900 p-1 border border-slate-800">
              <button type="button" onClick={() => setInterviewModalMode('single')} className={`flex-1 py-1.5 rounded-md font-semibold ${interviewModalMode === 'single' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}>Single</button>
              <button type="button" onClick={() => setInterviewModalMode('bulk')} className={`flex-1 py-1.5 rounded-md font-semibold ${interviewModalMode === 'bulk' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}>Bulk Paste (WhatsApp)</button>
            </div>
            {interviewModalMode === 'single' ? (
              <>
                <input required value={interviewForm.candidate_name} onChange={(e) => setInterviewForm({ ...interviewForm, candidate_name: e.target.value })} placeholder="Candidate Name" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                <input type="date" required value={interviewForm.interview_date} onChange={(e) => setInterviewForm({ ...interviewForm, interview_date: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                <input value={interviewForm.company_client} onChange={(e) => setInterviewForm({ ...interviewForm, company_client: e.target.value })} placeholder="Client" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                <input value={interviewForm.poc_name} onChange={(e) => setInterviewForm({ ...interviewForm, poc_name: e.target.value })} placeholder="POC" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </>
            ) : (
              <>
                <input type="date" required value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
                <textarea rows={6} required value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder="MANJUR - Amazon&#10;Rahul - Oracle - 2026-12-22" className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white" />
              </>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInterviewModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-700">Cancel</button>
              <button type="submit" disabled={savingInterview} className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">{savingInterview ? 'Saving...' : 'Save to Date Filter'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0D1424] border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex justify-between items-start">
              <div><h3 className="text-base font-bold text-white">{selectedStudent.candidate_name}</h3><p className="text-slate-400">{selectedStudent.team} · {selectedStudent.applying_mode}</p></div>
              <button type="button" onClick={() => setSelectedStudent(null)}><X size={16} /></button>
            </div>
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
              <div>POC: <b className="text-cyan-300">{selectedStudent.poc_name || 'Pending Assignment'}</b></div>
              <div>Applied By: <b>{selectedStudent.applying_employee || '-'}</b></div>
              <div>Status: <b>{selectedStudent.active_status}</b></div>
            </div>
            {!isViewer && (
              <div className="flex gap-2 flex-wrap">
                <button type="button" onClick={(e) => { const s = selectedStudent; setSelectedStudent(null); openEditStudentModal(s, e); }} className="px-3 py-1.5 rounded-lg border border-slate-700">Edit / Replace POC</button>
                <button type="button" onClick={(e) => { const s = selectedStudent; setSelectedStudent(null); openOfferModal(s, e); }} className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">Mark Offer</button>
                <button type="button" onClick={() => { const s = selectedStudent; setSelectedStudent(null); openInterviewModal(s, 'single'); }} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold">+ Interview</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
