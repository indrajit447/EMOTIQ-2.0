import { useRef, useState, useCallback } from 'react';
import { useFaceEmotion } from '../../hooks/useFaceEmotion';
import { MOODS, REFRESH_DEFAULT_MOODS } from '../../data/moods';

export function FaceScanner({ currentMood, onApplyMood }) {
  const fileInputRef = useRef(null);
  const [autoRecommend, setAutoRecommend] = useState(true);

  const handleStableMood = useCallback(
    (mapped) => {
      if (!autoRecommend) return;
      onApplyMood({
        mood: mapped.mood,
        source: 'camera',
        confidence: mapped.confidence,
        recommendedIntent: mapped.recommendedIntent,
        isAuto: true,
      });
    },
    [autoRecommend, onApplyMood]
  );

  const {
    videoRef,
    canvasRef,
    loadingModels,
    cameraActive,
    faceDetected,
    error,
    detection,
    startCamera,
    stopCamera,
    analyzePhotoFile,
  } = useFaceEmotion({ onStableMood: handleStableMood });

  const detectedMeta = MOODS.find((m) => m.name === detection?.mood);
  const isRefreshMood = REFRESH_DEFAULT_MOODS.has(detection?.mood);

  function handleConfirmDetection() {
    if (!detection) return;
    stopCamera();
    onApplyMood({
      mood: detection.mood,
      source: 'camera',
      confidence: detection.confidence,
      recommendedIntent: detection.recommendedIntent,
      isAuto: false,
    });
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await analyzePhotoFile(file);
    e.target.value = '';
    if (result) {
      onApplyMood({
        mood: result.mood,
        source: 'photo',
        confidence: result.confidence,
        recommendedIntent: result.recommendedIntent,
        isAuto: false,
      });
    }
  }

  return (
    <section className="panel scanner-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">STEP 2 · REAL-TIME FACE RECOGNITION</span>
          <h2>Scan Your Facial Emotion 📷</h2>
          <p>
            Movies &amp; books update automatically as soon as your expression is detected. If you look
            sad or stressed, EMOTIQ switches to mood-refreshing picks.
          </p>
        </div>

        <label className="auto-toggle">
          <input
            type="checkbox"
            checked={autoRecommend}
            onChange={(e) => setAutoRecommend(e.target.checked)}
          />
          <span>Instant Auto-Recommend</span>
        </label>
      </div>

      <div className="scanner-layout">
        <div className="camera-stage">
          {/* playsInline + muted + autoPlay are required by iOS Mobile Safari */}
          <video
            ref={videoRef}
            className={`camera-video ${cameraActive ? 'visible' : ''}`}
            playsInline
            muted
            autoPlay
          />
          <canvas ref={canvasRef} className="camera-overlay" />

          {cameraActive && (
            <div className={`camera-hud ${faceDetected ? 'locked' : ''}`}>
              {faceDetected && detection
                ? `${detectedMeta?.emoji || '✨'} ${detection.mood} (${Math.round(detection.confidence * 100)}%)`
                : 'Align face in frame...'}
            </div>
          )}

          {!cameraActive && (
            <div className="camera-placeholder">
              <div className="camera-icon">🙂</div>
              <strong>Ready to read your expression</strong>
              <p>Start Camera for instant live recommendations or take a selfie.</p>
            </div>
          )}
        </div>

        <div className="scanner-controls">
          <div className="scanner-actions">
            {!cameraActive ? (
              <button
                type="button"
                className="primary-button scanner-btn"
                onClick={startCamera}
                disabled={loadingModels}
              >
                {loadingModels ? 'Loading Face AI Models...' : 'Start Camera Scan →'}
              </button>
            ) : (
              <button
                type="button"
                className="secondary-button scanner-btn"
                onClick={stopCamera}
              >
                Stop Camera
              </button>
            )}

            <button
              type="button"
              className="secondary-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loadingModels}
            >
              📱 Selfie / Photo Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden-file-input"
              onChange={handleFileChange}
            />
          </div>

          {error && <div className="scanner-error">{error}</div>}

          <div className="detection-readout">
            <div className="detection-top-row">
              <span className="eyebrow">LIVE DETECTION RESULT</span>
              {currentMood && (
                <span className="source-pill">Active: {currentMood}</span>
              )}
            </div>

            {detection ? (
              <>
                <div className="detection-badge-row">
                  <span className="detection-emoji">{detectedMeta?.emoji || '✨'}</span>
                  <div>
                    <strong>{detection.mood}</strong>
                    <small>
                      Raw: {detection.rawExpression} · Confidence{' '}
                      {Math.round(detection.confidence * 100)}%
                      {isRefreshMood ? ' · Mood-Refreshing Active ✨' : ''}
                    </small>
                  </div>
                </div>

                <div className="confidence-track">
                  <div
                    className="confidence-fill"
                    style={{
                      width: `${Math.round(detection.confidence * 100)}%`,
                      background: detectedMeta?.color || '#3578d4',
                    }}
                  />
                </div>

                {Array.isArray(detection.topExpressions) && (
                  <div className="expr-breakdown">
                    {detection.topExpressions.map((ex) => (
                      <span className="expr-chip" key={ex.name}>
                        {ex.name} {Math.round(ex.value * 100)}%
                      </span>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="primary-button apply-mood-btn"
                  onClick={handleConfirmDetection}
                >
                  Lock &amp; Save &quot;{detection.mood}&quot; Scan →
                </button>
              </>
            ) : (
              <p className="detection-empty">
                {cameraActive
                  ? 'Looking for your face in clear lighting...'
                  : 'Start the camera or upload a selfie to detect your expression and refresh movies automatically.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
