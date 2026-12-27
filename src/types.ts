export type ProjectFileMap = Record<string, string>;
export type TargetStack = 'react-ts' | 'static-web';

export interface SpecialistBadge {
  id: string;
  name: string;
}

export interface BuildValidationSummary {
  ok: boolean;
  errorCount: number;
  warningCount: number;
  bundleVerified: boolean;
  autoRepaired?: boolean;
  gateStatus?: 'passed' | 'failed';
  repairPasses?: number;
  errors?: string[];
  warnings?: string[];
  auditSummary?: {
    framework: string;
    entryFile: string | null;
    checkedFiles: number;
    checkedImports: number;
    circularCount: number;
  };
}

export interface SelectedElement {
  selector: string;
  tagName: string;
  id?: string;
  className?: string;
  textSnippet: string;
  outerHtmlSnippet: string;
}

export interface RuntimeLogEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'info';
  message: string;
  source?: string;
  line?: number;
  column?: number;
  timestamp: number;
}

export type ChatAttachmentKind = 'image' | 'document' | 'file';

export interface ChatAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
  kind?: ChatAttachmentKind;
  size?: number;
  textContent?: string;
}

export interface ReviewClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
  missingAspect?: string;
  reason?: string;
}

export interface PendingBuildReview {
  prompt: string;
  attachment?: ChatAttachment | null;
  elementContext?: SelectedElement | null;
  planText: string;
  status: 'streaming' | 'ready' | 'approved' | 'cancelled' | 'error';
  revisionNote?: string;
  stage?: 'clarifying' | 'plan';
  round?: number;
  introText?: string;
  questions?: ReviewClarifyingQuestion[];
  answers?: Record<string, string>;
  qaHistory?: Array<{ question: string; answer: string }>;
}

export interface BuildProcessStep {
  id: string;
  label: string;
  detail?: string;
  status: 'pending' | 'active' | 'done' | 'error';
}

export interface StreamedFileItem {
  path: string;
  status: 'writing' | 'done';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  attachment?: ChatAttachment;
  elementContext?: SelectedElement;
  errorContext?: string;
  changedFiles?: string[];
  suggestions?: string[];
  versionId?: string;
  durationMs?: number;
  providerId?: string;
  modelId?: string;
  creditsUsed?: number;
  totalTokens?: number;
  status?: 'streaming' | 'done' | 'error';
  kind?: 'default' | 'plan_review';
  review?: PendingBuildReview;
  targetStack?: TargetStack;
  stackReason?: string;
  specialists?: SpecialistBadge[];
  validation?: BuildValidationSummary;
  gamePlan?: GameDirectorPlan;
  qaReport?: GameQaReport;
  buildSteps?: BuildProcessStep[];
}

export interface ProjectVersion {
  id: string;
  number: number;
  label: string;
  timestamp: number;
  files: ProjectFileMap;
  changedFiles: string[];
}

export interface BuildCheckpointState {
  status: 'idle' | 'partial' | 'failed' | 'completed' | 'in_progress';
  currentStep?: string;
  completedSteps?: string[];
  progress?: number;
}

export type GameRuntimeDiagnostics = GameTelemetrySnapshot;
export type GameSkillSummary = GameSkillRecord;

export interface BuilderProject {
  id: string;
  ownerId?: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  files: ProjectFileMap;
  messages: ChatMessage[];
  versions: ProjectVersion[];
  activeVersionId: string;
  lastModelId?: string;
  publishedSlug?: string;
  customDomain?: string;
  stack?: TargetStack;
  isGame?: boolean;
  gameGenre?: string;
  gamePlan?: GameDirectorPlan;
  buildCheckpoint?: BuildCheckpointState;
  lastQaReport?: GameQaReport;
}

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';
export type WorkspaceTab = 'preview' | 'code' | 'game_studio';

// --- Three.js Game Engine & Skills Types ---
export interface GameSkillSecuritySummary {
  safe: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  scannedFiles: number;
  findings: Array<{
    severity: 'info' | 'warning' | 'critical';
    rule: string;
    file: string;
    line: number;
    snippet: string;
  }>;
  scannedAt: number;
}

