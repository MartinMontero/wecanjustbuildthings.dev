/**
 * The order to learn in: five steps, then everything else as Reference. The side
 * menu, the Learn landing page and the "next" button all read this one list.
 */
import { langOf, sectionOf, type Lang } from './nav-sections.ts';

type Text = Record<Lang, string>;

export interface LearnPage {
  path: string;
  title: Text;
}

export interface LearnStep {
  id: string;
  title: Text;
  why: Text;
  pages: LearnPage[];
  /** A tool to use at this point, offered beside the next page. */
  aside?: { href: string; title: Text };
}

const page = (path: string, en: string, es: string, ar: string): LearnPage => ({ path, title: { en, es, ar } });

export const LEARN_PATH: LearnStep[] = [
  {
    id: 'direct',
    title: { en: 'Know what you are directing', es: 'Conoce lo que diriges', ar: 'اعرف ما الذي توجّهه' },
    why: {
      en: 'What agents do well, and which decisions stay with you.',
      es: 'Qué hacen bien los agentes y qué decisiones son tuyas.',
      ar: 'ما يجيده الوكلاء، وأي القرارات تبقى لك.',
    },
    pages: [
      page('/start/how-it-works/', 'How it works', 'Cómo funciona', 'كيف يعمل'),
      page('/start/vs-harness/', 'Why not just use Goose?', '¿Por qué no usar solo Goose?', 'لماذا لا تكتفي بـ Goose؟'),
    ],
  },
  {
    id: 'decide',
    title: { en: 'Decide what is worth building', es: 'Decide qué vale la pena construir', ar: 'قرّر ما يستحق البناء' },
    why: {
      en: 'Work out the need with the people who live with it.',
      es: 'Aclara la necesidad con las personas que la viven.',
      ar: 'حدّد الحاجة مع الناس الذين يعيشونها.',
    },
    pages: [
      page('/method/', 'The method (intent)', 'El método (intención)', 'المنهج (النية)'),
      page('/method/ten-questions/', 'The Ten Questions', 'Las Diez Preguntas', 'الأسئلة العشرة'),
    ],
    aside: {
      href: 'https://fire.wecanjustbuildthings.dev',
      title: { en: 'Think it through at the Workbench', es: 'Piénsalo con calma en el Workbench (en inglés)', ar: 'فكّر في الأمر على Workbench (بالإنجليزية)' },
    },
  },
  {
    id: 'setup',
    title: { en: 'Set up your agent', es: 'Prepara tu agente', ar: 'جهّز وكيلك' },
    why: {
      en: 'Install Goose and give it a place to save your work.',
      es: 'Instala Goose y dale un lugar donde guardar tu trabajo.',
      ar: 'ثبّت Goose وامنحه مكانًا لحفظ عملك.',
    },
    pages: [
      page('/guides/get-started-with-goose/', 'Get started with Goose', 'Empieza con Goose', 'ابدأ مع Goose'),
      page('/guides/connect-github/', 'Connect GitHub', 'Conecta GitHub', 'اربط GitHub'),
    ],
  },
  {
    id: 'build',
    title: { en: 'Build with it', es: 'Construye con él', ar: 'ابنِ معه' },
    why: {
      en: 'Hand over a plan, review the work, and teach it what you know.',
      es: 'Entrega un plan, revisa el trabajo y enséñale lo que sabes.',
      ar: 'سلّمه خطة، وراجع عمله، وعلّمه ما تعرفه.',
    },
    pages: [
      page('/start/quickstart/', 'Quickstart with an agent', 'Inicio rápido con un agente', 'بداية سريعة مع وكيل'),
      page('/guides/knowledge-to-skills/', 'Turn your knowledge into agent skills', 'Convierte tu conocimiento en skills para el agente', 'حوّل معرفتك إلى مهارات للوكيل'),
    ],
    aside: { href: '/build/', title: { en: 'Ready now? Open Build', es: '¿Todo listo? Abre Construir', ar: 'مستعد الآن؟ افتح صفحة البناء' } },
  },
  {
    id: 'accountable',
    title: { en: 'Keep it accountable', es: 'Que rinda cuentas', ar: 'اجعله خاضعًا للمساءلة' },
    why: {
      en: 'Know what your project depends on, and keep it safe.',
      es: 'Sabe de qué depende tu proyecto y mantenlo seguro.',
      ar: 'اعرف ما يعتمد عليه مشروعك، وحافظ على أمانه.',
    },
    pages: [
      page('/policies/', 'The exclusion policy', 'La política de exclusión', 'سياسة الاستبعاد'),
      page('/policies/enforcement/', 'How enforcement works', 'Cómo funciona la aplicación', 'كيف يعمل الإنفاذ'),
      page('/policies/supply-chain-security/', 'Supply-chain security', 'Seguridad de la cadena de suministro', 'أمن سلسلة التوريد'),
    ],
  },
];

