/**
 * Pure data and maths for Focus Soundscapes: the channel list, presets, mix
 * helpers, saved mixes and sleep-timer / fade calculations. Nothing here
 * touches the Web Audio API, so it is safe to import anywhere.
 */

export type ChannelId =
  | 'rain'
  | 'wind'
  | 'ocean'
  | 'fire'
  | 'crickets'
  | 'drone'
  | 'brown'
  | 'pink'
  | 'white'

export interface ChannelMeta {
  id: ChannelId
  label: string
  description: string
  /** Slider position (0–1) used the first time a channel is switched on. */
  defaultVolume: number
}

export const CHANNELS: readonly ChannelMeta[] = [
  { id: 'rain', label: 'Rain', description: 'Soft rainfall and droplets', defaultVolume: 0.5 },
  { id: 'wind', label: 'Wind', description: 'Slow gusts through trees', defaultVolume: 0.4 },
  { id: 'ocean', label: 'Ocean', description: 'Waves rolling in', defaultVolume: 0.5 },
  { id: 'fire', label: 'Fireplace', description: 'Low roar and crackles', defaultVolume: 0.5 },
  { id: 'crickets', label: 'Night crickets', description: 'A quiet summer night', defaultVolume: 0.4 },
  { id: 'drone', label: 'Drone', description: 'A warm, low hum', defaultVolume: 0.35 },
  { id: 'brown', label: 'Brown noise', description: 'Deep and rumbly', defaultVolume: 0.5 },
  { id: 'pink', label: 'Pink noise', description: 'Balanced and soft', defaultVolume: 0.5 },
  { id: 'white', label: 'White noise', description: 'Bright, masks speech', defaultVolume: 0.35 },
]

export const CHANNEL_IDS: readonly ChannelId[] = CHANNELS.map((channel) => channel.id)

const CHANNEL_BY_ID = new Map(CHANNELS.map((channel) => [channel.id, channel]))

export const channelMeta = (id: ChannelId): ChannelMeta => CHANNEL_BY_ID.get(id)!

export const isChannelId = (value: unknown): value is ChannelId =>
  typeof value === 'string' && CHANNEL_BY_ID.has(value as ChannelId)

export interface ChannelSetting {
  on: boolean
  /** Slider position, 0–1. */
  volume: number
}

export type Mix = Record<ChannelId, ChannelSetting>

/** Channel id → slider level for the channels that are on. */
export type Levels = Partial<Record<ChannelId, number>>

/* --- Volume ------------------------------------------------------------- */

export const DEFAULT_MASTER = 0.8

/** Clamp to 0–1; anything non-numeric becomes 0. */
export const clampVolume = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.min(1, Math.max(0, n))
}

/**
 * Map a 0–1 slider to a linear gain. Loudness is perceived roughly
 * logarithmically, so a square curve makes the low end of the slider usable.
 */
export const sliderToGain = (value: number): number => {
  const v = clampVolume(value)
  return v * v
}

/* --- Mix helpers -------------------------------------------------------- */

export const emptyMix = (): Mix => {
  const mix = {} as Mix
  for (const channel of CHANNELS) mix[channel.id] = { on: false, volume: channel.defaultVolume }
  return mix
}

export const cloneMix = (mix: Mix): Mix => {
  const copy = {} as Mix
  for (const id of CHANNEL_IDS) copy[id] = { on: mix[id].on, volume: mix[id].volume }
  return copy
}

/** Switch on exactly the channels in `levels`; the rest turn off but keep their volume. */
export const mixFromLevels = (levels: Levels, base: Mix = emptyMix()): Mix => {
  const next = cloneMix(base)
  for (const id of CHANNEL_IDS) {
    const level = levels[id]
    next[id] = level === undefined ? { on: false, volume: next[id].volume } : { on: true, volume: clampVolume(level) }
  }
  return next
}

export const setChannelOn = (mix: Mix, id: ChannelId, on: boolean): Mix => {
  const next = cloneMix(mix)
  next[id] = { ...next[id], on }
  return next
}

export const toggleChannel = (mix: Mix, id: ChannelId): Mix => setChannelOn(mix, id, !mix[id].on)

export const setChannelVolume = (mix: Mix, id: ChannelId, volume: number): Mix => {
  const next = cloneMix(mix)
  next[id] = { ...next[id], volume: clampVolume(volume) }
  return next
}

/** Channels that are on, in display order. */
export const activeChannelIds = (mix: Mix): ChannelId[] => CHANNEL_IDS.filter((id) => mix[id].on)

/** True when nothing would be heard: every channel is off or at zero. */
export const isSilent = (mix: Mix): boolean => CHANNEL_IDS.every((id) => !mix[id].on || mix[id].volume <= 0)

