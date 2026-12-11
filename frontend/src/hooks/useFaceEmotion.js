import { useState, useRef, useEffect, useCallback } from 'react';
import * as faceapi from '@vladmandic/face-api';
import { mapExpressionToMood, MOODS } from '../data/moods';

const DETECTOR_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 320,
  scoreThreshold: 0.35,
});

const EMA_ALPHA = 0.45;
const STABLE_FRAMES_REQUIRED = 3;

export function useFaceEmotion({ onStableMood } = {}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const loopTimerRef = useRef(null);
  const detectingRef = useRef(false);
  const emaExpressionsRef = useRef(null);
  const streakRef = useRef({ mood: '', count: 0 });
  const lastEmittedRef = useRef({ mood: '', ts: 0 });
  const onStableMoodRef = useRef(onStableMood);

  useEffect(() => {
    onStableMoodRef.current = onStableMood;
  }, [onStableMood]);

  const [modelsReady, setModelsReady] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState('');
  const [detection, setDetection] = useState(null);
  const [faceDetected, setFaceDetected] = useState(false);

  const ensureModels = useCallback(async () => {
    if (modelsReady) return true;
    setLoadingModels(true);
    setError('');
    try {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
        faceapi.nets.faceExpressionNet.loadFromUri('/models'),
      ]);
      setModelsReady(true);
      return true;
    } catch (err) {
      setError(`Could not load face recognition models: ${err.message}`);
      return false;
    } finally {
      setLoadingModels(false);
    }
  }, [modelsReady]);

  const stopCamera = useCallback(() => {
    if (loopTimerRef.current) {
      clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    detectingRef.current = false;
    emaExpressionsRef.current = null;
    streakRef.current = { mood: '', count: 0 };
    setFaceDetected(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const updateSmoothedDetection = useCallback((rawExpressions) => {
    const prevEma = emaExpressionsRef.current;
    const smoothed = {};
    for (const [key, val] of Object.entries(rawExpressions)) {
      const num = Number(val) || 0;
      smoothed[key] = prevEma ? prevEma[key] * (1 - EMA_ALPHA) + num * EMA_ALPHA : num;
    }
    emaExpressionsRef.current = smoothed;

    const mapped = mapExpressionToMood(smoothed);
    setDetection(mapped);

    if (streakRef.current.mood === mapped.mood) {
      streakRef.current.count += 1;
    } else {
      streakRef.current = { mood: mapped.mood, count: 1 };
    }

    const now = Date.now();
    const shouldEmit =
      streakRef.current.count >= STABLE_FRAMES_REQUIRED &&
      (lastEmittedRef.current.mood !== mapped.mood || now - lastEmittedRef.current.ts > 12000);

    if (shouldEmit && onStableMoodRef.current) {
      lastEmittedRef.current = { mood: mapped.mood, ts: now };
      onStableMoodRef.current(mapped);
    }

    return mapped;
  }, []);

  const runDetectionFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current || video.paused || video.ended || detectingRef.current) {
      return;
    }

    if (video.readyState >= 2) {
      detectingRef.current = true;
      try {
        const result = await faceapi
          .detectSingleFace(video, DETECTOR_OPTIONS)
          .withFaceExpressions();

        const canvas = canvasRef.current;
        if (canvas && video.videoWidth > 0) {
          const displaySize = { width: video.videoWidth, height: video.videoHeight };
          if (canvas.width !== displaySize.width || canvas.height !== displaySize.height) {
            faceapi.matchDimensions(canvas, displaySize);
          }
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (result) {
            setFaceDetected(true);
            const mapped = updateSmoothedDetection(result.expressions);
            const resized = faceapi.resizeResults(result, displaySize);
            const { x, y, width, height } = resized.detection.box;
            const moodMeta = MOODS.find((m) => m.name === mapped.mood);

            ctx.strokeStyle = moodMeta?.color || '#56b5e9';
            ctx.lineWidth = 3;
            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(x, y, width, height, 12);
            } else {
              ctx.rect(x, y, width, height);
            }
            ctx.stroke();
          } else {
            setFaceDetected(false);
          }
        }
      } catch {
        // Ignore transient frame decode glitches on mobile Safari
      } finally {
        detectingRef.current = false;
      }
    }
  }, [updateSmoothedDetection]);

  const startCamera = useCallback(async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'Live camera requires HTTPS (or localhost) in Safari. Use the "Take Selfie / Photo" fallback below.'
      );
      return;
    }

    const loaded = await ensureModels();
    if (!loaded) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      emaExpressionsRef.current = null;
      streakRef.current = { mood: '', count: 0 };
      lastEmittedRef.current = { mood: '', ts: 0 };
      setCameraActive(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
        if (loopTimerRef.current) clearInterval(loopTimerRef.current);
        loopTimerRef.current = setInterval(runDetectionFrame, 240);
      }
    } catch (err) {
      stopCamera();
      setError(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in Safari settings or use "Take Selfie / Photo".'
          : `Camera unavailable (${err.message}). Try "Take Selfie / Photo" instead.`
      );
    }
  }, [ensureModels, runDetectionFrame, stopCamera]);

  const analyzePhotoFile = useCallback(
    async (file) => {
      if (!file) return null;
      setError('');
      const loaded = await ensureModels();
      if (!loaded) return null;

      return new Promise((resolve) => {
        const imgUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = async () => {
          try {
            const result = await faceapi
              .detectSingleFace(img, DETECTOR_OPTIONS)
              .withFaceExpressions();

            if (!result) {
              setError('No face detected in that photo. Try brighter lighting facing the camera.');
              resolve(null);
            } else {
              const mapped = mapExpressionToMood(result.expressions);
              setDetection(mapped);
              resolve(mapped);
            }
          } catch (err) {
            setError(`Photo analysis failed: ${err.message}`);
            resolve(null);
          } finally {
            URL.revokeObjectURL(imgUrl);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(imgUrl);
          setError('Could not read the selected image.');
          resolve(null);
        };
        img.src = imgUrl;
      });
    },
    [ensureModels]
  );

  useEffect(() => stopCamera, [stopCamera]);

  return {
    videoRef,
    canvasRef,
    modelsReady,
    loadingModels,
    cameraActive,
    faceDetected,
    error,
    detection,
    startCamera,
    stopCamera,
    analyzePhotoFile,
  };
}
