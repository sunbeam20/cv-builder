export interface MoodEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** 1 (low) – 5 (great) */
  mood: number
  tags: string[]
  gratitude: string[]
  note: string
  createdAt: string
}

export const MOODS: { value: number; emoji: string; label: string }[] = [
  { value: 1, emoji: '😔', label: 'Low' },
  { value: 2, emoji: '😕', label: 'Meh' },
  { value: 3, emoji: '😐', label: 'Okay' },
  { value: 4, emoji: '🙂', label: 'Good' },
  { value: 5, emoji: '😄', label: 'Great' },
]

export const moodMeta = (value: number) =>
  MOODS.find((mood) => mood.value === value) ?? MOODS[2]!

export const MOOD_TAGS = [
  'work',
  'family',
  'health',
  'friends',
  'rest',
  'exercise',
  'money',
  'creative',
] as const

export const dateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Local midnight for a YYYY-MM-DD key (`new Date('YYYY-MM-DD')` would be UTC). */
export const parseDateKey = (key: string): Date => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year || 1970, (month || 1) - 1, day || 1)
}

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export const sortByDateDesc = (entries: MoodEntry[]): MoodEntry[] =>
  [...entries].sort((a, b) => b.date.localeCompare(a.date))

export const clampMood = (mood: number): number => Math.min(5, Math.max(1, Math.round(mood)))

export const cleanGratitude = (lines: string[]): string[] =>
  lines.map((item) => item.trim()).filter(Boolean)

export const createEntry = (input: {
  date: string
  mood: number
  tags?: string[]
  gratitude?: string[]
  note?: string
}): MoodEntry => ({
  id: Math.random().toString(36).slice(2, 11),
  date: input.date,
  mood: clampMood(input.mood),
  tags: input.tags ?? [],
  gratitude: cleanGratitude(input.gratitude ?? []),
  note: input.note?.trim() ?? '',
  createdAt: new Date().toISOString(),
})

/** What the journal form edits; gratitude is one item per line. */
export interface MoodForm {
  mood: number
  tags: string[]
  gratitude: string
  note: string
}

export const formFromEntry = (entry?: MoodEntry): MoodForm =>
  entry
    ? { mood: entry.mood, tags: [...entry.tags], gratitude: entry.gratitude.join('\n'), note: entry.note }
    : { mood: 4, tags: [], gratitude: '', note: '' }

export const formToFields = (form: MoodForm) => ({
  mood: form.mood,
  tags: form.tags,
  gratitude: form.gratitude.split('\n'),
  note: form.note,
})

export interface MoodSummary {
  count: number
  average: number
  best: number
  distribution: Record<number, number>
  topTags: { tag: string; count: number }[]
  streak: number
}

/** `today` may be a Date or a local YYYY-MM-DD key (as from `useToday`). */
export function summarise(entries: MoodEntry[], today: Date | string = new Date()): MoodSummary | null {
  if (entries.length === 0) return null
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let total = 0
  const tagCounts = new Map<string, number>()
  for (const entry of entries) {
    distribution[entry.mood] = (distribution[entry.mood] ?? 0) + 1
    total += entry.mood
    for (const tag of entry.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
  }
  const dates = new Set(entries.map((entry) => entry.date))
  let cursor = typeof today === 'string' ? parseDateKey(today) : new Date(today)
  if (!dates.has(dateKey(cursor))) cursor = addDays(cursor, -1)
  let streak = 0
  while (dates.has(dateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return {
    count: entries.length,
    average: Number((total / entries.length).toFixed(2)),
    best: Math.max(...entries.map((entry) => entry.mood)),
    distribution,
    topTags: [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    streak,
  }
}

/** Most recent `count` entries (oldest → newest) for the trend chart. */
export const trend = (entries: MoodEntry[], count = 14): MoodEntry[] =>
  sortByDateDesc(entries)
    .slice(0, count)
    .reverse()