/** Compact form of a mix: only the channels that are on, with their levels. */
export const levelsOf = (mix: Mix): Levels => {
  const levels: Levels = {}
  for (const id of activeChannelIds(mix)) levels[id] = mix[id].volume
  return levels
}

const LEVEL_TOLERANCE = 0.01

export const levelsMatch = (a: Levels, b: Levels): boolean => {
  const keysA = CHANNEL_IDS.filter((id) => a[id] !== undefined)
  const keysB = CHANNEL_IDS.filter((id) => b[id] !== undefined)
  if (keysA.length !== keysB.length) return false
  return keysA.every((id) => b[id] !== undefined && Math.abs(a[id]! - b[id]!) <= LEVEL_TOLERANCE)
}

const MAX_TITLE_CHANNELS = 3

/** Short human title, e.g. "Rain · Brown noise". Used for the media session too. */
export const describeMix = (mix: Mix): string => {
  const labels = activeChannelIds(mix)
    .filter((id) => mix[id].volume > 0)
    .map((id) => channelMeta(id).label)
  if (labels.length === 0) return 'Silence'
  if (labels.length <= MAX_TITLE_CHANNELS) return labels.join(' · ')
  return `${labels.slice(0, MAX_TITLE_CHANNELS).join(' · ')} +${labels.length - MAX_TITLE_CHANNELS}`
}

/** Rebuild a valid mix from untrusted (e.g. persisted) data. */
export const normaliseMix = (value: unknown): Mix => {
  const mix = emptyMix()
  if (!value || typeof value !== 'object') return mix
  const source = value as Record<string, unknown>
  for (const id of CHANNEL_IDS) {
    const entry = source[id]
    if (!entry || typeof entry !== 'object') continue
    const { on, volume } = entry as { on?: unknown; volume?: unknown }
    mix[id] = { on: on === true, volume: volume === undefined ? mix[id].volume : clampVolume(volume) }
  }
  return mix
}

export const normaliseLevels = (value: unknown): Levels => {
  const levels: Levels = {}
  if (!value || typeof value !== 'object') return levels
  for (const [key, level] of Object.entries(value as Record<string, unknown>)) {
    if (isChannelId(key) && typeof level === 'number' && Number.isFinite(level)) levels[key] = clampVolume(level)
  }
  return levels
}

/* --- Presets ------------------------------------------------------------ */

export interface Preset {
  id: string
  name: string
  description: string
  levels: Levels
}

export const PRESETS: readonly Preset[] = [
  { id: 'deep-focus', name: 'Deep focus', description: 'Brown noise with light rain', levels: { brown: 0.6, rain: 0.3 } },
  { id: 'rainy-night', name: 'Rainy night', description: 'Steady rain, low wind', levels: { rain: 0.7, wind: 0.25 } },
  { id: 'seaside', name: 'Seaside', description: 'Slow waves and a sea breeze', levels: { ocean: 0.7, wind: 0.3 } },
  { id: 'cosy-fire', name: 'Cosy fire', description: 'Crackling fire, rain outside', levels: { fire: 0.7, rain: 0.2 } },
  { id: 'pure-noise', name: 'Pure noise', description: 'Soft pink noise, nothing else', levels: { pink: 0.55 } },
]

export const DEFAULT_PRESET_ID = 'deep-focus'

export const findPreset = (id: string): Preset | undefined => PRESETS.find((preset) => preset.id === id)

export const applyPreset = (mix: Mix, preset: Preset): Mix => mixFromLevels(preset.levels, mix)

/** The preset the current mix matches exactly, if any. */
export const matchingPresetId = (mix: Mix): string | null => {
  const levels = levelsOf(mix)
  return PRESETS.find((preset) => levelsMatch(preset.levels, levels))?.id ?? null
}

/** A first visit starts on Deep focus so the big Play button plays something. */
export const initialMix = (): Mix => applyPreset(emptyMix(), findPreset(DEFAULT_PRESET_ID)!)

/* --- Saved mixes -------------------------------------------------------- */

export interface SavedMix {
  id: string
  name: string
  levels: Levels
  createdAt: number
}

export const MAX_SAVED_MIXES = 24
export const MAX_NAME_LENGTH = 40

export const uid = (): string => Math.random().toString(36).slice(2, 11)

export const cleanMixName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim()

export type SaveStatus = 'created' | 'updated' | 'empty' | 'full'

export interface SaveResult {
  status: SaveStatus
  list: SavedMix[]
  saved: SavedMix | null
}

