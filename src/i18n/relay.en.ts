// relay case study (English). Everything comes from the public repository; the resilience
// figures are those of the `make chaos` output reproduced in its README, not rounded.
const REPO = 'https://github.com/Oualid-coder/relay';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export default {
  alt: { fr: 'relay/', en: 'en/relay/' },
  meta: {
    title: 'relay — case study · Oualid Najah',
    description:
      'Case study of a multi-channel OTP delivery and verification platform in Go: hexagonal architecture, DynamoDB, SQS or Pub/Sub, Lambda, circuit breakers, OIDC, Terraform.',
  },
  navLabel: 'Case study sections',
  back: 'All case studies',
  kicker: 'Personal demonstration project · public repository',
  title: 'relay',
  subtitle: 'Multi-channel OTP codes · Go · DynamoDB · SQS',
  lead: 'A platform that sends and verifies one-time codes: the API answers at once, a worker delivers the code by SMS, WhatsApp or email, and no code is lost or sent twice.',
  note: 'Personal demonstration project. It has only ever run on a development machine, against emulators, with simulated delivery providers. Every figure on this page comes from an actual run, reproduced in the README of the repository.',
  tags: ['Go', 'gRPC', 'DynamoDB', 'SQS', 'Pub/Sub', 'AWS Lambda', 'Terraform', 'Keycloak (OIDC)', 'Prometheus'],
  links: [
    { label: 'View the GitHub repository', href: REPO },
    { label: 'Read the README', href: `${REPO}#readme` },
  ],
  sections: [
    {
      id: 'probleme',
      nav: 'Problem',
      title: 'The problem',
      intro: 'Sending a login code looks simple, until it has to be reliable.',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'The API must answer at once, even when a provider is slow: delivery is therefore asynchronous.',
            'A queue delivers messages at least once, yet a user must never receive two codes for one request.',
            'A 6-digit code is a weak secret (a million values): unreadable from the database, short-lived, single use, with a capped number of guesses.',
            'Several API and worker instances run at the same time: every rule has to hold under concurrency.',
            'Every code sent costs money: the API must know who is calling, cap each caller and refuse traffic that looks like fraud (SMS pumping).',
          ],
        },
      ],
    },
    {
      id: 'architecture',
      nav: 'Architecture',
      title: 'Architecture',
      intro: 'From the client to the delivery provider: authentication, checks, storage, queue, worker, then fallback between channels.',
      blocks: [
        {
          kind: 'arch',
          id: 'relay',
          pinned: 'api',
          arch: {
            hint: 'Hover over or select a component to see its role and its dependencies.',
            linksLabel: 'Connected to:',
            figureLabel: 'Interactive architecture diagram of relay',
            listLabel: 'Read all roles as text',
            tiers: [
              { id: 'edge', label: 'Entry' },
              { id: 'services', label: 'API' },
              { id: 'controls', label: 'Checks' },
              { id: 'data', label: 'Data and queue' },
              { id: 'workers', label: 'Delivery' },
              { id: 'providers', label: 'Providers' },
            ],
            nodes: [
              { id: 'client', tier: 'edge', label: 'Client', tech: 'OAuth 2.0 token', role: 'A client application. It gets an access token from the identity provider (client_credentials) and sends it on every call.', links: ['keycloak', 'api'] },
              { id: 'keycloak', tier: 'edge', label: 'Keycloak', tech: 'OIDC · test realm', role: 'Local identity provider, with a test realm imported at startup: five confidential clients. It runs in development mode.', links: [] },
              { id: 'api', tier: 'services', label: 'API', tech: 'gRPC + REST', role: 'One protobuf contract, exposed as gRPC and REST. Every token is validated; the client identity comes from the token, not from the request body. The API only stores and publishes: it never waits for the delivery.', links: ['keycloak', 'ratelimit', 'fraud', 'dynamo', 'queue'] },
              { id: 'ratelimit', tier: 'controls', label: 'Rate limiter', tech: 'token buckets', role: 'One bucket per client (burst of 60, 5 per second) and one per phone number (burst of 3, one more every 20 s), stored in DynamoDB. A rejection returns HTTP 429. If the limiter is unavailable, it rejects.', links: ['dynamo'] },
              { id: 'fraud', tier: 'controls', label: 'Fraud score', tech: 'heuristics · optional LLM', role: 'Before anything is stored or sent: risky prefix, burst towards neighbouring numbers, abnormal volume. The decision is allow, challenge or block. An LLM can give a second opinion on suspicious requests, falling back to the heuristics on any error.', links: [] },
              { id: 'dynamo', tier: 'data', label: 'DynamoDB', tech: 'single table · TTL', role: 'The OTPs, the history of delivery attempts and the rate-limiter buckets. Only an HMAC of the code is stored. Every concurrency rule is a conditional write.', links: [] },
              { id: 'queue', tier: 'data', label: 'Queue', tech: 'SQS or Pub/Sub', role: 'Delivery queue, at least once. The backend is chosen by configuration, without touching the core of the application.', links: [] },
              { id: 'worker', tier: 'workers', label: 'Worker', tech: 'binary', role: 'Claims the delivery with a conditional write, sends the code, records the attempt, marks the OTP as sent, and only then deletes the message.', links: ['queue', 'dynamo', 'sms', 'whatsapp', 'email'] },
              { id: 'lambda', tier: 'workers', label: 'Lambda', tech: 'triggered by SQS', role: 'The same use case, packaged as a Lambda function. It reports failures message by message (partial batch failures): only those return to the queue.', links: ['queue', 'dynamo', 'sms', 'whatsapp', 'email'] },
              { id: 'sms', tier: 'providers', label: 'SMS', tech: 'circuit breaker', role: 'Preferred channel by default. Simulated provider, with controllable faults. 3 calls at most, backoff and jitter; the breaker opens after 5 consecutive failures.', links: [] },
              { id: 'whatsapp', tier: 'providers', label: 'WhatsApp', tech: 'circuit breaker', role: 'Fallback channel when SMS is exhausted or its breaker is open. Simulated provider.', links: [] },
              { id: 'email', tier: 'providers', label: 'Email', tech: 'circuit breaker', role: 'Last channel of the sms → whatsapp → email chain. Simulated provider.', links: [] },
            ],
          },
        },
      ],
    },
    {
      id: 'parcours',
      nav: 'Journey',
      title: 'The journey of a code',
      intro: 'Two calls: the send, which ends in a worker, then the verification.',
      blocks: [
        {
          kind: 'flow',
          title: 'Send',
          steps: [
            { who: 'Client → API', title: 'Authentication', text: 'The access token is validated: signature, issuer, audience, expiry. Without a valid token, the answer is 401.' },
            { who: 'SendOTP', title: 'Validation and limits', text: 'The number is validated as E.164, then a token is taken from the client’s bucket and from the number’s bucket.' },
            { who: 'SendOTP', title: 'Fraud score', text: 'The request is allowed, challenged (400) or blocked (403), before anything is stored or sent.' },
            { who: 'SendOTP → DynamoDB', title: 'Code and storage', text: 'A 6-digit code is drawn from `crypto/rand`. Only `HMAC-SHA256(key, request_id || code)` is stored, with a 10-minute expiry, by a write that fails if the id already exists.' },
            { who: 'SendOTP → queue', title: 'Publish and answer', text: 'A delivery message is published and the `request_id` is returned to the client. The API does not wait for the delivery.' },
            { who: 'Worker', title: 'Claiming the delivery', text: 'The status moves from `queued` to `sending` under a condition, with a 30-second lease. A duplicate message finds the OTP already sent or already claimed. If the worker dies, the lease expires and another one takes over.' },
            { tone: 'ok', who: 'Worker → provider', title: 'Send, then delete the message', text: 'Retries, circuit breaker, channel fallback if needed. The attempt is recorded, the OTP marked as sent, and the message is deleted only after that success.' },
          ],
        },
        {
          kind: 'flow',
          title: 'Verify',
          steps: [
            { who: 'VerifyOTP → DynamoDB', title: 'Read', text: 'Strongly consistent read of the OTP. Expiry is checked by the code: TTL deletion is asynchronous and is not relied upon. Another client’s OTP is treated as unknown.' },
            { who: 'VerifyOTP', title: 'The attempt is counted before the comparison', text: 'A conditional increment, `attempts < 5`, consumes one attempt. Fifty parallel guesses therefore get exactly five comparisons; the opposite order would let a burst bypass the limit.' },
            { who: 'VerifyOTP', title: 'Constant-time comparison', text: 'The HMAC of the received code is compared with the stored one using `hmac.Equal`.' },
            { tone: 'ok', who: 'VerifyOTP → DynamoDB', title: 'Single use', text: 'A second conditional write, `used = false`, flags the code as used. The answer is `ok`, `expired`, `invalid` or `too_many_attempts`: an unknown, already used or wrong code always returns `invalid`.' },
          ],
        },
      ],
    },
    {
      id: 'hexagonal',
      nav: 'Hexagonal',
      title: 'Hexagonal architecture, simply',
      intro: 'The core (the rules and the three use cases) knows neither AWS nor Google Cloud. It talks to interfaces, the ports; each technology is an adapter plugged into a port.',
      blocks: [
        {
          kind: 'pairs',
          items: [
            { title: 'The same core on AWS or on GCP', text: 'The queue is a port. `QUEUE_BACKEND=sqs` plugs in the SQS adapter, `QUEUE_BACKEND=pubsub` the Pub/Sub one. Moving from one to the other took one more adapter, and not a line in the use cases.' },
            { title: 'The same worker as a binary or as a Lambda', text: 'Delivery is a use case. The binary calls it from a consumer loop; the Lambda function calls it from an SQS event. The inbound adapter changes, the use case does not.' },
            { title: 'A domain with no dependency', text: 'The domain imports the standard library only. The use cases depend on eight ports: store, queue, channel sender, rate limiter, fraud scorer, clock, code generator and id generator.' },
            { title: 'Tests without a network', text: 'Unit tests run the real use cases against in-memory implementations of the ports, with no mocking library, concurrency cases included. Adapters are tested separately, against the emulators.' },
          ],
        },
        {
          kind: 'note',
          text: 'Stated limit: only the queue is multi-cloud. The store is DynamoDB in every configuration.',
        },
      ],
    },
    {
      id: 'dynamodb',
      nav: 'DynamoDB',
      title: 'The DynamoDB model',
      intro: 'The table was designed from the access patterns, not from the entities. Everything is addressed by request id: no scan, no secondary index.',
      blocks: [
        {
          kind: 'table',
          title: 'Access patterns first',
          label: 'The ten access patterns of the table',
          head: ['Access pattern', 'Used by', 'Operation'],
          rows: [
            { cells: ['Create an OTP, failing if the id exists', '`SendOTP`', '`PutItem` + `attribute_not_exists(pk)`'] },
            { cells: ['Read an OTP by request id', '`VerifyOTP`, `DeliverOTP`', 'strongly consistent `GetItem`'] },
            { cells: ['Consume one verification attempt, at most 5', '`VerifyOTP`', '`UpdateItem` + `attempts < :max`'] },
            { cells: ['Mark an OTP as used, once', '`VerifyOTP`', '`UpdateItem` + `used = false`'] },
            { cells: ['Claim a delivery for one worker', '`DeliverOTP`', '`UpdateItem` + `status = queued` or lease expired'] },
            { cells: ['Record the delivery outcome', '`DeliverOTP`', '`UpdateItem`'] },
            { cells: ['Append an attempt to the history', '`DeliverOTP`', '`PutItem`'] },
            { cells: ['List the attempts of a request, in order', 'support, debugging', '`Query` on `pk` + `begins_with(sk, "ATTEMPT#")`'] },
            { cells: ['Forget everything after expiry', 'privacy, cost', 'TTL'] },
            { cells: ['Take a token from a client’s or a number’s bucket', '`SendOTP` (rate limiter)', '`GetItem` then `PutItem` conditioned on “unchanged since read”'] },
          ],
        },
        {
          kind: 'table',
          title: 'Then the keys',
          label: 'Keys of the single table',
          head: ['Item', 'Partition key', 'Sort key'],
          rows: [
            { cells: ['OTP', '`OTP#<request_id>`', '`META`'] },
            { cells: ['Delivery attempt', '`OTP#<request_id>`', '`ATTEMPT#<unix_nanos>`'] },
            { cells: ['Rate-limiter bucket', '`RL#<scope>#<id>`', '`BUCKET`'] },
          ],
        },
        {
          kind: 'pairs',
          items: [
            { title: 'Partition key', text: 'Request ids are random UUIDs: load spreads evenly and no partition gets hot.' },
            { title: 'Sort key', text: 'It groups an OTP and its history in one item collection. Listing the attempts is a single `Query`, already in chronological order thanks to the timestamp.' },
            { title: 'TTL', text: 'The `ttl` attribute holds the expiry; DynamoDB deletes expired items on its own. That deletion can lag: the use cases check the expiry themselves.' },
            { title: 'Conditional writes instead of locks', text: 'Counting an attempt, flagging a code as used, claiming a delivery: each is a single `UpdateItem` with a condition. The rule holds with any number of instances.' },
          ],
        },
      ],
    },
    {
      id: 'resilience',
      nav: 'Resilience',
      title: 'Resilience, measured',
      intro: 'Providers fail. The worker is built so that a failure costs latency, never a lost code or a duplicated one.',
      blocks: [
        {
          kind: 'facts',
          title: 'One run of make chaos',
          items: [
            { value: '1,000', label: 'codes delivered out of 1,000 accepted requests' },
            { value: '0', label: 'codes lost' },
            { value: '0', label: 'codes delivered twice' },
            { value: '16.0 s', label: 'of SMS provider outage' },
            { value: '508', label: 'deliveries rerouted from SMS to WhatsApp' },
            { value: '507', label: 'calls short-circuited by the SMS breaker' },
            { value: '28', label: 'retries, for 29 failed calls out of 1,029' },
            { value: '122 ms', label: 'p95 latency from request to delivery' },
          ],
          note: 'Scenario: 1,000 codes at 25 per second for 5 authenticated clients, preferred channel SMS, SMS provider down from request 301 to request 700, 2% baseline errors. Latencies: p50 36 ms, p95 122 ms, p99 175 ms, maximum 331 ms. 492 codes went by SMS, 508 by WhatsApp, 0 by email. This is a single run, on a development machine, with simulated providers: it shows the mechanisms working, not production capacity.',
        },
        {
          kind: 'chart',
          title: 'The same run, as a chart',
          groups: [
            {
              title: '1,000 codes delivered, by channel',
              stacked: true,
              items: [
                { label: 'SMS', value: 492, display: '492', tone: 'accent' },
                { label: 'WhatsApp', value: 508, display: '508', tone: 'amber' },
                { label: 'Email', value: 0, display: '0', tone: 'muted' },
                { label: 'Lost', value: 0, display: '0', tone: 'red' },
                { label: 'Delivered twice', value: 0, display: '0', tone: 'red' },
              ],
            },
            {
              title: 'Timeline of the send phase (40.0 s)',
              stacked: true,
              items: [
                { label: 'SMS available', value: 12.0, display: '0 → 12.0 s', tone: 'green' },
                { label: 'SMS provider down', value: 16.1, display: '12.0 → 28.1 s', tone: 'red' },
                { label: 'SMS restored', value: 11.9, display: '28.1 → 40.0 s', tone: 'green' },
              ],
            },
            {
              title: 'Latency from request to delivery',
              items: [
                { label: 'p50', value: 36, display: '36 ms', tone: 'accent' },
                { label: 'p95', value: 122, display: '122 ms', tone: 'accent' },
                { label: 'p99', value: 175, display: '175 ms', tone: 'accent' },
                { label: 'max', value: 331, display: '331 ms', tone: 'amber' },
              ],
            },
          ],
        },
        {
          kind: 'flow',
          title: 'What happened during the outage',
          steps: [
            { tone: 'bad', who: 'SMS provider', title: 'The outage starts', text: 'Calls fail. Each message is retried, 3 calls at most per provider, with capped exponential backoff and jitter.' },
            { tone: 'warn', who: 'Circuit breaker', title: 'The breaker opens after 5 consecutive failures', text: 'The following calls no longer reach the failing provider: 507 calls short-circuited. After 10 seconds a probe is attempted; it fails and the breaker reopens, hence 2 openings.' },
            { tone: 'warn', who: 'Dispatcher', title: 'Fallback to WhatsApp', text: 'Channel exhausted or breaker open: the next channel takes over, in the order sms → whatsapp → email. 508 deliveries were rerouted; none needed email.' },
            { tone: 'ok', who: 'SMS provider', title: 'The provider comes back', text: 'The first successful probe closes the breaker and SMS traffic resumes. No message had to go back to the queue.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'The other safeguards',
          items: [
            'If every channel fails, the claim is released and the message stays in the queue until its visibility timeout expires.',
            'Graceful shutdown: the worker stops receiving, gives in-flight deliveries 10 seconds, then releases the remaining ones and makes their messages visible again at once.',
            'The rate limiter is distributed: an integration test fires 40 concurrent calls from 4 instances at a bucket of 5, and exactly 5 pass.',
            'Prometheus metrics and a Grafana dashboard: breaker state, fallbacks, retries, delivery latency, with four alert rules.',
          ],
        },
      ],
    },
    {
      id: 'infra',
      nav: 'Infra and quality',
      title: 'Infrastructure and quality',
      intro: 'The infrastructure is described in Terraform, the state is remote and locked, and two equivalent pipelines check every change.',
      blocks: [
        {
          kind: 'pairs',
          items: [
            { title: 'Terraform, locked remote state', text: 'Five modules (queue, table, worker role, Lambda, assembly) and two environments. The state lives in an S3 backend, with native `use_lockfile` locking: Terraform creates a `.tflock` file with a conditional write.' },
            { title: 'The lock, checked', text: 'Two `terraform apply` started 12 seconds apart on the same state: the second one is refused with “Error acquiring the state lock” and a `412 Precondition Failed`. The real output is in the README.' },
            { title: 'GitHub Actions and GitLab CI', text: 'The same stages in both: lint, tests, integration tests with the emulators, security, build, Terraform validation. The GitLab pipeline was validated locally (syntax and schema); it has never run on a GitLab instance.' },
            { title: 'Supply-chain security', text: 'govulncheck and a Trivy scan of the image block the pipeline. Versions pinned everywhere, third-party actions pinned to a commit. The runtime image holds only the static binaries and the certificates: no shell, no OS package.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Tests',
          items: [
            'Unit: domain rules and use cases against in-memory implementations, concurrency cases included (fifty parallel guesses, duplicated deliveries), under the race detector.',
            'Integration: DynamoDB and SQS adapters against the emulators, the Pub/Sub adapter against Google’s emulator, the Lambda function through the runtime emulator, a real token issued by Keycloak, and a full send, double delivery, verify flow.',
          ],
        },
      ],
    },
    {
      id: 'choix',
      nav: 'Choices and limits',
      title: 'Choices, trade-offs and limits',
      blocks: [
        {
          kind: 'pairs',
          title: 'Choices and trade-offs',
          items: [
            { title: 'Breakers live in memory', text: 'Each worker discovers an outage by itself, 5 failed calls each. That is the price for keeping a shared store off the hot path. The rate limiter, on the other hand, has to be global: it lives in DynamoDB.' },
            { title: 'The code travels in the message', text: 'The worker must know the code to send it, and the database only has an HMAC. The queue message is therefore the one place where the code exists in clear, for a few seconds: on a real account the queue must be encrypted and its access restricted.' },
            { title: 'An LLM as a second opinion only', text: 'It is consulted only for requests that are already suspicious, never receives the full number, has 3 seconds to answer and is not retried. On any deviation, the heuristic decision applies.' },
            { title: 'Emulators with no account', text: 'DynamoDB Local and ElasticMQ rather than an all-in-one emulator that now requires an account. The code only uses the official SDK: without the emulation variables, the same binaries talk to real AWS.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Known limits',
          items: [
            'The project has only run on a development machine, against emulators. The Terraform environment for a real AWS account is validated, never applied.',
            'Delivery providers are simulated: no real SMS, WhatsApp or email provider is integrated.',
            'Only the queue is multi-cloud; the store remains DynamoDB.',
            'The LLM fraud scorer was never called against the real API in this project: its fallbacks are tested, its judgement is not measured.',
            'The fraud history and the breakers live in memory, per instance.',
            '“challenge” is a response code, not a full proof-of-human flow.',
            'The Lambda emulator covers the function, not the queue trigger or scaling.',
          ],
        },
        {
          kind: 'links',
          title: 'Links',
          items: [
            { label: 'GitHub repository', href: REPO },
            { label: 'README', href: `${REPO}#readme` },
            { label: 'Terraform code', href: `${REPO}/tree/main/infra/terraform` },
            { label: 'Chaos test', href: blob('cmd/chaos/main.go') },
          ],
        },
      ],
    },
  ],
};
