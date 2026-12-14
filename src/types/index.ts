// ─── Pagination ──────────────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

// ─── Sports ───────────────────────────────────────────────────────────────────
export interface Sport {
  id: string;
  name: string;
  slug: string;
  icon: string;
  active: boolean;
}

// ─── User & Roles ─────────────────────────────────────────────────────────────
export type UserRole = "player" | "coach" | "scout" | "admin" | "fan";
export type AgeGroup = "u13" | "u17" | "u20" | "senior";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  age_group: AgeGroup;
  province: string;
  is_active: boolean;
  verified_at: string | null;
  last_active_at: string | null;
  created_at: string;
}

// ─── Identity Verification ────────────────────────────────────────────────────
export type VerificationStatus = "pending" | "approved" | "rejected" | "flagged";

export interface IdentityVerification {
  id: string;
  user_id: string;
  user: User;
  document_type: string;
  ai_confidence_score: number;
  status: VerificationStatus;
  admin_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
}

// ─── Training Sessions ────────────────────────────────────────────────────────
export type SessionType = "programme" | "free";
export type SessionStatus = "active" | "completed" | "aborted";

export interface TrainingSession {
  id: string;
  user_id: string;
  user: User;
  session_type: SessionType;
  focus_area: string;
  overall_score: number | null;
  status: SessionStatus;
  created_offline: boolean;
  created_at: string;
  completed_at: string | null;
}

// ─── Subscriptions ────────────────────────────────────────────────────────────
export type PlanType = "weekly" | "monthly" | "3-month";
export type SubStatus = "active" | "grace_period" | "cancelled";

export interface PlayerSubscription {
  id: string;
  user_id: string;
  user: User;
  plan_type: PlanType;
  status: SubStatus;
  payment_method: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
}

// ─── Scout Contact Requests ───────────────────────────────────────────────────
export type ContactRequestStatus = "pending" | "approved" | "rejected";

export interface ScoutContactRequest {
  id: string;
  scout_id: string;
  scout: User;
  player_id: string;
  player: { initials: string; region: string; position: string };
  reason: string;
  status: ContactRequestStatus;
  admin_reviewed_at: string | null;
  created_at: string;
}

// ─── Coach Squad ──────────────────────────────────────────────────────────────
export type PlayerStatus = "fit" | "injured" | "caution";

export interface SquadMember {
  id: string;
  name: string;
  position: string;
  shirt_no: number | null;
  age_phase: string | null;
  status: PlayerStatus;
  status_note: string | null;
  boot_size: string | null;
  player_user_id: string | null;
  joined_at: string;
  stats: {
    sessions_14d: number;
    avg_score: number | null;
    last_session: string | null;
  };
}

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
export interface DashboardStats {
  total_users: number;
  pending_verifications: number;
  active_subscriptions: number;
  sessions_today: number;
  pending_scout_requests: number;
  new_users_this_week: number;
}

// types/index.ts
export type PositionType = "FW" | "MID" | "DEF" | "GK";

export interface AttributeScore {
  pace: number;
  technical: number;
  tactical: number;
  physical: number;
  scanning: number;
}

export interface BiometricData {
  overallForm: number;
  explosivePower: number;
  symmetryScore: number;
  fatigueIndex: number;
  hasData: boolean;
  lastScanDate: string | null;
  movementEfficiency?: number;
  injuryRisk?: number;
}

export interface ScoutingProfile {
  id?: string;
  playerId: string;
  coachId: string;
  position: PositionType;
  attributes: AttributeScore;
  overallScore: number;
  biometricData?: BiometricData;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}