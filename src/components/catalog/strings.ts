/** The Catalog page's words, in the site's three languages. */
import type { NeedId } from '../../lib/catalog-needs.ts';

export type Lang = 'en' | 'es' | 'ar';
export function normalizeLang(raw: string | undefined | null): Lang {
  const v = (raw ?? '').toLowerCase().slice(0, 2);
  return v === 'es' || v === 'ar' ? v : 'en';
}

export interface CatalogStrings {
  searchLabel: string;
  search: (n: number) => string;
  needsTitle: string;
  needs: Record<NeedId, string>;
  unsure: string;
  unsureLink: string;
  everything: string; // heading when no need is chosen
  results: (n: number) => string;
  needNote: string;
  searchAll: string;
  noDescription: string;
  sort: string;
  sortUses: string;
  sortNeed: string;
  sortName: string;
  loading: string;
  loadFailed: string;
  retry: string;
  errorTitle: string;
  emptyTitle: string;
  emptyHint: string;
  clearAll: string;
  filters: (n: number) => string;
  facetType: string;
  facetNetwork: string;
  facetEcosystem: string;
  facetVerification: string;
  facetCategory: string;
  kinds: Record<string, string>;
  verification: Record<string, string>;
  maintenance: Record<string, string>;
  origin: (org: string) => string;
  usedIn: (n: number) => string;
  showMore: (n: number) => string;
  addToBuild: string;
  openRecipe: string;
  inBuild: string;
  addAria: string;
  removeAria: string;
  statusAdded: string;
  statusRemoved: string;
  trayLabel: string;
  trayCta: string;
  trayHint: string;
  labelsTitle: string;
  legendVerifiedText: string;
  legendUnderReviewText: string;
  legendActive: string;
  legendActiveText: string;
  legendQuietText: string;
  legendOrigin: string;
  legendOriginText: string;
}

