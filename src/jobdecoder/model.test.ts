import { describe, expect, it } from 'vitest'
import {
  GREEN_FLAG_RULES,
  LEVEL_MISMATCH_ID,
  RED_FLAG_RULES,
  SALARY_FLAG_ID,
  compareWithCv,
  decodeJobAd,
  extractTitle,
  formatAmount,
  guessSeniority,
  parseExperience,
  parseSalary,
  scoreAd,
  splitRequirements,
  summaryText,
  type GreenFlag,
  type RedFlag,
} from './model'
import { HEALTHY_AD, RED_FLAG_AD } from './samples'

const redIds = (text: string) => decodeJobAd(text).redFlags.map((flag) => flag.id)
const greenIds = (text: string) => decodeJobAd(text).greenFlags.map((flag) => flag.id)

describe('red-flag rules', () => {
  it('ships at least 30 regex rules, each with a reason and an interview question', () => {
    expect(RED_FLAG_RULES.length).toBeGreaterThanOrEqual(30)
    const ids = new Set(RED_FLAG_RULES.map((rule) => rule.id))
    expect(ids.size).toBe(RED_FLAG_RULES.length)
    for (const rule of RED_FLAG_RULES) {
      expect(rule.pattern.flags).toContain('g')
      expect(rule.why.length).toBeGreaterThan(10)
      expect(rule.ask.trim().endsWith('?')).toBe(true)
    }
  })

  const cases: [string, string][] = [
    ['rockstar', 'We need a JavaScript rockstar.'],
    ['rockstar', 'Calling all coding ninjas and gurus.'],
    ['unicorn', 'We are hunting for a unicorn designer.'],
    ['work-hard-play-hard', 'We work hard and play hard.'],
    ['family', "Here we're like a family."],
    ['family', 'We are one big happy family.'],
    ['fast-paced', 'Join our fast-paced environment.'],
    ['many-hats', 'You will wear many hats.'],
    ['unlimited-pto', 'Perks include unlimited PTO.'],
    ['competitive-salary', 'We offer a competitive salary.'],
    ['doe', 'Salary: DOE.'],
    ['doe', 'Pay depending on experience.'],
    ['other-duties', 'Other duties as assigned.'],
    ['under-pressure', 'You thrive under pressure.'],
    ['ground-running', 'You can hit the ground running.'],
    ['evenings-weekends', 'Must be available evenings and weekends.'],
    ['on-call', 'You will join the on-call rota.'],
    ['uncapped-commission', 'Uncapped commission for top performers.'],
    ['commission-only', 'This is a commission-only role.'],
    ['unpaid', 'This is an unpaid internship.'],
    ['trial-period', 'Starts with a trial period.'],
    ['self-starter', 'You are a self-starter.'],
    ['not-9-to-5', 'This is not a 9-to-5 job.'],
    ['not-9-to-5', 'Forget the nine to five.'],
    ['hustle', 'We love the hustle.'],
    ['passion-overload', 'Passionate people, passionate code, real passion.'],
    ['long-hours', 'Expect long hours at launch.'],
    ['long-hours', 'Usually 60 hours a week.'],
    ['above-and-beyond', 'You always go above and beyond.'],
    ['equity-for-pay', 'Equity instead of salary for year one.'],
    ['urgent-hire', 'Immediate start available.'],
    ['one-person-team', 'You will be our sole developer.'],
    ['thick-skin', 'You will need a thick skin.'],
    ['always-on', 'Our clients expect us to be always available.'],
    ['young-team', 'Join our young and dynamic team.'],
    ['office-perks', 'Ping pong and free snacks!'],
    ['own-equipment', 'Your own laptop is required.'],
    ['heavy-travel', 'Travel up to 75% of the time.'],
    ['overtime', 'Unpaid overtime may be needed.'],
    ['chaos', 'You love organised chaos.'],
    ['training-repayment', 'You must repay training costs if you leave within a year.'],
  ]

  it('covers every rule in the table below', () => {
    const tested = new Set(cases.map(([id]) => id))
    for (const rule of RED_FLAG_RULES) expect(tested, rule.id).toContain(rule.id)
  })

  it.each(cases)('flags %s in "%s"', (id, text) => {
    expect(redIds(text)).toContain(id)
  })

  it('reports the matched phrase as written, with why, ask and a count', () => {
    const flag = decodeJobAd('A Rockstar wanted. Ninja skills a must.').redFlags.find((item) => item.id === 'rockstar')
    expect(flag).toMatchObject({ phrase: 'Rockstar', count: 2, severity: 'low' })
    expect(flag?.why).toBeTruthy()
    expect(flag?.ask).toMatch(/\?$/)
  })

  it('only flags "competitive salary" and DOE when no figure is stated', () => {
    expect(redIds('Competitive salary, DOE.')).toEqual(expect.arrayContaining(['competitive-salary', 'doe']))
    const withFigure = redIds('Competitive salary of $90,000 - $110,000 per year, DOE.')
    expect(withFigure).not.toContain('competitive-salary')
    expect(withFigure).not.toContain('doe')
  })

  it('keeps DOE case-sensitive so names do not trip it', () => {
    expect(redIds('Send your CV to Jane Doe.')).not.toContain('doe')
  })

  it('needs three mentions before passion counts as overload', () => {
    expect(redIds('A passionate engineer with passion for tests.')).not.toContain('passion-overload')
    const flag = decodeJobAd('Passionate, passionate, passionate.').redFlags.find((item) => item.id === 'passion-overload')
    expect(flag?.count).toBe(3)
  })

  it('ignores negated out-of-hours phrases', () => {
    expect(redIds('You will never work weekends.')).not.toContain('evenings-weekends')
    expect(redIds('There is no on-call rota.')).not.toContain('on-call')
  })

  it('does not treat a normal 40-hour week or flexible hours as long hours', () => {
    const ids = redIds('A 40 hours a week contract with flexible hours.')
    expect(ids).not.toContain('long-hours')
    expect(ids).not.toContain('evenings-weekends')
  })

  it('sorts red flags with the most serious first', () => {
    const order = { high: 0, medium: 1, low: 2 }
    const flags = decodeJobAd(RED_FLAG_AD).redFlags
    const ranks = flags.map((flag) => order[flag.severity])
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks)
  })
})

