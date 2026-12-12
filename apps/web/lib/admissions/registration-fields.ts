export const REGISTRATION_SECTIONS = [
  { key: 'basic', nameAr: 'البيانات الأساسية للطالب', nameEn: 'Student basic information' },
  { key: 'father', nameAr: 'بيانات الأب', nameEn: "Father's information" },
  { key: 'mother', nameAr: 'بيانات الأم', nameEn: "Mother's information" },
  { key: 'guardian', nameAr: 'بيانات ولي الأمر', nameEn: 'Legal guardian information' },
  { key: 'health', nameAr: 'البيانات الصحية', nameEn: 'Health information' },
  { key: 'enrollment', nameAr: 'بيانات القيد والالتحاق', nameEn: 'Enrollment information' },
  { key: 'academic', nameAr: 'البيانات الدراسية', nameEn: 'Academic information' },
] as const;

export type RegistrationSectionKey = (typeof REGISTRATION_SECTIONS)[number]['key'];

export type RegistrationFieldType = 'text' | 'date' | 'select' | 'textarea' | 'tel';

export interface RegistrationField {
  key: string;
  order: number;
  section: RegistrationSectionKey;
  labelAr: string;
  labelEn: string;
  type: RegistrationFieldType;
  required?: boolean;
  bilingualName?: boolean;
  apiNameAr?: string;
  apiNameEn?: string;
  hintAr?: string;
  hintEn?: string;
  aliasesAr?: string[];
  aliasesEn?: string[];
}

