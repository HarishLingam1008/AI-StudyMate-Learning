import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Clock,
  FileText,
  Flame,
  Target,
  TrendingUp,
  Trophy,
  Upload,
} from 'lucide-react';
import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { BADGES, getLevelInfo, getTodayKey } from '../../data/gamification';
import { HERO_IMAGE, SUBJECTS } from '../../data/subjects';
import type { DifficultyLevel } from '../../types/app';

export const DashboardView: React.FC = () => {
  const {
    user,
    profile,
    documents,
    quizAttempts,
    activities,
    setActiveNav,
    setQuizPreset,
    openAuthModal,
  } = useApp();

  const totalXp = profile?.totalXp || 0;
  const levelInfo = getLevelInfo(totalXp);
  const accuracy =
    profile && profile.totalQuestions > 0
      ? Math.round((profile.correctAnswers / profile.totalQuestions) * 100)
      : 0;
  const todayCompleted = quizAttempts.some(
    (a) => a.isDailyChallenge && a.challengeDate === getTodayKey()
  );

  // Build real 7-day chart series from actual quizAttempts
  const weeklySeries = useMemo(() => {
    const days: Array<{ key: string; label: string; xp: number; quizzes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const matching = quizAttempts.filter((a) => a.createdAt.slice(0, 10) === key);
      days.push({
        key,
        label,
        xp: matching.reduce((s, a) => s + a.xpEarned, 0),
        quizzes: matching.length,
      });
    }
    return days;
  }, [quizAttempts]);

  // Subject performance breakdown from real quizAttempts
  const subjectStats = useMemo(() => {
    const map = new Map<string, { subject: string; totalQ: number; correct: number; quizzes: number }>();
    for (const a of quizAttempts) {
      const prev = map.get(a.subject) || { subject: a.subject, totalQ: 0, correct: 0, quizzes: 0 };
      prev.totalQ += a.totalQuestions;
      prev.correct += a.correctCount;
      prev.quizzes += 1;
      map.set(a.subject, prev);
    }
    return Array.from(map.values())
      .map((s) => ({
        subject: s.subject.length > 16 ? `${s.subject.slice(0, 15)}…` : s.subject,
        fullSubject: s.subject,
        accuracy: s.totalQ > 0 ? Math.round((s.correct / s.totalQ) * 100) : 0,
        quizzes: s.quizzes,
      }))
      .sort((a, b) => b.quizzes - a.quizzes);
  }, [quizAttempts]);

  // Accuracy progression over latest 10 attempts
  const accuracyTrend = useMemo(() => {
    return [...quizAttempts]
      .slice(0, 10)
      .reverse()
      .map((a, i) => ({
        attempt: `#${i + 1}`,
        accuracy: a.accuracy,
        subject: a.subject,
      }));
  }, [quizAttempts]);

  // Personalized learning recommendations based strictly on real performance
  const recommendations = useMemo(() => {
    const strong = subjectStats.filter((s) => s.accuracy >= 80);
    const weak = subjectStats.filter((s) => s.accuracy < 65);
    const nextDiff = (acc: number): DifficultyLevel =>
      acc >= 85 ? 'Advanced' : acc >= 70 ? 'Intermediate' : 'Beginner';
    return { strong, weak, nextDiff };
  }, [subjectStats]);

  return (
    <div className="space-y-6">
      {/* Editorial Hero Split */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-between p-6 sm:p-8">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {user && profile
                  ? `Level ${levelInfo.level} · ${levelInfo.title}`
                  : 'AI-Powered Learning Platform'}
              </p>
              <h1
                className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {user && profile
                  ? `Welcome back, ${profile.displayName.split(' ')[0]}`
                  : 'Master any subject from your own documents'}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[15px]">
                Upload textbooks or lecture notes for grounded summaries in English or Tamil, ask source-cited questions, drill adaptive quizzes, and build daily mastery across 45 subjects.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => setActiveNav('library')}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                Upload PDF
              </button>
              <button
                onClick={() => setActiveNav('quizzes')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" />
                Start Smart Quiz
              </button>
              {!user && (
                <button
                  onClick={() => openAuthModal()}
                  className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400 px-2 whitespace-nowrap"
                >
                  Sign in to sync
                </button>
              )}
            </div>
          </div>

          <div className="relative min-h-[210px] lg:min-h-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img
              src={HERO_IMAGE}
              alt="AI StudyMate focused study workspace"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Daily Challenge Banner */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-blue-700">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {todayCompleted
                ? "Today's Daily Challenge Completed"
                : 'Your Daily Knowledge Challenge is Ready!'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {todayCompleted
                ? 'Come back tomorrow for a fresh cross-subject challenge and keep your streak going.'
                : 'Five mixed questions across Science, Computing, Math, and Reasoning to boost your streak.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setActiveNav('daily')}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap"
        >
          {todayCompleted ? 'View Challenge' : 'Take Challenge'}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* KPI Strip — 100% real data from Firestore */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Total XP',
            value: totalXp.toLocaleString(),
            sub: levelInfo.nextTitle ? `${levelInfo.xpToNext} XP to ${levelInfo.nextTitle}` : 'Max level reached',
            icon: Trophy,
          },
          {
            label: 'Quizzes Completed',
            value: String(profile?.totalQuizzes || quizAttempts.length),
            sub: `${profile?.totalQuestions || 0} questions attempted`,
            icon: Target,
          },
          {
            label: 'Overall Accuracy',
            value: `${accuracy}%`,
            sub: `${profile?.correctAnswers || 0} correct answers`,
            icon: TrendingUp,
          },
          {
            label: 'Learning Streak',
            value: `${profile?.streakDays || 0}d`,
            sub: `Best ${profile?.longestStreak || 0}d · ${profile?.studyMinutes || 0}m studied`,
            icon: Flame,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium">{kpi.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {kpi.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {kpi.sub}
              </p>
            </div>
          );
        })}
      </section>

      {/* Level Progress Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Level {levelInfo.level} — {levelInfo.title}
          </p>
          <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {totalXp.toLocaleString()} / {levelInfo.nextMinXp.toLocaleString()} XP ({levelInfo.progressPct}%)
          </p>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-blue-700 transition-all duration-500"
            style={{ width: `${levelInfo.progressPct}%` }}
          />
        </div>
      </section>

      {/* Charts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Weekly XP Earned */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Weekly Learning Progress
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">XP earned over the last 7 days</p>
          <div className="mt-4 h-56 w-full">
            {quizAttempts.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center dark:border-slate-800">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No quiz activity yet</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Complete your first quiz to plot daily XP.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={34} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(148,163,184,0.25)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="xp" name="XP Earned" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Accuracy Improvement */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Accuracy Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Performance across recent quiz sessions</p>
          <div className="mt-4 h-56 w-full">
            {accuracyTrend.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center dark:border-slate-800">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No scores recorded yet</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Your accuracy curve will appear after completing quizzes.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={accuracyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="attempt" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={34} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(148,163,184,0.25)',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy %"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#059669' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Personalized Recommendations + Recent Activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Personalized Study Plan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tailored recommendations based on your actual quiz accuracy
          </p>

          {subjectStats.length === 0 ? (
            <div className="mt-4 space-y-2.5">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Take a diagnostic quiz to unlock strong/weak topic insights. Suggested starters:
              </p>
              {SUBJECTS.slice(0, 3).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{s.category} · Beginner</p>
                  </div>
                  <button
                    onClick={() => {
                      setQuizPreset({ subjectId: s.id, difficulty: 'Beginner' });
                      setActiveNav('quizzes');
                    }}
                    className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Start
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {recommendations.weak.map((w) => (
                <div
                  key={w.fullSubject}
                  className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/20"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Revise {w.fullSubject}
                    </p>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Weak area · {w.accuracy}% accuracy — practice Beginner/Intermediate
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      const found = SUBJECTS.find((s) => s.name === w.fullSubject);
                      setQuizPreset({
                        subjectId: found?.id,
                        difficulty: recommendations.nextDiff(w.accuracy),
                      });
                      setActiveNav('quizzes');
                    }}
                    className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 whitespace-nowrap"
                  >
                    Practice
                  </button>
                </div>
              ))}
              {recommendations.strong.map((st) => (
                <div
                  key={st.fullSubject}
                  className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Level up {st.fullSubject}
                    </p>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      Strong area · {st.accuracy}% accuracy — try {recommendations.nextDiff(st.accuracy)}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      const found = SUBJECTS.find((s) => s.name === st.fullSubject);
                      setQuizPreset({
                        subjectId: found?.id,
                        difficulty: recommendations.nextDiff(st.accuracy),
                      });
                      setActiveNav('quizzes');
                    }}
                    className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 whitespace-nowrap"
                  >
                    Challenge
                  </button>
                </div>
              ))}
              {recommendations.weak.length === 0 && recommendations.strong.length === 0 && (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Steady progress! Try exploring a new subject or advancing to Intermediate difficulty.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Recent Activity + Docs count */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recent Activity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {documents.length} documents in library · {profile?.badges.length || 0}/{BADGES.length} badges unlocked
              </p>
            </div>
            <button
              onClick={() => setActiveNav('profile')}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              View Profile
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <Clock className="h-6 w-6 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Uploaded PDFs, completed quizzes, and decks will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {activities.slice(0, 6).map((act) => (
                <div key={act.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {act.type === 'document' ? (
                      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : act.type === 'badge' || act.type === 'level' ? (
                      <Award className="h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <Target className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {act.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {act.detail}
                      </p>
                    </div>
                  </div>
                  {act.xpEarned > 0 && (
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{act.xpEarned} XP
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
