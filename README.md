# SnowGames · Boutique en ligne et configurateur PC

**Projet de fin d’études · Février à avril 2026 · Développement full stack**

SnowGames relie une boutique React, une API Laravel, une base MySQL et un assistant Python. Du choix des composants au suivi d’une commande, le même catalogue alimente l’interface client, l’administration et le chatbot.

[Parcours client](frontend/learn_react/src/Pages/PCBuilder.jsx) · [Administration](frontend/learn_react/src/Pages/Admin.jsx) · [Routes de l’API](routes/api.php) · [Modèle de données](database/migrations) · [Assistant](chatbot/app.py)

![Commandes de mars 2026 dans le tableau de bord de démonstration, extrait anonymisé.](commandes.webp)

## Du catalogue au tableau de bord

| Étape | Traitement | Code |
|---|---|---|
| Catalogue | L’import CSV valide les colonnes, retrouve chaque produit par identifiant et met à jour prix et stocks. Les lignes ignorées et les identifiants absents sont comptés. | [Commande Laravel](app/Console/Commands/SyncProductsFromCsv.php) |
| Configuration PC | Le service vérifie le socket du processeur, la mémoire compatible avec la carte mère et la puissance de l’alimentation. Une galerie animée présente les composants sélectionnés. | [Règles métier](app/Services/CompatibilityService.php) · [Galerie React et CSS](frontend/learn_react/src/Composantes/PcReview3DPreview.jsx) |
| Panier et achat | Le panier accepte des articles ou une configuration. La validation regroupe les quantités, verrouille les produits, vérifie le stock et le décrémente dans une transaction. Les montants sont calculés en unités monétaires entières. | [Panier](app/Http/Controllers/Api/CartController.php) · [Validation](app/Services/CheckoutService.php) · [Prix](app/Services/PricingService.php) |
| Suivi | Une annulation en attente rétablit les quantités. Les changements de statut planifiés, les notifications et le reçu PDF complètent le suivi. | [Commandes](app/Http/Controllers/Api/OrderController.php) · [Planification](app/Services/OrderScheduleStatusService.php) · [Reçu](frontend/learn_react/src/Components/Invoice.jsx) |
| Administration | L’API calcule les indicateurs. React et Chart.js les affichent. La vue client agrège les commandes et les montants par compte. | [Requêtes SQL](app/Http/Controllers/Api/OrderController.php#L341) · [Agrégations React](frontend/learn_react/src/utils/adminOrderAggregates.js) |
| Assistance | Le chatbot Python et Flask reçoit les données du catalogue via Laravel. Redis conserve les réponses par utilisateur et RapidFuzz repère les questions similaires. Si la recherche locale échoue, le service peut interroger Gemini dans la limite des quotas configurés. | [API catalogue](app/Http/Controllers/Api/KnowledgeController.php) · [Liaison Laravel](app/Services/ChatbotService.php) · [Flask](chatbot/app.py) |

## Comment lire les indicateurs

- **Commandes mensuelles** — toutes les commandes de l’année en cours, y compris les annulations.
- **Montant mensuel** — somme des montants hors commandes annulées. Ce total ne mesure pas les encaissements confirmés.
- **Huit produits les plus commandés** — quantités cumulées dans les lignes de commande sur tout l’historique. Cette requête ne filtre pas les annulations.

L’export de démonstration d’avril 2026 comptait 58 références dans 19 catégories pour 605 unités en stock. Ce relevé est distinct du jeu d’initialisation livré avec le code. [Voir la fiche du projet](https://mizouak.github.io/akram-mizou-portfolio/assets/Akram_Mizou_SnowGames.pdf).

## Autres fonctionnalités

- [Comptes et réinitialisation du mot de passe](app/Http/Controllers/Api/ApiAuthController.php), [connexion Google](app/Http/Controllers/Api/GoogleOAuthExchangeController.php), [gestion des sessions](app/Http/Controllers/Api/UserSessionController.php) et droits d’administration.
- [Avis clients](app/Http/Controllers/Api/ReviewController.php), offres temporaires, [notifications](app/Http/Controllers/Api/NotificationController.php) et [interface multilingue](frontend/learn_react/src/i18n.js).
- Paiement à la livraison et paiement en ligne **simulé** pour la démonstration. Aucun encaissement bancaire réel n’est présenté.

## Essai local

Prévoir PHP 8.2+, Composer, MySQL 8, Node.js et Python. Créer une base **vide dédiée aux essais**, copier `.env.example` vers `.env` puis renseigner les paramètres MySQL uniquement en local.

```sh
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=localhost --port=8000
```

Dans un second terminal, démarrer l’interface.

```sh
cd frontend/learn_react
npm ci
npm run build
npm start
```

Le service Python est facultatif pour parcourir le code. Dans un environnement virtuel, installer `pip install -r chatbot/requirements.txt` et régler `LARAVEL_API_URL` sur `http://localhost:8000/api` et `LARAVEL_APP_URL` sur la valeur de `APP_URL`. Renseigner localement les mêmes valeurs aléatoires pour `CHATBOT_INTERNAL_SECRET`, `FLASK_JWT_SECRET` et `LARAVEL_KNOWLEDGE_INTERNAL_KEY` dans les deux services avant de lancer `python chatbot/app.py`. Les intégrations Google, messagerie et IA demandent leur propre configuration.

Les comptes administrateurs préconfigurés, les secrets, les exports bruts, les photos du catalogue et les données clients ont été écartés de cette copie publique. Les fichiers d’interface et les tests sont fournis avec les sources. Ce dépôt documente le projet de fin d’études et ses limites de démonstration.

## Vérification de cette copie

La compilation React et les 16 tests PHP (33 assertions) ont réussi avec PHP 8.2 et SQLite en mémoire. La suite inclut deux nouveaux tests des règles de prix en centimes. Pour la relancer, préparer la compilation React et la clé locale de l’application, puis exécuter `php vendor/bin/phpunit`. Le service Flask a fait l’objet d’un contrôle de syntaxe. Les intégrations externes et un déploiement MySQL complet restent hors de cette vérification.
