import { type Session } from '@supabase/supabase-js';
import {
  type ChatMessage,
  type DatingSource,
  type GlucoseUnit,
  type HealthLogProposal,
  type MultiplesType,
  type PregnancyStatus,
  type SizeDisplayMode,
} from './database';

// Re-export database types
export type {
  User,
  ChatMessage,
  HealthLogProposal,
  Reminder,
  ReminderScheduleKind,
  NotificationPreferences,
  HabitProposal,
  DatingSource,
  GlucoseLog,
  BloodPressureLog,
  ArchivedPregnancy,
  GlucoseContext,
  GlucoseUnit,
  PregnancyStatus,
  MultiplesType,
  SizeDisplayMode,
} from './database';

// Navigation
export type RootStackParamList = {
  '(auth)/login': undefined;
  '(auth)/register': undefined;
  '(auth)/onboarding': undefined;
  '(tabs)/home': undefined;
  '(tabs)/chat': undefined;
  '(tabs)/track': undefined;
  '(tabs)/profile': undefined;
  '(modals)/paywall': undefined;
  '(modals)/pregnancy-card': undefined;
  '(modals)/settings': undefined;
  '(modals)/reminders': undefined;
  '(modals)/doctor-report': undefined;
};

// Auth
export interface AuthSession {
  user: {
    id: string;
    email: string;
  };
  session: Session;
}

// Onboarding
export interface OnboardingData {
  firstName: string;
  pregnancyStartDate: Date | null;
  dueDate: Date | null;
  datingSource: DatingSource;
  obLockEnabled: boolean;
  ultrasoundDate: Date | null;
  ultrasoundGaWeeks: number;
  ultrasoundGaDays: number;
  babyCount: 1 | 2 | 3;
  babyLabels: string[];
  multiplesType: MultiplesType | null;
  dietaryPreferences: string[];
  healthConditions: string[];
  prePregnancyWeightKg: number | null;
  heightCm: number | null;
  glucoseUnit: GlucoseUnit;
  bloodType?: string;
  emergencyContact?: string;
}

// Chat
export type AIProvider = 'openai' | 'gemini' | 'groq';
export type AIModel = 'gpt-4o-mini' | 'gemini-3.1-flash-lite' | 'openai/gpt-oss-120b' | string;

export type ChatMessageWithProposals = ChatMessage & {
  proposedLogs?: HealthLogProposal[];
};

export interface ChatMessageUI {
  _id: string;
  text: string;
  createdAt: Date;
  user: {
    _id: string | number;
    name?: string;
    avatar?: string;
  };
  image?: string;
  imageBase64?: string;
  pending?: boolean;
  provider?: AIProvider;
  model?: AIModel | string;
  toolCallHint?: string;
  suggestedQuestions?: string[];
  proposedLogs?: HealthLogProposal[];
}

// Pregnancy
export interface PregnancyWeekInfo {
  week: number;
  fruitName: string;
  comparisonName: string;
  babyLength: string;
  babyWeight: string;
  lengthBasis: 'crl' | 'chl';
  description: string;
}

// Tracking
export type MetricType = 'weight' | 'calories' | 'water' | 'symptom' | 'vitamin';

export interface DailyMetrics {
  calories: number;
  water: number;
  weight: number | null;
  symptoms: string[];
  vitaminsTaken: string[];
}
