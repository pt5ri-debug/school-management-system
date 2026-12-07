export interface OfficialDocumentSnapshot {
  documentNumber: string;
  documentType: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string;
  branchNameEn: string;
  branchNameAr: string;
  issueDate: string;
  effectiveDate: string | null;
  recipient: string | null;
  destination: string | null;
  verificationCode: string;
  status: string;
  clearanceSummaryEn?: string;
  clearanceSummaryAr?: string;
}