describe('green-flag rules', () => {
  const cases: [string, string][] = [
    [SALARY_FLAG_ID, 'Salary: $90,000 – $110,000 per year.'],
    ['remote', 'This is a fully remote role.'],
    ['remote', 'Hybrid: two days in the office.'],
    ['parental-leave', 'Enhanced maternity leave and paternity leave.'],
    ['learning-budget', 'A £1,000 learning budget every year.'],
    ['four-day-week', 'We work a 4-day week.'],
    ['pension', 'We offer a 401(k) match.'],
    ['pension', 'Employer pension contributions of 6%.'],
    ['flexible-hours', 'Flexible hours around school runs.'],
    ['mentorship', 'Every hire gets a mentor.'],
    ['visa', 'Visa sponsorship is available.'],
    ['progression', 'We publish our career ladder.'],
    ['interview-process', 'Our interview process has three stages.'],
    ['leave-days', '30 days of annual leave.'],
    ['adjustments', 'Tell us about any reasonable adjustments you need.'],
  ]

  it('covers every rule', () => {
    const tested = new Set(cases.map(([id]) => id))
    for (const rule of GREEN_FLAG_RULES) expect(tested, rule.id).toContain(rule.id)
  })

  it.each(cases)('spots %s in "%s"', (id, text) => {
    expect(greenIds(text)).toContain(id)
  })

  it('labels a single figure differently from a range', () => {
    const single = decodeJobAd('Salary: $95,000 a year.').greenFlags.find((flag) => flag.id === SALARY_FLAG_ID)
    expect(single?.label).toBe('Salary stated')
    const range = decodeJobAd('Salary: $90k–$110k a year.').greenFlags.find((flag) => flag.id === SALARY_FLAG_ID)
    expect(range?.label).toBe('Salary range stated')
  })

  it('drops remote and visa when the ad says the opposite', () => {
    expect(greenIds('Remote work is not available; this is on-site only.')).not.toContain('remote')
    expect(greenIds('We are unable to offer visa sponsorship.')).not.toContain('visa')
  })
})

