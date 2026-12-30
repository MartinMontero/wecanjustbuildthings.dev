/**
 * Build Studio's text in every live language. Typed tables, so a missing
 * translation is a type error. Spanish and Arabic are a careful first pass and
 * need a fluent reader (TRANSLATIONS.md).
 */
import type { ConstraintId } from '../../lib/mentor-engine.ts';
import type { SessionLeftOut } from '../../lib/build-session.ts';

export type Lang = 'en' | 'es' | 'ar';
// Typed table — the house CatalogStrings pattern (CatalogExplorer.svelte):
// Record<Lang, StudioStrings> makes en/es/ar key parity a compile error.
export interface StudioStrings {
  startOver: string; name: string; why: string;
  protocols: string; tenq: string; protoHelp: string;
  bpConnects: string; bpReceipt: string; bpSeeded: string; bpAddedByYou: string;
  bpRemove: string; bpKeep: string; bpEmpty: string;
  add: string; selected: string; loading: string;
  dlzip: string; copyPrompt: string; policyClean: string; policyHit: string; policyHitDetail: string; runLocal: string; ghGuide: string; ghError: string;
  zipDesc: string; gooseDl: string; gooseCopy: string; gooseDesc: string; gooseExplainIntro: string; gooseExplainPrompt: string; gooseExplainSkills: string;
  gooseExplainConsent: string; gooseOpen: string; gooseCopyLink: string; gooseTooBig: string; gooseFallback: string; ghNotReady: string; ghConnectBtn: string; ghSuccess: string;
  refineIntro: string; refinePasteLabel: string; refinePastePh: string; refineApplyResponse: string; refinePasteErr: string; refineWhy: string;
  refineApply: string; refineApplied: string; refineNone: string; skillsHint: string; skillAdd: string; skillAdded: string;
  skCaptureSub: string; skName: string; skDesc: string; skDescPh: string; skSteps: string; skStepsPh: string; skSource: string;
  skSourcePh: string; skCaptureBtn: string; skillRemove: string; skillsIncluded: string;
  // M4/D9 — the previously hardcoded template strings, now keyed + localized:
  progress: string; problemPh: string; namePh: string; searchCatalogPh: string;
  ghChecking: string; copied: string; copyKey: string; artifactsIntro: string; artConstitution: string; artSpec: string; artPkg: string;
  vVerified: string; vUnderReview: string; vBlocked: string;
  // Stage 2 — one start, one path:
  lockedHead: string; lockedBody: string; lockedLink: string;
  st1: string; st2: string; st3: string; digits: string; beginHead: string; freshHead: string; freshBody: string; keepHead: string; bringHead: string; bringBody: string; h1: string; fromPlan: string; fromPlanBody: string; problemQ: string; diffQ: string; diffPh: string; tenqLink: string; netGeneral: string; netHelp: string; showExamples: string; nameWhy: string; next1: string; next2: string; back2: string; h2: string; lead2: string; pieceMore: string; instead: string; licenseIs: string; addMore: string; teach: string; ready: string; searchAll: string; bringBack: string; allFits: string; leftOne: string; leftMany: string; replaceHead: string; replaceBody: string; replaceYes: string; keep: string; overHead: string; overBody: string; overYes: string; h3: string; lead3: string; waysLabel: string; zipName: string; zipBrief: string; ghName: string; ghBrief: string; gooseName: string; gooseBrief: string; inside: string;
  left: Record<Exclude<SessionLeftOut['status'], 'matched_eligible' | 'reference_only' | 'reasoning_gap'>, string>;
}

