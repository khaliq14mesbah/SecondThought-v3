
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  tensionScore?: number;
  isNeutralReframing?: boolean;
}

export interface ChatBotMessage {
  role: 'user' | 'model';
  parts: string[];
}

export interface TensionFactors {
  emotionalIntensity: number;
  timePressure: number;
  reversibility: number;
  longTermImpact: number;
}

export interface TensionAnalysis {
  message: string;
  score: number;
  factors: TensionFactors;
  outcomeLens: string;
  projection30Days: number[];
  neutralReframing: string;
}

export interface RiskHistoryPoint {
  time: string;
  score: number;
}

export interface ProjectionPoint {
  day: string;
  score: number;
}
