// Vérificateur d'offre : compare le texte d'une offre d'emploi à une table de compétences.
// Fonctions pures, sans accès au réseau ni au stockage : le texte ne quitte jamais la page.
//
// have: true  → compétence présente sur ce site, avec le lien vers la preuve (page + ancre).
// have: false → technologie courante que je ne revendique pas ; « note » nuance si besoin.
// Les motifs sont insensibles à la casse, sauf ceux de « exact » (Go, JS, TS…).

const p = (page, hash) => ({ page, hash });
const SKILLS_PROOF = p('', 'competences');
const TRANSPORT = p('', 'etude-transport');
const RELAY = (hash) => p('relay/', hash);
const GEO = (hash) => p('go-event-orders/', hash);
const OPSIGHT = (hash) => p('opsight/', hash);

export const SKILLS = [
  { id: 'go', label: 'Go', exact: ['Go', 'GO'], words: ['golang'], have: true, proof: TRANSPORT },
  { id: 'javascript', label: 'JavaScript', exact: ['JS'], words: ['javascript'], have: true, proof: SKILLS_PROOF },
  { id: 'typescript', label: 'TypeScript', exact: ['TS'], words: ['typescript'], have: true, proof: SKILLS_PROOF },
  { id: 'python', label: 'Python', words: ['python'], have: true, proof: p('', 'projets') },
  { id: 'sql', label: 'SQL', words: ['sql'], have: true, proof: TRANSPORT },
  { id: 'microservices', label: 'Microservices', words: ['microservices?', 'micro-services?'], have: true, proof: TRANSPORT },
  { id: 'rest', label: 'API REST', exact: ['REST', 'RESTful'], words: ['api rest', 'rest apis?'], have: true, proof: RELAY('architecture') },
  { id: 'grpc', label: 'gRPC', words: ['grpc', 'protobuf', 'protocol buffers'], have: true, proof: RELAY('architecture') },
  { id: 'graphql', label: 'GraphQL', words: ['graphql'], have: true, proof: SKILLS_PROOF },
  { id: 'webhooks', label: 'Webhooks', words: ['webhooks?'], have: true, proof: TRANSPORT },
  { id: 'node', label: 'Node.js', exact: ['Node'], words: ['node\\.?js'], have: true, proof: SKILLS_PROOF },
  { id: 'fastapi', label: 'FastAPI', words: ['fastapi'], have: true, proof: p('', 'projets') },
  { id: 'postgresql', label: 'PostgreSQL', words: ['postgresql', 'postgres'], have: true, proof: GEO('flux') },
  { id: 'mongodb', label: 'MongoDB', words: ['mongodb', 'mongo'], have: true, proof: p('', 'parcours') },
  { id: 'redis', label: 'Redis', words: ['redis'], have: true, proof: TRANSPORT },
  { id: 'dynamodb', label: 'DynamoDB', words: ['dynamodb', 'dynamo'], have: true, proof: RELAY('dynamodb') },
  { id: 'kafka', label: 'Kafka', words: ['kafka', 'redpanda'], have: true, proof: GEO('flux') },
  { id: 'sqs', label: 'SQS', words: ['sqs'], have: true, proof: RELAY('architecture') },
  { id: 'events', label: { fr: 'Architecture événementielle', en: 'Event-driven architecture' }, words: ['event[- ]driven', 'événementiel(?:le)?s?', 'evenementiel(?:le)?s?', 'outbox'], have: true, proof: GEO('decisions') },
  { id: 'hexagonal', label: { fr: 'Architecture hexagonale', en: 'Hexagonal architecture' }, words: ['hexagonale?', 'ports and adapters', 'clean architecture'], have: true, proof: RELAY('hexagonal') },
  { id: 'kubernetes', label: 'Kubernetes', words: ['kubernetes', 'k8s', 'k3s'], have: true, proof: TRANSPORT },
  { id: 'helm', label: 'Helm', words: ['helm', 'kustomize'], have: true, proof: GEO('infra') },
  { id: 'docker', label: 'Docker', words: ['docker', 'conteneurs?', 'containers?', 'conteneurisation', 'containerization'], have: true, proof: SKILLS_PROOF },
  { id: 'terraform', label: 'Terraform', exact: ['IaC'], words: ['terraform', 'infrastructure as code', 'infra as code'], have: true, proof: RELAY('infra') },
  { id: 'linux', label: 'Linux', words: ['linux'], have: true, proof: SKILLS_PROOF },
  { id: 'cicd', label: 'CI/CD', words: ['ci ?/ ?cd', 'ci-cd', 'github actions', 'intégration continue', 'continuous integration', 'déploiement continu', 'continuous delivery', 'continuous deployment', 'pipelines?'], have: true, proof: GEO('infra') },
  { id: 'aws', label: 'AWS', words: ['aws', 'amazon web services'], have: true, proof: RELAY('choix'), note: { fr: 'services AWS utilisés dans relay sur émulateurs', en: 'AWS services used in relay on emulators' } },
  { id: 'lambda', label: 'AWS Lambda', words: ['lambda', 'serverless'], have: true, proof: RELAY('hexagonal') },
  { id: 'observability', label: { fr: 'Observabilité', en: 'Observability' }, words: ['observabilité', 'observability', 'monitoring', 'alerting', 'prometheus', 'grafana', 'loki'], have: true, proof: TRANSPORT },
  { id: 'opentelemetry', label: 'OpenTelemetry', words: ['opentelemetry', 'otel', 'tracing', 'jaeger'], have: true, proof: p('', 'projets') },
  { id: 'incidents', label: { fr: 'Incidents en production, astreinte', en: 'Production incidents, on-call' }, words: ['astreintes?', 'on[- ]call', 'incidents?', 'post[- ]?mortems?', 'sre'], have: true, proof: p('', 'incident-499') },
  { id: 'resilience', label: { fr: 'Résilience (circuit breaker, retries)', en: 'Resilience (circuit breaker, retries)' }, words: ['circuit breakers?', 'résilience', 'resilience', 'retries', 'rate limit(?:ing|er)?s?', 'chaos'], have: true, proof: RELAY('resilience') },
  { id: 'security', label: { fr: 'Sécurité (scans, OWASP, JWT)', en: 'Security (scans, OWASP, JWT)' }, words: ['devsecops', 'owasp', 'jwt', 'trivy', 'govulncheck', 'sécurité applicative', 'application security'], have: true, proof: SKILLS_PROOF },
  { id: 'oidc', label: 'OIDC / OAuth 2.0', words: ['oidc', 'openid connect', 'oauth ?2?(?:\\.0)?', 'keycloak', 'sso'], have: true, proof: RELAY('architecture') },
  { id: 'stripe', label: { fr: 'Paiement (Stripe)', en: 'Payments (Stripe)' }, words: ['stripe', 'paiements?', 'payments?'], have: true, proof: TRANSPORT },
  { id: 'react', label: 'React', exact: ['React', 'ReactJS'], words: ['react\\.?js'], have: true, proof: p('', 'projets') },
  { id: 'next', label: 'Next.js', words: ['next\\.?js'], have: true, proof: TRANSPORT },
  { id: 'git', label: 'Git', words: ['git'], have: true, proof: SKILLS_PROOF },
  { id: 'mcp', label: 'MCP (Model Context Protocol)', exact: ['MCP'], words: ['model context protocol', 'serveurs? mcp', 'mcp servers?'], have: true, proof: OPSIGHT('architecture') },
  { id: 'rag', label: { fr: 'RAG (recherche hybride, embeddings)', en: 'RAG (hybrid search, embeddings)' }, exact: ['RAG'], words: ['retrieval[- ]augmented(?: generation)?', 'embeddings?', 'bm25', 'recherche (?:sémantique|vectorielle|hybride)', '(?:semantic|vector|hybrid) search'], have: true, proof: OPSIGHT('recherche'), note: { fr: 'recherche et citations mesurées dans opsight ; la rédaction par un LLM n’a jamais été appelée contre l’API réelle', en: 'search and citations measured in opsight; the LLM-written answer was never called against the real API' } },
  { id: 'llmeval', label: { fr: 'Évaluation de systèmes LLM (jeu de test, garde-fous)', en: 'LLM system evaluation (test set, guardrails)' }, words: ['évaluations? (?:de|des) (?:llm|modèles)', '(?:llm|model) evaluations?', 'evals?', 'garde-fous', 'guardrails?', 'prompt injection', 'injection de prompt'], have: true, proof: OPSIGHT('resultats'), note: { fr: 'recherche, garde-fous et scénarios de panne mesurés dans opsight, avec un assistant scripté et non un modèle', en: 'search, guardrails and failure scenarios measured in opsight, with a scripted assistant, not a model' } },
  { id: 'english', label: { fr: 'Anglais', en: 'English' }, words: ['anglais', 'english'], have: true, proof: p('', 'parcours') },

  { id: 'gitlab', label: 'GitLab CI', words: ['gitlab(?: ?ci)?'], have: false, note: { fr: 'pipeline écrit pour relay et validé en local, jamais exécuté sur GitLab', en: 'pipeline written for relay and validated locally, never run on GitLab' } },
  { id: 'gcp', label: 'Google Cloud', words: ['gcp', 'google cloud', 'gke'], have: false, note: { fr: 'seulement Pub/Sub, sur émulateur, dans relay', en: 'only Pub/Sub, on an emulator, in relay' } },
  { id: 'llm', label: { fr: 'LLM, IA générative', en: 'LLMs, generative AI' }, exact: ['LLM', 'LLMs', 'IA', 'AI', 'ML'], words: ['machine learning', 'genai', 'pytorch', 'tensorflow'], have: false, note: { fr: 'des appels LLM avec repli sont codés dans relay et opsight, jamais exécutés contre l’API réelle', en: 'LLM calls with a fallback are coded in relay and opsight, never run against the real API' } },
  { id: 'java', label: 'Java', words: ['java', 'spring(?: boot)?', 'jvm'], have: false },
  { id: 'kotlin', label: 'Kotlin', words: ['kotlin'], have: false },
  { id: 'scala', label: 'Scala', words: ['scala'], have: false },
  { id: 'csharp', label: 'C# / .NET', words: ['c#', '\\.net', 'dotnet'], have: false },
  { id: 'php', label: 'PHP', words: ['php', 'symfony', 'laravel'], have: false },
  { id: 'ruby', label: 'Ruby', words: ['ruby', 'rails'], have: false },
  { id: 'rust', label: 'Rust', words: ['rust'], have: false },
  { id: 'cpp', label: 'C / C++', words: ['c\\+\\+'], have: false },
  { id: 'angular', label: 'Angular', words: ['angular'], have: false },
  { id: 'vue', label: 'Vue.js', exact: ['VueJS', 'Vue 3'], words: ['vue\\.?js', 'nuxt'], have: false },
  { id: 'azure', label: 'Azure', words: ['azure', 'aks'], have: false },
  { id: 'ansible', label: 'Ansible', words: ['ansible', 'puppet'], have: false },
  { id: 'jenkins', label: 'Jenkins', words: ['jenkins'], have: false },
  { id: 'argocd', label: 'Argo CD / GitOps', words: ['argo ?cd', 'argo', 'flux ?cd', 'gitops'], have: false },
  { id: 'mesh', label: 'Service mesh', words: ['istio', 'linkerd', 'service mesh'], have: false },
  { id: 'datadog', label: 'Datadog', words: ['datadog', 'new relic', 'splunk', 'dynatrace'], have: false },
  { id: 'elastic', label: 'Elasticsearch', words: ['elasticsearch', 'elastic', 'elk', 'opensearch'], have: false },
  { id: 'rabbitmq', label: 'RabbitMQ', words: ['rabbitmq', 'nats'], have: false },
  { id: 'mysql', label: 'MySQL', words: ['mysql', 'mariadb', 'oracle', 'sql server'], have: false },
  { id: 'cassandra', label: 'Cassandra', words: ['cassandra', 'scylla'], have: false },
  { id: 'bigdata', label: { fr: 'Données massives (Spark, Airflow)', en: 'Big data (Spark, Airflow)' }, words: ['spark', 'airflow', 'snowflake', 'databricks', 'hadoop', 'dbt'], have: false },
  { id: 'pulumi', label: 'Pulumi', words: ['pulumi', 'cloudformation', 'cdk'], have: false },
  { id: 'openshift', label: 'OpenShift', words: ['openshift', 'nomad'], have: false },
  { id: 'mobile', label: { fr: 'Mobile natif', en: 'Native mobile' }, words: ['swift', 'ios', 'android', 'flutter', 'react native'], have: false },
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Limites de mot maison : « \b » ne convient ni à « C# » ni aux lettres accentuées.
const bounded = (alternatives, flags) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_#+])`, flags);

const MATCHERS = SKILLS.map((s) => ({
  skill: s,
  loose: s.words?.length ? bounded(s.words, 'iu') : null,
  exact: s.exact?.length ? bounded(s.exact.map(escape), 'u') : null,
}));

/** Compétences reconnues dans le texte, séparées entre celles du profil et les autres. */
export function analyse(text) {
  const source = String(text ?? '').normalize('NFC');
  const found = MATCHERS.filter((m) => (m.loose && m.loose.test(source)) || (m.exact && m.exact.test(source))).map((m) => m.skill);
  return { matched: found.filter((s) => s.have), missing: found.filter((s) => !s.have) };
}

export const labelOf = (skill, lang) => (typeof skill.label === 'string' ? skill.label : skill.label[lang]);