describe('parseSalary', () => {
  it('reports "Not stated" when there is no figure', () => {
    const salary = parseSalary('We offer a competitive salary and great perks.')
    expect(salary).toMatchObject({ stated: false, min: null, max: null, display: 'Not stated', start: -1 })
    expect(salary.note).toMatch(/ask/i)
  })

  it.each([
    ['Salary: $80,000 - $100,000 per year', { min: 80000, max: 100000, currency: 'USD', period: 'year', display: '$80k – $100k a year' }],
    ['£45k–£55k', { min: 45000, max: 55000, currency: 'GBP', period: 'year', periodInferred: true, display: '£45k – £55k a year' }],
    ['Pay: €60-70k per annum', { min: 60000, max: 70000, currency: 'EUR', period: 'year', display: '€60k – €70k a year' }],
    ['USD 120,000 to 150,000', { min: 120000, max: 150000, currency: 'USD', display: '$120k – $150k a year' }],
    ['Salary: 90k-110k', { min: 90000, max: 110000, currency: null, display: '90k – 110k a year' }],
    ['$25 - $30 per hour', { min: 25, max: 30, period: 'hour', display: '$25 – $30 an hour' }],
    ['Day rate: £450', { min: 450, max: 450, isRange: false, period: 'day', display: '£450 a day' }],
    ['£45,000pa', { min: 45000, period: 'year', periodInferred: false, display: '£45k a year' }],
    ['€60.000 - €70.000 per year', { min: 60000, max: 70000, currency: 'EUR' }],
    ['$80-100k base', { min: 80000, max: 100000, isRange: true }],
    ['Base pay between $50,000 and $60,000.', { min: 50000, max: 60000, isRange: true }],
    ['120,000 GBP annually', { min: 120000, currency: 'GBP', period: 'year', display: '£120k a year' }],
    ['$32.50/hr', { min: 32.5, period: 'hour', display: '$32.50 an hour' }],
    ['€3,500 per month', { min: 3500, period: 'month', display: '€3.5k a month' }],
  ])('parses "%s"', (text, expected) => {
    expect(parseSalary(text)).toMatchObject({ stated: true, ...expected })
  })

  it('records where the figure sits in the ad', () => {
    const text = 'Great role. Salary: £70,000 – £85,000 per year.'
    const salary = parseSalary(text)
    expect(text.slice(salary.start, salary.start + salary.raw.length)).toBe('£70,000 – £85,000')
  })

  it.each([
    'A £1,500 yearly learning budget.',
    'We raised $20M last year.',
    'We raised $5 million.',
    'A generous 401k match.',
    'A $10k signing bonus.',
    'We serve 10k users.',
    'Founded in 2015 with 2,000 clients.',
  ])('ignores the non-salary amount in "%s"', (text) => {
    expect(parseSalary(text).stated).toBe(false)
  })

  it('prefers the salary line over a budget line', () => {
    const salary = parseSalary('A £2,000 learning budget.\nSalary: £60,000 – £70,000.')
    expect(salary).toMatchObject({ min: 60000, max: 70000 })
  })

  it('does not join numbers into an implausible range', () => {
    const salary = parseSalary('Salary $90k and 25 days holiday.')
    expect(salary).toMatchObject({ min: 90000, isRange: false, raw: '$90k' })
  })
})

describe('formatAmount', () => {
  it('compacts thousands and keeps cents', () => {
    expect(formatAmount(80000, 'USD')).toBe('$80k')
    expect(formatAmount(82500, 'GBP')).toBe('£82.5k')
    expect(formatAmount(25, 'EUR')).toBe('€25')
    expect(formatAmount(25.5, null)).toBe('25.50')
  })
})

describe('parseExperience', () => {
  it('returns the highest "N+ years" figure', () => {
    const experience = parseExperience('3+ years of Python. 5+ years of backend work. 2 years of Go experience.')
    expect(experience).toMatchObject({ years: 5, phrase: '5+ years' })
  })

  it('handles ranges, words and "at least"', () => {
    expect(parseExperience('3-5 years of experience in data.')).toMatchObject({ years: 3, phrase: '3–5 years' })
    expect(parseExperience('At least two years in a similar role.')).toMatchObject({ years: 2, phrase: '2 years' })
    expect(parseExperience('Minimum 4 yrs commercial experience.')).toMatchObject({ years: 4 })
  })

  it('ignores company history and other durations', () => {
    expect(parseExperience('Founded 20 years ago, we have been around for over 15 years.').years).toBeNull()
    expect(parseExperience('A 2-year contract with 25 days holiday.').years).toBeNull()
  })

  it('records the position of the phrase', () => {
    const text = 'You need 6+ years of experience.'
    const experience = parseExperience(text)
    expect(text.slice(experience.start, experience.end)).toBe('6+ years')
  })
})

