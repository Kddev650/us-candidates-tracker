import React, { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export default function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [candidates, setCandidates] = useState([])
  const [tab, setTab] = useState('summary')
  const [search, setSearch] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    supabase
      .from('candidates')
      .select('*')
      .order('s_no', { ascending: true })
      .then(({ data, error }) => {
        if (error) setMsg(error.message)
        else setCandidates(data || [])
      })
  }, [session])

  async function handleLogin(e) {
    e.preventDefault()
    setMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setMsg(error.message)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setCandidates([])
  }

  if (!session) {
    return (
      <div style={{ maxWidth: 380, margin: '80px auto', fontFamily: 'sans-serif' }}>
        <h2>US Candidates Tracker</h2>
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit">Sign In</button>
        </form>
        {msg && <p style={{ color: 'crimson' }}>{msg}</p>}
      </div>
    )
  }

  const activeCount = candidates.filter((c) => c.active_status === 'Active').length
  const inactiveCount = candidates.length - activeCount
  const filtered = candidates.filter((c) =>
    `${c.candidate_name} ${c.team} ${c.poc_name} ${c.applying_employee}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  return (
    <div style={{ padding: 20, fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>US Candidates Tracker</h2>
        <div>
          <span style={{ marginRight: 12 }}>{session.user.email}</span>
          <button onClick={handleLogout}>Logout</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        <button onClick={() => setTab('summary')}>Summary</button>
        <button onClick={() => setTab('candidates')}>Candidates ({candidates.length})</button>
      </div>

      {msg && <p style={{ color: 'crimson' }}>{msg}</p>}

      {tab === 'summary' && (
        <div style={{ display: 'flex', gap: 16 }}>
          <div>Total: <b>{candidates.length}</b></div>
          <div>Active: <b>{activeCount}</b></div>
          <div>Inactive: <b>{inactiveCount}</b></div>
        </div>
      )}

      {tab === 'candidates' && (
        <>
          <input
            placeholder="Search name, team, POC..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 10, padding: 6, width: 280 }}
          />
          <table border="1" cellPadding="6" cellSpacing="0" width="100%">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Team</th>
                <th>Mode</th>
                <th>Employee</th>
                <th>POC</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>{c.s_no}</td>
                  <td>{c.candidate_name}</td>
                  <td>{c.team}</td>
                  <td>{c.applying_mode}</td>
                  <td>{c.applying_employee}</td>
                  <td>{c.poc_name}</td>
                  <td>{c.active_status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
