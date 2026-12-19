export interface SampleAd {
  id: 'red' | 'healthy'
  label: string
  text: string
}

/** A gleefully over-the-top ad that trips most of the red-flag rules. */
export const RED_FLAG_AD = `Junior Full-Stack Rockstar Ninja

About us
We're not just a startup, we're a family! We work hard, play hard, and we're looking for a passionate self-starter who can hit the ground running in our fast-paced environment.

What you'll do
- Wear many hats across engineering, sales and customer support
- Thrive under pressure and do whatever it takes to ship
- Be available evenings and weekends, and on call when things break
- Other duties as assigned

What you'll need
- This is an entry-level role, but you'll need 5+ years of experience with React, Node.js and AWS
- Passionate about our mission, passionate about clean code, passionate about growth
- A thick skin and comfort with organised chaos
- Your own laptop is required

Nice to have
- Experience with Kubernetes is a plus
- GraphQL

What we offer
- Competitive salary, DOE
- Uncapped commission on top of a base we'll discuss later
- Unlimited PTO
- Free snacks and a ping pong table
- A two-week unpaid trial period to make sure you're a fit

This is not a 9-to-5. Join our young, dynamic team and hustle with us!`

/** A clear, specific ad that ticks most of the green-flag boxes. */
export const HEALTHY_AD = `Senior Frontend Engineer (Remote, UK or EU)

About the role
You'll join a product team of six building accessible booking tools used by 2,000 clinics. You'll work closely with design and own features from idea to release.

Salary: £70,000 – £85,000 per year, plus an 8% employer pension contribution.

What you'll do
- Build and maintain our React and TypeScript web app
- Pair with designers on accessible, well-tested components
- Mentor two mid-level engineers

Requirements
- 5+ years building production web apps with React and TypeScript
- Solid understanding of accessibility (WCAG 2.2) and automated testing
- Clear written communication for a remote-first team

Nice to have
- Experience with GraphQL
- A healthcare or booking-system background is a plus

What we offer
- Fully remote, with flexible hours around an 11:00–15:00 core
- 28 days' annual leave plus bank holidays
- 26 weeks of fully paid parental leave
- £1,500 yearly learning budget and a mentorship programme
- A clear career ladder with twice-yearly promotion cycles
- Visa sponsorship available

Our interview process
1. A 30-minute call with the hiring manager
2. A paid take-home task (2 hours, paid at £150)
3. A 60-minute pairing session with two engineers
We'll get back to you within 5 working days at every stage.`

export const SAMPLE_ADS: SampleAd[] = [
  { id: 'red', label: 'Red-flag ad', text: RED_FLAG_AD },
  { id: 'healthy', label: 'Healthy ad', text: HEALTHY_AD },
]
