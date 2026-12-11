import { useState, useEffect } from 'react';
import { MUSIC_CATEGORIES, WELLNESS_SERVICES } from '../../data/wellness';

const PHASES = [
  { label: 'Inhale slowly', seconds: 4 },
  { label: 'Hold gently', seconds: 7 },
  { label: 'Exhale completely', seconds: 8 },
];

export function BreathingGuide({ currentMood }) {
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PHASES[0].seconds);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((idx) => {
          const next = (idx + 1) % PHASES.length;
          setSecondsLeft(PHASES[next].seconds);
          return next;
        });
        return 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  function toggleBreathing() {
    if (running) {
      setRunning(false);
      setPhaseIdx(0);
      setSecondsLeft(PHASES[0].seconds);
    } else {
      setPhaseIdx(0);
      setSecondsLeft(PHASES[0].seconds);
      setRunning(true);
    }
  }

  return (
    <section>
      <div className="panel breathing-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">4-7-8 RELAXATION TIMER</span>
            <h2>Guided Breathing Reset 🧘</h2>
            <p>A quick nervous-system reset tailored for {currentMood || 'everyday balance'}.</p>
          </div>
          <button type="button" className="primary-button scanner-btn" onClick={toggleBreathing}>
            {running ? 'Stop Session' : 'Start 4-7-8 Breathing →'}
          </button>
        </div>

        <div className="breathing-stage">
          <div className={`breathing-circle ${running ? `phase-${phaseIdx}` : ''}`}>
            <strong>{running ? secondsLeft : '4·7·8'}</strong>
            <span>{running ? PHASES[phaseIdx].label : 'Ready'}</span>
          </div>
        </div>
      </div>

      <div className="panel">
        <span className="eyebrow">MOOD AUDIO &amp; PLAYLISTS</span>
        <h2>Music &amp; Soundscapes 🎧</h2>
        <p>Curated listening categories that pair well with your books and downtime.</p>
        <div className="service-grid">
          {MUSIC_CATEGORIES.map((item) => (
            <a
              key={item.id}
              href={item.searchUrl}
              target="_blank"
              rel="noreferrer"
              className="service-card service-link-card"
            >
              <span className="service-icon">{item.icon}</span>
              <strong>{item.title}</strong>
              <p>{item.desc}</p>
              <span className="card-link">Open Playlist ↗</span>
            </a>
          ))}
        </div>
      </div>

      <div className="panel">
        <span className="eyebrow">YOUR WELLBEING</span>
        <h2>EMOTIQ Capabilities</h2>
        <div className="service-grid">
          {WELLNESS_SERVICES.map((service) => (
            <div className="service-card" key={service.title}>
              <span className="service-icon">{service.icon}</span>
              <strong>{service.title}</strong>
              <p>{service.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
