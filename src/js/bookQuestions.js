// The questions on /book. Keys and values are stored with every lead and used by Mello's fit
// score, so they must not change when wording does. The rule is in ANALYTICS.md.

// Change this id whenever a word of the two consent texts below changes. Each lead stores it.
export const CONSENT_VERSION = 'sms-2026-12-24'
const smsTerms = 'Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Agreeing isn’t required to book a call or buy anything.'
export const CONSENT = {
  sms_followup: ['I agree to receive automated ', 'follow-up and reminder', ` texts about my call from Ember (Ember Intelligence LLC). ${smsTerms}`],
  sms_marketing: ['I agree to receive automated ', 'promotional', ` texts from Ember (Ember Intelligence LLC). ${smsTerms}`],
}

// `ends: true` leads to the courteous ending instead of the calendar.
export const STEPS = [
  { key: 'contact', question: 'Where can we reach you?', type: 'contact',
    hint: 'Someone from Ember may call or email you about your call, so use details you check.' },
  { key: 'goal', question: 'What brings you to Ember?', type: 'choice', options: [
    { value: 'replace_saas', label: 'We pay for software we’d like to replace' },
    { value: 'automate_work', label: 'Our team does too much by hand' },
    { value: 'grow_revenue', label: 'We need custom software to bring in more revenue' },
    { value: 'find_out', label: 'We’re not sure yet. We want to know what’s worth automating' },
    { value: 'just_looking', label: 'I’m just looking around for now', ends: true },
  ] },
  { key: 'problem', question: 'Which task or tool costs your team the most time or money?', type: 'text', max: 1500,
    hint: 'A sentence or two is plenty. Say who does it and how often, or what you pay.',
    placeholder: 'Two of us spend most of Friday copying hours from timesheets into invoices.' },
  { key: 'monthly_cost', question: 'Counting people’s time and subscriptions, about how much does it cost you each month?', type: 'choice',
    hint: 'A rough guess is fine.', options: [
    { value: 'under_1k', label: 'Less than $1,000' },
    { value: '1k_5k', label: '$1,000 to $5,000' },
    { value: '5k_20k', label: '$5,000 to $20,000' },
    { value: 'over_20k', label: 'More than $20,000' },
    { value: 'unknown', label: 'I’ve never added it up' },
  ] },
  { key: 'company_size', question: 'How many people work at your company?', type: 'choice', options: [
    { value: '1', label: 'Just me' },
    { value: '2_10', label: '2 to 10' },
    { value: '11_50', label: '11 to 50' },
    { value: '51_250', label: '51 to 250' },
    { value: '251_1000', label: '251 to 1,000' },
    { value: 'over_1000', label: 'More than 1,000' },
  ] },
  { key: 'role', question: 'Who decides whether to go ahead with something like this?', type: 'choice', options: [
    { value: 'me', label: 'I do' },
    { value: 'shared', label: 'I decide together with others' },
    { value: 'recommend', label: 'Someone else, and I’ll advise them' },
    { value: 'researching', label: 'Someone else. I’m gathering information' },
  ] },
  { key: 'readiness', question: 'If the call turns up something worth building, how soon could you go ahead?', type: 'choice', options: [
    { value: 'now', label: 'Right away. We have money for it' },
    { value: 'few_months', label: 'Within a few months. We’d find the money for a clear case' },
    { value: 'needs_approval', label: 'Later. We’d need budget or approval first' },
    { value: 'not_ready', label: 'We’re not ready to spend money on this', ends: true },
  ] },
  { key: 'commitment', question: 'One of our team will set this time aside for you. Will you be there?', type: 'choice', options: [
    { value: 'yes', label: 'Yes. If something changes, I’ll reschedule ahead of time' },
    { value: 'not_yet', label: 'I’m not ready to pick a time yet', ends: true },
  ] },
]
