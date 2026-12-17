import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useAuth } from './hooks/useAuth';
import { useToast } from './hooks/useToast';
import { api } from './services/api';
import { MOODS, getDefaultIntentForMood } from './data/moods';
import { AuthGate } from './components/auth/AuthGate';
import { Sidebar } from './components/layout/Sidebar';
import { MobileNav } from './components/layout/MobileNav';
import { EmotionHistory } from './components/emotion/EmotionHistory';
import { RecommendationHub } from './components/discovery/RecommendationHub';
import { SavedLists } from './components/discovery/SavedLists';

const FaceScanner = lazy(() =>
  import('./components/emotion/FaceScanner').then((m) => ({ default: m.FaceScanner }))
);
const AICompanion = lazy(() =>
  import('./components/companion/AICompanion').then((m) => ({ default: m.AICompanion }))
);
const BreathingGuide = lazy(() =>
  import('./components/wellness/BreathingGuide').then((m) => ({ default: m.BreathingGuide }))
);

const NAV_ITEMS = [
  ['Scan & Discover', 'Discover'],
  ['AI Advisor', 'AI Chat'],
  ['My Emotion', 'Emotion'],
  ['Saved', 'Saved'],
  ['Wellness', 'Wellness'],
];

function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const { toast, showToast, dismissToast } = useToast();

  const [active, setActive] = useState('Scan & Discover');
  const [mood, setMood] = useState(() => localStorage.getItem('emotiq_last_mood') || 'Calm');
  const [moodMeta, setMoodMeta] = useState({ source: 'manual', confidence: 1.0 });
  const [hasScanned, setHasScanned] = useState(false);
  const [intent, setIntent] = useState(() =>
    getDefaultIntentForMood(localStorage.getItem('emotiq_last_mood') || 'Calm')
  );
  const [recPage, setRecPage] = useState(1);
  const [recQuery, setRecQuery] = useState('');

  const [history, setHistory] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [journal, setJournal] = useState('');
  const [savingCheckin, setSavingCheckin] = useState(false);

  const [recommendations, setRecommendations] = useState(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');

  const [aiMessages, setAiMessages] = useState([]);
  const [aiProvider, setAiProvider] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const lastLoggedMoodRef = useRef({ mood: '', ts: 0 });

  const loadRecommendations = useCallback(async (targetMood, targetIntent, page = 1, query = '') => {
    setRecLoading(true);
    setRecError('');
    try {
      const data = await api.getRecommendations(targetMood, targetIntent, page, query);
      setRecommendations(data);
    } catch (err) {
      setRecError(err.message || 'Could not load recommendations.');
    } finally {
      setRecLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const cachedMood = localStorage.getItem('emotiq_last_mood') || 'Calm';
    const cachedIntent = getDefaultIntentForMood(cachedMood);

    Promise.all([
      api.getEmotions().catch(() => ({ logs: [] })),
      api.getSaved().catch(() => ({ items: [] })),
      api.getAiHistory().catch(() => ({ messages: [] })),
      api.getRecommendations(cachedMood, cachedIntent, 1, '').catch(() => null),
    ]).then(([emotionsRes, savedRes, aiRes, recRes]) => {
      if (cancelled) return;
      const logs = emotionsRes.logs || [];
      setHistory(logs);
      setSavedItems(savedRes.items || []);
      setAiMessages(aiRes.messages || []);
      if (recRes) {
        setRecommendations(recRes);
      }

      const latest = logs[0];
      const latestMood = latest?.mood || 'Calm';
      const initialIntent = getDefaultIntentForMood(latestMood);
      localStorage.setItem('emotiq_last_mood', latestMood);
      if (latest && (latest.source === 'camera' || latest.source === 'photo')) {
        setHasScanned(true);
      }
      if (!recRes || latestMood !== cachedMood || initialIntent !== cachedIntent) {
        setMood(latestMood);
        setIntent(initialIntent);
        setRecPage(1);
        loadRecommendations(latestMood, initialIntent, 1, '');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, loadRecommendations]);

  const handleApplyScannedMood = useCallback(
    async ({ mood: detectedMood, source, confidence, recommendedIntent, isAuto }) => {
      const nextIntent = recommendedIntent || getDefaultIntentForMood(detectedMood);
      localStorage.setItem('emotiq_last_mood', detectedMood);
      setMood(detectedMood);
      setIntent(nextIntent);
      setMoodMeta({ source, confidence });
      setHasScanned(true);
      setRecPage(1);
      setRecQuery('');

      loadRecommendations(detectedMood, nextIntent, 1, '');

      const now = Date.now();
      const shouldSaveDb =
        !isAuto ||
        lastLoggedMoodRef.current.mood !== detectedMood ||
        now - lastLoggedMoodRef.current.ts > 30000;

      if (shouldSaveDb) {
        lastLoggedMoodRef.current = { mood: detectedMood, ts: now };
        try {
          const res = await api.saveEmotion({
            mood: detectedMood,
            source,
            confidence,
            note: nextIntent === 'lift' ? 'Auto mood-refreshing picks activated' : '',
          });
          setHistory((prev) => [res.log, ...prev]);
          showToast(
            nextIntent === 'lift'
              ? `Detected ${detectedMood} (${Math.round(confidence * 100)}%) — showing mood-refreshing movies!`
              : `Detected ${detectedMood} (${Math.round(confidence * 100)}%) — movies updated!`,
            'success'
          );
        } catch (err) {
          showToast(err.message || 'Mood applied locally.', 'info');
        }
      } else {
        showToast(
          nextIntent === 'lift'
            ? `Updated to ${detectedMood} — mood-refreshing movies ready!`
            : `Updated movies for ${detectedMood}!`,
          'success'
        );
      }
    },
    [loadRecommendations, showToast]
  );

  async function handleSaveManualCheckin() {
    if (!mood) {
      showToast('Please select a mood first.', 'error');
      return;
    }

    setSavingCheckin(true);
    try {
      const res = await api.saveEmotion({
        mood,
        source: 'manual',
        confidence: 1.0,
        note: journal.trim(),
      });
      setHistory((prev) => [res.log, ...prev]);
      setJournal('');
      showToast('Check-in saved to MongoDB!', 'success');
      setRecPage(1);
      loadRecommendations(mood, intent, 1, recQuery);
    } catch (err) {
      showToast(err.message || 'Could not save check-in.', 'error');
    } finally {
      setSavingCheckin(false);
    }
  }

  function handleIntentChange(nextIntent) {
    setIntent(nextIntent);
    setRecPage(1);
    loadRecommendations(mood, nextIntent, 1, recQuery);
  }

  function handleSearchChange(nextQuery) {
    setRecQuery(nextQuery);
    setRecPage(1);
    loadRecommendations(mood, intent, 1, nextQuery);
  }

  function handlePageChange(nextPage) {
    const safe = Math.max(1, nextPage);
    setRecPage(safe);
    loadRecommendations(mood, intent, safe, recQuery);
  }

  async function handleToggleSave(item, existingRecord) {
    try {
      if (existingRecord) {
        await api.removeSaved(existingRecord.id);
        setSavedItems((prev) => prev.filter((s) => s.id !== existingRecord.id));
        showToast(`Removed "${item.title}" from Saved.`, 'info');
      } else {
        const res = await api.saveItem({
          itemType: item.itemType,
          externalId: item.externalId,
          title: item.title,
          subtitle: item.subtitle || item.genre || '',
          imageUrl: item.imageUrl || '',
          moodTag: mood,
          metadata: {
            description: item.description,
            externalUrl: item.externalUrl,
            year: item.year,
          },
        });
        setSavedItems((prev) => [res.item, ...prev]);
        showToast(`Saved "${item.title}"!`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Could not update saved list.', 'error');
    }
  }

  async function handleRemoveSavedById(id) {
    try {
      await api.removeSaved(id);
      setSavedItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Removed from Saved.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not remove saved item.', 'error');
    }
  }

  async function handleAskAi(promptText) {
    setAiLoading(true);
    const tempId = `temp-${Date.now()}`;
    if (promptText) {
      setAiMessages((prev) => [
        ...prev,
        { id: tempId, role: 'user', content: promptText, suggestions: [] },
      ]);
    }

    try {
      const res = await api.askAiSuggest({
        mood,
        intent,
        confidence: moodMeta.confidence,
        message: promptText,
      });

      setAiProvider(res.provider || '');
      setAiMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        ...(promptText
          ? [{ id: `u-${Date.now()}`, role: 'user', content: promptText, suggestions: [] }]
          : []),
        res.message,
      ]);
    } catch (err) {
      if (promptText) {
        setAiMessages((prev) => prev.filter((m) => m.id !== tempId));
      }
      showToast(err.message || 'AI suggestion request failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleClearAiChat() {
    try {
      await api.clearAiHistory();
      setAiMessages([]);
      setAiProvider('');
      showToast('Conversation cleared.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not clear chat.', 'error');
    }
  }

  if (authLoading) {
    return (
      <div className="auth-shell">
        <div className="auth-card loading-auth">
          <div className="brand-icon">✦</div>
          <p>Restoring your EMOTIQ session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const moodObj = MOODS.find((m) => m.name === mood);
  const initial = (user.name || user.email || 'U').charAt(0).toUpperCase();

  return (
    <div className="app-shell">
      <Sidebar
        navItems={NAV_ITEMS}
        active={active}
        onSelect={setActive}
        user={user}
        savedCount={savedItems.length}
        onLogout={logout}
      />

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand">✦ EMOTIQ</div>
          <div className="breadcrumb">Workspace / {active}</div>
          <div className="top-right">
            <span className="online-dot" />
            <span className="mood-status-chip">
              {moodObj?.emoji || '😌'} {mood}
            </span>
            <button type="button" className="mobile-logout-btn" onClick={logout}>
              Log out
            </button>
            <div className="avatar small-avatar">{initial}</div>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome">
            <div>
              <span className="eyebrow">WELCOME BACK, {user.name.toUpperCase()}</span>
              <h1>
                Emotion-First <span>Discovery.</span>
              </h1>
              <p>
                Facial expression intelligence, live movie &amp; book lists, and a free AI life advisor.
              </p>
            </div>
            <button
              type="button"
              className="date-pill ai-jump-pill"
              onClick={() => setActive('AI Advisor')}
            >
              ✧ Open AI Life Advisor →
            </button>
          </section>

          <div className="journey-strip" role="navigation" aria-label="EMOTIQ workflow">
            <div className="journey-step done">
              <span className="step-num">✓</span>
              <span>1. Signed In</span>
            </div>
            <button
              type="button"
              className={`journey-step ${hasScanned ? 'done' : 'current'}`}
              onClick={() => setActive('Scan & Discover')}
            >
              <span className="step-num">{hasScanned ? '✓' : '2'}</span>
              <span>2. Face Scan ({mood})</span>
            </button>
            <button
              type="button"
              className={`journey-step ${active === 'AI Advisor' ? 'current' : 'ready'}`}
              onClick={() => setActive('AI Advisor')}
            >
              <span className="step-num">3</span>
              <span>3. AI Q&amp;A &amp; Media Lists</span>
            </button>
          </div>

          {active === 'Scan & Discover' && (
            <>
              <Suspense fallback={<div className="panel loading-panel">Initializing Face AI Scanner...</div>}>
                <FaceScanner currentMood={mood} onApplyMood={handleApplyScannedMood} />
              </Suspense>

              <section className="panel quick-mood-panel">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">MANUAL OVERRIDE</span>
                    <h3>Switch Current Mood</h3>
                  </div>
                  <span className="today-label">{mood.toUpperCase()}</span>
                </div>
                <div className="mood-grid">
                  {MOODS.map((item) => (
                    <button
                      type="button"
                      key={item.name}
                      className={`mood-option ${mood === item.name ? 'selected' : ''}`}
                      onClick={() => {
                        const nextIntent = getDefaultIntentForMood(item.name);
                        setMood(item.name);
                        setIntent(nextIntent);
                        setMoodMeta({ source: 'manual', confidence: 1.0 });
                        setRecPage(1);
                        loadRecommendations(item.name, nextIntent, 1, recQuery);
                      }}
                    >
                      <span>{item.emoji}</span>
                      {item.name}
                    </button>
                  ))}
                </div>
              </section>

              <RecommendationHub
                mood={mood}
                intent={intent}
                page={recPage}
                searchQuery={recQuery}
                onChangeIntent={handleIntentChange}
                onSearch={handleSearchChange}
                onPageChange={handlePageChange}
                data={recommendations}
                loading={recLoading}
                error={recError}
                savedItems={savedItems}
                onToggleSave={handleToggleSave}
                onRefresh={() => loadRecommendations(mood, intent, recPage, recQuery)}
              />
            </>
          )}

          {active === 'AI Advisor' && (
            <Suspense fallback={<div className="panel loading-panel">Loading AI Life Advisor...</div>}>
              <AICompanion
                mood={mood}
                intent={intent}
                messages={aiMessages}
                providerLabel={aiProvider}
                loading={aiLoading}
                onAskAi={handleAskAi}
                onClearChat={handleClearAiChat}
              />
            </Suspense>
          )}

          {active === 'My Emotion' && (
            <EmotionHistory
              mood={mood}
              setMood={setMood}
              journal={journal}
              setJournal={setJournal}
              onSaveCheckin={handleSaveManualCheckin}
              savingCheckin={savingCheckin}
              history={history}
            />
          )}

          {active === 'Saved' && (
            <SavedLists savedItems={savedItems} onRemove={handleRemoveSavedById} />
          )}

          {active === 'Wellness' && (
            <Suspense fallback={<div className="panel loading-panel">Loading Wellness Guide...</div>}>
              <BreathingGuide currentMood={mood} />
            </Suspense>
          )}

          <footer>
            <strong>✦ EMOTIQ 2.0</strong>
            <span>On-Device Face Emotion AI · Open Library · Movie Lists · Free Life AI · MongoDB</span>
            <small>Mobile Safari Ready</small>
          </footer>
        </div>
      </main>

      <MobileNav
        navItems={NAV_ITEMS}
        active={active}
        onSelect={setActive}
        savedCount={savedItems.length}
      />

      {toast && (
        <div className={`toast-banner toast-${toast.type}`} onClick={dismissToast} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