describe('seniority', () => {
  it.each([
    ['Software Engineering Intern', 'intern'],
    ['Junior Data Analyst', 'junior'],
    ['Graduate Designer', 'junior'],
    ['Mid-level Backend Developer', 'mid'],
    ['Senior Product Manager', 'lead'],
    ['Senior Frontend Engineer', 'senior'],
    ['Staff Engineer', 'lead'],
    ['Principal Architect', 'principal'],
    ['Head of Engineering', 'principal'],
  ])('reads "%s" as %s from the title', (title, level) => {
    const text = `${title}\nWe are hiring.`
    const info = guessSeniority(text, extractTitle(text), parseExperience(text))
    expect(info).toMatchObject({ level, basis: 'title' })
  })

  it('falls back to the years asked for', () => {
    const decoded = decodeJobAd('Backend Developer\nYou have 6+ years of experience with Go.')
    expect(decoded.seniority).toMatchObject({ level: 'senior', basis: 'years' })
  })

  it('picks up a labelled title line', () => {
    expect(extractTitle('Acme Ltd\nJob title: Senior Analyst\nMore text')).toBe('Senior Analyst')
  })

  it('flags a junior title that asks for 3+ years', () => {
    const decoded = decodeJobAd('Junior Developer\nRequirements:\n- 4+ years of React experience')
    expect(decoded.seniority.contradiction).toMatch(/junior.*4\+ years/i)
    expect(decoded.redFlags.map((flag) => flag.id)).toContain(LEVEL_MISMATCH_ID)
  })

  it('flags entry-level wording in the body too', () => {
    const decoded = decodeJobAd('Marketing Assistant\nThis entry-level role needs 3 years of experience in marketing.')
    expect(decoded.seniority.contradiction).toMatch(/entry-level/)
  })

  it('accepts a junior role asking for under three years', () => {
    const decoded = decodeJobAd('Junior Developer\nYou have 1-2 years of experience with React.')
    expect(decoded.seniority.contradiction).toBeNull()
    expect(decoded.redFlags.map((flag) => flag.id)).not.toContain(LEVEL_MISMATCH_ID)
  })

  it('accepts a senior role asking for many years', () => {
    expect(decodeJobAd(HEALTHY_AD).seniority).toMatchObject({ level: 'senior', contradiction: null })
  })
})

describe('splitRequirements', () => {
  it('splits by Requirements and Nice to have headings', () => {
    const { mustHaves, niceToHaves } = splitRequirements(
      'About the role\nWe build things.\n\nRequirements:\n- React\n- TypeScript\n\nNice to have:\n- GraphQL\n\nBenefits\n- Annual bonus',
    )
    expect(mustHaves).toEqual(['React', 'TypeScript'])
    expect(niceToHaves).toEqual(['GraphQL'])
  })

  it('understands other heading styles', () => {
    const { mustHaves, niceToHaves } = splitRequirements(
      "## What you'll need\n* Python\n**Preferred qualifications**\n1. Airflow\nBONUS POINTS\n• dbt",
    )
    expect(mustHaves).toEqual(['Python'])
    expect(niceToHaves).toEqual(['Airflow', 'dbt'])
  })

  it('moves "a plus" and "preferred" lines from a must section to nice-to-haves', () => {
    const { mustHaves, niceToHaves } = splitRequirements(
      'Qualifications\n- SQL\n- Experience with Spark is a plus\n- Tableau preferred\n- Looker would be a bonus',
    )
    expect(mustHaves).toEqual(['SQL'])
    expect(niceToHaves).toEqual(['Experience with Spark is a plus', 'Tableau preferred', 'Looker would be a bonus'])
  })

  it('reads inline headings', () => {
    const { mustHaves, niceToHaves } = splitRequirements('Must have: Kotlin\nNice to have: Compose')
    expect(mustHaves).toEqual(['Kotlin'])
    expect(niceToHaves).toEqual(['Compose'])
  })

  it('keeps a mid-section fact line from ending the section', () => {
    const { mustHaves } = splitRequirements('Requirements\n- Go\nLocation: Berlin\n- Docker')
    expect(mustHaves).toEqual(['Go', 'Docker'])
  })

  it('falls back to marker sentences in a prose ad', () => {
    const { mustHaves, niceToHaves } = splitRequirements(
      'We are a small studio. You must have strong Figma skills. Motion design experience is a plus.',
    )
    expect(mustHaves).toEqual(['You must have strong Figma skills.'])
    expect(niceToHaves).toEqual(['Motion design experience is a plus.'])
  })

  it('does not mistake a bonus in the benefits for a nice-to-have', () => {
    const { niceToHaves } = splitRequirements('What we offer\n- Annual performance bonus\n- Pension')
    expect(niceToHaves).toEqual([])
  })
})

