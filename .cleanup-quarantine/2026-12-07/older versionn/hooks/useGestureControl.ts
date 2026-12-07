import { useState, useEffect, useRef } from 'react';
import { GestureRecognizer, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';

export const useGestureControl = (
  videoRef: React.RefObject<HTMLVideoElement | null>,
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  isCameraOn: boolean,
  onGestureDetected: (gesture: string) => void
) => {
  const [gestureRecognizer, setGestureRecognizer] = useState<GestureRecognizer | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [activeGestureName, setActiveGestureName] = useState<string | null>(null);
  
  const lastGestureTime = useRef<number>(0);
  const requestRef = useRef<number | null>(null);
  const drawingUtilsRef = useRef<DrawingUtils | null>(null);

  useEffect(() => {
    const initializeGestureRecognizer = async () => {
      if (isInitializing || gestureRecognizer) return;
      setIsInitializing(true);
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        
        const recognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/gesture_recognizer.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        
        setGestureRecognizer(recognizer);
        console.log("Gesture Recognizer initialized successfully.");
      } catch (error) {
        console.error("Failed to initialize Gesture Recognizer", error);
      } finally {
        setIsInitializing(false);
      }
    };

    initializeGestureRecognizer();
  }, []);

  useEffect(() => {
    if (canvasRef.current && !drawingUtilsRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        drawingUtilsRef.current = new DrawingUtils(ctx);
      }
    }
  }, [canvasRef]);

  useEffect(() => {
    const predictWebcam = () => {
      if (!isCameraOn || !videoRef.current || !gestureRecognizer || !canvasRef.current) {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const canvasCtx = canvas.getContext("2d");
      
      if (!canvasCtx) return;

      // Sync canvas sizing with video element
      if (video.videoWidth > 0 && video.videoHeight > 0) {
         if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
         if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
      }

      const drawingUtils = drawingUtilsRef.current;

      if (video.currentTime > 0) {
        const nowInMs = performance.now();
        const results = gestureRecognizer.recognizeForVideo(video, nowInMs);
        
        canvasCtx.save();
        canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw landmarks
        if (results.landmarks && drawingUtils) {
          for (const landmarks of results.landmarks) {
            drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
              color: "#00E5FF", // Stonic Cyan
              lineWidth: 3
            });
            drawingUtils.drawLandmarks(landmarks, {
              color: "#FFFFFF",
              lineWidth: 1,
              radius: 4
            });
          }
        }
        canvasCtx.restore();

        // Process Gestures
        if (results.gestures && results.gestures.length > 0) {
          const categoryName = results.gestures[0][0].categoryName;
          const categoryScore = results.gestures[0][0].score;
          
          if (categoryName !== 'None' && categoryScore > 0.6) {
            setActiveGestureName(categoryName);
            const timeSinceLastGesture = nowInMs - lastGestureTime.current;
            
            // Throttle action execution to every 2 seconds
            if (timeSinceLastGesture > 2000) {
              lastGestureTime.current = nowInMs;
              onGestureDetected(categoryName);
            }
          } else {
            setActiveGestureName(null);
          }
        } else {
           setActiveGestureName(null);
        }
      }

      requestRef.current = requestAnimationFrame(predictWebcam);
    };

    if (isCameraOn && gestureRecognizer && videoRef.current && canvasRef.current) {
        // Clear active gesture state when starting
        setActiveGestureName(null);
        setTimeout(() => {
           if (videoRef.current) {
             requestRef.current = requestAnimationFrame(predictWebcam);
           }
        }, 1000);
    } else {
       if (requestRef.current) cancelAnimationFrame(requestRef.current);
       if (canvasRef.current) {
         const ctx = canvasRef.current.getContext("2d");
         if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
       }
       setActiveGestureName(null);
    }

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isCameraOn, gestureRecognizer, videoRef, canvasRef, onGestureDetected]);

  return { isInitializing, activeGestureName };
};