export interface GameSkillRecord {
  id: string;
  name: string;
  description: string;
  version: string;
  contentHash: string;
  phase: string;
  status: 'discovered' | 'active' | 'disabled' | 'blocked';
  security: GameSkillSecuritySummary;
  references: string[];
  scripts: string[];
  assets: string[];
  hasStarterKit: boolean;
  hasVfxKit: boolean;
  skillMdBytes: number;
  discoveredAt: number;
}

export interface GameSkillPackResponse {
  packName: string;
  packVersion: string;
  sourceCommit: string;
  totalSkills: number;
  activeSkills: number;
  blockedSkills: number;
  expectedCount: number;
  allExpectedPresent: boolean;
  skills: GameSkillRecord[];
}

export interface GameBuildTask {
  id: string;
  title: string;
  skillId: string;
  dependsOn: string[];
  status: 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';
  attempts: number;
  maxAttempts: number;
  outputFiles: string[];
  error?: string;
  updatedAt: number;
}

export interface GameBuildCheckpoint {
  id: string;
  taskId: string;
  label: string;
  timestamp: number;
  fileCount: number;
  summary: string;
}

export interface GameWorkflowCheck {
  id: string;
  dimension: 'technical' | 'professional';
  description: string;
  passed: boolean;
}

export interface GameWorkflowStage {
  number: 1 | 2 | 3 | 4 | 5;
  id: 'project-intake' | 'prototype-build' | 'stage-execution' | 'content-production' | 'delivery';
  name: string;
  summary: string;
  status: 'pending' | 'in_progress' | 'done' | 'needs_review';
  checks: GameWorkflowCheck[];
}

export interface GameDesignDiscipline {
  id: string;
  name: string;
  category: 'Design & Production' | 'Art & Motion' | 'Audio & UI' | 'Engineering & QA';
  stageNumbers: Array<1 | 2 | 3 | 4 | 5>;
  summary: string;
  promptRule: string;
}

export interface GameDesignCatalogResponse {
  sourceName: string;
  stageCount: number;
  disciplineCount: number;
  stages: Array<{
    number: 1 | 2 | 3 | 4 | 5;
    id: string;
    name: string;
    summary: string;
    checkCount: number;
  }>;
  disciplines: GameDesignDiscipline[];
}

export type GameRuntimePreference =
  | 'auto'
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d'
  | 'multi-runtime';

export type GameRenderingStyle = 'pbr' | 'anime' | 'toon' | 'stylized';

export type AnimeShaderPresetId = 'genshin' | 'wuthering' | 'original' | 'custom';

export type AnimeCharacterPartType = 'skin' | 'face' | 'eyes' | 'hair' | 'outfit' | 'other';

export interface AnimeShaderSettings {
  presetId: AnimeShaderPresetId;
  lightTint: string;
  shadowTint: string;
  midTint: string;
  rimTint: string;
  ambientTint: string;
  outlineColor: string;
  exposure: number;
  saturation: number;
  shadowThreshold: number;
  shadowSoftness: number;
  outlineEnabled: boolean;
  outlineWidth: number;
  rimStrength: number;
  rimPower: number;
  specularIntensity: number;
  hairHighlightIntensity: number;
  normalStrength: number;
  emissionIntensity: number;
  metallicStrength: number;
  lightAzimuthDeg: number;
  lightElevationDeg: number;
  mobileOptimized: boolean;
}

export interface AnimeShaderCompatReport {
  style: GameRenderingStyle;
  presetId: AnimeShaderPresetId;
  webglVersion: string;
  isSoftwareGl: boolean;
  isMobileGpu: boolean;
  shaderCompiledOk: boolean;
  totalMeshes: number;
  appliedCount: number;
  fallbackCount: number;
  skippedCount: number;
  outlineCount: number;
  animationClips: string[];
  partCounts: Record<AnimeCharacterPartType, number>;
  warnings: string[];
}

export type GiAssetCategory =
  | 'characters'
  | 'npc'
  | 'monsters'
  | 'weapons'
  | 'skill_objects'
  | 'indoor_interiors';

export type GiLicenseStatus =
  | 'quarantined_review_required'
  | 'blocked_commercial'
  | 'approved_internal';

