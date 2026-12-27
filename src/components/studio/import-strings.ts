/**
 * Text for the Workbench plan check (HandoffImport.svelte). One entry per live
 * language, so a missing translation is a type error. Spanish and Arabic are a
 * careful first pass and need a fluent reader (TRANSLATIONS.md).
 */
import type { Handoff } from '../../lib/handoff/schema.ts';
import type { ReconcileStatus, ReasoningField, ReportLabel } from '../../lib/handoff/reconcile.ts';
import type { Lang } from './strings.ts';

export type Outcome = 'carries' | 'needs_ok' | 'review' | 'rule' | 'unchecked' | 'blocked';

export interface ImportStrings {
  head: string; intro: string; pick: string; reading: string; again: string; back: string;
  refused: string; refusedHelp: string; details: string; tooBig: string;
  found: string; carryOn: string; wordsOnly: string;
  tally: (carry: number, left: number) => string;
  labels: Record<ReportLabel, [tone: 'ok' | 'warn' | 'danger' | 'pending', title: string, action: string]>;
  outcome: Record<Outcome, string>;
  from: (name: string, date: string) => string; notesIn: string; notesOut: string; libraryCount: (n: string) => string;
  moreHead: string; goal: string; good: string; decides: string;
  rulesHead: string; rules: Record<'local_only' | 'open_only' | 'free_only', string>; noRules: string;
  gatesHead: string; gatesIntro: string; noGates: string; refsHead: string; refsIntro: string;
  status: Record<ReconcileStatus, string>; why: Record<ReconcileStatus, string>;
  inCatalog: (name: string, v: string) => string; byName: string; ambiguous: string; blockedCatalog: (detail: string | null) => string;
  blockedOwner: (owner: string) => string; blockedEndpoint: (host: string) => string; breaks: (rules: string) => string;
  ack: (title: string) => string; yourNote: string; also: (s: string) => string;
  roles: Record<Handoff['pieces'][number]['role'], string>;
  reasonHead: string; reasonIntro: string; noReasonGaps: string; unanswered: Record<ReasoningField, string>; openQ: string;
  gapsHead: string; gapsIntro: string; planHead: string; planNote: string; unknown: (n: number) => string;
  checkedAgainst: (n: string, policyDate: string | null) => string; catalogLink: string;
}