describe('top skills', () => {
  it('extracts skills from the requirements without red-flag fluff', () => {
    const { topSkills } = decodeJobAd(RED_FLAG_AD)
    expect(topSkills).toEqual(expect.arrayContaining(['react', 'node.js', 'aws', 'kubernetes', 'graphql']))
    expect(topSkills).not.toContain('passionate')
    expect(topSkills.length).toBeLessThanOrEqual(12)
  })

  it('falls back to the whole ad when there is no requirements section', () => {
    expect(decodeJobAd('Kotlin Android developer. Kotlin, Compose and Kotlin coroutines.').topSkills[0]).toBe('kotlin')
  })
})

describe('score and verdict', () => {
  const red = (severity: RedFlag['severity'], id = 'x'): RedFlag => ({ id, label: '', severity, phrase: '', count: 1, why: '', ask: '' })
  const green = (id = 'g'): GreenFlag => ({ id, label: '', phrase: '', note: '' })

  it('stays within 0–100', () => {
    expect(scoreAd(Array.from({ length: 40 }, () => red('high')), [], 10, true)).toBe(0)
    expect(scoreAd([], Array.from({ length: 40 }, () => green()), 500, false)).toBeLessThanOrEqual(100)
    expect(scoreAd([], [], 500, false)).toBe(55)
  })

  it('weights serious flags more than minor ones', () => {
    expect(scoreAd([red('high')], [], 500, false)).toBeLessThan(scoreAd([red('low')], [], 500, false))
  })

  it('caps the green-flag bonus', () => {
    const many = scoreAd([], Array.from({ length: 30 }, () => green()), 500, false)
    expect(many).toBe(95)
  })

  it('maps scores to traffic lights', () => {
    expect(decodeJobAd(HEALTHY_AD).verdict.light).toBe('green')
    expect(decodeJobAd(RED_FLAG_AD).verdict.light).toBe('red')
    const neutral = decodeJobAd(
      'Data Analyst\nYou will build dashboards and reports for the sales team using SQL and Excel. ' +
        'You will work with stakeholders across the business to understand their questions and answer them with data. ' +
        'We are based in Leeds and the team is six people. Apply with your CV and a short note about a project you enjoyed.',
    )
    expect(neutral.verdict).toMatchObject({ light: 'amber', label: 'Proceed with questions' })
  })

  it('handles empty input', () => {
    const decoded = decodeJobAd('   ')
    expect(decoded).toMatchObject({ empty: true, redFlags: [], greenFlags: [], highlights: [] })
    expect(decoded.verdict).toMatchObject({ score: 0, light: 'none' })
  })

  it('writes a one-line summary', () => {
    for (const ad of [HEALTHY_AD, RED_FLAG_AD]) {
      const { summary } = decodeJobAd(ad).verdict
      expect(summary).toBeTruthy()
      expect(summary).not.toContain('\n')
    }
  })
})