export interface GiTextureChannelMap {
  diffuse: string[];
  lightmap: string[];
  shadowRamp: string[];
  faceLightmap: string[];
  faceSdf: string[];
  metalMap: string[];
  normalMap: string[];
  emissionMap: string[];
  alphaMap: string[];
  other: string[];
}

export interface GiParsedMaterialJson {
  name: string;
  shaderPathId?: string | number;
  textureEnvs: Record<string, { scaleX: number; scaleY: number; offsetX: number; offsetY: number; assigned: boolean }>;
  floats: Record<string, number>;
  colors: Record<string, { r: number; g: number; b: number; a: number }>;
  detectedPart: 'face' | 'hair' | 'body' | 'weapon' | 'interior' | 'unknown';
}

export interface GiAssetRecord {
  id: string;
  name: string;
  category: GiAssetCategory;
  subCategory?: string;
  repoPath: string;
  sourceUrl: string;
  fbxCount: number;
  textureCount: number;
  materialJsonCount: number;
  hasKnownFiles: boolean;
  licenseId: 'GPL-3.0';
  ipOrigin: string;
  ipRisk: 'third-party-game-ip';
  commercialAllowed: false;
  publicDistributionAllowed: false;
  licenseStatus: GiLicenseStatus;
  reviewNote: string;
  tags: string[];
  lastAuditedAt: number;
}

export interface GiConvertedAssetValidation {
  passed: boolean;
  hasSkeleton: boolean;
  boneCount: number;
  animationClipCount: number;
  animationClips: string[];
  meshCount: number;
  vertexCount: number;
  triangleCount: number;
  materialCount: number;
  hasUv: boolean;
  mappedChannels: string[];
  warnings: string[];
}

export interface GiImportedAssetRecord {
  id: string;
  sourceAssetId: string;
  name: string;
  category: GiAssetCategory;
  originalRepoPath: string;
  convertedFormat: 'glb' | 'metadata-only';
  glbSizeBytes: number;
  licenseId: 'GPL-3.0';
  ipRisk: 'third-party-game-ip';
  commercialAllowed: false;
  publicDistributionAllowed: false;
  licenseStatus: GiLicenseStatus;
  validation: GiConvertedAssetValidation;
  importedAt: number;
}

export interface GiRepoAuditSummary {
  repository: string;
  branch: string;
  licenseSpdx: string;
  repoSizeMb: number;
  lastSyncedAt: number;
  ipRiskNotice: string;
  totalCatalogEntries: number;
  categoryCounts: Record<GiAssetCategory, number>;
  quarantinedCount: number;
  publicAllowedCount: number;
  importedCount: number;
  liveApiSynced: boolean;
  npcFolderPresent: boolean;
}

export interface GameDirectorPlan {
  isGameRequest: boolean;
  genre: string;
  genreLabel: string;
  runtimeMode: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime';
  complexity: 'prototype' | 'standard' | 'aaa';
  renderingStyle?: GameRenderingStyle;
  renderingStyleReason?: string;
  animePreset?: AnimeShaderPresetId;
  selectedSkills: string[];
  skillReasons: Record<string, string>;
  smartRoute?: {
    engine: string;
    engineLabel: string;
    engineSource: string;
    multiBrowserRuntimes?: string[];
    selectedAwesomeSkills?: string[];
    totalSkillsAvailable?: number;
    activeSkillsAvailable?: number;
  };
  designDisciplines?: string[];
  designDisciplineNotes?: Record<string, string>;
  workflowStages?: GameWorkflowStage[];
  designBrief: {
    playerPromise: string;
    coreLoop: string;
    controls: string;
    cameraStyle: string;
    targetSystems: string[];
  };
  tasks: GameBuildTask[];
  checkpoints: GameBuildCheckpoint[];
  contextSummary: string;
  createdAt: number;
  updatedAt: number;
}

export interface GameQaCheckItem {
  id: string;
  step?: number;
  name?: string;
  label?: string;
  status: 'pass' | 'warn' | 'fail';
  passed?: boolean;
  severity?: 'error' | 'warning' | 'info';
  details?: string;
  detail?: string;
  fixHint?: string;
}

