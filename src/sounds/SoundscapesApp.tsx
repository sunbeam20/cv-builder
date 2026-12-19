import { useEffect, useState, type FormEvent } from 'react'
import {
  Activity,
  Armchair,
  AudioLines,
  AudioWaveform,
  BookmarkPlus,
  Brain,
  CloudMoonRain,
  CloudRain,
  Flame,
  Moon,
  Mountain,
  Orbit,
  Pause,
  Play,
  Radio,
  Sailboat,
  Square,
  Timer,
  Trash2,
  Volume2,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { IconButton } from '../components/ui/inputs'
import { toast, useToastStore } from '../lib/toast'
import { soundscapeEngine } from './engine'
import { useSoundscapeEngine } from './playback'
import { useSoundscapeStore } from './store'
import {
  CHANNELS,
  DEFAULT_PRESET_ID,
  MAX_NAME_LENGTH,
  MAX_SAVED_MIXES,
  PRESETS,
  TIMER_OPTIONS,
  describeMix,
  emptyMix,
  findPreset,
  formatRemaining,
  isSilent,
  matchingPresetId,
  matchingSavedMixId,
  mixFromLevels,
  remainingMs,
  timerLabel,
  type ChannelId,
  type Mix,
  type TimerMinutes,
} from './model'

const CHANNEL_ICONS: Record<ChannelId, LucideIcon> = {
  rain: CloudRain,
  wind: Wind,
  ocean: Waves,
  fire: Flame,
  crickets: Moon,
  drone: Orbit,
  brown: Mountain,
  pink: AudioWaveform,
  white: Radio,
}

const PRESET_ICONS: Record<string, LucideIcon> = {
  'deep-focus': Brain,
  'rainy-night': CloudMoonRain,
  seaside: Sailboat,
  'cosy-fire': Armchair,
  'pure-noise': Activity,
}

const card = 'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm'
const sectionTitle = 'text-sm font-semibold text-slate-700 dark:text-slate-200'
const slider = 'w-full min-w-0 cursor-pointer accent-indigo-600 dark:accent-indigo-400'

/** Re-renders every second while `active`, for the timer countdown. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(Date.now())
    const first = window.setTimeout(tick, 0)
    const id = window.setInterval(tick, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [active])
  return now
}

function Equaliser({ playing }: { playing: boolean }) {
  const bars = [0.55, 0.95, 0.7, 0.4]
  return (
    <span aria-hidden className="flex h-5 items-end gap-0.5">
      {bars.map((height, index) => (
        <span
          key={index}
          style={{ height: `${height * 100}%`, animationDelay: `${index * 180}ms` }}
          className={`w-1 rounded-full ${
            playing ? 'animate-pulse bg-indigo-500 dark:bg-indigo-400 motion-reduce:animate-none' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        />
      ))}
    </span>
  )
}

export function SoundscapesApp() {
  const mix = useSoundscapeStore((s) => s.mix)
  const master = useSoundscapeStore((s) => s.master)
  const savedMixes = useSoundscapeStore((s) => s.savedMixes)
  const timerMinutes = useSoundscapeStore((s) => s.timerMinutes)
  const toggleChannel = useSoundscapeStore((s) => s.toggleChannel)
  const setChannelVolume = useSoundscapeStore((s) => s.setChannelVolume)
  const setMaster = useSoundscapeStore((s) => s.setMaster)
  const applyPreset = useSoundscapeStore((s) => s.applyPreset)
  const applySavedMix = useSoundscapeStore((s) => s.applySavedMix)
  const saveMix = useSoundscapeStore((s) => s.saveMix)
  const deleteMix = useSoundscapeStore((s) => s.deleteMix)
  const restoreMix = useSoundscapeStore((s) => s.restoreMix)
  const setTimerMinutes = useSoundscapeStore((s) => s.setTimerMinutes)

  const engine = useSoundscapeEngine()
  const { supported, playing } = engine
  const now = useNow(engine.endsAt !== null)
  const [mixName, setMixName] = useState('')

  // Keep the engine in step with the stored mix and volume. The engine
  // outlives this view, so nothing here stops playback on unmount.
  useEffect(() => {
    soundscapeEngine.setMix(mix)
  }, [mix])

  useEffect(() => {
    soundscapeEngine.setMaster(master)
  }, [master])

  const currentMix = (): Mix => useSoundscapeStore.getState().mix

  const startPlayback = (next: Mix) => {
    if (!supported) return
    soundscapeEngine.play(next, { master, timerMinutes })
  }

  const onPlayPause = () => {
    if (soundscapeEngine.isPlaying()) {
      soundscapeEngine.pause()
      return
    }
    if (isSilent(currentMix())) {
      applyPreset(DEFAULT_PRESET_ID)
      toast.info(`Starting with ${findPreset(DEFAULT_PRESET_ID)!.name}`, { key: 'soundscapes' })
    }
    startPlayback(currentMix())
  }

  const onToggleChannel = (id: ChannelId) => {
    toggleChannel(id)
    const next = currentMix()
    if (next[id].on && !soundscapeEngine.isPlaying()) startPlayback(next)
    else if (soundscapeEngine.isPlaying() && isSilent(next)) {
      soundscapeEngine.setMix(next)
      soundscapeEngine.pause()
    }
  }

  const onPreset = (presetId: string) => {
    if (applyPreset(presetId)) startPlayback(currentMix())
  }

  const onApplySaved = (id: string) => {
    if (applySavedMix(id)) startPlayback(currentMix())
  }

  const onTimer = (minutes: TimerMinutes) => {
    setTimerMinutes(minutes)
    soundscapeEngine.setSleepTimer(minutes)
  }

  const onSave = (event: FormEvent) => {
    event.preventDefault()
    const result = saveMix(mixName)
    if (result.status === 'empty') {
      toast.info('Turn on a sound first', { key: 'soundscapes' })
      return
    }
    if (result.status === 'full') {
      toast.error(`You can keep up to ${MAX_SAVED_MIXES} mixes`, { description: 'Delete one to make room.', key: 'soundscapes' })
      return
    }
    setMixName('')
    toast.success(result.status === 'updated' ? `Updated “${result.saved!.name}”` : `Saved “${result.saved!.name}”`, {
      key: 'soundscapes',
    })
  }

  const onDelete = (id: string) => {
    const removed = deleteMix(id)
    if (!removed) return
    useToastStore.getState().push({
      message: `Deleted “${removed.mix.name}”`,
      variant: 'info',
      duration: 6000,
      key: 'soundscapes',
      actions: [{ label: 'Undo', primary: true, onClick: () => restoreMix(removed.mix, removed.index) }],
    })
  }

  const activePreset = matchingPresetId(mix)
  const activeSaved = matchingSavedMixId(mix, savedMixes)
  const silent = isSilent(mix)

  let timerStatus: string
  if (engine.endsAt !== null) {
    const left = remainingMs(engine.endsAt, now)
    timerStatus = engine.fading ? 'Fading out…' : `Stops in ${formatRemaining(left)}`
  } else if (engine.pausedRemainingMs !== null) {
    timerStatus = `${formatRemaining(engine.pausedRemainingMs)} left on the timer`
  } else if (timerMinutes > 0) {
    timerStatus = `Stops ${timerMinutes} min after you press play`
  } else {
    timerStatus = 'Plays until you stop it'
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={AudioLines}
        title="Focus Soundscapes"
        subtitle="Mix calm, generated sounds. They keep playing while you use other tools."
      />

      <main className="mx-auto grid max-w-4xl grid-cols-1 gap-4 px-4 py-6">
        {!supported ? (
          <p
            role="status"
            className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 p-4 text-sm text-amber-700 dark:text-amber-300"
          >
            Your browser can't play generated audio. You can still set up and save mixes.
          </p>
        ) : null}

        <section aria-label="Player" className={`${card} flex min-w-0 flex-col gap-4`}>
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onPlayPause}
              disabled={!supported}
              aria-label={playing ? 'Pause' : 'Play'}
              className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {playing ? <Pause size={22} /> : <Play size={22} className="translate-x-0.5" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Equaliser playing={playing} />
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {playing ? 'Now playing' : 'Press play to start'}
                </p>
              </div>
              <p className="truncate text-base font-semibold text-slate-800 dark:text-slate-100">
                {describeMix(mix)}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {timerStatus}
              </p>
            </div>
            <IconButton title="Stop" onClick={() => soundscapeEngine.stop()} disabled={!supported}>
              <Square size={13} />
            </IconButton>
          </div>

          <label className="flex min-w-0 items-center gap-3 text-slate-500 dark:text-slate-400">
            <Volume2 size={16} className="shrink-0" aria-hidden />
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              aria-label="Master volume"
              aria-valuetext={`${Math.round(master * 100)}%`}
              value={Math.round(master * 100)}
              onChange={(e) => setMaster(Number(e.target.value) / 100)}
              className={slider}
            />
            <span className="w-9 shrink-0 text-right text-xs tabular-nums">{Math.round(master * 100)}%</span>
          </label>

          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Timer size={13} aria-hidden /> Stop after
            </p>
            <div role="group" aria-label="Sleep timer" className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {TIMER_OPTIONS.map((minutes) => {
                const selected = minutes === timerMinutes
                return (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onTimer(minutes)}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium transition ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {timerLabel(minutes)}
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        <section aria-labelledby="soundscape-presets" className="flex min-w-0 flex-col gap-2">
          <h2 id="soundscape-presets" className={sectionTitle}>
            Presets
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
            {PRESETS.map((preset) => {
              const Icon = PRESET_ICONS[preset.id] ?? AudioLines
              const active = preset.id === activePreset
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPreset(preset.id)}
                  className={`flex min-w-0 flex-col items-start gap-1.5 rounded-xl border p-3 text-left shadow-sm transition ${
                    active
                      ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950'
                      : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-700'
                  }`}
                >
                  <Icon size={17} className="text-indigo-600 dark:text-indigo-400" aria-hidden />
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{preset.name}</span>
                  <span className="text-[11px] leading-snug text-slate-400 dark:text-slate-500">{preset.description}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section aria-labelledby="soundscape-sounds" className="flex min-w-0 flex-col gap-2">
          <h2 id="soundscape-sounds" className={sectionTitle}>
            Sounds
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CHANNELS.map((channel) => {
              const Icon = CHANNEL_ICONS[channel.id]
              const setting = mix[channel.id]
              const percent = Math.round(setting.volume * 100)
              return (
                <div
                  key={channel.id}
                  className={`flex min-w-0 flex-col gap-2.5 rounded-xl border p-3 shadow-sm transition ${
                    setting.on
                      ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-700 dark:bg-indigo-950/60'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={setting.on}
                    aria-label={channel.label}
                    title={setting.on ? `Turn off ${channel.label}` : `Turn on ${channel.label}`}
                    onClick={() => onToggleChannel(channel.id)}
                    className="flex min-w-0 items-start gap-2.5 text-left"
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${
                        setting.on
                          ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <Icon size={17} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{channel.label}</span>
                      <span className="block text-[11px] leading-snug text-slate-400 dark:text-slate-500">{channel.description}</span>
                    </span>
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`${channel.label} volume`}
                    aria-valuetext={`${percent}%`}
                    value={percent}
                    onChange={(e) => setChannelVolume(channel.id, Number(e.target.value) / 100)}
                    className={`${slider} ${setting.on ? '' : 'opacity-50'}`}
                  />
                </div>
              )
            })}
          </div>
        </section>

        <section aria-labelledby="soundscape-mixes" className={`${card} flex min-w-0 flex-col gap-3`}>
          <h2 id="soundscape-mixes" className={sectionTitle}>
            Your mixes
          </h2>
          <form onSubmit={onSave} className="flex min-w-0 gap-2">
            <input
              aria-label="Mix name"
              placeholder={silent ? 'Turn on a sound to save' : describeMix(mix)}
              maxLength={MAX_NAME_LENGTH}
              value={mixName}
              onChange={(e) => setMixName(e.target.value)}
              className="w-full min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:ring-indigo-900"
            />
            <button
              type="submit"
              disabled={silent}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <BookmarkPlus size={15} aria-hidden /> Save mix
            </button>
          </form>

          {savedMixes.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Save a mix you like and it will be here next time.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
              {savedMixes.map((saved) => {
                const active = saved.id === activeSaved
                return (
                  <li key={saved.id} className="flex min-w-0 items-center gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => onApplySaved(saved.id)}
                      aria-label={`Play ${saved.name}`}
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500'
                          : 'border-slate-200 text-slate-500 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-700 dark:hover:text-indigo-400'
                      }`}
                    >
                      <Play size={13} className="translate-x-px" aria-hidden />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{saved.name}</p>
                      <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                        {describeMix(mixFromLevels(saved.levels, emptyMix()))}
                      </p>
                    </div>
                    <IconButton title={`Delete ${saved.name}`} danger onClick={() => onDelete(saved.id)}>
                      <Trash2 size={13} />
                    </IconButton>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}

export default SoundscapesApp