describe('highlights', () => {
  it('splits the ad into segments that rebuild the original text', () => {
    for (const ad of [HEALTHY_AD, RED_FLAG_AD, 'Plain text with nothing to see.']) {
      expect(decodeJobAd(ad).highlights.map((segment) => segment.text).join('')).toBe(ad)
    }
  })

  it('marks red and green phrases with their flag ids', () => {
    const segments = decodeJobAd('A fast-paced team with flexible hours.').highlights
    expect(segments).toEqual([
      { text: 'A ', kind: null },
      { text: 'fast-paced', kind: 'red', flagId: 'fast-paced' },
      { text: ' team with ', kind: null },
      { text: 'flexible hours', kind: 'green', flagId: 'flexible-hours' },
      { text: '.', kind: null },
    ])
  })

  it('highlights the salary and the mismatched years', () => {
    const salary = decodeJobAd('Salary: $90,000 – $100,000 per year.').highlights.find((s) => s.flagId === SALARY_FLAG_ID)
    expect(salary?.text).toBe('$90,000 – $100,000')
    const years = decodeJobAd(RED_FLAG_AD).highlights.find((s) => s.flagId === LEVEL_MISMATCH_ID)
    expect(years).toMatchObject({ text: '5+ years', kind: 'red' })
  })
})

describe('sample ads', () => {
  it('decodes the red-flag sample as a warning', () => {
    const decoded = decodeJobAd(RED_FLAG_AD)
    expect(decoded.verdict.score).toBeLessThan(40)
    expect(decoded.verdict.label).toBe('Read the small print')
    expect(decoded.redFlags.length).toBeGreaterThanOrEqual(20)
    expect(decoded.greenFlags).toHaveLength(0)
    expect(decoded.salary.stated).toBe(false)
    expect(decoded.seniority).toMatchObject({ level: 'junior', basis: 'title' })
    expect(decoded.seniority.contradiction).toBeTruthy()
    expect(decoded.experience).toMatchObject({ years: 5, phrase: '5+ years' })
    expect(decoded.requirements.mustHaves).toHaveLength(4)
    expect(decoded.requirements.niceToHaves).toEqual(['Experience with Kubernetes is a plus', 'GraphQL'])
  })

  it('decodes the healthy sample as healthy', () => {
    const decoded = decodeJobAd(HEALTHY_AD)
    expect(decoded.verdict.score).toBeGreaterThanOrEqual(70)
    expect(decoded.verdict.label).toBe('Looks healthy')
    expect(decoded.redFlags).toHaveLength(0)
    expect(decoded.greenFlags.length).toBeGreaterThanOrEqual(8)
    expect(decoded.greenFlags.map((flag) => flag.id)).toEqual(
      expect.arrayContaining([SALARY_FLAG_ID, 'remote', 'parental-leave', 'learning-budget', 'pension', 'visa', 'interview-process']),
    )
    expect(decoded.salary).toMatchObject({ stated: true, isRange: true, currency: 'GBP', display: '£70k – £85k a year' })
    expect(decoded.title).toBe('Senior Frontend Engineer (Remote, UK or EU)')
    expect(decoded.requirements.mustHaves).toHaveLength(3)
    expect(decoded.requirements.niceToHaves).toHaveLength(2)
  })
})

describe('compareWithCv', () => {
  it('counts which of the top skills the CV covers', () => {
    const decoded = decodeJobAd(RED_FLAG_AD)
    const result = compareWithCv('I build React apps on AWS with GraphQL.', decoded)
    expect(result.total).toBe(decoded.topSkills.length)
    expect(result.matched).toEqual(expect.arrayContaining(['react', 'aws', 'graphql']))
    expect(result.missing).toContain('kubernetes')
    expect(result.covered).toBe(result.matched.length)
  })
})

describe('summaryText', () => {
  it('summarises the verdict, flags and requirements as plain text', () => {
    const text = summaryText(decodeJobAd(RED_FLAG_AD))
    expect(text).toContain('Ad health: 0/100 (Read the small print)')
    expect(text).toContain('Salary: Not stated')
    expect(text).toContain('Why it matters:')
    expect(text).toContain('Ask them:')
    expect(text).toContain('Must-haves:')
    expect(text).toContain('Top skills:')
  })

  it('handles an empty ad', () => {
    expect(summaryText(decodeJobAd(''))).toMatch(/nothing decoded/)
  })
})
