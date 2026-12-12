import { useState, useEffect, useCallback, useRef } from 'react';
import { adminApi } from './services/adminApi';
import { AdminIcon } from './components/Icons';
import { AdminLogin } from './components/AdminLogin';
import { Security2FAModal } from './components/Security2FAModal';
import { OverviewView } from './components/OverviewView';
import { UsersView } from './components/UsersView';
import { EmotionsView } from './components/EmotionsView';
import { ContentView } from './components/ContentView';
import { AiLogsView } from './components/AiLogsView';

const NAV_TABS = ['Overview', 'Users', 'Emotions', 'Content & API', 'AI Audit'];

export default function App() {
  const [adminUser, setAdminUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('Overview');
  const [show2faModal, setShow2faModal] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userFilters, setUserFilters] = useState({ search: '', role: '', status: '' });

  const [emotionLogs, setEmotionLogs] = useState([]);
  const [emotionsLoading, setEmotionsLoading] = useState(false);
  const [emotionFilters, setEmotionFilters] = useState({ mood: '', source: '' });

  const [savedItems, setSavedItems] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedTypeFilter, setSavedTypeFilter] = useState('');

  const [aiLogs, setAiLogs] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);

  const notify = useCallback((message, type = 'info') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    adminApi
      .me()
      .then((res) => {
        if (!cancelled) setAdminUser(res.user);
      })
      .catch(() => {
        if (!cancelled) setAdminUser(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingAuth(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch (err) {
      notify(err.message || 'Could not load overview.', 'error');
    } finally {
      setOverviewLoading(false);
    }
  }, [notify]);

  const loadUsers = useCallback(
    async (filters) => {
      setUsersLoading(true);
      try {
        const res = await adminApi.getUsers(filters);
        setUsers(res.users || []);
      } catch (err) {
        notify(err.message || 'Could not load users.', 'error');
      } finally {
        setUsersLoading(false);
      }
    },
    [notify]
  );

  const loadEmotions = useCallback(
    async (filters) => {
      setEmotionsLoading(true);
      try {
        const res = await adminApi.getEmotions(filters);
        setEmotionLogs(res.logs || []);
      } catch (err) {
        notify(err.message || 'Could not load emotion logs.', 'error');
      } finally {
        setEmotionsLoading(false);
      }
    },
    [notify]
  );

  const loadSaved = useCallback(
    async (type) => {
      setSavedLoading(true);
      try {
        const res = await adminApi.getSaved(type);
        setSavedItems(res.items || []);
      } catch (err) {
        notify(err.message || 'Could not load saved items.', 'error');
      } finally {
        setSavedLoading(false);
      }
    },
    [notify]
  );

  const loadAiLogs = useCallback(async () => {
    setAiLoading(true);
    try {
      const res = await adminApi.getAiLogs();
      setAiLogs(res.messages || []);
    } catch (err) {
      notify(err.message || 'Could not load AI logs.', 'error');
    } finally {
      setAiLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (!adminUser) return;
    let cancelled = false;

    const task = Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeTab === 'Overview') loadOverview();
      if (activeTab === 'Users') loadUsers(userFilters);
      if (activeTab === 'Emotions') loadEmotions(emotionFilters);
      if (activeTab === 'Content & API') loadSaved(savedTypeFilter);
      if (activeTab === 'AI Audit') loadAiLogs();
    });

    return () => {
      cancelled = true;
      void task;
    };
  }, [
    adminUser,
    activeTab,
    userFilters,
    emotionFilters,
    savedTypeFilter,
    loadOverview,
    loadUsers,
    loadEmotions,
    loadSaved,
    loadAiLogs,
  ]);

  async function handleUpdateUser(id, payload) {
    try {
      const res = await adminApi.updateUser(id, payload);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...res.user } : u)));
      notify('User permissions updated.', 'success');
      loadOverview();
    } catch (err) {
      notify(err.message || 'Update failed.', 'error');
    }
  }

  async function handleDeleteUser(id) {
    try {
      await adminApi.deleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      notify('User and associated records deleted.', 'success');
      loadOverview();
    } catch (err) {
      notify(err.message || 'Delete failed.', 'error');
    }
  }

  async function handleDeleteEmotion(id) {
    try {
      await adminApi.deleteEmotion(id);
      setEmotionLogs((prev) => prev.filter((l) => l.id !== id));
      notify('Emotion log deleted.', 'info');
    } catch (err) {
      notify(err.message || 'Could not delete log.', 'error');
    }
  }

  async function handleDeleteSaved(id) {
    try {
      await adminApi.deleteSaved(id);
      setSavedItems((prev) => prev.filter((i) => i.id !== id));
      notify('Saved item removed.', 'info');
    } catch (err) {
      notify(err.message || 'Could not remove saved item.', 'error');
    }
  }

  async function handleLogout() {
    try {
      await adminApi.logout();
    } catch {
      // Ignore network errors on logout
    }
    setAdminUser(null);
  }

  function handleRefreshCurrent() {
    if (activeTab === 'Overview') loadOverview();
    if (activeTab === 'Users') loadUsers(userFilters);
    if (activeTab === 'Emotions') loadEmotions(emotionFilters);
    if (activeTab === 'Content & API') loadSaved(savedTypeFilter);
    if (activeTab === 'AI Audit') loadAiLogs();
  }

  if (checkingAuth) {
    return (
      <div className="admin-login-shell">
        <div className="admin-login-card center-card">
          <div className="brand-mark">✦</div>
          <p className="login-desc">Verifying Super Admin session...</p>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return <AdminLogin onAuthenticated={setAdminUser} />;
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">✦</div>
          <div>
            <h2>EMOTIQ</h2>
            <span>SUPER ADMIN</span>
          </div>
        </div>

        <div className="sidebar-label">COMMAND CENTER</div>
        <nav className="sidebar-nav">
          {NAV_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`nav-link ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              <AdminIcon name={tab} size={17} />
              <span>{tab}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="env-card">
            <span className="chip chip-emerald">MongoDB Live</span>
            <small>httpOnly Cookie Auth</small>
          </div>

          <div className="admin-profile">
            <div className="mini-avatar">
              {(adminUser.name || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="admin-profile-meta">
              <strong>{adminUser.name}</strong>
              <small>{adminUser.email}</small>
            </div>
            <button type="button" className="btn btn-xs btn-ghost" onClick={handleLogout}>
              Exit
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="topbar-left">
            <span className="mobile-logo">✦ EMOTIQ ADMIN</span>
            <span className="crumb">Console / {activeTab}</span>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className={`btn btn-xs ${
                adminUser.twoFactorEnabled ? 'chip-emerald twofa-btn' : 'btn-primary'
              }`}
              onClick={() => setShow2faModal(true)}
            >
              {adminUser.twoFactorEnabled ? '🔒 2FA Active' : '⚠ Enable 2FA'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleRefreshCurrent}>
              ↻ Refresh Data
            </button>
            <button type="button" className="btn btn-ghost mobile-only" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </header>

        <div className="admin-content">
          <div className="page-head">
            <div>
              <span className="eyebrow">PLATFORM OPERATIONS</span>
              <h1>{activeTab}</h1>
            </div>
            <span className="role-banner">SUPER ADMIN PRIVILEGE</span>
          </div>

          {activeTab === 'Overview' && (
            <OverviewView
              data={overview}
              loading={overviewLoading}
              onRefresh={loadOverview}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'Users' && (
            <UsersView
              users={users}
              loading={usersLoading}
              currentAdminId={adminUser.id}
              filters={userFilters}
              onChangeFilters={setUserFilters}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              notify={notify}
              onRefreshUsers={() => loadUsers(userFilters)}
            />
          )}

          {activeTab === 'Emotions' && (
            <EmotionsView
              logs={emotionLogs}
              loading={emotionsLoading}
              filters={emotionFilters}
              onChangeFilters={setEmotionFilters}
              onDeleteLog={handleDeleteEmotion}
            />
          )}

          {activeTab === 'Content & API' && (
            <ContentView
              savedItems={savedItems}
              loadingSaved={savedLoading}
              typeFilter={savedTypeFilter}
              onChangeTypeFilter={setSavedTypeFilter}
              onDeleteSaved={handleDeleteSaved}
            />
          )}

          {activeTab === 'AI Audit' && <AiLogsView messages={aiLogs} loading={aiLoading} />}
        </div>
      </main>

      <nav className="mobile-admin-nav" aria-label="Mobile admin navigation">
        {NAV_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`mobile-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            <AdminIcon name={tab} size={18} />
            <span>{tab.split(' ')[0]}</span>
          </button>
        ))}
      </nav>

      {show2faModal && (
        <Security2FAModal
          adminUser={adminUser}
          onUpdated={setAdminUser}
          onClose={() => setShow2faModal(false)}
          notify={notify}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.type}`} onClick={() => setToast(null)} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
