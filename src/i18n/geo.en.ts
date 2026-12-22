// go-event-orders case study (English). Everything comes from the public repository:
// README, ARCHITECTURE.md, docs/adr, code, Terraform and CI. It holds no measured figure.
const REPO = 'https://github.com/Oualid-coder/go-event-orders';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export default {
  alt: { fr: 'go-event-orders/', en: 'en/go-event-orders/' },
  meta: {
    title: 'go-event-orders — case study · Oualid Najah',
    description:
      'Case study of an event-driven order system in Go and Kafka: transactional outbox, idempotent consumers, retries, dead-letter queue, Terraform, Helm and CI.',
  },
  navLabel: 'Case study sections',
  back: 'All case studies',
  kicker: 'Personal project · public repository',
  title: 'go-event-orders',
  subtitle: 'Event-driven orders · Go · Kafka',
  lead: 'A user buys a paid option for a classified ad. Three Go services carry the order from “pending” to “activated” through events only.',
  note: 'Personal demonstration project. Everything below comes from the public repository: README, ARCHITECTURE.md, ADRs, code, Terraform and CI. The payment provider (PSP) is simulated.',
  tags: ['Go', 'Kafka (Redpanda)', 'PostgreSQL', 'OpenTelemetry', 'Helm', 'Kustomize', 'Terraform', 'testcontainers'],
  links: [
    { label: 'View the GitHub repository', href: REPO },
    { label: 'Read the README', href: `${REPO}#readme` },
    { label: 'The 7 ADRs', href: `${REPO}/tree/main/docs/adr` },
  ],
  sections: [
    {
      id: 'flux',
      nav: 'Flow',
      title: 'The event flow',
      intro:
        'Three services, one PostgreSQL database each, no synchronous call between them. Each topic carries one event type and every message is keyed by `order_id`.',
      blocks: [
        {
          kind: 'arch',
          id: 'flow',
          pinned: 'order',
          title: 'Services, databases and topics',
          arch: {
            hint: 'Hover over or select a component to see its role and its dependencies.',
            linksLabel: 'Connected to:',
            figureLabel: 'Interactive diagram of the event flow between the three services',
            listLabel: 'Read all roles as text',
            tiers: [
              { id: 'edge', label: 'Entry' },
              { id: 'services', label: 'Go services' },
              { id: 'data', label: 'PostgreSQL databases' },
              { id: 'topics', label: 'Kafka topics' },
            ],
            nodes: [
              { id: 'client', tier: 'edge', label: 'Client', tech: 'HTTP', role: 'Creates an order with POST /orders and an Idempotency-Key header, then follows its status with GET /orders/{id}.', links: ['order'] },
              { id: 'order', tier: 'services', label: 'order-service', tech: 'HTTP API · consumer', role: 'Owns the orders and the idempotency keys. Publishes order.created; consumes payment.succeeded, payment.failed and option.activated to move the status forward.', links: ['ordersdb', 'created', 'succeeded', 'failed', 'activated', 'dlq'] },
              { id: 'payment', tier: 'services', label: 'payment-service', tech: 'consumer · simulated PSP', role: 'Consumes order.created, calls the simulated payment provider and publishes payment.succeeded or payment.failed.', links: ['paymentsdb', 'created', 'succeeded', 'failed', 'dlq'] },
              { id: 'activation', tier: 'services', label: 'activation-service', tech: 'consumer', role: 'Consumes payment.succeeded, activates the option on the listing and publishes option.activated.', links: ['activationsdb', 'succeeded', 'activated', 'dlq'] },
              { id: 'ordersdb', tier: 'data', label: 'orders', tech: 'own database + role', role: 'Tables orders, idempotency_keys, outbox and processed_events. Only order-service can connect to it.', links: [] },
              { id: 'paymentsdb', tier: 'data', label: 'payments', tech: 'own database + role', role: 'Tables payments, outbox and processed_events. Only payment-service can connect to it.', links: [] },
              { id: 'activationsdb', tier: 'data', label: 'activations', tech: 'own database + role', role: 'Tables listing_options, outbox and processed_events. Only activation-service can connect to it.', links: [] },
              { id: 'created', tier: 'topics', label: 'order.created', tech: 'key = order_id', role: 'Published by the outbox relay of order-service, consumed by payment-service.', links: [] },
              { id: 'succeeded', tier: 'topics', label: 'payment.succeeded', tech: 'key = order_id', role: 'Published by payment-service. Consumed by activation-service, and by order-service, which moves the order to “paid”.', links: [] },
              { id: 'failed', tier: 'topics', label: 'payment.failed', tech: 'key = order_id', role: 'Published by payment-service when the payment is declined. Consumed by order-service, which moves the order to “failed”. activation-service receives nothing.', links: [] },
              { id: 'activated', tier: 'topics', label: 'option.activated', tech: 'key = order_id', role: 'Published by activation-service, consumed by order-service, which moves the order to “activated”.', links: [] },
              { id: 'dlq', tier: 'topics', label: '<topic>.dlq', tech: 'dead-letter topic', role: 'Every topic has its dead-letter topic. A message that still fails after 5 attempts is published there unchanged, with headers describing the failure; the replay-dlq command sends it back to its source topic.', links: [] },
            ],
          },
        },
        {
          kind: 'flow',
          title: 'Nominal case, in order',
          steps: [
            { who: 'Client → order-service', title: 'POST /orders with an Idempotency-Key', text: 'One transaction writes the idempotency key, the order in the `pending` status and the `order.created` event in the outbox table. Response: 201 Created.' },
            { who: 'order-service → Kafka', title: 'The outbox relay publishes order.created', text: 'The relay reads unpublished rows in order, publishes them (`acks=all`, idempotent producer) and marks them published. Default polling interval: 250 ms.' },
            { who: 'payment-service', title: 'The payment is approved', text: 'Call to the simulated PSP, then one transaction: the `event_id` in the inbox, the payment, and `payment.succeeded` in the outbox.' },
            { who: 'order-service · activation-service', title: 'payment.succeeded has two consumers', text: 'order-service moves the order to `paid`. activation-service writes the listing option and `option.activated`, in the same transaction as its inbox.' },
            { who: 'order-service', title: 'option.activated: the order is activated', text: 'The order moves to `activated`, which GET /orders/{id} returns. The status only ever moves forward: across topics, no ordering is guaranteed.' },
          ],
        },
        {
          kind: 'flow',
          title: 'When it fails',
          steps: [
            { tone: 'bad', who: 'Business failure', title: 'The payment is declined', text: 'payment-service publishes `payment.failed` and order-service moves the order to `failed`. activation-service receives nothing: no activation. Compensation is explicit, it is an event.' },
            { tone: 'warn', who: 'Technical failure', title: 'The handler keeps failing', text: 'The message is retried in place, 5 attempts at most, with exponential backoff and jitter. It then goes to `<topic>.dlq` with the error, the attempt count and its origin. Only then is the offset committed: the partition is no longer blocked.' },
            { tone: 'ok', who: 'Replay', title: 'replay-dlq sends the message back', text: 'Once the cause is fixed, `make replay-dlq TOPIC=payment.succeeded` republishes the message to its source topic. Every consumer group sees it again; those that had processed it skip it through the inbox.' },
            { tone: 'warn', who: 'Crash', title: 'The service dies between the database write and the publish', text: 'The event is already in the outbox, committed with the business change: the relay publishes it on restart. Nothing is lost.' },
            { tone: 'ok', who: 'Duplicate', title: 'The same message arrives several times', text: 'The `event_id` is inserted into `processed_events` in the same transaction as the effect: a second delivery hits the primary key and the handler is not called again. The PSP call, outside the transaction, can be repeated: it receives the `order_id` as its idempotency key.' },
          ],
        },
      ],
    },
    {
      id: 'decisions',
      nav: 'Decisions',
      title: 'Decisions and their trade-offs',
      intro: 'The repository holds 7 ADRs (architecture decision records). Here are four of them, summarised; each links to the full text on GitHub.',
      blocks: [
        {
          kind: 'cards',
          title: 'Four ADRs, summarised',
          labels: ['Context', 'Decision', 'Trade-off'],
          items: [
            {
              id: 'adr-0001',
              tag: 'ADR 0001',
              title: 'Transactional outbox instead of dual writes',
              steps: [
                'Creating an order means storing it and publishing `order.created`. PostgreSQL and Kafka do not share a transaction: a crash between the two writes leaves an order nobody is told about, or a payment for an order that does not exist.',
                'Every service writes its outgoing events to an `outbox` table, in the same transaction as the business change. A relay publishes them to Kafka under a PostgreSQL advisory lock: a single replica relays at a time, in insertion order.',
                'Delivery is at-least-once: consumers must be idempotent. Publication lags the commit by up to one polling interval, and published rows are not purged. Alternative not chosen: change data capture (Debezium), which adds a Kafka Connect cluster to operate.',
              ],
              link: { label: 'Read ADR 0001', href: blob('docs/adr/0001-transactional-outbox.md') },
            },
            {
              id: 'adr-0002',
              tag: 'ADR 0002',
              title: 'At-least-once delivery with idempotent consumers',
              steps: [
                'Committing the offset before processing loses a message on a crash: an order paid but never activated. Committing after redelivers it: an option activated twice. “Exactly-once delivery” does not exist across a broker and a database.',
                'Offsets are committed after a record is handled or dead-lettered. Every handler goes through an inbox: the `event_id` is inserted into `processed_events` in the same transaction as the effect. Tables also carry a `UNIQUE (order_id)` constraint.',
                'One more insert per event and a table that grows. The guarantee covers what is inside the transaction: the PSP call is outside and can be repeated, hence the `order_id` passed as its idempotency key.',
              ],
              link: { label: 'Read ADR 0002', href: blob('docs/adr/0002-idempotent-consumers.md') },
            },
            {
              id: 'adr-0005',
              tag: 'ADR 0005',
              title: 'One database per service',
              steps: [
                'Three services need storage. They can share one schema, use one schema each in a shared database, or own one database each.',
                'Each service owns its database (`orders`, `payments`, `activations`), its role and its migrations. Locally the three databases live on a single PostgreSQL instance; the init script revokes cross-database access.',
                'No join and no transaction across services: consistency is eventual, and the data needed downstream travels in events (`payment.succeeded` carries `listing_id` and `option_type`). The `outbox` and `processed_events` tables exist in every database.',
              ],
              link: { label: 'Read ADR 0005', href: blob('docs/adr/0005-database-per-service.md') },
            },
            {
              id: 'adr-0006',
              tag: 'ADR 0006',
              title: 'In-place retries with backoff, then a dead-letter topic',
              steps: [
                'A handler can fail for a transient reason (database restart, lock timeout) or a permanent one (malformed message, bug). Retrying forever blocks the partition behind one message; skipping it silently loses data.',
                '5 attempts in place with exponential backoff and jitter, then a publish to `<topic>.dlq` with headers describing the failure. Failures that cannot succeed skip the retries. If the dead-letter publish itself fails, the consumer stops without committing the offset.',
                'Per-key ordering is preserved, at the cost of head-of-line blocking: a poison message delays its partition by the sum of the backoffs. Alternative not chosen: retry topics, which do not block but give up ordering.',
              ],
              link: { label: 'Read ADR 0006', href: blob('docs/adr/0006-blocking-retries-then-dlq.md') },
            },
          ],
        },
      ],
    },
    {
      id: 'infra',
      nav: 'Infrastructure',
      title: 'Infrastructure and CI',
      intro: 'Three tools, three scopes: Terraform creates the stateful dependencies, Helm (or Kustomize) deploys the services, CI checks everything on every push.',
      blocks: [
        {
          kind: 'arch',
          id: 'infra',
          pinned: 'ci-tf',
          title: 'Who creates what, who checks what',
          arch: {
            hint: 'Hover over or select an item to see its role.',
            linksLabel: 'Connected to:',
            figureLabel: 'Interactive infrastructure diagram: Terraform, Helm and CI',
            listLabel: 'Read all roles as text',
            tiers: [
              { id: 'tf', label: 'Terraform' },
              { id: 'services', label: 'Helm · Kustomize' },
              { id: 'ci', label: 'GitHub Actions CI' },
            ],
            nodes: [
              { id: 'net', tier: 'tf', label: 'Private network', tech: 'Docker provider', role: 'A dedicated Docker network that both containers are attached to.', links: [] },
              { id: 'pg', tier: 'tf', label: 'PostgreSQL', tech: 'container + volume', role: 'One database and one role per service, data on a named volume. The superuser password is generated by Terraform and lives only in the local state. Port published on 127.0.0.1 only.', links: ['net'] },
              { id: 'rp', tier: 'tf', label: 'Redpanda', tech: 'container', role: 'Kafka-compatible broker. Port published on 127.0.0.1 only.', links: ['net'] },
              { id: 'dep', tier: 'services', label: '3 services', tech: 'Deployments', role: 'order-service, payment-service and activation-service: non-root pods, read-only root filesystem, all capabilities dropped, liveness / readiness / startup probes, resource requests and limits.', links: [] },
              { id: 'np', tier: 'services', label: 'NetworkPolicies', tech: 'default deny', role: 'Default deny: the chart holds four NetworkPolicies.', links: [] },
              { id: 'cfg', tier: 'services', label: 'ConfigMap · Secrets', tech: 'examples', role: 'Kafka and PostgreSQL are deliberately not part of the manifests: they are platform components, referenced by address and by Secret. The Secrets shipped are examples with placeholder values.', links: [] },
              { id: 'ci-lint', tier: 'ci', label: 'golangci-lint', tech: 'lint', role: 'Static analysis with a strict configuration.', links: [] },
              { id: 'ci-test', tier: 'ci', label: 'Unit tests', tech: '-race', role: 'Unit tests with the race detector.', links: [] },
              { id: 'ci-int', tier: 'ci', label: 'Integration tests', tech: 'testcontainers', role: 'Integration and end-to-end tests against real PostgreSQL and Redpanda containers.', links: [] },
              { id: 'ci-vuln', tier: 'ci', label: 'govulncheck', tech: 'dependencies', role: 'Looks for known vulnerabilities in the code and its dependencies.', links: [] },
              { id: 'ci-img', tier: 'ci', label: 'Images + Trivy', tech: 'scan', role: 'Builds the images, then scans them; the job fails on a HIGH or CRITICAL vulnerability.', links: ['dep'] },
              { id: 'ci-k8s', tier: 'ci', label: 'helm lint · kubeconform', tech: 'manifests', role: 'Validates the Helm chart and the Kubernetes manifests.', links: ['dep', 'np', 'cfg'] },
              { id: 'ci-tf', tier: 'ci', label: 'terraform fmt · validate', tech: 'no apply', role: 'Checks the formatting and validity of the Terraform code on every push. CI never applies anything.', links: ['net', 'pg', 'rp'] },
            ],
          },
        },
        {
          kind: 'prose',
          title: 'plan, apply, state in two lines',
          paragraphs: [
            '`make tf-plan` shows what would be created and saves that plan; `make tf-apply` applies exactly that plan and returns once both containers are healthy; `make tf-destroy` deletes everything, including the PostgreSQL volume.',
            'The state is Terraform’s memory: the list of what it created. Here it is a local file ignored by git, because it contains the generated password; a shared environment would use a remote backend with locking and encryption.',
          ],
        },
      ],
    },
    {
      id: 'preuves',
      nav: 'Proofs',
      title: 'Figures and proofs',
      intro:
        'The repository publishes no performance measurement, so there is none here. What it holds is tests that prove each guarantee, run with the race detector.',
      blocks: [
        {
          kind: 'facts',
          items: [
            { value: '3', label: 'Go services, one database each' },
            { value: '4', label: 'topics, each with its dead-letter topic' },
            { value: '7', label: 'ADRs in the repository' },
            { value: '7', label: 'CI jobs on every push' },
          ],
        },
        {
          kind: 'table',
          title: 'One guarantee, one test',
          label: 'Guarantees and the tests that prove them',
          head: ['What is claimed', 'Test'],
          linkHead: 'Code',
          rows: [
            { cells: ['The same message replayed 3 times: a single activation', '`TestSameMessageReplayedThreeTimesActivatesOnce`'], href: blob('internal/activation/activation_integration_test.go'), linkLabel: 'View the test' },
            { cells: ['The same Idempotency-Key twice: one order, the same response', '`TestSameIdempotencyKeyCreatesOneOrderAndReturnsSameResponse`'], href: blob('internal/order/order_integration_test.go'), linkLabel: 'View the test' },
            { cells: ['Declined payment: order “failed”, no activation', '`TestDeclinedPaymentFailsOrderWithoutActivation`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'View the test' },
            { cells: ['Poison message: dead-lettered after N attempts, then replayed', '`TestPoisonMessageIsDeadLetteredThenReplayed`'], href: blob('internal/kafka/kafka_integration_test.go'), linkLabel: 'View the test' },
            { cells: ['Crash between the database write and the publish: the outbox republishes, nothing is lost', '`TestOutboxRepublishesAfterCrashBetweenCommitAndPublish`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'View the test' },
            { cells: ['End to end: POST /orders through to “activated”, in a single trace', '`TestOrderIsPaidThenActivated`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'View the test' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Limits, as written in the README',
          items: [
            'Published outbox rows are not purged: the purge job is not implemented.',
            'Idempotency keys are global and never expire; with authentication they would be scoped per user and given a lifetime.',
            'Ordering holds within a topic only. Across topics there is none, so the status of an order only ever moves forward.',
            '“Exactly-once” holds for the effect in the database. An external call, the PSP, can be repeated.',
            'A poison message delays its partition for the duration of its retries.',
          ],
        },
        {
          kind: 'links',
          title: 'Going further',
          items: [
            { label: 'GitHub repository', href: REPO },
            { label: 'ARCHITECTURE.md', href: blob('ARCHITECTURE.md') },
            { label: 'Terraform code', href: `${REPO}/tree/main/terraform` },
            { label: 'CI workflow', href: blob('.github/workflows/ci.yml') },
          ],
        },
      ],
    },
  ],
};
