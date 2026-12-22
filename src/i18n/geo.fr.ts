// Étude de cas go-event-orders (français). Tout vient du dépôt public :
// README, ARCHITECTURE.md, docs/adr, code, Terraform et CI. Aucun chiffre mesuré n'y figure.
import { typo } from './typo';

const REPO = 'https://github.com/Oualid-coder/go-event-orders';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export default typo({
  alt: { fr: 'go-event-orders/', en: 'en/go-event-orders/' },
  meta: {
    title: 'go-event-orders — étude de cas · Oualid Najah',
    description:
      'Étude de cas d’un système de commandes piloté par événements en Go et Kafka : outbox transactionnelle, consommateurs idempotents, rejeux, file d’erreurs, Terraform, Helm et CI.',
  },
  navLabel: 'Sections de l’étude de cas',
  back: 'Toutes les études de cas',
  kicker: 'Projet personnel · dépôt public',
  title: 'go-event-orders',
  subtitle: 'Commandes pilotées par événements · Go · Kafka',
  lead: 'Un utilisateur achète une option payante pour une petite annonce. Trois services Go font passer la commande de « pending » à « activated », uniquement par événements.',
  note: 'Projet personnel de démonstration. Tout ce qui suit vient du dépôt public : README, ARCHITECTURE.md, ADR, code, Terraform et CI. Le prestataire de paiement (PSP) est simulé.',
  tags: ['Go', 'Kafka (Redpanda)', 'PostgreSQL', 'OpenTelemetry', 'Helm', 'Kustomize', 'Terraform', 'testcontainers'],
  links: [
    { label: 'Voir le dépôt GitHub', href: REPO },
    { label: 'Lire le README', href: `${REPO}#readme` },
    { label: 'Les 7 ADR', href: `${REPO}/tree/main/docs/adr` },
  ],
  sections: [
    {
      id: 'flux',
      nav: 'Flux',
      title: 'Le flux d’événements',
      intro:
        'Trois services, une base PostgreSQL chacun, aucun appel synchrone entre eux. Chaque topic porte un seul type d’événement et chaque message a pour clé l’`order_id`.',
      blocks: [
        {
          kind: 'arch',
          id: 'flow',
          pinned: 'order',
          title: 'Services, bases et topics',
          arch: {
            hint: 'Survolez ou sélectionnez un composant pour voir son rôle et ses dépendances.',
            linksLabel: 'Relié à :',
            figureLabel: 'Schéma interactif du flux d’événements entre les trois services',
            listLabel: 'Lire tous les rôles en texte',
            tiers: [
              { id: 'edge', label: 'Entrée' },
              { id: 'services', label: 'Services Go' },
              { id: 'data', label: 'Bases PostgreSQL' },
              { id: 'topics', label: 'Topics Kafka' },
            ],
            nodes: [
              { id: 'client', tier: 'edge', label: 'Client', tech: 'HTTP', role: 'Crée une commande avec POST /orders et un en-tête Idempotency-Key, puis suit son statut avec GET /orders/{id}.', links: ['order'] },
              { id: 'order', tier: 'services', label: 'order-service', tech: 'API HTTP · consommateur', role: 'Possède les commandes et les clés d’idempotence. Publie order.created ; consomme payment.succeeded, payment.failed et option.activated pour faire avancer le statut.', links: ['ordersdb', 'created', 'succeeded', 'failed', 'activated', 'dlq'] },
              { id: 'payment', tier: 'services', label: 'payment-service', tech: 'consommateur · PSP simulé', role: 'Consomme order.created, appelle le prestataire de paiement simulé et publie payment.succeeded ou payment.failed.', links: ['paymentsdb', 'created', 'succeeded', 'failed', 'dlq'] },
              { id: 'activation', tier: 'services', label: 'activation-service', tech: 'consommateur', role: 'Consomme payment.succeeded, active l’option de l’annonce et publie option.activated.', links: ['activationsdb', 'succeeded', 'activated', 'dlq'] },
              { id: 'ordersdb', tier: 'data', label: 'orders', tech: 'base + rôle dédiés', role: 'Tables orders, idempotency_keys, outbox et processed_events. Seul order-service peut s’y connecter.', links: [] },
              { id: 'paymentsdb', tier: 'data', label: 'payments', tech: 'base + rôle dédiés', role: 'Tables payments, outbox et processed_events. Seul payment-service peut s’y connecter.', links: [] },
              { id: 'activationsdb', tier: 'data', label: 'activations', tech: 'base + rôle dédiés', role: 'Tables listing_options, outbox et processed_events. Seul activation-service peut s’y connecter.', links: [] },
              { id: 'created', tier: 'topics', label: 'order.created', tech: 'clé = order_id', role: 'Publié par le relais outbox de order-service, consommé par payment-service.', links: [] },
              { id: 'succeeded', tier: 'topics', label: 'payment.succeeded', tech: 'clé = order_id', role: 'Publié par payment-service. Consommé par activation-service, et par order-service qui passe la commande à « paid ».', links: [] },
              { id: 'failed', tier: 'topics', label: 'payment.failed', tech: 'clé = order_id', role: 'Publié par payment-service quand le paiement est refusé. Consommé par order-service, qui passe la commande à « failed ». activation-service ne reçoit rien.', links: [] },
              { id: 'activated', tier: 'topics', label: 'option.activated', tech: 'clé = order_id', role: 'Publié par activation-service, consommé par order-service qui passe la commande à « activated ».', links: [] },
              { id: 'dlq', tier: 'topics', label: '<topic>.dlq', tech: 'file d’erreurs', role: 'Chaque topic a sa file d’erreurs. Un message qui échoue encore après 5 tentatives y est publié tel quel, avec des en-têtes décrivant l’échec ; la commande replay-dlq le renvoie vers son topic d’origine.', links: [] },
            ],
          },
        },
        {
          kind: 'flow',
          title: 'Cas nominal, dans l’ordre',
          steps: [
            { who: 'Client → order-service', title: 'POST /orders avec Idempotency-Key', text: 'Une seule transaction écrit la clé d’idempotence, la commande au statut `pending` et l’événement `order.created` dans la table outbox. Réponse : 201 Created.' },
            { who: 'order-service → Kafka', title: 'Le relais outbox publie order.created', text: 'Le relais lit les lignes non publiées dans l’ordre, les publie (`acks=all`, producteur idempotent) puis les marque publiées. Intervalle de scrutation par défaut : 250 ms.' },
            { who: 'payment-service', title: 'Le paiement est accepté', text: 'Appel du PSP simulé, puis une seule transaction : l’`event_id` dans l’inbox, le paiement, et `payment.succeeded` dans l’outbox.' },
            { who: 'order-service · activation-service', title: 'payment.succeeded a deux consommateurs', text: 'order-service passe la commande à `paid`. activation-service écrit l’option de l’annonce et `option.activated`, dans la même transaction que son inbox.' },
            { who: 'order-service', title: 'option.activated : la commande est activée', text: 'La commande passe à `activated`, ce que renvoie GET /orders/{id}. Le statut ne fait qu’avancer : entre deux topics, aucun ordre n’est garanti.' },
          ],
        },
        {
          kind: 'flow',
          title: 'Quand ça échoue',
          steps: [
            { tone: 'bad', who: 'Échec métier', title: 'Le paiement est refusé', text: 'payment-service publie `payment.failed` et order-service passe la commande à `failed`. activation-service ne reçoit rien : aucune activation. La compensation est explicite, c’est un événement.' },
            { tone: 'warn', who: 'Échec technique', title: 'Le handler échoue à répétition', text: 'Le message est rejoué sur place, 5 tentatives au plus, avec backoff exponentiel et jitter. Il part ensuite dans `<topic>.dlq` avec l’erreur, le nombre de tentatives et son origine. L’offset est alors validé : la partition n’est plus bloquée.' },
            { tone: 'ok', who: 'Rejeu', title: 'replay-dlq renvoie le message', text: 'La cause corrigée, `make replay-dlq TOPIC=payment.succeeded` republie le message sur son topic d’origine. Tous les groupes de consommateurs le revoient ; ceux qui l’avaient déjà traité l’ignorent grâce à l’inbox.' },
            { tone: 'warn', who: 'Crash', title: 'Le service meurt entre l’écriture en base et la publication', text: 'L’événement est déjà dans l’outbox, validé avec le changement métier : le relais le publie au redémarrage. Rien n’est perdu.' },
            { tone: 'ok', who: 'Doublon', title: 'Le même message arrive plusieurs fois', text: 'L’`event_id` est inséré dans `processed_events` dans la même transaction que l’effet : une seconde livraison bute sur la clé primaire et le handler n’est pas rappelé. L’appel au PSP, hors transaction, peut être répété : il reçoit l’`order_id` comme clé d’idempotence.' },
          ],
        },
      ],
    },
    {
      id: 'decisions',
      nav: 'Décisions',
      title: 'Les décisions et leurs compromis',
      intro: 'Le dépôt contient 7 ADR (architecture decision records). En voici quatre, résumés ; chacun renvoie au texte complet sur GitHub.',
      blocks: [
        {
          kind: 'cards',
          title: 'Quatre ADR résumés',
          labels: ['Contexte', 'Décision', 'Compromis'],
          items: [
            {
              id: 'adr-0001',
              tag: 'ADR 0001',
              title: 'Outbox transactionnelle plutôt que double écriture',
              steps: [
                'Créer une commande, c’est l’enregistrer et publier `order.created`. PostgreSQL et Kafka ne partagent pas de transaction : un crash entre les deux écritures laisse une commande dont personne n’est informé, ou un paiement pour une commande qui n’existe pas.',
                'Chaque service écrit ses événements sortants dans une table `outbox`, dans la même transaction que le changement métier. Un relais les publie vers Kafka sous un verrou consultatif PostgreSQL : une seule instance relaie à la fois, dans l’ordre d’insertion.',
                'Livraison au moins une fois : les consommateurs doivent être idempotents. La publication suit le commit d’au plus un intervalle de scrutation, et les lignes publiées ne sont pas purgées. Alternative écartée : la capture de changements (Debezium), qui ajoute un cluster Kafka Connect à exploiter.',
              ],
              link: { label: 'Lire l’ADR 0001', href: blob('docs/adr/0001-transactional-outbox.md') },
            },
            {
              id: 'adr-0002',
              tag: 'ADR 0002',
              title: 'Livraison au moins une fois, consommateurs idempotents',
              steps: [
                'Valider l’offset avant le traitement perd un message en cas de crash : une commande payée, jamais activée. Le valider après le fait relivrer : une option activée deux fois. La livraison « exactement une fois » n’existe pas entre un broker et une base.',
                'Les offsets sont validés après le traitement ou la mise en file d’erreurs. Chaque handler passe par une inbox : l’`event_id` est inséré dans `processed_events` dans la même transaction que l’effet. Les tables portent en plus une contrainte `UNIQUE (order_id)`.',
                'Une insertion de plus par événement et une table qui grossit. La garantie couvre ce qui est dans la transaction : l’appel au PSP est en dehors et peut être répété, d’où l’`order_id` passé comme clé d’idempotence.',
              ],
              link: { label: 'Lire l’ADR 0002', href: blob('docs/adr/0002-idempotent-consumers.md') },
            },
            {
              id: 'adr-0005',
              tag: 'ADR 0005',
              title: 'Une base de données par service',
              steps: [
                'Trois services ont besoin de stockage. Ils peuvent partager un schéma, avoir un schéma chacun dans une base commune, ou posséder une base chacun.',
                'Chaque service possède sa base (`orders`, `payments`, `activations`), son rôle et ses migrations. En local, les trois bases vivent sur une seule instance PostgreSQL ; le script d’initialisation révoque les accès croisés.',
                'Ni jointure ni transaction entre services : la cohérence est à terme, et les données utiles en aval voyagent dans les événements (`payment.succeeded` porte `listing_id` et `option_type`). Les tables `outbox` et `processed_events` existent dans chaque base.',
              ],
              link: { label: 'Lire l’ADR 0005', href: blob('docs/adr/0005-database-per-service.md') },
            },
            {
              id: 'adr-0006',
              tag: 'ADR 0006',
              title: 'Rejeux sur place avec backoff, puis file d’erreurs',
              steps: [
                'Un handler peut échouer pour une raison passagère (redémarrage de la base, délai de verrou) ou définitive (message malformé, bug). Rejouer sans fin bloque la partition derrière un seul message ; l’ignorer en silence perd des données.',
                '5 tentatives sur place avec backoff exponentiel et jitter, puis publication dans `<topic>.dlq` avec des en-têtes décrivant l’échec. Les erreurs sans issue sautent les rejeux. Si la publication en file d’erreurs échoue elle-même, le consommateur s’arrête sans valider l’offset.',
                'L’ordre par clé est préservé, au prix d’un blocage en tête de file : un message empoisonné retarde sa partition de la somme des backoffs. Alternative écartée : des topics de rejeu, non bloquants mais qui abandonnent l’ordre.',
              ],
              link: { label: 'Lire l’ADR 0006', href: blob('docs/adr/0006-blocking-retries-then-dlq.md') },
            },
          ],
        },
      ],
    },
    {
      id: 'infra',
      nav: 'Infrastructure',
      title: 'Infrastructure et CI',
      intro: 'Trois outils, trois périmètres : Terraform crée les dépendances à état, Helm (ou Kustomize) déploie les services, la CI vérifie le tout à chaque push.',
      blocks: [
        {
          kind: 'arch',
          id: 'infra',
          pinned: 'ci-tf',
          title: 'Qui crée quoi, qui vérifie quoi',
          arch: {
            hint: 'Survolez ou sélectionnez un élément pour voir son rôle.',
            linksLabel: 'Relié à :',
            figureLabel: 'Schéma interactif de l’infrastructure : Terraform, Helm et CI',
            listLabel: 'Lire tous les rôles en texte',
            tiers: [
              { id: 'tf', label: 'Terraform' },
              { id: 'services', label: 'Helm · Kustomize' },
              { id: 'ci', label: 'CI GitHub Actions' },
            ],
            nodes: [
              { id: 'net', tier: 'tf', label: 'Réseau privé', tech: 'provider Docker', role: 'Réseau Docker dédié, auquel les deux conteneurs sont rattachés.', links: [] },
              { id: 'pg', tier: 'tf', label: 'PostgreSQL', tech: 'conteneur + volume', role: 'Une base et un rôle par service, données sur un volume nommé. Le mot de passe du super-utilisateur est généré par Terraform et ne vit que dans l’état local. Port publié sur 127.0.0.1 uniquement.', links: ['net'] },
              { id: 'rp', tier: 'tf', label: 'Redpanda', tech: 'conteneur', role: 'Broker compatible Kafka. Port publié sur 127.0.0.1 uniquement.', links: ['net'] },
              { id: 'dep', tier: 'services', label: '3 services', tech: 'Deployments', role: 'order-service, payment-service et activation-service : pods non-root, système de fichiers racine en lecture seule, capacités retirées, sondes liveness / readiness / startup, requêtes et limites de ressources.', links: [] },
              { id: 'np', tier: 'services', label: 'NetworkPolicies', tech: 'refus par défaut', role: 'Refus par défaut : le chart contient quatre NetworkPolicies.', links: [] },
              { id: 'cfg', tier: 'services', label: 'ConfigMap · Secrets', tech: 'exemples', role: 'Kafka et PostgreSQL ne font volontairement pas partie des manifestes : ce sont des composants de plateforme, référencés par adresse et par Secret. Les Secrets fournis sont des exemples à valeurs fictives.', links: [] },
              { id: 'ci-lint', tier: 'ci', label: 'golangci-lint', tech: 'lint', role: 'Analyse statique avec une configuration stricte.', links: [] },
              { id: 'ci-test', tier: 'ci', label: 'Tests unitaires', tech: '-race', role: 'Tests unitaires avec le détecteur d’accès concurrents.', links: [] },
              { id: 'ci-int', tier: 'ci', label: 'Tests d’intégration', tech: 'testcontainers', role: 'Tests d’intégration et de bout en bout contre de vrais conteneurs PostgreSQL et Redpanda.', links: [] },
              { id: 'ci-vuln', tier: 'ci', label: 'govulncheck', tech: 'dépendances', role: 'Recherche de vulnérabilités connues dans le code et ses dépendances.', links: [] },
              { id: 'ci-img', tier: 'ci', label: 'Images + Trivy', tech: 'scan', role: 'Construit les images puis les scanne ; le job échoue sur une vulnérabilité HIGH ou CRITICAL.', links: ['dep'] },
              { id: 'ci-k8s', tier: 'ci', label: 'helm lint · kubeconform', tech: 'manifestes', role: 'Valide le chart Helm et les manifestes Kubernetes.', links: ['dep', 'np', 'cfg'] },
              { id: 'ci-tf', tier: 'ci', label: 'terraform fmt · validate', tech: 'sans apply', role: 'Vérifie le format et la validité du code Terraform à chaque push. La CI n’applique jamais rien.', links: ['net', 'pg', 'rp'] },
            ],
          },
        },
        {
          kind: 'prose',
          title: 'plan, apply, state en deux lignes',
          paragraphs: [
            '`make tf-plan` montre ce qui serait créé et enregistre ce plan ; `make tf-apply` applique exactement ce plan et ne rend la main qu’une fois les deux conteneurs sains ; `make tf-destroy` supprime tout, volume PostgreSQL compris.',
            'L’état (state) est la mémoire de Terraform : la liste de ce qu’il a créé. Ici c’est un fichier local ignoré par git, parce qu’il contient le mot de passe généré ; un environnement partagé utiliserait un backend distant, avec verrou et chiffrement.',
          ],
        },
      ],
    },
    {
      id: 'preuves',
      nav: 'Preuves',
      title: 'Chiffres et preuves',
      intro:
        'Le dépôt ne publie aucune mesure de performance : il n’y en a donc pas ici. Ce qu’il contient, ce sont des tests qui prouvent chaque garantie, lancés avec le détecteur d’accès concurrents.',
      blocks: [
        {
          kind: 'facts',
          items: [
            { value: '3', label: 'services Go, une base chacun' },
            { value: '4', label: 'topics, chacun avec sa file d’erreurs' },
            { value: '7', label: 'ADR dans le dépôt' },
            { value: '7', label: 'jobs de CI à chaque push' },
          ],
        },
        {
          kind: 'table',
          title: 'Une garantie, un test',
          label: 'Garanties et tests qui les prouvent',
          head: ['Ce qui est affirmé', 'Test'],
          linkHead: 'Code',
          rows: [
            { cells: ['Le même message rejoué 3 fois : une seule activation', '`TestSameMessageReplayedThreeTimesActivatesOnce`'], href: blob('internal/activation/activation_integration_test.go'), linkLabel: 'Voir le test' },
            { cells: ['La même Idempotency-Key deux fois : une seule commande, la même réponse', '`TestSameIdempotencyKeyCreatesOneOrderAndReturnsSameResponse`'], href: blob('internal/order/order_integration_test.go'), linkLabel: 'Voir le test' },
            { cells: ['Paiement refusé : commande « failed », aucune activation', '`TestDeclinedPaymentFailsOrderWithoutActivation`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'Voir le test' },
            { cells: ['Message empoisonné : file d’erreurs après N tentatives, puis rejeu', '`TestPoisonMessageIsDeadLetteredThenReplayed`'], href: blob('internal/kafka/kafka_integration_test.go'), linkLabel: 'Voir le test' },
            { cells: ['Crash entre l’écriture en base et la publication : l’outbox republie, rien n’est perdu', '`TestOutboxRepublishesAfterCrashBetweenCommitAndPublish`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'Voir le test' },
            { cells: ['De bout en bout : POST /orders jusqu’à « activated », en une seule trace', '`TestOrderIsPaidThenActivated`'], href: blob('test/e2e/e2e_test.go'), linkLabel: 'Voir le test' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Limites, écrites dans le README',
          items: [
            'Les lignes publiées de l’outbox ne sont pas purgées : la tâche de purge n’est pas implémentée.',
            'Les clés d’idempotence sont globales et n’expirent pas ; avec une authentification, elles seraient liées à l’utilisateur et auraient une durée de vie.',
            'L’ordre ne tient qu’à l’intérieur d’un topic. Entre deux topics il n’y en a pas : le statut d’une commande ne fait donc qu’avancer.',
            'Le « exactement une fois » vaut pour l’effet en base. Un appel externe, le PSP, peut être répété.',
            'Un message empoisonné retarde sa partition pendant la durée de ses rejeux.',
          ],
        },
        {
          kind: 'links',
          title: 'Aller plus loin',
          items: [
            { label: 'Dépôt GitHub', href: REPO },
            { label: 'ARCHITECTURE.md', href: blob('ARCHITECTURE.md') },
            { label: 'Code Terraform', href: `${REPO}/tree/main/terraform` },
            { label: 'Workflow de CI', href: blob('.github/workflows/ci.yml') },
          ],
        },
      ],
    },
  ],
});