export const STR: Record<Lang, StudioStrings> = {
en: {
  startOver: 'Start over',
  name: 'Project name (a short nickname is fine)',
  why: 'Why does this matter? The real change you want — not just “ship an app.”',
  protocols: 'Which network does it live on?',
  tenq: 'Start with the why. Answer these the way you’d explain the project to a friend — the clearer you are, the better your AI agent builds.',
  protoHelp: 'A “network” (protocol) is the shared, open rulebook your tool plugs into — owned by no single company. AT Protocol, the network behind Bluesky and Blacksky, is an open social network; pick “Not a social tool” if that fits yours better.',
  bpConnects: 'How it fits in:', bpReceipt: 'License verified at commit', bpSeeded: 'From the catalog', bpAddedByYou: 'Added by you',
  bpRemove: 'Remove', bpKeep: 'Add back', 
  bpEmpty: 'Tell me what you want to build first — go back and describe it in a sentence or two.',
  add: 'Need something specific? Search the full catalog', selected: 'building blocks chosen', loading: 'Loading the catalog…',
  dlzip: '⬇ Download your starter folder (.zip)', copyPrompt: 'Copy the instructions for your AI agent',
  policyClean: 'Policy re-checked in your browser: no piece in this blueprint is made by Meta, OpenAI, xAI, X or Oracle, except where marked.', policyHit: 'Excluded-vendor match — handoff paused.', policyHitDetail: 'These tools match the exclusion policy. Remove them from your stack to continue:',
  runLocal: 'New to Goose? Start here →', ghGuide: 'How to connect GitHub →',
  ghError: 'Connecting to GitHub didn’t finish. Try again, or download the folder below.',
  zipDesc: 'A ready-to-open folder with everything inside: the project’s rules, the plan, the build instructions, and the list of safe tools. Hand it to Goose or Claude Code and start building.',
  gooseDl: '⬇ Download the Goose recipe', gooseCopy: 'Copy the run command',
  gooseDesc: 'A recipe is a one-file set of instructions Goose follows to build your project. Download it, then run the command below.',
  gooseExplainIntro: 'Here’s exactly what happens when you open this in Goose:',
  gooseExplainPrompt: 'Goose receives your plan, your rules, and the tool list you chose — nothing else.',
  gooseExplainSkills: 'Your own captured skills are folded into this recipe, so the agent follows your methods even from a one-click link.',
  gooseExplainConsent: 'Goose asks your permission before it runs anything (its “Trust & Execute” step). You stay in control.',
  gooseOpen: 'Open in Goose →', gooseCopyLink: 'Copy the link',
  gooseTooBig: 'Your own skills (and tools) are baked right into this recipe — that’s what makes it richer than a one-click link can carry. Nothing is lost: download the recipe, your skills included, and run it with the command below.',
  gooseFallback: 'Prefer a file? Download the recipe instead',
  ghNotReady: 'Saving straight to GitHub isn’t switched on for this site yet — download the folder instead, or read',
  ghConnectBtn: 'Connect GitHub & save my project', ghSuccess: '✓ Your project is on GitHub:',
  refineIntro: 'Run your build in Goose, then paste the structured suggestions it produced. We check each against the catalog — you decide what to keep. Nothing leaves your browser.',
  refinePasteLabel: 'Paste your agent’s suggestions (JSON)',
  refinePastePh: 'Paste the JSON your Goose run produced…',
  refineApplyResponse: 'Apply suggestions',
  refinePasteErr: 'Couldn’t read that — paste the JSON your agent produced.',
  refineWhy: 'Why:',
  refineApply: 'Add to my blueprint', refineApplied: 'Added ✓',
  refineNone: 'Your plan already covers what you described — I wouldn’t add anything. That’s a good sign.',
  skillsHint: 'Have a field guide, manual, or SOP? Turn your own know-how into a skill your agent follows →',
  skillAdd: 'Add to my project', skillAdded: 'Added ✓',
  skCaptureSub: 'A method only you know — how you take a report, vet a member, keep people safe. Capture it once and every build follows it.', skName: 'Skill name', skDesc: 'One line: what it does', skDescPh: 'Take an eviction report without exposing the tenant', skSteps: 'The steps, one per line', skStepsPh: 'Use a chosen handle, not a legal name\nRecord the building, not the unit\nEncrypt everything; two organizers hold keys', skSource: 'Where it came from (optional)', skSourcePh: 'Tenants Union field manual', skCaptureBtn: 'Capture as a skill', skillRemove: 'Remove',
  skillsIncluded: 'skill(s) will be included in your starter',
  progress: 'Progress',
  problemPh: 'e.g. Tenants need to document evictions without exposing who they are.',
  namePh: 'e.g. neighborhood-shield', 
  searchCatalogPh: 'search the full catalog…', ghChecking: 'Checking…',
  copied: '✓ copied', copyKey: 'copy',
  artifactsIntro: 'Want to look inside first? These are the files in your starter — the plain-language rules and plan your agent will follow:',
  artConstitution: 'The project’s rules (constitution.md)', artSpec: 'The plan (spec.md)', artPkg: 'The tools list (package.json)',
  vVerified: 'verified', vUnderReview: 'under review', vBlocked: 'blocked',
  st1: 'Describe', st2: 'Blueprint', st3: 'Build it', digits: '123', beginHead: 'How do you want to begin?', freshHead: 'Start fresh',
  freshBody: 'Describe what your community needs, in plain words.', keepHead: 'Keep going with your project',
  bringHead: 'Bring a plan from the workbench',
  bringBody: 'Open the .handoff.json file you saved there. It is read on your device and never sent to our server.',
  h1: 'What are you building, and why?', fromPlan: 'Filled in from your plan.',
  fromPlanBody: 'Read it through and change anything. These words become instructions for your AI, so they should say what you mean.',
  problemQ: 'What problem does it solve, and for whom?', diffQ: 'What will be different when it works?', diffPh: 'People can…',
  tenqLink: 'The ten questions that help', netGeneral: 'Not a social tool', netHelp: 'What is a network?', showExamples: 'Show me some examples',
  nameWhy: 'Add a name and why it matters (optional)', next1: 'See my blueprint', next2: 'Build it', back2: 'Back', h2: 'Your blueprint',
  lead2: 'A small set of tools picked for what you described. Keep it as it is, or change any piece. Every option passed our policy screening, and its label shows whether its license is verified or still under review.',
  pieceMore: 'Details and other options', instead: 'Use this instead:', licenseIs: 'License:', addMore: 'Add more, if you want to',
  lockedHead: 'Kept out of this build until it is locked down', lockedBody: 'It needs code from OpenAI. It is safe only with every step of its lockdown recipe, and a build cannot do those steps for you.', lockedLink: 'open the recipe',
  teach: 'Teach your AI a method only you know', ready: 'Drop in a ready-made skill', searchAll: 'Search the full catalog',
  allFits: 'How it all comes together', bringBack: 'Bring back your agent’s suggestions', leftOne: '1 piece of your plan did not carry over',
  leftMany: '{n} pieces of your plan did not carry over',
  left: { blocked: 'blocked by the policy', unmatched_dependency: 'not in the catalog, needs a person to review it', rule_conflict: 'breaks a rule you set', matched_advisory: 'has a warning you did not accept', matched_under_review: 'review not finished, and you did not accept that', unchecked: 'could not be checked' },
  replaceHead: 'Replace your current project?',
  replaceBody: 'The words, tools and skills you have here now will be cleared from this device, and this plan used instead.',
  replaceYes: 'Replace it', keep: 'Keep it', overHead: 'Start over?', overBody: 'This clears your project from this device. It cannot be undone.',
  overYes: 'Clear my project', h3: 'Take it to your AI', lead3: 'Your goal, your rules and your tools, ready for an agent to build from.',
  waysLabel: 'How do you want to take it?', zipName: 'Starter folder', zipBrief: 'Everything in one download.', ghName: 'GitHub',
  ghBrief: 'Save it to your own account.', gooseName: 'Goose', gooseBrief: 'Open it in the free agent app.', inside: 'See what’s inside',
},
es: {
  startOver: 'Empezar de nuevo',
  name: 'Nombre del proyecto (un apodo corto vale)',
  why: '¿Por qué importa? El cambio real que buscas — no solo “lanzar una app.”',
  protocols: '¿En qué red vive?',
  tenq: 'Empieza por el porqué. Responde como si le explicaras el proyecto a un amigo — cuanto más claro seas, mejor construye tu agente de IA.',
  protoHelp: 'Una “red” (protocolo) es el reglamento abierto y compartido al que se conecta tu herramienta — sin dueño único. AT Protocol, la red detrás de Bluesky y Blacksky, es una red social abierta; si no lo es, elige “No es una herramienta social”.',
  bpConnects: 'Cómo encaja:', bpReceipt: 'Licencia verificada en el commit', bpSeeded: 'Del catálogo', bpAddedByYou: 'Añadido por ti',
  bpRemove: 'Quitar', bpKeep: 'Volver a añadir', 
  bpEmpty: 'Primero dime qué quieres construir — vuelve y descríbelo en una o dos frases.',
  add: '¿Necesitas algo específico? Busca en todo el catálogo', selected: 'bloques elegidos', loading: 'Cargando el catálogo…',
  dlzip: '⬇ Descargar tu carpeta inicial (.zip)', copyPrompt: 'Copiar las instrucciones para tu agente de IA',
  policyClean: 'Política re-verificada en tu navegador: ninguna pieza de este plano es de Meta, OpenAI, xAI, X u Oracle, salvo donde se indica.', policyHit: 'Coincidencia con un proveedor excluido — entrega en pausa.', policyHitDetail: 'Estas herramientas coinciden con la política de exclusión. Quítalas de tu stack para continuar:',
  runLocal: '¿Nuevo en Goose? Empieza aquí →', ghGuide: 'Cómo conectar GitHub →',
  ghError: 'La conexión con GitHub no terminó. Inténtalo de nuevo o descarga la carpeta abajo.',
  zipDesc: 'Una carpeta lista para abrir con todo dentro: las reglas del proyecto, el plan, las instrucciones de construcción y la lista de herramientas seguras. Entrégala a Goose o Claude Code y empieza a construir.',
  gooseDl: '⬇ Descargar la receta de Goose', gooseCopy: 'Copiar el comando',
  gooseDesc: 'Una receta es un archivo con instrucciones que Goose sigue para construir tu proyecto. Descárgala y ejecuta el comando de abajo.',
  gooseExplainIntro: 'Esto es exactamente lo que pasa cuando lo abres en Goose:',
  gooseExplainPrompt: 'Goose recibe tu plan, tus reglas y la lista de herramientas que elegiste — nada más.',
  gooseExplainSkills: 'Tus propias habilidades capturadas se integran en esta receta, para que el agente siga tus métodos incluso desde un enlace de un clic.',
  gooseExplainConsent: 'Goose pide tu permiso antes de ejecutar nada (su paso “Trust & Execute”). Mantienes el control.',
  gooseOpen: 'Abrir en Goose →', gooseCopyLink: 'Copiar el enlace',
  gooseTooBig: 'Tus propias habilidades (y herramientas) están integradas en esta receta — por eso es más rica de lo que cabe en un enlace de un clic. No se pierde nada: descarga la receta, con tus habilidades incluidas, y ejecútala con el comando de abajo.',
  gooseFallback: '¿Prefieres un archivo? Descarga la receta',
  ghNotReady: 'Guardar directo en GitHub aún no está activado en este sitio — descarga la carpeta, o lee',
  ghConnectBtn: 'Conectar GitHub y guardar mi proyecto', ghSuccess: '✓ Tu proyecto está en GitHub:',
  refineIntro: 'Ejecuta tu proyecto en Goose y pega las sugerencias estructuradas que produjo. Comprobamos cada una contra el catálogo — tú decides qué conservar. Nada sale de tu navegador.',
  refinePasteLabel: 'Pega las sugerencias de tu agente (JSON)',
  refinePastePh: 'Pega el JSON que produjo tu ejecución de Goose…',
  refineApplyResponse: 'Aplicar sugerencias',
  refinePasteErr: 'No se pudo leer eso — pega el JSON que produjo tu agente.',
  refineWhy: 'Por qué:',
  refineApply: 'Añadir a mi plano', refineApplied: 'Añadido ✓',
  refineNone: 'Tu plan ya cubre lo que describiste — no añadiría nada. Eso es buena señal.',
  skillsHint: '¿Tienes una guía de campo, un manual o un procedimiento? Convierte tu propio saber en una habilidad que tu agente sigue →',
  skillAdd: 'Añadir a mi proyecto', skillAdded: 'Añadida ✓',
  skCaptureSub: 'Un método que solo tú conoces — cómo tomas un reporte, verificas a un miembro, proteges a la gente. Captúralo una vez y cada construcción lo seguirá.', skName: 'Nombre de la habilidad', skDesc: 'Una línea: qué hace', skDescPh: 'Tomar un reporte de desalojo sin exponer al inquilino', skSteps: 'Los pasos, uno por línea', skStepsPh: 'Usa un alias elegido, no un nombre legal\nRegistra el edificio, no la unidad\nCifra todo; dos organizadores tienen las claves', skSource: 'De dónde viene (opcional)', skSourcePh: 'Manual de campo del sindicato de inquilinos', skCaptureBtn: 'Capturar como habilidad', skillRemove: 'Quitar',
  skillsIncluded: 'habilidad(es) se incluirán en tu kit inicial',
  progress: 'Progreso',
  problemPh: 'p. ej. Los inquilinos necesitan documentar desalojos sin revelar quiénes son.',
  namePh: 'p. ej. escudo-vecinal', 
  searchCatalogPh: 'busca en todo el catálogo…', ghChecking: 'Comprobando…',
  copied: '✓ copiado', copyKey: 'copiar',
  artifactsIntro: '¿Quieres ver dentro primero? Estos son los archivos de tu kit inicial — las reglas en lenguaje claro y el plan que seguirá tu agente:',
  artConstitution: 'Las reglas del proyecto (constitution.md)', artSpec: 'El plan (spec.md)', artPkg: 'La lista de herramientas (package.json)',
  vVerified: 'verificado', vUnderReview: 'en revisión', vBlocked: 'bloqueado',
  st1: 'Describe', st2: 'Plano', st3: 'Constrúyelo', digits: '123', beginHead: '¿Cómo quieres empezar?', freshHead: 'Empezar de cero',
  freshBody: 'Describe lo que necesita tu comunidad, en palabras sencillas.', keepHead: 'Seguir con tu proyecto',
  bringHead: 'Traer un plan del workbench',
  bringBody: 'Abre el archivo .handoff.json que guardaste allí. Se lee en tu dispositivo y nunca se envía a nuestro servidor.',
  h1: '¿Qué vas a construir, y por qué?', fromPlan: 'Completado a partir de tu plan.',
  fromPlanBody: 'Léelo todo y cambia lo que quieras. Estas palabras se convierten en instrucciones para tu IA, así que deben decir lo que quieres decir.',
  problemQ: '¿Qué problema resuelve, y para quién?', diffQ: '¿Qué será diferente cuando funcione?', diffPh: 'La gente puede…',
  tenqLink: 'Las diez preguntas que ayudan', netGeneral: 'No es una herramienta social', netHelp: '¿Qué es una red?',
  showExamples: 'Muéstrame ejemplos', nameWhy: 'Añade un nombre y por qué importa (opcional)', next1: 'Ver mi plano', next2: 'Construirlo',
  back2: 'Atrás', h2: 'Tu plano',
  lead2: 'Un conjunto pequeño de herramientas elegidas para lo que describiste. Déjalo así, o cambia cualquier pieza. Cada opción pasó nuestro filtro de política, y su etiqueta indica si su licencia está verificada o sigue en revisión.',
  pieceMore: 'Detalles y otras opciones', instead: 'Usar esta en su lugar:', licenseIs: 'Licencia:', addMore: 'Añade más, si quieres',
  lockedHead: 'Queda fuera de este proyecto hasta que se bloquee', lockedBody: 'Necesita código de OpenAI. Solo es segura si sigues todos los pasos de su receta de bloqueo, y este proyecto no puede hacerlos por ti.', lockedLink: 'abrir la receta (en inglés)',
  teach: 'Enseña a tu IA un método que solo tú conoces', ready: 'Agrega una habilidad lista para usar', searchAll: 'Busca en todo el catálogo',
  allFits: 'Cómo se une todo', bringBack: 'Trae las sugerencias de tu agente', leftOne: '1 pieza de tu plan no se incluyó', leftMany: '{n} piezas de tu plan no se incluyeron',
  left: { blocked: 'bloqueada por la política', unmatched_dependency: 'no está en el catálogo, una persona debe revisarla', rule_conflict: 'rompe una regla que tú pusiste', matched_advisory: 'tiene una advertencia que no aceptaste', matched_under_review: 'revisión sin terminar, y no la aceptaste así', unchecked: 'no se pudo revisar' },
  replaceHead: '¿Reemplazar tu proyecto actual?',
  replaceBody: 'Las palabras, herramientas y habilidades que tienes ahora se borrarán de este dispositivo y se usará este plan.',
  replaceYes: 'Reemplazarlo', keep: 'Conservarlo', overHead: '¿Empezar de nuevo?',
  overBody: 'Esto borra tu proyecto de este dispositivo. No se puede deshacer.', overYes: 'Borrar mi proyecto', h3: 'Llévalo a tu IA',
  lead3: 'Tu meta, tus reglas y tus herramientas, listas para que un agente construya.', waysLabel: '¿Cómo quieres llevártelo?',
  zipName: 'Carpeta inicial', zipBrief: 'Todo en una sola descarga.', ghName: 'GitHub', ghBrief: 'Guárdalo en tu propia cuenta.',
  gooseName: 'Goose', gooseBrief: 'Ábrelo en la app de agente gratuita.', inside: 'Mira qué hay dentro',
},
ar: {
  startOver: 'ابدأ من جديد',
  name: 'اسم المشروع (يكفي اسم مختصر)',
  why: 'لماذا يهمّ هذا؟ التغيير الحقيقي الذي تريده — وليس مجرد «إطلاق تطبيق».',
  protocols: 'على أي شبكة يعمل؟',
  tenq: 'ابدأ بالـ«لماذا». أجب كأنك تشرح المشروع لصديق — كلما كنت أوضح، بنى وكيل الذكاء الاصطناعي بشكل أفضل.',
  protoHelp: 'الـ«شبكة» (البروتوكول) هي القواعد المفتوحة المشتركة التي تتصل بها أداتك — لا يملكها طرف واحد. AT Protocol، الشبكة التي يقوم عليها Bluesky وBlacksky، شبكة اجتماعية مفتوحة؛ وإلا فاختر «ليست أداة اجتماعية».',
  bpConnects: 'كيف تتكامل:', bpReceipt: 'الترخيص مُتحقَّق عند الـcommit', bpSeeded: 'من الكتالوج', bpAddedByYou: 'أضفته أنت',
  bpRemove: 'إزالة', bpKeep: 'إعادة الإضافة', 
  bpEmpty: 'أخبرني أولاً بما تريد بناءه — ارجع وصِفه في جملة أو جملتين.',
  add: 'تحتاج شيئاً محدداً؟ ابحث في الكتالوج كاملاً', selected: 'لبنات مختارة', loading: 'جارٍ تحميل الكتالوج…',
  dlzip: '⬇ نزّل مجلد البداية (.zip)', copyPrompt: 'انسخ تعليمات وكيل الذكاء الاصطناعي',
  policyClean: 'أُعيد فحص السياسة في متصفحك: لا قطعة في هذا المخطط من صنع Meta أو OpenAI أو xAI أو X أو Oracle، إلا حيث يُذكر ذلك.', policyHit: 'تطابق مع مزوّد مستبعد — التسليم متوقف.', policyHitDetail: 'هذه الأدوات تطابق سياسة الاستبعاد. أزلها من مجموعتك للمتابعة:',
  runLocal: 'جديد على Goose؟ ابدأ هنا ←', ghGuide: 'كيفية ربط GitHub ←',
  ghError: 'لم يكتمل الاتصال بـ GitHub. حاول مرة أخرى، أو نزّل المجلد أدناه.',
  zipDesc: 'مجلد جاهز للفتح يحوي كل شيء: قواعد المشروع، والخطة، وتعليمات البناء، وقائمة الأدوات الآمنة. سلّمه لـ Goose أو Claude Code وابدأ البناء.',
  gooseDl: '⬇ تنزيل وصفة Goose', gooseCopy: 'انسخ أمر التشغيل',
  gooseDesc: 'الوصفة ملف واحد فيه تعليمات يتبعها Goose لبناء مشروعك. نزّلها ثم شغّل الأمر أدناه.',
  gooseExplainIntro: 'إليك بالضبط ما يحدث عند فتحه في Goose:',
  gooseExplainPrompt: 'يتلقّى Goose خطتك وقواعدك وقائمة الأدوات التي اخترتها — لا أكثر.',
  gooseExplainSkills: 'مهاراتك التي التقطتها مُدمجة في هذه الوصفة، فيتّبع الوكيل أساليبك حتى من رابط بنقرة واحدة.',
  gooseExplainConsent: 'يطلب Goose إذنك قبل تشغيل أي شيء (خطوة «Trust & Execute»). تبقى أنت المتحكم.',
  gooseOpen: 'افتح في Goose ←', gooseCopyLink: 'انسخ الرابط',
  gooseTooBig: 'مهاراتك (وأدواتك) مُدمجة مباشرةً في هذه الوصفة — لذلك هي أغنى مما يتّسع له رابط بنقرة واحدة. لا يضيع شيء: نزّل الوصفة، بمهاراتك المضمّنة، وشغّلها بالأمر أدناه.',
  gooseFallback: 'تفضّل ملفاً؟ نزّل الوصفة',
  ghNotReady: 'الحفظ المباشر إلى GitHub غير مُفعّل في هذا الموقع بعد — نزّل المجلد بدلاً من ذلك، أو اقرأ',
  ghConnectBtn: 'اربط GitHub واحفظ مشروعي', ghSuccess: '✓ مشروعك على GitHub:',
  refineIntro: 'شغّل مشروعك في Goose ثم الصق الاقتراحات المنظَّمة التي أنتجها. نتحقق من كلٍّ منها مقابل الكتالوج — أنت تقرّر ما تُبقيه. لا شيء يغادر متصفحك.',
  refinePasteLabel: 'الصق اقتراحات وكيلك (JSON)',
  refinePastePh: 'الصق JSON الذي أنتجته جلسة Goose…',
  refineApplyResponse: 'طبّق الاقتراحات',
  refinePasteErr: 'تعذّرت قراءة ذلك — الصق JSON الذي أنتجه وكيلك.',
  refineWhy: 'لماذا:',
  refineApply: 'أضِف إلى مخططي', refineApplied: 'أُضيف ✓',
  refineNone: 'مخططك يغطّي ما وصفته بالفعل — لن أضيف شيئاً. هذه علامة جيدة.',
  skillsHint: 'لديك دليل ميداني أو كُتيّب أو إجراء عمل؟ حوّل معرفتك إلى مهارة يتّبعها وكيلك ←',
  skillAdd: 'أضِف إلى مشروعي', skillAdded: 'أُضيفت ✓',
  skCaptureSub: 'طريقة تعرفها أنت وحدك — كيف تأخذ بلاغاً، تتحقّق من عضو، تحمي الناس. التقطها مرّة وسيتّبعها كل بناء.', skName: 'اسم المهارة', skDesc: 'سطر واحد: ماذا تفعل', skDescPh: 'أخذ بلاغ إخلاء دون كشف هوية المستأجر', skSteps: 'الخطوات، واحدة في كل سطر', skStepsPh: 'استخدم اسماً مستعاراً، لا اسماً قانونياً\nسجّل المبنى، لا الوحدة\nشفّر كل شيء؛ منظّمان يحملان المفاتيح', skSource: 'من أين أتت (اختياري)', skSourcePh: 'دليل ميداني لنقابة المستأجرين', skCaptureBtn: 'التقطها كمهارة', skillRemove: 'إزالة',
  skillsIncluded: 'مهارة ستُضمَّن في حزمتك المبدئية',
  progress: 'التقدّم',
  problemPh: 'مثال: يحتاج المستأجرون إلى توثيق حالات الإخلاء دون كشف هويّتهم.',
  namePh: 'مثال: neighborhood-shield', 
  searchCatalogPh: 'ابحث في الكتالوج كاملاً…', ghChecking: 'جارٍ التحقّق…',
  copied: '✓ نُسخ', copyKey: 'نسخ',
  artifactsIntro: 'تريد إلقاء نظرة أولًا؟ هذه ملفات حزمتك المبدئية — القواعد بلغة واضحة والخطة التي سيتبعها وكيلك:',
  artConstitution: 'قواعد المشروع (constitution.md)', artSpec: 'الخطة (spec.md)', artPkg: 'قائمة الأدوات (package.json)',
  vVerified: 'مُتحقَّق', vUnderReview: 'قيد المراجعة', vBlocked: 'محظور',
  st1: 'صِف', st2: 'المخطط', st3: 'ابنِه', digits: '١٢٣', beginHead: 'كيف تريد أن تبدأ؟', freshHead: 'ابدأ من الصفر',
  freshBody: 'صِف ما يحتاجه مجتمعك بكلمات بسيطة.', keepHead: 'تابع مشروعك', bringHead: 'أحضر خطة من workbench',
  bringBody: 'افتح ملف ‎.handoff.json الذي حفظته هناك. يُقرأ على جهازك ولا يُرسل أبداً إلى خادمنا.', h1: 'ماذا تبني، ولماذا؟',
  fromPlan: 'مُلئ من خطتك.', fromPlanBody: 'اقرأه كاملاً وغيّر ما تشاء. تصبح هذه الكلمات تعليمات لوكيل الذكاء الاصطناعي، فيجب أن تقول ما تقصده.',
  problemQ: 'ما المشكلة التي يحلها، ولمن؟', diffQ: 'ما الذي سيختلف عندما ينجح؟', diffPh: 'يستطيع الناس…', tenqLink: 'الأسئلة العشرة التي تساعد',
  netGeneral: 'ليست أداة اجتماعية', netHelp: 'ما هي الشبكة؟', showExamples: 'أرني بعض الأمثلة', nameWhy: 'أضِف اسماً ولماذا يهمّ (اختياري)',
  next1: 'اعرض مخططي', next2: 'ابنِه', back2: 'رجوع', h2: 'مخططك',
  lead2: 'مجموعة صغيرة من الأدوات اختيرت لما وصفته. اتركها كما هي، أو غيّر أي قطعة. اجتاز كل خيار فحص السياسة لدينا، وتوضّح علامته هل ترخيصه مُتحقَّق أم ما زال قيد المراجعة.',
  pieceMore: 'التفاصيل وخيارات أخرى', instead: 'استخدم هذه بدلاً منها:', licenseIs: 'الترخيص:', addMore: 'أضِف المزيد إن أردت',
  lockedHead: 'أداة خارج هذا المشروع إلى أن تُطبَّق وصفة الحظر', lockedBody: 'تحتاج إلى شيفرة من OpenAI. لا تكون آمنة إلا باتباع كل خطوات وصفة الحظر الخاصة بها، ولا يستطيع هذا المشروع تنفيذها نيابةً عنك.', lockedLink: 'افتح الوصفة (بالإنجليزية)',
  teach: 'علّم وكيلك طريقة تعرفها أنت وحدك', ready: 'أضِف مهارة جاهزة', searchAll: 'ابحث في الكتالوج كاملاً', allFits: 'كيف يتكامل كل شيء', bringBack: 'أحضِر اقتراحات وكيلك',
  leftOne: 'قطعة واحدة من خطتك لم تنتقل', leftMany: 'عدد قطع خطتك التي لم تنتقل: {n}',
  left: { blocked: 'تحظرها السياسة', unmatched_dependency: 'ليست في الكتالوج، ويجب أن يراجعها شخص', rule_conflict: 'تخالف قاعدة وضعتها', matched_advisory: 'عليها تحذير لم تقبله', matched_under_review: 'المراجعة لم تكتمل، ولم تقبل ذلك', unchecked: 'تعذّر فحصها' },
  replaceHead: 'هل تستبدل مشروعك الحالي؟',
  replaceBody: 'ستُمحى من هذا الجهاز الكلمات والأدوات والمهارات الموجودة هنا الآن، وتُستخدم هذه الخطة بدلاً منها.', replaceYes: 'استبدله',
  keep: 'أبقِه', overHead: 'هل تبدأ من جديد؟', overBody: 'يمحو هذا مشروعك من هذا الجهاز. لا يمكن التراجع عنه.', overYes: 'امحُ مشروعي',
  h3: 'خذه إلى وكيلك', lead3: 'هدفك وقواعدك وأدواتك، جاهزة ليبني منها وكيل.', waysLabel: 'كيف تريد أن تأخذه؟', zipName: 'مجلد البداية',
  zipBrief: 'كل شيء في تنزيل واحد.', ghName: 'GitHub', ghBrief: 'احفظه في حسابك.', gooseName: 'Goose', gooseBrief: 'افتحه في تطبيق الوكيل المجاني.',
  inside: 'شاهد ما بداخله',
},
};

