/**
 * @anatomy-lab/api-client: contrato tipado de la API de ANATOMY LAB 3D.
 *
 * Los tipos de `./generated/schema` se generan desde el esquema OpenAPI que
 * exporta el backend (openapi/schema.yaml). No editar a mano: ejecutar
 * `pnpm api:generate` (ver docs/API_SPECIFICATION.md).
 */
import createClient, { type ClientOptions } from 'openapi-fetch';

import type { components, paths } from './generated/schema';

export type { Middleware } from 'openapi-fetch';
export type { components, paths } from './generated/schema';
export { API_ERROR_CODES, ApiError, networkError, toApiError } from './errors';
export type { ApiErrorBody } from './errors';

type Schemas = components['schemas'];
export type User = Schemas['User'];
export type RoleCode = Schemas['RoleCodeEnum'];
export type AuthSession = Schemas['AuthSession'];
export type LoginRequest = Schemas['LoginRequest'];
export type RegisterRequest = Schemas['RegisterRequest'];
export type Health = Schemas['Health'];
export type HealthCheck = Schemas['CheckResult'];

// Módulo anatómico (Fase 2): contenido publicado, activos 3D y reportes.
export type AnatomicalSystem = Schemas['System'];
export type AnatomicalRegion = Schemas['Region'];
export type AnatomicalDiscipline = Schemas['Discipline'];
export type RelationshipType = Schemas['RelationshipType'];
export type StructureSummary = Schemas['StructureSummary'];
export type StructureCard = Schemas['StructureCard'];
export type StructureRelation = Schemas['StructureRelation'];
export type AcademicReviewState = Schemas['AcademicReviewState'];
export type AnatomicalVariant = Schemas['Variant'];
export type AnatomicalAsset = Schemas['Asset'];
export type StructureAsset = Schemas['StructureAsset'];
export type AssetManifest = Schemas['Manifest'];
export type ContentReportRequest = Schemas['ContentReportCreateRequest'];
export type ContentReport = Schemas['ContentReportCreate'];
export type ReportCategory = Schemas['ReportCategoryEnum'];
export type StructureType = Schemas['StructureTypeEnum'];
// Piezas de la ficha (Fase 4): accidentes, citas, jerarquía y referencias.
export type StructureLandmark = Schemas['Landmark'];
export type LandmarkReference = Schemas['LandmarkReference'];
export type StructureCitation = Schemas['Citation'];
export type HierarchyNeighbour = Schemas['HierarchyNeighbour'];
export type RelatedStructure = Schemas['RelatedStructure'];
export type VariantContent = Schemas['VariantContent'];

// Aprendizaje, progreso y biblioteca (Fase 5).
export type LearningKind = Schemas['LearningKindEnum'];
export type LearningLevel = Schemas['LearningLevelEnum'];
export type LearningItemSummary = Schemas['LearningItemSummary'];
export type LearningItemDetail = Schemas['LearningItemDetail'];
export type LearningStep = Schemas['LearningStep'];
export type LearningScene = Schemas['Scene'];
export type LessonImage = Schemas['LessonImage'];
export type LearningCitation = Schemas['LearningCitation'];
export type ActivityProgress = Schemas['Progress'];
export type ProgressDashboard = Schemas['Dashboard'];
export type ProgressRecommendation = Schemas['Recommendation'];
export type StructureProgress = Schemas['StructureProgress'];
export type GlossaryTerm = Schemas['GlossaryTerm'];
export type GlossaryLetter = Schemas['GlossaryLetter'];
export type CitedSource = Schemas['CitedSource'];
export type CitedSourceDetail = Schemas['CitedSourceDetail'];

// Laboratorio de evaluación (Fase 6, ADR 0040).
export type QuestionKind = Schemas['QuestionKindEnum'];
export type AssessmentMode = Schemas['AssessmentModeEnum'];
export type AttemptStatus = Schemas['AttemptStatusEnum'];
export type AcademicStatus = Schemas['AcademicReviewStateStatusEnum'];
export type Assessment = Schemas['Assessment'];
export type PracticeSettings = Schemas['PracticeSettingsRequest'];
export type StartAttemptRequest = Schemas['StartAttemptRequest'];
export type AttemptSummary = Schemas['AttemptSummary'];
export type Attempt = Schemas['Attempt'];
export type AttemptItem = Schemas['AttemptItem'];
export type AttemptAnswer = Schemas['AnswerRequest'];
export type AttemptFeedback = Schemas['Feedback'];
export type AssessmentStatistics = Schemas['Statistics'];
export type ClinicalCaseQuestion = Schemas['CaseQuestion'];
export type AttemptCase = Schemas['CaseRef'];

