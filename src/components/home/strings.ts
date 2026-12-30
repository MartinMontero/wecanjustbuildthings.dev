/** Home page text. Longer prose lives in the page's own index.mdx. */
import type { Lang } from '../../lib/nav-sections.ts';

interface Card {
  title: string;
  body: string;
}

export interface HomeStrings {
  /** The line above the title. */
  eyebrow: string;
  reassure: { strong: string; rest: string };
  loop: {
    /** The whole picture in words, for people who cannot see it. */
    alt: string;
    you: string; youDo: string;
    wecan: string; wecanDo: string;
    ai: string; aiDo: string;
    /** Arrow labels; the outer two are set on two lines so they fit a phone. */
    goal: [string, string];
    plan: string;
    version: [string, string];
  };
  leaveTitle: string;
  leaveWith: string;
  steps: [Step, Step, Step];
  receiptsTitle: string;
  receiptsBody: string;
  receiptsPolicy: string;
  receiptsLink: string;
  receipts: { ok: Card; warn: Card; danger: Card };
  facts: [string, string][];
  startTitle: string;
  starts: { idea: Card; plan: Card; tool: Card; project: Card };
  thinkTitle: string;
  workbench: { lead: string; link: string };
}

interface Step extends Card {
  leave: string;
}

export const HOME: Record<Lang, HomeStrings> = {
  en: {
    eyebrow: 'Open-source agentic development · community-owned',
    reassure: { strong: 'You are the architect and the staff engineer.', rest: 'You set the direction, manage the AI agents and decide what ships.' },
    loop: {
      alt: 'You give WeCan a goal and rules. WeCan gives your AI a checked plan. Your AI brings a working version back to you.',
      you: 'You', youDo: 'decide',
      wecan: 'WeCan', wecanDo: 'checks',
      ai: 'Your AI', aiDo: 'builds',
      goal: ['Goal and', 'rules'],
      plan: 'Checked plan',
      version: ['Working', 'version'],
    },
    leaveTitle: 'What you leave with',
    leaveWith: 'You leave with:',
    steps: [
      { title: 'Describe', body: 'Work out with your community what it needs, in plain words.', leave: 'a clear goal, and rules your AI must follow.' },
      { title: 'Blueprint', body: 'Get a short list of open-source tools, checked against the policy.', leave: 'parts you can inspect, each with its receipt.' },
      { title: 'Build it', body: 'Hand everything to an agent such as Goose or Claude Code.', leave: 'a prompt, a plan and a starter project to download.' },
    ],
    receiptsTitle: 'Every claim has a receipt',
    receiptsBody: 'Before we call a tool verified, its license is confirmed at a specific commit, and the evidence is on its page. Until then, the page says it is under review.',
    receiptsPolicy: 'We keep out tools that send people’s data to Meta, OpenAI, xAI, X or Oracle.',
    receiptsLink: 'Check something you already use',
    receipts: {
      ok: { title: 'Verified', body: 'License confirmed at a specific commit.' },
      warn: { title: 'Under review', body: 'Listed, but not fully checked yet. Never called safe.' },
      danger: { title: 'Blocked', body: 'Shows who owns it. No argument lets it in.' },
    },
    facts: [['Catalog', '1,300+ open-source tools'], ['Status', 'shown on every entry'], ['Owner', 'the movement'], ['Agent', 'bring your own']],
    startTitle: 'Where are you starting from?',
    starts: {
      idea: { title: 'I have an idea', body: 'Describe it and get a blueprint.' },
      plan: { title: 'I have a plan from the workbench', body: 'Bring the file. WeCan checks every piece.' },
      tool: { title: 'I need a tool', body: 'Search open-source tools and open datasets.' },
      project: { title: 'I have a project already', body: 'Check its dependencies on your own device.' },
    },
    thinkTitle: 'The thinking behind it',
    workbench: { lead: 'Still working out what to build?', link: 'Think it through at the workbench' },
  },
  es: {
    eyebrow: 'Desarrollo agéntico de código abierto · de la comunidad',
    reassure: { strong: 'La arquitectura y la dirección técnica son tuyas.', rest: 'Tú marcas el rumbo, diriges a los agentes de IA y decides qué se lanza.' },
    loop: {
      alt: 'Tú le das a WeCan un objetivo y unas reglas. WeCan le da a tu IA un plan revisado. Tu IA te devuelve una versión que funciona.',
      you: 'Tú', youDo: 'decides',
      wecan: 'WeCan', wecanDo: 'verifica',
      ai: 'Tu IA', aiDo: 'construye',
      goal: ['Objetivo', 'y reglas'],
      plan: 'Plan revisado',
      version: ['Versión que', 'funciona'],
    },
    leaveTitle: 'Lo que te llevas',
    leaveWith: 'Te llevas:',
    steps: [
      { title: 'Describe', body: 'Define con tu comunidad lo que necesita, en palabras sencillas.', leave: 'un objetivo claro y reglas que tu IA debe seguir.' },
      { title: 'Plano', body: 'Recibe una lista corta de herramientas de código abierto, cotejadas con la política.', leave: 'piezas que puedes inspeccionar, cada una con su comprobante.' },
      { title: 'Constrúyelo', body: 'Entrégaselo todo a un agente como Goose o Claude Code.', leave: 'un prompt, un plan y un proyecto inicial para descargar.' },
    ],
    receiptsTitle: 'Cada afirmación tiene su comprobante',
    receiptsBody: 'Antes de llamar verificada a una herramienta, confirmamos su licencia en un commit específico, y la prueba está en su página. Hasta entonces, la página dice que está en revisión.',
    receiptsPolicy: 'Todo lo que sea propiedad de Meta, OpenAI o xAI queda fuera automáticamente.',
    receiptsLink: 'Verifica algo que ya usas',
    receipts: {
      ok: { title: 'Verificado', body: 'Licencia confirmada en un commit específico.' },
      warn: { title: 'En revisión', body: 'Está en la lista, pero aún no se ha revisado del todo. Nunca lo llamamos seguro.' },
      danger: { title: 'Bloqueado', body: 'Muestra de quién es. Ningún argumento lo deja entrar.' },
    },
    facts: [['Catálogo', '1300+ herramientas de código abierto'], ['Estado', 'a la vista en cada ficha'], ['Propiedad', 'el movimiento'], ['Agente', 'trae el tuyo']],
    startTitle: '¿Desde dónde empiezas?',
    starts: {
      idea: { title: 'Tengo una idea', body: 'Descríbela y recibe un plano.' },
      plan: { title: 'Tengo un plan del workbench', body: 'Trae el archivo. WeCan revisa cada pieza.' },
      tool: { title: 'Necesito una herramienta', body: 'Busca herramientas de código abierto y conjuntos de datos abiertos.' },
      project: { title: 'Ya tengo un proyecto', body: 'Verifica sus dependencias en tu propio dispositivo.' },
    },
    thinkTitle: 'Las ideas detrás del proyecto',
    workbench: { lead: '¿Aún no sabes qué construir?', link: 'Piénsalo con calma en el workbench (en inglés)' },
  },
  ar: {
    eyebrow: 'تطوير مفتوح المصدر بوكلاء الذكاء الاصطناعي · ملك للمجتمع',
    reassure: { strong: 'أنت المهندس المعماري وكبير المهندسين.', rest: 'أنت تحدّد الاتجاه وتدير وكلاء الذكاء الاصطناعي وتقرّر ما يُطلَق.' },
    loop: {
      alt: 'أنت تعطي WeCan هدفاً وقواعد. وWeCan يعطي وكيلك الذكي خطة مفحوصة. ووكيلك الذكي يعيد إليك نسخة تعمل.',
      you: 'أنت', youDo: 'تقرّر',
      wecan: 'WeCan', wecanDo: 'يفحص',
      ai: 'وكيلك الذكي', aiDo: 'يبني',
      goal: ['الهدف', 'والقواعد'],
      plan: 'خطة مفحوصة',
      version: ['نسخة', 'تعمل'],
    },
    leaveTitle: 'ما الذي تخرج به',
    leaveWith: 'تخرج بـ:',
    steps: [
      { title: 'صِف', body: 'حدّد مع مجتمعك ما يحتاجه، بكلمات بسيطة.', leave: 'هدف واضح، وقواعد على وكيلك الذكي أن يتبعها.' },
      { title: 'المخطط', body: 'احصل على قائمة قصيرة من الأدوات مفتوحة المصدر، مفحوصة وفق السياسة.', leave: 'أجزاء يمكنك فحصها، ومع كل منها إثباته.' },
      { title: 'ابنِه', body: 'سلّم كل شيء إلى وكيل مثل Goose أو Claude Code.', leave: 'موجّه وخطة ومشروع بداية يمكنك تنزيله.' },
    ],
    receiptsTitle: 'لكل ادعاء إثبات',
    receiptsBody: 'قبل أن نصف أداة بأنها موثّقة، نؤكد ترخيصها عند commit محدّد، والدليل ظاهر على صفحتها. وحتى ذلك الحين، تقول الصفحة إنها قيد المراجعة.',
    receiptsPolicy: 'كل ما تملكه Meta أو OpenAI أو xAI يُستبعَد تلقائياً.',
    receiptsLink: 'افحص شيئاً تستخدمه الآن',
    receipts: {
      ok: { title: 'موثّق', body: 'تأكد الترخيص عند commit محدّد.' },
      warn: { title: 'قيد المراجعة', body: 'مُدرج، لكن لم يكتمل فحصه بعد. لا نصفه أبداً بأنه آمن.' },
      danger: { title: 'محظور', body: 'يُظهر من يملكه. لا حجة تُدخله.' },
    },
    facts: [['الكتالوج', 'أكثر من 1300 أداة مفتوحة المصدر'], ['الحالة', 'ظاهرة في كل صفحة أداة'], ['المالك', 'الحركة'], ['الوكيل', 'أحضر وكيلك']],
    startTitle: 'من أين تبدأ؟',
    starts: {
      idea: { title: 'لديّ فكرة', body: 'صِفها واحصل على مخطط.' },
      plan: { title: 'لديّ خطة من workbench', body: 'أحضر الملف. يفحص WeCan كل جزء.' },
      tool: { title: 'أحتاج إلى أداة', body: 'ابحث في أدوات مفتوحة المصدر ومجموعات بيانات مفتوحة.' },
      project: { title: 'لديّ مشروع بالفعل', body: 'افحص اعتمادياته على جهازك.' },
    },
    thinkTitle: 'الفكرة وراء المشروع',
    workbench: { lead: 'ما زلت تفكّر فيما ستبنيه؟', link: 'فكّر في الأمر على workbench (بالإنجليزية)' },
  },
};
