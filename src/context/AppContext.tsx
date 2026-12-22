import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
  type User,
} from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  calculateQuizXp,
  evaluateNewBadges,
  getIsoWeekKey,
  getLevelInfo,
  getTodayKey,
  getYesterdayKey,
} from '../data/gamification';
import { auth, googleProvider } from '../lib/firebase';
import {
  deleteFlashcardSet as fsDeleteFlashcardSet,
  deleteUserDocument as fsDeleteDoc,
  getOrCreateUserProfile,
  loadActivities,
  loadDocumentDetails,
  loadFlashcardSets,
  loadQuizAttempts,
  loadUserDocuments,
  logActivity,
  saveChatMessage,
  saveDocumentSummary,
  saveFlashcardSet as fsSaveFlashcardSet,
  saveQuizAttempt as fsSaveQuizAttempt,
  saveStudyDocument,
  updateFlashcardSetCards as fsUpdateFlashcardSetCards,
  updateProfilePreferences as fsUpdatePrefs,
  updateProfileStats,
  wipeUserCloudData,
} from '../lib/firestoreStore';
import type {
  ActivityLog,
  ChatMessage,
  DifficultyLevel,
  DocumentSummary,
  FlashcardSet,
  NavSection,
  PendingAuthIntent,
  QuizAttempt,
  StudyDocument,
  SupportedLanguage,
  ThemePreference,
  UserProfile,
} from '../types/app';

const GUEST_DOCS_KEY = 'studymate_guest_docs_v1';
const SEEN_QUESTIONS_KEY = 'studymate_seen_questions_v1';

interface LevelUpEvent {
  newLevel: number;
  title: string;
  xpEarned: number;
  newBadges: string[];
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  documents: StudyDocument[];
  activeDocId: string | null;
  setActiveDocId: (id: string | null) => void;
  openDocument: (id: string) => Promise<void>;
  addDocument: (docObj: StudyDocument) => Promise<void>;
  removeDocument: (id: string) => Promise<void>;
  addSummaryToDoc: (docId: string, summary: DocumentSummary) => Promise<void>;
  addMessageToDoc: (docId: string, message: ChatMessage) => Promise<void>;
  quizAttempts: QuizAttempt[];
  flashcardSets: FlashcardSet[];
  activities: ActivityLog[];
  seenQuestions: string[];
  markQuestionsSeen: (questions: string[]) => void;
  recordQuizCompletion: (params: {
    subject: string;
    topic: string;
    difficulty: DifficultyLevel;
    totalQuestions: number;
    correctCount: number;
    durationSeconds: number;
    isDailyChallenge?: boolean;
    sessionKey?: string;
  }) => Promise<{ xpEarned: number; leveledUp: boolean; newBadges: string[] }>;
  saveFlashcards: (setObj: FlashcardSet) => Promise<void>;
  updateFlashcardStatus: (setId: string, cardId: string, status: 'new' | 'learned' | 'revision') => Promise<void>;
  removeFlashcardSet: (setId: string) => Promise<void>;
  updatePreferences: (
    updates: Partial<
      Pick<
        UserProfile,
        | 'displayName'
        | 'theme'
        | 'preferredLanguage'
        | 'notificationsEnabled'
        | 'leaderboardVisible'
        | 'selectedSubjects'
      >
    >
  ) => Promise<void>;
  theme: ThemePreference;
  setTheme: (t: ThemePreference) => void;
  preferredLanguage: SupportedLanguage;
  setPreferredLanguage: (lang: SupportedLanguage) => void;
  // Auth modal & intent restoration
  authModalOpen: boolean;
  authModalPrompt: string | null;
  pendingIntent: PendingAuthIntent | null;
  openAuthModal: (promptMessage?: string, intent?: PendingAuthIntent) => void;
  closeAuthModal: () => void;
  consumePendingQuestion: () => string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  // Quiz launch shortcut
  quizPreset: { subjectId?: string; topic?: string; difficulty?: DifficultyLevel; docId?: string } | null;
  setQuizPreset: (p: { subjectId?: string; topic?: string; difficulty?: DifficultyLevel; docId?: string } | null) => void;
  // Level up modal
  levelUpEvent: LevelUpEvent | null;
  clearLevelUpEvent: () => void;
  // Toast notification
  toast: string | null;
  showToast: (msg: string) => void;
  // Auth token getter for server routes
  getIdToken: () => Promise<string | null>;
  refreshData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};

