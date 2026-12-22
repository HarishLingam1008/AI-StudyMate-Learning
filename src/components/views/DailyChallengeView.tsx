import { CalendarCheck, CheckCircle2, Trophy, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { postJson } from '../../lib/apiClient';
import { getTodayKey } from '../../data/gamification';

interface DailyQuestion {
  subject: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export const DailyChallengeView: React.FC = () => {
  const { quizAttempts, recordQuizCompletion, user, openAuthModal } = useApp();
  const today = getTodayKey();
  const alreadyCompleted = quizAttempts.find(
    (a) => a.isDailyChallenge && a.challengeDate === today
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState('');
  const [questions, setQuestions] = useState<DailyQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [done, setDone] = useState<{ correct: number; total: number; xpEarned: number } | null>(null);
  const [startMs, setStartMs] = useState(0);

  const loadChallenge = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await postJson<{ theme?: string; questions?: DailyQuestion[] }>(
        '/api/daily-challenge'
      );
      setTheme(data.theme || 'Daily Cross-Subject Challenge');
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
      setIdx(0);
      setAnswers({});
      setDone(null);
      setStartMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start daily challenge.');
    } finally {
      setLoading(false);
    }
  };

  const finishChallenge = async () => {
    let correct = 0;
    questions.forEach((q, i) => {
      if (answers[i] === q.correctAnswer) correct += 1;
    });
    const res = await recordQuizCompletion({
      subject: 'Daily Challenge',
      topic: theme || 'Mixed Subjects',
      difficulty: 'Intermediate',
      totalQuestions: questions.length,
      correctCount: correct,
      durationSeconds: Math.max(1, Math.round((Date.now() - startMs) / 1000)),
      isDailyChallenge: true,
      sessionKey: `daily-${today}`,
    });
    setDone({ correct, total: questions.length, xpEarned: res.xpEarned });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Daily Knowledge Challenge
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {today} · Five varied questions across multiple subjects to build your daily streak.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {alreadyCompleted && !done && questions.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
            Daily Challenge Complete!
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            You scored {alreadyCompleted.correctCount}/{alreadyCompleted.totalQuestions} ({alreadyCompleted.accuracy}%) and earned +{alreadyCompleted.xpEarned} XP today.
          </p>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Return tomorrow for a fresh set of questions and keep your streak alive.
          </p>
        </div>
      ) : done ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <Trophy className="mx-auto h-12 w-12 text-blue-700 dark:text-blue-400" />
            <h2 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Challenge Complete: {done.correct}/{done.total}
            </h2>
            <p className="mt-1 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              +{done.xpEarned} XP Earned
            </p>
            {!user && (
              <button
                onClick={() => openAuthModal('Sign in to save your daily streak and leaderboard rank.')}
                className="mt-4 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Sign in to Save Streak
              </button>
            )}
          </div>

          <div className="space-y-3">
            {questions.map((q, i) => {
              const ok = answers[i] === q.correctAnswer;
              return (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start gap-2.5">
                    {ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <div>
                      <p className="text-xs text-slate-500">{q.subject} · {q.difficulty}</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">{q.question}</p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Correct: <strong>{q.correctAnswer}</strong> — {q.explanation}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
            <CalendarCheck className="h-7 w-7" />
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Your Daily Knowledge Challenge is Ready!
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Answer 5 curated questions spanning Science, Computing, Math, History, and Logical Reasoning to earn bonus XP and extend your streak.
          </p>
          <button
            disabled={loading}
            onClick={() => void loadChallenge()}
            className="mt-6 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? 'Preparing Challenge…' : 'Start Today’s Challenge'}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{theme}</span>
            <span className="tabular-nums font-medium">
              {idx + 1} / {questions.length}
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-blue-700 dark:text-blue-400">
            {questions[idx].subject} · {questions[idx].difficulty}
          </p>
          <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">
            {questions[idx].question}
          </h2>
          <div className="mt-5 space-y-2.5">
            {questions[idx].options.map((opt) => {
              const selected = answers[idx] === opt;
              return (
                <button
                  key={opt}
                  onClick={() => setAnswers((prev) => ({ ...prev, [idx]: opt }))}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    selected
                      ? 'border-blue-700 bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100'
                      : 'border-slate-200 text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex justify-end">
            {idx < questions.length - 1 ? (
              <button
                disabled={!answers[idx]}
                onClick={() => setIdx((i) => i + 1)}
                className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40 hover:bg-blue-800"
              >
                Next Question
              </button>
            ) : (
              <button
                disabled={!answers[idx]}
                onClick={() => void finishChallenge()}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40 hover:bg-emerald-700"
              >
                Complete Challenge
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