export const REGISTRATION_FIELDS: readonly RegistrationField[] = [
  {
    key: 'schoolStudentCode',
    order: 1,
    section: 'basic',
    labelAr: 'كود ش.ط للمدرسة',
    labelEn: 'School student code',
    type: 'text',
    aliasesAr: [
      'كود ش.ط للمدرسة',
      'كود الطالب بالمدرسة',
      'كود المدرسة',
      'كود شط للمدرسة',
      'كود ش.ط',
    ],
    aliasesEn: ['School student code', 'School code', 'School student number'],
  },
  {
    key: 'gradeId',
    order: 2,
    section: 'basic',
    labelAr: 'الصف الدراسي',
    labelEn: 'Grade',
    type: 'select',
    required: true,
    aliasesAr: ['الصف الدراسي', 'الصف', 'الصف التعليمي'],
    aliasesEn: ['Grade', 'Class grade', 'Grade level'],
  },
  {
    key: 'studentName',
    order: 3,
    section: 'basic',
    labelAr: 'اسم الطالب',
    labelEn: 'Student name',
    type: 'text',
    required: true,
    bilingualName: true,
    apiNameAr: 'nameAr',
    apiNameEn: 'nameEn',
    aliasesAr: ['اسم الطالب'],
    aliasesEn: ['Student name'],
  },
  {
    key: 'nationalId',
    order: 4,
    section: 'basic',
    labelAr: 'الرقم القومي',
    labelEn: 'National ID',
    type: 'text',
    aliasesAr: ['الرقم القومي', 'الرقم القومي للطالب', 'رقم الهوية', 'الرقم القومي (الطالب)'],
    aliasesEn: ['National ID', 'National number', 'National ID number', 'Student national ID'],
  },
  {
    key: 'studentCode',
    order: 5,
    section: 'basic',
    labelAr: 'كود الطالب',
    labelEn: 'Student code',
    type: 'text',
    aliasesAr: ['كود الطالب', 'رقم الطالب', 'كود الطالب الداخلي'],
    aliasesEn: ['Student code', 'Student number', 'Student code number'],
  },
  {
    key: 'registrationNumber',
    order: 6,
    section: 'basic',
    labelAr: 'رقم القيد',
    labelEn: 'Registration number',
    type: 'text',
    aliasesAr: ['رقم القيد', 'رقم القيد بالمدرسة', 'رقم القيد الدراسي'],
    aliasesEn: ['Registration number', 'Registration No', 'Enrollment number'],
  },
  {
    key: 'nonEgyptianBirthDate',
    order: 7,
    section: 'basic',
    labelAr: 'تاريخ الميلاد لغير المصريين',
    labelEn: 'Date of birth for non-Egyptians',
    type: 'date',
    hintAr: 'يُستخدم عندما لا يوجد رقم قومي مصري. إذا وُجد الرقم القومي يُستخرج تاريخ الميلاد منه.',
    hintEn:
      'Used when no Egyptian national ID exists. When a national ID is present, the date is derived from it.',
    aliasesAr: ['تاريخ الميلاد لغير المصريين', 'تاريخ الميلاد'],
    aliasesEn: ['Date of birth for non-Egyptians', 'Date of birth'],
  },
  {
    key: 'placeOfBirth',
    order: 8,
    section: 'basic',
    labelAr: 'محل الميلاد',
    labelEn: 'Place of birth',
    type: 'text',
    aliasesAr: ['محل الميلاد'],
    aliasesEn: ['Place of birth'],
  },
  {
    key: 'originalNationality',
    order: 9,
    section: 'basic',
    labelAr: 'الجنسية الأصلية',
    labelEn: 'Original nationality',
    type: 'text',
    aliasesAr: ['الجنسية الأصلية', 'الجنسية'],
    aliasesEn: ['Original nationality', 'Nationality'],
  },
  {
    key: 'countryComingFrom',
    order: 10,
    section: 'basic',
    labelAr: 'الدولة القادم منها',
    labelEn: 'Country coming from',
    type: 'text',
    aliasesAr: ['الدولة القادم منها'],
    aliasesEn: ['Country coming from'],
  },
  {
    key: 'otherNationality',
    order: 11,
    section: 'basic',
    labelAr: 'جنسية أخرى إن وجد',
    labelEn: 'Other nationality, if any',
    type: 'text',
    aliasesAr: ['جنسية أخرى إن وجد', 'جنسية أخرى'],
    aliasesEn: ['Other nationality, if any', 'Other nationality'],
  },
  {
    key: 'religion',
    order: 12,
    section: 'basic',
    labelAr: 'الديانة',
    labelEn: 'Religion',
    type: 'text',
    aliasesAr: ['الديانة'],
    aliasesEn: ['Religion'],
  },
  {
    key: 'gender',
    order: 13,
    section: 'basic',
    labelAr: 'النوع',
    labelEn: 'Gender',
    type: 'select',
    required: true,
    aliasesAr: ['النوع', 'الجنس'],
    aliasesEn: ['Gender', 'Sex'],
  },
  {
    key: 'registrationType',
    order: 14,
    section: 'basic',
    labelAr: 'نوع القيد',
    labelEn: 'Registration type',
    type: 'text',
    aliasesAr: ['نوع القيد'],
    aliasesEn: ['Registration type'],
  },
  {
    key: 'inclusionStatus',
    order: 15,
    section: 'basic',
    labelAr: 'موقف الدمج',
    labelEn: 'Inclusion status',
    type: 'text',
    aliasesAr: ['موقف الدمج'],
    aliasesEn: ['Inclusion status'],
  },
  {
    key: 'educationalGovernorate',
    order: 16,
    section: 'basic',
    labelAr: 'الولاية التعليمية',
    labelEn: 'Educational governorate',
    type: 'text',
    aliasesAr: ['الولاية التعليمية'],
    aliasesEn: ['Educational governorate'],
  },
  {
    key: 'guardianshipReason',
    order: 17,
    section: 'basic',
    labelAr: 'سبب الولاية',
    labelEn: 'Guardianship reason',
    type: 'text',
    aliasesAr: ['سبب الولاية'],
    aliasesEn: ['Guardianship reason'],
  },
  {
    key: 'fatherName',
    order: 18,
    section: 'father',
    labelAr: 'اسم الأب',
    labelEn: "Father's name",
    type: 'text',
    bilingualName: true,
    apiNameAr: 'fatherNameAr',
    apiNameEn: 'fatherNameEn',
    aliasesAr: ['اسم الأب'],
    aliasesEn: ["Father's name", 'Father name'],
  },
  {
    key: 'fatherNationalId',
    order: 19,
    section: 'father',
    labelAr: 'الرقم القومي (الأب)',
    labelEn: "Father's national ID",
    type: 'text',
    aliasesAr: ['الرقم القومي (الأب)', 'الرقم القومي للأب'],
    aliasesEn: ["Father's national ID", 'Father national ID'],
  },
  {
    key: 'fatherQualification',
    order: 20,
    section: 'father',
    labelAr: 'المؤهل (الأب)',
    labelEn: "Father's qualification",
    type: 'text',
    aliasesAr: ['المؤهل (الأب)', 'مؤهل الأب', 'المؤهل', 'مؤهل'],
    aliasesEn: ["Father's qualification", 'Father qualification', 'Qualification'],
  },
  {
    key: 'fatherOccupation',
    order: 21,
    section: 'father',
    labelAr: 'الوظيفة (الأب)',
    labelEn: "Father's occupation",
    type: 'text',
    aliasesAr: ['الوظيفة (الأب)', 'وظيفة الأب'],
    aliasesEn: ["Father's occupation", 'Father occupation'],
  },
  {
    key: 'fatherPhone',
    order: 22,
    section: 'father',
    labelAr: 'رقم التليفون (الأب)',
    labelEn: "Father's phone",
    type: 'tel',
    aliasesAr: ['رقم التليفون (الأب)', 'هاتف الأب'],
    aliasesEn: ["Father's phone", 'Father phone'],
  },
  {
    key: 'fatherAddress',
    order: 23,
    section: 'father',
    labelAr: 'عنوانه (الأب)',
    labelEn: "Father's address",
    type: 'text',
    aliasesAr: ['عنوانه (الأب)', 'عنوان الأب'],
    aliasesEn: ["Father's address", 'Father address'],
  },
  {
    key: 'motherName',
    order: 24,
    section: 'mother',
    labelAr: 'اسم الأم',
    labelEn: "Mother's name",
    type: 'text',
    bilingualName: true,
    apiNameAr: 'motherNameAr',
    apiNameEn: 'motherNameEn',
    aliasesAr: ['اسم الأم'],
    aliasesEn: ["Mother's name", 'Mother name'],
  },
  {
    key: 'motherNationalId',
    order: 25,
    section: 'mother',
    labelAr: 'الرقم القومي (الأم)',
    labelEn: "Mother's national ID",
    type: 'text',
    aliasesAr: ['الرقم القومي (الأم)', 'الرقم القومي للأم'],
    aliasesEn: ["Mother's national ID", 'Mother national ID'],
  },
  {
    key: 'motherQualification',
    order: 26,
    section: 'mother',
    labelAr: 'المؤهل (الأم)',
    labelEn: "Mother's qualification",
    type: 'text',
    aliasesAr: ['المؤهل (الأم)', 'مؤهل الأم', 'المؤهل', 'مؤهل'],
    aliasesEn: ["Mother's qualification", 'Mother qualification', 'Qualification'],
  },
  {
    key: 'motherOccupation',
    order: 27,
    section: 'mother',
    labelAr: 'الوظيفة (الأم)',
    labelEn: "Mother's occupation",
    type: 'text',
    aliasesAr: ['الوظيفة (الأم)', 'وظيفة الأم'],
    aliasesEn: ["Mother's occupation", 'Mother occupation'],
  },
  {
    key: 'motherPhone',
    order: 28,
    section: 'mother',
    labelAr: 'رقم التليفون (الأم)',
    labelEn: "Mother's phone",
    type: 'tel',
    aliasesAr: ['رقم التليفون (الأم)', 'هاتف الأم'],
    aliasesEn: ["Mother's phone", 'Mother phone'],
  },
  {
    key: 'motherAddress',
    order: 29,
    section: 'mother',
    labelAr: 'عنوانه (الأم)',
    labelEn: "Mother's address",
    type: 'text',
    aliasesAr: ['عنوانه (الأم)', 'عنوان الأم'],
    aliasesEn: ["Mother's address", 'Mother address'],
  },
  {
    key: 'guardianName',
    order: 30,
    section: 'guardian',
    labelAr: 'اسم ولي الأمر',
    labelEn: "Guardian's name",
    type: 'text',
    required: true,
    bilingualName: true,
    apiNameAr: 'guardianNameAr',
    apiNameEn: 'guardianNameEn',
    aliasesAr: ['اسم ولي الأمر'],
    aliasesEn: ["Guardian's name", 'Guardian name'],
  },
  {
    key: 'guardianRelationship',
    order: 31,
    section: 'guardian',
    labelAr: 'صفته بالنسبة للطالب',
    labelEn: "Guardian's relationship to the student",
    type: 'text',
    required: true,
    aliasesAr: ['صفته بالنسبة للطالب', 'صلة القرابة'],
    aliasesEn: ["Guardian's relationship to the student", 'Relationship'],
  },
  {
    key: 'guardianNationalId',
    order: 32,
    section: 'guardian',
    labelAr: 'الرقم القومي (ولي الأمر)',
    labelEn: "Guardian's national ID",
    type: 'text',
    aliasesAr: ['الرقم القومي (ولي الأمر)', 'الرقم القومي لولي الأمر'],
    aliasesEn: ["Guardian's national ID", 'Guardian national ID'],
  },
  {
    key: 'guardianQualification',
    order: 33,
    section: 'guardian',
    labelAr: 'المؤهل (ولي الأمر)',
    labelEn: "Guardian's qualification",
    type: 'text',
    aliasesAr: ['المؤهل (ولي الأمر)', 'مؤهل ولي الأمر', 'المؤهل', 'مؤهل'],
    aliasesEn: ["Guardian's qualification", 'Guardian qualification', 'Qualification'],
  },
  {
    key: 'guardianOccupation',
    order: 34,
    section: 'guardian',
    labelAr: 'الوظيفة (ولي الأمر)',
    labelEn: "Guardian's occupation",
    type: 'text',
    aliasesAr: ['الوظيفة (ولي الأمر)', 'وظيفة ولي الأمر'],
    aliasesEn: ["Guardian's occupation", 'Guardian occupation'],
  },
  {
    key: 'guardianPhone',
    order: 35,
    section: 'guardian',
    labelAr: 'رقم التليفون (ولي الأمر)',
    labelEn: "Guardian's phone",
    type: 'tel',
    required: true,
    aliasesAr: ['رقم التليفون (ولي الأمر)', 'هاتف ولي الأمر'],
    aliasesEn: ["Guardian's phone", 'Guardian phone'],
  },
  {
    key: 'guardianAddress',
    order: 36,
    section: 'guardian',
    labelAr: 'عنوانه (ولي الأمر)',
    labelEn: "Guardian's address",
    type: 'text',
    aliasesAr: ['عنوانه (ولي الأمر)', 'عنوان ولي الأمر'],
    aliasesEn: ["Guardian's address", 'Guardian address'],
  },
  {
    key: 'chronicDiseases',
    order: 37,
    section: 'health',
    labelAr: 'أمراض مزمنة',
    labelEn: 'Chronic diseases',
    type: 'textarea',
    aliasesAr: ['أمراض مزمنة'],
    aliasesEn: ['Chronic diseases'],
  },
  {
    key: 'enrollmentDate',
    order: 38,
    section: 'enrollment',
    labelAr: 'تاريخ التحاق الطالب بالمدرسة',
    labelEn: 'Student school join date',
    type: 'date',
    required: true,
    aliasesAr: ['تاريخ التحاق الطالب بالمدرسة', 'تاريخ الالتحاق'],
    aliasesEn: ['Student school join date', 'School join date', 'Enrollment date'],
  },
  {
    key: 'enrollmentRegistrationType',
    order: 39,
    section: 'enrollment',
    labelAr: 'نوع القيد',
    labelEn: 'Enrollment registration type',
    type: 'text',
    aliasesAr: ['نوع القيد', 'نوع القيد (بيانات القيد والالتحاق)'],
    aliasesEn: ['Enrollment registration type', 'Registration type (enrollment data)'],
  },
  {
    key: 'enrollmentNote',
    order: 40,
    section: 'enrollment',
    labelAr: 'ملاحظة القيد',
    labelEn: 'Registration note',
    type: 'textarea',
    aliasesAr: ['ملاحظة القيد'],
    aliasesEn: ['Registration note', 'Enrollment note'],
  },
  {
    key: 'foreignLanguage',
    order: 41,
    section: 'academic',
    labelAr: 'اللغة الأجنبية',
    labelEn: 'Foreign language',
    type: 'text',
    aliasesAr: ['اللغة الأجنبية', 'اللغة الأجنبية الأولى', 'اللغة الأولى', 'اللغة الأجنبية 1'],
    aliasesEn: ['Foreign language', 'First foreign language', 'Foreign language 1'],
  },
  {
    key: 'secondLanguage',
    order: 42,
    section: 'academic',
    labelAr: 'اللغة الثانية',
    labelEn: 'Second language',
    type: 'text',
    aliasesAr: ['اللغة الثانية', 'اللغة الأجنبية الثانية', 'اللغة الأجنبية 2'],
    aliasesEn: ['Second language', 'Second foreign language', 'Foreign language 2'],
  },
  {
    key: 'sectionId',
    order: 43,
    section: 'academic',
    labelAr: 'الشعبة',
    labelEn: 'Section',
    type: 'select',
    required: true,
    aliasesAr: ['الشعبة', 'الفصل'],
    aliasesEn: ['Section', 'Class section'],
  },
  {
    key: 'exemptions',
    order: 44,
    section: 'academic',
    labelAr: 'الإعفاءات',
    labelEn: 'Exemptions',
    type: 'textarea',
    aliasesAr: ['الإعفاءات'],
    aliasesEn: ['Exemptions'],
  },
  {
    key: 'specialization',
    order: 45,
    section: 'academic',
    labelAr: 'التخصص أو القسم لمدارس التعليم الفني',
    labelEn: 'Specialization or department for technical education schools',
    type: 'text',
    aliasesAr: ['التخصص أو القسم لمدارس التعليم الفني', 'التخصص', 'القسم'],
    aliasesEn: ['Specialization or department for technical education schools', 'Specialization'],
  },
] as const;