function readGuestDocs(): StudyDocument[] {
  try {
    const raw = localStorage.getItem(GUEST_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestDocs(docs: StudyDocument[]) {
  try {
    // Store without large embedding arrays to stay safely within localStorage limits
    const compact = docs.slice(0, 8).map((d) => ({
      ...d,
      chunks: d.chunks.slice(0, 60).map(({ id, page, index, text }) => ({ id, page, index, text })),
      messages: d.messages.slice(-20),
    }));
    localStorage.setItem(GUEST_DOCS_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [documents, setDocuments] = useState<StudyDocument[]>(() => readGuestDocs());
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [flashcardSets, setFlashcardSets] = useState<FlashcardSet[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [seenQuestions, setSeenQuestions] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEEN_QUESTIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [rewardedSessions, setRewardedSessions] = useState<Set<string>>(new Set());
  const [theme, setThemeState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('studymate_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'system';
  });
  const [preferredLanguage, setPreferredLanguageState] = useState<SupportedLanguage>('English');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalPrompt, setAuthModalPrompt] = useState<string | null>(null);
  const [pendingIntent, setPendingIntent] = useState<PendingAuthIntent | null>(null);
  const [quizPreset, setQuizPreset] = useState<AppContextValue['quizPreset']>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Apply Tailwind class-based dark theme cleanly
  useEffect(() => {
    const apply = () => {
      const isDark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    try {
      localStorage.setItem('studymate_theme', theme);
    } catch {
      // ignore
    }
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  const setTheme = useCallback(
    (t: ThemePreference) => {
      setThemeState(t);
      if (user && profile) {
        void fsUpdatePrefs(user.uid, { theme: t }, profile).catch(() => {});
        setProfile((p) => (p ? { ...p, theme: t } : p));
      }
    },
    [user, profile]
  );

  const setPreferredLanguage = useCallback(
    (lang: SupportedLanguage) => {
      setPreferredLanguageState(lang);
      if (user && profile) {
        void fsUpdatePrefs(user.uid, { preferredLanguage: lang }, profile).catch(() => {});
        setProfile((p) => (p ? { ...p, preferredLanguage: lang } : p));
      }
    },
    [user, profile]
  );

  const hydrateUserData = useCallback(async (fbUser: User) => {
    try {
      const p = await getOrCreateUserProfile(
        fbUser.uid,
        fbUser.email || '',
        fbUser.displayName || fbUser.email?.split('@')[0] || 'Learner'
      );
      setProfile(p);
      setThemeState(p.theme);
      setPreferredLanguageState(p.preferredLanguage);

      const [cloudDocs, attempts, cards, acts] = await Promise.all([
        loadUserDocuments(fbUser.uid),
        loadQuizAttempts(fbUser.uid),
        loadFlashcardSets(fbUser.uid),
        loadActivities(fbUser.uid),
      ]);

      // Merge any guest documents into cloud so guest context is NEVER lost on sign-in
      const guestDocs = readGuestDocs();
      const cloudHashes = new Set(cloudDocs.map((d) => d.docHash));
      const mergedDocs: StudyDocument[] = [...cloudDocs];

      for (const gd of guestDocs) {
        if (!cloudHashes.has(gd.docHash)) {
          const synced: StudyDocument = { ...gd, syncedToCloud: true };
          mergedDocs.unshift(synced);
          void saveStudyDocument(fbUser.uid, synced).catch(() => {});
        } else {
          // Keep in-memory chunks/summaries if already open in guest mode
          const matchIdx = mergedDocs.findIndex((cd) => cd.docHash === gd.docHash);
          if (matchIdx >= 0 && mergedDocs[matchIdx].chunks.length === 0 && gd.chunks.length > 0) {
            mergedDocs[matchIdx] = { ...mergedDocs[matchIdx], chunks: gd.chunks };
          }
        }
      }

      setDocuments(mergedDocs);
      setQuizAttempts(attempts);
      setFlashcardSets(cards);
      setActivities(acts);
    } catch (err) {
      console.error('Failed to hydrate user data:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        await hydrateUserData(fbUser);
      } else {
        setProfile(null);
        setQuizAttempts([]);
        setFlashcardSets([]);
        setActivities([]);
        setDocuments(readGuestDocs());
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUserData]);

  // Restore pending intent right after sign-in
  useEffect(() => {
    if (user && pendingIntent && authReady) {
      if (pendingIntent.view) setActiveNav(pendingIntent.view);
      if (pendingIntent.docId) setActiveDocId(pendingIntent.docId);
      setAuthModalOpen(false);
    }
  }, [user, pendingIntent, authReady]);

  const refreshData = useCallback(async () => {
    if (!user) return;
    await hydrateUserData(user);
  }, [user, hydrateUserData]);

  const openDocument = useCallback(
    async (id: string) => {
      setActiveDocId(id);
      const target = documents.find((d) => d.id === id);
      if (user && target && target.syncedToCloud && target.chunks.length === 0) {
        try {
          const details = await loadDocumentDetails(user.uid, id);
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === id
                ? {
                    ...d,
                    chunks: details.chunks.length ? details.chunks : d.chunks,
                    summaries: details.summaries.length ? details.summaries : d.summaries,
                    messages: details.messages.length ? details.messages : d.messages,
                  }
                : d
            )
          );
        } catch (err) {
          console.error('Failed to load document details:', err);
        }
      }
    },
    [documents, user]
  );

  const addDocument = useCallback(
    async (docObj: StudyDocument) => {
      const nextDoc: StudyDocument = { ...docObj, syncedToCloud: Boolean(user) };
      setDocuments((prev) => {
        const updated = [nextDoc, ...prev.filter((d) => d.docHash !== nextDoc.docHash)];
        if (!user) writeGuestDocs(updated);
        return updated;
      });
      setActiveDocId(nextDoc.id);
      if (user) {
        try {
          await saveStudyDocument(user.uid, nextDoc);
          await logActivity(user.uid, {
            id: `act-${Date.now()}`,
            type: 'document',
            title: `Uploaded ${nextDoc.title}`,
            detail: `${nextDoc.pageCount} pages processed${nextDoc.hasOcr ? ' with OCR' : ''}`,
            xpEarned: 0,
            createdAt: new Date().toISOString(),
          });
          setActivities((prev) => [
            {
              id: `act-${Date.now()}`,
              type: 'document',
              title: `Uploaded ${nextDoc.title}`,
              detail: `${nextDoc.pageCount} pages processed${nextDoc.hasOcr ? ' with OCR' : ''}`,
              xpEarned: 0,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
        } catch (err) {
          console.error('Cloud doc save error:', err);
        }
      }
    },
    [user]
  );

  const removeDocument = useCallback(
    async (id: string) => {
      setDocuments((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (!user) writeGuestDocs(next);
        return next;
      });
      setActiveDocId((prev) => (prev === id ? null : prev));
      if (user) {
        await fsDeleteDoc(user.uid, id).catch(() => {});
      }
      showToast('Document removed.');
    },
    [user, showToast]
  );

  const addSummaryToDoc = useCallback(
    async (docId: string, summary: DocumentSummary) => {
      setDocuments((prev) => {
        const next = prev.map((d) => {
          if (d.id !== docId) return d;
          const filtered = d.summaries.filter(
            (s) => !(s.mode === summary.mode && s.language === summary.language)
          );
          return { ...d, summaries: [summary, ...filtered] };
        });
        if (!user) writeGuestDocs(next);
        return next;
      });
      if (user) {
        await saveDocumentSummary(user.uid, docId, summary).catch(() => {});
      }
    },
    [user]
  );

  const addMessageToDoc = useCallback(
    async (docId: string, message: ChatMessage) => {
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, messages: [...d.messages, message] } : d))
      );
      if (user) {
        await saveChatMessage(user.uid, docId, message).catch(() => {});
      }
    },
    [user]
  );

  const markQuestionsSeen = useCallback((questions: string[]) => {
    setSeenQuestions((prev) => {
      const merged = Array.from(new Set([...questions, ...prev])).slice(0, 120);
      try {
        localStorage.setItem(SEEN_QUESTIONS_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, []);

  const recordQuizCompletion: AppContextValue['recordQuizCompletion'] = useCallback(
    async (params) => {
      const today = getTodayKey();
      const yesterday = getYesterdayKey();
      const currentWeek = getIsoWeekKey();
      const isAlreadyRewarded = params.sessionKey ? rewardedSessions.has(params.sessionKey) : false;
      const isFirstActivityToday = profile ? profile.lastActiveDate !== today : true;

      const xpBreakdown = calculateQuizXp({
        difficulty: params.difficulty,
        correctCount: params.correctCount,
        totalQuestions: params.totalQuestions,
        isFirstActivityToday,
        alreadyRewardedSession: isAlreadyRewarded,
      });

      if (params.sessionKey && !isAlreadyRewarded) {
        setRewardedSessions((prev) => new Set(prev).add(params.sessionKey!));
      }

      const accuracy =
        params.totalQuestions > 0 ? Math.round((params.correctCount / params.totalQuestions) * 100) : 0;

      const attempt: QuizAttempt = {
        id: `quiz-${Date.now()}`,
        subject: params.subject,
        topic: params.topic,
        difficulty: params.difficulty,
        totalQuestions: params.totalQuestions,
        correctCount: params.correctCount,
        accuracy,
        xpEarned: xpBreakdown.total,
        durationSeconds: Math.max(1, params.durationSeconds),
        isDailyChallenge: Boolean(params.isDailyChallenge),
        challengeDate: today,
        createdAt: new Date().toISOString(),
      };

      const nextAttempts = [attempt, ...quizAttempts];
      setQuizAttempts(nextAttempts);

      if (!user || !profile) {
        return { xpEarned: xpBreakdown.total, leveledUp: false, newBadges: [] };
      }

      const prevLevel = profile.level;
      const totalXp = profile.totalXp + xpBreakdown.total;
      const weeklyXp = (profile.weekKey === currentWeek ? profile.weeklyXp : 0) + xpBreakdown.total;
      const levelInfo = getLevelInfo(totalXp);

      let streakDays = profile.streakDays;
      if (profile.lastActiveDate !== today) {
        streakDays = profile.lastActiveDate === yesterday ? profile.streakDays + 1 : 1;
      }
      const longestStreak = Math.max(profile.longestStreak, streakDays);

      const distinctSubjects = new Set(nextAttempts.map((a) => a.subject)).size;
      const subjectHighScores = new Map<string, number>();
      for (const a of nextAttempts) {
        if (a.accuracy >= 90) subjectHighScores.set(a.subject, (subjectHighScores.get(a.subject) || 0) + 1);
      }
      const hasSubjectMastery = Array.from(subjectHighScores.values()).some((cnt) => cnt >= 3);

      const draftProfile: UserProfile = {
        ...profile,
        totalXp,
        weeklyXp,
        weekKey: currentWeek,
        level: levelInfo.level,
        streakDays,
        longestStreak,
        lastActiveDate: today,
        totalQuizzes: profile.totalQuizzes + 1,
        totalQuestions: profile.totalQuestions + params.totalQuestions,
        correctAnswers: profile.correctAnswers + params.correctCount,
        studyMinutes: profile.studyMinutes + Math.max(1, Math.round(params.durationSeconds / 60)),
      };

      const newBadges = evaluateNewBadges(draftProfile, {
        justScoredPerfect: params.totalQuestions > 0 && params.correctCount === params.totalQuestions,
        distinctSubjectsCount: distinctSubjects,
        hasSubjectMastery,
      });

      const mergedBadges = Array.from(new Set([...profile.badges, ...newBadges])).slice(0, 30);
      const updatedProfile: UserProfile = { ...draftProfile, badges: mergedBadges };
      setProfile(updatedProfile);

      const leveledUp = levelInfo.level > prevLevel;
      if (leveledUp || newBadges.length > 0) {
        setLevelUpEvent({
          newLevel: levelInfo.level,
          title: levelInfo.title,
          xpEarned: xpBreakdown.total,
          newBadges,
        });
      }

      const act: ActivityLog = {
        id: `act-${Date.now()}`,
        type: params.isDailyChallenge ? 'daily' : 'quiz',
        title: params.isDailyChallenge ? 'Daily Challenge Completed' : `${params.subject} Quiz`,
        detail: `${params.correctCount}/${params.totalQuestions} correct (${accuracy}%) · ${params.difficulty}`,
        xpEarned: xpBreakdown.total,
        createdAt: new Date().toISOString(),
      };
      setActivities((prev) => [act, ...prev]);

      await Promise.all([
        fsSaveQuizAttempt(user.uid, attempt),
        updateProfileStats(
          user.uid,
          {
            totalXp: updatedProfile.totalXp,
            weeklyXp: updatedProfile.weeklyXp,
            weekKey: updatedProfile.weekKey,
            level: updatedProfile.level,
            streakDays: updatedProfile.streakDays,
            longestStreak: updatedProfile.longestStreak,
            lastActiveDate: updatedProfile.lastActiveDate,
            totalQuizzes: updatedProfile.totalQuizzes,
            totalQuestions: updatedProfile.totalQuestions,
            correctAnswers: updatedProfile.correctAnswers,
            studyMinutes: updatedProfile.studyMinutes,
            badges: updatedProfile.badges,
          },
          { displayName: updatedProfile.displayName, leaderboardVisible: updatedProfile.leaderboardVisible }
        ),
        logActivity(user.uid, act),
      ]).catch((err) => console.error('Stats sync failed:', err));

      return { xpEarned: xpBreakdown.total, leveledUp, newBadges };
    },
    [user, profile, quizAttempts, rewardedSessions]
  );

  const saveFlashcards = useCallback(
    async (setObj: FlashcardSet) => {
      setFlashcardSets((prev) => [setObj, ...prev.filter((s) => s.id !== setObj.id)]);
      if (user) {
        await fsSaveFlashcardSet(user.uid, setObj).catch(() => {});
        await logActivity(user.uid, {
          id: `act-${Date.now()}`,
          type: 'flashcard',
          title: `Created Flashcards: ${setObj.title}`,
          detail: `${setObj.cards.length} cards ready to practice`,
          xpEarned: 0,
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      }
      showToast('Flashcard deck saved.');
    },
    [user, showToast]
  );

  const updateFlashcardStatus = useCallback(
    async (setId: string, cardId: string, status: 'new' | 'learned' | 'revision') => {
      let updatedCards: FlashcardSet['cards'] = [];
      setFlashcardSets((prev) =>
        prev.map((s) => {
          if (s.id !== setId) return s;
          const cards = s.cards.map((c) => (c.id === cardId ? { ...c, status } : c));
          updatedCards = cards;
          return {
            ...s,
            cards,
            learnedCount: cards.filter((c) => c.status === 'learned').length,
            updatedAt: new Date().toISOString(),
          };
        })
      );
      if (user && updatedCards.length > 0) {
        await fsUpdateFlashcardSetCards(user.uid, setId, updatedCards).catch(() => {});
      }
    },
    [user]
  );

  const removeFlashcardSet = useCallback(
    async (setId: string) => {
      setFlashcardSets((prev) => prev.filter((s) => s.id !== setId));
      if (user) await fsDeleteFlashcardSet(user.uid, setId).catch(() => {});
      showToast('Flashcard set deleted.');
    },
    [user, showToast]
  );

  const updatePreferences: AppContextValue['updatePreferences'] = useCallback(
    async (updates) => {
      if (updates.theme) setThemeState(updates.theme);
      if (updates.preferredLanguage) setPreferredLanguageState(updates.preferredLanguage);
      if (user && profile) {
        const nextProfile = { ...profile, ...updates };
        setProfile(nextProfile);
        await fsUpdatePrefs(user.uid, updates, profile);
        showToast('Preferences saved.');
      }
    },
    [user, profile, showToast]
  );

  const openAuthModal = useCallback((promptMessage?: string, intent?: PendingAuthIntent) => {
    setAuthModalPrompt(promptMessage || null);
    if (intent) setPendingIntent(intent);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalPrompt(null);
  }, []);

  const consumePendingQuestion = useCallback(() => {
    if (!pendingIntent?.pendingQuestion) return null;
    const q = pendingIntent.pendingQuestion;
    setPendingIntent(null);
    return q;
  }, [pendingIntent]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    showToast('Signed in successfully.');
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      showToast('Welcome back!');
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateFirebaseAuthProfile(cred.user, { displayName: name.trim() });
      }
      await hydrateUserData(cred.user);
      showToast('Account created and ready!');
    },
    [hydrateUserData, showToast]
  );

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logOut = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out.');
  }, [showToast]);

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    await wipeUserCloudData(user.uid);
    await deleteUser(user);
    showToast('Account deleted.');
  }, [user, showToast]);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        profile,
        activeNav,
        setActiveNav,
        documents,
        activeDocId,
        setActiveDocId,
        openDocument,
        addDocument,
        removeDocument,
        addSummaryToDoc,
        addMessageToDoc,
        quizAttempts,
        flashcardSets,
        activities,
        seenQuestions,
        markQuestionsSeen,
        recordQuizCompletion,
        saveFlashcards,
        updateFlashcardStatus,
        removeFlashcardSet,
        updatePreferences,
        theme,
        setTheme,
        preferredLanguage,
        setPreferredLanguage,
        authModalOpen,
        authModalPrompt,
        pendingIntent,
        openAuthModal,
        closeAuthModal,
        consumePendingQuestion,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        logOut,
        deleteAccount,
        quizPreset,
        setQuizPreset,
        levelUpEvent,
        clearLevelUpEvent: () => setLevelUpEvent(null),
        toast,
        showToast,
        getIdToken,
        refreshData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