export const IMPORT_STR: Record<Lang, ImportStrings> = {
  en: {
    head: 'Bring a plan from the workbench',
    intro: 'Open the handoff file you saved in the AI Research Workbench. WeCan checks every piece against its catalog and its policy and shows you what it found. The file is read in your browser and nothing in it is sent to our server.',
    pick: 'Choose a handoff file (it ends in .handoff.json)',
    reading: 'Checking your plan against the catalog…',
    again: 'Open a different file', back: 'Back',
    refused: 'This file could not be read as a handoff',
    refusedHelp: 'Save the handoff again from the workbench, then open the new file here.',
    details: 'What was wrong:',
    tooBig: 'The file is larger than 256 KB, so it was not read.',
    found: 'Here is what we found',
    carryOn: 'Carry on with this plan',
    wordsOnly: 'Only your words carry over: the name, goal, reason and what good looks like. No tool does, because the check could not finish.',
    tally: (c, l) => `${c} ${c === 1 ? 'piece carries' : 'pieces carry'} over. ${l} ${l === 1 ? 'stays' : 'stay'} behind.`,
    labels: {
      policy_clean: ['ok', 'Every dependency in this plan is policy-clean', 'Policy-clean means the dependencies pass WeCan’s policy. It does not mean the project is finished, safe or verified. Only a passing enforcement run in your starter can say verified.'],
      needs_review: ['warn', 'Some dependencies need a person to look at them', 'Nothing here is called policy-clean until every dependency is in the catalog and every warning below is acknowledged or removed.'],
      blocked: ['danger', 'This plan has a dependency the policy blocks', 'A blocked dependency must be removed or replaced. No reasoning in the plan can let it in.'],
      no_dependencies: ['pending', 'This plan has nothing to install yet', 'Every piece is something to read or a source of data. Build Studio will suggest tools in step 2.'],
      policy_unavailable: ['warn', 'The policy did not load, so nothing is called policy-clean', 'Reload the page to try again. The pieces are listed below, but none of them has been checked against the policy.'],
      catalog_unavailable: ['warn', 'The catalog did not load, so no piece could be matched', 'Reload the page to try again. Until the catalog loads, every dependency counts as unmatched.'],
    },
    outcome: { carries: 'Carries over', needs_ok: 'Needs your OK', review: 'Left out until reviewed', rule: 'Left out: breaks your rules', unchecked: 'Left out: not checked', blocked: 'Will not carry over' },
    from: (name, date) => `“${name}”, exported from the workbench on ${date}`,
    notesIn: 'Your notes are included.', notesOut: 'Your notes were left out.',
    libraryCount: (n) => `The workbench library held ${n} items.`,
    moreHead: 'Your goal, rules and open questions',
    goal: 'Goal', good: 'What good looks like', decides: 'A person always decides',
    rulesHead: 'Your rules', rules: { local_only: 'Keep it on my own computer', open_only: 'Only open tools', free_only: 'Nothing paid' }, noRules: 'No rules switched on.',
    gatesHead: 'Pieces to build on', gatesIntro: 'The software and models that could end up in your starter. Only these decide whether the plan is policy-clean.',
    noGates: 'No pieces in this plan are meant to be installed.',
    refsHead: 'References and data', refsIntro: 'Papers, guides, examples and data. They never go into a list of software to install.',
    status: {
      blocked: 'Blocked', unmatched_dependency: 'Not in the catalog', rule_conflict: 'Breaks your rules', matched_advisory: 'In the catalog, with a warning',
      matched_under_review: 'In the catalog, review not finished', matched_eligible: 'In the catalog', reference_only: 'Reference only', reasoning_gap: 'Open question',
    },
    why: {
      blocked: 'It must be removed or replaced before a starter can include it.',
      unmatched_dependency: 'WeCan has not checked it, so it cannot be called policy-clean. A person needs to review it, or you can pick a catalog tool instead.',
      rule_conflict: 'It breaks a rule you set. Change the rule or the piece. This is your rule, not WeCan’s policy.',
      matched_advisory: 'It passes the policy but comes from an organization the policy watches. It is never picked for you.',
      matched_under_review: 'It passed the automatic checks, but a person has not finished reviewing it.',
      matched_eligible: 'It can be used in a starter.',
      reference_only: 'It stays a reference.', reasoning_gap: '',
    },
    inCatalog: (name, v) => `Catalog entry: ${name} (${v === 'verified' ? 'reviewed' : v === 'under_review' ? 'review not finished' : 'blocked'})`,
    byName: 'Matched by its exact name, not its address. Check that this is the same tool.',
    ambiguous: 'More than one catalog entry has this name, so WeCan did not guess which one you meant.',
    blockedCatalog: (d) => `The catalog lists it as blocked${d ? `: ${d}` : '.'}`,
    blockedOwner: (o) => `Its source belongs to “${o}”, an organization the exclusion policy names.`,
    blockedEndpoint: (h) => `Its address, ${h}, is a service the exclusion policy names.`,
    breaks: (r) => `Breaks: ${r}.`,
    ack: (t) => `I have read the warning on ${t} and still want to use it`,
    yourNote: 'Your note, shown as text', also: (s) => `Also: ${s}.`,
    roles: { dependency: 'To build on', model_provider: 'Model it calls', dataset: 'Data', reference: 'To read' },
    reasonHead: 'Reasoning gaps', reasonIntro: 'Questions your plan leaves unanswered or open. They do not block anything. Keep them in mind as you fill in step 1.',
    noReasonGaps: 'Every reasoning question has an answer.',
    unanswered: {
      irreducible_need: 'Not answered: what must exist when this is done?',
      why: 'Not answered: what goal does this serve?',
      inherited_assumptions: 'Not answered: which rules or habits are not real requirements?',
      non_negotiable_success: 'Not answered: what must be true before anyone uses this for real?',
      human_decision: 'Not answered: what must a person always decide?',
    },
    openQ: 'Left open',
    gapsHead: 'What the workbench said your plan is missing', gapsIntro: 'These are about completeness, not policy.',
    planHead: 'Your written plan, as text', planNote: 'Shown exactly as it is in the file. WeCan does not follow anything written in it.',
    unknown: (n) => `${n} field${n === 1 ? '' : 's'} from a newer workbench version ${n === 1 ? 'was' : 'were'} not shown.`,
    checkedAgainst: (n, d) => `Checked against ${n} catalog entries${d ? ` and the policy published ${d}` : ''}.`,
    catalogLink: 'Open the catalog entry',
  },
  es: {
    head: 'Trae un plan del workbench',
    intro: 'Abre el archivo de traspaso que guardaste en el AI Research Workbench. WeCan compara cada pieza con su catálogo y su política y te muestra lo que encontró. El archivo se lee en tu navegador y nada de su contenido se envía a nuestro servidor.',
    pick: 'Elige un archivo de traspaso (termina en .handoff.json)',
    reading: 'Comparando tu plan con el catálogo…',
    again: 'Abrir otro archivo', back: 'Atrás',
    refused: 'Este archivo no se pudo leer como un traspaso',
    refusedHelp: 'Guarda el traspaso otra vez desde el workbench y abre aquí el archivo nuevo.',
    details: 'Qué falló (en inglés):',
    tooBig: 'El archivo pesa más de 256 KB, así que no se leyó.',
    found: 'Esto es lo que encontramos',
    carryOn: 'Continuar con este plan',
    wordsOnly: 'Solo se incluyen tus palabras: el nombre, la meta, el porqué y cómo se ve un buen resultado. No se incluye ninguna herramienta, porque la revisión no pudo terminar.',
    tally: (c, l) => `${c === 1 ? 'Se incluye 1 pieza' : `Se incluyen ${c} piezas`}. ${l === 1 ? 'Se queda fuera 1' : `Se quedan fuera ${l}`}.`,
    labels: {
      policy_clean: ['ok', 'Todas las dependencias de este plan cumplen la política', 'Cumplir la política significa que las dependencias pasan la política de WeCan. No significa que el proyecto esté terminado, sea seguro o esté verificado. Solo una comprobación aprobada en tu kit inicial puede decir verificado.'],
      needs_review: ['warn', 'Algunas dependencias necesitan que una persona las mire', 'Aquí no se afirma que nada cumpla la política hasta que todas las dependencias estén en el catálogo y cada advertencia de abajo se haya aceptado o quitado.'],
      blocked: ['danger', 'Este plan tiene una dependencia que la política bloquea', 'Una dependencia bloqueada debe quitarse o reemplazarse. Ningún argumento del plan puede dejarla entrar.'],
      no_dependencies: ['pending', 'Este plan aún no tiene nada que instalar', 'Cada pieza es algo para leer o una fuente de datos. Build Studio te sugerirá herramientas en el paso 2.'],
      policy_unavailable: ['warn', 'La política no se cargó, así que no se afirma que nada la cumpla', 'Recarga la página para intentarlo de nuevo. Las piezas aparecen abajo, pero ninguna se ha comparado con la política.'],
      catalog_unavailable: ['warn', 'El catálogo no se cargó, así que no se pudo encontrar ninguna pieza', 'Recarga la página para intentarlo de nuevo. Hasta que cargue, todas las dependencias cuentan como no encontradas.'],
    },
    outcome: { carries: 'Se incluye', needs_ok: 'Necesita tu visto bueno', review: 'Fuera hasta que se revise', rule: 'Fuera: rompe tus reglas', unchecked: 'Fuera: sin revisar', blocked: 'No se incluirá' },
    from: (name, date) => `“${name}”, exportado del workbench el ${date}`,
    notesIn: 'Tus notas están incluidas.', notesOut: 'Tus notas se dejaron fuera.',
    libraryCount: (n) => `La biblioteca del workbench tenía ${n} elementos.`,
    moreHead: 'Tu meta, tus reglas y tus preguntas abiertas',
    goal: 'Meta', good: 'Cómo se ve un buen resultado', decides: 'Siempre decide una persona',
    rulesHead: 'Tus reglas', rules: { local_only: 'Mantenerlo en mi propia computadora', open_only: 'Solo herramientas abiertas', free_only: 'Nada de pago' }, noRules: 'Ninguna regla activada.',
    gatesHead: 'Piezas sobre las que construir', gatesIntro: 'El software y los modelos que podrían acabar en tu kit inicial. Solo estas deciden si el plan cumple la política.',
    noGates: 'Ninguna pieza de este plan está pensada para instalarse.',
    refsHead: 'Referencias y datos', refsIntro: 'Artículos, guías, ejemplos y datos. Nunca entran en una lista de software para instalar.',
    status: {
      blocked: 'Bloqueada', unmatched_dependency: 'No está en el catálogo', rule_conflict: 'Rompe tus reglas', matched_advisory: 'En el catálogo, con una advertencia',
      matched_under_review: 'En el catálogo, revisión sin terminar', matched_eligible: 'En el catálogo', reference_only: 'Solo referencia', reasoning_gap: 'Pregunta abierta',
    },
    why: {
      blocked: 'Debe quitarse o reemplazarse antes de que un kit inicial pueda incluirla.',
      unmatched_dependency: 'WeCan no la ha revisado, así que no puede decir que cumple la política. Una persona debe revisarla, o puedes elegir una herramienta del catálogo.',
      rule_conflict: 'Rompe una regla que tú pusiste. Cambia la regla o la pieza. Es tu regla, no la política de WeCan.',
      matched_advisory: 'Cumple la política, pero viene de una organización que la política vigila. Nunca se elige por ti.',
      matched_under_review: 'Pasó las comprobaciones automáticas, pero una persona no ha terminado de revisarla.',
      matched_eligible: 'Se puede usar en un kit inicial.',
      reference_only: 'Se queda como referencia.', reasoning_gap: '',
    },
    inCatalog: (name, v) => `Entrada del catálogo: ${name} (${v === 'verified' ? 'revisada' : v === 'under_review' ? 'revisión sin terminar' : 'bloqueada'})`,
    byName: 'Se encontró por su nombre exacto, no por su dirección. Comprueba que sea la misma herramienta.',
    ambiguous: 'Más de una entrada del catálogo tiene este nombre, así que WeCan no adivinó cuál querías.',
    blockedCatalog: (d) => `El catálogo la marca como bloqueada${d ? `: ${d}` : '.'}`,
    blockedOwner: (o) => `Su código pertenece a “${o}”, una organización que nombra la política de exclusión.`,
    blockedEndpoint: (h) => `Su dirección, ${h}, es un servicio que nombra la política de exclusión.`,
    breaks: (r) => `Rompe: ${r}.`,
    ack: (t) => `He leído la advertencia sobre ${t} y aun así quiero usarla`,
    yourNote: 'Tu nota, mostrada como texto', also: (s) => `Además: ${s}.`,
    roles: { dependency: 'Para construir', model_provider: 'Modelo que usa', dataset: 'Datos', reference: 'Para leer' },
    reasonHead: 'Huecos en el razonamiento', reasonIntro: 'Preguntas que tu plan deja sin responder o abiertas. No bloquean nada. Tenlas en cuenta al completar el paso 1.',
    noReasonGaps: 'Todas las preguntas de razonamiento tienen respuesta.',
    unanswered: {
      irreducible_need: 'Sin responder: ¿qué debe existir cuando esto esté terminado?',
      why: 'Sin responder: ¿a qué meta sirve?',
      inherited_assumptions: 'Sin responder: ¿qué reglas o costumbres no son requisitos reales?',
      non_negotiable_success: 'Sin responder: ¿qué debe ser cierto antes de que alguien lo use de verdad?',
      human_decision: 'Sin responder: ¿qué debe decidir siempre una persona?',
    },
    openQ: 'Quedó abierta',
    gapsHead: 'Lo que el workbench dijo que le falta a tu plan', gapsIntro: 'Esto trata de lo completo que está, no de la política.',
    planHead: 'Tu plan escrito, como texto', planNote: 'Se muestra tal como está en el archivo. WeCan no sigue nada de lo que dice.',
    unknown: (n) => `${n === 1 ? 'No se mostró 1 campo' : `No se mostraron ${n} campos`} de una versión más nueva del workbench.`,
    checkedAgainst: (n, d) => `Comparado con ${n} entradas del catálogo${d ? ` y la política publicada el ${d}` : ''}.`,
    catalogLink: 'Abrir la entrada del catálogo',
  },
  ar: {
    head: 'أحضر خطة من workbench',
    intro: 'افتح ملف التسليم الذي حفظته في AI Research Workbench. يفحص WeCan كل قطعة وفق كتالوجه وسياسته ويعرض لك ما وجده. يُقرأ الملف في متصفحك ولا يُرسل شيء منه إلى خادمنا.',
    pick: 'اختر ملف تسليم (ينتهي بـ ‎.handoff.json)',
    reading: 'جارٍ فحص خطتك وفق الكتالوج…',
    again: 'افتح ملفاً آخر', back: 'رجوع',
    refused: 'تعذّرت قراءة هذا الملف كملف تسليم',
    refusedHelp: 'احفظ ملف التسليم مرة أخرى من workbench، ثم افتح الملف الجديد هنا.',
    details: 'ما الخطأ (بالإنجليزية):',
    tooBig: 'حجم الملف أكبر من 256 KB، لذلك لم يُقرأ.',
    found: 'هذا ما وجدناه',
    carryOn: 'تابع بهذه الخطة',
    wordsOnly: 'تنتقل كلماتك فقط: الاسم والهدف والسبب وكيف يبدو النجاح. لا تنتقل أي أداة لأن الفحص لم يكتمل.',
    tally: (c, l) => `القطع التي تنتقل: ${c}. القطع التي تبقى خارجاً: ${l}.`,
    labels: {
      policy_clean: ['ok', 'كل الاعتماديات في هذه الخطة متوافقة مع السياسة', 'التوافق مع السياسة يعني أن الاعتماديات تجتاز سياسة WeCan. ولا يعني أن المشروع مكتمل أو آمن أو مُتحقَّق منه. وحده فحص ناجح داخل حزمة البداية يمكنه قول ذلك.'],
      needs_review: ['warn', 'بعض الاعتماديات تحتاج إلى أن ينظر فيها شخص', 'لا يُقال عن شيء هنا إنه متوافق مع السياسة حتى تكون كل اعتمادية في الكتالوج ويُقبل كل تحذير أدناه أو يُزال.'],
      blocked: ['danger', 'في هذه الخطة اعتمادية تحظرها السياسة', 'يجب إزالة الاعتمادية المحظورة أو استبدالها. لا يمكن لأي تبرير في الخطة أن يسمح بها.'],
      no_dependencies: ['pending', 'لا شيء في هذه الخطة للتثبيت بعد', 'كل قطعة هي شيء للقراءة أو مصدر بيانات. سيقترح Build Studio أدوات في الخطوة ٢.'],
      policy_unavailable: ['warn', 'لم تُحمَّل السياسة، لذلك لا يُقال عن شيء إنه متوافق معها', 'أعد تحميل الصفحة للمحاولة مرة أخرى. القطع مدرجة أدناه، لكن لم يُفحص أي منها وفق السياسة.'],
      catalog_unavailable: ['warn', 'لم يُحمَّل الكتالوج، لذلك تعذّرت مطابقة أي قطعة', 'أعد تحميل الصفحة للمحاولة مرة أخرى. حتى يُحمَّل الكتالوج، تُعدّ كل اعتمادية غير موجودة فيه.'],
    },
    outcome: { carries: 'تنتقل', needs_ok: 'تحتاج موافقتك', review: 'تبقى خارجاً حتى تُراجَع', rule: 'تبقى خارجاً: تخالف قواعدك', unchecked: 'تبقى خارجاً: لم تُفحص', blocked: 'لن تنتقل' },
    from: (name, date) => `«${name}»، صُدّرت من workbench بتاريخ ${date}`,
    notesIn: 'ملاحظاتك مضمّنة.', notesOut: 'تُركت ملاحظاتك خارجاً.',
    libraryCount: (n) => `عدد عناصر مكتبة workbench: ${n}.`,
    moreHead: 'هدفك وقواعدك وأسئلتك المفتوحة',
    goal: 'الهدف', good: 'كيف يبدو النجاح', decides: 'يقرّره شخص دائماً',
    rulesHead: 'قواعدك', rules: { local_only: 'يبقى على حاسوبي', open_only: 'أدوات مفتوحة فقط', free_only: 'لا شيء مدفوع' }, noRules: 'لا قواعد مُفعّلة.',
    gatesHead: 'قطع للبناء عليها', gatesIntro: 'البرمجيات والنماذج التي قد تدخل حزمة البداية. هي وحدها تحدّد هل الخطة متوافقة مع السياسة.',
    noGates: 'لا توجد في هذه الخطة قطع معدّة للتثبيت.',
    refsHead: 'مراجع وبيانات', refsIntro: 'أوراق وأدلة وأمثلة وبيانات. لا تدخل أبداً في قائمة البرمجيات المراد تثبيتها.',
    status: {
      blocked: 'محظورة', unmatched_dependency: 'ليست في الكتالوج', rule_conflict: 'تخالف قواعدك', matched_advisory: 'في الكتالوج، مع تحذير',
      matched_under_review: 'في الكتالوج، والمراجعة لم تكتمل', matched_eligible: 'في الكتالوج', reference_only: 'مرجع فقط', reasoning_gap: 'سؤال مفتوح',
    },
    why: {
      blocked: 'يجب إزالتها أو استبدالها قبل أن تتضمّنها حزمة بداية.',
      unmatched_dependency: 'لم يفحصها WeCan، فلا يمكن القول إنها متوافقة مع السياسة. يجب أن يراجعها شخص، أو يمكنك اختيار أداة من الكتالوج بدلاً منها.',
      rule_conflict: 'تخالف قاعدة وضعتها أنت. غيّر القاعدة أو القطعة. هذه قاعدتك وليست سياسة WeCan.',
      matched_advisory: 'تجتاز السياسة لكنها من منظمة تراقبها السياسة. لا تُختار لك تلقائياً أبداً.',
      matched_under_review: 'اجتازت الفحوص الآلية، لكن لم يُكمل شخص مراجعتها.',
      matched_eligible: 'يمكن استخدامها في حزمة بداية.',
      reference_only: 'تبقى مرجعاً.', reasoning_gap: '',
    },
    inCatalog: (name, v) => `مدخل الكتالوج: ${name} (${v === 'verified' ? 'تمت مراجعته' : v === 'under_review' ? 'المراجعة لم تكتمل' : 'محظور'})`,
    byName: 'طوبقت باسمها الدقيق لا بعنوانها. تأكّد من أنها الأداة نفسها.',
    ambiguous: 'يحمل أكثر من مدخل في الكتالوج هذا الاسم، لذلك لم يخمّن WeCan أيّها تقصد.',
    blockedCatalog: (d) => `يدرجها الكتالوج كمحظورة${d ? `: ${d}` : '.'}`,
    blockedOwner: (o) => `مصدرها تابع لـ «${o}»، وهي منظمة تسمّيها سياسة الاستبعاد.`,
    blockedEndpoint: (h) => `عنوانها ${h} خدمة تسمّيها سياسة الاستبعاد.`,
    breaks: (r) => `تخالف: ${r}.`,
    ack: (t) => `قرأت التحذير بشأن ${t} وما زلت أريد استخدامها`,
    yourNote: 'ملاحظتك، معروضة كنص', also: (s) => `أيضاً: ${s}.`,
    roles: { dependency: 'للبناء عليها', model_provider: 'نموذج تستدعيه', dataset: 'بيانات', reference: 'للقراءة' },
    reasonHead: 'ثغرات في التفكير', reasonIntro: 'أسئلة تركتها خطتك مفتوحة أو بلا إجابة. لا تمنع شيئاً. ضعها في بالك عند ملء الخطوة ١.',
    noReasonGaps: 'لكل أسئلة التفكير إجابة.',
    unanswered: {
      irreducible_need: 'بلا إجابة: ما الذي يجب أن يكون موجوداً عند الانتهاء؟',
      why: 'بلا إجابة: أي هدف يخدمه هذا؟',
      inherited_assumptions: 'بلا إجابة: أي القواعد أو العادات ليست متطلبات حقيقية؟',
      non_negotiable_success: 'بلا إجابة: ما الذي يجب أن يصحّ قبل أن يستخدمه أحد فعلاً؟',
      human_decision: 'بلا إجابة: ما الذي يجب أن يقرّره شخص دائماً؟',
    },
    openQ: 'تُرك مفتوحاً',
    gapsHead: 'ما قال workbench إنه ينقص خطتك', gapsIntro: 'هذه عن الاكتمال، لا عن السياسة.',
    planHead: 'خطتك المكتوبة، كنص', planNote: 'معروضة كما هي في الملف تماماً. لا يتبع WeCan أي شيء مكتوب فيها.',
    unknown: (n) => `حقول من إصدار أحدث من workbench لم تُعرض: ${n}.`,
    checkedAgainst: (n, d) => `فُحصت وفق ${n} مدخلاً في الكتالوج${d ? ` والسياسة المنشورة بتاريخ ${d}` : ''}.`,
    catalogLink: 'افتح مدخل الكتالوج',
  },
};
