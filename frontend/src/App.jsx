import { useEffect, useRef, useState } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const MAX_MB = 12

const LEVEL_COLORS = { Light: '#2e8b57', Moderate: '#b97c00', Congested: '#d64541' }
const LEVEL_TEXT = {
  Light: 'Few vehicles on the road. Traffic should be flowing freely.',
  Moderate: 'A fair number of vehicles. Traffic is building up.',
  Congested: 'The road is crowded with vehicles.',
}
const VEHICLE_LABELS = {
  car: 'Cars',
  motorcycle: 'Motorcycles',
  bicycle: 'Bicycles',
  bus: 'Buses',
  truck: 'Trucks',
}
const LAYER_DEFS = [
  { key: 'vehicles', label: 'Vehicles', color: '#2fbf71' },
  { key: 'people', label: 'People', color: '#2f9be0' },
  { key: 'alerts', label: 'Next to a vehicle', color: '#e0402f' },
]

// small cars for the hero road: colour, animation delay, animation duration
const LANE_A = [
  { c: 'yellow', d: '-2s', t: '16s' },
  { c: 'white', d: '-8s', t: '16s' },
  { c: 'slate', d: '-13s', t: '16s' },
]
const LANE_B = [
  { c: 'sky', d: '-4s', t: '20s' },
  { c: 'white', d: '-11s', t: '20s' },
  { c: 'yellow', d: '-17s', t: '20s' },
]

/* ---------- server status ---------- */

function useServerStatus() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let alive = true
    let first = true

    const ping = async () => {
      const ctrl = new AbortController()
      // the first ping waits longer, because a sleeping server needs time to wake up
      const timer = setTimeout(() => ctrl.abort(), first ? 60000 : 8000)
      try {
        const res = await fetch(`${API_URL}/health`, { signal: ctrl.signal })
        if (alive) setStatus(res.ok ? 'online' : 'offline')
      } catch {
        if (alive) setStatus('offline')
      }
      clearTimeout(timer)
      first = false
    }

    ping()
    const id = setInterval(ping, 20000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  return status
}

/* ---------- page pieces ---------- */

function Nav({ status }) {
  const label = { checking: 'Connecting…', online: 'Server online', offline: 'Server offline' }[status]
  return (
    <header className="nav">
      <div className="nav-inner">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M8 21 L11 3 M16 21 L13 3" />
              <path d="M12 6v3 M12 11v3 M12 16v3" />
            </svg>
          </span>
          RoadSense
        </a>
        <span className={`status status-${status}`}>
          <span className="status-dot" />
          {label}
        </span>
      </div>
    </header>
  )
}

