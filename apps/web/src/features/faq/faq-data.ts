/**
 * The FAQ entries rendered on `/faq` and reused for its FAQPage structured
 * data. Answers are factual: they describe what the app does today.
 */
export interface FaqEntry {
  question: string
  answer: string
}

export const FAQS: FaqEntry[] = [
  {
    question: 'What is KharchFlow?',
    answer:
      'KharchFlow is a free personal finance manager for tracking accounts, income, expenses, budgets, bills and savings goals in one place. It runs in the browser and can be installed on your phone or desktop.',
  },
  {
    question: 'Is KharchFlow the same as Kharch Flow?',
    answer:
      'Yes. KharchFlow is the official name, and "Kharch Flow" is the same product written as two words. Both refer to this website and the same application.',
  },
  {
    question: 'Is KharchFlow really free?',
    answer:
      'Yes. Creating an account does not require a card, and there are no premium tiers. Account tracking, transactions, budgets, savings goals, bills and analytics are all included.',
  },
  {
    question: 'Do I need to connect my bank account?',
    answer:
      'No. KharchFlow does not support bank connections and never asks for banking credentials. You add accounts with an opening balance and record income and expenses as they happen.',
  },
  {
    question: 'How is my data kept private?',
    answer:
      'Row-level security policies in Postgres scope every query to the signed-in user. No service-role key is present in the browser, and your records stay in your own Supabase project.',
  },
  {
    question: 'Can I use KharchFlow offline?',
    answer:
      'Yes. KharchFlow is installable as a PWA and works offline with cached data. Changes sync once you reconnect to the internet.',
  },
  {
    question: 'How do I export my data?',
    answer:
      'Download any date range as CSV from the Reports page. Exports run through a secure Edge Function and contain only your own records.',
  },
  {
    question: 'Can I delete my account?',
    answer:
      'Yes. Deleting your account removes your data from the database. Export your records as CSV first if you want to keep a copy.',
  },
  {
    question: 'Does KharchFlow sell my data?',
    answer:
      'No. Your financial data is not sold, shared with advertisers or used to build profiles. It stays in your project and is readable only by you.',
  },
  {
    question: 'What happens if I forget my password?',
    answer:
      'Use the "Forgot password" link on the sign-in page. Supabase Auth sends a recovery email that lets you set a new password.',
  },
]