export interface GameQaReport {
  ok: boolean;
  score: number;
  passCount: number;
  warnCount: number;
  failCount: number;
  playwrightAvailable: boolean;
  bundleVerified: boolean;
  checks: GameQaCheckItem[];
  defects?: string[];
  scorecard: Array<{
    id: string;
    label: string;
    score: number;
    note: string;
  }>;
  scorecardAverage: number;
  runtime: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'web';
  workflowStages?: GameWorkflowStage[];
  disciplineAudit?: {
    implementedCount: number;
    totalCount: number;
    results: Array<{ id: string; name: string; implemented: boolean; evidence: string }>;
  };
  recommendations: string[];
  generatedAt: number;
}

export interface GameTelemetrySnapshot {
  canvasFound: boolean;
  width: number;
  height: number;
  hasWebgl: boolean;
  webglVersion?: 'WebGL 2' | 'WebGL 1' | 'None';
  webglRenderer?: string;
  webglContextLost?: boolean;
  webglSupported?: boolean;
  pixelVariance?: number;
  isBlank?: boolean;
  mode?: string;
  level?: number;
  score?: number;
  health?: number;
  maxHealth?: number;
  fps?: number;
  drawCalls?: number;
  triangles?: number;
  geometries?: number;
  textures?: number;
  objects?: number;
  seed?: number;
  hasTestHook: boolean;
  updatedAt: number;
}

export interface AssetProviderStatusItem {
  id: 'tripo' | 'gemini_image' | 'elevenlabs' | 'procedural';
  name: string;
  kind: 'model_3d' | 'texture_2d' | 'audio_sfx' | 'all';
  configured: boolean;
  envVar: string | null;
  fallbackMode: string;
}

export interface StreamUsageStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedUsage: boolean;
}

export interface StreamBuildEvent {
  type: 'orchestration' | 'status' | 'delta' | 'file_start' | 'file_end' | 'done' | 'error';
  message?: string;
  text?: string;
  path?: string;
  summary?: string;
  title?: string;
  files?: ProjectFileMap;
  changedFiles?: string[];
  suggestions?: string[];
  targetStack?: TargetStack;
  stackReason?: string;
  specialists?: SpecialistBadge[];
  planSteps?: string[];
  gamePlan?: GameDirectorPlan;
  engineeringPlan?: {
    skillTrack: '100x-engineer' | 'gamedev';
    primarySkillId: string;
    workType: string;
    activeSkillsCount: number;
  };
  threeLayerArchitecture?: {
    active: boolean;
    mode: 'auto';
    skillTrack: '100x-engineer' | 'gamedev';
  };
  qaReport?: GameQaReport;
  validation?: BuildValidationSummary;
  providerId?: 'bankai' | 'gemini';
  modelId?: string;
  latencyMs?: number;
  usage?: StreamUsageStats;
  error?: string;
}

// --- SaaS Platform Entities ---
export type UserRole = 'super_admin' | 'admin' | 'premium' | 'pro' | 'free';
export type UserStatus = 'active' | 'inactive' | 'suspended';
export type PlanTier = 'free' | 'pro' | 'premium';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  email?: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  planId: string;
  createdAt: number;
  updatedAt: number;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  updatedAt: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description?: string;
  priceMonthlyUsd: number;
  monthlyCredits: number;
  maxProjects: number;
  minRole: PlanTier;
  active: boolean;
  updatedAt: number;
}

export interface AiProvider {
  id: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  isPrimary: boolean;
  updatedAt: number;
}

export interface AiModel {
  id: string;
  modelId: string;
  providerId: string;
  displayName: string;
  description?: string;
  enabled: boolean;
  isDefault: boolean;
  creditCostPerRequest: number;
  creditPer1kTokens: number;
  minTier: PlanTier;
  maxTokens: number;
  updatedAt: number;
}

export interface ApiConfiguration {
  id: string;
  providerId: string;
  baseUrl: string;
  defaultModelId: string;
  streamingEnabled: boolean;
  retryAttempts: number;
  timeoutMs: number;
  lastTestStatus: 'untested' | 'ok' | 'error';
  lastTestMessage?: string;
  lastTestLatencyMs?: number;
  updatedAt: number;
}