// Plain-language starting points for a builder who is not sure how to phrase it.

export const EXAMPLES: Record<Lang, string[]> = {
  en: [
    'A private way for tenants to report problems without exposing who they are.',
    'A community bulletin board that no company can shut down or sell.',
    'A tip jar so people can support our organizers directly.',
    'A members-only space where our collective can talk and share files.',
  ],
  es: [
    'Una forma privada de que los inquilinos reporten problemas sin revelar quiénes son.',
    'Un tablón comunitario que ninguna empresa pueda cerrar ni vender.',
    'Un bote de propinas para que la gente apoye directamente a nuestros organizadores.',
    'Un espacio solo para miembros donde nuestro colectivo pueda hablar y compartir archivos.',
  ],
  ar: [
    'طريقة خاصة تتيح للمستأجرين الإبلاغ عن المشكلات دون الكشف عن هويّتهم.',
    'لوحة إعلانات مجتمعية لا تستطيع أي شركة إغلاقها أو بيعها.',
    'صندوق إكراميات ليدعم الناس منظّمينا مباشرةً.',
    'مساحة للأعضاء فقط يمكن فيها لجماعتنا التحدّث ومشاركة الملفات.',
  ],
};
// Role, reason and connection for each piece of the blueprint.

export interface CapText { role: string; why: string; connects: string }