// App móvil (Fase 7): sesión nativa (ADR 0042), paquetes sin conexión y sincronización (ADR 0043).
export type NativeSession = Schemas['NativeSession'];
export type NativeRefreshRequest = Schemas['NativeRefreshRequest'];
export type OfflinePack = Schemas['Pack'];
export type OfflinePackContent = Schemas['PackContent'];
export type OfflinePackFile = Schemas['ManifestFile'];
export type SyncEvent = Schemas['SyncEventRequest'];
export type SyncEventType = Schemas['SyncEventTypeEnum'];
export type SyncEventKind = Schemas['SyncEventKindEnum'];
export type SyncResult = Schemas['SyncResult'];
export type SyncResultReason = Schemas['SyncResultReasonEnum'];

// Plataforma universitaria (Fase 8): instituciones (ADR 0045), cursos y evaluaciones del curso
// (ADR 0046), con los datos de estudiantes minimizados (ADR 0047).
export type InstitutionRole = Schemas['InstitutionRoleEnum'];
export type Institution = Schemas['Institution'];
export type InstitutionMember = Schemas['Member'];
export type InstitutionInvitation = Schemas['Invitation'];
export type InvitationStatus = Schemas['InvitationStatusEnum'];
export type InstitutionStatistics = Schemas['InstitutionStatistics'];
export type UserRef = Schemas['UserRef'];
export type Person = Schemas['Person'];
export type CourseStatus = Schemas['CourseStatusEnum'];
export type CourseRole = Schemas['CourseRoleEnum'];
export type CourseSummary = Schemas['CourseSummary'];
export type CourseDetail = Schemas['CourseDetail'];
export type CourseModule = Schemas['Module'];
export type CourseItem = Schemas['CourseItem'];
export type CourseItemKind = Schemas['CourseItemKindEnum'];
export type CourseAssessment = Schemas['CourseAssessment'];
export type CourseAssessmentConfig = Schemas['CourseAssessmentConfigRequest'];
export type CourseItemCreateRequest = Schemas['CourseItemCreateRequest'];
export type CourseItemUpdateRequest = Schemas['PatchedCourseItemUpdateRequest'];
export type CourseWriteRequest = Schemas['CourseWriteRequest'];
export type ResultsVisibility = Schemas['ResultsVisibilityEnum'];
export type CourseGroup = Schemas['Group'];
export type CourseStudent = Schemas['Student'];
export type GradeCell = Schemas['GradeCell'];
export type Gradebook = Schemas['Gradebook'];
export type GradebookItem = Schemas['GradebookItem'];
export type GradebookRow = Schemas['GradebookRow'];
export type MyProgressEntry = Schemas['MyProgressEntry'];
export type CourseStatistics = Schemas['CourseStatistics'];
export type InstitutionLicense = Schemas['InstitutionLicense'];

// Modelo de negocio (Fase 9): planes y permisos (ADR 0048), suscripciones y pagos con un
// proveedor por adaptador (ADR 0049) y licencias institucionales (ADR 0050).
export type PlanCode = Schemas['PlanEnum'];
export type PlanSource = Schemas['PlanSourceEnum'];
export type PlanFeature = Schemas['FeatureEnum'];
export type BillingPlan = Schemas['Plan'];
export type BillingPlans = Schemas['Plans'];
export type MyPlan = Schemas['MyPlan'];
export type BillingSubscription = Schemas['Subscription'];
export type SubscriptionStatus = Schemas['SubscriptionStatusEnum'];
export type CheckoutSession = Schemas['CheckoutSession'];
export type CheckoutStatus = Schemas['CheckoutStatusEnum'];
export type LearningAccess = Schemas['LearningAccessEnum'];

/** Cabecera anti-CSRF obligatoria en los endpoints de /api/v1/auth/. */
export const CSRF_GUARD_HEADERS = { 'X-Requested-With': 'XMLHttpRequest' } as const;

export type ApiClient = ReturnType<typeof createClient<paths>>;

/** Crea un cliente HTTP tipado. `baseUrl` es el origen del backend ('' = mismo origen). */
export function createApiClient(options: ClientOptions = {}): ApiClient {
  return createClient<paths>(options);
}