export const ADDITIONAL_REGISTRATION_FIELDS: readonly RegistrationField[] = [
  {
    key: 'phone',
    order: 46,
    section: 'basic',
    labelAr: 'هاتف الطالب',
    labelEn: 'Student phone',
    type: 'tel',
    aliasesAr: ['هاتف الطالب', 'رقم هاتف الطالب', 'موبايل الطالب'],
    aliasesEn: ['Student phone', 'Student mobile', 'Student telephone'],
  },
  {
    key: 'email',
    order: 47,
    section: 'basic',
    labelAr: 'بريد الطالب الإلكتروني',
    labelEn: 'Student email',
    type: 'text',
    aliasesAr: ['بريد الطالب الإلكتروني', 'البريد الإلكتروني للطالب', 'بريد الطالب'],
    aliasesEn: ['Student email', 'Student e-mail', 'Student email address'],
  },
  {
    key: 'address',
    order: 48,
    section: 'basic',
    labelAr: 'عنوان الطالب',
    labelEn: 'Student address',
    type: 'textarea',
    aliasesAr: ['عنوان الطالب', 'عنوان السكن'],
    aliasesEn: ['Student address', 'Home address'],
  },
  {
    key: 'previousSchool',
    order: 49,
    section: 'basic',
    labelAr: 'المدرسة السابقة',
    labelEn: 'Previous school',
    type: 'text',
    aliasesAr: ['المدرسة السابقة', 'مدرسة سابقة'],
    aliasesEn: ['Previous school', 'Former school'],
  },
  {
    key: 'enrollmentType',
    order: 50,
    section: 'enrollment',
    labelAr: 'نوع التسجيل الإداري',
    labelEn: 'Administrative enrollment type',
    type: 'select',
    aliasesAr: ['نوع التسجيل الإداري', 'نوع الالتحاق'],
    aliasesEn: ['Administrative enrollment type', 'Enrollment type'],
  },
  {
    key: 'guardianEmail',
    order: 51,
    section: 'guardian',
    labelAr: 'بريد ولي الأمر الإلكتروني',
    labelEn: 'Guardian email',
    type: 'text',
    aliasesAr: ['بريد ولي الأمر الإلكتروني', 'البريد الإلكتروني لولي الأمر'],
    aliasesEn: ['Guardian email', 'Guardian e-mail', 'Guardian email address'],
  },
  {
    key: 'notes',
    order: 52,
    section: 'enrollment',
    labelAr: 'ملاحظات',
    labelEn: 'Notes',
    type: 'textarea',
    aliasesAr: ['ملاحظات', 'ملاحظات إضافية'],
    aliasesEn: ['Notes', 'Additional notes'],
  },
] as const;

