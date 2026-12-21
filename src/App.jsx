import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

function App() {
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function fetchCandidates() {
      const { data, error } = await supabase
        .from('candidates')
        .select('*')
        .order('id', { ascending: true })

      if (error) {
        setError(error.message)
      } else {
        setCandidates(data || [])
      }
      setLoading(false)
    }
    fetchCandidates()
  }, [])

  if (loading) return <div style={{ padding: 20 }}>Loading candidates...</div>
  if (error) return <div style={{ padding: 20, color: 'red' }}>Error: {error}</div>

  return (
    <div style={{ padding: 20, fontFamily: 'sans-serif' }}>
      <h1>US Candidates Tracker ({candidates.length})</h1>
      <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {candidates.map((c) => (
            <tr key={c.id}>
              <td>{c.id}</td>
              <td>{c.name || c.full_name || '-'}</td>
              <td>{c.status || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default App