export const CAP_TEXT: Record<Lang, Record<string, CapText>> = {
  en: {
    connect: { role: 'Connects to the network', why: 'How your app talks to the open network — so your community isn’t locked inside one company’s walls.', connects: 'Everything else plugs into this; it carries the posts, messages, and updates in and out.' },
    app: { role: 'The app people see and use', why: 'The screens and buttons your community actually touches. We default to Svelte — fast, simple, and not owned by a Big Tech platform.', connects: 'Shows what comes back from the network and sends people’s actions to it.' },
    identity: { role: 'Logins & identity', why: 'Lets people prove who they are and keeps their accounts truly theirs.', connects: 'Signs each action so the network knows it really came from them.' },
    privacy: { role: 'Privacy & encryption', why: 'Keeps sensitive information unreadable to anyone it isn’t meant for.', connects: 'Scrambles data before it’s stored or sent, and unscrambles it only for the right people.' },
    storage: { role: 'Remembers your data', why: 'Keeps things between visits — posts, records, settings — so nothing is lost.', connects: 'The app reads from and writes to this.' },
    payments: { role: 'Payments & tips', why: 'Lets people send and receive money or tips directly, with no middleman taking a cut.', connects: 'Adds a pay/tip button and settles it on the Lightning network.' },
    hosting: { role: 'Runs the server side', why: 'If your tool needs its own server — like running a feed generator or an API — this is what runs it. Many community apps don’t need one: the network does the heavy lifting.', connects: 'Serves the app and handles anything that can’t happen in the browser alone.' },
  },
  es: {
    connect: { role: 'Se conecta a la red', why: 'Cómo tu app habla con la red abierta — para que tu comunidad no quede encerrada en los muros de una sola empresa.', connects: 'Todo lo demás se conecta a esto; lleva y trae las publicaciones, los mensajes y las actualizaciones.' },
    app: { role: 'La app que la gente ve y usa', why: 'Las pantallas y botones que tu comunidad realmente toca. Usamos Svelte por defecto — rápido, simple y sin dueño Big Tech.', connects: 'Muestra lo que vuelve de la red y le envía las acciones de la gente.' },
    identity: { role: 'Acceso e identidad', why: 'Permite que las personas demuestren quiénes son y mantengan sus cuentas realmente suyas.', connects: 'Firma cada acción para que la red sepa que de verdad vino de ellas.' },
    privacy: { role: 'Privacidad y cifrado', why: 'Mantiene la información sensible ilegible para cualquiera a quien no esté destinada.', connects: 'Cifra los datos antes de guardarlos o enviarlos, y los descifra solo para las personas correctas.' },
    storage: { role: 'Recuerda tus datos', why: 'Conserva las cosas entre visitas — publicaciones, registros, ajustes — para que nada se pierda.', connects: 'La app lee y escribe aquí.' },
    payments: { role: 'Pagos y propinas', why: 'Permite que la gente envíe y reciba dinero o propinas directamente, sin que un intermediario se lleve una parte.', connects: 'Añade un botón de pago/propina y lo liquida en la red Lightning.' },
    hosting: { role: 'Ejecuta el lado del servidor', why: 'Si tu herramienta necesita su propio servidor — como ejecutar un generador de feeds o una API — esto es lo que lo ejecuta. Muchas apps comunitarias no lo necesitan: la red hace el trabajo pesado.', connects: 'Sirve la app y maneja todo lo que no puede ocurrir solo en el navegador.' },
  },
  ar: {
    connect: { role: 'يتّصل بالشبكة', why: 'كيف يتحدّث تطبيقك مع الشبكة المفتوحة — حتى لا يبقى مجتمعك حبيس جدران شركة واحدة.', connects: 'كل شيء آخر يتّصل بهذا؛ فهو ينقل المنشورات والرسائل والتحديثات ذهاباً وإياباً.' },
    app: { role: 'التطبيق الذي يراه الناس ويستخدمونه', why: 'الشاشات والأزرار التي يلمسها مجتمعك فعلاً. نعتمد Svelte افتراضياً — سريع وبسيط ولا تملكه شركة تقنية كبرى.', connects: 'يعرض ما يعود من الشبكة ويُرسل إليها تصرّفات الناس.' },
    identity: { role: 'الدخول والهوية', why: 'يتيح للناس إثبات هويتهم ويبقي حساباتهم مِلكاً لهم حقاً.', connects: 'يوقّع كل إجراء حتى تعرف الشبكة أنه صدر منهم فعلاً.' },
    privacy: { role: 'الخصوصية والتشفير', why: 'يُبقي المعلومات الحسّاسة غير مقروءة لأي شخص ليست موجَّهة إليه.', connects: 'يشفّر البيانات قبل تخزينها أو إرسالها، ويفكّ تشفيرها فقط للأشخاص المناسبين.' },
    storage: { role: 'يحفظ بياناتك', why: 'يحتفظ بالأشياء بين الزيارات — المنشورات والسجلات والإعدادات — حتى لا يضيع شيء.', connects: 'يقرأ منه التطبيق ويكتب إليه.' },
    payments: { role: 'المدفوعات والإكراميات', why: 'يتيح للناس إرسال واستقبال المال أو الإكراميات مباشرة، دون وسيط يقتطع حصّة.', connects: 'يضيف زرّ دفع/إكرامية ويُسوّيه على شبكة Lightning.' },
    hosting: { role: 'يُشغّل جانب الخادم', why: 'إذا احتاجت أداتك خادمها الخاص — مثل تشغيل مولّد خلاصات (feed generator) أو واجهة API — فهذا ما يُشغّله. كثير من تطبيقات المجتمع لا تحتاجه: الشبكة تقوم بالعمل الثقيل.', connects: 'يخدم التطبيق ويتولّى كل ما لا يمكن أن يحدث في المتصفح وحده.' },
  },
};
// The mentor's questions, options and constraint phrases (logic: src/lib/mentor-engine.ts).