export const STRINGS: Record<Lang, CatalogStrings> = {
  en: {
    searchLabel: 'Search the catalog',
    search: (n) => `Search ${n || ''} tools and datasets`.replace('  ', ' '),
    needsTitle: 'What does your project need to do?',
    needs: {
      app: 'Build the app itself',
      identity: 'Let people sign in',
      privacy: 'Keep people safe and private',
      storage: 'Store records',
      payments: 'Take payments or donations',
      hosting: 'Put it online',
      network: 'Connect to an open network',
      ai: 'Work with AI models',
      data: 'Find open data',
    },
    unsure: 'Not sure which parts you need?',
    unsureLink: 'Describe the project in Build',
    everything: 'Everything in the catalog',
    results: (n) => (n === 1 ? '1 result' : `${n} results`),
    needNote: 'This list leaves out tools that nobody has described yet or that their own page says are discontinued.',
    searchAll: 'Search the whole catalog',
    noDescription: 'No description yet. Open it to see its source.',
    sort: 'Sort',
    sortUses: 'Most used',
    sortNeed: 'Suggested order',
    sortName: 'A–Z',
    loading: 'Loading the catalog…',
    loadFailed: 'Couldn’t load the catalog. Check your connection, then try again.',
    retry: 'Try again',
    errorTitle: 'The catalog didn’t load',
    emptyTitle: 'Nothing matches',
    emptyHint: 'Try a broader word, or clear a filter or two.',
    clearAll: 'Clear all',
    filters: (n) => (n ? `Filters (${n} on)` : 'Filters'),
    facetType: 'Type',
    facetNetwork: 'Network',
    facetEcosystem: 'Language / platform',
    facetVerification: 'How thoroughly checked',
    facetCategory: 'Category',
    kinds: { tool: 'Tools', dataset: 'Datasets' },
    verification: { verified: 'verified', under_review: 'under review', blocked: 'blocked' },
    maintenance: { active: 'active', minimal: 'minimal', dormant: 'dormant', abandoned: 'abandoned', unknown: 'unknown' },
    origin: (org) => `${org}-origin`,
    usedIn: (n) => `used in ${n} audited project${n === 1 ? '' : 's'}`,
    showMore: (n) => `Show more (${n} remaining)`,
    addToBuild: '+ Add to build',
    openRecipe: 'Open its lockdown recipe',
    inBuild: '✓ In your build',
    addAria: 'Add to your build',
    removeAria: 'Remove from your build',
    statusAdded: 'added',
    statusRemoved: 'removed',
    trayLabel: 'in your build',
    trayCta: 'Review in Build →',
    trayHint: 'These travel with you into Build. Open it when you’re ready.',
    labelsTitle: 'What the labels mean',
    legendVerifiedText: 'license confirmed at a specific version',
    legendUnderReviewText: 'looks right, not yet fully confirmed',
    legendActive: 'active',
    legendActiveText: 'recently kept up to date',
    legendQuietText: 'no recorded activity for over a year when last checked',
    legendOrigin: 'origin',
    legendOriginText: 'made by an excluded company but safe & freely licensed — your call',
  },
  es: {
    searchLabel: 'Buscar en el catálogo',
    search: (n) => `Busca entre ${n || ''} herramientas y datos`.replace('  ', ' '),
    needsTitle: '¿Qué tiene que hacer tu proyecto?',
    needs: {
      app: 'Construir la app',
      identity: 'Permitir que la gente inicie sesión',
      privacy: 'Proteger a las personas y su privacidad',
      storage: 'Guardar registros',
      payments: 'Recibir pagos o donaciones',
      hosting: 'Ponerlo en línea',
      network: 'Conectarse a una red abierta',
      ai: 'Trabajar con modelos de IA',
      data: 'Encontrar datos abiertos',
    },
    unsure: '¿No sabes qué piezas necesitas?',
    unsureLink: 'Describe el proyecto en Construir',
    everything: 'Todo el catálogo',
    results: (n) => (n === 1 ? '1 resultado' : `${n} resultados`),
    needNote: 'Esta lista omite las herramientas que aún nadie ha descrito y las que su propia página da por descontinuadas.',
    searchAll: 'Buscar en todo el catálogo',
    noDescription: 'Aún sin descripción. Ábrela para ver su fuente.',
    sort: 'Ordenar',
    sortUses: 'Más usadas',
    sortNeed: 'Orden sugerido',
    sortName: 'A–Z',
    loading: 'Cargando el catálogo…',
    loadFailed: 'No se pudo cargar el catálogo. Revisa tu conexión y vuelve a intentarlo.',
    retry: 'Reintentar',
    errorTitle: 'No se pudo cargar el catálogo',
    emptyTitle: 'Nada coincide',
    emptyHint: 'Prueba una palabra más general o quita un filtro o dos.',
    clearAll: 'Limpiar todo',
    filters: (n) => (n ? `Filtros (${n} activos)` : 'Filtros'),
    facetType: 'Tipo',
    facetNetwork: 'Red',
    facetEcosystem: 'Lenguaje / plataforma',
    facetVerification: 'Qué tan a fondo se revisó',
    facetCategory: 'Categoría',
    kinds: { tool: 'Herramientas', dataset: 'Conjuntos de datos' },
    verification: { verified: 'verificado', under_review: 'en revisión', blocked: 'bloqueado' },
    maintenance: { active: 'activo', minimal: 'mínimo', dormant: 'inactivo', abandoned: 'abandonado', unknown: 'desconocido' },
    origin: (org) => `origen ${org}`,
    usedIn: (n) => (n === 1 ? `usada en ${n} proyecto auditado` : `usada en ${n} proyectos auditados`),
    showMore: (n) => `Mostrar más (${n} restantes)`,
    addToBuild: '+ Añadir al proyecto',
    openRecipe: 'Abrir su receta de bloqueo (en inglés)',
    inBuild: '✓ En tu proyecto',
    addAria: 'Añadir a tu proyecto',
    removeAria: 'Quitar de tu proyecto',
    statusAdded: 'añadido',
    statusRemoved: 'eliminado',
    trayLabel: 'en tu proyecto',
    trayCta: 'Revisar en Construir →',
    trayHint: 'Te acompañan a Construir. Ábrelo cuando estés listo.',
    labelsTitle: 'Qué significan las etiquetas',
    legendVerifiedText: 'licencia confirmada en una versión concreta',
    legendUnderReviewText: 'parece correcto, aún no confirmado del todo',
    legendActive: 'activo',
    legendActiveText: 'actualizado recientemente',
    legendQuietText: 'sin actividad registrada durante más de un año en la última revisión',
    legendOrigin: 'origen',
    legendOriginText: 'hecho por una empresa excluida pero seguro y con licencia libre — tú decides',
  },
  ar: {
    searchLabel: 'ابحث في الكتالوج',
    search: (n) => `ابحث في ${n || ''} أداة ومجموعة بيانات`.replace('  ', ' '),
    needsTitle: 'ما الذي يحتاج مشروعك إلى فعله؟',
    needs: {
      app: 'بناء التطبيق نفسه',
      identity: 'تمكين الناس من تسجيل الدخول',
      privacy: 'حماية الناس وخصوصيتهم',
      storage: 'حفظ السجلات',
      payments: 'استقبال المدفوعات أو التبرعات',
      hosting: 'نشره على الإنترنت',
      network: 'الاتصال بشبكة مفتوحة',
      ai: 'العمل مع نماذج الذكاء الاصطناعي',
      data: 'العثور على بيانات مفتوحة',
    },
    unsure: 'لست متأكداً من الأجزاء التي تحتاجها؟',
    unsureLink: 'صِف المشروع في صفحة البناء',
    everything: 'كل ما في الكتالوج',
    results: (n) => (n === 1 ? 'نتيجة واحدة' : n === 2 ? 'نتيجتان' : n >= 3 && n <= 10 ? `${n} نتائج` : `${n} نتيجة`),
    needNote: 'لا تشمل هذه القائمة الأدوات التي لم يصفها أحد بعد أو التي تقول صفحتها إن تطويرها توقّف.',
    searchAll: 'ابحث في الكتالوج كله',
    noDescription: 'لا يوجد وصف بعد. افتحها لترى مصدرها.',
    sort: 'ترتيب',
    sortUses: 'الأكثر استخداماً',
    sortNeed: 'الترتيب المقترح',
    sortName: 'أ–ي',
    loading: 'جارٍ تحميل الكتالوج…',
    loadFailed: 'تعذّر تحميل الكتالوج. تحقّق من اتصالك ثم أعد المحاولة.',
    retry: 'أعد المحاولة',
    errorTitle: 'تعذّر تحميل الكتالوج',
    emptyTitle: 'لا شيء يطابق',
    emptyHint: 'جرّب كلمة أعمّ، أو أزل مرشّحًا أو اثنين.',
    clearAll: 'مسح الكل',
    filters: (n) => (n ? `المرشّحات (${n} مفعّلة)` : 'المرشّحات'),
    facetType: 'النوع',
    facetNetwork: 'الشبكة',
    facetEcosystem: 'اللغة / المنصّة',
    facetVerification: 'مدى دقّة الفحص',
    facetCategory: 'الفئة',
    kinds: { tool: 'أدوات', dataset: 'مجموعات بيانات' },
    verification: { verified: 'مُتحقَّق', under_review: 'قيد المراجعة', blocked: 'محظور' },
    maintenance: { active: 'نشط', minimal: 'محدود', dormant: 'خامل', abandoned: 'مهجور', unknown: 'غير معروف' },
    origin: (org) => `من منشأ ${org}`,
    // Arabic plural rules: 1 → singular, 2 → dual, 3–10 → plural, 11+ → singular noun.
    usedIn: (n) => (n === 1 ? 'مُستخدَمة في مشروع مُدقَّق واحد' : n === 2 ? 'مُستخدَمة في مشروعين مُدقَّقين' : n <= 10 ? `مُستخدَمة في ${n} مشاريع مُدقَّقة` : `مُستخدَمة في ${n} مشروعاً مُدقَّقاً`),
    showMore: (n) => `عرض المزيد (${n} متبقية)`,
    addToBuild: '+ أضف إلى المشروع',
    openRecipe: 'افتح وصفة الحظر الخاصة به (بالإنجليزية)',
    inBuild: '✓ في مشروعك',
    addAria: 'أضف إلى مشروعك',
    removeAria: 'أزل من مشروعك',
    statusAdded: 'أُضيفت',
    statusRemoved: 'أُزيلت',
    trayLabel: 'في مشروعك',
    trayCta: 'راجِع في صفحة البناء ←',
    trayHint: 'تنتقل معك إلى صفحة البناء. افتحها عندما تكون جاهزاً.',
    labelsTitle: 'ماذا تعني العلامات',
    legendVerifiedText: 'الترخيص مؤكَّد عند إصدار محدّد',
    legendUnderReviewText: 'يبدو صحيحاً، لم يُؤكَّد بالكامل بعد',
    legendActive: 'نشط',
    legendActiveText: 'محدَّث مؤخراً',
    legendQuietText: 'لا نشاط مسجَّل منذ أكثر من عام عند آخر فحص',
    legendOrigin: 'المنشأ',
    legendOriginText: 'من صنع شركة مُستبعَدة لكنه آمن وبترخيص حر — القرار لك',
  },
};
