import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Settings } from 'lucide-react';

import { useGeminiLive } from './hooks/useGeminiLive';
import { useZoom } from './hooks/useZoom';
import { useAudio } from './hooks/useAudio';
import { useGestureControl } from './hooks/useGestureControl';
import { ConnectionStatus } from './types';


// Modals
import MemoryModal from './components/modals/MemoryModal';
import UserProfileModal from './components/modals/UserProfileModal';
import DashboardSettingsModal from './components/modals/DashboardSettingsModal';
import HistoryModal from './components/modals/HistoryModal';
import SecretKeyModal from './components/modals/SecretKeyModal';
import SettingsModal from './components/modals/SettingsModal';


// Modules
import LoadingScreen from './components/modules/LoadingScreen';
import SidebarLeft from './components/modules/SidebarLeft';
import SidebarRight from './components/modules/SidebarRight';
import VisualHub from './components/modules/VisualHub';
import SystemConnections from './components/modules/SystemConnections';
import FolderExplorer from './components/modules/FolderExplorer';
import SystemControls from './components/modules/SystemControls';
import AIGlobePortal from './components/modules/AIGlobePortal';
import NotesSection from './components/modules/NotesSection';
import TasksSection from './components/modules/TasksSection';
import UpdateNotification from './components/modules/UpdateNotification';
import YouTubePlayer from './components/modules/YouTubePlayer';


// Safely access electronAPI from window
const electronAPI = (window as any).electronAPI;