function RoadStrip() {
  return (
    <div className="road-wrap" aria-hidden="true">
      <div className="road">
        <div className="lane lane-a">
          {LANE_A.map((car, i) => (
            <span key={i} className={`car car-${car.c}`} style={{ '--delay': car.d, '--dur': car.t }} />
          ))}
        </div>
        <div className="road-divider" />
        <div className="lane lane-b">
          {LANE_B.map((car, i) => (
            <span key={i} className={`car car-${car.c}`} style={{ '--delay': car.d, '--dur': car.t }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Hero() {
  return (
    <>
      <section className="hero" id="top">
        <h1>
          Read the <span className="hl">road</span> at a glance.
        </h1>
        <p>
          Upload a photo of a road. RoadSense counts the vehicles, rates how crowded it is, and
          shows which people are standing right next to traffic.
        </p>
      </section>
      <RoadStrip />
    </>
  )
}

function TrafficSignal({ level }) {
  const lights = [
    { name: 'Congested', color: '#d64541' },
    { name: 'Moderate', color: '#e0a100' },
    { name: 'Light', color: '#2e8b57' },
  ]
  return (
    <div className="signal" role="img" aria-label={`Traffic signal showing ${level}`}>
      {lights.map((l) => (
        <span
          key={l.name}
          className={`lamp ${l.name === level ? 'lit' : ''}`}
          style={{ '--lamp': l.color }}
        />
      ))}
    </div>
  )
}

function AnnotatedImage({ src, result, layers }) {
  const w = result.image_width
  const h = result.image_height

  const rect = (box, key, cls) => (
    <rect
      key={key}
      className={`box ${cls}`}
      x={box[0]}
      y={box[1]}
      width={box[2] - box[0]}
      height={box[3] - box[1]}
      vectorEffect="non-scaling-stroke"
    />
  )

  return (
    <div className="annotated">
      <img src={src} alt="Uploaded road" />
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        {layers.vehicles && result.vehicles.map((v, i) => rect(v.box, `v${i}`, 'box-vehicle'))}
        {layers.people && result.people.map((p, i) => rect(p.box, `p${i}`, 'box-person'))}
        {layers.alerts &&
          result.pedestrian_alerts.map((a, i) => rect(a.person_box, `a${i}`, 'box-alert'))}
      </svg>
    </div>
  )
}

function LevelScale({ score, thresholds }) {
  const { light_max, moderate_max } = thresholds
  const max = moderate_max * 1.5
  const pct = (v) => Math.min(v / max, 1) * 100

  const segs = [
    { name: 'Light', width: pct(light_max), text: `Up to ${light_max}` },
    { name: 'Moderate', width: pct(moderate_max) - pct(light_max), text: `Up to ${moderate_max}` },
    { name: 'Congested', width: 100 - pct(moderate_max), text: `Above ${moderate_max}` },
  ]

  return (
    <div className="scale">
      <div className="scale-bar">
        <div className="scale-track">
          {segs.map((s) => (
            <span key={s.name} className="scale-seg" style={{ width: `${s.width}%`, background: LEVEL_COLORS[s.name] }} />
          ))}
        </div>
        <span className="scale-marker" style={{ left: `${pct(score)}%` }} />
      </div>
      <div className="scale-labels">
        {segs.map((s) => (
          <span key={s.name} style={{ width: `${s.width}%` }}>
            <strong>{s.name}</strong>
            <em>{s.text}</em>
          </span>
        ))}
      </div>
      <p className="scale-note">
        Score = vehicles counted by size: bicycle or motorcycle 0.5, car 1, bus or truck 3.
      </p>
    </div>
  )
}

function ResultView({ src, result, layers, setLayers }) {
  const color = LEVEL_COLORS[result.level]
  const types = Object.entries(result.vehicle_counts).sort((a, b) => b[1] - a[1])
  const alerts = result.pedestrian_alerts.length

  return (
    <div className="result">
      <div className="result-image">
        <AnnotatedImage src={src} result={result} layers={layers} />
        <div className="layers">
          {LAYER_DEFS.map((l) => (
            <button
              key={l.key}
              type="button"
              className={`layer-btn ${layers[l.key] ? 'on' : ''}`}
              aria-pressed={layers[l.key]}
              onClick={() => setLayers({ ...layers, [l.key]: !layers[l.key] })}
            >
              <span className="layer-dot" style={{ background: l.color }} />
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="result-panel">
        <div className="card level-card">
          <span className="card-label">Traffic density</span>
          <div className="level-row">
            <TrafficSignal level={result.level} />
            <div>
              <div className="level" style={{ color }}>{result.level}</div>
              <div className="score">
                Score <strong>{result.weighted_score}</strong>
              </div>
            </div>
          </div>
          <p className="level-text">{LEVEL_TEXT[result.level]}</p>
          <LevelScale score={result.weighted_score} thresholds={result.thresholds} />
        </div>

        <div className="tiles">
          <div className="tile">
            <strong>{result.vehicle_total}</strong>
            <span>Vehicles</span>
          </div>
          <div className="tile">
            <strong>{result.people_on_foot}</strong>
            <span>People on foot</span>
          </div>
          <div className={`tile ${alerts > 0 ? 'tile-alert' : ''}`}>
            <strong>{alerts}</strong>
            <span>Next to a vehicle</span>
          </div>
        </div>

        <div className="card">
          <span className="card-label">Vehicles by type</span>
          {types.length === 0 ? (
            <p className="muted">No vehicles found in this photo.</p>
          ) : (
            <ul className="breakdown">
              {types.map(([name, count]) => (
                <li key={name}>
                  <span>{VEHICLE_LABELS[name] || name}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- workspace: upload, analyse, show ---------- */

function Workspace() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [layers, setLayers] = useState({ vehicles: true, people: true, alerts: true })
  const inputRef = useRef(null)

  // free the preview URL when it is replaced
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  // seconds counter while waiting
  useEffect(() => {
    if (!loading) return
    const id = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [loading])

  const analyze = async (f) => {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      setError({ title: 'That file is not an image', message: 'Please choose a JPG or PNG photo.', retry: false })
      return
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setError({ title: 'The image is too large', message: `Please choose an image under ${MAX_MB} MB.`, retry: false })
      return
    }

    setFile(f)
    setPreview(URL.createObjectURL(f))
    setResult(null)
    setError(null)
    setElapsed(0)
    setLoading(true)

    const form = new FormData()
    form.append('file', f)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 120000)

    try {
      const res = await fetch(`${API_URL}/detect`, { method: 'POST', body: form, signal: ctrl.signal })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        setError({
          title: 'The server could not analyse this image',
          message: body?.detail || `Server error (${res.status}).`,
          retry: true,
        })
        return
      }
      setResult(await res.json())
    } catch (err) {
      if (err.name === 'AbortError') {
        setError({
          title: 'This is taking too long',
          message: 'The server did not answer in time. If it was asleep, try again in a minute.',
          retry: true,
        })
      } else {
        setError({
          title: 'Cannot reach the server',
          message: 'Check that the backend is running, then try again.',
          retry: true,
        })
      }
    } finally {
      clearTimeout(timer)
      setLoading(false)
    }
  }

  const reset = () => {
    setFile(null)
    setPreview(null)
    setResult(null)
    setError(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const pick = () => inputRef.current && inputRef.current.click()

  return (
    <section className="workspace">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files && e.target.files[0]
          e.target.value = ''
          analyze(f)
        }}
      />

      {!preview ? (
        <button
          type="button"
          className={`drop ${dragging ? 'drop-active' : ''}`}
          onClick={pick}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            analyze(e.dataTransfer.files && e.dataTransfer.files[0])
          }}
        >
          <span className="drop-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4 M7 9l5-5 5 5" />
              <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </svg>
          </span>
          <span className="drop-title">Drop a road photo here</span>
          <span className="drop-sub">or click to choose one · JPG or PNG, up to {MAX_MB} MB</span>
        </button>
      ) : (
        <div className="analysis">
          <div className="analysis-head">
            <span className="file-name">{file ? file.name : 'Photo'}</span>
            <div className="head-actions">
              <button type="button" className="btn" onClick={pick}>Replace</button>
              <button type="button" className="btn" onClick={reset}>Remove</button>
            </div>
          </div>

          {loading && (
            <div className="loading">
              <img src={preview} alt="Uploaded road" />
              <div className="loading-overlay">
                <span className="spinner" />
                <strong>Analysing the photo… {elapsed}s</strong>
                {elapsed > 8 && <span>The first request can take longer while the model wakes up.</span>}
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="error">
              <strong>{error.title}</strong>
              <p>{error.message}</p>
              {error.retry && file && (
                <button type="button" className="btn" onClick={() => analyze(file)}>Try again</button>
              )}
            </div>
          )}

          {!loading && result && (
            <ResultView src={preview} result={result} layers={layers} setLayers={setLayers} />
          )}
        </div>
      )}

      {!preview && error && (
        <div className="error">
          <strong>{error.title}</strong>
          <p>{error.message}</p>
        </div>
      )}
    </section>
  )
}

function App() {
  const status = useServerStatus()
  return (
    <>
      <Nav status={status} />
      <main>
        <Hero />
        <Workspace />
      </main>
    </>
  )
}

export default App