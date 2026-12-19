import { Suspense, lazy } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Heart,
  Home,
  Lock,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react'
import { BRAND, TAGLINE } from './config'
import { goHome, openTool } from './navigation'
import { CATEGORIES, LIVE_TOOLS, TOOL_BY_SLUG, toolsByCategory } from './tools'
import type { ToolDefinition } from './tools'
import { HeroPrompt } from './HeroPrompt'
import { CategorySidebar } from './CategorySidebar'
import { DataBackup } from './DataBackup'
import { CvScoreDrop } from './CvScoreDrop'
import { JourneyPicker } from './JourneyPicker'
import { WelcomeBack } from './WelcomeBack'
import { useProgress } from './useProgress'

// Its bullet list loads after the page, keeping it out of the first download.
const DailyTile = lazy(() => import('./DailyTile'))
import { ThemeToggle } from './ThemeToggle'
import { useHubStore } from './hubStore'

const YEAR = new Date().getFullYear()

const scrollTo = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function Navbar() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => goHome()}
          aria-label={`${BRAND} home`}
          className="mr-auto flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-indigo-300 lg:hidden"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Home size={15} />
          </span>
          {BRAND}
        </button>
        <button
          type="button"
          onClick={() => scrollTo('why')}
          className="hidden rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 sm:inline-block lg:ml-auto"
        >
          Why {BRAND}
        </button>
        <button
          type="button"
          onClick={() => scrollTo('tools')}
          className="hidden items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 sm:inline-flex"
        >
          Explore
          <ArrowRight size={14} />
        </button>
        <ThemeToggle className="lg:hidden" />
      </div>
    </header>
  )
}