/** `inOrder` marks pages that are read one after another. */
export const REFERENCE: { title: Text; pages: LearnPage[]; inOrder?: boolean }[] = [
  {
    inOrder: true,
    title: { en: 'The build flow (PIE)', es: 'El flujo de construcción (PIE)', ar: 'تدفّق البناء (PIE)' },
    pages: [
      page('/pie/about/', 'About the flow', 'Sobre el flujo', 'حول المسار'),
      page('/pie/baking-pie/', 'Baking PIE', 'Horneando PIE', 'خَبْز PIE'),
      page('/pie/kitchen-prep/', 'Kitchen Prep', 'Preparación de la cocina', 'تجهيز المطبخ'),
      page('/pie/cooking/', 'Cooking', 'Cocinar', 'الطهي'),
      page('/pie/other-flavors/', 'Other flavors of PIE', 'Otros sabores de PIE', 'نكهات أخرى من PIE'),
      page('/pie/appendix/', 'Appendix', 'Apéndice', 'الملحق'),
    ],
  },
  {
    title: { en: 'Recipes and skills', es: 'Recetas y skills', ar: 'الوصفات والمهارات' },
    pages: [
      page('/recipes/', 'Recipes', 'Recetas', 'الوصفات'),
      page('/recipes/goose-provider-lockdown/', 'Lock Goose to allowed providers', 'Limita Goose a proveedores permitidos (en inglés)', 'اقصر Goose على المزوّدين المسموحين (بالإنجليزية)'),
      page('/recipes/ollama-provider-lockdown/', 'Keep Ollama on your own computer', 'Mantén Ollama en tu computadora (en inglés)', 'أبقِ Ollama على حاسوبك (بالإنجليزية)'),
      page('/recipes/browser-use-provider-lockdown/', 'Use Browser Use with your own model', 'Usa Browser Use con tu propio modelo (en inglés)', 'استخدم Browser Use مع نموذجك (بالإنجليزية)'),
      page('/recipes/haystack-provider-lockdown/', 'Use Haystack with your own model', 'Usa Haystack con tu propio modelo (en inglés)', 'استخدم Haystack مع نموذجك (بالإنجليزية)'),
      page('/recipes/mem0-provider-lockdown/', 'Keep Mem0 on your own computer', 'Mantén Mem0 en tu computadora (en inglés)', 'أبقِ Mem0 على حاسوبك (بالإنجليزية)'),
      page('/skills/redact-a-report-before-sharing/', 'Redact a report before sharing', 'Oculta datos antes de compartir un informe (en inglés)', 'احجب البيانات قبل مشاركة تقرير (بالإنجليزية)'),
    ],
  },
  {
    title: { en: 'About this project', es: 'Sobre este proyecto', ar: 'عن هذا المشروع' },
    pages: [
      page('/privacy/', 'Privacy', 'Privacidad', 'الخصوصية'),
      page('/security/', 'Security', 'Seguridad', 'الأمان'),
      page('/contribute/', 'Add a tool', 'Añadir una herramienta', 'أضف أداة'),
      page('/about/', 'About & maintenance', 'Acerca de y mantenimiento', 'عن المشروع والصيانة'),
    ],
  },
];

const START: LearnPage = page('/start/', 'The Learn path', 'La ruta de aprendizaje', 'مسار التعلّم');
const BUILD: LearnPage = page('/build/', 'Start your build', 'Empieza a construir', 'ابدأ البناء');

/** The same address without its language, always ending in a slash. */
const plain = (pathname: string) => `${pathname.replace(/^\/(es|ar)(?=\/|$)/, '').replace(/\/+$/, '')}/`;

export const localHref = (path: string, lang: Lang) => (path.startsWith('/') && lang !== 'en' ? `/${lang}${path}` : path);

export function stepOf(pathname: string): { number: number; step: LearnStep } | null {
  const i = LEARN_PATH.findIndex((s) => s.pages.some((p) => p.path === plain(pathname)));
  return i < 0 ? null : { number: i + 1, step: LEARN_PATH[i]! };
}

/** The one page to read after this one. `null` outside Learn. */
export function nextInPath(pathname: string): { href: string; title: string } | null {
  if (sectionOf(pathname) !== 'learn') return null;
  const lang = langOf(pathname);
  const order = [START, ...LEARN_PATH.flatMap((s) => s.pages), BUILD];
  const at = order.findIndex((p) => p.path === plain(pathname));
  const series = REFERENCE.find((g) => g.inOrder && g.pages.some((p) => p.path === plain(pathname)))?.pages ?? [];
  const inSeries = series[series.findIndex((p) => p.path === plain(pathname)) + 1];
  const next = at >= 0 ? order[at + 1]! : inSeries ?? START;
  return { href: localHref(next.path, lang), title: next.title[lang] };
}

const link = (p: LearnPage) => ({ label: p.title.en, translations: { es: p.title.es, ar: p.title.ar }, link: p.path });

/** Learn's part of the Starlight side menu (astro.config.mjs). */
export function learnSidebar() {
  return [
    link(START),
    ...LEARN_PATH.map((s, i) => ({
      label: `${i + 1}. ${s.title.en}`,
      translations: { es: `${i + 1}. ${s.title.es}`, ar: `${i + 1}. ${s.title.ar}` },
      items: s.pages.map(link),
    })),
    {
      label: 'Reference',
      translations: { es: 'Referencia', ar: 'مرجع' },
      collapsed: true,
      items: REFERENCE.map((g) => ({
        label: g.title.en,
        translations: { es: g.title.es, ar: g.title.ar },
        items: g.pages.map(link),
      })),
    },
  ];
}
