import { lazy } from 'react'
import type { RouteObject } from 'react-router'
import { Layout } from './Layout'

// Every page is code-split, so the shell loads fast and each page loads on first
// use. Keep content imports out of this file and Layout.
const HomePage = lazy(() => import('../pages/HomePage'))
const LearnPage = lazy(() => import('../pages/LearnPage'))
const ServicesPage = lazy(() => import('../pages/ServicesPage'))
const PracticePage = lazy(() => import('../pages/PracticePage'))
const QuestionsPage = lazy(() => import('../pages/QuestionsPage'))
const MockExamPage = lazy(() => import('../pages/MockExamPage'))
const ProgressPage = lazy(() => import('../pages/ProgressPage'))
const ExplorePage = lazy(() => import('../pages/ExplorePage'))
const DrillsPage = lazy(() => import('../pages/DrillsPage'))
const SimPage = lazy(() => import('../pages/SimPage'))
const ComparePage = lazy(() => import('../pages/ComparePage'))
const BuilderPage = lazy(() => import('../pages/BuilderPage'))
const FlashcardsPage = lazy(() => import('../pages/FlashcardsPage'))
const FlashcardReviewPage = lazy(() => import('../pages/FlashcardReviewPage'))
const FlashcardDeckPage = lazy(() => import('../pages/FlashcardDeckPage'))
const GuidePage = lazy(() => import('../pages/GuidePage'))
const WalkthroughPage = lazy(() => import('../pages/WalkthroughPage'))

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'learn', element: <LearnPage /> },
      { path: 'learn/:taskId', element: <LearnPage /> },
      { path: 'services', element: <ServicesPage /> },
      { path: 'services/:serviceId', element: <ServicesPage /> },
      { path: 'practice', element: <PracticePage /> },
      { path: 'questions', element: <QuestionsPage /> },
      { path: 'questions/:itemId', element: <QuestionsPage /> },
      { path: 'mock', element: <MockExamPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'explore', element: <ExplorePage /> },
      { path: 'explore/sims', element: <SimPage /> },
      { path: 'explore/sims/:simId', element: <SimPage /> },
      { path: 'explore/compare', element: <ComparePage /> },
      { path: 'explore/compare/:compareId', element: <ComparePage /> },
      { path: 'explore/builder', element: <BuilderPage /> },
      { path: 'explore/builder/:scenarioId', element: <BuilderPage /> },
      { path: 'explore/drills', element: <DrillsPage /> },
      { path: 'explore/drills/:deckId', element: <DrillsPage /> },
      { path: 'explore/walkthroughs', element: <WalkthroughPage /> },
      { path: 'explore/walkthroughs/:walkthroughId', element: <WalkthroughPage /> },
      { path: 'guides/:slug', element: <GuidePage /> },
      { path: 'flashcards', element: <FlashcardsPage /> },
      { path: 'flashcards/review', element: <FlashcardReviewPage /> },
      { path: 'flashcards/deck/:deckId', element: <FlashcardDeckPage /> },
      { path: '*', element: <h1 className="text-2xl font-semibold">Page not found</h1> },
    ],
  },
]