export interface CreditBalance {
  userId: string;
  balance: number;
  totalGranted: number;
  totalSpent: number;
  updatedAt: number;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  type: 'grant' | 'deduct' | 'usage' | 'refund' | 'plan_bonus' | 'topup';
  amount: number;
  balanceAfter: number;
  requestId?: string;
  modelId?: string;
  note: string;
  actorId: string;
  createdAt: number;
}

export interface AiUsageLog {
  id: string;
  userId: string;
  projectId?: string;
  providerId: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  creditsCharged: number;
  latencyMs: number;
  status: 'success' | 'error';
  errorMessage?: string;
  createdAt: number;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: number;
}

export interface SystemSettings {
  platformName: string;
  allowRegistration: boolean;
  maintenanceMode: boolean;
  defaultPlanId: string;
  welcomeCredits: number;
  rateLimitPerMinute: number;
  supportWhatsapp?: string;
  supportHours?: string;
  updatedAt: number;
}

export interface GatewayStatusResponse {
  bankaiKeyConfigured: boolean;
  bankaiBaseUrl: string;
  geminiKeyConfigured: boolean;
  tripoKeyConfigured?: boolean;
  elevenLabsKeyConfigured?: boolean;
  supportedProviders: Array<{
    id: string;
    name: string;
    configured: boolean;
    baseUrl: string;
  }>;
}

export interface PublishedSite {
  slug: string;
  projectId: string;
  ownerId: string;
  title: string;
  html: string;
  versionNumber: number;
  customDomain?: string;
  publishedAt: number;
  updatedAt: number;
}

