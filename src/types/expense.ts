export type ExpenseDraft = {
  storeName: string;
  date: string;
  amount: string;
  /** Primary category (first tag). Kept for older rows and code that needs one value. */
  category: string;
  /** All category tags for this expense; the first one equals `category`. */
  categories?: string[];
  paymentMethod: string;
  note: string;
  sourceType: 'receipt' | 'payment_screenshot';
  confidence: number;
  rawText: string;
  fieldConfidence?: { storeName: number; date: number; amount: number; category: number };
  warnings?: string[];
  amountCandidates?: string[];
  /** True when OCR found no date and today's date was filled in for the user to check. */
  dateGuessed?: boolean;
};

export type Expense = ExpenseDraft & { id: string; imageUri?: string; createdAt?: number };

export type AppSettings = { monthlyBudget: number; categories: string[]; aiFallbackEnabled: boolean; developerMode?: boolean };
