import {
  DropIcon,
  FootprintsIcon,
  ForkKnifeIcon,
  HeartbeatIcon,
  PersonIcon,
  PillIcon,
  TestTubeIcon,
  ThermometerIcon,
  type Icon,
} from 'phosphor-react-native';
import { type Theme } from './theme';

interface Feature {
  label: string;
  icon: Icon;
  /** Theme token for the icon, progress, chart line and selected chips. */
  color: keyof Theme['colors'];
  /** Theme token for the tinted background behind it. */
  soft: keyof Theme['colors'];
}

/**
 * The only place that says how a tracker looks. Every screen reads it from here
 * (or renders <FeatureIcon>), so a tracker cannot change colour between screens.
 */
export const FEATURES = {
  water: { label: 'Water', icon: DropIcon, color: 'featureWater', soft: 'featureWaterSoft' },
  vitamins: { label: 'Vitamins', icon: PillIcon, color: 'featureVitamins', soft: 'featureVitaminsSoft' },
  nutrition: { label: 'Nutrition', icon: ForkKnifeIcon, color: 'featureNutrition', soft: 'featureNutritionSoft' },
  weight: { label: 'Weight', icon: PersonIcon, color: 'featureWeight', soft: 'featureWeightSoft' },
  kicks: { label: 'Kicks', icon: FootprintsIcon, color: 'featureKicks', soft: 'featureKicksSoft' },
  symptoms: { label: 'Symptoms', icon: ThermometerIcon, color: 'featureSymptoms', soft: 'featureSymptomsSoft' },
  glucose: { label: 'Glucose', icon: TestTubeIcon, color: 'featureGlucose', soft: 'featureGlucoseSoft' },
  bp: { label: 'Blood pressure', icon: HeartbeatIcon, color: 'featureBp', soft: 'featureBpSoft' },
} as const satisfies Record<string, Feature>;

export type FeatureId = keyof typeof FEATURES;