export const ALL_REGISTRATION_FIELDS: readonly RegistrationField[] = [
  ...REGISTRATION_FIELDS,
  ...ADDITIONAL_REGISTRATION_FIELDS,
];

export const REGISTRATION_FIELD_BY_KEY = new Map(
  REGISTRATION_FIELDS.map((field) => [field.key, field]),
);

export const ALL_REGISTRATION_FIELD_BY_KEY = new Map(
  ALL_REGISTRATION_FIELDS.map((field) => [field.key, field]),
);

export const REGISTRATION_FIELD_BY_ORDER = [...REGISTRATION_FIELDS].sort(
  (left, right) => left.order - right.order,
);

export const ALL_REGISTRATION_FIELD_BY_ORDER = [...ALL_REGISTRATION_FIELDS].sort(
  (left, right) => left.order - right.order,
);

export const GENDER_OPTIONS = [
  { value: 'MALE', labelAr: 'ذكر', labelEn: 'Male' },
  { value: 'FEMALE', labelAr: 'أنثى', labelEn: 'Female' },
  { value: 'UNSPECIFIED', labelAr: 'غير محدد', labelEn: 'Unspecified' },
] as const;

export const ENROLLMENT_TYPE_OPTIONS = [
  { value: 'NEW', labelAr: 'جديد', labelEn: 'New' },
  { value: 'TRANSFER', labelAr: 'تحويل', labelEn: 'Transfer' },
] as const;

