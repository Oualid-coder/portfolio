// Étude de cas relay (français). Tout vient du dépôt public ; les chiffres de résilience
// sont ceux de la sortie `make chaos` reproduite dans son README, sans arrondi.
import { typo } from './typo';

const REPO = 'https://github.com/Oualid-coder/relay';
const blob = (path: string) => `${REPO}/blob/main/${path}`;

export default typo({
  alt: { fr: 'relay/', en: 'en/relay/' },
  meta: {
    title: 'relay — étude de cas · Oualid Najah',
    description:
      'Étude de cas d’une plateforme d’envoi et de vérification de codes OTP multi-canal en Go : architecture hexagonale, DynamoDB, SQS ou Pub/Sub, Lambda, circuit breaker, OIDC, Terraform.',
  },
  navLabel: 'Sections de l’étude de cas',
  back: 'Toutes les études de cas',
  kicker: 'Projet personnel de démonstration · dépôt public',
  title: 'relay',
  subtitle: 'Codes OTP multi-canal · Go · DynamoDB · SQS',
  lead: 'Une plateforme d’envoi et de vérification de codes à usage unique : l’API répond tout de suite, un worker livre le code par SMS, WhatsApp ou e-mail, et aucun code n’est perdu ni envoyé deux fois.',
  note: 'Projet personnel de démonstration. Il n’a tourné que sur un poste de développement, contre des émulateurs, avec des fournisseurs d’envoi simulés. Tous les chiffres de cette page viennent d’une exécution réelle, reproduite dans le README du dépôt.',
  tags: ['Go', 'gRPC', 'DynamoDB', 'SQS', 'Pub/Sub', 'AWS Lambda', 'Terraform', 'Keycloak (OIDC)', 'Prometheus'],
  links: [
    { label: 'Voir le dépôt GitHub', href: REPO },
    { label: 'Lire le README', href: `${REPO}#readme` },
  ],
  sections: [
    {
      id: 'probleme',
      nav: 'Problème',
      title: 'Le problème',
      intro: 'Envoyer un code de connexion paraît simple, jusqu’au moment où il faut que ce soit fiable.',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'L’API doit répondre tout de suite, même quand un fournisseur est lent : la livraison est donc asynchrone.',
            'Une file livre les messages au moins une fois, mais un utilisateur ne doit jamais recevoir deux codes pour une même demande.',
            'Un code à 6 chiffres est un secret faible (un million de valeurs) : illisible depuis la base, limité dans le temps, à usage unique, avec un nombre d’essais plafonné.',
            'Plusieurs instances de l’API et du worker tournent en même temps : chaque règle doit tenir sous concurrence.',
            'Chaque code envoyé coûte de l’argent : l’API doit savoir qui appelle, plafonner chaque appelant et refuser le trafic qui ressemble à de la fraude (SMS pumping).',
          ],
        },
      ],
    },
    {
      id: 'architecture',
      nav: 'Architecture',
      title: 'Architecture',
      intro: 'Du client jusqu’au fournisseur d’envoi : authentification, contrôles, stockage, file, worker, puis bascule entre canaux.',
      blocks: [
        {
          kind: 'arch',
          id: 'relay',
          pinned: 'api',
          arch: {
            hint: 'Survolez ou sélectionnez un composant pour voir son rôle et ses dépendances.',
            linksLabel: 'Relié à :',
            figureLabel: 'Schéma d’architecture interactif de relay',
            listLabel: 'Lire tous les rôles en texte',
            tiers: [
              { id: 'edge', label: 'Entrée' },
              { id: 'services', label: 'API' },
              { id: 'controls', label: 'Contrôles' },
              { id: 'data', label: 'Données et file' },
              { id: 'workers', label: 'Livraison' },
              { id: 'providers', label: 'Fournisseurs' },
            ],
            nodes: [
              { id: 'client', tier: 'edge', label: 'Client', tech: 'jeton OAuth 2.0', role: 'Une application cliente. Elle obtient un jeton d’accès auprès du fournisseur d’identité (client_credentials) et l’envoie à chaque appel.', links: ['keycloak', 'api'] },
              { id: 'keycloak', tier: 'edge', label: 'Keycloak', tech: 'OIDC · realm de test', role: 'Fournisseur d’identité local, avec un realm de test importé au démarrage : cinq clients confidentiels. Il tourne en mode développement.', links: [] },
              { id: 'api', tier: 'services', label: 'API', tech: 'gRPC + REST', role: 'Un seul contrat protobuf, exposé en gRPC et en REST. Chaque jeton est validé ; l’identité du client vient du jeton, pas du corps de la requête. L’API ne fait qu’enregistrer et publier : elle n’attend jamais la livraison.', links: ['keycloak', 'ratelimit', 'fraud', 'dynamo', 'queue'] },
              { id: 'ratelimit', tier: 'controls', label: 'Rate limiter', tech: 'seaux de jetons', role: 'Un seau par client (rafale de 60, 5 par seconde) et un par numéro de téléphone (rafale de 3, un de plus toutes les 20 s), stockés dans DynamoDB. Un refus renvoie HTTP 429. Si le limiteur est indisponible, il refuse.', links: ['dynamo'] },
              { id: 'fraud', tier: 'controls', label: 'Score de fraude', tech: 'heuristiques · LLM optionnel', role: 'Avant tout stockage ou envoi : préfixe à risque, rafale vers des numéros voisins, volume anormal. La décision est allow, challenge ou block. Un LLM peut donner un second avis sur les demandes suspectes, avec repli sur l’heuristique à la moindre erreur.', links: [] },
              { id: 'dynamo', tier: 'data', label: 'DynamoDB', tech: 'table unique · TTL', role: 'Les OTP, l’historique des tentatives de livraison et les seaux du rate limiter. Seul un HMAC du code est stocké. Toutes les règles de concurrence sont des écritures conditionnelles.', links: [] },
              { id: 'queue', tier: 'data', label: 'File', tech: 'SQS ou Pub/Sub', role: 'File de livraison, au moins une fois. Le backend se choisit par configuration, sans toucher au cœur de l’application.', links: [] },
              { id: 'worker', tier: 'workers', label: 'Worker', tech: 'binaire', role: 'Réclame la livraison par une écriture conditionnelle, envoie le code, enregistre la tentative, marque l’OTP envoyé, et seulement alors supprime le message.', links: ['queue', 'dynamo', 'sms', 'whatsapp', 'email'] },
              { id: 'lambda', tier: 'workers', label: 'Lambda', tech: 'déclenchée par SQS', role: 'Le même cas d’usage, emballé en fonction Lambda. Elle signale les échecs message par message (échecs partiels de lot) : seuls ceux-là reviennent dans la file.', links: ['queue', 'dynamo', 'sms', 'whatsapp', 'email'] },
              { id: 'sms', tier: 'providers', label: 'SMS', tech: 'circuit breaker', role: 'Canal préféré par défaut. Fournisseur simulé, avec des pannes pilotables. 3 appels au plus, backoff et jitter ; le breaker s’ouvre après 5 échecs consécutifs.', links: [] },
              { id: 'whatsapp', tier: 'providers', label: 'WhatsApp', tech: 'circuit breaker', role: 'Canal de bascule quand le SMS est épuisé ou que son breaker est ouvert. Fournisseur simulé.', links: [] },
              { id: 'email', tier: 'providers', label: 'E-mail', tech: 'circuit breaker', role: 'Dernier canal de la chaîne sms → whatsapp → email. Fournisseur simulé.', links: [] },
            ],
          },
        },
      ],
    },
    {
      id: 'parcours',
      nav: 'Parcours',
      title: 'Le parcours d’un code',
      intro: 'Deux appels : l’envoi, qui se termine dans un worker, puis la vérification.',
      blocks: [
        {
          kind: 'flow',
          title: 'Envoi',
          steps: [
            { who: 'Client → API', title: 'Authentification', text: 'Le jeton d’accès est validé : signature, émetteur, audience, expiration. Sans jeton valide, la réponse est 401.' },
            { who: 'SendOTP', title: 'Validation et limites', text: 'Le numéro est validé au format E.164, puis un jeton est pris dans le seau du client et dans celui du numéro.' },
            { who: 'SendOTP', title: 'Score de fraude', text: 'La demande est autorisée, mise au défi (400) ou bloquée (403), avant que quoi que ce soit ne soit stocké ou envoyé.' },
            { who: 'SendOTP → DynamoDB', title: 'Code et stockage', text: 'Un code à 6 chiffres est tiré de `crypto/rand`. Seul `HMAC-SHA256(clé, request_id || code)` est stocké, avec une expiration à 10 minutes, par une écriture qui échoue si l’identifiant existe déjà.' },
            { who: 'SendOTP → file', title: 'Publication et réponse', text: 'Un message de livraison est publié et le `request_id` est renvoyé au client. L’API n’attend pas la livraison.' },
            { who: 'Worker', title: 'Réclamation de la livraison', text: 'Le statut passe de `queued` à `sending` sous condition, avec un bail de 30 secondes. Un message en double trouve l’OTP déjà envoyé ou déjà réclamé. Si le worker meurt, le bail expire et un autre reprend.' },
            { tone: 'ok', who: 'Worker → fournisseur', title: 'Envoi, puis suppression du message', text: 'Rejeux, circuit breaker, bascule de canal si nécessaire. La tentative est enregistrée, l’OTP marqué envoyé, et le message n’est supprimé qu’après ce succès.' },
          ],
        },
        {
          kind: 'flow',
          title: 'Vérification',
          steps: [
            { who: 'VerifyOTP → DynamoDB', title: 'Lecture', text: 'Lecture fortement cohérente de l’OTP. L’expiration est vérifiée par le code : la suppression par TTL est asynchrone, on ne compte pas dessus. L’OTP d’un autre client est traité comme inconnu.' },
            { who: 'VerifyOTP', title: 'L’essai est compté avant la comparaison', text: 'Un incrément conditionnel `attempts < 5` consomme un essai. Cinquante essais en parallèle donnent donc exactement cinq comparaisons ; l’ordre inverse laisserait une rafale contourner la limite.' },
            { who: 'VerifyOTP', title: 'Comparaison en temps constant', text: 'Le HMAC du code reçu est comparé à celui stocké avec `hmac.Equal`.' },
            { tone: 'ok', who: 'VerifyOTP → DynamoDB', title: 'Usage unique', text: 'Une seconde écriture conditionnelle, `used = false`, marque le code utilisé. La réponse est `ok`, `expired`, `invalid` ou `too_many_attempts` : un code inconnu, déjà utilisé ou faux renvoie toujours `invalid`.' },
          ],
        },
      ],
    },
    {
      id: 'hexagonal',
      nav: 'Hexagonal',
      title: 'L’architecture hexagonale, simplement',
      intro: 'Le cœur (les règles et les trois cas d’usage) ne connaît ni AWS ni Google Cloud. Il parle à des interfaces, les ports ; chaque technologie est un adaptateur branché sur un port.',
      blocks: [
        {
          kind: 'pairs',
          items: [
            { title: 'Le même cœur sur AWS ou sur GCP', text: 'La file est un port. `QUEUE_BACKEND=sqs` branche l’adaptateur SQS, `QUEUE_BACKEND=pubsub` celui de Pub/Sub. Passer de l’un à l’autre a demandé un adaptateur de plus, pas une ligne dans les cas d’usage.' },
            { title: 'Le même worker en binaire ou en Lambda', text: 'La livraison est un cas d’usage. Le binaire l’appelle depuis une boucle de consommation ; la fonction Lambda l’appelle depuis un événement SQS. L’adaptateur d’entrée change, le cas d’usage non.' },
            { title: 'Un domaine sans dépendance', text: 'Le domaine n’importe que la bibliothèque standard. Les cas d’usage dépendent de huit ports : stockage, file, canal d’envoi, rate limiter, score de fraude, horloge, générateur de code et générateur d’identifiant.' },
            { title: 'Des tests sans réseau', text: 'Les tests unitaires lancent les vrais cas d’usage contre des implémentations en mémoire des ports, sans bibliothèque de mocks, y compris les cas de concurrence. Les adaptateurs sont testés à part, contre les émulateurs.' },
          ],
        },
        {
          kind: 'note',
          text: 'Limite assumée : seule la file est multi-cloud. Le stockage est DynamoDB dans toutes les configurations.',
        },
      ],
    },
    {
      id: 'dynamodb',
      nav: 'DynamoDB',
      title: 'Le modèle DynamoDB',
      intro: 'La table a été conçue à partir des accès, pas des entités. Tout est adressé par identifiant de demande : ni scan, ni index secondaire.',
      blocks: [
        {
          kind: 'table',
          title: 'D’abord les accès',
          label: 'Les dix accès à la table',
          head: ['Accès', 'Utilisé par', 'Opération'],
          rows: [
            { cells: ['Créer un OTP, en échouant si l’identifiant existe', '`SendOTP`', '`PutItem` + `attribute_not_exists(pk)`'] },
            { cells: ['Lire un OTP par identifiant de demande', '`VerifyOTP`, `DeliverOTP`', '`GetItem` fortement cohérent'] },
            { cells: ['Consommer un essai de vérification, 5 au plus', '`VerifyOTP`', '`UpdateItem` + `attempts < :max`'] },
            { cells: ['Marquer un OTP utilisé, une seule fois', '`VerifyOTP`', '`UpdateItem` + `used = false`'] },
            { cells: ['Réclamer une livraison pour un seul worker', '`DeliverOTP`', '`UpdateItem` + `status = queued` ou bail expiré'] },
            { cells: ['Enregistrer le résultat de la livraison', '`DeliverOTP`', '`UpdateItem`'] },
            { cells: ['Ajouter une tentative à l’historique', '`DeliverOTP`', '`PutItem`'] },
            { cells: ['Lister les tentatives d’une demande, dans l’ordre', 'support, débogage', '`Query` sur `pk` + `begins_with(sk, "ATTEMPT#")`'] },
            { cells: ['Tout oublier après l’expiration', 'vie privée, coût', 'TTL'] },
            { cells: ['Prendre un jeton dans le seau d’un client ou d’un numéro', '`SendOTP` (rate limiter)', '`GetItem` puis `PutItem` conditionné à « inchangé depuis la lecture »'] },
          ],
        },
        {
          kind: 'table',
          title: 'Ensuite les clés',
          label: 'Clés de la table unique',
          head: ['Élément', 'Clé de partition', 'Clé de tri'],
          rows: [
            { cells: ['OTP', '`OTP#<request_id>`', '`META`'] },
            { cells: ['Tentative de livraison', '`OTP#<request_id>`', '`ATTEMPT#<unix_nanos>`'] },
            { cells: ['Seau du rate limiter', '`RL#<portée>#<id>`', '`BUCKET`'] },
          ],
        },
        {
          kind: 'pairs',
          items: [
            { title: 'Clé de partition', text: 'Les identifiants de demande sont des UUID aléatoires : la charge se répartit et aucune partition ne chauffe.' },
            { title: 'Clé de tri', text: 'Elle regroupe un OTP et son historique dans une même collection. Lister les tentatives est une seule `Query`, déjà dans l’ordre chronologique grâce à l’horodatage.' },
            { title: 'TTL', text: 'L’attribut `ttl` porte l’expiration ; DynamoDB supprime les éléments expirés de lui-même. Cette suppression peut être en retard : les cas d’usage vérifient l’expiration eux-mêmes.' },
            { title: 'Écritures conditionnelles plutôt que verrous', text: 'Compter un essai, marquer un code utilisé, réclamer une livraison : chacun est un seul `UpdateItem` avec une condition. La règle tient quel que soit le nombre d’instances.' },
          ],
        },
      ],
    },
    {
      id: 'resilience',
      nav: 'Résilience',
      title: 'Résilience, mesurée',
      intro: 'Les fournisseurs tombent en panne. Le worker est construit pour qu’une panne coûte de la latence, jamais un code perdu ni un code en double.',
      blocks: [
        {
          kind: 'facts',
          title: 'Une exécution de make chaos',
          items: [
            { value: '1 000', label: 'codes livrés sur 1 000 demandes acceptées' },
            { value: '0', label: 'code perdu' },
            { value: '0', label: 'code livré deux fois' },
            { value: '16,0 s', label: 'de panne du fournisseur SMS' },
            { value: '508', label: 'livraisons basculées du SMS vers WhatsApp' },
            { value: '507', label: 'appels court-circuités par le breaker SMS' },
            { value: '28', label: 'rejeux, pour 29 appels en échec sur 1 029' },
            { value: '122 ms', label: 'latence p95 de la demande à la livraison' },
          ],
          note: 'Scénario : 1 000 codes à 25 par seconde pour 5 clients authentifiés, canal préféré SMS, fournisseur SMS coupé de la demande 301 à la demande 700, 2 % d’erreurs de fond. Latences : p50 36 ms, p95 122 ms, p99 175 ms, maximum 331 ms. 492 codes sont partis par SMS, 508 par WhatsApp, 0 par e-mail. C’est une seule exécution, sur un poste de développement, avec des fournisseurs simulés : elle montre que les mécanismes fonctionnent, pas une capacité de production.',
        },
        {
          kind: 'chart',
          title: 'Le même test, en graphique',
          groups: [
            {
              title: '1 000 codes livrés, par canal',
              stacked: true,
              items: [
                { label: 'SMS', value: 492, display: '492', tone: 'accent' },
                { label: 'WhatsApp', value: 508, display: '508', tone: 'amber' },
                { label: 'E-mail', value: 0, display: '0', tone: 'muted' },
                { label: 'Perdus', value: 0, display: '0', tone: 'red' },
                { label: 'Livrés deux fois', value: 0, display: '0', tone: 'red' },
              ],
            },
            {
              title: 'Déroulé de l’envoi (40,0 s)',
              stacked: true,
              items: [
                { label: 'SMS disponible', value: 12.0, display: '0 → 12,0 s', tone: 'green' },
                { label: 'Fournisseur SMS en panne', value: 16.1, display: '12,0 → 28,1 s', tone: 'red' },
                { label: 'SMS rétabli', value: 11.9, display: '28,1 → 40,0 s', tone: 'green' },
              ],
            },
            {
              title: 'Latence de la demande à la livraison',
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
          title: 'Ce qui s’est passé pendant la panne',
          steps: [
            { tone: 'bad', who: 'Fournisseur SMS', title: 'La panne commence', text: 'Les appels échouent. Chaque message est rejoué, 3 appels au plus par fournisseur, avec un backoff exponentiel plafonné et du jitter.' },
            { tone: 'warn', who: 'Circuit breaker', title: 'Le breaker s’ouvre après 5 échecs consécutifs', text: 'Les appels suivants ne partent plus vers le fournisseur en panne : 507 appels court-circuités. Après 10 secondes, une sonde est tentée ; elle échoue et le breaker se rouvre, d’où 2 ouvertures.' },
            { tone: 'warn', who: 'Dispatcher', title: 'Bascule sur WhatsApp', text: 'Canal épuisé ou breaker ouvert : le canal suivant prend le relais, dans l’ordre sms → whatsapp → email. 508 livraisons ont basculé ; aucune n’a eu besoin de l’e-mail.' },
            { tone: 'ok', who: 'Fournisseur SMS', title: 'Le fournisseur revient', text: 'La première sonde réussie referme le breaker et le trafic SMS reprend. Aucun message n’a dû retourner dans la file.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Les autres garde-fous',
          items: [
            'Si tous les canaux échouent, la réclamation est relâchée et le message reste dans la file jusqu’à l’expiration de son délai de visibilité.',
            'Arrêt propre : le worker cesse de recevoir, laisse 10 secondes aux livraisons en cours, puis relâche celles qui restent et rend leurs messages visibles tout de suite.',
            'Le rate limiter est distribué : test d’intégration avec 40 appels concurrents depuis 4 instances sur un seau de 5, exactement 5 passent.',
            'Métriques Prometheus et tableau de bord Grafana : état des breakers, bascules, rejeux, latence de livraison, avec quatre règles d’alerte.',
          ],
        },
      ],
    },
    {
      id: 'infra',
      nav: 'Infra et qualité',
      title: 'Infrastructure et qualité',
      intro: 'L’infrastructure est décrite en Terraform, l’état est distant et verrouillé, et deux pipelines équivalents vérifient chaque changement.',
      blocks: [
        {
          kind: 'pairs',
          items: [
            { title: 'Terraform, état distant verrouillé', text: 'Cinq modules (file, table, rôle du worker, Lambda, assemblage) et deux environnements. L’état vit dans un backend S3, avec le verrou natif `use_lockfile` : Terraform crée un fichier `.tflock` par une écriture conditionnelle.' },
            { title: 'Le verrou, vérifié', text: 'Deux `terraform apply` lancés à 12 secondes d’écart sur le même état : le second est refusé avec « Error acquiring the state lock » et un `412 Precondition Failed`. La sortie réelle est dans le README.' },
            { title: 'GitHub Actions et GitLab CI', text: 'Les mêmes étapes dans les deux : lint, tests, tests d’intégration avec les émulateurs, sécurité, build, validation Terraform. Le pipeline GitLab a été validé en local (syntaxe et schéma), il n’a jamais tourné sur une instance GitLab.' },
            { title: 'Sécurité de la chaîne', text: 'govulncheck et un scan Trivy de l’image bloquent le pipeline. Versions figées partout, actions tierces épinglées par commit. L’image d’exécution ne contient que les binaires statiques et les certificats : ni shell, ni paquet système.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Tests',
          items: [
            'Unitaires : règles du domaine et cas d’usage contre des implémentations en mémoire, cas de concurrence compris (cinquante essais parallèles, livraisons en double), avec le détecteur d’accès concurrents.',
            'Intégration : adaptateurs DynamoDB et SQS contre les émulateurs, adaptateur Pub/Sub contre l’émulateur de Google, fonction Lambda via l’émulateur d’exécution, jeton réel émis par Keycloak, et un parcours complet envoi, double livraison, vérification.',
          ],
        },
      ],
    },
    {
      id: 'choix',
      nav: 'Choix et limites',
      title: 'Choix, compromis et limites',
      blocks: [
        {
          kind: 'pairs',
          title: 'Choix et compromis',
          items: [
            { title: 'Les breakers sont en mémoire', text: 'Chaque worker découvre une panne par lui-même, 5 appels en échec chacun. C’est le prix pour ne pas mettre un stockage partagé sur le chemin critique. Le rate limiter, lui, doit être global : il est dans DynamoDB.' },
            { title: 'Le code voyage dans le message', text: 'Le worker doit connaître le code pour l’envoyer, et la base n’en a qu’un HMAC. Le message de file est donc le seul endroit où le code existe en clair, quelques secondes : sur un vrai compte, la file doit être chiffrée et son accès restreint.' },
            { title: 'Un LLM en second avis seulement', text: 'Il n’est consulté que pour les demandes déjà suspectes, ne reçoit jamais le numéro complet, a 3 secondes pour répondre et n’est pas rejoué. Au moindre écart, la décision heuristique s’applique.' },
            { title: 'Des émulateurs sans compte', text: 'DynamoDB Local et ElasticMQ plutôt qu’un émulateur tout-en-un qui exige désormais un compte. Le code n’utilise que le SDK officiel : sans les variables d’émulation, les mêmes binaires parlent au vrai AWS.' },
          ],
        },
        {
          kind: 'bullets',
          title: 'Limites connues',
          items: [
            'Le projet n’a tourné que sur un poste de développement, contre des émulateurs. L’environnement Terraform pour un vrai compte AWS est validé, jamais appliqué.',
            'Les fournisseurs d’envoi sont simulés : aucun vrai fournisseur de SMS, de WhatsApp ou d’e-mail n’est intégré.',
            'Seule la file est multi-cloud ; le stockage reste DynamoDB.',
            'Le score de fraude par LLM n’a jamais été appelé contre la vraie API dans ce projet : ses replis sont testés, son jugement n’est pas mesuré.',
            'L’historique de fraude et les breakers sont en mémoire, par instance.',
            '« challenge » est un code de réponse, pas un parcours complet de preuve d’humanité.',
            'L’émulateur Lambda couvre la fonction, pas le déclenchement par la file ni la montée en charge.',
          ],
        },
        {
          kind: 'links',
          title: 'Liens',
          items: [
            { label: 'Dépôt GitHub', href: REPO },
            { label: 'README', href: `${REPO}#readme` },
            { label: 'Code Terraform', href: `${REPO}/tree/main/infra/terraform` },
            { label: 'Test de chaos', href: blob('cmd/chaos/main.go') },
          ],
        },
      ],
    },
  ],
});
