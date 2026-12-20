import type { Resume, SectionId } from '../types'

const STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below',
  'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing',
  'down', 'during', 'each', 'few', 'for', 'from', 'further', 'had', 'has', 'have',
  'having', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in',
  'into', 'is', 'it', 'its', 'just', 'me', 'more', 'most', 'my', 'no', 'nor',
  'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours',
  'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than',
  'that', 'the', 'their', 'theirs', 'them', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was',
  'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why',
  'will', 'with', 'would', 'you', 'your', 'yours', 'whoever', 'whatever', 'also',
  'within', 'without', 'team', 'work', 'working', 'company',
  'join', 'looking', 'strong', 'good', 'great', 'new', 'role', 'position', 'job',
  'candidate', 'experience', 'skills', 'including', 'plus', 'etc',
  'apply', 'applicant', 'application', 'click', 'please', 'best', 'must', 'one',
  'two', 'time', 'years', 'year', 'day', 'days', 'per', 'well', 'across', 'often',
  'ability', 'able', 'part', 'help', 'support', 'use', 'using', 'used', 'like',
])

const PUNCT_TERMS = ['.net', 'node.js', 'c++', 'c#']

const tokenPattern = (): RegExp => {
  const special = PUNCT_TERMS.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .map((escaped) => `(?<![a-z0-9])${escaped}(?![a-z0-9])`)
    .join('|')
  return new RegExp(`(${special})|[a-z][a-z0-9-]{1,}`, 'gi')
}

const isStopword = (word: string): boolean => word.length < 2 || STOPWORDS.has(word)

export function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(tokenPattern())
  if (!raw) return []
  return raw.filter((word) => !isStopword(word))
}

export function extractKeywords(jobDescription: string, maxKeywords = 25): string[] {
  const counts = new Map<string, number>()
  for (const word of tokenize(jobDescription)) {
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxKeywords)
    .map(([word]) => word)
}

export function resumePlainText(resume: Resume): string {
  const parts: string[] = []
  const { profile, experience, education, skills, projects, certifications, languages } = resume
  parts.push(profile.fullName, profile.headline, profile.summary)
  parts.push(profile.email, profile.phone, profile.location, profile.website)
  for (const link of profile.links) parts.push(link.label, link.url)
  for (const entry of experience) {
    parts.push(entry.role, entry.company, entry.location, entry.start, entry.end, ...entry.bullets)
  }
  for (const entry of education) {
    parts.push(entry.school, entry.degree, entry.field, entry.location, entry.details)
  }
  for (const group of skills) parts.push(group.category, ...group.items)
  for (const project of projects) {
    parts.push(project.name, project.link, project.description, ...project.bullets)
  }
  for (const cert of certifications) parts.push(cert.name, cert.issuer, cert.link)
  for (const lang of languages) parts.push(lang.name, lang.proficiency)
  return parts.join(' ')
}

const SECTION_TITLES: Record<SectionId, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  languages: 'Languages',
}

const joinLine = (...values: (string | undefined)[]): string =>
  values
    .map((value) => value?.trim() ?? '')
    .filter(Boolean)
    .join(' · ')

const dateRange = (start: string, end: string, current = false): string =>
  joinLine(start, current ? 'Present' : end).replace(' · ', ' – ')

function sectionLines(resume: Resume, section: SectionId): string[] {
  const lines: string[] = []
  const add = (line: string) => {
    if (line.trim()) lines.push(line)
  }
  const bullet = (text: string) => {
    if (text.trim()) lines.push(`- ${text.trim()}`)
  }
  switch (section) {
    case 'summary':
      add(resume.profile.summary)
      break
    case 'experience':
      for (const entry of resume.experience) {
        add(joinLine(entry.role, entry.company, entry.location))
        add(dateRange(entry.start, entry.end, entry.current))
        entry.bullets.forEach(bullet)
      }
      break
    case 'education':
      for (const entry of resume.education) {
        add(joinLine([entry.degree, entry.field].filter(Boolean).join(', '), entry.school, entry.location))
        add(dateRange(entry.start, entry.end))
        add(entry.details)
      }
      break
    case 'skills':
      for (const group of resume.skills) {
        const items = group.items.filter(Boolean).join(', ')
        if (items) add(group.category ? `${group.category}: ${items}` : items)
      }
      break
    case 'projects':
      for (const project of resume.projects) {
        add(joinLine(project.name, project.link))
        add(project.description)
        project.bullets.forEach(bullet)
      }
      break
    case 'certifications':
      for (const cert of resume.certifications) add(joinLine(cert.name, cert.issuer, cert.date))
      break
    case 'languages':
      for (const lang of resume.languages) add(lang.proficiency ? `${lang.name} (${lang.proficiency})` : lang.name)
      break
  }
  return lines
}

/**
 * The CV as plain text laid out like the document itself: name on the first line,
 * contact details, then each visible section under its heading with "- " bullets.
 * Use this when scoring a CV; resumePlainText is a flat keyword blob.
 */
export function resumeAtsText(resume: Resume): string {
  const { profile } = resume
  const lines = [
    profile.fullName.trim(),
    profile.headline.trim(),
    joinLine(profile.email, profile.phone, profile.location, profile.website, ...profile.links.map((link) => link.url)),
  ].filter(Boolean)
  const hidden = new Set(resume.hiddenSections)
  for (const section of resume.sectionOrder) {
    if (hidden.has(section)) continue
    const body = sectionLines(resume, section)
    if (body.length > 0) lines.push('', SECTION_TITLES[section], ...body)
  }
  return lines.join('\n')
}

export interface KeywordMatchReport {
  keywords: string[]
  matched: string[]
  missing: string[]
  score: number
}

/** A word and its likely singular forms, so "APIs" and "API" count as the same keyword. */
const wordForms = (word: string): string[] => {
  const forms = [word]
  if (word.length > 4 && word.endsWith('ies')) forms.push(`${word.slice(0, -3)}y`)
  if (word.length > 4 && word.endsWith('es')) forms.push(word.slice(0, -2))
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) forms.push(word.slice(0, -1))
  return forms
}

/** Every whole word in the text, with singular forms and the parts of hyphenated words. */
export function wordSet(text: string): Set<string> {
  const words = new Set<string>()
  for (const token of text.toLowerCase().match(tokenPattern()) ?? []) {
    for (const form of wordForms(token)) words.add(form)
    if (token.includes('-')) {
      for (const part of token.split('-')) for (const form of wordForms(part)) if (form) words.add(form)
    }
  }
  return words
}

/** Whole-word match: "java" is not found in "JavaScript", nor "go" in "Google". */
export const hasKeyword = (words: Set<string>, keyword: string): boolean =>
  wordForms(keyword.toLowerCase()).some((form) => words.has(form))

/** Keyword-match any blob of resume text against a job description. */
export function matchTextToJob(
  text: string,
  jobDescription: string,
  extraKeywords: string[] = [],
): KeywordMatchReport {
  const targets = [...new Set([...extraKeywords.flatMap(tokenize), ...extractKeywords(jobDescription)])]
  const words = wordSet(text)
  const matched = targets.filter((keyword) => hasKeyword(words, keyword))
  const missing = targets.filter((keyword) => !hasKeyword(words, keyword))
  const score = targets.length === 0 ? 0 : Math.round((matched.length / targets.length) * 100)
  return { keywords: targets, matched, missing, score }
}

export function matchResumeToJob(
  resume: Resume,
  jobDescription: string,
  extraKeywords: string[] = [],
): KeywordMatchReport {
  return matchTextToJob(resumePlainText(resume), jobDescription, extraKeywords)
}