export interface MentorStrings {
  heading: string; sub: string; reflectHeading: string; reflectIntro: string; skip: string;
  q: Record<string, { prompt: string; opts: Record<string, string> }>;
  c: Record<ConstraintId, string>;
}

export const MENTOR_STR: Record<Lang, MentorStrings> = {
  en: {
    heading: 'A few quick questions', sub: 'These sharpen the plan — answer what fits, skip the rest.',
    reflectHeading: 'The real problem I’m hearing', reflectIntro: 'It sounds like you’re building something where:', skip: 'Skip',
    q: {
      'q-privacy-who': { prompt: 'Who must never be able to see who’s involved?', opts: { public: 'The general public', platform: 'Any platform or company', authorities: 'Authorities / the powerful', pseudonymous: 'A handle they choose is fine' } },
      'q-payments-flow': { prompt: 'When money moves, where should it go?', opts: { direct: 'Straight to people, no middleman', org: 'Through our organization first' } },
      'q-storage-survive': { prompt: 'If your servers went down, what must still survive?', opts: { 'must-survive': 'The data has to outlast any one server', 'on-device': 'It can live on each person’s device' } },
      'q-identity-proof': { prompt: 'How should people prove who they are?', opts: { 'own-keys': 'They hold their own keys', pseudonymous: 'A nickname they control' } },
      'q-community-own': { prompt: 'Who should be able to keep this running?', opts: { forkable: 'Anyone in the movement can fork and run it', unsure: 'Not sure yet' } },
    },
    c: {
      'anonymity-first': 'Identities must never be exposed — anonymity comes first.',
      'pseudonymous': 'People act under a handle they control, not their real name.',
      'no-platform-visibility': 'No platform or company can see who’s involved.',
      'self-sovereign-identity': 'People hold their own keys — their accounts are truly theirs.',
      'direct-payment': 'Money reaches people directly, with no middleman taking a cut.',
      'org-custody': 'Funds flow through your organization first.',
      'durable-data': 'The data must outlast any single server.',
      'local-first': 'Data can live on each person’s device.',
      'community-owned': 'Anyone can fork it and keep it running — it belongs to the movement.',
      'safety-tooling': 'It needs safeguards against abuse built in.',
    },
  },
  es: {
    heading: 'Unas preguntas rápidas', sub: 'Afinan el plan — responde lo que encaje y salta el resto.',
    reflectHeading: 'El problema real que escucho', reflectIntro: 'Parece que estás construyendo algo donde:', skip: 'Saltar',
    q: {
      'q-privacy-who': { prompt: '¿Quién nunca debe poder ver quién está involucrado?', opts: { public: 'El público en general', platform: 'Cualquier plataforma o empresa', authorities: 'Las autoridades / los poderosos', pseudonymous: 'Un alias que elijan está bien' } },
      'q-payments-flow': { prompt: 'Cuando se mueve el dinero, ¿adónde debe ir?', opts: { direct: 'Directo a las personas, sin intermediario', org: 'Primero a través de nuestra organización' } },
      'q-storage-survive': { prompt: 'Si tus servidores se cayeran, ¿qué debe sobrevivir?', opts: { 'must-survive': 'Los datos deben sobrevivir a cualquier servidor', 'on-device': 'Pueden vivir en el dispositivo de cada persona' } },
      'q-identity-proof': { prompt: '¿Cómo deben demostrar las personas quiénes son?', opts: { 'own-keys': 'Tienen sus propias claves', pseudonymous: 'Un alias que controlan' } },
      'q-community-own': { prompt: '¿Quién debería poder mantener esto en marcha?', opts: { forkable: 'Cualquiera del movimiento puede bifurcarlo y ejecutarlo', unsure: 'Aún no estoy seguro' } },
    },
    c: {
      'anonymity-first': 'Las identidades nunca deben quedar expuestas — el anonimato es lo primero.',
      'pseudonymous': 'Las personas actúan bajo un alias que controlan, no su nombre real.',
      'no-platform-visibility': 'Ninguna plataforma o empresa puede ver quién está involucrado.',
      'self-sovereign-identity': 'Las personas tienen sus propias claves — sus cuentas son realmente suyas.',
      'direct-payment': 'El dinero llega a las personas directamente, sin que un intermediario se lleve una parte.',
      'org-custody': 'Los fondos pasan primero por tu organización.',
      'durable-data': 'Los datos deben sobrevivir a cualquier servidor.',
      'local-first': 'Los datos pueden vivir en el dispositivo de cada persona.',
      'community-owned': 'Cualquiera puede bifurcarlo y mantenerlo — pertenece al movimiento.',
      'safety-tooling': 'Necesita salvaguardas contra el abuso incorporadas.',
    },
  },
  ar: {
    heading: 'بضعة أسئلة سريعة', sub: 'تُحدِّد الخطة بدقّة — أجب عمّا يناسبك وتجاوز الباقي.',
    reflectHeading: 'المشكلة الحقيقية التي أسمعها', reflectIntro: 'يبدو أنك تبني شيئاً حيث:', skip: 'تخطٍّ',
    q: {
      'q-privacy-who': { prompt: 'مَن الذي يجب ألا يستطيع أبداً معرفة هوية المشاركين؟', opts: { public: 'عامة الناس', platform: 'أي منصّة أو شركة', authorities: 'السلطات / أصحاب النفوذ', pseudonymous: 'يكفي اسم مستعار يختارونه' } },
      'q-payments-flow': { prompt: 'عندما تتحرّك الأموال، إلى أين يجب أن تذهب؟', opts: { direct: 'مباشرة إلى الناس، دون وسيط', org: 'عبر منظّمتنا أولاً' } },
      'q-storage-survive': { prompt: 'لو تعطّلت خوادمك، ما الذي يجب أن يبقى؟', opts: { 'must-survive': 'يجب أن تبقى البيانات رغم أي خادم', 'on-device': 'يمكن أن تعيش على جهاز كل شخص' } },
      'q-identity-proof': { prompt: 'كيف ينبغي للناس إثبات هويتهم؟', opts: { 'own-keys': 'يملكون مفاتيحهم الخاصة', pseudonymous: 'اسم مستعار يتحكّمون به' } },
      'q-community-own': { prompt: 'مَن الذي ينبغي أن يستطيع إبقاء هذا قيد التشغيل؟', opts: { forkable: 'أي شخص في الحركة يمكنه نسخه وتشغيله', unsure: 'لست متأكداً بعد' } },
    },
    c: {
      'anonymity-first': 'يجب ألا تُكشف الهويات أبداً — إخفاء الهوية أولاً.',
      'pseudonymous': 'يتصرّف الناس باسم مستعار يتحكّمون به، لا باسمهم الحقيقي.',
      'no-platform-visibility': 'لا يمكن لأي منصّة أو شركة معرفة المشاركين.',
      'self-sovereign-identity': 'يملك الناس مفاتيحهم الخاصة — حساباتهم مِلكهم حقاً.',
      'direct-payment': 'تصل الأموال إلى الناس مباشرة، دون وسيط يقتطع حصّة.',
      'org-custody': 'تمرّ الأموال عبر منظّمتك أولاً.',
      'durable-data': 'يجب أن تبقى البيانات رغم أي خادم منفرد.',
      'local-first': 'يمكن أن تعيش البيانات على جهاز كل شخص.',
      'community-owned': 'يمكن لأي شخص نسخه وإبقاؤه يعمل — إنه مِلك الحركة.',
      'safety-tooling': 'يحتاج إلى وسائل حماية من إساءة الاستخدام مدمجة.',
    },
  },
};

