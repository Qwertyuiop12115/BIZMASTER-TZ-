import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';

const INTRO_AUDIO_SRC = '/src/assets/audio/bizmaster-intro-sw.mp3';

const INTRO_TRANSCRIPT_SW = [
  'Karibu kwenye BIZMASTER TZ — mfumo wa kisasa na rahisi wa kusimamia biashara yako hapa Tanzania.',
  'Kwa wamiliki wa maduka, biashara ndogo na za kati, BIZMASTER TZ inakuondolea mzigo wa madaftari ya karatasi na kukupa udhibiti kamili wa biashara yako moja kwa moja kwenye simu au kompyuta yako.',
  'Ukiwa na BIZMASTER TZ, unaweza kurekodi mauzo haraka hata kwa kutumia Barcode Scanner, kuchapisha risiti, na kuwatumia wateja wako risiti au taarifa za madeni kupitia WhatsApp.',
  'Pia unaweza kufuatilia bidhaa zilizopo dukani, kusimamia wateja na madeni yao, kurekodi matumizi ya kila siku, na kuwasimamia wasambazaji wako.',
  'Zaidi ya yote, unapata ripoti za faida na mauzo zinazoeleweka kirahisi, msaada wa BIZMASTER AI, pamoja na sehemu ya Mafunzo ya hatua kwa hatua kwa Kiswahili.',
  'Anza leo kwa kufungua akaunti yako, na uipe biashara yako mpangilio, uwazi, na nguvu ya kukua. BIZMASTER TZ — Biashara Yako, Udhibiti Wako.',
];

interface IntroAudioPlayerProps {
  /** Optional language hint for UI labels (audio narration is always Kiswahili). */
  uiLanguage?: 'sw' | 'en';
  className?: string;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function IntroAudioPlayer({
  uiLanguage = 'sw',
  className = '',
}: IntroAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(65);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [showTranscript, setShowTranscript] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [speechActive, setSpeechActive] = useState(false);

  const isEn = uiLanguage === 'en';
  const labels = {
    eyebrow: isEn ? 'Audio Overview · Kiswahili' : 'Maelezo kwa Sauti · Kiswahili',
    title: isEn
      ? 'Hear what BIZMASTER TZ is and why it matters'
      : 'Sikiliza BIZMASTER TZ inahusu nini na umuhimu wake',
    subtitle: isEn
      ? 'A 1-minute narrated walkthrough in Swahili covering sales, stock, receipts, WhatsApp, debts, and reports.'
      : 'Maelezo mafupi ya dakika 1 kuhusu mauzo, bidhaa, risiti, WhatsApp, madeni na ripoti za biashara.',
    play: isEn ? 'Listen Now' : 'Sikiliza Sasa',
    pause: isEn ? 'Pause' : 'Simamisha',
    replay: isEn ? 'Replay' : 'Rudia',
    showText: isEn ? 'Read transcript' : 'Soma maandishi',
    hideText: isEn ? 'Hide transcript' : 'Ficha maandishi',
    fallbackNote: isEn
      ? 'Audio file could not be loaded right now. You can read the transcript below or use your device voice.'
      : 'Faili ya sauti haijafunguka kwa sasa. Unaweza kusoma maandishi hapa chini au kutumia sauti ya simu yako.',
    fallbackSpeak: isEn ? 'Play with device voice' : 'Soma kwa sauti ya simu',
    fallbackStop: isEn ? 'Stop device voice' : 'Simamisha sauti',
  };

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || audioFailed) return;
    if (isPlaying) {
      el.pause();
    } else {
      try {
        await el.play();
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleReplay = async () => {
    const el = audioRef.current;
    if (!el || audioFailed) return;
    el.currentTime = 0;
    setCurrentTime(0);
    try {
      await el.play();
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    const el = audioRef.current;
    if (!el || audioFailed) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  const cycleSpeed = () => {
    setPlaybackRate((prev) => (prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1));
  };

  const toggleSpeechFallback = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speechActive) {
      window.speechSynthesis.cancel();
      setSpeechActive(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(INTRO_TRANSCRIPT_SW.join(' '));
    utterance.lang = 'sw-TZ';
    utterance.rate = 0.95;
    utterance.onend = () => setSpeechActive(false);
    utterance.onerror = () => setSpeechActive(false);
    window.speechSynthesis.cancel();
    setSpeechActive(true);
    window.speechSynthesis.speak(utterance);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50/90 p-5 sm:p-6 ${className}`}
    >
      <audio
        ref={audioRef}
        src={INTRO_AUDIO_SRC}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const next = e.currentTarget.duration;
          if (Number.isFinite(next) && next > 0) setDuration(next);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onError={() => {
          setAudioFailed(true);
          setIsPlaying(false);
        }}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Copy */}
        <div className="flex items-start gap-3.5 lg:max-w-md">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-white">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">
              {labels.eyebrow}
            </p>
            <h3 className="mt-0.5 font-display text-base font-bold leading-snug text-[#0B1F3A] sm:text-lg">
              {labels.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {labels.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Audio Controls */}
        <div className="flex-1 lg:max-w-xl">
          {!audioFailed ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#047857] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#065f46]"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" />
                      {labels.pause}
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      {labels.play}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleReplay()}
                  aria-label={labels.replay}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {labels.replay}
                </button>

                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-100"
                  aria-label="Playback speed"
                >
                  {playbackRate}x
                </button>

                <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium tabular-nums text-slate-500">
                  <Volume2 className="h-3.5 w-3.5 text-[#047857]" />
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              {/* Scrubber */}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={duration || 65}
                  step={0.1}
                  value={Math.min(currentTime, duration || 65)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label={isEn ? 'Audio progress' : 'Maendeleo ya sauti'}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#047857]"
                  style={{
                    background: `linear-gradient(to right, #047857 ${progressPct}%, #E2E8F0 ${progressPct}%)`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <p>{labels.fallbackNote}</p>
              {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                <button
                  type="button"
                  onClick={toggleSpeechFallback}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {speechActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {speechActive ? labels.fallbackStop : labels.fallbackSpeak}
                </button>
              )}
            </div>
          )}

          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setShowTranscript((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] transition-colors hover:text-[#047857]"
            >
              {showTranscript ? (
                <>
                  {labels.hideText}
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  {labels.showText}
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {showTranscript && (
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm leading-relaxed text-slate-700">
          {INTRO_TRANSCRIPT_SW.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>
      )}
    </div>
  );
}
