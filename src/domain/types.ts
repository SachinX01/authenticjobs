export interface Employer {
  id: string;
  name: string;
  aliases: string[];
  officialDomains: string[];
  careersUrl?: string;
  offerVerificationUrl?: string;
  recruitmentPolicy?: string;
  sourceUrls: string[];
  scope: string;
  lastReviewedAt: string;
  notes: string;
}
export type Source =
  | "submitted text"
  | "extracted document"
  | "local rule"
  | "curated official source"
  | "user-reported verification"
  | "AI suggestion";
export type Status =
  "concern" | "no issue observed" | "unknown" | "not applicable";
export type Level =
  | "High concern"
  | "Caution"
  | "No major warning signs detected"
  | "Insufficient information";
export interface Finding {
  id: string;
  ruleId: string;
  category: string;
  severity: "critical" | "high" | "moderate";
  status: Status;
  evidenceExcerpt: string;
  start: number;
  end: number;
  sourceType: Source;
  sourceRef?: string;
  explanation: string;
  recommendedAction: string;
  createdAt: string;
}
export interface ScanResult {
  id: string;
  inputType: "message" | "url" | "image" | "pdf";
  analyzedAt: string;
  rulesVersion: string;
  extractedSummary: Record<string, string[]>;
  findings: Finding[];
  concernLevel: Level;
  completedChecks: number;
  applicableChecks: number;
  checks: Record<string, Status>;
  limitations: string[];
  // Who appears to be hiring. Sets what counts as normal for the contact checks.
  context?: { kind: "enterprise" | "agency" | "personal-post" | "general"; label: string; normal: string; employer?: string };
}
export type Stage =
  "discovered" | "applied" | "interview" | "offer" | "onboarding" | "closed";
export interface Opportunity {
  id: string;
  title: string;
  employerId?: string;
  employerName: string;
  stage: Stage;
  createdAt: string;
  updatedAt: string;
  currentConcern: Level;
  entries: TimelineEntry[];
}
export interface TimelineEntry {
  concern?: Level;
  scanConcern?: Level;
  rulesVersion?: string;
  repeated?: string[];
  resolved?: string;
  event?: string;
  id: string;
  scanId?: string;
  stage: Stage;
  createdAt: string;
  findingsSummary: string[];
  verificationTasks: VerificationTask[];
  optionalRedactedNote?: string;
  // Redacted Deep Scan summary. Counts and labels only, no research text.
  deepScan?: DeepScanSummary;
}
export interface DeepScanSummary {
  coverage: string;
  evidence: string;
  research: string;
  policy: string;
}
export interface VerificationTask {
  id: string;
  action: string;
  status: string;
  sourceType: Source;
  sourceRef?: string;
  reviewedAt?: string;
  note?: string;
}
export interface IncidentPlan {
  selectedTypes: string[];
  actionIds: string[];
  optionalRedactedNotes?: string;
  createdAt: string;
}
