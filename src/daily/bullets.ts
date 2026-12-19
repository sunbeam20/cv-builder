export interface BulletEntry {
  /** The job the bullet comes from. */
  role: string
  /** A realistic, weak CV bullet to rewrite. */
  weak: string
  /** A nudge towards a better rewrite. */
  hint: string
  /** A model rewrite. Details are illustrative. */
  strong: string
}

/**
 * Curated daily puzzles. Order doesn't matter: days walk the list with a
 * fixed stride, so neighbouring days never get neighbouring entries.
 * Every `strong` must score 80+ and every `weak` 40 or less (see model.test.ts).
 */
export const BULLETS: readonly BulletEntry[] = [
  {
    role: 'Customer Support Agent',
    weak: 'Responsible for answering customer emails',
    hint: 'How many emails? How fast? What got better for customers?',
    strong: 'Resolved 60+ customer emails a day, cutting first-reply time from 9 hours to 2 and lifting CSAT to 94%.',
  },
  {
    role: 'Social Media Coordinator',
    weak: 'Helped with social media',
    hint: 'Which channels? What grew, and by how much?',
    strong: 'Ran Instagram and TikTok for a 12-store bakery chain, growing followers 3x to 45,000 and driving 18% of online orders.',
  },
  {
    role: 'Software Engineer',
    weak: 'Worked on the backend API',
    hint: 'What did you change? How much faster, cheaper or more reliable did it get?',
    strong: "Rebuilt the order API's caching layer, cutting response times from 800 ms to 120 ms and saving $4,000 a month in servers.",
  },
  {
    role: 'Registered Nurse',
    weak: 'Responsible for patient care on a busy ward',
    hint: 'How many patients? What improved on your watch?',
    strong: 'Managed care for 6 to 8 patients per shift on a 32-bed surgical ward, reducing medication errors 40% with double-check huddles.',
  },
  {
    role: 'Secondary School Teacher',
    weak: 'In charge of teaching maths classes',
    hint: 'How many students? Which results moved, and by how much?',
    strong: 'Taught maths to 5 classes of 150 students, raising the pass rate from 62% to 81% in one year.',
  },
  {
    role: 'Retail Sales Associate',
    weak: 'Duties included stocking shelves and serving customers',
    hint: 'How much stock? What sales or time did you save?',
    strong: 'Restocked 300+ products per shift and redesigned the accessories display, boosting accessory sales 22% in one quarter.',
  },
  {
    role: 'Marketing Coordinator',
    weak: 'Assisted the marketing team with campaigns',
    hint: 'Which campaign? What numbers did it move?',
    strong: 'Coordinated 14 email campaigns for a spring launch, lifting open rates from 18% to 31% and generating $220K in pipeline.',
  },
  {
    role: 'Financial Analyst',
    weak: 'Did monthly reporting for the finance team',
    hint: 'How long did it take before, and after? Who used it?',
    strong: 'Automated the monthly close report in Power BI, cutting prep time from 5 days to 1 and freeing 40 analyst hours a month.',
  },
  {
    role: 'Restaurant Server',
    weak: 'Working as a server in a busy restaurant',
    hint: 'How many covers? What did guests or the manager notice?',
    strong: 'Served 120+ covers a night across 8 tables, raising average check size 15% by suggesting wine pairings.',
  },
  {
    role: 'Graphic Designer',
    weak: 'Made graphics for the company',
    hint: 'What did you design? Did it speed anything up or sell more?',
    strong: 'Designed a 40-template brand kit in Figma, cutting ad turnaround from 3 days to 4 hours across 6 product teams.',
  },
  {
    role: 'Operations Manager',
    weak: 'Was in charge of warehouse operations',
    hint: 'How big was the operation? What got faster, cheaper or safer?',
    strong: 'Led a 25-person warehouse team, raising order accuracy to 99.6% and reducing late shipments 35% within 6 months.',
  },
  {
    role: 'University Student',
    weak: 'Participated in a group project for my course',
    hint: 'What did you deliver? How big was it? What grade or result?',
    strong: 'Built a budgeting app with 3 classmates in 8 weeks, earning the top grade in a cohort of 120 students.',
  },
  {
    role: 'Data Analyst',
    weak: 'Responsible for creating reports and dashboards',
    hint: 'Who used them? What decision or saving did they lead to?',
    strong: 'Created 12 self-serve Tableau dashboards for sales leaders, replacing 30 weekly ad hoc requests and saving 15 analyst hours a week.',
  },
  {
    role: 'Project Manager',
    weak: 'Project management for various clients',
    hint: 'How many projects, how big, and did they land on time and on budget?',
    strong: 'Delivered 9 client website projects worth $1.2M, cutting average overrun from 18% to 3% with weekly risk reviews.',
  },
  {
    role: 'HR Coordinator',
    weak: 'Helped with onboarding new hires',
    hint: 'How many hires? How long did onboarding take, before and after?',
    strong: 'Redesigned onboarding for 80 new hires a year, shortening ramp-up from 6 weeks to 4 and lifting 90-day retention to 95%.',
  },
  {
    role: 'Barista',
    weak: 'Made coffee and worked the till',
    hint: 'How busy was it? What did you speed up or sell more of?',
    strong: 'Prepared 250+ drinks per morning rush and reorganised the bar layout, cutting average wait time from 6 minutes to 3.',
  },
  {
    role: 'Warehouse Associate',
    weak: 'Picking and packing orders in the warehouse',
    hint: 'How many orders a shift? How accurate? Any recognition?',
    strong: 'Picked and packed 180 orders per shift at 99.8% accuracy, earning top-picker status for 4 straight months.',
  },
  {
    role: 'Accounts Payable Clerk',
    weak: 'Handled accounts payable',
    hint: 'How many invoices? What did you save or speed up?',
    strong: 'Processed 1,500 supplier invoices a month and renegotiated payment terms, saving $36,000 a year in early-payment discounts.',
  },
  {
    role: 'Product Manager',
    weak: 'Worked with engineers to build new features',
    hint: 'Which feature? How many users? What metric moved?',
    strong: 'Launched a self-checkout feature used by 40,000 shoppers in its first month, increasing mobile conversion 12% and cutting support tickets 20%.',
  },
  {
    role: 'UX Designer',
    weak: 'Did user research and wireframes',
    hint: 'How many users did you talk to? What changed because of it?',
    strong: 'Interviewed 24 users and redesigned the signup flow, reducing drop-off from 48% to 21% in a 6-week A/B test.',
  },
  {
    role: 'Recruiter',
    weak: 'Responsible for recruiting candidates',
    hint: 'How many roles filled? How fast? How many stayed?',
    strong: 'Filled 45 engineering roles in 12 months, cutting time-to-hire from 60 days to 32 and keeping first-year attrition under 8%.',
  },
  {
    role: 'Administrative Assistant',
    weak: 'Answered phones and scheduled meetings',
    hint: 'How many calls or meetings? What ran smoother because of you?',
    strong: 'Managed calendars for 4 directors and 30+ weekly meetings, cutting scheduling conflicts 70% with a shared booking system.',
  },
  {
    role: 'Line Cook',
    weak: 'Line cook duties in a busy kitchen',
    hint: 'How many covers? What did you cut: waste, time or cost?',
    strong: 'Cooked 200 covers a night on the grill station and introduced prep checklists, reducing food waste 25% in 3 months.',
  },
  {
    role: 'Hotel Front Desk Agent',
    weak: 'Front desk tasks like check-ins and check-outs',
    hint: 'How many guests? What did reviews or upsells look like?',
    strong: 'Checked in 150 guests a day at a 300-room hotel, raising review scores from 4.1 to 4.6 and upselling $8,000 in upgrades a month.',
  },
  {
    role: 'Call Centre Agent',
    weak: 'I talked to customers on the phone all day',
    hint: 'How many calls? How many fixed first time? How did you compare?',
    strong: 'Resolved 80 calls a day at 92% first-call resolution, beating the team target by 10 points and earning 2 service awards.',
  },
  {
    role: 'IT Support Technician',
    weak: 'Helpdesk support for staff computer issues',
    hint: 'How many tickets? How fast? What stopped breaking?',
    strong: 'Resolved 35 helpdesk tickets a week for 400 staff and scripted laptop setup, reducing new-starter setup time from 3 hours to 40 minutes.',
  },
  {
    role: 'DevOps Engineer',
    weak: 'Worked on CI/CD pipelines',
    hint: 'How long did builds or deploys take, before and after?',
    strong: 'Migrated 30 services to GitHub Actions, cutting build times from 25 minutes to 7 and raising deploys from weekly to daily.',
  },
  {
    role: 'QA Tester',
    weak: 'Testing the app and reporting bugs',
    hint: 'How many tests? How much time saved? How many bugs caught early?',
    strong: 'Automated 400 regression tests with Playwright, cutting release testing from 3 days to 4 hours and catching 95% of bugs before release.',
  },
  {
    role: 'Sales Representative',
    weak: 'Sales of software to small businesses',
    hint: 'How much did you sell? Against what target?',
    strong: 'Closed $1.4M in new software revenue across 38 small-business accounts, exceeding quota by 27% for 3 straight quarters.',
  },
  {
    role: 'Account Manager',
    weak: 'Looking after key client accounts',
    hint: 'How many accounts, worth how much? Did they renew or grow?',
    strong: 'Managed 22 key accounts worth $3M a year, growing renewals to 96% and expanding upsell revenue 30% through quarterly reviews.',
  },
  {
    role: 'Customer Success Manager',
    weak: 'Responsible for keeping customers happy',
    hint: 'How many accounts? What happened to churn or NPS?',
    strong: 'Owned onboarding for 60 mid-market accounts, reducing churn from 14% to 6% and lifting NPS by 22 points in one year.',
  },
  {
    role: 'Executive Assistant',
    weak: 'Assisted the CEO with day-to-day tasks',
    hint: 'How much did you juggle? What did it free up for your boss?',
    strong: 'Coordinated travel, board packs and 40+ weekly meetings for the CEO, freeing 10 hours of her week for strategy work.',
  },
  {
    role: 'Mechanical Engineer',
    weak: 'Involved in designing product parts',
    hint: 'Which part? What got cheaper, lighter or simpler?',
    strong: 'Redesigned a pump housing in SolidWorks, cutting part count from 14 to 9 and reducing unit cost $11 across 20,000 units a year.',
  },
  {
    role: 'Construction Site Supervisor',
    weak: 'On-site supervision of construction work',
    hint: 'How big was the job? Was it on time, on budget and safe?',
    strong: 'Supervised 40 subcontractors on a $12M school build, finishing 3 weeks ahead of schedule with zero lost-time incidents.',
  },
  {
    role: 'Data Scientist',
    weak: 'Machine learning models for the business',
    hint: 'Which model? How accurate? What was it worth?',
    strong: 'Built a churn prediction model with 0.87 AUC, targeting retention offers that saved $540,000 in annual recurring revenue.',
  },
  {
    role: 'Copywriter',
    weak: 'Writing website content and blog posts',
    hint: 'How much did you write? What happened to traffic or sign-ups?',
    strong: 'Rewrote 35 product pages and 2 blog posts a week, raising organic traffic 140% and doubling demo requests in 6 months.',
  },
  {
    role: 'Video Editor',
    weak: 'Video editing for the YouTube channel',
    hint: 'How many videos? What happened to watch time or subscribers?',
    strong: 'Edited 3 YouTube videos a week and tightened intros to 10 seconds, growing average watch time 35% and subscribers from 8K to 50K.',
  },
  {
    role: 'Personal Trainer',
    weak: 'I am a passionate trainer who helps clients',
    hint: 'How many clients? How many hit their goals or came back?',
    strong: 'Coached 30 clients through 12-week programmes, helping 85% reach their goal and lifting renewals to 90%.',
  },
  {
    role: 'Lab Technician',
    weak: 'Lab testing and sample processing duties',
    hint: 'How many samples? How fast? How accurate?',
    strong: 'Processed 500 blood samples a week and reorganised the sample queue, cutting turnaround from 48 hours to 24 with zero labelling errors.',
  },
  {
    role: 'Paralegal',
    weak: 'Helped lawyers prepare documents',
    hint: 'Which documents, how many, for whom? How much faster?',
    strong: 'Drafted 50+ contracts and discovery responses a month for 4 attorneys, cutting document turnaround from 5 days to 2.',
  },
  {
    role: 'Bank Teller',
    weak: 'Handled cash and customer transactions',
    hint: 'How many transactions? How accurate? Any new business?',
    strong: 'Processed 120 transactions a day with zero cash variances in 18 months, and referred 45 customers, generating $90,000 in new deposits.',
  },
  {
    role: 'Real Estate Agent',
    weak: 'Showing homes to potential buyers',
    hint: 'How many homes sold, worth how much? How fast?',
    strong: 'Sold 28 homes worth $9.5M in one year, closing deals 12 days faster than the local average.',
  },
  {
    role: 'Nonprofit Fundraiser',
    weak: 'Helped organise fundraising events',
    hint: 'How many events? How much raised? Did the donor base grow?',
    strong: 'Organised 6 charity galas for 1,200 guests, raising $480,000 and growing the regular donor base 35% in 2 years.',
  },
  {
    role: 'Children’s Librarian',
    weak: 'Story time sessions for children',
    hint: 'How many kids came? Did memberships or visits grow?',
    strong: 'Launched weekly story-time sessions for 40 children, increasing junior library memberships 60% in one year.',
  },
  {
    role: 'Logistics Coordinator',
    weak: 'Shipment coordination with suppliers and carriers',
    hint: 'How many shipments? What did you save on freight or time?',
    strong: 'Coordinated 300 inbound shipments a month across 15 suppliers, cutting freight costs 18% by consolidating loads.',
  },
  {
    role: 'Store Manager',
    weak: 'In charge of the store and its staff',
    hint: 'How big was the store and team? What grew, and what dropped?',
    strong: 'Led a 20-person store team to $4.2M in annual sales, growing like-for-like revenue 11% and cutting staff turnover in half.',
  },
  {
    role: 'Dental Receptionist',
    weak: 'Front desk duties for a dental practice',
    hint: 'How many bookings? What happened to no-shows?',
    strong: 'Managed bookings for 3 dentists and introduced text reminders, reducing missed appointments from 12% to 4% and recovering $5,000 a month.',
  },
  {
    role: 'Home Caregiver',
    weak: 'Caring for elderly clients in their homes',
    hint: 'How many clients? What did your care prevent?',
    strong: 'Delivered daily care to 5 elderly clients, preventing any hospital readmissions for 12 months through medication tracking and fall-risk checks.',
  },
  {
    role: 'Teaching Assistant',
    weak: 'Assisted the teacher in the classroom',
    hint: 'Which pupils did you work with? How far did they move?',
    strong: 'Ran daily reading groups for 12 struggling pupils, lifting 10 of them to their expected reading level within 2 terms.',
  },
  {
    role: 'English Tutor',
    weak: 'Tutoring students in English',
    hint: 'How many students? How much did their grades improve?',
    strong: 'Tutored 15 exam-year students in English each week, with 13 improving by at least 2 grades by their final exams.',
  },
  {
    role: 'Research Assistant',
    weak: 'Data collection and analysis for a professor',
    hint: 'How much data? What did you speed up or publish?',
    strong: 'Cleaned and analysed survey data from 2,400 respondents in R, cutting analysis time 50% and co-authoring 1 peer-reviewed paper.',
  },
  {
    role: 'Event Planner',
    weak: 'Event planning for company functions',
    hint: 'How many events, how big? On budget? Any savings?',
    strong: 'Planned 18 corporate events for up to 600 guests, delivering each under budget and saving $65,000 through renegotiated venue contracts.',
  },
  {
    role: 'Content Marketer',
    weak: 'Blog writing for the company website',
    hint: 'How often did you publish? What happened to traffic or sign-ups?',
    strong: 'Published 4 search-led articles a month, growing organic sign-ups from 200 to 1,100 a month within 9 months.',
  },
  {
    role: 'Mobile Developer',
    weak: 'Working on new features for our mobile app',
    hint: 'Which feature? How many users? What happened to crashes or ratings?',
    strong: 'Shipped offline mode for a React Native app with 200,000 users, reducing crash rate 60% and lifting app-store rating from 3.8 to 4.5.',
  },
  {
    role: 'Frontend Developer',
    weak: 'Responsible for the company website',
    hint: 'What did you rebuild? How much faster? What did it do for sign-ups?',
    strong: 'Rebuilt the marketing site in Next.js, cutting page load from 4.2 seconds to 1.1 and lifting trial sign-ups 18%.',
  },
  {
    role: 'Security Engineer',
    weak: 'Involved in security reviews',
    hint: 'What did you roll out, and for how many people? What risk dropped?',
    strong: 'Rolled out single sign-on and MFA across 1,200 accounts, reducing password-reset tickets 70% and passing the security audit first time.',
  },
  {
    role: 'Pharmacy Technician',
    weak: 'Prescription filling and stock checks',
    hint: 'How many prescriptions? How accurate? Fewer stock-outs?',
    strong: 'Filled 350 prescriptions a day at 99.9% accuracy and reorganised stock, reducing out-of-stock incidents 45%.',
  },
  {
    role: 'Delivery Driver',
    weak: 'Delivery driving on a city route',
    hint: 'How many drops a day? How punctual? Any recognition?',
    strong: 'Delivered 140 parcels a day across a 60-mile route with 99.5% on-time delivery, earning driver of the month 3 times.',
  },
  {
    role: 'Healthcare Assistant',
    weak: 'Helped nurses with patient care',
    hint: 'How many patients? What did you spot or prevent?',
    strong: 'Monitored vital signs for 12 patients per shift, flagging 9 early deterioration cases that led to faster ICU transfers.',
  },
  {
    role: 'Marketing Intern',
    weak: 'Marketing intern doing various tasks',
    hint: 'Pick one task. What did you build, and what did it change?',
    strong: 'Built a competitor price tracker covering 25 brands, helping the team reprice 40 products and increasing margin 3 points in one quarter.',
  },
  {
    role: 'Food Bank Volunteer',
    weak: 'Volunteer at the local food bank on weekends',
    hint: 'How many people did you organise or feed? What grew?',
    strong: 'Recruited and scheduled 35 weekend volunteers for a food bank, increasing meals packed from 2,000 to 3,500 a week.',
  },
  {
    role: 'Translator',
    weak: 'Translation of documents from Spanish to English',
    hint: 'How many words, of what kind? What did you speed up?',
    strong: 'Translated 250,000 words of legal documents a year from Spanish to English, building a glossary that cut review time 30%.',
  },
  {
    role: 'Wedding Photographer',
    weak: 'Took photos at weddings and events',
    hint: 'How many shoots a year? What happened to bookings or prices?',
    strong: 'Photographed 40 weddings a year and launched a referral offer, raising bookings 50% and average package value from $1,800 to $2,600.',
  },
  {
    role: 'Procurement Specialist',
    weak: 'Dealt with suppliers and purchase orders',
    hint: 'How many suppliers? How much did you save?',
    strong: 'Renegotiated contracts with 12 key suppliers, saving $310,000 a year and cutting purchase-order cycle time from 10 days to 3.',
  },
  {
    role: 'Insurance Claims Handler',
    weak: 'Processing insurance claims',
    hint: 'How many claims? How fast were they settled?',
    strong: 'Settled 90 property claims a month, reducing average settlement time from 21 days to 9 and keeping fraud losses under 1%.',
  },
  {
    role: 'Apprentice Electrician',
    weak: 'Assisted electricians on job sites',
    hint: 'How many jobs? How did inspections go? Less rework?',
    strong: 'Wired 30+ new-build homes alongside 2 licensed electricians, passing every inspection first time and cutting rework 20%.',
  },
  {
    role: 'Student Society President',
    weak: 'President of the university debate club',
    hint: 'How big did the club get? What did you win or raise?',
    strong: 'Grew the university debate society from 25 to 110 members in one year and secured $3,000 in sponsorship for 2 tournaments.',
  },
  {
    role: 'Bartender',
    weak: 'Made cocktails and served drinks at the bar',
    hint: 'What did you create or change? What happened to bar sales?',
    strong: 'Created a 12-drink seasonal menu and trained 6 bartenders on it, lifting bar revenue 28% over one summer.',
  },
  {
    role: 'Supply Chain Planner',
    weak: 'Responsible for inventory planning',
    hint: 'How many products? What did you free up or protect?',
    strong: 'Rebuilt demand forecasts for 1,800 products, reducing excess stock by $750,000 while keeping availability above 98%.',
  },
  {
    role: 'UI Designer',
    weak: 'Making screens look nice in Figma',
    hint: 'What did you build that others reused? What sped up?',
    strong: 'Built a 60-component Figma design system adopted by 5 product squads, cutting design-to-dev handoff time 40%.',
  },
  {
    role: 'Bookkeeper',
    weak: 'Kept the books for small businesses',
    hint: 'How many clients? What did you catch or speed up?',
    strong: 'Reconciled accounts for 14 small-business clients each month, catching $27,000 in duplicate payments and cutting close time from 10 days to 4.',
  },
  {
    role: 'SEO Specialist',
    weak: 'Did SEO for the website',
    hint: 'How many fixes? What happened to clicks or rankings?',
    strong: 'Fixed 1,300 technical SEO issues and rewrote 80 meta descriptions, increasing organic clicks 65% in 5 months.',
  },
]