function ToolCard({ tool }: { tool: ToolDefinition }) {
  const Icon = tool.icon
  const live = tool.status === 'live'
  const favourites = useHubStore((state) => state.favourites)
  const toggleFavourite = useHubStore((state) => state.toggleFavourite)
  const pinned = favourites.includes(tool.slug)
  return (
    <div
      className={`flex flex-col rounded-2xl border p-5 shadow-sm transition ${
        live
          ? 'border-indigo-100 dark:border-indigo-900 bg-white dark:bg-slate-900 hover:-translate-y-0.5 hover:shadow-md'
          : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60'
      }`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
            live ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
          }`}
        >
          <Icon size={20} />
        </span>
        <div className="flex items-center gap-1.5">
          {live ? (
            <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              Live
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              Coming soon
            </span>
          )}
          <button
            type="button"
            aria-pressed={pinned}
            aria-label={pinned ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
            title={pinned ? 'Unpin' : 'Pin to top'}
            onClick={() => toggleFavourite(tool.slug)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-400"
          >
            <Star size={14} className={pinned ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        </div>
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">{tool.name}</h3>
      <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{tool.tagline}</p>
      {live && tool.features ? (
        <ul className="mt-3 flex flex-col gap-1.5">
          {tool.features.map((feature) => (
            <li key={feature} className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-500" />
              {feature}
            </li>
          ))}
        </ul>
      ) : null}
      {live ? (
        <button
          type="button"
          onClick={() => openTool(tool.slug)}
          className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
        >
          Launch {tool.name}
          <ArrowRight size={14} />
        </button>
      ) : (
        <div className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-400 dark:text-slate-500">
          <MousePointerClick size={14} />
          In the works
        </div>
      )}
    </div>
  )
}

function PrivacyBanner() {
  return (
    <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900 bg-gradient-to-r from-indigo-50 dark:from-indigo-950 to-white dark:to-slate-900 p-6 text-center">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-2">
        <ShieldCheck size={22} className="text-indigo-600 dark:text-indigo-400" />
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Your data never leaves your browser</h3>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Every tool runs entirely on your device. No accounts, no uploads, no tracking — your work
          stays in local storage until you export or clear it.
        </p>
        <DataBackup />
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 sm:flex-row">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-white">
            <Home size={11} />
          </span>
          {BRAND}
        </p>
        <p className="text-xs text-slate-400 dark:text-slate-500">© {YEAR} {BRAND}. Free browser tools for everyone.</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          <Zap size={12} />
          All data stays local
        </span>
      </div>
    </footer>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-xl font-bold text-slate-900 dark:text-slate-50">{value}</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  )
}

function StatsTile() {
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm lg:col-span-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">By the numbers</p>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Stat value={String(LIVE_TOOLS.length)} label="Live tools" />
        <Stat value={String(CATEGORIES.length)} label="Categories" />
        <Stat value="0" label="Sign-ups" />
        <Stat value="0" label="Uploads" />
      </div>
      <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
        <ShieldCheck size={12} />
        Works offline · nothing leaves your device
      </p>
    </div>
  )
}

/** Tools added in the latest round, shown so returning visitors spot them. */
const NEW_TOOL_SLUGS = ['mock-interview', 'job-decoder', 'negotiate', 'daily', 'timeline', 'sounds']

function NewToolsTile() {
  const tools = NEW_TOOL_SLUGS.map((slug) => TOOL_BY_SLUG.get(slug)).filter(
    (tool): tool is ToolDefinition => Boolean(tool),
  )
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm lg:col-span-2">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
        <Sparkles size={12} className="text-indigo-500" />
        New
      </p>
      <ul className="mt-3 grid grid-cols-1 gap-1">
        {tools.map((tool) => {
          const Icon = tool.icon
          return (
            <li key={tool.id}>
              <button
                type="button"
                onClick={() => openTool(tool.slug)}
                className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 transition hover:bg-indigo-50 dark:hover:bg-indigo-950 hover:text-indigo-700 dark:hover:text-indigo-300"
              >
                <Icon size={14} className="shrink-0 text-indigo-500" />
                <span className="truncate">{tool.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ToolsSection() {
  const groups = toolsByCategory()

  return (
    <section id="tools" className="border-t border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 py-14">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">Explore the toolkit</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Try one right here, then dive into a category. Every tool is self-contained, private, and
          export-ready.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-6">
          <Suspense fallback={<div className="min-h-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 lg:col-span-2" />}>
            <DailyTile />
          </Suspense>
          <StatsTile />
          <NewToolsTile />

          {groups.map(({ category, tools }) => {
            const Icon = category.icon
            return (
              <div
                key={category.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm lg:col-span-2"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                    <Icon size={15} />
                  </span>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{category.label}</h3>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {tools.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{category.blurb}</p>
                <div className="mt-1 grid gap-3">
                  {tools.map((tool) => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function ToolRail({ title, tools }: { title: string; tools: ToolDefinition[] }) {
  return (
    <div className="mt-6">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
        <Star size={11} className="fill-amber-400 text-amber-400" />
        {title}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {tools.map((tool) => {
          const Icon = tool.icon
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => openTool(tool.slug)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition hover:border-indigo-200 dark:hover:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 hover:text-indigo-700 dark:hover:text-indigo-300"
            >
              <Icon size={14} className="text-indigo-500" />
              {tool.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PersonalTools() {
  const recents = useHubStore((state) => state.recents)
  const favourites = useHubStore((state) => state.favourites)

  const resolve = (slugs: string[]): ToolDefinition[] =>
    slugs.map((slug) => TOOL_BY_SLUG.get(slug)).filter((tool): tool is ToolDefinition => Boolean(tool))

  const pinned = resolve(favourites)
  const recent = resolve(recents).filter((tool) => !favourites.includes(tool.slug))
  const progress = useProgress()
  if (pinned.length === 0 && recent.length === 0 && progress.length === 0) return null

  return (
    <section aria-label="Your tools" className="mx-auto max-w-6xl px-4 pt-8">
      <WelcomeBack items={progress} />
      {pinned.length > 0 ? <ToolRail title="Pinned" tools={pinned} /> : null}
      {recent.length > 0 ? <ToolRail title="Recent" tools={recent} /> : null}
    </section>
  )
}

const BENEFITS = [
  {
    icon: Lock,
    title: 'Private by default',
    body: 'Everything runs in your browser. Nothing is uploaded.',
  },
  {
    icon: Home,
    title: 'No accounts, no lock-in',
    body: 'Open a tool, use it, close the tab.',
  },
  {
    icon: Download,
    title: 'Portable output',
    body: 'Every tool hands back a clean, exportable file you own.',
  },
  {
    icon: Heart,
    title: 'Free for everyone',
    body: 'No paywalls, no trials, no upsells.',
  },
]

export function HomePage() {
  return (
    <div className="min-h-screen">
      <CategorySidebar />

      <div className="lg:pl-60">
        <Navbar />

      {/* grid-cols-1 caps the phone column at the screen width (an implicit column grows to fit its content). */}
      <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 lg:grid-cols-2 lg:py-20">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950 px-3 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            <Zap size={12} />
            Free · No sign-up · Runs in your browser
          </p>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-50 sm:text-4xl">
            A growing set of browser tools, <span className="text-indigo-600 dark:text-indigo-400">done right.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400 sm:text-base">{TAGLINE}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => scrollTo('tools')}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              Browse all tools
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => scrollTo('why')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Why {BRAND}
            </button>
          </div>
          <HeroPrompt />
        </div>
        <CvScoreDrop />
      </section>

      <JourneyPicker />

      <PersonalTools />

      <ToolsSection />

      <section id="why" className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <Icon size={16} />
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <PrivacyBanner />
        </div>
      </section>

        <Footer />
      </div>
    </div>
  )
}