/**
 * Save the mix under `name`. Saving again under an existing name (any case)
 * updates that entry in place. A blank name falls back to the mix title.
 */
export const saveMix = (
  list: SavedMix[],
  name: string,
  mix: Mix,
  options: { id?: string; now?: number } = {},
): SaveResult => {
  if (isSilent(mix)) return { status: 'empty', list, saved: null }
  const finalName = cleanMixName(name) || cleanMixName(describeMix(mix))
  const levels = levelsOf(mix)
  const key = finalName.toLowerCase()
  const index = list.findIndex((item) => item.name.toLowerCase() === key)
  if (index !== -1) {
    const saved = { ...list[index]!, name: finalName, levels }
    return { status: 'updated', list: list.map((item, i) => (i === index ? saved : item)), saved }
  }
  if (list.length >= MAX_SAVED_MIXES) return { status: 'full', list, saved: null }
  const saved: SavedMix = { id: options.id ?? uid(), name: finalName, levels, createdAt: options.now ?? Date.now() }
  return { status: 'created', list: [...list, saved], saved }
}

export const deleteSavedMix = (list: SavedMix[], id: string): SavedMix[] => list.filter((item) => item.id !== id)

/** Undo a delete: put the mix back at `index` (clamped), unless it is already there. */
export const restoreSavedMix = (list: SavedMix[], mix: SavedMix, index = list.length): SavedMix[] => {
  if (list.some((item) => item.id === mix.id)) return list
  const at = Math.min(Math.max(index, 0), list.length)
  return [...list.slice(0, at), mix, ...list.slice(at)]
}

export const matchingSavedMixId = (mix: Mix, list: SavedMix[]): string | null => {
  const levels = levelsOf(mix)
  if (Object.keys(levels).length === 0) return null
  return list.find((item) => levelsMatch(item.levels, levels))?.id ?? null
}

export const normaliseSavedMixes = (value: unknown): SavedMix[] => {
  if (!Array.isArray(value)) return []
  const out: SavedMix[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const { id, name, levels, createdAt } = entry as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string') continue
    const clean = normaliseLevels(levels)
    if (Object.keys(clean).length === 0) continue
    out.push({
      id,
      name: cleanMixName(name) || 'Untitled mix',
      levels: clean,
      createdAt: typeof createdAt === 'number' ? createdAt : 0,
    })
  }
  return out.slice(0, MAX_SAVED_MIXES)
}

/* --- Sleep timer and fades ---------------------------------------------- */

/** Minutes; 0 means "never stop". */
export const TIMER_OPTIONS = [0, 15, 25, 45, 60, 90] as const
export type TimerMinutes = (typeof TIMER_OPTIONS)[number]

export const isTimerOption = (value: unknown): value is TimerMinutes =>
  TIMER_OPTIONS.includes(value as TimerMinutes)

export const timerLabel = (minutes: TimerMinutes): string => (minutes === 0 ? 'Never' : `${minutes} min`)

export const timerDurationMs = (minutes: number): number => Math.max(0, minutes) * 60_000

/** Length of the fade before the timer stops playback. */
export const FADE_OUT_SECONDS = 10

/** `setTargetAtTime` time constant for ordinary volume moves (~0.4 s to settle). */
export const VOLUME_TIME_CONSTANT = 0.08

/**
 * Time constant that makes an exponential `setTargetAtTime` fade reach under 1%
 * (about −43 dB) by the end of `seconds`: five time constants.
 */
export const fadeTimeConstant = (seconds: number): number => Math.max(seconds, 0.01) / 5

/** Gain (relative to the start) of a `setTargetAtTime` fade-out after `elapsed` seconds. */
export const fadeLevelAt = (elapsedSeconds: number, fadeSeconds: number = FADE_OUT_SECONDS): number => {
  if (elapsedSeconds <= 0) return 1
  return Math.exp(-elapsedSeconds / fadeTimeConstant(fadeSeconds))
}

/** Delay from arming a timer of `totalMs` until its fade-out should begin. */
export const fadeStartDelayMs = (totalMs: number, fadeSeconds: number = FADE_OUT_SECONDS): number =>
  Math.max(0, totalMs - fadeSeconds * 1000)

export const remainingMs = (endsAt: number, now: number): number => Math.max(0, endsAt - now)

export const isFadingOut = (remaining: number, fadeSeconds: number = FADE_OUT_SECONDS): boolean =>
  remaining > 0 && remaining <= fadeSeconds * 1000

/** "4:05", "25:00" or "1:30:00"; rounds up so the clock never shows 0:00 early. */
export const formatRemaining = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const ss = String(seconds).padStart(2, '0')
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`
  return `${minutes}:${ss}`
}