function App() {
  useZoom(); // Initialize zoom shortcuts
  const { playClick } = useAudio();
  const [activeTab, setActiveTab] = useState('intelligence');

  const [inputMode, setInputMode] = useState('voice');
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [generatedDiagram, setGeneratedDiagram] = useState<string | null>(null);
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isDashboardModalOpen, setIsDashboardModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isSecretKeyModalOpen, setIsSecretKeyModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [hasCheckedKey, setHasCheckedKey] = useState(false);
  const [isLoading, setIsLoading] = useState(false);


  const [isInitialLoading, setIsInitialLoading] = useState(true);

  const [isVisualizing, setIsVisualizing] = useState(false);
  const [isDiagramRendering, setIsDiagramRendering] = useState(false);
  const [rightPanelMode, setRightPanelMode] = useState<'chat' | 'terminal'>('chat');


  // Visual Hub Zoom & Pan State
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Internal loading removed (Handled by native splash screen)
  const [isVisualHubExpanded, setIsVisualHubExpanded] = useState(false);


  // Memory & User State
  const [memories, setMemories] = useState<any[]>([]);
  const [userProfile, setUserProfile] = useState<any>({
    name: '',
    location: '',
    profession: '',
    bio: ''
  });
  const [newMemoryInput, setNewMemoryInput] = useState('');
  const [dashboardSettings, setDashboardSettings] = useState<any>({
    interests: ['Tech', 'Pakistan', 'Global Economy'],
    refreshInterval: 3600
  });
  const [history, setHistory] = useState<any[]>([]);
  const [historySettings, setHistorySettings] = useState<any>({
    maxContextMessages: 20,
    storeHistory: true
  });


  const [importedFolders, setImportedFolders] = useState<{ name: string, path: string }[]>([]);
  const [vaultPath, setVaultPath] = useState<string>('');
  const [editingFolderIdx, setEditingFolderIdx] = useState<number | null>(null);
  const [tempFolderName, setTempFolderName] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<{ name: string, data: string, mimeType: string }[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [isDashboardLoading, setIsDashboardLoading] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  // Load data on mount
  useEffect(() => {
    electronAPI.invoke('load-memories').then(setMemories);
    electronAPI.invoke('load-user-profile').then((profile: any) => {
      if (profile && Object.keys(profile).length > 0) setUserProfile(profile);
    });
    electronAPI.invoke('load-dashboard-settings').then(setDashboardSettings);

    // Load Imported Folders
    electronAPI.invoke('load-imported-folders').then((folders: any[]) => {
      if (folders) setImportedFolders(folders);
    });

    // Initialize Vault
    electronAPI.invoke('initialize-vault').then((data: any) => {
      if (data && data.vaultBase) setVaultPath(data.vaultBase);
    });

    // Load History & Settings
    electronAPI.invoke('load-history').then(setHistory);
    electronAPI.invoke('load-history-settings').then(setHistorySettings);



    // Load Notes & Tasks
    electronAPI.invoke('load-notes').then(setNotes);
    electronAPI.invoke('load-tasks').then(setTasks);

    // Verify API Key
    electronAPI.invoke('get-gemini-token').then((key: string) => {
      setHasCheckedKey(true);
      if (!key) {
        setIsSecretKeyModalOpen(true);
      }
    });

  }, []);


  const handleUpdateDashboardSettings = async (settings: any) => {
    setDashboardSettings(settings);
    await electronAPI.invoke('save-dashboard-settings', settings);
  };

  const handleUpdateProfile = async (field: string, value: string) => {
    const updated = { ...userProfile, [field]: value };
    setUserProfile(updated);
    await electronAPI.invoke('save-user-profile', updated);
  };

  const handleAddMemory = async () => {
    if (!newMemoryInput.trim()) return;
    const newMemo = {
      id: Date.now().toString(),
      content: newMemoryInput.trim(),
      category: 'personal',
      timestamp: Date.now()
    };
    const updated = [newMemo, ...memories];
    setMemories(updated);
    await electronAPI.invoke('save-memories', updated);
    setNewMemoryInput('');
  };

  const handleDeleteMemory = async (id: string) => {
    const updated = memories.filter(m => m.id !== id);
    setMemories(updated);
    await electronAPI.invoke('save-memories', updated);
  };

  const handleImportFolder = async () => {
    const result = await electronAPI.invoke('pick-folder');
    if (result) {
      const newFolders = [...importedFolders, result];
      setImportedFolders(newFolders);
      electronAPI.invoke('save-imported-folders', newFolders);
    }
  };

  const handleOpenFolder = async (folderPath: string) => {
    await electronAPI.invoke('system-open', { target: folderPath });
  };

  const handleRemoveFolder = (idx: number) => {
    const newFolders = importedFolders.filter((_, i) => i !== idx);
    setImportedFolders(newFolders);
    electronAPI.invoke('save-imported-folders', newFolders);
  };

  const handleStartRename = (idx: number, name: string) => {
    setEditingFolderIdx(idx);
    setTempFolderName(name);
  };

  const handleFinishRename = () => {
    if (editingFolderIdx !== null && tempFolderName.trim()) {
      const newFolders = [...importedFolders];
      newFolders[editingFolderIdx].name = tempFolderName;
      setImportedFolders(newFolders);
      electronAPI.invoke('save-imported-folders', newFolders);
    }
    setEditingFolderIdx(null);
  };



  const handleSaveNote = async (note: any) => {
    const updated = notes.find(n => n.id === note.id)
      ? notes.map(n => n.id === note.id ? note : n)
      : [note, ...notes];
    setNotes(updated);
    await electronAPI.invoke('save-notes', updated);
  };

  const handleDeleteNote = async (id: string) => {
    const updated = notes.filter(n => n.id !== id);
    setNotes(updated);
    await electronAPI.invoke('save-notes', updated);
  };

  const handleSaveTasks = async (updatedTasks: any[]) => {
    setTasks(updatedTasks);
    await electronAPI.invoke('save-tasks', updatedTasks);
  };

  const handleImageGenerated = useCallback((url: string) => {
    setGeneratedImage(url);
    setIsVisualHubExpanded(true);
  }, []);

  const handleDiagramGenerated = useCallback((html: string) => {
    setGeneratedDiagram(html);
    setIsVisualHubExpanded(true);
  }, []);

  const handleMemoriesUpdated = useCallback(async (updatedMemories: any[]) => {
    setMemories(updatedMemories);
    await electronAPI.invoke('save-memories', updatedMemories);
  }, []);

  const handleDashboardUpdate = useCallback((data: any) => {
    setDashboardData(data);
    setIsDashboardLoading(false);
  }, []);

  const handleYouTubePlay = useCallback((videoId: string) => {
    setActiveVideoId(videoId);
  }, []);

  // Construct vault info for AI context
  const vaultInfo = {
    path: vaultPath || 'Documents/Stonic_Vault',
    folders: importedFolders
  };

  // Use history as initial history for AI context
  const initialHistory = history;

  // Integrate Gemini Voice AI
  const {
    connect,
    disconnect,
    status,
    messages,
    analyser,
    micAnalyser,
    currentOutput,
    isThinking,
    currentThought,
    thinkingEnabled,
    setThinkingEnabled,
    addLog,
    logs,
    sendTextMessage,
    sendMultimodalMessage,
    sendVideoFrame
  } = useGeminiLive({
    onSpeakingChanged: setIsAISpeaking,
    userProfile,
    onVisualizingChanged: setIsVisualizing,
    onImageGenerated: handleImageGenerated,
    onDiagramGenerated: handleDiagramGenerated,
    onMemoriesUpdated: handleMemoriesUpdated,
    vaultInfo,
    initialHistory,
    onDashboardUpdated: handleDashboardUpdate,
    onYouTubePlay: handleYouTubePlay,
    attachedFiles
  });

  // Wake Word Command queue
  const pendingWakeWordCommand = useRef<string | null>(null);

  // Handle Wake Word Detection
  useEffect(() => {
    if (!electronAPI) return;

    const unsubscribe = electronAPI.on('wake-word-detected', (data: any) => {
      console.log('Wake word event:', data);

      // Handle INFO logs from Python
      if (data.type === 'INFO') {
        addLog('info', `WakeWord Engine: ${data.msg}`);
        return;
      }

      // Handle ERROR logs from Python
      if (data.type === 'ERROR') {
        addLog('error', `WakeWord Engine Error: ${data.msg}`);
        return;
      }

      // Handle actual WAKE_WORD detection
      if (data.type === 'WAKE_WORD') {
        addLog('success', `Wake Word Detected: "${data.text}"`);

        if (data.command) {
          pendingWakeWordCommand.current = data.command;
        }

        if (status === ConnectionStatus.DISCONNECTED) {
          connect();
        } else if (status === ConnectionStatus.CONNECTED && data.command) {
          sendTextMessage(data.command);
          pendingWakeWordCommand.current = null;
        }
      }
    });

    return () => unsubscribe();
  }, [status, connect, sendTextMessage, addLog]);

  // Execute pending command once connected
  useEffect(() => {
    if (status === ConnectionStatus.CONNECTED && pendingWakeWordCommand.current) {
      sendTextMessage(pendingWakeWordCommand.current);
      pendingWakeWordCommand.current = null;
    }
  }, [status, sendTextMessage]);

  const refreshDashboard = useCallback(() => {
    if (status === ConnectionStatus.CONNECTED) {
      setIsDashboardLoading(true);
      const prompt = `[SYSTEM_INIT_FETCH] Search for today's top 5 headlines and weather in ${userProfile.location || 'my area'} based on my interests: ${dashboardSettings.interests.join(', ')}. 
      Use the update_dashboard tool to provide the information. Do not respond verbally unless I ask.`;
      sendTextMessage(prompt, true);
    }
  }, [status, userProfile.location, dashboardSettings.interests, sendTextMessage]);



  // Persist history when it changes in useGeminiLive
  useEffect(() => {
    if (messages.length > 0 && historySettings.storeHistory) {
      setHistory(messages);
      electronAPI.invoke('save-history', messages);
    }
  }, [messages, historySettings.storeHistory]);

  const handleClearHistory = async () => {
    if (window.confirm("Are you sure you want to clear all conversation history?")) {
      setHistory([]);
      await electronAPI.invoke('clear-history');
      setIsHistoryModalOpen(false);
    }
  };

  const handleUpdateHistorySettings = async (settings: any) => {
    setHistorySettings(settings);
    await electronAPI.invoke('save-history-settings', settings);
  };

  const handleSendChat = useCallback(() => {
    if ((!chatInput.trim() && attachedFiles.length === 0) || status !== ConnectionStatus.CONNECTED) return;

    if (attachedFiles.length > 0) {
      sendMultimodalMessage(chatInput.trim(), attachedFiles);
      setAttachedFiles([]);
    } else {
      sendTextMessage(chatInput.trim());
    }

    setChatInput('');
  }, [chatInput, attachedFiles, status, sendTextMessage, sendMultimodalMessage]);

  const handleNativeFileSelect = async () => {
    if (attachedFiles.length >= 5) {
      alert("You can only attach up to 5 files at a time.");
      return;
    }

    try {
      const results = await electronAPI.invoke('pick-and-read-files');
      if (results && results.length > 0) {
        const spaceLeft = 5 - attachedFiles.length;
        const newFiles = results.slice(0, spaceLeft);
        setAttachedFiles(prev => [...prev, ...newFiles]);
      }
    } catch (err) {
      console.error("Failed to pick files:", err);
    }
  };

  const removeFile = (idx: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
  };

  // Scroll to bottom of transcription
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Camera State & Refs
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [isScreenShareOn, setIsScreenShareOn] = useState(false);
  const [isScreenShareLoading, setIsScreenShareLoading] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const screenCanvasRef = useRef<HTMLCanvasElement>(null);
  const gestureCanvasRef = useRef<HTMLCanvasElement>(null);
  const memoryInputRef = useRef<HTMLInputElement>(null);

  // --- Hand Gesture Control Logic ---
  const handleGestureDetected = useCallback((gesture: string) => {
    addLog('info', `Gesture Detected: ${gesture}`);
    if (gesture === 'Thumb_Up') {
      electronAPI.invoke('system-action', { action: 'play_pause' });
      addLog('success', `Executed: Media Play/Pause (Thumb Up)`);
    } else if (gesture === 'Closed_Fist') {
      electronAPI.invoke('system-action', { action: 'mute_unmute' });
      addLog('success', `Executed: System Mute/Unmute (Closed Fist)`);
    } else if (gesture === 'Victory') {
       electronAPI.invoke('take-screenshot').then((res: any) => {
          if (res && res.success && res.data) {
             addLog('success', 'Executed: Screenshot Taken (Victory)');
             // Set it as an attached file natively so user can send it
             const newFile = {
               name: `Screenshot_${Date.now()}.png`,
               data: res.data,
               mimeType: res.mimeType
             };
             setAttachedFiles(prev => [...prev, newFile]);
          }
       });
    }
  }, [addLog]);

  const { isInitializing: isGestureInit, activeGestureName } = useGestureControl(videoRef, gestureCanvasRef, isCameraOn, handleGestureDetected);

  const toggleCamera = async () => {
    if (isCameraOn) {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
      setCameraStream(null);
      setIsCameraOn(false);
      setIsCameraLoading(false);
    } else {
      try {
        setIsCameraLoading(true);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 }
          }
        });
        setCameraStream(stream);
        setIsCameraOn(true);
        setIsCameraLoading(false);
      } catch (err) {
        console.error("Camera access denied:", err);
        setIsCameraLoading(false);
        alert("Please allow camera access to use visual AI features.");
      }
    }
  };

  const stopScreenShare = useCallback(() => {
    if (screenStream) {
      screenStream.getTracks().forEach(track => track.stop());
    }
    setScreenStream(null);
    setIsScreenShareOn(false);
    setIsScreenShareLoading(false);
  }, [screenStream]);

  const toggleScreenShare = async () => {
    if (isScreenShareOn) {
      stopScreenShare();
      return;
    }

    try {
      setIsScreenShareLoading(true);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 15, max: 30 }
        } as MediaTrackConstraints,
        audio: false
      });

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          setScreenStream(null);
          setIsScreenShareOn(false);
          setIsScreenShareLoading(false);
        }, { once: true });
      }

      setScreenStream(stream);
      setIsScreenShareOn(true);
      setIsScreenShareLoading(false);
    } catch (err) {
      console.error("Screen share access denied:", err);
      setIsScreenShareLoading(false);
      const screenError = err as Error & { name?: string };
      const message = screenError?.message || 'Unknown screen sharing error';
      alert(`Screen share failed: ${message}`);
    }
  };

  // 1 FPS Frame Capture Effect
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isCameraOn && status === ConnectionStatus.CONNECTED && cameraStream) {
      interval = setInterval(() => {
        if (videoRef.current && canvasRef.current) {
          const canvas = canvasRef.current;
          const video = videoRef.current;
          const context = canvas.getContext('2d');
          if (context) {
            context.drawImage(video, 0, 0, 320, 240);
            const base64Image = canvas.toDataURL('image/jpeg', 0.5);
            const rawBase64 = base64Image.split(',')[1];
            sendVideoFrame(rawBase64);
          }
        }
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCameraOn, status, cameraStream, sendVideoFrame]);

  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isScreenShareOn && status === ConnectionStatus.CONNECTED && screenStream) {
      interval = setInterval(() => {
        if (screenVideoRef.current && screenCanvasRef.current) {
          const canvas = screenCanvasRef.current;
          const video = screenVideoRef.current;
          const context = canvas.getContext('2d');
          if (context && video.videoWidth > 0 && video.videoHeight > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const base64Image = canvas.toDataURL('image/jpeg', 0.7);
            const rawBase64 = base64Image.split(',')[1];
            sendVideoFrame(rawBase64);
          }
        }
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isScreenShareOn, status, screenStream, sendVideoFrame]);

  useEffect(() => {
    if (isCameraOn && videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [isCameraOn, cameraStream]);

  useEffect(() => {
    if (isScreenShareOn && screenVideoRef.current && screenStream) {
      screenVideoRef.current.srcObject = screenStream;
    }
  }, [isScreenShareOn, screenStream]);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
      if (screenStream) {
        screenStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream, screenStream]);

  // Reset visual hub view when content changes
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [generatedImage, generatedDiagram]);

  const [leftWidth, setLeftWidth] = useState(400);
  const [rightWidth, setRightWidth] = useState(520);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);

  // --- Sidebar Compression Logic ---
  const CENTER_MIN_WIDTH = 900;
  const SIDEBAR_MIN_WIDTH = 200;

  const currentRightWidth = useMemo(() => {
    if (isResizingRight) return rightWidth;
    const totalRequired = leftWidth + CENTER_MIN_WIDTH + rightWidth;
    const shortfall = totalRequired - windowWidth;
    if (shortfall <= 0) return rightWidth;
    const compressedWidth = rightWidth - shortfall;
    if (compressedWidth < SIDEBAR_MIN_WIDTH) return 0;
    return compressedWidth;
  }, [windowWidth, leftWidth, rightWidth, isResizingRight]);

  const currentLeftWidth = useMemo(() => {
    if (isResizingLeft) return leftWidth;
    const totalRequired = leftWidth + CENTER_MIN_WIDTH + currentRightWidth;
    const shortfall = totalRequired - windowWidth;
    if (shortfall <= 0) return leftWidth;
    const compressedWidth = leftWidth - shortfall;
    if (compressedWidth < SIDEBAR_MIN_WIDTH) return 0;
    return compressedWidth;
  }, [windowWidth, leftWidth, currentRightWidth, isResizingLeft]);

  const startResizingLeft = useCallback(() => setIsResizingLeft(true), []);
  const startResizingRight = useCallback(() => setIsResizingRight(true), []);

  const resize = useCallback((e: MouseEvent) => {
    if (isResizingLeft) {
      const newWidth = e.clientX;
      if (newWidth > 200 && newWidth < 600) setLeftWidth(newWidth);
    } else if (isResizingRight) {
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth > 200 && newWidth < 800) setRightWidth(newWidth);
    }
  }, [isResizingLeft, isResizingRight]);

  useEffect(() => {
    if (isResizingLeft || isResizingRight) {
      const stopResizing = () => {
        setIsResizingLeft(false);
        setIsResizingRight(false);
      };
      window.addEventListener('mousemove', resize);
      window.addEventListener('mouseup', stopResizing);
      document.body.style.cursor = 'col-resize';
      return () => {
        window.removeEventListener('mousemove', resize);
        window.removeEventListener('mouseup', stopResizing);
        document.body.style.cursor = '';
      };
    }
  }, [isResizingLeft, isResizingRight, resize]);

  const handleStartStop = () => {
    if (status === ConnectionStatus.CONNECTED) disconnect();
    else connect();
  };

  // --- Dynamic SVG Line Calculation ---
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const addFilesRef = useRef<HTMLDivElement>(null);
  const memoryRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const centerNodeRef = useRef<HTMLDivElement>(null);
  const circleRef = useRef<HTMLDivElement>(null);

  const [paths, setPaths] = useState({
    addFiles: '',
    memory: '',
    history: '',
    user: '',
    centerToCircle: '',
    centerNode: { cx: 0, cy: 0 }
  });

  const updatePaths = useCallback(() => {
    if (!svgContainerRef.current || !centerNodeRef.current || !circleRef.current) return;

    const containerRect = svgContainerRef.current.getBoundingClientRect();
    const getRelPos = (element: HTMLElement, anchor: 'left' | 'right' | 'center') => {
      const rect = element.getBoundingClientRect();
      let x = 0;
      if (anchor === 'left') x = rect.left + rect.width / 2 - containerRect.left;
      else if (anchor === 'right') x = rect.right - containerRect.left;
      else x = rect.left + rect.width / 2 - containerRect.left;
      const y = rect.top + rect.height / 2 - containerRect.top;
      return { x, y };
    };

    const centerPos = getRelPos(centerNodeRef.current, 'center');
    const circlePos = getRelPos(circleRef.current, 'left');

    const generatePath = (startRef: React.RefObject<HTMLDivElement | null>) => {
      if (!startRef.current) return '';
      const start = getRelPos(startRef.current, 'right');
      const end = centerPos;
      const cp1 = { x: start.x + (end.x - start.x) * 0.5, y: start.y };
      const cp2 = { x: end.x - (end.x - start.x) * 0.5, y: end.y };
      return `M ${start.x} ${start.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${end.x} ${end.y}`;
    };

    setPaths({
      addFiles: generatePath(addFilesRef),
      memory: generatePath(memoryRef),
      history: generatePath(historyRef),
      user: generatePath(userRef),
      centerToCircle: `M ${centerPos.x} ${centerPos.y} L ${circlePos.x} ${circlePos.y}`,
      centerNode: { cx: centerPos.x, cy: centerPos.y }
    });
  }, []);

  useEffect(() => {
    updatePaths();
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      updatePaths();
    };
    window.addEventListener('resize', handleResize);
    const interval = setInterval(updatePaths, 500);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearInterval(interval);
    };
  }, [updatePaths]);


  if (!hasCheckedKey) return <div className="h-screen w-screen bg-j-void" />; // Brief black screen while checking

  if (isSecretKeyModalOpen) {
    return (
      <div className="h-screen w-screen bg-j-void flex items-center justify-center">
        <SecretKeyModal
          isOpen={isSecretKeyModalOpen}
          onClose={(key) => {
            if (key) {
              setIsSecretKeyModalOpen(false);
              // After key is saved, initialization continues...
            }
          }}
        />
      </div>
    );
  }

  if (isInitialLoading) return <LoadingScreen onFinished={() => setIsInitialLoading(false)} />;
  if (isLoading) return <LoadingScreen />;


  return (
    <div className="h-screen w-screen bg-j-void text-j-text-primary font-sans overflow-hidden selection:bg-j-cyan/20 flex flex-col">
      <div className="absolute inset-0 bg-hex-grid opacity-[0.05] pointer-events-none z-0"></div>

      <div className="w-full h-full flex flex-col relative z-10 bg-gradient-to-b from-transparent to-j-void/90">

        {/* Header */}
        <header className="h-16 border-b border-white/[0.05] flex items-center justify-between px-6 shrink-0 z-10 bg-j-panel/60 backdrop-blur-xl shadow-2xl">

          {/* Logo Section */}
          <div className="flex items-center gap-4 mr-8">
            <img src="logo.png" alt="Logo" className="w-8 h-8 object-contain rounded-lg" />
            <span className="text-lg font-bold tracking-widest text-white hidden md:block opacity-80">STONIC</span>
          </div>

          <div className="hidden sm:flex items-center">
            <div className="flex border border-white/[0.1] rounded-lg overflow-hidden bg-j-surface/50">
              {['Intelligence', 'Notes', 'Tasks'].map((item) => (
                <button
                  key={item}
                  onClick={() => {
                    playClick();
                    setActiveTab(item.toLowerCase());
                  }}

                  className={`px-4 py-1.5 text-sm font-medium transition-all border-r border-white/[0.1] ${activeTab === item.toLowerCase() || (item === 'Intelligence' && activeTab === 'notes_placeholder')
                    ? 'bg-j-cyan/10 text-j-cyan shadow-[inset_0_0_15px_rgba(0,229,255,0.15)]'
                    : 'text-j-text-secondary hover:text-j-text-primary hover:bg-white/5'
                    } last:border-r-0`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>


          {/* Update Notification Badge */}
          <div className="flex items-center gap-3">
            <UpdateNotification />
            <button
              onClick={() => { playClick(); setIsSettingsModalOpen(true); }}
              className="p-2 text-j-text-secondary hover:text-j-cyan hover:rotate-90 transition-all duration-500"
            >
              <Settings size={24} />
            </button>
          </div>

        </header>


        {/* Modals */}
        <MemoryModal
          isOpen={isMemoryModalOpen}
          onClose={() => setIsMemoryModalOpen(false)}
          memories={memories}
          newMemoryInput={newMemoryInput}
          setNewMemoryInput={setNewMemoryInput}
          handleAddMemory={handleAddMemory}
          handleDeleteMemory={handleDeleteMemory}
          memoryInputRef={memoryInputRef}
        />
        <UserProfileModal
          isOpen={isUserModalOpen}
          onClose={() => setIsUserModalOpen(false)}
          userProfile={userProfile}
          handleUpdateProfile={handleUpdateProfile}
        />
        <DashboardSettingsModal
          isOpen={isDashboardModalOpen}
          onClose={() => setIsDashboardModalOpen(false)}
          dashboardSettings={dashboardSettings}
          handleUpdateDashboardSettings={handleUpdateDashboardSettings}
        />
        <HistoryModal
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          history={history}
          historySettings={historySettings}
          handleUpdateHistorySettings={handleUpdateHistorySettings}
          handleClearHistory={handleClearHistory}
        />

        <SecretKeyModal
          isOpen={isSecretKeyModalOpen}
          onClose={(key) => {
            if (key) {
              setIsSecretKeyModalOpen(false);
              // Force reconnect if key was missing
              if (status === ConnectionStatus.DISCONNECTED) connect();
            }
          }}
        />
        <SettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
        />


        {/* Main Content */}
        <main className="flex-1 flex overflow-hidden z-10 relative bg-black/10">

          <SidebarLeft
            currentWidth={currentLeftWidth}
            isResizing={isResizingLeft || isResizingRight}
            isCameraOn={isCameraOn}
            isCameraLoading={isCameraLoading}
            isScreenShareOn={isScreenShareOn}
            isScreenShareLoading={isScreenShareLoading}
            videoRef={videoRef}
            screenVideoRef={screenVideoRef}
            canvasRef={canvasRef}
            screenCanvasRef={screenCanvasRef}
            gestureCanvasRef={gestureCanvasRef}
            activeGestureName={activeGestureName}
            toggleCamera={toggleCamera}
            toggleScreenShare={toggleScreenShare}
            onStartResizing={startResizingLeft}
            dashboardData={dashboardData}
            isDashboardLoading={isDashboardLoading}
            setIsUserModalOpen={setIsUserModalOpen}
            setIsDashboardModalOpen={setIsDashboardModalOpen}
            refreshDashboard={refreshDashboard}
          />

          <section className="flex-1 flex flex-col min-w-0 relative bg-gradient-to-b from-j-void/50 to-j-void">
            <div className="flex-1 flex p-4 lg:p-6 gap-6 lg:gap-10 relative items-center justify-center overflow-hidden" ref={svgContainerRef}>

              {activeTab === 'intelligence' ? (
                <>
                  <SystemConnections paths={paths} windowWidth={windowWidth} />

                  <div className="hidden sm:flex items-center z-10 py-4 h-full gap-10">
                    <FolderExplorer
                      importedFolders={importedFolders}
                      handleImportFolder={handleImportFolder}
                      handleRemoveFolder={handleRemoveFolder}
                      handleOpenFolder={handleOpenFolder}
                      editingFolderIdx={editingFolderIdx}
                      tempFolderName={tempFolderName}
                      setTempFolderName={setTempFolderName}
                      handleFinishRename={handleFinishRename}
                      handleStartRename={handleStartRename}
                    />

                    <SystemControls
                      handleNativeFileSelect={handleNativeFileSelect}
                      attachedFiles={attachedFiles}
                      removeFile={removeFile}
                      setIsMemoryModalOpen={setIsMemoryModalOpen}
                      setIsHistoryModalOpen={setIsHistoryModalOpen}
                      setIsUserModalOpen={setIsUserModalOpen}
                      memoryInputRef={memoryInputRef}
                      addFilesRef={addFilesRef}
                      memoryRef={memoryRef}
                      historyRef={historyRef}
                      userRef={userRef}
                    />
                  </div>


                  {windowWidth >= 800 && (
                    <div className="flex-1 flex items-center justify-center pointer-events-none">
                      <div ref={centerNodeRef} className="w-1 h-1"></div>
                    </div>
                  )}

                  <AIGlobePortal
                    status={status}
                    isAISpeaking={isAISpeaking}
                    analyser={analyser}
                    micAnalyser={micAnalyser}
                    handleStartStop={handleStartStop}
                    portalRef={circleRef}
                    windowWidth={windowWidth}
                  />

                </>
              ) : activeTab === 'notes' ? (
                <div className="w-full h-full max-w-6xl z-10 overflow-hidden">
                  <NotesSection
                    notes={notes}
                    onSaveNote={handleSaveNote}
                    onDeleteNote={handleDeleteNote}
                  />
                </div>
              ) : (
                <div className="w-full h-full max-w-4xl z-10 overflow-hidden">
                  <TasksSection
                    tasks={tasks}
                    onSaveTasks={handleSaveTasks}
                  />
                </div>
              )}
            </div>

            {activeTab === 'intelligence' && (
              <VisualHub
                isExpanded={isVisualHubExpanded}
                onToggleExpand={() => setIsVisualHubExpanded(!isVisualHubExpanded)}
                generatedImage={generatedImage}
                generatedDiagram={generatedDiagram}
                isVisualizing={isVisualizing}
                isDiagramRendering={isDiagramRendering}
                onReset={() => { setGeneratedImage(null); setGeneratedDiagram(null); }}
                zoom={zoom}
                setZoom={setZoom}
                pan={pan}
                setPan={setPan}
                isDragging={isDragging}
                setIsDragging={setIsDragging}
                dragStart={dragStart}
                setDragStart={setDragStart}
              />
            )}
          </section>

          <SidebarRight
            currentWidth={currentRightWidth}
            isResizing={isResizingLeft || isResizingRight}
            rightPanelMode={rightPanelMode}
            setRightPanelMode={setRightPanelMode}
            messages={messages}
            logs={logs}
            status={status}
            attachedFiles={attachedFiles}
            chatInput={chatInput}
            setChatInput={setChatInput}
            handleSendChat={handleSendChat}
            handleNativeFileSelect={handleNativeFileSelect}
            removeFile={removeFile}
            messagesEndRef={messagesEndRef}
            onStartResizing={startResizingRight}
            isThinking={isThinking}
            currentThought={currentThought}
            thinkingEnabled={thinkingEnabled}
            setThinkingEnabled={setThinkingEnabled}
            currentOutput={currentOutput}
          />

        </main>
        {activeVideoId && (
          <YouTubePlayer
            videoId={activeVideoId}
            onClose={() => setActiveVideoId(null)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