export function registrationFieldLabel(field: RegistrationField, locale: string): string {
  return locale === 'ar' ? field.labelAr : field.labelEn;
}

export function registrationSectionLabel(
  section: (typeof REGISTRATION_SECTIONS)[number],
  locale: string,
): string {
  return locale === 'ar' ? section.nameAr : section.nameEn;
}

export function normalizeRegistrationHeader(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\s\u00A0()[\]{}<>.,:;،؛_\-/\\|'"`~!@#$%^&*+=?]+/g, '');
}

const headerAliasMap = new Map<string, string[]>();
for (const field of ALL_REGISTRATION_FIELDS) {
  const aliases = new Set<string>([
    normalizeRegistrationHeader(field.labelAr),
    normalizeRegistrationHeader(field.labelEn),
    ...(field.aliasesAr ?? []).map(normalizeRegistrationHeader),
    ...(field.aliasesEn ?? []).map(normalizeRegistrationHeader),
  ]);
  headerAliasMap.set(field.key, [...aliases].filter(Boolean));
}

export function matchRegistrationHeader(value: string): string[] {
  const normalized = normalizeRegistrationHeader(value);
  if (!normalized) return [];
  return [...headerAliasMap.entries()]
    .filter(([, aliases]) => aliases.includes(normalized))
    .map(([key]) => key);
}

