import { ArrowRight, BookOpen, Layers, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { postJson } from '../../lib/apiClient';
import {
  SUBJECTS,
  SUBJECT_CATEGORIES,
  SUBJECT_IMAGES,
  type SubjectCategory,
  type SubjectInfo,
} from '../../data/subjects';
import type { DifficultyLevel } from '../../types/app';

export const SubjectsView: React.FC = () => {
  const {
    quizAttempts,
    profile,
    updatePreferences,
    setActiveNav,
    setQuizPreset,
    saveFlashcards,
    preferredLanguage,
    showToast,
  } = useApp();

  const [category, setCategory] = useState<'All' | SubjectCategory>('All');
  const [search, setSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<SubjectInfo | null>(null);
  const [selectedDiff, setSelectedDiff] = useState<DifficultyLevel>('Beginner');
  const [creatingDeck, setCreatingDeck] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SUBJECTS.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.topics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  const statsForSubject = (name: string) => {
    const matching = quizAttempts.filter((a) => a.subject.toLowerCase() === name.toLowerCase());
    if (!matching.length) return { quizzes: 0, accuracy: 0 };
    const avg = Math.round(matching.reduce((acc, a) => acc + a.accuracy, 0) / matching.length);
    return { quizzes: matching.length, accuracy: avg };
  };

  const toggleFocusSubject = (subjectId: string) => {
    if (!profile) return;
    const set = new Set(profile.selectedSubjects);
    if (set.has(subjectId)) set.delete(subjectId);
    else set.add(subjectId);
    void updatePreferences({ selectedSubjects: Array.from(set) });
  };

  const handleGenerateFlashcards = async (subject: SubjectInfo) => {
    setCreatingDeck(true);
    try {
      const data = await postJson<{ cards?: Array<{ front: string; back: string; hint?: string }> }>(
        '/api/flashcards/generate',
        {
          title: subject.name,
          sourceType: 'subject',
          content: `${subject.starterNotes} Focus on ${selectedDiff} level concepts across: ${subject.topics.join(', ')}.`,
          count: 8,
          language: preferredLanguage,
        }
      );
      const cards = (data.cards || []).map((c, i: number) => ({
        id: `fc-${Date.now()}-${i}`,
        front: c.front,
        back: c.back,
        hint: c.hint || '',
        status: 'new' as const,
      }));
      if (cards.length) {
        await saveFlashcards({
          id: `set-${Date.now()}`,
          title: `${subject.name} (${selectedDiff})`,
          sourceType: 'subject',
          learnedCount: 0,
          cards,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        setActiveNav('flashcards');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Flashcard generation failed.');
    } finally {
      setCreatingDeck(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Explore Subjects
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Browse {SUBJECTS.length} curated subjects across Science, Technology, Math, Languages, Engineering, and General Education.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects or topics…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['All', ...SUBJECT_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Category Featured Visual Banners */}
      {category === 'All' && !search && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { cat: 'Science' as const, img: SUBJECT_IMAGES.science, title: 'Science & Labs', desc: 'Physics, Chemistry, Biology, Biotech & Astronomy' },
            { cat: 'Computer and Technology' as const, img: SUBJECT_IMAGES.cs, title: 'Computer & AI', desc: 'CS, Machine Learning, Analytics, Security & Cloud' },
            { cat: 'Mathematics' as const, img: SUBJECT_IMAGES.math, title: 'Math & Engineering', desc: 'Calculus, Statistics, Civil, Mechanical & Electrical' },
          ].map((b) => (
            <button
              key={b.cat}
              onClick={() => setCategory(b.cat)}
              className="group relative h-44 overflow-hidden rounded-2xl border border-slate-200 text-left dark:border-slate-800"
            >
              <img
                src={b.img}
                alt={b.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-5 flex flex-col justify-end">
                <p className="font-display text-lg font-bold text-white">{b.title}</p>
                <p className="mt-0.5 text-xs text-slate-200">{b.desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Subject Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((subject) => {
          const st = statsForSubject(subject.name);
          const isFocused = profile?.selectedSubjects.includes(subject.id);
          return (
            <div
              key={subject.id}
              onClick={() => setSelectedSubject(subject)}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-500/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/50"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{subject.category}</span>
                  <span>
                    {st.quizzes > 0 ? `${st.accuracy}% avg` : isFocused ? 'Saved' : `${subject.topics.length} topics`}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {subject.name}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {subject.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <span className="text-slate-500 tabular-nums dark:text-slate-400">
                  {st.quizzes > 0 ? `${st.quizzes} quizzes taken` : 'Ready to practice'}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subject Detail Modal */}
      {selectedSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedSubject(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-scale-pop"
          >
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
              {selectedSubject.category}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {selectedSubject.name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {selectedSubject.description}
            </p>

            {/* Difficulty selector */}
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Select Difficulty Level
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['Beginner', 'Intermediate', 'Advanced', 'Expert'] as DifficultyLevel[]).map((diff) => (
                  <button
                    key={diff}
                    onClick={() => setSelectedDiff(diff)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      selectedDiff === diff
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>

            {/* Topics list */}
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Core Topics &amp; Practice Modules
              </p>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {selectedSubject.topics.map((topic) => (
                  <div
                    key={topic}
                    className="flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{topic}</span>
                    <button
                      onClick={() => {
                        setQuizPreset({
                          subjectId: selectedSubject.id,
                          topic,
                          difficulty: selectedDiff,
                        });
                        setSelectedSubject(null);
                        setActiveNav('quizzes');
                      }}
                      className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 whitespace-nowrap"
                    >
                      Practice Quiz
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => {
                  setQuizPreset({
                    subjectId: selectedSubject.id,
                    topic: 'All Topics',
                    difficulty: selectedDiff,
                  });
                  setSelectedSubject(null);
                  setActiveNav('quizzes');
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" />
                Start {selectedDiff} Quiz
              </button>
              <button
                disabled={creatingDeck}
                onClick={() => void handleGenerateFlashcards(selectedSubject)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Layers className="h-4 w-4" />
                {creatingDeck ? 'Generating…' : 'Flashcards'}
              </button>
              {profile && (
                <button
                  onClick={() => toggleFocusSubject(selectedSubject.id)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {profile.selectedSubjects.includes(selectedSubject.id) ? 'Saved' : 'Save Subject'}
                </button>
              )}
              <button
                onClick={() => setSelectedSubject(null)}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
