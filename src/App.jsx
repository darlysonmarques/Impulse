import React, { useState, useEffect, useRef } from 'react';
import { registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  Dumbbell,
  Droplets,
  Footprints,
  AlarmClock,
  User,
  Flame,
  Plus,
  Minus,
  Check,
  RotateCcw,
  Bell,
  BellRing,
  Calendar,
  Camera,
  Sparkles,
  Pause,
  Trash2,
  ChevronRight,
  Scale,
  Ruler,
  Clock,
  Zap,
  CheckCircle2,
  Volume2,
  VolumeX
} from 'lucide-react';

const NativeAlarm = registerPlugin('NativeAlarm');

const STORAGE_KEY = 'apexpulse_v1_state';

const DEFAULT_WORKOUT = [
  {
    id: 'ex-1',
    name: 'Supino Reto com Halteres',
    muscle: 'Peitoral',
    sets: [
      { id: 's-1', type: 'AQ', weight: 16, reps: 12, rir: 3, done: false },
      { id: 's-2', type: 'SV', weight: 26, reps: 8, rir: 0, done: false },
      { id: 's-3', type: 'SV', weight: 26, reps: 7, rir: 1, done: false }
    ]
  },
  {
    id: 'ex-2',
    name: 'Puxada Frontal Aberta',
    muscle: 'Dorsais',
    sets: [
      { id: 's-4', type: 'AQ', weight: 35, reps: 12, rir: 3, done: false },
      { id: 's-5', type: 'SV', weight: 55, reps: 9, rir: 0, done: false }
    ]
  },
  {
    id: 'ex-3',
    name: 'Agachamento Livre',
    muscle: 'Quadríceps',
    sets: [
      { id: 's-6', type: 'AQ', weight: 40, reps: 10, rir: 3, done: false },
      { id: 's-7', type: 'SV', weight: 70, reps: 8, rir: 0, done: false },
      { id: 's-8', type: 'SV', weight: 70, reps: 7, rir: 1, done: false }
    ]
  },
  {
    id: 'ex-4',
    name: 'Elevação Lateral',
    muscle: 'Ombros',
    sets: [
      { id: 's-9', type: 'SV', weight: 10, reps: 12, rir: 0, done: false },
      { id: 's-10', type: 'SV', weight: 10, reps: 11, rir: 1, done: false }
    ]
  }
];

const DEFAULT_ALARMS = [
  {
    id: 'al-1',
    notiId: 1001,
    label: 'Despertar Rotativo (Turno)',
    time: '06:30',
    enabled: true,
    rotative: true,
    weekADays: [1],
    weekBDays: [0],
    xpReward: 50
  },
  {
    id: 'al-2',
    notiId: 1002,
    label: 'Treino & Pré-Treino',
    time: '17:30',
    enabled: true,
    rotative: false,
    weekADays: [1, 2, 4, 5],
    weekBDays: [1, 2, 4, 5],
    xpReward: 40
  }
];

const DEFAULT_STATE = {
  xp: 420,
  streak: 5,
  waterMl: 1200,
  waterGoal: 2500,
  steps: 4850,
  stepsGoal: 8000,
  workoutCompletedToday: false,
  exercises: DEFAULT_WORKOUT,
  currentRotationWeek: 'A',
  alarms: DEFAULT_ALARMS,
  profile: {
    name: 'Atleta',
    age: 24,
    height: 170,
    weight: 71.0,
    avatarUrl: '',
    avatarGradient: 'from-emerald-500 to-teal-700'
  }
};

const DAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const AVATAR_GRADIENTS = [
  'from-emerald-500 to-teal-700',
  'from-sky-500 to-indigo-700',
  'from-amber-500 to-orange-700',
  'from-rose-500 to-pink-700',
  'from-violet-500 to-purple-700'
];

const getNextOccurrence = (timeStr, activeDays) => {
  if (!activeDays || activeDays.length === 0) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);
  const now = new Date();

  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(hours, minutes, 0, 0);

    if (candidate <= now) continue;
    if (activeDays.includes(candidate.getDay())) {
      return candidate;
    }
  }
  return null;
};

