import React, { useEffect, useState, useMemo } from 'react'
import { supabase } from './supabaseClient'

const S = {
  page: { fontFamily: 'system-ui, -apple-system, sans-serif', background: '#f1f5f9', minHeight: '100vh', color: '#0f172a' },
  header: { background: '#0f172a', color: '#fff', padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  nav: { background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0 24px', display: 'flex', gap: 8, overflowX: 'auto' },
  tab: (active) => ({ padding: '12px 16px', border: 'none', borderBottom: active ? '3px solid #2563eb' : '3px solid transparent', background: 'none', color: active ? '#2563eb' : '#475569', fontWeight: active ? 700 : 500, cursor: 'pointer', whiteSpace: 'nowrap' }),
  main: { padding: '24px', maxWidth: 1400, margin: '0 auto' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 },
  card: { background: '#fff', borderRadius: 10, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #e2e8f0' },
  kpiLabel: { fontSize: 13, color: '#64748b', fontWeight: 600, marginBottom: 6 },
  kpiVal: { fontSize: 28, fontWeight: 800, color: '#0f172a' },
  tableWrap: { background: '#fff', borderRadius: 10, overflowX: 'auto', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { background: '#f8fafc', padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' },
  td: { padding: '10px 12px', borderBottom: '1px solid #f1f5f9' },
  btn: (bg = '#2563eb', color = '#fff') => ({ background: bg, color, border: 'none', borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }),
  input: { padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 },
  badge: (bg, color) => ({ display: 'inline-block', padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: bg, color }),
}

export default function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tab, setTab] = useState('summary')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  const [candidates, setCandidates] = useState([])
  const [interviews, setInterviews] = useState([])
  const [offers, setOffers] = useState([])
  const [history, setHistory] = useState([])
  const [logs, setLogs] = useState([])
  const [profiles, setProfiles] = useState([])

  const [search, setSearch] = useState('')
  const [teamFilter, setTeamFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  // Password setup (for invited users / recovery links)
  const [showSetPassword, setShowSetPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [pwMsg, setPwMsg] = useState('')

  // Manage Team / Invite State
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState('employee')
  const [inviting, setInviting] = useState(false)

  // WhatsApp Parser State
  const [waText, setWaText] = useState('')
  const [waDate, setWaDate] = useState(new Date().toISOString().slice(0, 10))
  const [parsedPreview, setParsedPreview] = useState(null)

  // Offer Form State
  const [showOfferForm, setShowOfferForm] = useState(false)
  const [newOffer, setNewOffer] = useState({ candidate_name: '', company_name: '', role_client: '', offer_date: new Date().toISOString().slice(0, 10), incentive_amount: 0, offer_status: 'Offer Received', remarks: '' })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') {
        setShowSetPassword(true)
      }
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  async function loadAllData() {
    setLoading(true)
    const [cRes, iRes, oRes, hRes, lRes, pRes] = await Promise.all([
      supabase.from('candidates').select('*').order('s_no', { ascending: true }),
      supabase.from('interviews').select('*').order('interview_date', { ascending: false }),
      supabase.from('offers').select('*').order('offer_date', { ascending: false }),
      supabase.from('inactive_history').select('*').order('changed_at', { ascending: false }),
      supabase.from('activity_logs').select('*').order('performed_at', { ascending: false }).limit(100),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    ])
    if (cRes.error) setMsg(cRes.error.message)
    else setCandidates(cRes.data || [])
    if (!iRes.error) setInterviews(iRes.data || [])
    if (!oRes.error) setOffers(oRes.data || [])
    if (!hRes.error) setHistory(hRes.data || [])
    if (!lRes.error) setLogs(lRes.data || [])
    if (!pRes.error) setProfiles(pRes.data || [])
    setLoading(false)
  }

  useEffect(() => {
    if (session) loadAllData()
  }, [session])

  const currentProfile = useMemo(() => {
    if (!session) return null
    return profiles.find(p => p.id === session.user.id || (p.email && p.email.toLowerCase() === session.user.email.toLowerCase())) || null
  }, [profiles, session])

  const isSuperAdmin = currentProfile?.role === 'super_admin'

  async function handleLogin(e) {
    e.preventDefault()
    setMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setMsg(error.message)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setCandidates([])
    setProfiles([])
    setShowSetPassword(false)
  }

  async function handleSetNewPassword(e) {
    e.preventDefault()
    setPwMsg('')
    if (newPassword.length < 6) return setPwMsg('Password must be at least 6 characters')
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) return setPwMsg('Error: ' + error.message)
    alert('Password updated successfully!')
    setNewPassword('')
    setShowSetPassword(false)
  }

  async function handleInviteUser(e) {
    e.preventDefault()
    if (!inviteEmail) return
    setInviting(true)
    const { data, error } = await supabase.functions.invoke('invite-user', {
      body: { email: inviteEmail.trim(), full_name: inviteName.trim(), role: inviteRole },
    })
    setInviting(false)
    if (error) return alert('Invite failed: ' + error.message)
    if (data?.error) return alert('Invite error: ' + data.error)
    alert(`Invitation sent to ${inviteEmail}!`)
    setInviteEmail('')
    setInviteName('')
    setInviteRole('employee')
    loadAllData()
  }

  async function updateUserRole(p, newRole) {
    const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', p.id)
    if (error) return alert('Error: ' + error.message)
    loadAllData()
  }

  async function toggleUserActive(p) {
    const { error } = await supabase.from('profiles').update({ is_active: !p.is_active }).eq('id', p.id)
    if (error) return alert('Error: ' + error.message)
    loadAllData()
  }

  async function toggleStatus(c) {
    const newStatus = c.active_status === 'Active' ? 'Inactive' : 'Active'
    const reason = prompt(`Reason for marking ${c.candidate_name} as ${newStatus}:`) || ''
    const { error } = await supabase.from('candidates').update({ active_status: newStatus, reason_remarks: reason, updated_at: new Date().toISOString(), updated_by: session.user.email }).eq('id', c.id)
    if (error) return alert('Error: ' + error.message)
    await supabase.from('inactive_history').insert({ candidate_id: c.id, candidate_name: c.candidate_name, old_status: c.active_status, new_status: newStatus, reason, team: c.team, applying_employee: c.applying_employee, poc_name: c.poc_name, changed_by: session.user.email })
    await supabase.from('activity_logs').insert({ action_type: 'STATUS_CHANGE', entity_type: 'candidate', entity_name: c.candidate_name, old_value: c.active_status, new_value: `${newStatus} (${reason})`, performed_by: session.user.email })
    loadAllData()
  }

  function parseWhatsApp() {
    const lines = waText.split('\n').map(l => l.trim()).filter(l => /^\d+\./.test(l))
    let skipped = 0
    const usCalls = []
    const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim()
    lines.forEach((line) => {
      if (/\(uk\)|\(ireland\)|-\s*uk\s*-/i.test(line)) { skipped++; return }
      const cleanLine = line.replace(/^\d+\.\s*/, '')
      const parts = cleanLine.split(/\s*[–—-]\s*/)
      const rawName = (parts[0] || '').trim()
      const nRaw = normalize(rawName)
      const tokens = nRaw.split(' ').filter(t => t.length > 2)
      let match = candidates.find(c => normalize(c.candidate_name) === nRaw)
      if (!match && tokens.length > 0) {
        match = candidates.find(c => { const nc = normalize(c.candidate_name); return tokens.every(t => nc.includes(t)) })
      }
      if (!match && tokens.length >= 2) {
        match = candidates.find(c => { const nc = normalize(c.candidate_name); return tokens.filter(t => nc.includes(t)).length >= 2 })
      }
      const isRescheduled = /reschedul/i.test(line)
      const isOfferRound = /offer\s*round/i.test(line)
      const isWaiting = /waiting\s*for\s*invite/i.test(line)
      const timeMatch = line.match(/\d{1,2}:\d{2}\s*(?:AM|PM)\s*IST/i)
      const roundMatch = line.match(/\(([^)]*round[^)]*)\)/i)
      usCalls.push({
        candidate_id: match?.id || null,
        candidate_name: match ? match.candidate_name : rawName,
        poc_name: match ? match.poc_name : 'Unassigned',
        team: match ? match.team : 'Unknown',
        applying_mode: match ? match.applying_mode : '',
        applying_employee: match ? match.applying_employee : '',
        interview_date: waDate,
        interview_time: timeMatch ? timeMatch[0] : (isWaiting ? 'Waiting for Invite' : ''),
        company_client: parts.slice(2, 4).join(' - ').slice(0, 80),
        round_name: roundMatch ? roundMatch[1] : '1st Round',
        status: isWaiting ? 'Waiting for Invite' : (isRescheduled ? 'Rescheduled' : 'Scheduled'),
        is_rescheduled: isRescheduled,
        is_offer_round: isOfferRound,
        matched: !!match,
        raw: cleanLine
      })
    })
    setParsedPreview({ total: lines.length, skipped, usCalls })
  }

  async function saveParsedCalls() {
    if (!parsedPreview || parsedPreview.usCalls.length === 0) return
    const payload = parsedPreview.usCalls.map(({ matched, raw, ...rest }) => ({ ...rest, source: 'official_whatsapp', verification_status: 'Verified', tally_status: 'Verified', logged_by: session.user.email }))
    const { error } = await supabase.from('interviews').insert(payload)
    if (error) return alert('Save error: ' + error.message)
    await supabase.from('activity_logs').insert({ action_type: 'WA_IMPORT', entity_type: 'interviews', entity_name: `${payload.length} US Calls (${waDate})`, old_value: '', new_value: `Skipped ${parsedPreview.skipped} non-US`, performed_by: session.user.email })
    alert(`Saved ${payload.length} US interviews!`)
    setWaText('')
    setParsedPreview(null)
    loadAllData()
  }

  async function handleAddOffer(e) {
    e.preventDefault()
    const match = candidates.find(c => c.candidate_name.toLowerCase() === newOffer.candidate_name.toLowerCase())
    const { error } = await supabase.from('offers').insert({ ...newOffer, candidate_id: match?.id || null, poc_name: match?.poc_name || 'Unassigned', team: match?.team || '', applying_mode: match?.applying_mode || '', applying_employee: match?.applying_employee || '', created_by: session.user.email })
    if (error) return alert('Error: ' + error.message)
    setShowOfferForm(false)
    setNewOffer({ candidate_name: '', company_name: '', role_client: '', offer_date: new Date().toISOString().slice(0, 10), incentive_amount: 0, offer_status: 'Offer Received', remarks: '' })
    loadAllData()
  }

  const stats = useMemo(() => {
    const active = candidates.filter(c => c.active_status === 'Active')
    const byTeam = {}
    const byMode = {}
    const byPoc = {}
    candidates.forEach(c => {
      byTeam[c.team] = (byTeam[c.team] || 0) + 1
      byMode[c.applying_mode] = (byMode[c.applying_mode] || 0) + 1
      const p = c.poc_name || 'Unassigned'
      if (!byPoc[p]) byPoc[p] = { poc: p, total: 0, active: 0, interviews: 0, offers: 0 }
      byPoc[p].total++
      if (c.active_status === 'Active') byPoc[p].active++
    })
    interviews.forEach(i => {
      const p = i.poc_name || 'Unassigned'
      if (!byPoc[p]) byPoc[p] = { poc: p, total: 0, active: 0, interviews: 0, offers: 0 }
      byPoc[p].interviews++
    })
    offers.forEach(o => {
      const p = o.poc_name || 'Unassigned'
      if (!byPoc[p]) byPoc[p] = { poc: p, total: 0, active: 0, interviews: 0, offers: 0 }
      byPoc[p].offers++
    })
    return {
      total: candidates.length,
      active: active.length,
      inactive: candidates.length - active.length,
      byTeam, byMode,
      pocList: Object.values(byPoc).sort((a, b) => b.active - a.active),
      offerCount: offers.length,
      interviewCount: interviews.length,
    }
  }, [candidates, interviews, offers])

  const filteredCandidates = candidates.filter(c => {
    if (teamFilter !== 'All' && c.team !== teamFilter) return false
    if (statusFilter !== 'All' && c.active_status !== statusFilter) return false
    return `${c.candidate_name} ${c.team} ${c.poc_name} ${c.applying_employee}`.toLowerCase().includes(search.toLowerCase())
  })

  if (!session) {
    return (
      <div style={{ ...S.page, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ ...S.card, width: 380, padding: 32 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>US Candidates Tracker</h2>
          <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: 13 }}>Sign in with your authorized team account</p>
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input style={S.input} placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} required />
            <input style={S.input} type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
            <button style={{ ...S.btn('#2563eb'), padding: 10 }} type="submit">Sign In</button>
          </form>
          {msg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 12 }}>{msg}</p>}
        </div>
      </div>
    )
  }

  const navItems = [
    ['summary', '📊 Summary'],
    ['candidates', `👥 Candidates (${candidates.length})`],
    ['poc', `🧑‍💼 POC Tracking (${stats.pocList.length})`],
    ['interviews', `📞 Interviews & WA Parser (${interviews.length})`],
    ['offers', `🎉 Offers (${offers.length})`],
    ['logs', '📜 Activity & History'],
  ]
  if (isSuperAdmin) navItems.push(['team', `⚙️ Manage Team (${profiles.length})`])

  return (
    <div style={S.page}>
      <header style={S.header}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>US Candidates Tracker</div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>Master Monitoring Portal · {stats.total} Candidates</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button style={S.btn('#1e293b')} onClick={() => setShowSetPassword(!showSetPassword)}>Set Password</button>
          <span style={{ fontSize: 13, color: '#cbd5e1' }}>{session.user.email}</span>
          <button style={S.btn('#334155')} onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <nav style={S.nav}>
        {navItems.map(([k, label]) => (
          <button key={k} style={S.tab(tab === k)} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>

      <main style={S.main}>
        {showSetPassword && (
          <form onSubmit={handleSetNewPassword} style={{ ...S.card, marginBottom: 20, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#eff6ff', borderColor: '#bfdbfe' }}>
            <b style={{ fontSize: 13 }}>Set Your New Password:</b>
            <input style={S.input} type="password" placeholder="Min 6 characters" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
            <button style={S.btn('#2563eb')} type="submit">Save Password</button>
            <button style={S.btn('#cbd5e1', '#0f172a')} type="button" onClick={() => setShowSetPassword(false)}>Close</button>
            {pwMsg && <span style={{ color: '#dc2626', fontSize: 12 }}>{pwMsg}</span>}
          </form>
        )}

        {msg && <div style={{ ...S.card, background: '#fef2f2', color: '#b91c1c', marginBottom: 16 }}>{msg}</div>}
        {loading && <div style={{ marginBottom: 16, color: '#475569' }}>Loading live data...</div>}

        {tab === 'summary' && (
          <>
            <div style={S.grid}>
              <div style={S.card}><div style={S.kpiLabel}>Total Candidates</div><div style={S.kpiVal}>{stats.total}</div></div>
              <div style={S.card}><div style={S.kpiLabel}>Active</div><div style={{ ...S.kpiVal, color: '#16a34a' }}>{stats.active}</div></div>
              <div style={S.card}><div style={S.kpiLabel}>Inactive</div><div style={{ ...S.kpiVal, color: '#dc2626' }}>{stats.inactive}</div></div>
              <div style={S.card}><div style={S.kpiLabel}>Logged Interviews</div><div style={{ ...S.kpiVal, color: '#2563eb' }}>{stats.interviewCount}</div></div>
              <div style={S.card}><div style={S.kpiLabel}>Offers</div><div style={{ ...S.kpiVal, color: '#9333ea' }}>{stats.offerCount}</div></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
              <div style={S.card}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Team Split</h3>
                {Object.entries(stats.byTeam).map(([t, cnt]) => (
                  <div key={t} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span>{t}</span><b>{cnt}</b>
                  </div>
                ))}
              </div>
              <div style={S.card}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Applying Mode Split</h3>
                {Object.entries(stats.byMode).map(([m, cnt]) => (
                  <div key={m} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span>{m}</span><b>{cnt}</b>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'candidates' && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <input style={{ ...S.input, width: 280 }} placeholder="Search name, team, employee, POC..." value={search} onChange={e => setSearch(e.target.value)} />
              <select style={S.input} value={teamFilter} onChange={e => setTeamFilter(e.target.value)}>
                <option value="All">All Teams</option>
                {Object.keys(stats.byTeam).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <select style={S.input} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div style={S.tableWrap}>
              <table style={S.table}>
                <thead>
                  <tr>
                    <th style={S.th}>#</th><th style={S.th}>Candidate Name</th><th style={S.th}>Team</th>
                    <th style={S.th}>Mode</th><th style={S.th}>Applying Employee</th><th style={S.th}>POC</th>
                    <th style={S.th}>Status</th><th style={S.th}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCandidates.map(c => (
                    <tr key={c.id}>
                      <td style={S.td}>{c.s_no}</td>
                      <td style={{ ...S.td, fontWeight: 600 }}>{c.candidate_name}</td>
                      <td style={S.td}>{c.team}</td>
                      <td style={S.td}>{c.applying_mode}</td>
                      <td style={S.td}>{c.applying_employee}</td>
                      <td style={S.td}>{c.poc_name}</td>
                      <td style={S.td}>
                        <span style={S.badge(c.active_status === 'Active' ? '#dcfce7' : '#fee2e2', c.active_status === 'Active' ? '#166534' : '#991b1b')}>{c.active_status}</span>
                      </td>
                      <td style={S.td}>
                        <button style={S.btn(c.active_status === 'Active' ? '#f1f5f9' : '#dcfce7', '#0f172a')} onClick={() => toggleStatus(c)}>
                          {c.active_status === 'Active' ? 'Mark Inactive' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'poc' && (
          <div style={S.tableWrap}>
            <table style={S.table}>
              <thead>
                <tr>
                  <th style={S.th}>POC Name</th><th style={S.th}>Total Candidates</th>
                  <th style={S.th}>Active</th><th style={S.th}>Interviews</th><th style={S.th}>Offers</th>
                </tr>
              </thead>
              <tbody>
                {stats.pocList.map(p => (
                  <tr key={p.poc}>
                    <td style={{ ...S.td, fontWeight: 700 }}>{p.poc}</td>
                    <td style={S.td}>{p.total}</td>
                    <td style={S.td}>{p.active}</td>
                    <td style={S.td}>{p.interviews}</td>
                    <td style={S.td}>{p.offers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'interviews' && (
          <>
            <div style={{ ...S.card, marginBottom: 20 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>⚡ 1-Click Daily WhatsApp Calls Auto-Parser</h3>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: '#64748b' }}>Paste your daily WhatsApp calls list. UK/Ireland calls are automatically skipped, and US candidates match against your 436 Master + POC data.</p>
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <input type="date" style={S.input} value={waDate} onChange={e => setWaDate(e.target.value)} />
                <button style={S.btn('#2563eb')} onClick={parseWhatsApp}>Auto-Sort & Preview</button>
                {parsedPreview && <button style={S.btn('#16a34a')} onClick={saveParsedCalls}>Save {parsedPreview.usCalls.length} US Calls to DB</button>}
              </div>
              <textarea style={{ ...S.input, width: '100%', height: 110, boxSizing: 'border-box' }} placeholder="Paste WhatsApp Calls for tomorrow message here..." value={waText} onChange={e => setWaText(e.target.value)} />
              {parsedPreview && (
                <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Total Lines: {parsedPreview.total} | Auto-Skipped (UK/Ireland): {parsedPreview.skipped} | US Active: {parsedPreview.usCalls.length}</div>
                  <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                    {parsedPreview.usCalls.map((u, idx) => (
                      <div key={idx} style={{ fontSize: 12, padding: '6px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={S.badge(u.matched ? '#dcfce7' : '#fef3c7', u.matched ? '#166534' : '#92400e')}>{u.matched ? 'MATCHED' : 'UNMATCHED'}</span>
                        <b>{u.candidate_name}</b> ({u.poc_name}) — {u.interview_time} — {u.round_name}
                        {u.is_offer_round && <span style={S.badge('#f3e8ff', '#6b21a8')}>OFFER ROUND</span>}
                        {u.is_rescheduled && <span style={S.badge('#dbeafe', '#1e40af')}>RESCHEDULED</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div style={S.tableWrap}>
              <table style={S.table}>
                <thead>
                  <tr>
                    <th style={S.th}>Date</th><th style={S.th}>Time</th><th style={S.th}>Candidate</th>
                    <th style={S.th}>POC</th><th style={S.th}>Team</th><th style={S.th}>Round</th><th style={S.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {interviews.map(i => (
                    <tr key={i.id}>
                      <td style={S.td}>{i.interview_date}</td>
                      <td style={S.td}>{i.interview_time}</td>
                      <td style={{ ...S.td, fontWeight: 600 }}>{i.candidate_name} {i.is_offer_round && <span style={S.badge('#f3e8ff', '#6b21a8')}>OFFER</span>}</td>
                      <td style={S.td}>{i.poc_name}</td>
                      <td style={S.td}>{i.team}</td>
                      <td style={S.td}>{i.round_name}</td>
                      <td style={S.td}><span style={S.badge('#dbeafe', '#1e40af')}>{i.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'offers' && (
          <>
            <div style={{ marginBottom: 14 }}>
              <button style={S.btn('#16a34a')} onClick={() => setShowOfferForm(!showOfferForm)}>+ Add Offer</button>
            </div>
            {showOfferForm && (
              <form onSubmit={handleAddOffer} style={{ ...S.card, marginBottom: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <input style={S.input} placeholder="Candidate Name" value={newOffer.candidate_name} onChange={e => setNewOffer({ ...newOffer, candidate_name: e.target.value })} required />
                <input style={S.input} placeholder="Company Name" value={newOffer.company_name} onChange={e => setNewOffer({ ...newOffer, company_name: e.target.value })} />
                <input style={S.input} placeholder="Role / Client" value={newOffer.role_client} onChange={e => setNewOffer({ ...newOffer, role_client: e.target.value })} />
                <input style={S.input} type="date" value={newOffer.offer_date} onChange={e => setNewOffer({ ...newOffer, offer_date: e.target.value })} />
                <input style={S.input} type="number" placeholder="Incentive ₹" value={newOffer.incentive_amount} onChange={e => setNewOffer({ ...newOffer, incentive_amount: e.target.value })} />
                <button style={S.btn('#2563eb')} type="submit">Save Offer</button>
              </form>
            )}
            <div style={S.tableWrap}>
              <table style={S.table}>
                <thead>
                  <tr>
                    <th style={S.th}>Date</th><th style={S.th}>Candidate</th><th style={S.th}>POC</th>
                    <th style={S.th}>Company</th><th style={S.th}>Status</th><th style={S.th}>Incentive</th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map(o => (
                    <tr key={o.id}>
                      <td style={S.td}>{o.offer_date}</td>
                      <td style={{ ...S.td, fontWeight: 700 }}>{o.candidate_name}</td>
                      <td style={S.td}>{o.poc_name}</td>
                      <td style={S.td}>{o.company_name || '-'}</td>
                      <td style={S.td}><span style={S.badge('#dcfce7', '#166534')}>{o.offer_status}</span></td>
                      <td style={S.td}>₹{o.incentive_amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'logs' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <div style={S.tableWrap}>
              <h3 style={{ padding: '12px 16px', margin: 0, fontSize: 15, borderBottom: '1px solid #e2e8f0' }}>Inactive Status History</h3>
              <table style={S.table}>
                <thead><tr><th style={S.th}>Date</th><th style={S.th}>Candidate</th><th style={S.th}>Change</th><th style={S.th}>Reason</th><th style={S.th}>By</th></tr></thead>
                <tbody>
                  {history.map(h => (
                    <tr key={h.id}>
                      <td style={S.td}>{new Date(h.changed_at).toLocaleString()}</td>
                      <td style={S.td}>{h.candidate_name}</td>
                      <td style={S.td}>{h.old_status} → {h.new_status}</td>
                      <td style={S.td}>{h.reason}</td>
                      <td style={S.td}>{h.changed_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={S.tableWrap}>
              <h3 style={{ padding: '12px 16px', margin: 0, fontSize: 15, borderBottom: '1px solid #e2e8f0' }}>Activity Logs</h3>
              <table style={S.table}>
                <thead><tr><th style={S.th}>Time</th><th style={S.th}>Action</th><th style={S.th}>Entity</th><th style={S.th}>Details</th><th style={S.th}>By</th></tr></thead>
                <tbody>
                  {logs.map(l => (
                    <tr key={l.id}>
                      <td style={S.td}>{new Date(l.performed_at).toLocaleString()}</td>
                      <td style={S.td}><span style={S.badge('#e2e8f0', '#334155')}>{l.action_type}</span></td>
                      <td style={S.td}>{l.entity_name}</td>
                      <td style={S.td}>{l.new_value}</td>
                      <td style={S.td}>{l.performed_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'team' && isSuperAdmin && (
          <div style={{ display: 'grid', gap: 20 }}>
            <form onSubmit={handleInviteUser} style={{ ...S.card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Email ID *</div>
                <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} type="email" placeholder="member@company.com" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} required />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Full Name</div>
                <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} placeholder="Name" value={inviteName} onChange={e => setInviteName(e.target.value)} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Role</div>
                <select style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
                  <option value="employee">employee</option>
                  <option value="team_admin">team_admin</option>
                  <option value="viewer">viewer</option>
                  <option value="super_admin">super_admin</option>
                </select>
              </div>
              <button style={{ ...S.btn('#16a34a'), padding: '9px 16px' }} type="submit" disabled={inviting}>
                {inviting ? 'Sending...' : '📧 Send Invite Link'}
              </button>
            </form>

            <div style={S.tableWrap}>
              <h3 style={{ padding: '12px 16px', margin: 0, fontSize: 15, borderBottom: '1px solid #e2e8f0' }}>Team Members ({profiles.length})</h3>
              <table style={S.table}>
                <thead>
                  <tr>
                    <th style={S.th}>Name</th><th style={S.th}>Email</th><th style={S.th}>Role</th>
                    <th style={S.th}>Status</th><th style={S.th}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map(p => (
                    <tr key={p.id}>
                      <td style={{ ...S.td, fontWeight: 600 }}>{p.full_name || '-'}</td>
                      <td style={S.td}>{p.email}</td>
                      <td style={S.td}>
                        <select style={S.input} value={p.role} onChange={e => updateUserRole(p, e.target.value)}>
                          <option value="super_admin">super_admin</option>
                          <option value="team_admin">team_admin</option>
                          <option value="employee">employee</option>
                          <option value="viewer">viewer</option>
                        </select>
                      </td>
                      <td style={S.td}>
                        <span style={S.badge(p.is_active ? '#dcfce7' : '#fee2e2', p.is_active ? '#166534' : '#991b1b')}>
                          {p.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td style={S.td}>
                        <button style={S.btn(p.is_active ? '#fee2e2' : '#dcfce7', p.is_active ? '#991b1b' : '#166534')} onClick={() => toggleUserActive(p)}>
                          {p.is_active ? 'Disable' : 'Enable'}
                        </button>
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
  )
}
