export type NavSection =
  | 'overview'
  | 'library'
  | 'subjects'
  | 'quizzes'
  | 'flashcards'
  | 'daily'
  | 'leaderboard'
  | 'profile'
  | 'settings';

export type SummaryMode =
  | 'Quick Summary'
  | 'Short Summary'
  | 'Detailed Summary'
  | 'Chapter-wise Summary'
  | 'Topic-wise Summary'
  | 'Exam Preparation Notes'
  | 'Important Points'
  | 'Key Definitions'
  | 'Advantages and Disadvantages'
  | 'Important Formulas'
  | 'Conclusion'
  | 'Revision Notes';

export const SUMMARY_MODES: SummaryMode[] = [
  'Quick Summary',
  'Short Summary',
  'Detailed Summary',
  'Chapter-wise Summary',
  'Topic-wise Summary',
  'Exam Preparation Notes',
  'Important Points',
  'Key Definitions',
  'Advantages and Disadvantages',
  'Important Formulas',
  'Conclusion',
  'Revision Notes',
];

export type SupportedLanguage = 'English' | 'Tamil' | 'Simple English';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type QuestionType = 'mcq' | 'true_false' | 'fill_blank' | 'match' | 'short_answer';
export type AnswerStyle = 'Simple' | 'Detailed' | 'Exam-oriented';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface DocumentChunk {
  id: string;
  page: number;
  index: number;
  text: string;
  embedding?: number[];
}

export interface CitationSource {
  docTitle: string;
  page: number;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  style: AnswerStyle;
  sources: CitationSource[];
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  mode: SummaryMode;
  language: SupportedLanguage;
  content: string;
  sourcePages: number[];
  fallbackUsed?: boolean;
  cached?: boolean;
  createdAt: string;
}

export interface StudyDocument {
  id: string;
  docHash: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  chunkCount: number;
  hasOcr: boolean;
  previewText: string;
  chunks: DocumentChunk[];
  summaries: DocumentSummary[];
  messages: ChatMessage[];
  syncedToCloud: boolean;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  matchPairs?: Array<{ left: string; right: string }>;
  correctAnswer: string;
  explanation: string;
  topic: string;
  subject?: string;
  difficulty?: DifficultyLevel;
}

export interface QuizAttempt {
  id: string;
  subject: string;
  topic: string;
  difficulty: DifficultyLevel;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  xpEarned: number;
  durationSeconds: number;
  isDailyChallenge: boolean;
  challengeDate: string;
  createdAt: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint?: string;
  status: 'new' | 'learned' | 'revision';
}

export interface FlashcardSet {
  id: string;
  title: string;
  sourceType: 'subject' | 'document';
  learnedCount: number;
  cards: FlashcardItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  type: 'quiz' | 'document' | 'summary' | 'flashcard' | 'daily' | 'badge' | 'level';
  title: string;
  detail: string;
  xpEarned: number;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  totalXp: number;
  weeklyXp: number;
  weekKey: string;
  level: number;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  totalQuizzes: number;
  totalQuestions: number;
  correctAnswers: number;
  studyMinutes: number;
  leaderboardVisible: boolean;
  theme: ThemePreference;
  preferredLanguage: SupportedLanguage;
  notificationsEnabled: boolean;
  selectedSubjects: string[];
  badges: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  level: number;
  totalXp: number;
  weeklyXp: number;
  accuracy: number;
  streakDays: number;
  totalQuizzes: number;
  visible: boolean;
}

export interface PendingAuthIntent {
  view: NavSection;
  docId?: string;
  pendingQuestion?: string;
}