export const ADV: Record<Lang, { worksWith: string; conflict: string; metaOrigin: string; dormant: string; abandoned: string; providerPicker: string; unread: string }> = {
  en: { worksWith: 'Works with', conflict: 'Two tools here do the same job — you usually need only one:', metaOrigin: 'Built by Meta — admitted only because it’s permissively licensed and routes no data to them.', dormant: 'Looks dormant — check it’s still maintained before depending on it.', abandoned: 'Looks abandoned — prefer an active alternative if you can.', providerPicker: 'Has a model-provider picker — lock it to permitted providers (never Meta, OpenAI or xAI).', unread: 'We could not read everything this tool needs. Check it yourself before you rely on it.' },
  es: { worksWith: 'Funciona con', conflict: 'Dos herramientas aquí hacen lo mismo — normalmente solo necesitas una:', metaOrigin: 'Hecha por Meta — admitida solo porque tiene licencia permisiva y no le envía datos.', dormant: 'Parece inactiva — comprueba que siga mantenida antes de depender de ella.', abandoned: 'Parece abandonada — prefiere una alternativa activa si puedes.', providerPicker: 'Tiene un selector de proveedor de modelo — bloquéalo a proveedores permitidos (nunca Meta, OpenAI ni xAI).', unread: 'No pudimos leer todo lo que necesita esta herramienta. Revísala por tu cuenta antes de depender de ella.' },
  ar: { worksWith: 'يعمل مع', conflict: 'أداتان هنا تؤدّيان الوظيفة نفسها — عادةً تحتاج واحدة فقط:', metaOrigin: 'من صنع Meta — قُبِلت فقط لأنها بترخيص متساهل ولا تُرسل أي بيانات إليها.', dormant: 'تبدو خاملة — تأكّد من أنها ما زالت مُصانة قبل الاعتماد عليها.', abandoned: 'تبدو مهجورة — يُفضَّل بديل نشط إن أمكن.', providerPicker: 'تحتوي على مُحدِّد مزوّد نماذج — اقفله على المزوّدين المسموح بهم (أبداً Meta أو OpenAI أو xAI).', unread: 'لم نتمكن من قراءة كل ما تحتاجه هذه الأداة. افحصها بنفسك قبل الاعتماد عليها.' },
};