export default function App() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STATE,
          ...parsed,
          alarms: (parsed.alarms || DEFAULT_ALARMS).map((a, idx) => ({
            ...a,
            notiId: a.notiId || 1000 + idx + 1
          }))
        };
      }
    } catch (e) {
      console.error('Erro ao carregar dados:', e);
    }
    return DEFAULT_STATE;
  });

  const [activeTab, setActiveTab] = useState('today');
  const [toast, setToast] = useState(null);
  const [ringingAlarm, setRingingAlarm] = useState(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const [restSeconds, setRestSeconds] = useState(0);
  const [restActive, setRestActive] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseMuscle, setNewExerciseMuscle] = useState('Geral');
  const [showAddExercise, setShowAddExercise] = useState(false);

  const [showAddAlarm, setShowAddAlarm] = useState(false);
  const [newAlarmLabel, setNewAlarmLabel] = useState('');
  const [newAlarmTime, setNewAlarmTime] = useState('07:00');
  const [newAlarmRotative, setNewAlarmRotative] = useState(true);
  const [newAlarmWeekA, setNewAlarmWeekA] = useState([1]);
  const [newAlarmWeekB, setNewAlarmWeekB] = useState([0]);

  const fileInputRef = useRef(null);
  const audioCtxRef = useRef(null);
  const alarmIntervalRef = useRef(null);

  const isNativeAndroid = () => {
    try {
      return Boolean(window.Capacitor && window.Capacitor.isNativePlatform?.());
    } catch {
      return false;
    }
  };

  const stopAlarmAudio = async () => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch (e) {}
      audioCtxRef.current = null;
    }
    if (isNativeAndroid()) {
      try {
        await NativeAlarm.stopRinging();
      } catch (e) {}
    }
  };

  const playBeepPattern = () => {
    if (soundMuted) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      audioCtxRef.current = ctx;

      const triggerChime = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
        const now = audioCtxRef.current.currentTime;
        const freqs = [880, 1174.66];
        freqs.forEach((freq, idx) => {
          const osc = audioCtxRef.current.createOscillator();
          const gain = audioCtxRef.current.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.16);

          gain.gain.setValueAtTime(0.001, now + idx * 0.16);
          gain.gain.exponentialRampToValueAtTime(0.25, now + idx * 0.16 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.28);

          osc.connect(gain);
          gain.connect(audioCtxRef.current.destination);

          osc.start(now + idx * 0.16);
          osc.stop(now + idx * 0.16 + 0.3);
        });
      };

      triggerChime();
      alarmIntervalRef.current = setInterval(triggerChime, 950);
    } catch (e) {
      console.error('Erro ao reproduzir áudio do alarme:', e);
    }
  };

  useEffect(() => {
    if (ringingAlarm && !soundMuted) {
      if (!isNativeAndroid()) {
        playBeepPattern();
      }
      if (navigator.vibrate) {
        navigator.vibrate([400, 200, 400, 200, 600]);
      }
    } else {
      stopAlarmAudio();
    }
    return () => {
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
    };
  }, [ringingAlarm, soundMuted]);

  // Verifica se o app foi aberto pelo alarme nativo tocando (tela cheia / notificação)
  useEffect(() => {
    const checkRingingFromNative = async () => {
      if (!isNativeAndroid()) return;
      try {
        const res = await NativeAlarm.getActiveAlarm();
        if (res && res.ringing) {
          setSoundMuted(false);
          setRingingAlarm({
            id: res.alarmId || 'native',
            label: res.title || 'Alarme ApexPulse',
            time: res.time || '',
            xpReward: 50
          });
        }
      } catch (e) {}
    };

    checkRingingFromNative();
    const onFocus = () => checkRingingFromNative();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  useEffect(() => {
    const setupNativeNotifications = async () => {
      try {
        if (!isNativeAndroid()) return;

        await LocalNotifications.createChannel({
          id: 'apexpulse_alarms',
          name: 'Alarmes ApexPulse',
          description: 'Alertas sonoros e notificações dos alarmes rotativos',
          importance: 5,
          visibility: 1,
          vibration: true
        });

        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          await LocalNotifications.requestPermissions();
        }
      } catch (e) {
        console.error('Erro ao configurar notificações nativas:', e);
      }
    };

    setupNativeNotifications();

    const listenerPromise = LocalNotifications.addListener('localNotificationReceived', (notif) => {
      const alarmId = notif.extra?.alarmId;
      const found = state.alarms.find((a) => a.id === alarmId);
      setSoundMuted(false);
      setRingingAlarm(
        found || {
          id: alarmId || 'native',
          label: notif.body || notif.title || 'Alarme',
          time: notif.extra?.time || '',
          xpReward: 50
        }
      );
    });

    return () => {
      listenerPromise.then((l) => l.remove()).catch(() => {});
    };
  }, []);

  // Sincroniza o agendamento nativo (AlarmManager + AlarmForegroundService) no Android
  useEffect(() => {
    const syncNativeAlarms = async () => {
      try {
        if (!isNativeAndroid()) return;

        const scheduledList = [];
        for (const al of state.alarms) {
          if (!al.enabled) continue;
          const activeDays = al.rotative
            ? state.currentRotationWeek === 'A'
              ? al.weekADays
              : al.weekBDays
            : al.weekADays;

          const nextDate = getNextOccurrence(al.time, activeDays);
          if (nextDate) {
            scheduledList.push({
              id: al.notiId || Math.floor(Math.random() * 100000),
              alarmId: al.id,
              title: al.label,
              time: al.time,
              triggerAtMillis: nextDate.getTime()
            });
          }
        }

        await NativeAlarm.syncAlarms({ alarms: scheduledList });
      } catch (e) {
        console.error('Erro ao sincronizar AlarmManager nativo:', e);
      }
    };

    syncNativeAlarms();
  }, [state.alarms, state.currentRotationWeek]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Erro ao salvar dados:', e);
    }
  }, [state]);

  useEffect(() => {
    if (!restActive || restSeconds <= 0) {
      if (restSeconds === 0 && restActive) {
        setRestActive(false);
        triggerToast('Descanso finalizado! Próxima série.');
      }
      return;
    }
    const timer = setInterval(() => {
      setRestSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [restActive, restSeconds]);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      if (now.getSeconds() !== 0) return;
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${hh}:${mm}`;
      const todayDay = now.getDay();

      const matched = state.alarms.find((al) => {
        if (!al.enabled || al.time !== currentTime) return false;
        const activeDays = al.rotative
          ? state.currentRotationWeek === 'A'
            ? al.weekADays
            : al.weekBDays
          : al.weekADays;
        return activeDays.includes(todayDay);
      });

      if (matched) {
        setSoundMuted(false);
        setRingingAlarm(matched);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [state.alarms, state.currentRotationWeek]);

  const triggerToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const addXp = (amount, reason) => {
    setState((prev) => ({ ...prev, xp: prev.xp + amount }));
    triggerToast(`+${amount} XP • ${reason}`);
  };

  const level = Math.floor(state.xp / 500) + 1;
  const xpInCurrentLevel = state.xp % 500;
  const levelProgress = Math.min(100, (xpInCurrentLevel / 500) * 100);

  const heightMeters = (state.profile.height || 170) / 100;
  const bmi = heightMeters > 0 ? (state.profile.weight / (heightMeters * heightMeters)).toFixed(1) : '0.0';
  const recommendedWater = Math.round((state.profile.weight || 70) * 35);

  const getBmiLabel = (val) => {
    const n = parseFloat(val);
    if (n < 18.5) return { text: 'Abaixo do peso', color: 'text-sky-400' };
    if (n < 25) return { text: 'Peso ideal', color: 'text-emerald-400' };
    if (n < 30) return { text: 'Sobrepeso', color: 'text-amber-400' };
    return { text: 'Obesidade', color: 'text-rose-400' };
  };

  const addWater = (ml) => {
    setState((prev) => {
      const next = prev.waterMl + ml;
      const hitGoalNow = prev.waterMl < prev.waterGoal && next >= prev.waterGoal;
      if (hitGoalNow) {
        setTimeout(() => addXp(100, 'Meta de água atingida!'), 150);
      }
      return { ...prev, waterMl: next };
    });
  };

  const undoWater = () => {
    setState((prev) => ({
      ...prev,
      waterMl: Math.max(0, prev.waterMl - 250)
    }));
  };

  const addSteps = (count) => {
    setState((prev) => {
      const next = prev.steps + count;
      const hitGoalNow = prev.steps < prev.stepsGoal && next >= prev.stepsGoal;
      if (hitGoalNow) {
        setTimeout(() => addXp(120, 'Meta diária de passos!'), 150);
      }
      return { ...prev, steps: next };
    });
  };

  const toggleSetDone = (exId, setId) => {
    setState((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s;
            const nextDone = !s.done;
            if (nextDone) {
              setRestSeconds(90);
              setRestActive(true);
            }
            return { ...s, done: nextDone };
          })
        };
      })
    }));
  };

  const updateSetField = (exId, setId, field, value) => {
    setState((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === setId ? { ...s, [field]: Number(value) || 0 } : s
          )
        };
      })
    }));
  };

  const addSetToExercise = (exId, type = 'SV') => {
    setState((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exId) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: `s-${Date.now()}`,
              type,
              weight: lastSet ? lastSet.weight : 20,
              reps: lastSet ? lastSet.reps : 10,
              rir: type === 'AQ' ? 3 : 0,
              done: false
            }
          ]
        };
      })
    }));
  };

  const addExercise = () => {
    if (!newExerciseName.trim()) return;
    setState((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        {
          id: `ex-${Date.now()}`,
          name: newExerciseName.trim(),
          muscle: newExerciseMuscle,
          sets: [
            { id: `s-${Date.now()}-1`, type: 'AQ', weight: 15, reps: 12, rir: 3, done: false },
            { id: `s-${Date.now()}-2`, type: 'SV', weight: 25, reps: 8, rir: 0, done: false }
          ]
        }
      ]
    }));
    setNewExerciseName('');
    setShowAddExercise(false);
    triggerToast('Exercício adicionado à ficha');
  };

  const removeExercise = (exId) => {
    setState((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((e) => e.id !== exId)
    }));
  };

  const finishWorkout = () => {
    if (!state.workoutCompletedToday) {
      setState((prev) => ({
        ...prev,
        workoutCompletedToday: true,
        streak: prev.streak + 1,
        xp: prev.xp + 200
      }));
      triggerToast('+200 XP • Treino concluído e ofensiva aumentada!');
    } else {
      triggerToast('Treino já registrado hoje!');
    }
  };

  const resetWorkoutChecks = () => {
    setState((prev) => ({
      ...prev,
      workoutCompletedToday: false,
      exercises: prev.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s, done: false }))
      }))
    }));
    triggerToast('Séries desmarcadas para novo treino');
  };

  const toggleAlarm = (id) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.map((al) =>
        al.id === id ? { ...al, enabled: !al.enabled } : al
      )
    }));
  };

  const toggleAlarmDay = (alarmId, weekType, dayIndex) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.map((al) => {
        if (al.id !== alarmId) return al;
        const key = weekType === 'A' ? 'weekADays' : 'weekBDays';
        const exists = al[key].includes(dayIndex);
        const updated = exists
          ? al[key].filter((d) => d !== dayIndex)
          : [...al[key], dayIndex].sort();
        return { ...al, [key]: updated };
      })
    }));
  };

  const createNewAlarm = () => {
    if (!newAlarmLabel.trim()) return;
    const alarm = {
      id: `al-${Date.now()}`,
      notiId: Math.floor(10000 + Math.random() * 80000),
      label: newAlarmLabel.trim(),
      time: newAlarmTime,
      enabled: true,
      rotative: newAlarmRotative,
      weekADays: newAlarmWeekA,
      weekBDays: newAlarmRotative ? newAlarmWeekB : newAlarmWeekA,
      xpReward: 50
    };
    setState((prev) => ({ ...prev, alarms: [...prev.alarms, alarm] }));
    setNewAlarmLabel('');
    setShowAddAlarm(false);
    triggerToast('Alarme nativo criado e agendado');
  };

  const deleteAlarm = (id) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.filter((a) => a.id !== id)
    }));
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, avatarUrl: reader.result }
      }));
      triggerToast('Foto de perfil salva');
    };
    reader.readAsDataURL(file);
  };

  const testNativeRing = async (al) => {
    setSoundMuted(false);
    setRingingAlarm(al);
    if (isNativeAndroid()) {
      try {
        await NativeAlarm.testRingNow({
          alarmId: al.id,
          title: al.label,
          time: al.time
        });
      } catch (e) {}
    }
  };

  const waterPercent = Math.min(100, Math.round((state.waterMl / state.waterGoal) * 100));
  const stepsPercent = Math.min(100, Math.round((state.steps / state.stepsGoal) * 100));
  const totalSets = state.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const doneSets = state.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.done).length,
    0
  );

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 pb-28 max-w-md mx-auto relative border-x border-zinc-900">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-medium backdrop-blur-md">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {ringingAlarm && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
          <div className="w-24 h-24 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mb-6 animate-bounce">
            <BellRing className="w-12 h-12 text-emerald-400" />
          </div>
          <span className="text-xs uppercase tracking-widest text-emerald-400 font-semibold mb-2">
            Semana {state.currentRotationWeek} • Alarme Ativo
          </span>
          <h2 className="text-5xl font-bold tabular-nums tracking-tight mb-2">
            {ringingAlarm.time}
          </h2>
          <p className="text-zinc-400 text-base mb-6">{ringingAlarm.label}</p>

          <button
            onClick={() => setSoundMuted((m) => !m)}
            className="mb-6 px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center gap-2"
          >
            {soundMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-rose-400" />
                <span>Som silenciado (toque para ativar)</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span>Toque ativo (toque para silenciar)</span>
              </>
            )}
          </button>

          <button
            onClick={async () => {
              await stopAlarmAudio();
              addXp(ringingAlarm.xpReward || 50, 'Despertar pontual');
              setRingingAlarm(null);
            }}
            className="w-full max-w-xs py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-base transition active:scale-95"
          >
            Confirmar Despertar (+{ringingAlarm.xpReward || 50} XP)
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#09090B]/85 backdrop-blur-xl border-b border-zinc-900 px-5 pt-5 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab('profile')}
              className="relative w-12 h-12 rounded-full p-0.5 bg-gradient-to-tr from-emerald-500 to-teal-300 shrink-0"
            >
              <div className="w-full h-full rounded-full bg-zinc-950 overflow-hidden flex items-center justify-center">
                {state.profile.avatarUrl ? (
                  <img
                    src={state.profile.avatarUrl}
                    alt="Perfil"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${state.profile.avatarGradient} flex items-center justify-center text-white font-bold text-base`}
                  >
                    {(state.profile.name || 'A')[0].toUpperCase()}
                  </div>
                )}
              </div>
              <span className="absolute -bottom-1 -right-1 bg-zinc-950 border border-emerald-500/50 text-emerald-400 text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                Nv.{level}
              </span>
            </button>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-base text-zinc-100">
                  {state.profile.name || 'Atleta'}
                </h1>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
                  Semana {state.currentRotationWeek}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <div className="w-28 h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${levelProgress}%` }}
                  />
                </div>
                <span className="text-[11px] text-zinc-400 tabular-nums">
                  {xpInCurrentLevel}/500 XP
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-800/80 px-3 py-1.5 rounded-full">
            <Flame className="w-4 h-4 text-orange-400 fill-orange-400/20" />
            <span className="text-xs font-bold tabular-nums text-zinc-100">
              {state.streak}d
            </span>
          </div>
        </div>
      </header>

      <main className="px-5 pt-5 space-y-5">
        {activeTab === 'today' && (
          <>
            <section className="grid grid-cols-3 gap-2.5">
              <div className="bg-zinc-900/60 border border-zinc-800/70 rounded-2xl p-3">
                <div className="flex items-center gap-1.5 text-zinc-400 text-[11px] mb-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Total XP</span>
                </div>
                <p className="text-lg font-bold tabular-nums text-zinc-100">
                  {state.xp}
                </p>
              </div>

              <div className="bg-zinc-900/60 border border-zinc-800/70 rounded-2xl p-3">
                <div className="flex items-center gap-1.5 text-zinc-400 text-[11px] mb-1">
                  <Dumbbell className="w-3.5 h-3.5 text-violet-400" />
                  <span>Séries</span>
                </div>
                <p className="text-lg font-bold tabular-nums text-zinc-100">
                  {doneSets}/{totalSets}
                </p>
              </div>

              <div className="bg-zinc-900/60 border border-zinc-800/70 rounded-2xl p-3">
                <div className="flex items-center gap-1.5 text-zinc-400 text-[11px] mb-1">
                  <Scale className="w-3.5 h-3.5 text-sky-400" />
                  <span>Peso</span>
                </div>
                <p className="text-lg font-bold tabular-nums text-zinc-100">
                  {state.profile.weight}kg
                </p>
              </div>
            </section>

            <section className="bg-zinc-900/60 border border-zinc-800/70 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
                    <Droplets className="w-5 h-5 text-sky-400" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-sm text-zinc-100">Hidratação Diária</h2>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {state.waterMl} / {state.waterGoal} ml ({waterPercent}%)
                    </p>
                  </div>
                </div>
                <button
                  onClick={undoWater}
                  title="Desfazer 250ml"
                  className="p-2 rounded-xl bg-zinc-800/70 text-zinc-400 hover:text-zinc-200 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="w-full h-3 bg-zinc-950 rounded-full overflow-hidden mb-4 border border-zinc-800/60">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 rounded-full transition-all duration-500"
                  style={{ width: `${waterPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[200, 350, 500].map((ml) => (
                  <button
                    key={ml}
                    onClick={() => addWater(ml)}
                    className="py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-sky-300 text-xs font-semibold tabular-nums transition active:scale-95"
                  >
                    +{ml} ml
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-zinc-900/60 border border-zinc-800/70 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                    <Footprints className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-sm text-zinc-100">Meta de Passos</h2>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {state.steps.toLocaleString('pt-BR')} / {state.stepsGoal.toLocaleString('pt-BR')} passos
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-emerald-400 tabular-nums">
                  {stepsPercent}%
                </span>
              </div>

              <div className="w-full h-3 bg-zinc-950 rounded-full overflow-hidden mb-3 border border-zinc-800/60">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                  style={{ width: `${stepsPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-4 tabular-nums">
                <span>≈ {(state.steps * 0.00075).toFixed(2)} km percorridos</span>
                <span>≈ {Math.round(state.steps * 0.04)} kcal</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => addSteps(1000)}
                  className="py-2.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-800 border border-zinc-700/60 text-zinc-200 text-xs font-semibold tabular-nums transition active:scale-95"
                >
                  +1.000 passos
                </button>
                <button
                  onClick={() => addSteps(2500)}
                  className="py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold tabular-nums transition active:scale-95"
                >
                  +2.500 passos
                </button>
              </div>
            </section>

            <section className="bg-zinc-900/60 border border-zinc-800/70 rounded-3xl p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <Dumbbell className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-zinc-100">
                    {state.workoutCompletedToday ? 'Treino Concluído!' : 'Treino de Hoje'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {doneSets} de {totalSets} séries concluídas
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('workout')}
                className="px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-zinc-950 font-semibold text-xs flex items-center gap-1 transition"
              >
                <span>Abrir</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </section>
          </>
        )}

        {activeTab === 'workout' && (
          <>
            <section className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <span className="text-[11px] text-zinc-400 block">Descanso entre séries</span>
                  <span className="text-xl font-bold tabular-nums text-zinc-100">
                    {String(Math.floor(restSeconds / 60)).padStart(2, '0')}:
                    {String(restSeconds % 60).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {[60, 90, 120].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => {
                      setRestSeconds(sec);
                      setRestActive(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium tabular-nums text-zinc-200"
                  >
                    {sec}s
                  </button>
                ))}
                {restActive && (
                  <button
                    onClick={() => setRestActive(false)}
                    className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                )}
              </div>
            </section>

            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base text-zinc-100">Ficha de Treino</h2>
                <p className="text-xs text-zinc-400">AQ = Aquecimento • SV = Série Válida</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={resetWorkoutChecks}
                  title="Reiniciar séries"
                  className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowAddExercise(!showAddExercise)}
                  className="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-emerald-400 text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>Exercício</span>
                </button>
              </div>
            </div>

            {showAddExercise && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <input
                  type="text"
                  placeholder="Nome do exercício (ex: Rosca Direta)"
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Grupo muscular"
                    value={newExerciseMuscle}
                    onChange={(e) => setNewExerciseMuscle(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={addExercise}
                    className="px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-xs"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {state.exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-400">
                        {ex.muscle}
                      </span>
                      <h3 className="font-semibold text-sm text-zinc-100">{ex.name}</h3>
                    </div>
                    <button
                      onClick={() => removeExercise(ex.id)}
                      className="text-zinc-600 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-1.5 text-[10px] text-zinc-500 font-medium px-1">
                    <span className="col-span-2">Tipo</span>
                    <span className="col-span-3 text-center">Carga (kg)</span>
                    <span className="col-span-3 text-center">Reps</span>
                    <span className="col-span-2 text-center">RIR</span>
                    <span className="col-span-2 text-right">Ok</span>
                  </div>

                  <div className="space-y-2">
                    {ex.sets.map((s) => (
                      <div
                        key={s.id}
                        className={`grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-xl border transition ${
                          s.done
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-zinc-950/70 border-zinc-800/70'
                        }`}
                      >
                        <div className="col-span-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-1 rounded-md ${
                              s.type === 'AQ'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-violet-500/15 text-violet-300'
                            }`}
                          >
                            {s.type}
                          </span>
                        </div>

                        <div className="col-span-3">
                          <input
                            type="number"
                            value={s.weight}
                            onChange={(e) =>
                              updateSetField(ex.id, s.id, 'weight', e.target.value)
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-xs font-semibold tabular-nums text-zinc-100"
                          />
                        </div>

                        <div className="col-span-3">
                          <input
                            type="number"
                            value={s.reps}
                            onChange={(e) =>
                              updateSetField(ex.id, s.id, 'reps', e.target.value)
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-xs font-semibold tabular-nums text-zinc-100"
                          />
                        </div>

                        <div className="col-span-2">
                          <input
                            type="number"
                            value={s.rir}
                            onChange={(e) =>
                              updateSetField(ex.id, s.id, 'rir', e.target.value)
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-xs font-semibold tabular-nums text-zinc-100"
                          />
                        </div>

                        <div className="col-span-2 flex justify-end">
                          <button
                            onClick={() => toggleSetDone(ex.id, s.id)}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                              s.done
                                ? 'bg-emerald-500 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => addSetToExercise(ex.id, 'AQ')}
                      className="flex-1 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-amber-400 font-medium"
                    >
                      + Série AQ
                    </button>
                    <button
                      onClick={() => addSetToExercise(ex.id, 'SV')}
                      className="flex-1 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-violet-300 font-medium"
                    >
                      + Série Válida
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={finishWorkout}
              className={`w-full py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition active:scale-95 ${
                state.workoutCompletedToday
                  ? 'bg-zinc-800 text-emerald-400 border border-emerald-500/30'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {state.workoutCompletedToday
                  ? 'Treino de Hoje Registrado (+200 XP)'
                  : 'Concluir Treino (+200 XP)'}
              </span>
            </button>
          </>
        )}

        {activeTab === 'alarms' && (
          <>
            <section className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  <h2 className="font-semibold text-sm text-zinc-100">Ciclo Semanal Ativo</h2>
                </div>
                <span className="text-[11px] text-zinc-400">Alterna a cada semana</span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 rounded-2xl border border-zinc-800/80">
                {['A', 'B'].map((wk) => (
                  <button
                    key={wk}
                    onClick={() =>
                      setState((prev) => ({ ...prev, currentRotationWeek: wk }))
                    }
                    className={`py-2.5 rounded-xl text-xs font-bold transition ${
                      state.currentRotationWeek === wk
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Semana {wk}
                  </button>
                ))}
              </div>
            </section>

            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-zinc-100">Meus Alarmes</h3>
              <button
                onClick={() => setShowAddAlarm(!showAddAlarm)}
                className="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-emerald-400 text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Alarme</span>
              </button>
            </div>

            {showAddAlarm && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-4 space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nome (ex: Escala Rotativa)"
                    value={newAlarmLabel}
                    onChange={(e) => setNewAlarmLabel(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-100"
                  />
                  <input
                    type="time"
                    value={newAlarmTime}
                    onChange={(e) => setNewAlarmTime(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm font-bold tabular-nums text-zinc-100"
                  />
                </div>

                <label className="flex items-center justify-between text-xs text-zinc-300">
                  <span>Ativar modo rotativo (Semana A / Semana B)</span>
                  <input
                    type="checkbox"
                    checked={newAlarmRotative}
                    onChange={(e) => setNewAlarmRotative(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>

                <div>
                  <span className="text-[11px] text-zinc-400 block mb-1.5">
                    {newAlarmRotative ? 'Dias na Semana A:' : 'Dias da semana:'}
                  </span>
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS_SHORT.map((d, idx) => {
                      const active = newAlarmWeekA.includes(idx);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setNewAlarmWeekA((prev) =>
                              prev.includes(idx)
                                ? prev.filter((x) => x !== idx)
                                : [...prev, idx]
                            )
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                            active
                              ? 'bg-emerald-500 text-zinc-950'
                              : 'bg-zinc-950 text-zinc-400 border border-zinc-800'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {newAlarmRotative && (
                  <div>
                    <span className="text-[11px] text-zinc-400 block mb-1.5">
                      Dias na Semana B:
                    </span>
                    <div className="grid grid-cols-7 gap-1">
                      {DAYS_SHORT.map((d, idx) => {
                        const active = newAlarmWeekB.includes(idx);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              setNewAlarmWeekB((prev) =>
                                prev.includes(idx)
                                  ? prev.filter((x) => x !== idx)
                                  : [...prev, idx]
                              )
                            }
                            className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                              active
                                ? 'bg-sky-500 text-zinc-950'
                                : 'bg-zinc-950 text-zinc-400 border border-zinc-800'
                            }`}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  onClick={createNewAlarm}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs"
                >
                  Salvar Alarme
                </button>
              </div>
            )}

            <div className="space-y-3">
              {state.alarms.map((al) => (
                <div
                  key={al.id}
                  className={`bg-zinc-900/60 border rounded-3xl p-5 space-y-4 transition ${
                    al.enabled ? 'border-zinc-800' : 'border-zinc-900 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-3xl font-bold tabular-nums tracking-tight text-zinc-100">
                          {al.time}
                        </span>
                        {al.rotative && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Rotativo
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">{al.label}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => testNativeRing(al)}
                        title="Testar toque nativo agora"
                        className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                      >
                        <Bell className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => toggleAlarm(al.id)}
                        className={`w-12 h-7 rounded-full p-1 transition ${
                          al.enabled ? 'bg-emerald-500' : 'bg-zinc-800'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-zinc-950 transition-transform ${
                            al.enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold block mb-1">
                        {al.rotative ? 'Semana A' : 'Dias Ativos'}
                      </span>
                      <div className="grid grid-cols-7 gap-1">
                        {DAYS_SHORT.map((d, idx) => {
                          const active = al.weekADays.includes(idx);
                          return (
                            <button
                              key={d}
                              onClick={() => toggleAlarmDay(al.id, 'A', idx)}
                              className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                                active
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-zinc-950/60 text-zinc-500 border border-zinc-800/60'
                              }`}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {al.rotative && (
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold block mb-1">
                          Semana B
                        </span>
                        <div className="grid grid-cols-7 gap-1">
                          {DAYS_SHORT.map((d, idx) => {
                            const active = al.weekBDays.includes(idx);
                            return (
                              <button
                                key={d}
                                onClick={() => toggleAlarmDay(al.id, 'B', idx)}
                                className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                                  active
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                    : 'bg-zinc-950/60 text-zinc-500 border border-zinc-800/60'
                                }`}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-zinc-800/60">
                    <span className="text-[11px] text-zinc-500">
                      Bônus ao despertar: +{al.xpReward} XP
                    </span>
                    <button
                      onClick={() => deleteAlarm(al.id)}
                      className="text-xs text-zinc-500 hover:text-rose-400"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'profile' && (
          <>
            <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-6 flex flex-col items-center text-center">
              <div className="relative mb-4">
                <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-tr from-emerald-500 to-teal-300">
                  <div className="w-full h-full rounded-full bg-zinc-950 overflow-hidden flex items-center justify-center">
                    {state.profile.avatarUrl ? (
                      <img
                        src={state.profile.avatarUrl}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${state.profile.avatarGradient} flex items-center justify-center text-white font-bold text-3xl`}
                      >
                        {(state.profile.name || 'A')[0].toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center shadow-lg border-2 border-zinc-950"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>

              <input
                type="text"
                value={state.profile.name}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, name: e.target.value }
                  }))
                }
                className="bg-transparent text-center font-bold text-lg text-zinc-100 border-b border-transparent focus:border-emerald-500 focus:outline-none pb-1"
              />
              <span className="text-xs text-zinc-400 mt-1">
                Nível {level} • {state.xp} XP acumulados
              </span>

              <div className="flex items-center gap-2 mt-4">
                {AVATAR_GRADIENTS.map((grad) => (
                  <button
                    key={grad}
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, avatarUrl: '', avatarGradient: grad }
                      }))
                    }
                    className={`w-6 h-6 rounded-full bg-gradient-to-br ${grad} border-2 ${
                      !state.profile.avatarUrl && state.profile.avatarGradient === grad
                        ? 'border-white scale-110'
                        : 'border-transparent opacity-70'
                    }`}
                  />
                ))}
              </div>
            </section>

            <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 space-y-4">
              <h3 className="font-semibold text-sm text-zinc-100">Dados Biométricos</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-2xl p-3.5">
                  <label className="text-[11px] text-zinc-400 block mb-1">Idade (anos)</label>
                  <input
                    type="number"
                    value={state.profile.age}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, age: Number(e.target.value) || 0 }
                      }))
                    }
                    className="w-full bg-transparent text-xl font-bold tabular-nums text-zinc-100 focus:outline-none"
                  />
                </div>

                <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-2xl p-3.5">
                  <label className="text-[11px] text-zinc-400 flex items-center gap-1 mb-1">
                    <Ruler className="w-3 h-3 text-emerald-400" />
                    <span>Altura (cm)</span>
                  </label>
                  <input
                    type="number"
                    value={state.profile.height}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, height: Number(e.target.value) || 0 }
                      }))
                    }
                    className="w-full bg-transparent text-xl font-bold tabular-nums text-zinc-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-zinc-400 block">Peso Corporal (kg)</span>
                  <span className="text-2xl font-bold tabular-nums text-zinc-100">
                    {Number(state.profile.weight).toFixed(1)} kg
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        profile: {
                          ...prev.profile,
                          weight: Math.max(30, Number((prev.profile.weight - 0.1).toFixed(1)))
                        }
                      }))
                    }
                    className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-200 active:scale-95"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        profile: {
                          ...prev.profile,
                          weight: Number((prev.profile.weight + 0.1).toFixed(1))
                        }
                      }))
                    }
                    className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-200 active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="bg-zinc-950/60 border border-zinc-800/60 rounded-2xl p-3.5">
                  <span className="text-[11px] text-zinc-400 block">IMC Calculado</span>
                  <span className="text-lg font-bold tabular-nums text-zinc-100">{bmi}</span>
                  <span className={`text-[11px] block mt-0.5 ${getBmiLabel(bmi).color}`}>
                    {getBmiLabel(bmi).text}
                  </span>
                </div>

                <div className="bg-zinc-950/60 border border-zinc-800/60 rounded-2xl p-3.5 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-zinc-400 block">Água Ideal (35ml/kg)</span>
                    <span className="text-lg font-bold tabular-nums text-sky-400">
                      {recommendedWater} ml
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setState((prev) => ({ ...prev, waterGoal: recommendedWater }));
                      triggerToast(`Meta de água ajustada para ${recommendedWater} ml`);
                    }}
                    className="mt-2 text-[11px] font-semibold text-emerald-400 hover:underline text-left"
                  >
                    Aplicar meta →
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-[#09090B]/90 backdrop-blur-xl border-t border-zinc-900 px-4 py-2.5 z-40">
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'today', label: 'Hoje', icon: Flame },
            { id: 'workout', label: 'Treino', icon: Dumbbell },
            { id: 'alarms', label: 'Alarmes', icon: AlarmClock },
            { id: 'profile', label: 'Perfil', icon: User }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${
                  active
                    ? 'text-emerald-400 bg-emerald-500/10'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="w-5 h-5 mb-1" />
                <span className="text-[11px] font-medium">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
