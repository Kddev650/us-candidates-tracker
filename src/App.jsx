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
  ShieldCheck,
  LayoutGrid,
  Table as TableIcon,
  Plus,
  Pencil,
  Undo2,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  MessageSquarePlus,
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
const adminCreateUserUrl = import.meta.env.VITE_ADMIN_CREATE_USER_URL || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const CHART_COLORS = ['#7c3aed', '#d946ef', '#0ea5e9', '#10b981', '#f59e0b', '#6366f1'];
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

function exportToCSV(rows, filename = 'us_candidates_export.csv') {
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
  visa_type: '',
  active_status: 'Active',
  reason_remarks: '',
};

export default function App() {
  const todayIST = getTodayIST();

  // Auth state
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

  // Navigation & data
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

  // Filters & view
  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [viewMode, setViewMode] = useState('cards');
  const [page, setPage] = useState(1);

  // Interviews filters
  const [showAllDaysInterviews, setShowAllDaysInterviews] = useState(true);
  const [interviewDayFilter, setInterviewDayFilter] = useState(todayIST);
  const [pocFilter, setPocFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');

  // Bulk WhatsApp state
  const [bulkDate, setBulkDate] = useState(todayIST);
  const [bulkText, setBulkText] = useState('');
  const [bulkPreview, setBulkPreview] = useState([]);
  const [insertingBulk, setInsertingBulk] = useState(false);

  // Pulse AI drawer
  const [pulseOpen, setPulseOpen] = useState(false);
  const [pulseQuery, setPulseQuery] = useState('');
  const [pulseAnswer, setPulseAnswer] = useState(
    'Ask about POC counts, Uday vs Sandeep team, applying employees, or month/day interviews.'
  );

  // Modals
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentForm, setStudentForm] = useState(emptyStudentForm);
  const [savingStudent, setSavingStudent] = useState(false);

  const [offerModalStudent, setOfferModalStudent] = useState(null);
  const [offerForm, setOfferForm] = useState({ status: 'Offered', company_client: '', role_title: '', notes: '' });
  const [savingOffer, setSavingOffer] = useState(false);

  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [interviewForm, setInterviewForm] = useState({
    candidate_id: null,
    candidate_name: '',
    company_client: '',
    role_title: '',
    interview_date: todayIST,
    interview_time: '',
    round_name: 'Round 1',
    poc_name: '',
    applying_employee: '',
    status: 'Scheduled',
  });
  const [savingInterview, setSavingInterview] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState(null);

  // Admin user creation (hidden via false &&)
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('employee');
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserErr, setCreateUserErr] = useState('');
  const [roleUpdatingId, setRoleUpdatingId] = useState(null);

  // Toasts
  const [simpleToast, setSimpleToast] = useState('');
  const [undoToast, setUndoToast] = useState(null);
  const undoTimerRef = useRef(null);

  const roleLower = (profile?.role || 'viewer').toLowerCase();
  const roleUpper = roleLower.toUpperCase();
  const isViewer = roleLower === 'viewer';
  const isSuperAdmin = roleLower === 'super_admin';
  const canAddStudent = !isViewer;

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
    const loginStampKey = `tracker_login_at_${session.user.id}`;
    if (!sessionStorage.getItem(loginStampKey)) {
      sessionStorage.setItem(loginStampKey, String(Date.now()));
    }
    let timeoutId;
    const forceLogout = async () => {
      sessionStorage.removeItem(loginStampKey);
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setAuthMsg('Session expired after 10 minutes. Please sign in again.');
    };
    const resetTimer = () => {
      clearTimeout(timeoutId);
      const startedAt = Number(sessionStorage.getItem(loginStampKey) || Date.now());
      const remaining = Math.min(IDLE_TIMEOUT_MS, Math.max(0, startedAt + IDLE_TIMEOUT_MS - Date.now()));
      timeoutId = setTimeout(forceLogout, remaining);
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      clearTimeout(timeoutId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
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
      setDataError(err.message || 'Failed to load dashboard data.');
    } finally {
      setDataLoading(false);
    }
  }

  // Auth handlers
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
        options: {
          data: { full_name: fullName.trim() || email.trim().split('@')[0], role: 'viewer' },
        },
      });
      if (error) throw error;
      setAuthMsg('Viewer account created. Check your email if confirmation is enabled, then sign in.');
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
      visa_type: student.visa_type || '',
      active_status: student.active_status || 'Active',
      reason_remarks: student.reason_remarks || '',
    });
    setStudentModalOpen(true);
  }

  async function handleSaveStudent(e) {
    e.preventDefault();
    if (isViewer) return;
    setSavingStudent(true);
    setDataError('');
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
        visa_type: studentForm.visa_type.trim() || null,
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
        await logActivity('student_updated', `Updated student ${payload.candidate_name}`);
        showToast(`Updated ${payload.candidate_name}`);
      } else {
        const { error } = await supabase.from('candidates').insert({
          ...payload,
          s_no: studentForm.s_no || candidates.length + 1,
        });
        if (error) throw error;
        await logActivity('student_added', `Added student ${payload.candidate_name} (${payload.team})`);
        showToast(`Added ${payload.candidate_name}`);
      }
      setStudentModalOpen(false);
      await fetchAllData(session.user);
    } catch (err) {
      setDataError(err.message || 'Failed to save student.');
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
        await logActivity('status_reverted', `Reverted ${student.candidate_name} Status to ${prevStatus}`);
        showToast(`Reverted ${student.candidate_name} Status to ${prevStatus}`);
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
      const prevStatus = existing?.status || 'None';
      let savedId = existing?.id;

      if (existing?.id) {
        const { error } = await supabase
          .from('offers')
          .update({
            status: offerForm.status,
            company_client: offerForm.company_client.trim() || null,
            role_title: offerForm.role_title.trim() || null,
            notes: offerForm.notes.trim() || null,
          })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('offers')
          .insert({
            candidate_id: student.id,
            candidate_name: student.candidate_name,
            team: student.team,
            poc_name: student.poc_name,
            status: offerForm.status,
            company_client: offerForm.company_client.trim() || null,
            role_title: offerForm.role_title.trim() || null,
            notes: offerForm.notes.trim() || null,
          })
          .select('id')
          .single();
        if (error) throw error;
        savedId = data?.id;
      }

      await logActivity('offer_updated', `${student.candidate_name} offer: ${prevStatus} -> ${offerForm.status}`);
      setOfferModalStudent(null);
      await fetchAllData(session.user);

      showUndoToast({
        message: `Updated ${student.candidate_name} Offer Status to ${offerForm.status}`,
        onUndo: async () => {
          if (existing?.id) {
            await supabase.from('offers').update({ status: prevStatus }).eq('id', existing.id);
          } else if (savedId) {
            await supabase.from('offers').delete().eq('id', savedId);
          }
          await logActivity('offer_reverted', `Reverted ${student.candidate_name} offer to ${prevStatus}`);
          await fetchAllData(session.user);
          showToast(`Reverted ${student.candidate_name} Offer Status to ${prevStatus}`);
        },
      });
    } finally {
      setSavingOffer(false);
    }
  }

  function openInterviewModal(student = null) {
    if (isViewer) return;
    setInterviewForm({
      candidate_id: student?.id || null,
      candidate_name: student?.candidate_name || '',
      company_client: '',
      role_title: '',
      interview_date: interviewDayFilter || todayIST,
      interview_time: '',
      round_name: 'Round 1',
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
      const { error } = await supabase.from('interviews').insert({
        ...interviewForm,
        interview_date: interviewForm.interview_date || todayIST,
      });
      if (error) throw error;
      await logActivity('interview_added', `${interviewForm.candidate_name} (${interviewForm.interview_date})`);
      setInterviewModalOpen(false);
      await fetchAllData(session.user);
      showToast(`Added interview for ${interviewForm.candidate_name}`);
    } finally {
      setSavingInterview(false);
    }
  }

  async function handleBulkWhatsAppInsert() {
    if (!isSuperAdmin) return showToast('Only super_admin can bulk insert.');
    if (!bulkPreview.length) return showToast('Click Preview first.');
    setInsertingBulk(true);
    try {
      const rows = bulkPreview.map((r) => ({
        candidate_name: r.candidate_name,
        company_client: r.company_client,
        interview_date: r.interview_date || bulkDate || todayIST,
        status: 'Scheduled',
      }));
      const { error } = await supabase.from('interviews').insert(rows);
      if (error) throw error;
      await logActivity('bulk_whatsapp_insert', `Inserted ${rows.length} interviews`);
      setBulkText('');
      setBulkPreview([]);
      await fetchAllData(session.user);
      showToast(`Inserted ${rows.length} interviews.`);
    } catch (err) {
      setDataError(err.message);
    } finally {
      setInsertingBulk(false);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreateUserMsg('');
    setCreateUserErr('');
    if (!adminCreateUserUrl) {
      setCreateUserErr('Edge Function disabled. Ask user to Sign Up (Viewer) and update role in profiles.');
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
      if (!res.ok) throw new Error(json.error || 'Failed to create user.');
      setCreateUserMsg(`Created/invited ${newUserEmail.trim()} as ${newUserRole}.`);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      await fetchAllData(session.user);
    } catch (err) {
      setCreateUserErr(err.message);
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleRoleChange(userId, role) {
    if (!isSuperAdmin) return;
    setRoleUpdatingId(userId);
    try {
      const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
      if (error) throw error;
      setProfilesList((prev) => prev.map((p) => (p.id === userId ? { ...p, role } : p)));
      await logActivity('role_updated', `Updated user ${userId} to ${role}`);
      showToast('Updated user role');
    } finally {
      setRoleUpdatingId(null);
    }
  }

  const metrics = useMemo(() => {
    const totalStudents = candidates.length;
    const norm = (s) => (s || '').toLowerCase();
    const activeStudents = candidates.filter((c) => norm(c.active_status) === 'active');
    const pauseCount = candidates.filter((c) => norm(c.active_status) === 'pause').length;
    const inactiveCount = candidates.filter((c) => norm(c.active_status) === 'inactive').length;

    const udayTotal = candidates.filter((c) => norm(c.team).includes('uday')).length;
    const sandeepTotal = candidates.filter((c) => norm(c.team).includes('sandeep')).length;

    const autoApplyList = candidates.filter((c) => norm(c.applying_mode).includes('auto'));
    const udayAutoApply = autoApplyList.filter((c) => norm(c.team).includes('uday')).length;
    const sandeepAutoApply = autoApplyList.filter((c) => norm(c.team).includes('sandeep')).length;

    const manualCount = candidates.filter((c) => norm(c.applying_mode) === 'manual').length;
    const assigningCount = candidates.filter((c) => norm(c.applying_mode).includes('assign')).length;

    const totalOffers = offers.length;
    const acceptedOffers = offers.filter((o) => ['accepted', 'joined'].includes(norm(o.status))).length;

    const pocSet = new Set(
      candidates
        .map((c) => (c.poc_name || '').trim())
        .filter((p) => p && norm(p) !== 'pending assignment' && norm(p) !== 'student side applying')
    );
    const todayInterviewCount = interviews.filter((i) => i.interview_date === todayIST).length;

    const teamMap = {};
    candidates.forEach((c) => {
      const k = c.team || 'Other';
      teamMap[k] = (teamMap[k] || 0) + 1;
    });
    const teamChartData = Object.entries(teamMap).map(([name, value]) => ({ name, value }));

    const modeMap = {};
    candidates.forEach((c) => {
      const k = c.applying_mode || 'Other';
      modeMap[k] = (modeMap[k] || 0) + 1;
    });
    const modeChartData = Object.entries(modeMap).map(([name, value]) => ({
      name,
      value,
      label: `${value} (${pct(value, totalStudents)}%)`,
    }));

    return {
      totalStudents,
      activeCount: activeStudents.length,
      pauseCount,
      inactiveCount,
      udayTotal,
      sandeepTotal,
      autoApplyCount: autoApplyList.length,
      autoApplyPercent: pct(autoApplyList.length, totalStudents),
      udayAutoApply,
      sandeepAutoApply,
      manualCount,
      assigningCount,
      totalOffers,
      acceptedOffers,
      acceptedPercent: pct(acceptedOffers, totalOffers),
      pocCount: pocSet.size,
      todayInterviewCount,
      teamChartData,
      modeChartData,
    };
  }, [candidates, offers, interviews, todayIST]);

  const interviewsByName = useMemo(() => {
    const map = {};
    interviews.forEach((item) => {
      const key = (item.candidate_name || '').trim().toLowerCase();
      if (!key) return;
      if (!map[key]) map[key] = [];
      if (item.interview_date) map[key].push(item.interview_date);
    });
    return map;
  }, [interviews]);

  const pocOptions = useMemo(() => {
    const s = new Set(candidates.map((c) => (c.poc_name || '').trim()).filter((p) => p && p !== 'Pending Assignment'));
    return Array.from(s).sort();
  }, [candidates]);

  const employeeOptions = useMemo(() => {
    const s = new Set(candidates.map((c) => (c.applying_employee || '').trim()).filter(Boolean));
    return ['ALL', ...Array.from(s).sort()];
  }, [candidates]);

  const offerByStudentKey = useMemo(() => {
    const map = {};
    offers.forEach((o) => {
      if (o.candidate_id) map[`id:${o.candidate_id}`] = o;
      if (o.candidate_name) map[`name:${o.candidate_name.toLowerCase()}`] = o;
    });
    return map;
  }, [offers]);

  const interviewAgg = useMemo(() => {
    const pocMap = {};
    const empMap = {};
    interviews.forEach((item) => {
      const key = item.candidate_id ? `id:${item.candidate_id}` : `name:${(item.candidate_name || '').toLowerCase()}`;
      const poc = (item.poc_name || '').trim() || 'Unassigned';
      if (!pocMap[poc]) pocMap[poc] = { poc, today: 0, total: 0, completed: 0 };
      pocMap[poc].total += 1;
      if (item.interview_date === todayIST) pocMap[poc].today += 1;
      if ((item.status || '').toLowerCase() === 'completed') pocMap[poc].completed += 1;

      const emp = (item.applying_employee || '').trim() || 'Unassigned';
      if (!empMap[emp]) empMap[emp] = { employee: emp, today: 0, total: 0, completed: 0, keys: new Set() };
      empMap[emp].total += 1;
      if (item.interview_date === todayIST) empMap[emp].today += 1;
      if ((item.status || '').toLowerCase() === 'completed') empMap[emp].completed += 1;
      empMap[emp].keys.add(key);
    });
    return {
      pocRows: Object.values(pocMap).sort((a, b) => b.total - a.total),
      empRows: Object.values(empMap).map((r) => ({ ...r, students: r.keys.size })).sort((a, b) => b.total - a.total),
    };
  }, [interviews, todayIST]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (teamFilter !== 'ALL' && c.team !== teamFilter) return false;
      if (modeFilter !== 'ALL' && c.applying_mode !== modeFilter) return false;
      if (statusFilter !== 'ALL' && (c.active_status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (pendingOnly) {
        const poc = (c.poc_name || '').trim().toLowerCase();
        if (poc && poc !== 'pending assignment') return false;
      }
      if (!q) return true;
      return (
        (c.candidate_name || '').toLowerCase().includes(q) ||
        (c.poc_name || '').toLowerCase().includes(q) ||
        (c.domain || '').toLowerCase().includes(q) ||
        (c.country || '').toLowerCase().includes(q)
      );
    });
  }, [candidates, searchQuery, teamFilter, modeFilter, statusFilter, pendingOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCandidates = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCandidates.slice(start, start + PAGE_SIZE);
  }, [filteredCandidates, safePage]);

  const filteredInterviews = useMemo(() => {
    return interviews.filter((item) => {
      if (!showAllDaysInterviews && interviewDayFilter && item.interview_date !== interviewDayFilter) return false;
      if (pocFilter !== 'ALL' && (item.poc_name || '') !== pocFilter) return false;
      if (employeeFilter !== 'ALL' && (item.applying_employee || '') !== employeeFilter) return false;
      return true;
    });
  }, [interviews, showAllDaysInterviews, interviewDayFilter, pocFilter, employeeFilter]);

  function runPulseQuery() {
    const q = pulseQuery.trim().toLowerCase();
    if (!q) return;
    if (q.includes('team') || q.includes('uday') || q.includes('sandeep')) {
      const lead = metrics.udayTotal === metrics.sandeepTotal ? 'Tie' : metrics.udayTotal > metrics.sandeepTotal ? 'Uday Team' : 'Sandeep Team';
      setPulseAnswer(`Uday: ${metrics.udayTotal} | Sandeep: ${metrics.sandeepTotal} | Leading: ${lead}.`);
      return;
    }
    if (q.includes('today')) {
      setPulseAnswer(`Today (${todayIST}) interviews: ${metrics.todayInterviewCount}.`);
      return;
    }
    if (q.includes('month')) {
      const map = {};
      interviews.forEach((i) => {
        const m = (i.interview_date || '').slice(0, 7) || 'Unknown';
        map[m] = (map[m] || 0) + 1;
      });
      const summary = Object.entries(map).slice(0, 5).map(([k, v]) => `${k}: ${v}`).join(' · ');
      setPulseAnswer(summary || 'No monthly interview data.');
      return;
    }
    setPulseAnswer(`Students: ${metrics.totalStudents} (${metrics.activeCount} Active), Interviews: ${interviews.length}, Offers: ${metrics.totalOffers}, POCs: ${metrics.pocCount}.`);
  }

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-950 text-zinc-200">Loading...</div>;
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-950 via-purple-950 to-fuchsia-950 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 border border-purple-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white flex items-center justify-center">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-zinc-900">US Candidates Tracker</h1>
              <p className="text-xs text-zinc-500">
                Active Students &amp; Offers Overview ({metrics.activeCount} Active · {metrics.totalOffers} Offers)
              </p>
            </div>
          </div>

          <div className="flex rounded-lg bg-zinc-100 p-1 mb-5">
            {['otp', 'password', 'signup'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setAuthMode(m); setOtpStep(false); setAuthErr(''); setAuthMsg(''); }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md ${authMode === m ? 'bg-white shadow-sm' : 'text-zinc-600'}`}
              >
                {m === 'signup' ? 'Sign Up (Viewer)' : m === 'otp' ? 'Email OTP' : 'Password'}
              </button>
            ))}
          </div>

          {authMode === 'otp' && (
            <form onSubmit={otpStep ? handleVerifyOtp : handleOtpLogin} className="space-y-4">
              <input type="email" required disabled={otpStep} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm disabled:bg-zinc-100" />
              {otpStep && <input type="text" required value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="6-digit OTP" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm tracking-widest" />}
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-medium">
                {submittingAuth ? 'Please wait...' : otpStep ? 'Verify OTP' : 'Send Email OTP'}
              </button>
            </form>
          )}

          {authMode === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm" />
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm" />
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-medium">
                {submittingAuth ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {authMode === 'signup' && (
            <form onSubmit={handleViewerSignup} className="space-y-4">
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm" />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm" />
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 chars)" className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm" />
              <button type="submit" disabled={submittingAuth} className="w-full py-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-medium">
                {submittingAuth ? 'Creating...' : 'Create Viewer Account'}
              </button>
            </form>
          )}

          {authMsg && <p className="mt-3 text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">{authMsg}</p>}
          {authErr && <p className="mt-3 text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg">{authErr}</p>}
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'summary', label: 'Summary', icon: LayoutDashboard },
    { id: 'students', label: `Students (${candidates.length})`, icon: Users },
    { id: 'pocs', label: 'POC & Daily', icon: PhoneCall },
    { id: 'employees', label: 'Applied By', icon: Briefcase },
    { id: 'interviews', label: `Interviews (${interviews.length})`, icon: CalendarCheck },
    { id: 'offers', label: `Offers (${offers.length})`, icon: Award },
    { id: 'poc_history', label: `POC History (${pocHistory.length})`, icon: History },
    ...(isSuperAdmin ? [{ id: 'bulk_whatsapp', label: 'Bulk WhatsApp', icon: MessageSquarePlus }] : []),
    { id: 'logs', label: 'Activity Logs', icon: History },
    ...(isSuperAdmin ? [{ id: 'users', label: 'Users & Accounts', icon: UserCog }] : []),
  ];

  return (
    <div className="min-h-screen flex bg-zinc-100 text-zinc-900">
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 bg-gray-950 text-zinc-200 flex flex-col transition-transform lg:translate-x-0 lg:static ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">US Candidates Tracker</h2>
            <span className="inline-block mt-1 px-2.5 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/30">
              {roleUpper}
            </span>
          </div>
          <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-zinc-400"><X size={20} /></button>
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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${active ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white' : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'}`}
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
            onClick={async () => { await supabase.auth.signOut(); setSession(null); }}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-zinc-900 hover:bg-rose-600 text-xs font-medium"
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {undoToast && (
          <div className="sticky top-0 z-40 bg-gray-950 text-white px-4 lg:px-6 py-2.5 flex items-center justify-between gap-4 border-b border-fuchsia-500/40">
            <span className="text-xs sm:text-sm font-medium">{undoToast.message}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const fn = undoToast.onUndo;
                  if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                  setUndoToast(null);
                  await fn();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-xs font-semibold"
              >
                <Undo2 size={13} /> Undo
              </button>
              <button type="button" onClick={() => { if (undoTimerRef.current) clearTimeout(undoTimerRef.current); setUndoToast(null); }} className="p-1 text-zinc-400 hover:text-white">
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-zinc-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-1.5 rounded-md border border-zinc-200"><Menu size={18} /></button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-zinc-900 capitalize truncate">{activeTab.replace('_', ' ')}</h1>
              <p className="text-xs text-zinc-500 truncate">
                Active Students &amp; Offers Overview ({metrics.activeCount} Active · {metrics.totalOffers} Offers)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {canAddStudent && (
              <button type="button" onClick={openAddStudentModal} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-xs font-semibold">
                <Plus size={15} /> Add Student
              </button>
            )}
            <button type="button" onClick={() => fetchAllData(session.user)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium">
              <RefreshCw size={14} className={dataLoading ? 'animate-spin' : ''} /> Refresh
            </button>
            {activeTab === 'students' && (
              <button type="button" onClick={() => exportToCSV(filteredCandidates, 'us_students_filtered.csv')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium">
                <Download size={14} /> CSV
              </button>
            )}
          </div>
        </header>

        <main className="p-4 lg:p-6 space-y-6 flex-1">
          {simpleToast && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{simpleToast}</div>}
          {dataError && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{dataError}</div>}

          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div className="rounded-xl p-4 text-white bg-gradient-to-br from-violet-600 to-indigo-700 shadow-md">
                  <div className="flex items-center justify-between text-xs"><span className="font-semibold uppercase">Active Students</span><span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">Total</span></div>
                  <div className="text-3xl font-bold mt-2">{metrics.activeCount}</div>
                  <div className="text-xs text-violet-100 mt-1.5">Uday {metrics.udayTotal} vs Sandeep {metrics.sandeepTotal}</div>
                </div>
                <div className="rounded-xl p-4 text-white bg-gradient-to-br from-fuchsia-600 to-purple-700 shadow-md">
                  <div className="flex items-center justify-between text-xs"><span className="font-semibold uppercase">Auto-Apply</span><span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">{metrics.autoApplyPercent}%</span></div>
                  <div className="text-3xl font-bold mt-2">{metrics.autoApplyCount} of {metrics.totalStudents}</div>
                  <div className="text-xs text-fuchsia-100 mt-1.5">Uday {metrics.udayAutoApply} · Sandeep {metrics.sandeepAutoApply}</div>
                </div>
                <div className="rounded-xl p-4 text-white bg-gradient-to-br from-sky-600 to-blue-700 shadow-md">
                  <div className="flex items-center justify-between text-xs"><span className="font-semibold uppercase">Manual &amp; Assigning</span><span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">Mode</span></div>
                  <div className="text-3xl font-bold mt-2">{metrics.manualCount + metrics.assigningCount}</div>
                  <div className="text-xs text-sky-100 mt-1.5">{metrics.manualCount} Manual · {metrics.assigningCount} Assigning</div>
                </div>
                <div className="rounded-xl p-4 text-white bg-gradient-to-br from-emerald-600 to-teal-700 shadow-md">
                  <div className="flex items-center justify-between text-xs"><span className="font-semibold uppercase">Total Offers</span><span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">{metrics.acceptedPercent}%</span></div>
                  <div className="text-3xl font-bold mt-2">{metrics.totalOffers}</div>
                  <div className="text-xs text-emerald-100 mt-1.5">{metrics.acceptedOffers} Accepted / Joined ({metrics.acceptedPercent}%)</div>
                </div>
                <div className="rounded-xl p-4 text-white bg-gradient-to-br from-amber-500 to-orange-600 shadow-md">
                  <div className="flex items-center justify-between text-xs"><span className="font-semibold uppercase">Pause &amp; Inactive</span><span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">Status</span></div>
                  <div className="text-3xl font-bold mt-2">{metrics.pauseCount + metrics.inactiveCount}</div>
                  <div className="text-xs text-amber-100 mt-1.5">{metrics.pauseCount} Pause · {metrics.inactiveCount} Inactive</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-600">Total POCs</span>
                  <span className="text-base font-bold text-zinc-900">{metrics.pocCount}</span>
                </div>
                <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-600">Today Interviews ({todayIST})</span>
                  <span className="text-base font-bold text-fuchsia-700">{metrics.todayInterviewCount}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
                  <h3 className="text-sm font-semibold text-zinc-900 mb-3">Team Split</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={metrics.teamChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={90} label={({ name, value }) => `${name}: ${value} (${pct(value, metrics.totalStudents)}%)`}>
                          {metrics.teamChartData.map((_e, idx) => <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />)}
                        </Pie>
                        <RechartsTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
                  <h3 className="text-sm font-semibold text-zinc-900 mb-3">Applying Mode Split</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.modeChartData} margin={{ top: 24, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip />
                        <Bar dataKey="value" fill="#7c3aed" radius={[6, 6, 0, 0]}>
                          <LabelList dataKey="label" position="top" style={{ fontSize: 11, fontWeight: 600, fill: '#27272a' }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'students' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-3">
                <div className="flex flex-wrap gap-2 items-center">
                  {['ALL', ...TEAM_OPTIONS].map((t) => (
                    <button key={t} type="button" onClick={() => setTeamFilter(t)} className={`px-3 py-1.5 rounded-full text-xs font-medium ${teamFilter === t ? 'bg-violet-600 text-white' : 'bg-zinc-100 text-zinc-700'}`}>
                      {t === 'ALL' ? 'All Teams' : t}
                    </button>
                  ))}
                  <span className="text-zinc-300">|</span>
                  {['ALL', ...MODE_OPTIONS].map((m) => (
                    <button key={m} type="button" onClick={() => setModeFilter(m)} className={`px-3 py-1.5 rounded-full text-xs font-medium ${modeFilter === m ? 'bg-fuchsia-600 text-white' : 'bg-zinc-100 text-zinc-700'}`}>
                      {m === 'ALL' ? 'All Modes' : m}
                    </button>
                  ))}
                  <span className="text-zinc-300">|</span>
                  {['ALL', ...STATUS_OPTIONS].map((s) => (
                    <button key={s} type="button" onClick={() => setStatusFilter(s)} className={`px-3 py-1.5 rounded-full text-xs font-medium ${statusFilter === s ? 'bg-gray-900 text-white' : 'bg-zinc-100 text-zinc-700'}`}>
                      {s === 'ALL' ? 'All Statuses' : s}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3 items-center">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search size={15} className="absolute left-3 top-2.5 text-zinc-400" />
                    <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search name, POC, domain, country..." className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-300 text-sm" />
                  </div>
                  <button type="button" onClick={() => setPendingOnly((p) => !p)} className={`px-3 py-2 rounded-lg border text-xs font-medium ${pendingOnly ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-white border-zinc-300 text-zinc-700'}`}>
                    Pending Assignment
                  </button>
                  <div className="flex rounded-lg border border-zinc-300 overflow-hidden">
                    <button type="button" onClick={() => setViewMode('cards')} className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium ${viewMode === 'cards' ? 'bg-violet-600 text-white' : 'bg-white text-zinc-700'}`}>
                      <LayoutGrid size={14} /> Card View
                    </button>
                    <button type="button" onClick={() => setViewMode('table')} className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium ${viewMode === 'table' ? 'bg-violet-600 text-white' : 'bg-white text-zinc-700'}`}>
                      <TableIcon size={14} /> Table View
                    </button>
                  </div>
                </div>
              </div>

              {viewMode === 'cards' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {pagedCandidates.map((c, idx) => {
                    const pocLabel = (c.poc_name || '').trim() || 'Pending Assignment';
                    const currentStatus = c.active_status || 'Active';
                    const nextStatus = STATUS_OPTIONS[(STATUS_OPTIONS.indexOf(currentStatus) + 1) % STATUS_OPTIONS.length] || 'Active';
                    const offer = offerByStudentKey[`id:${c.id}`] || offerByStudentKey[`name:${(c.candidate_name || '').toLowerCase()}`];
                    const dates = interviewsByName[(c.candidate_name || '').trim().toLowerCase()] || [];
                    return (
                      <div key={c.id || idx} onClick={() => setSelectedStudent(c)} className="cursor-pointer bg-white rounded-xl p-4 border border-zinc-200 hover:border-fuchsia-400 transition flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-base font-bold text-zinc-900">{c.candidate_name}</h3>
                            <div className="flex items-center gap-1">
                              {!isViewer && (
                                <button type="button" onClick={(e) => openEditStudentModal(c, e)} className="p-1 rounded border border-zinc-200 text-zinc-600">
                                  <Pencil size={12} />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isViewer}
                                onClick={(e) => handleInlineStatusChange(c, nextStatus, e)}
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold disabled:opacity-60 ${currentStatus === 'Active' ? 'bg-emerald-100 text-emerald-800' : currentStatus === 'Pause' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-200 text-zinc-700'}`}
                              >
                                {currentStatus}
                              </button>
                            </div>
                          </div>
                          <div className="text-xs font-medium text-zinc-600">{c.team || 'Unassigned'} · {c.applying_mode || 'Unassigned'}</div>
                          <div className="text-xs text-zinc-500">
                            {[c.country, c.domain].filter(Boolean).join(' · ') || 'Domain / Country pending'}
                          </div>
                          <div className="text-xs text-zinc-700 flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-medium">{pocLabel}</span>
                            {offer?.status && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">Offer: {offer.status}</span>}
                          </div>
                        </div>
                        <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-zinc-500 truncate">
                            Interviews: <strong>{dates.length}</strong>{dates.length ? ` (${dates.slice(0, 2).join(', ')})` : ''}
                          </span>
                          <button type="button" disabled={isViewer} onClick={(e) => openOfferModal(c, e)} className="px-2.5 py-1 rounded-lg bg-fuchsia-50 text-fuchsia-800 text-xs font-semibold disabled:opacity-50 shrink-0">
                            [Mark Offer]
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-zinc-100 text-zinc-700">
                      <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Team · Mode</th><th className="px-4 py-3">POC</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Offer</th></tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {pagedCandidates.map((c, idx) => {
                        const offer = offerByStudentKey[`id:${c.id}`] || offerByStudentKey[`name:${(c.candidate_name || '').toLowerCase()}`];
                        return (
                          <tr key={c.id || idx} onClick={() => setSelectedStudent(c)} className="cursor-pointer hover:bg-purple-50/40">
                            <td className="px-4 py-2.5 font-medium">{c.candidate_name}</td>
                            <td className="px-4 py-2.5 text-xs">{c.team} · {c.applying_mode}</td>
                            <td className="px-4 py-2.5 text-xs">{c.poc_name || 'Pending Assignment'}</td>
                            <td className="px-4 py-2.5 text-xs">{c.active_status}</td>
                            <td className="px-4 py-2.5"><button type="button" disabled={isViewer} onClick={(e) => openOfferModal(c, e)} className="px-2 py-1 rounded bg-fuchsia-50 text-fuchsia-800 text-xs font-medium disabled:opacity-50">{offer?.status || '[Mark Offer]'}</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-white px-4 py-3 rounded-xl border border-zinc-200 flex items-center justify-between text-xs">
                <span className="text-zinc-600 font-medium">Page {safePage} of {totalPages} ({filteredCandidates.length} students)</span>
                <div className="flex items-center gap-2">
                  <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 disabled:opacity-40"><ChevronLeft size={14} /> Previous</button>
                  <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 disabled:opacity-40">Next <ChevronRight size={14} /></button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pocs' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">POC</th><th className="px-4 py-3">Today ({todayIST})</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Completed</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {interviewAgg.pocRows.map((r) => (
                    <tr key={r.poc}><td className="px-4 py-2.5 font-medium">{r.poc}</td><td className="px-4 py-2.5 text-fuchsia-700 font-semibold">{r.today}</td><td className="px-4 py-2.5">{r.total}</td><td className="px-4 py-2.5 text-emerald-700 font-semibold">{r.completed}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'employees' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Applied By</th><th className="px-4 py-3">Students</th><th className="px-4 py-3">Today ({todayIST})</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Completed</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {interviewAgg.empRows.map((r) => (
                    <tr key={r.employee}><td className="px-4 py-2.5 font-medium">{r.employee}</td><td className="px-4 py-2.5">{r.students}</td><td className="px-4 py-2.5 text-fuchsia-700 font-semibold">{r.today}</td><td className="px-4 py-2.5">{r.total}</td><td className="px-4 py-2.5 text-emerald-700 font-semibold">{r.completed}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'interviews' && (
            <div className="space-y-3">
              <div className="bg-white p-3 rounded-xl border border-zinc-200 flex flex-wrap gap-3 items-center justify-between">
                <div className="flex flex-wrap gap-3 items-center">
                  <label className="inline-flex items-center gap-2 text-xs font-medium"><input type="checkbox" checked={showAllDaysInterviews} onChange={(e) => setShowAllDaysInterviews(e.target.checked)} />All Days</label>
                  <input type="date" disabled={showAllDaysInterviews} value={interviewDayFilter} onChange={(e) => setInterviewDayFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs" />
                  <select value={pocFilter} onChange={(e) => setPocFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white"><option value="ALL">All POCs</option>{pocOptions.map((p) => <option key={p} value={p}>{p}</option>)}</select>
                  <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs bg-white">{employeeOptions.map((e) => <option key={e} value={e}>{e === 'ALL' ? 'All Employees' : e}</option>)}</select>
                </div>
                {!isViewer && <button type="button" onClick={() => openInterviewModal(null)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-fuchsia-600 text-white text-xs font-medium"><Plus size={14} /> Add Interview</button>}
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Client / Role</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">POC</th><th className="px-4 py-3">Status</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredInterviews.map((item, i) => (
                      <tr key={item.id || i}><td className="px-4 py-2.5 font-medium">{item.candidate_name}</td><td className="px-4 py-2.5">{item.company_client || '-'} · {item.role_title || ''}</td><td className="px-4 py-2.5">{item.interview_date}</td><td className="px-4 py-2.5">{item.poc_name || '-'}</td><td className="px-4 py-2.5">{item.status || 'Scheduled'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'offers' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Company / Role</th><th className="px-4 py-3">Status</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {offers.map((o, i) => <tr key={o.id || i}><td className="px-4 py-2.5 font-medium">{o.candidate_name}</td><td className="px-4 py-2.5">{o.company_client || '-'} · {o.role_title || ''}</td><td className="px-4 py-2.5 font-semibold text-emerald-700">{o.status}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'poc_history' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Old POC</th><th className="px-4 py-3">New POC</th><th className="px-4 py-3">Changed By</th><th className="px-4 py-3">Time</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {pocHistory.map((h, i) => (
                    <tr key={h.id || i}>
                      <td className="px-4 py-2.5 font-medium">{h.candidate_name}</td>
                      <td className="px-4 py-2.5 text-xs">{h.old_poc || '-'}</td>
                      <td className="px-4 py-2.5 text-xs font-semibold text-violet-700">{h.new_poc || '-'}</td>
                      <td className="px-4 py-2.5 text-xs">{h.changed_by || '-'}</td>
                      <td className="px-4 py-2.5 text-xs">{h.changed_at ? String(h.changed_at).slice(0, 16) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'bulk_whatsapp' && isSuperAdmin && (
            <div className="bg-white p-5 rounded-xl border border-zinc-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold">Bulk WhatsApp Interview Paste</h3>
                <input type="date" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs" />
              </div>
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Paste lines like: Rahul Sharma - Amazon - 2026-12-22"
                className="w-full p-3 rounded-lg border border-zinc-300 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setBulkPreview(parseWhatsAppLines(bulkText, bulkDate))} className="px-4 py-2 rounded-lg border border-zinc-300 text-xs font-semibold">
                  Preview ({parseWhatsAppLines(bulkText, bulkDate).length})
                </button>
                <button type="button" disabled={insertingBulk || !bulkPreview.length} onClick={handleBulkWhatsAppInsert} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold disabled:opacity-50">
                  {insertingBulk ? 'Inserting...' : 'Batch Insert Interviews'}
                </button>
              </div>
              {bulkPreview.length > 0 && (
                <div className="border border-zinc-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-100"><tr><th className="px-3 py-2">Candidate</th><th className="px-3 py-2">Client</th><th className="px-3 py-2">Date</th></tr></thead>
                    <tbody className="divide-y divide-zinc-100">
                      {bulkPreview.map((r, i) => <tr key={i}><td className="px-3 py-2">{r.candidate_name}</td><td className="px-3 py-2">{r.company_client}</td><td className="px-3 py-2">{r.interview_date}</td></tr>)}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Details</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {activityLogs.map((l, i) => <tr key={l.id || i}><td className="px-4 py-2.5 text-xs">{l.actor_email || '-'}</td><td className="px-4 py-2.5 text-xs font-semibold">{l.action || '-'}</td><td className="px-4 py-2.5 text-xs">{l.details || ''}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'users' && isSuperAdmin && (
            <div className="space-y-4">
              {false && (
                <form onSubmit={handleCreateUser} className="bg-white p-5 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <UserPlus size={16} className="text-violet-600" /> Create / Invite User
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <input type="email" required value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} placeholder="email@company.com" className="px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
                    <input type="text" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} placeholder="Full name" className="px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
                    <input type="password" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} placeholder="Temp password (optional)" className="px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
                    <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white">
                      <option value="employee">employee</option>
                      <option value="team_admin">team_admin</option>
                      <option value="viewer">viewer</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                  </div>
                  <button type="submit" disabled={creatingUser} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold">
                    {creatingUser ? 'Creating...' : 'Create / Invite User'}
                  </button>
                  {createUserMsg && <p className="text-xs text-emerald-700">{createUserMsg}</p>}
                  {createUserErr && <p className="text-xs text-rose-700">{createUserErr}</p>}
                </form>
              )}

              <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-zinc-100 text-zinc-700"><tr><th className="px-4 py-3">Email</th><th className="px-4 py-3">Role</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">
                    {profilesList.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5">{p.email || p.full_name}</td>
                        <td className="px-4 py-2.5">
                          <select disabled={roleUpdatingId === p.id} value={p.role || 'viewer'} onChange={(e) => handleRoleChange(p.id, e.target.value)} className="px-2.5 py-1 rounded border border-zinc-300 text-xs bg-white">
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

      {/* Pulse AI floating assistant */}
      <button
        type="button"
        onClick={() => setPulseOpen((v) => !v)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-xs font-semibold shadow-xl"
      >
        <Sparkles size={15} /> Pulse AI
      </button>

      {pulseOpen && (
        <div className="fixed bottom-20 right-5 z-40 w-80 bg-white rounded-2xl border border-zinc-200 shadow-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-900">Pulse AI</span>
            <button type="button" onClick={() => setPulseOpen(false)}><X size={15} /></button>
          </div>
          <p className="text-xs text-zinc-700 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">{pulseAnswer}</p>
          <div className="flex gap-2">
            <input
              value={pulseQuery}
              onChange={(e) => setPulseQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runPulseQuery()}
              placeholder="Ask team / today / month..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
            />
            <button type="button" onClick={runPulseQuery} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold">Go</button>
          </div>
        </div>
      )}

      {studentModalOpen && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStudent} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between"><h3 className="text-base font-bold">{studentForm.id ? 'Edit Student' : 'Add Student'}</h3><button type="button" onClick={() => setStudentModalOpen(false)}><X size={18} /></button></div>
            <div className="space-y-3 text-sm">
              <div><label className="block text-xs font-medium mb-1">Student Name *</label><input required value={studentForm.candidate_name} onChange={(e) => setStudentForm({ ...studentForm, candidate_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-medium mb-1">Team</label><select value={studentForm.team} onChange={(e) => setStudentForm({ ...studentForm, team: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white">{TEAM_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
                <div><label className="block text-xs font-medium mb-1">Applying Mode</label><select value={studentForm.applying_mode} onChange={(e) => setStudentForm({ ...studentForm, applying_mode: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white">{MODE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-medium mb-1">Assignment / POC</label><select value={studentForm.poc_name} onChange={(e) => setStudentForm({ ...studentForm, poc_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white"><option value="Pending Assignment">Pending Assignment</option><option value="Student Side Applying">Student Side Applying</option>{pocOptions.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
                <div><label className="block text-xs font-medium mb-1">Status</label><select value={studentForm.active_status} onChange={(e) => setStudentForm({ ...studentForm, active_status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white">{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={studentForm.country} onChange={(e) => setStudentForm({ ...studentForm, country: e.target.value })} placeholder="Country" className="px-3 py-2 rounded-lg border border-zinc-300" />
                <input value={studentForm.domain} onChange={(e) => setStudentForm({ ...studentForm, domain: e.target.value })} placeholder="Domain" className="px-3 py-2 rounded-lg border border-zinc-300" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStudentModalOpen(false)} className="px-4 py-2 rounded-lg border border-zinc-300 text-xs font-medium">Cancel</button>
              <button type="submit" disabled={savingStudent} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold">{savingStudent ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {offerModalStudent && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveOffer} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between"><h3 className="text-base font-bold">Mark Offer — {offerModalStudent.candidate_name}</h3><button type="button" onClick={() => setOfferModalStudent(null)}><X size={18} /></button></div>
            <div className="space-y-3 text-sm">
              <select value={offerForm.status} onChange={(e) => setOfferForm({ ...offerForm, status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white">{OFFER_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
              <input value={offerForm.company_client} onChange={(e) => setOfferForm({ ...offerForm, company_client: e.target.value })} placeholder="Company / Client" className="w-full px-3 py-2 rounded-lg border border-zinc-300" />
              <input value={offerForm.role_title} onChange={(e) => setOfferForm({ ...offerForm, role_title: e.target.value })} placeholder="Role Title" className="w-full px-3 py-2 rounded-lg border border-zinc-300" />
              <textarea rows={2} value={offerForm.notes} onChange={(e) => setOfferForm({ ...offerForm, notes: e.target.value })} placeholder="Notes" className="w-full px-3 py-2 rounded-lg border border-zinc-300" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOfferModalStudent(null)} className="px-4 py-2 rounded-lg border border-zinc-300 text-xs">Cancel</button>
              <button type="submit" disabled={savingOffer} className="px-4 py-2 rounded-lg bg-fuchsia-600 text-white text-xs font-semibold">{savingOffer ? 'Saving...' : 'Save Offer'}</button>
            </div>
          </form>
        </div>
      )}

      {interviewModalOpen && !isViewer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveInterview} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between"><h3 className="text-base font-bold">Add Interview</h3><button type="button" onClick={() => setInterviewModalOpen(false)}><X size={18} /></button></div>
            <input required value={interviewForm.candidate_name} onChange={(e) => setInterviewForm({ ...interviewForm, candidate_name: e.target.value })} placeholder="Student Name" className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
            <input type="date" required value={interviewForm.interview_date} onChange={(e) => setInterviewForm({ ...interviewForm, interview_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
            <input value={interviewForm.company_client} onChange={(e) => setInterviewForm({ ...interviewForm, company_client: e.target.value })} placeholder="Client" className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
            <input value={interviewForm.poc_name} onChange={(e) => setInterviewForm({ ...interviewForm, poc_name: e.target.value })} placeholder="POC" className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm" />
            <select value={interviewForm.status} onChange={(e) => setInterviewForm({ ...interviewForm, status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"><option value="Scheduled">Scheduled</option><option value="Completed">Completed</option><option value="Rescheduled">Rescheduled</option></select>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setInterviewModalOpen(false)} className="px-4 py-2 rounded-lg border border-zinc-300 text-xs">Cancel</button>
              <button type="submit" disabled={savingInterview} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold">{savingInterview ? 'Saving...' : 'Add'}</button>
            </div>
          </form>
        </div>
      )}

      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div><h3 className="text-lg font-bold">{selectedStudent.candidate_name}</h3><p className="text-xs text-zinc-500">{selectedStudent.team} · {selectedStudent.applying_mode} · {selectedStudent.poc_name || 'Pending Assignment'}</p></div>
              <button type="button" onClick={() => setSelectedStudent(null)}><X size={18} /></button>
            </div>
            <div className="text-xs bg-zinc-50 p-3 rounded-lg border border-zinc-200">Status: <strong>{selectedStudent.active_status}</strong> · Remarks: {selectedStudent.reason_remarks || 'None'}</div>
            <div className="flex gap-2">
              {!isViewer && (
                <>
                  <button type="button" onClick={(e) => { const s = selectedStudent; setSelectedStudent(null); openEditStudentModal(s, e); }} className="px-3 py-1.5 rounded-lg border border-zinc-300 text-xs font-medium">Edit</button>
                  <button type="button" onClick={(e) => { const s = selectedStudent; setSelectedStudent(null); openOfferModal(s, e); }} className="px-3 py-1.5 rounded-lg bg-fuchsia-600 text-white text-xs font-medium">Mark Offer</button>
                  <button type="button" onClick={() => { const s = selectedStudent; setSelectedStudent(null); openInterviewModal(s); }} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium">+ Interview</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
