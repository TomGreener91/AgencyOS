import type { UiColor } from '@/components/shared/ui/uiColors';

export type RatingScale = { min: number; max: number; labels: Record<number, string> };

export type ScoreSubject = 'stakeholder' | 'organisation';

export type ScoreFactor = {
  id: string;
  name: string;
  lowLabel: string;
  highLabel: string;
  archived?: boolean;
};

export type ScoreTier = { id: string; name: string; minTotal: number; color: UiColor };

export type RatingDimension = {
  id: string;
  kind: 'rating';
  name: string;
  description?: string;
  appliesTo: ScoreSubject[];
  scale: RatingScale;
  color: UiColor;
  archived?: boolean;
};

export type CompositeDimension = {
  id: string;
  kind: 'composite';
  name: string;
  description?: string;
  appliesTo: ScoreSubject[];
  factors: ScoreFactor[];
  factorScale: RatingScale;
  tiers: ScoreTier[];
  color: UiColor;
  archived?: boolean;
};

export type ScoreDimension = RatingDimension | CompositeDimension;

export type ScoringMap = {
  xDimensionId: string;
  yDimensionId: string;
  quadrantLabels: [string, string, string, string];
};

export type ScoringModel = {
  dimensions: ScoreDimension[];
  map?: ScoringMap;
  opportunityValueScale: RatingScale;
};