export const REGISTRATION_UI = {
  formTitleAr: 'تسجيل بيانات الطالب',
  formTitleEn: 'Student registration',
  formSubtitleAr:
    'أدخل بيانات الطالب والأسرة والالتحاق بالترتيب الرسمي. تُحفظ البيانات في معاملة واحدة.',
  formSubtitleEn:
    'Enter student, family, and enrollment data in the official order. Records are saved in one transaction.',
  saveAr: 'حفظ بيانات الطالب',
  saveEn: 'Save student data',
  savingAr: 'جارٍ الحفظ…',
  savingEn: 'Saving…',
  savedAr: 'تم حفظ بيانات الطالب.',
  savedEn: 'Student data was saved.',
  failedAr: 'تعذر حفظ بيانات الطالب.',
  failedEn: 'Student data could not be saved.',
  requiredAr: 'مطلوب',
  requiredEn: 'Required',
  optionalAr: 'اختياري',
  optionalEn: 'Optional',
  additionalTitleAr: 'بيانات إضافية اختيارية',
  additionalTitleEn: 'Optional additional information',
  additionalHintAr:
    'هذه الحقول الإضافية تحافظ على بيانات الاتصال والمدرسة السابقة الموجودة في النظام.',
  additionalHintEn:
    'These additional fields preserve existing contact and previous-school data in the system.',
  nameArLabelAr: 'الاسم بالعربية',
  nameArLabelEn: 'Name in Arabic',
  nameEnLabelAr: 'الاسم بالإنجليزية',
  nameEnLabelEn: 'Name in English',
  gradePlaceholderAr: 'اختر الصف الدراسي',
  gradePlaceholderEn: 'Select a grade',
  sectionPlaceholderAr: 'اختر الشعبة',
  sectionPlaceholderEn: 'Select a section',
  selectPlaceholderAr: 'اختر',
  selectPlaceholderEn: 'Select',
  validationRequiredAr: 'هذا الحقل مطلوب.',
  validationRequiredEn: 'This field is required.',
  validationNationalIdAr: 'الرقم القومي يجب أن يكون 14 رقمًا عند إدخاله.',
  validationNationalIdEn: 'National ID must be 14 digits when provided.',
  validationBirthDataAr: 'أدخل الرقم القومي أو تاريخ الميلاد لغير المصريين.',
  validationBirthDataEn: 'Enter a national ID or a date of birth for non-Egyptians.',
  validationGroupAr: 'أكمل اسم القريب عند إدخال أي بيانات خاصة به.',
  validationGroupEn: 'Enter the relative name when any related information is provided.',
} as const;
