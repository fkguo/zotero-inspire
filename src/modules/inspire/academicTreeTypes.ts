import type { InspireAuthorProfile } from "./types";

export type AcademicSortMode = "name" | "year";
export type AcademicDirection = "up" | "down";
export type AcademicDegreeFilter =
  | "all"
  | "specified"
  | "phd"
  | "diploma"
  | "habilitation"
  | "laurea"
  | "master"
  | "bachelor"
  | "other"
  | "unknown";
export interface AcademicTreeNode {
  id: string;
  name: string;
  canonicalName?: string;
  educationYears?: Record<string, number>;
  recid?: string;
  bai?: string;
  orcid?: string;
  /** Internal guards against restoring links filtered from public records. */
  advisorsFiltered?: boolean;
  studentsFiltered?: boolean;
  institution?: string;
  level: number;
}
export interface AcademicTreeEdge {
  source: string;
  target: string;
  degreeTypes: string[];
  familyTree?: { mentor: string; student: string };
}
export interface AcademicTreeGraph {
  rootId: string;
  nodes: AcademicTreeNode[];
  edges: AcademicTreeEdge[];
  expanded: Record<AcademicDirection, string[]>;
  empty: Record<AcademicDirection, string[]>;
  failures: Array<{ id: string; direction: AcademicDirection }>;
  profileFailures?: string[];
  limited: boolean;
}
export interface AcademicStudentsPage {
  profiles: InspireAuthorProfile[];
  total: number;
  hasMore: boolean;
}
/** Missing keys require ordinary pagination. A null page is a retryable failure. */
export type AcademicStudentsBatch = Map<string, AcademicStudentsPage | null>;
export const ACADEMIC_BATCH_SIZE = 12;
export interface AcademicTreeSource {
  hasProfile?(recid: string): boolean;
  hasStudentsPage?(recid: string, page: number): boolean;
  profile(recid: string, signal: AbortSignal): Promise<InspireAuthorProfile>;
  profilesBatch?(
    recids: string[],
    signal: AbortSignal,
  ): Promise<Map<string, InspireAuthorProfile>>;
  studentsBatch?(
    recids: string[],
    signal: AbortSignal,
  ): Promise<AcademicStudentsBatch>;
  students(
    recid: string,
    page: number,
    signal: AbortSignal,
  ): Promise<AcademicStudentsPage>;
}
export const ACADEMIC_TREE_DEFAULT_DEPTH = 2;
export const ACADEMIC_TREE_MAX_ANCESTOR_DEPTH = 10;
export const ACADEMIC_TREE_MAX_DESCENDANT_DEPTH = 8;
export const ACADEMIC_TREE_INITIAL_LIMIT = 200;
export const ACADEMIC_TREE_MAX_NODES = 1000;