export interface CustomDomainRecord {
  domain: string;
  slug: string;
  projectId: string;
  ownerId: string;
  verificationToken: string;
  status: 'pending' | 'verified';
  verifiedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface DomainVerifyResponse {
  domain: string;
  targetHost: string;
  expectedTxt: string;
  cnameMatched: boolean;
  txtMatched: boolean;
  verified: boolean;
  foundCname: string[];
  foundTxt: string[];
  message: string;
}

export interface CreditPackage {
  id: string;
  name: string;
  description?: string;
  credits: number;
  bonusCredits: number;
  priceIdr: number;
  popular: boolean;
  active: boolean;
  sortOrder: number;
  updatedAt: number;
}

export interface PaymentConfiguration {
  id: string;
  provider: string;
  baseUrl: string;
  merchantName: string;
  enabled: boolean;
  qrExpiryMinutes: number;
  defaultMode: string;
  lastTestStatus: 'untested' | 'ok' | 'error';
  lastTestMessage?: string;
  updatedAt: number;
}

export interface PaymentOrder {
  id: string;
  userId: string;
  userName: string;
  orderType: 'subscription' | 'credit_topup';
  targetId: string;
  targetName: string;
  amountIdr: number;
  creditsToGrant: number;
  targetRole?: PlanTier;
  paymentMethod: 'qris';
  provider: string;
  providerTxId?: string;
  qrString?: string;
  qrImageUrl?: string;
  checkoutUrl?: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  fulfilled: boolean;
  expiresAt: number;
  paidAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface AdminPaymentConfigStatus {
  provider: string;
  baseUrl: string;
  merchantName: string;
  qrExpiryMinutes: number;
  apiKeyConfigured: boolean;
  apiKeyMasked: string;
  apiKeySource: 'runtime' | 'env' | 'none';
  webhookSecretConfigured: boolean;
  webhookSecretMasked: string;
  webhookSecretSource: 'runtime' | 'env' | 'none';
  webhookUrl: string;
  updatedAt: number;
}

export type PlaygroundPresetId = 'santai' | 'coding' | 'konten' | 'riset';

export interface PlaygroundMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  attachment?: ChatAttachment;
  providerId?: string;
  modelId?: string;
  latencyMs?: number;
  totalTokens?: number;
  creditsUsed?: number;
  status?: 'streaming' | 'done' | 'error';
}

export interface PlaygroundThread {
  id: string;
  title: string;
  preset: PlaygroundPresetId;
  systemPrompt: string;
  temperature: number;
  messages: PlaygroundMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface StreamChatEvent {
  type: 'delta' | 'done' | 'error';
  text?: string;
  providerId?: 'bankai' | 'gemini';
  modelId?: string;
  latencyMs?: number;
  usage?: StreamUsageStats;
  error?: string;
}

export type LegalSection = 'terms' | 'privacy' | 'refund' | 'security';

export type AppView =
  | 'home'
  | 'builder'
  | 'playground'
  | 'user_dashboard'
  | 'admin_dashboard'
  | 'legal';

export const TIER_RANK: Record<string, number> = {
  free: 0,
  pro: 1,
  premium: 2,
  admin: 3,
  super_admin: 4,
};

export function canUserAccessModel(userRole: UserRole, minTier: PlanTier): boolean {
  return (TIER_RANK[userRole] ?? 0) >= (TIER_RANK[minTier] ?? 0);
}

export function calculateCreditCost(model: AiModel, totalTokens: number): number {
  const tokenCost = (Math.max(0, totalTokens) / 1000) * Math.max(0, model.creditPer1kTokens);
  const raw = Math.max(0, model.creditCostPerRequest) + tokenCost;
  return Math.max(0.1, Math.round(raw * 100) / 100);
}

export function getPlanPriceIdr(plan: Pick<SubscriptionPlan, 'id' | 'priceMonthlyUsd'>): number {
  const raw = Number(plan.priceMonthlyUsd ?? 0);
  if (raw <= 0) return 0;
  // Convert legacy bootstrap USD values (19 / 49) into IDR display if not yet updated by admin
  if (plan.id === 'pro' && raw === 19) return 299000;
  if (plan.id === 'premium' && raw === 49) return 799000;
  return raw;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.max(0, Number(amount) || 0));
}

export const DEFAULT_SUPPORT_WHATSAPP = '08212465484';
export const DEFAULT_SUPPORT_HOURS = 'Senin–Minggu, 09.00–21.00 WIB';

export function normalizeWhatsappNumber(raw?: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function formatWhatsappDisplay(raw?: string): string {
  const normalized = normalizeWhatsappNumber(raw);
  if (!normalized) return '';
  if (normalized.startsWith('62') && normalized.length >= 10) {
    const rest = normalized.slice(2);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 7);
    const p3 = rest.slice(7);
    return `+62 ${[p1, p2, p3].filter(Boolean).join('-')}`;
  }
  return `+${normalized}`;
}

export function buildWhatsappUrl(raw?: string, message?: string): string | null {
  const normalized = normalizeWhatsappNumber(raw);
  if (normalized.length < 9 || normalized.length > 16) return null;
  const text = (message || 'Halo CS NgeeVibe, saya butuh bantuan.').trim();
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export type AssetCategory = 'character' | 'vehicle' | 'environment' | 'prop' | 'weapon' | 'architecture';
export type AssetFormat = 'glb' | 'gltf' | 'fbx' | 'obj' | 'zip';
export type ValidationStatus = 'pending' | 'processing' | 'valid' | 'warning' | 'failed' | 'validated';

export interface AssetValidationReport {
  status: 'pending' | 'processing' | 'valid' | 'warning' | 'failed';
  format: string;
  fileName: string;
  fileIntegrity: boolean;
  parsingOk: boolean;
  fileSize: number;
  meshCount: number;
  vertexCount: number;
  polygonCount: number;
  materialCount: number;
  textureCount: number;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  } | null;
  textures: Array<{
    name: string;
    uri?: string;
    mimeType?: string;
    embedded: boolean;
    external: boolean;
    status: 'ok' | 'missing' | 'warning';
    note?: string;
  }>;
  materials: Array<{
    name: string;
    pbr: boolean;
    roughness?: number;
    metalness?: number;
    alphaMode?: string;
    doubleSided?: boolean;
    hasBaseColorTexture?: boolean;
    hasNormalTexture?: boolean;
    status: 'ok' | 'warning';
    note?: string;
  }>;
  externalReferences: Array<{
    kind: 'buffer' | 'image' | 'material_lib' | 'unknown';
    uri: string;
    isDataUri: boolean;
    isRemoteHttp: boolean;
    isUnsafePath: boolean;
    resolvedInArchive?: boolean;
    status: 'ok' | 'warning' | 'missing';
  }>;
  missingDependencies: string[];
  warnings: string[];
  errors: string[];
  checks: {
    fileIntegrity: boolean;
    parsing: boolean;
    externalReferences: boolean;
    textures: boolean;
    materials: boolean;
    geometry: boolean;
    dependencies: boolean;
  };
  validatedAt: number;
}

export interface Admin3DAssetSummaryMetrics {
  meshCount: number;
  vertexCount: number;
  polygonCount: number;
  materialCount: number;
  textureCount: number;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  boundingBoxSize?: [number, number, number] | null;
  warningsCount: number;
  errorsCount: number;
  missingDependenciesCount: number;
  validatedAt: number;
}

export interface Admin3DAsset {
  id: string;
  name: string;
  description: string;
  category: AssetCategory;
  source: string;
  license: string;
  attribution: string;
  format: AssetFormat;
  fileSize: number;
  fileUrl: string;
  thumbnailUrl?: string;
  tags: string[];
  validationStatus: ValidationStatus;
  validationMessage?: string;
  validationSummary?: Admin3DAssetSummaryMetrics;
  validationReport?: AssetValidationReport;
  extractedFilesCount?: number;
  sha256?: string;
  importId?: string;
  relativePath?: string;
  assetKind?: 'model' | 'character' | 'animation' | 'vehicle' | 'architecture' | 'environment' | 'weapon' | 'prop' | 'texture' | 'material';
  animationOnly?: boolean;
  linkedTextureUrls?: string[];
  linkedMaterialUrls?: string[];
  skeletonStandard?: string;
  licenseApproved?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BulkTextureRecord {
  id: string;
  importId: string;
  name: string;
  relativePath: string;
  fileUrl: string;
  format: string;
  fileSize: number;
  sha256: string;
  textureRole: 'baseColor' | 'normal' | 'roughness' | 'metalness' | 'ao' | 'emissive' | 'opacity' | 'orm' | 'unknown';
  source: string;
  license: string;
  attribution: string;
  linkedModelIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface BulkImportHistoryRecord {
  id: string;
  sourceType: 'github' | 'zip';
  sourceUrl: string;
  repositoryName: string;
  branch: string;
  commitSha: string;
  license: string;
  attribution: string;
  status: 'completed' | 'partial' | 'failed';
  actorId: string;
  actorEmail: string;
  stats: {
    totalFilesInArchive: number;
    scannedSupportedFiles: number;
    registeredModels: number;
    registeredCharacters: number;
    registeredAnimations: number;
    registeredVehicles: number;
    registeredEnvironments: number;
    registeredProps: number;
    registeredTextures: number;
    registeredMaterials: number;
    skippedDuplicates: number;
    failedFiles: number;
    linkedTexturePairs: number;
    totalBytesStored: number;
  };
  warnings: string[];
  errors: string[];
  failedFileDetails: Array<{ path: string; reason: string }>;
  durationMs: number;
  createdAt: number;
  updatedAt: number;
}

export interface BulkLibraryStats {
  totalAssets: number;
  characters: number;
  animations: number;
  vehicles: number;
  architecture: number;
  environments: number;
  props: number;
  weapons: number;
  textures: number;
  validAssets: number;
  warningAssets: number;
  failedAssets: number;
  totalImports: number;
  totalBytesStored: number;
}

// --- Long Prompt Processing Engine Types ---
export type PromptRequirementCategory =
  | 'projectIdentity'
  | 'mainObjectives'
  | 'technicalRequirements'
  | 'frontendRequirements'
  | 'backendRequirements'
  | 'databaseRequirements'
  | 'assetRequirements'
  | 'uiUxRequirements'
  | 'functionalFeatures'
  | 'securityRequirements'
  | 'testingRequirements'
  | 'deploymentRequirements';

export const LONG_PROMPT_CATEGORY_LABELS: Record<PromptRequirementCategory, string> = {
  projectIdentity: 'Identitas Proyek',
  mainObjectives: 'Tujuan Utama',
  technicalRequirements: 'Persyaratan Teknis',
  frontendRequirements: 'Frontend',
  backendRequirements: 'Backend',
  databaseRequirements: 'Database',
  assetRequirements: 'Aset & Media',
  uiUxRequirements: 'UI/UX',
  functionalFeatures: 'Fitur Fungsional',
  securityRequirements: 'Keamanan',
  testingRequirements: 'Pengujian',
  deploymentRequirements: 'Deployment',
};

export interface LongPromptReferenceFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  content: string;
  hash: string;
}

export interface ParsedRequirementItem {
  id: string;
  category: PromptRequirementCategory;
  text: string;
  priority: 'critical' | 'high' | 'normal';
  sourceChunkId: string;
  dependsOn: string[];
  keywords: string[];
}

export type ParsedSpecificationGroups = Record<PromptRequirementCategory, ParsedRequirementItem[]>;

export interface PromptChunk {
  id: string;
  order: number;
  title: string;
  categoryHint: PromptRequirementCategory;
  text: string;
  charCount: number;
  estimatedTokens: number;
  dependsOnChunkIds: string[];
  hash: string;
  status: 'parsed' | 'merged';
  requirementIds: string[];
}

export interface PromptConflictItem {
  id: string;
  topic: string;
  description: string;
  requirementIds: string[];
  snippets: [string, string];
  status: 'unresolved' | 'resolved';
  resolution?: string;
}

export type LongPromptTaskStatus = 'pending' | 'in_progress' | 'done' | 'failed';

export interface LongPromptTaskNode {
  id: string;
  order: number;
  title: string;
  category: PromptRequirementCategory | 'integration';
  dependsOn: string[];
  requirementIds: string[];
  targetPatterns: string[];
  instruction: string;
  estimatedInputTokens: number;
  status: LongPromptTaskStatus;
  attempts: number;
  lastError?: string;
  changedFiles: string[];
  summary?: string;
  updatedAt: number;
}

export interface LongPromptValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'error' | 'warning' | 'info';
}

export interface LongPromptValidationReport {
  ok: boolean;
  score: number;
  coveragePercent: number;
  totalSourceUnits: number;
  coveredSourceUnits: number;
  checks: LongPromptValidationCheck[];
  conflicts: PromptConflictItem[];
  blockingErrors: string[];
  warnings: string[];
}

export interface LongPromptBudgetInfo {
  providerId: 'bankai' | 'gemini';
  modelId: string;
  contextWindowTokens: number;
  reservedOutputTokens: number;
  maxInputTokens: number;
  maxSystemTokens: number;
  maxPromptTokens: number;
  maxFilesContextTokens: number;
  maxHistoryTokens: number;
  safetyMarginTokens: number;
  tier: 'compact' | 'standard' | 'large' | 'ultra';
}

export interface LongPromptSession {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  originalPrompt: string;
  originalPromptHash: string;
  charCount: number;
  estimatedTokens: number;
  budget: LongPromptBudgetInfo;
  referenceFiles: LongPromptReferenceFile[];
  chunks: PromptChunk[];
  spec: ParsedSpecificationGroups;
  totalRequirements: number;
  conflicts: PromptConflictItem[];
  tasks: LongPromptTaskNode[];
  currentTaskId: string | null;
  contextStore: {
    projectRequirements: string[];
    decisions: string[];
    completedTaskIds: string[];
    pendingTaskIds: string[];
    fileChangeHistory: Array<{
      taskId: string;
      files: string[];
      summary: string;
      timestamp: number;
    }>;
    conversationSummary: string;
    buildStatus: 'idle' | 'ready' | 'running' | 'paused_checkpoint' | 'completed' | 'failed';
  };
  validation: LongPromptValidationReport;
  lastCheckpointAt: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MasterPromptSummary {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  originalPromptHash: string;
  charCount: number;
  estimatedTokens: number;
  referenceCount: number;
  preview: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MasterPromptDetail {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  originalPrompt: string;
  originalPromptHash: string;
  charCount: number;
  estimatedTokens: number;
  referenceFiles: LongPromptReferenceFile[];
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

